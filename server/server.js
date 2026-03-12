#!/usr/bin/env node
/**
 * Bridge Server — stable WebSocket + HTTP bridge between Claude Code and Figma Plugin API
 * Improvements over original:
 *   - Auto-reconnect with exponential backoff
 *   - Structured error responses (never silent failures)
 *   - Per-command timeouts with clear messages
 *   - Multi-client support (multiple Figma files open at once)
 *   - Health endpoint for watch mode
 *   - Request queue so commands don't collide
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer, WebSocket } = require('ws');
const { lintScript } = require('./linter');

const PORT = parseInt(process.env.BRIDGE_PORT || '9001', 10);
const COMMAND_TIMEOUT = parseInt(process.env.BRIDGE_TIMEOUT || '60000', 10);
const MAX_BODY_SIZE = parseInt(process.env.BRIDGE_MAX_BODY || '1048576', 10); // 1MB
const MAX_PENDING = parseInt(process.env.BRIDGE_MAX_PENDING || '50', 10);
const RATE_LIMIT_WINDOW = 1000; // 1 second
const RATE_LIMIT_MAX = parseInt(process.env.BRIDGE_RATE_LIMIT || '20', 10); // 20 req/s
const DEFAULT_RETRIES = 0; // retries disabled by default, enable per-request
const RETRY_BASE_DELAY = 500; // 500ms base for exponential backoff
const HISTORY_MAX = 200; // max commands to keep in memory

// ── State ────────────────────────────────────────────────────────────────────

/** Map of clientId → WebSocket (supports multiple open Figma files) */
const clients = new Map();

/** Pending commands waiting for a response from Figma */
const pending = new Map(); // requestId → { resolve, reject, timer, meta }

let requestCounter = 0;

/** Snapshot session state */
const sessionId = Date.now().toString(36);
let snapshotStep = 0;

/** Command history ring buffer */
const history = [];

function recordHistory(entry) {
  history.push(entry);
  if (history.length > HISTORY_MAX) history.shift();
}

/** Simple sliding-window rate limiter */
const requestTimestamps = [];
function checkRateLimit() {
  const now = Date.now();
  // Remove timestamps outside the window
  while (requestTimestamps.length > 0 && requestTimestamps[0] <= now - RATE_LIMIT_WINDOW) {
    requestTimestamps.shift();
  }
  if (requestTimestamps.length >= RATE_LIMIT_MAX) return false;
  requestTimestamps.push(now);
  return true;
}

// ── HTTP Server ───────────────────────────────────────────────────────────────

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url, `http://localhost:${PORT}`);

  // ── GET /health — for watch mode + connection checks ──
  if (req.method === 'GET' && url.pathname === '/health') {
    const clientList = [...clients.entries()].map(([id, ws]) => ({
      id,
      state: ws.readyState === WebSocket.OPEN ? 'open' : 'closed',
    }));
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      ok: true,
      clients: clientList,
      pendingCommands: pending.size,
      uptime: process.uptime(),
    }));
    return;
  }

  // ── GET /clients — list connected Figma files ──
  if (req.method === 'GET' && url.pathname === '/clients') {
    const list = [...clients.keys()];
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ clients: list, count: list.length }));
    return;
  }

  // ── POST /command — execute Figma Plugin API code ──
  if (req.method === 'POST' && url.pathname === '/command') {
    if (!checkRateLimit()) {
      res.writeHead(429, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: `Rate limit exceeded (${RATE_LIMIT_MAX} req/s)`, code: 'RATE_LIMITED' }));
      return;
    }

    let body = '';
    let bodySize = 0;
    let aborted = false;

    req.on('data', chunk => {
      bodySize += chunk.length;
      if (bodySize > MAX_BODY_SIZE) {
        aborted = true;
        res.writeHead(413, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: `Request body too large (max ${MAX_BODY_SIZE} bytes)`, code: 'BODY_TOO_LARGE' }));
        req.destroy();
        return;
      }
      body += chunk;
    });

    req.on('end', () => {
      if (aborted) return;

      let payload;
      try {
        payload = JSON.parse(body);
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Invalid JSON in request body' }));
        return;
      }

      if (pending.size >= MAX_PENDING) {
        res.writeHead(503, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: `Too many pending commands (${MAX_PENDING}). Wait for current commands to complete.`, code: 'QUEUE_FULL' }));
        return;
      }

      handleCommandWithRetry(payload)
        .then(result => {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          const response = { ok: true, result };
          // Attach lint warnings if any
          if (payload.action === 'runScript' && payload.code && !payload.skipLint) {
            const lint = lintScript(payload.code);
            if (lint.warnings.length > 0) response.warnings = lint.warnings;
          }
          res.end(JSON.stringify(response));
        })
        .catch(err => {
          const status = err.code === 'NO_CLIENT' ? 503 : err.code === 'RATE_LIMITED' ? 429 : err.code === 'LINT_ERROR' ? 422 : 500;
          const response = { ok: false, error: err.message, code: err.code || 'UNKNOWN' };
          if (err.lint) response.lint = err.lint;
          res.writeHead(status, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(response));
        });
    });
    return;
  }

  // ── POST /watch — watch mode: subscribe to Figma selection changes ──
  if (req.method === 'POST' && url.pathname === '/watch') {
    let body = '';
    let bodySize = 0;
    req.on('data', chunk => {
      bodySize += chunk.length;
      if (bodySize > MAX_BODY_SIZE) { req.destroy(); return; }
      body += chunk;
    });
    req.on('end', () => {
      let payload = {};
      try { payload = JSON.parse(body); } catch {}
      broadcastToClients({ type: 'WATCH_START', ...payload });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, watching: true }));
    });
    return;
  }

  // ── POST /batch — run multiple commands sequentially ──
  if (req.method === 'POST' && url.pathname === '/batch') {
    if (!checkRateLimit()) {
      res.writeHead(429, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: `Rate limit exceeded`, code: 'RATE_LIMITED' }));
      return;
    }

    let body = '';
    let bodySize = 0;
    let aborted = false;

    req.on('data', chunk => {
      bodySize += chunk.length;
      if (bodySize > MAX_BODY_SIZE * 5) { // 5MB for batches
        aborted = true;
        res.writeHead(413, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Batch request too large', code: 'BODY_TOO_LARGE' }));
        req.destroy();
        return;
      }
      body += chunk;
    });

    req.on('end', async () => {
      if (aborted) return;

      let payload;
      try {
        payload = JSON.parse(body);
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Invalid JSON' }));
        return;
      }

      if (!Array.isArray(payload.commands) || payload.commands.length === 0) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Expected { commands: [...] } with at least one command' }));
        return;
      }

      if (payload.commands.length > 20) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Max 20 commands per batch' }));
        return;
      }

      const results = [];
      const stopOnError = payload.stopOnError !== false; // default: true

      for (let i = 0; i < payload.commands.length; i++) {
        const cmd = payload.commands[i];
        // Inherit clientId from batch if not set per-command
        if (payload.clientId && !cmd.clientId) cmd.clientId = payload.clientId;

        try {
          const result = await handleCommandWithRetry(cmd);
          results.push({ index: i, ok: true, result });
        } catch (err) {
          results.push({ index: i, ok: false, error: err.message, code: err.code || 'UNKNOWN' });
          if (stopOnError) break;
        }
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: results.every(r => r.ok), results }));
    });
    return;
  }

  // ── GET /history — command history ──
  if (req.method === 'GET' && url.pathname === '/history') {
    const limit = parseInt(url.searchParams.get('limit') || '50', 10);
    const offset = parseInt(url.searchParams.get('offset') || '0', 10);
    const filterAction = url.searchParams.get('action') || null;
    const filterOk = url.searchParams.get('ok');

    let filtered = history;
    if (filterAction) filtered = filtered.filter(h => h.action === filterAction);
    if (filterOk !== null && filterOk !== undefined) {
      const okBool = filterOk === 'true';
      filtered = filtered.filter(h => h.ok === okBool);
    }

    const slice = filtered.slice(-limit - offset, filtered.length - offset || undefined);

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ total: filtered.length, count: slice.length, history: slice }));
    return;
  }

  // ── POST /replay — replay a command from history ──
  if (req.method === 'POST' && url.pathname === '/replay') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', async () => {
      let payload;
      try { payload = JSON.parse(body); } catch {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Invalid JSON' }));
        return;
      }

      const index = payload.index;
      if (index === undefined || index < 0 || index >= history.length) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: `Invalid history index. Range: 0-${history.length - 1}` }));
        return;
      }

      const original = history[index];
      try {
        const result = await handleCommandWithRetry(original.payload);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, result, replayedFrom: index }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: err.message, code: err.code || 'UNKNOWN' }));
      }
    });
    return;
  }

  // ── POST /screenshot — capture a node as PNG ──
  if (req.method === 'POST' && url.pathname === '/screenshot') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', async () => {
      let payload = {};
      try { payload = JSON.parse(body); } catch {}

      try {
        // If no nodeId, get current page first
        let nodeId = payload.nodeId;
        if (!nodeId) {
          const pageResult = await handleCommand({ action: 'getCurrentPage', clientId: payload.clientId });
          nodeId = pageResult.id;
        }

        const result = await handleCommand({
          action: 'exportNode',
          nodeId,
          format: 'PNG',
          scale: payload.scale || 1,
          clientId: payload.clientId,
        });

        // Save to .bridge/screenshots/
        const screenshotDir = path.join(process.cwd(), '.bridge', 'screenshots');
        fs.mkdirSync(screenshotDir, { recursive: true });
        const filename = `${Date.now()}_${nodeId.replace(/[:/]/g, '-')}.png`;
        const filepath = path.join(screenshotDir, filename);
        const buffer = Buffer.from(result.bytes);
        fs.writeFileSync(filepath, buffer);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, path: filepath, filename, size: buffer.length, nodeId }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: err.message }));
      }
    });
    return;
  }

  // ── GET /snapshots — list snapshot sessions ──
  if (req.method === 'GET' && url.pathname === '/snapshots') {
    const snapshotsDir = path.join(process.cwd(), '.bridge', 'snapshots');
    let sessions = [];
    if (fs.existsSync(snapshotsDir)) {
      sessions = fs.readdirSync(snapshotsDir)
        .filter(d => { try { return fs.statSync(path.join(snapshotsDir, d)).isDirectory(); } catch { return false; } })
        .map(d => {
          const steps = fs.readdirSync(path.join(snapshotsDir, d)).filter(f => f.endsWith('.json'));
          return { session: d, steps: steps.length };
        });
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, currentSession: sessionId, sessions }));
    return;
  }

  // ── GET /snapshots/:session — list steps for a session ──
  if (req.method === 'GET' && url.pathname.startsWith('/snapshots/')) {
    const sid = url.pathname.slice('/snapshots/'.length);
    const sessionDir = path.join(process.cwd(), '.bridge', 'snapshots', sid);
    if (!fs.existsSync(sessionDir)) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: `Session not found: ${sid}` }));
      return;
    }
    const steps = fs.readdirSync(sessionDir)
      .filter(f => f.endsWith('.json'))
      .sort()
      .map(f => { try { return JSON.parse(fs.readFileSync(path.join(sessionDir, f), 'utf8')); } catch { return null; } })
      .filter(Boolean);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, session: sid, steps }));
    return;
  }

  // ── GET /screenshot/:filename — serve a saved screenshot ──
  if (req.method === 'GET' && url.pathname.startsWith('/screenshot/')) {
    const filename = url.pathname.slice('/screenshot/'.length);
    const filepath = path.join(process.cwd(), '.bridge', 'screenshots', filename);
    try {
      const data = fs.readFileSync(filepath);
      res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': data.length });
      res.end(data);
    } catch {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: 'Screenshot not found' }));
    }
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: false, error: `Unknown route: ${req.method} ${url.pathname}` }));
});

// ── WebSocket Server ──────────────────────────────────────────────────────────

const wss = new WebSocketServer({ server });

wss.on('connection', (ws, req) => {
  const clientId = generateId();
  clients.set(clientId, ws);

  console.log(`[bridge] Figma plugin connected — client ${clientId} (total: ${clients.size})`);

  // Send client its ID so it can reconnect with the same ID
  ws.send(JSON.stringify({ type: 'CONNECTED', clientId }));

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      console.warn(`[bridge] Unparseable message from ${clientId}`);
      return;
    }

    // ── Response to a pending command ──
    if (msg.requestId && pending.has(msg.requestId)) {
      const { resolve, reject, timer } = pending.get(msg.requestId);
      clearTimeout(timer);
      pending.delete(msg.requestId);

      if (msg.error) {
        const err = new Error(msg.error);
        err.figmaStack = msg.stack || null;
        reject(err);
      } else {
        resolve(msg.result);
      }
      return;
    }

    // ── Watch mode events pushed from Figma ──
    if (msg.type === 'SELECTION_CHANGE' || msg.type === 'DOCUMENT_CHANGE') {
      console.log(`[bridge:watch] ${msg.type}`, JSON.stringify(msg.data || {}).slice(0, 200));
      return;
    }

    // ── Ping/pong ──
    if (msg.type === 'PING') {
      ws.send(JSON.stringify({ type: 'PONG', clientId, ts: Date.now() }));
      return;
    }

    console.log(`[bridge] Unhandled message from ${clientId}:`, msg.type || '(no type)');
  });

  ws.on('close', (code, reason) => {
    clients.delete(clientId);
    console.log(`[bridge] Client ${clientId} disconnected (code ${code}). Active clients: ${clients.size}`);

    // Reject any pending commands that were routed to this client
    for (const [reqId, { reject, meta, timer }] of pending.entries()) {
      if (meta?.clientId === clientId) {
        clearTimeout(timer);
        pending.delete(reqId);
        reject(Object.assign(new Error(`Figma plugin disconnected mid-command`), { code: 'CLIENT_DISCONNECTED' }));
      }
    }
  });

  ws.on('error', (err) => {
    console.error(`[bridge] WS error on client ${clientId}:`, err.message);
  });
});

// ── Command Handler (with retry) ─────────────────────────────────────────────

const RETRYABLE_CODES = new Set(['TIMEOUT', 'CLIENT_DISCONNECTED', 'SEND_FAILED']);

async function handleCommandWithRetry(payload) {
  // Lint runScript commands before execution
  let lintResult = null;
  if (payload.action === 'runScript' && payload.code && !payload.skipLint) {
    lintResult = lintScript(payload.code);
    if (lintResult.errors.length > 0) {
      const err = Object.assign(
        new Error(`Script lint errors: ${lintResult.errors.map(e => e.message).join('; ')}`),
        { code: 'LINT_ERROR', lint: lintResult }
      );
      recordHistory({ ts: new Date().toISOString(), action: payload.action, ok: false, error: err.message, code: 'LINT_ERROR', durationMs: 0, attempts: 0, payload });
      throw err;
    }
  }

  const maxRetries = parseInt(payload.retries ?? DEFAULT_RETRIES, 10);
  const startTime = Date.now();
  let lastErr;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      if (attempt > 0) {
        const delay = RETRY_BASE_DELAY * Math.pow(2, attempt - 1);
        console.log(`[bridge] Retry ${attempt}/${maxRetries} for ${payload.action} in ${delay}ms`);
        await new Promise(r => setTimeout(r, delay));
      }
      let beforeSnapshot = null;
      if (payload.diff && payload.action === 'runScript') {
        try {
          beforeSnapshot = await handleCommand({ action: 'snapshotTree', clientId: payload.clientId });
        } catch { /* ignore snapshot failures */ }
      }

      const result = await handleCommand(payload);

      let diff = null;
      if (beforeSnapshot && payload.diff) {
        try {
          const afterSnapshot = await handleCommand({ action: 'snapshotTree', clientId: payload.clientId });
          diff = computeDiff(beforeSnapshot, afterSnapshot);
        } catch { /* ignore snapshot failures */ }
      }

      const entry = { ts: new Date().toISOString(), action: payload.action, ok: true, durationMs: Date.now() - startTime, attempts: attempt + 1, payload };
      if (diff) entry.diff = diff;
      recordHistory(entry);

      // Auto-snapshot if requested
      if (payload.snapshot && payload.action === 'runScript') {
        snapshotStep++;
        const snapshotDir = path.join(process.cwd(), '.bridge', 'snapshots', sessionId);
        try {
          fs.mkdirSync(snapshotDir, { recursive: true });
          const snapData = {
            step: snapshotStep,
            timestamp: new Date().toISOString(),
            command: (payload.code || '').slice(0, 200),
          };
          // Fire-and-forget: capture tree snapshot
          handleCommand({ action: 'snapshotTree', clientId: payload.clientId })
            .then(tree => { snapData.tree = tree; })
            .catch(() => {})
            .finally(() => {
              const snapPath = path.join(snapshotDir, `${String(snapshotStep).padStart(4, '0')}.json`);
              fs.writeFileSync(snapPath, JSON.stringify(snapData, null, 2));
            });
        } catch { /* snapshot is best-effort */ }
      }

      return diff ? { ...result, _diff: diff } : result;
    } catch (err) {
      lastErr = err;
      if (!RETRYABLE_CODES.has(err.code) || attempt === maxRetries) {
        recordHistory({ ts: new Date().toISOString(), action: payload.action, ok: false, error: err.message, code: err.code, durationMs: Date.now() - startTime, attempts: attempt + 1, payload });
        throw err;
      }
    }
  }
  throw lastErr;
}

async function handleCommand(payload) {
  // Validate payload
  if (!payload.action) {
    throw Object.assign(new Error('Missing required field: action'), { code: 'BAD_REQUEST' });
  }

  // Pick target client (supports targeting specific Figma file by clientId)
  const targetClientId = payload.clientId || null;
  const ws = targetClientId
    ? clients.get(targetClientId)
    : getFirstOpenClient();

  if (!ws) {
    const hint = clients.size === 0
      ? 'No Figma plugin connected. Open Figma, run the Bridge plugin, and try again.'
      : `Client "${targetClientId}" not found. Available: ${[...clients.keys()].join(', ')}`;
    throw Object.assign(new Error(hint), { code: 'NO_CLIENT' });
  }

  const requestId = `req_${++requestCounter}_${Date.now()}`;
  const clientId = [...clients.entries()].find(([, v]) => v === ws)?.[0];

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(requestId);
      reject(Object.assign(
        new Error(`Command timed out after ${COMMAND_TIMEOUT}ms. Action: ${payload.action}. ` +
          `This often means the Figma plugin is disconnected or the script threw synchronously.`),
        { code: 'TIMEOUT' }
      ));
    }, COMMAND_TIMEOUT);

    pending.set(requestId, { resolve, reject, timer, meta: { clientId, action: payload.action } });

    ws.send(JSON.stringify({ ...payload, requestId }), (err) => {
      if (err) {
        clearTimeout(timer);
        pending.delete(requestId);
        reject(Object.assign(new Error(`Failed to send to Figma: ${err.message}`), { code: 'SEND_FAILED' }));
      }
    });
  });
}

// ── Utilities ─────────────────────────────────────────────────────────────────

function getFirstOpenClient() {
  for (const ws of clients.values()) {
    if (ws.readyState === WebSocket.OPEN) return ws;
  }
  return null;
}

function broadcastToClients(msg) {
  const data = JSON.stringify(msg);
  for (const ws of clients.values()) {
    if (ws.readyState === WebSocket.OPEN) ws.send(data);
  }
}

function generateId() {
  return Math.random().toString(36).slice(2, 8);
}

/** Diff two tree snapshots, returning added/removed/modified nodes */
function computeDiff(before, after) {
  const beforeMap = new Map();
  const afterMap = new Map();

  function flatten(node, map) {
    if (!node) return;
    map.set(node.id, { name: node.name, type: node.type });
    if (node.children) node.children.forEach(c => flatten(c, map));
  }

  flatten(before, beforeMap);
  flatten(after, afterMap);

  const added = [];
  const removed = [];
  const modified = [];

  for (const [id, info] of afterMap) {
    if (!beforeMap.has(id)) {
      added.push({ id, name: info.name, type: info.type });
    } else {
      const prev = beforeMap.get(id);
      if (prev.name !== info.name) {
        modified.push({ id, from: prev.name, to: info.name, type: info.type });
      }
    }
  }

  for (const [id, info] of beforeMap) {
    if (!afterMap.has(id)) {
      removed.push({ id, name: info.name, type: info.type });
    }
  }

  return { added, removed, modified, summary: `+${added.length} -${removed.length} ~${modified.length}` };
}

// ── Start ─────────────────────────────────────────────────────────────────────

server.listen(PORT, () => {
  console.log(`\n[bridge] Server running on http://localhost:${PORT}`);
  console.log(`[bridge] WebSocket ready for Figma plugin connections`);
  console.log(`[bridge] POST /command  — execute Figma Plugin API code`);
  console.log(`[bridge] POST /batch    — run multiple commands sequentially`);
  console.log(`[bridge] GET  /health   — connection status`);
  console.log(`[bridge] GET  /clients  — list connected Figma files`);
  console.log(`[bridge] GET  /history  — command history`);
  console.log(`[bridge] POST /replay   — replay a command from history`);
  console.log(`[bridge] POST /watch    — start watch mode`);
  console.log(`[bridge] GET  /snapshots — list snapshot sessions\n`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`[bridge] Port ${PORT} is already in use. Is another Bridge server running?`);
    console.error(`[bridge] Kill it with: kill $(lsof -ti:${PORT})`);
  } else {
    console.error('[bridge] Server error:', err);
  }
  process.exit(1);
});

process.on('SIGINT', () => {
  console.log('\n[bridge] Shutting down...');
  for (const ws of clients.values()) ws.close();
  server.close(() => process.exit(0));
});
