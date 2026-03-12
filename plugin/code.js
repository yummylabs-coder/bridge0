/**
 * Bridge Plugin — Figma side
 *
 * Improvements over original:
 *   - Auto-reconnect with exponential backoff (never stays silently dead)
 *   - Structured error responses with stack traces back to Claude Code
 *   - Watch mode: broadcasts selection/document changes to server
 *   - Heartbeat ping to detect stale connections early
 *   - All errors caught and returned, never silently swallowed
 */

const SERVER_URL = 'ws://localhost:9001';
const HEARTBEAT_INTERVAL = 15000;    // 15s ping
const RECONNECT_BASE = 1000;         // 1s initial backoff
const RECONNECT_MAX = 30000;         // 30s max backoff
const RECONNECT_JITTER = 500;        // random jitter to avoid thundering herd
const SCRIPT_TIMEOUT = 55000;        // 55s (under server's 60s timeout)
const WATCH_DEBOUNCE = 150;          // 150ms debounce for watch events
const EXPORT_MAX_BYTES = 5 * 1024 * 1024; // 5MB max export size
const HEARTBEAT_PONG_TIMEOUT = 10000; // 10s to receive PONG back

let ws = null;
let heartbeatTimer = null;
let reconnectTimer = null;
let reconnectAttempts = 0;
let clientId = null;
let watchMode = false;
let lastPongReceived = Date.now();

// ── Plugin init ───────────────────────────────────────────────────────────────

figma.showUI(__html__, { width: 320, height: 420, title: 'Bridge' });

connect();

// ── WebSocket connection ───────────────────────────────────────────────────────

function connect() {
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;

  figma.ui.postMessage({ type: 'STATUS', status: 'connecting', attempts: reconnectAttempts });

  try {
    ws = new WebSocket(SERVER_URL);
  } catch (err) {
    scheduleReconnect(`Failed to create WebSocket: ${err.message}`);
    return;
  }

  ws.onopen = () => {
    reconnectAttempts = 0;
    figma.ui.postMessage({ type: 'STATUS', status: 'connected' });
    startHeartbeat();
  };

  ws.onmessage = async (event) => {
    let msg;
    try {
      msg = JSON.parse(event.data);
    } catch {
      console.error('[bridge] Unparseable message from server');
      return;
    }

    // Save assigned client ID
    if (msg.type === 'CONNECTED') {
      clientId = msg.clientId;
      figma.ui.postMessage({ type: 'CLIENT_ID', clientId });
      return;
    }

    // Pong — mark connection as alive
    if (msg.type === 'PONG') {
      lastPongReceived = Date.now();
      return;
    }

    // Watch mode toggle
    if (msg.type === 'WATCH_START') {
      watchMode = true;
      figma.ui.postMessage({ type: 'WATCH', active: true });
      figma.on('selectionchange', onSelectionChange);
      figma.on('documentchange', onDocumentChange);
      return;
    }

    if (msg.type === 'WATCH_STOP') {
      stopWatchMode();
      return;
    }

    // Command execution
    if (msg.action === 'runScript' && msg.requestId) {
      await executeScript(msg);
      return;
    }

    // Built-in actions
    if (msg.action && msg.requestId) {
      await executeBuiltIn(msg);
      return;
    }
  };

  ws.onclose = (event) => {
    stopHeartbeat();
    stopWatchMode(); // Clean up listeners to prevent duplicates on reconnect
    figma.ui.postMessage({ type: 'STATUS', status: 'disconnected', code: event.code });
    scheduleReconnect(`Connection closed (code ${event.code})`);
  };

  ws.onerror = (err) => {
    figma.ui.postMessage({ type: 'STATUS', status: 'error', message: err.message });
    // onclose fires after onerror, so reconnect is handled there
  };
}

// ── Script execution ──────────────────────────────────────────────────────────

async function executeScript({ requestId, code }) {
  let result, error, stack;
  try {
    const fn = new Function(code);  // eslint-disable-line no-new-func
    // Race the script against a timeout
    result = await Promise.race([
      fn(),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error(`Script timed out after ${SCRIPT_TIMEOUT}ms`)), SCRIPT_TIMEOUT)
      ),
    ]);
    // Ensure result is serializable
    result = sanitize(result);
  } catch (err) {
    error = err.message || String(err);
    stack = err.stack || null;
  }

  send(error
    ? { requestId, error, stack }
    : { requestId, result }
  );
}

// ── Built-in actions ──────────────────────────────────────────────────────────

async function executeBuiltIn({ requestId, action, ...params }) {
  let result, error;
  try {
    switch (action) {
      case 'ping':
        result = { pong: true, ts: Date.now(), file: figma.root.name };
        break;

      case 'getSelection':
        result = figma.currentPage.selection.map(nodeInfo);
        break;

      case 'getNodeInfo':
        result = nodeInfo(figma.getNodeById(params.nodeId));
        break;

      case 'getChildren':
        result = (figma.getNodeById(params.nodeId)?.children || []).map(nodeInfo);
        break;

      case 'findByName':
        result = figma.currentPage.findAll(n => n.name === params.name).map(nodeInfo);
        break;

      case 'rename':
        figma.getNodeById(params.nodeId).name = params.name;
        result = { ok: true };
        break;

      case 'resize':
        figma.getNodeById(params.nodeId).resize(params.width, params.height);
        result = { ok: true };
        break;

      case 'cloneNode': {
        const src = figma.getNodeById(params.nodeId);
        const count = params.count || 1;
        const clones = [];
        for (let i = 0; i < count; i++) {
          const c = src.clone();
          src.parent.appendChild(c);
          clones.push(c.id);
        }
        result = { clones };
        break;
      }

      case 'deleteNode':
        figma.getNodeById(params.nodeId).remove();
        result = { ok: true };
        break;

      case 'getCurrentPage':
        result = { id: figma.currentPage.id, name: figma.currentPage.name };
        break;

      case 'getPages':
        result = figma.root.children.map(p => ({ id: p.id, name: p.name }));
        break;

      // ── Advanced node querying ──

      case 'findByType': {
        const maxResults = params.limit || 100;
        const nodes = figma.currentPage.findAll(n => n.type === params.type);
        result = nodes.slice(0, maxResults).map(nodeInfo);
        break;
      }

      case 'findByPattern': {
        const re = new RegExp(params.pattern, params.flags || 'i');
        const maxResults = params.limit || 100;
        const scope = params.nodeId ? figma.getNodeById(params.nodeId) : figma.currentPage;
        if (!scope) throw new Error(`Node not found: ${params.nodeId}`);
        const nodes = scope.findAll(n => re.test(n.name));
        result = nodes.slice(0, maxResults).map(nodeInfo);
        break;
      }

      case 'findAll': {
        const maxResults = params.limit || 100;
        const scope = params.nodeId ? figma.getNodeById(params.nodeId) : figma.currentPage;
        if (!scope) throw new Error(`Node not found: ${params.nodeId}`);
        const nodes = scope.findAll(n => {
          if (params.type && n.type !== params.type) return false;
          if (params.name && n.name !== params.name) return false;
          if (params.visible !== undefined && n.visible !== params.visible) return false;
          return true;
        });
        result = nodes.slice(0, maxResults).map(nodeInfo);
        break;
      }

      case 'getAncestors': {
        const target = figma.getNodeById(params.nodeId);
        if (!target) throw new Error(`Node not found: ${params.nodeId}`);
        const ancestors = [];
        let current = target.parent;
        while (current) {
          ancestors.push(nodeInfo(current));
          current = current.parent;
        }
        result = ancestors;
        break;
      }

      case 'walkTree': {
        const root = params.nodeId ? figma.getNodeById(params.nodeId) : figma.currentPage;
        if (!root) throw new Error(`Node not found: ${params.nodeId}`);
        const maxDepth = params.depth || 3;
        const maxNodes = params.limit || 200;
        let count = 0;

        function walk(node, depth) {
          if (count >= maxNodes) return null;
          count++;
          const info = nodeInfo(node);
          if (depth < maxDepth && node.children) {
            info.childNodes = [];
            for (const child of node.children) {
              if (count >= maxNodes) break;
              const childInfo = walk(child, depth + 1);
              if (childInfo) info.childNodes.push(childInfo);
            }
          }
          return info;
        }

        result = walk(root, 0);
        break;
      }

      case 'exportNode': {
        const node = figma.getNodeById(params.nodeId);
        const bytes = await node.exportAsync({ format: params.format || 'PNG', constraint: { type: 'SCALE', value: params.scale || 1 } });
        if (bytes.length > EXPORT_MAX_BYTES) {
          throw new Error(`Export too large (${(bytes.length / 1024 / 1024).toFixed(1)}MB). Max: ${EXPORT_MAX_BYTES / 1024 / 1024}MB. Try a lower scale or smaller node.`);
        }
        result = { bytes: Array.from(bytes), format: params.format || 'PNG' };
        break;
      }

      case 'snapshotTree': {
        const root = params.nodeId ? figma.getNodeById(params.nodeId) : figma.currentPage;
        if (!root) throw new Error(`Node not found: ${params.nodeId}`);
        const maxDepth = params.depth || 4;
        const maxNodes = params.limit || 500;
        let count = 0;

        function snap(node, depth) {
          if (count >= maxNodes) return null;
          count++;
          const entry = { id: node.id, name: node.name, type: node.type };
          if (depth < maxDepth && node.children && node.children.length > 0) {
            entry.children = [];
            for (const child of node.children) {
              if (count >= maxNodes) break;
              const childEntry = snap(child, depth + 1);
              if (childEntry) entry.children.push(childEntry);
            }
          }
          return entry;
        }

        result = snap(root, 0);
        break;
      }

      default:
        throw new Error(`Unknown action: "${action}". Use runScript for custom code.`);
    }
  } catch (err) {
    error = err.message || String(err);
  }

  send(error ? { requestId, error } : { requestId, result });
}

// ── Watch mode (debounced) ────────────────────────────────────────────────────

let selectionDebounceTimer = null;
let documentDebounceTimer = null;

function onSelectionChange() {
  if (selectionDebounceTimer) clearTimeout(selectionDebounceTimer);
  selectionDebounceTimer = setTimeout(() => {
    selectionDebounceTimer = null;
    send({
      type: 'SELECTION_CHANGE',
      data: figma.currentPage.selection.map(nodeInfo),
      page: figma.currentPage.name,
    });
  }, WATCH_DEBOUNCE);
}

function onDocumentChange(event) {
  if (documentDebounceTimer) clearTimeout(documentDebounceTimer);
  documentDebounceTimer = setTimeout(() => {
    documentDebounceTimer = null;
    send({
      type: 'DOCUMENT_CHANGE',
      data: event.documentChanges.slice(0, 20).map(c => ({ type: c.type, nodeId: c.node?.id, nodeName: c.node?.name })),
    });
  }, WATCH_DEBOUNCE);
}

/** Clean up watch listeners (prevents duplicates on reconnect) */
function stopWatchMode() {
  if (!watchMode) return;
  watchMode = false;
  figma.off('selectionchange', onSelectionChange);
  figma.off('documentchange', onDocumentChange);
  if (selectionDebounceTimer) { clearTimeout(selectionDebounceTimer); selectionDebounceTimer = null; }
  if (documentDebounceTimer) { clearTimeout(documentDebounceTimer); documentDebounceTimer = null; }
  figma.ui.postMessage({ type: 'WATCH', active: false });
}

// ── Heartbeat ─────────────────────────────────────────────────────────────────

function startHeartbeat() {
  stopHeartbeat();
  lastPongReceived = Date.now(); // Reset on new connection
  heartbeatTimer = setInterval(() => {
    if (ws?.readyState === WebSocket.OPEN) {
      // Check if server responded to last ping
      const sincePong = Date.now() - lastPongReceived;
      if (sincePong > HEARTBEAT_INTERVAL + HEARTBEAT_PONG_TIMEOUT) {
        console.log(`[bridge] No PONG for ${(sincePong / 1000).toFixed(0)}s — zombie connection, reconnecting`);
        stopHeartbeat();
        ws.close(); // Triggers onclose → scheduleReconnect
        return;
      }
      send({ type: 'PING', clientId, ts: Date.now() });
    } else {
      stopHeartbeat();
    }
  }, HEARTBEAT_INTERVAL);
}

function stopHeartbeat() {
  if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; }
}

// ── Reconnect ─────────────────────────────────────────────────────────────────

function scheduleReconnect(reason) {
  if (reconnectTimer) return;
  reconnectAttempts++;
  const delay = Math.min(RECONNECT_BASE * Math.pow(1.5, reconnectAttempts - 1), RECONNECT_MAX)
    + Math.random() * RECONNECT_JITTER;
  const secs = (delay / 1000).toFixed(1);
  console.log(`[bridge] ${reason}. Reconnecting in ${secs}s (attempt ${reconnectAttempts})`);
  figma.ui.postMessage({ type: 'RECONNECT', delay: Math.round(delay), attempt: reconnectAttempts });
  reconnectTimer = setTimeout(() => { reconnectTimer = null; connect(); }, delay);
}

// ── Utilities ─────────────────────────────────────────────────────────────────

function send(data) {
  if (ws?.readyState === WebSocket.OPEN) {
    try { ws.send(JSON.stringify(data)); } catch (err) { console.error('[bridge] send failed:', err); }
  }
}

function nodeInfo(node) {
  if (!node) return null;
  return {
    id: node.id,
    name: node.name,
    type: node.type,
    width: node.width,
    height: node.height,
    x: node.x,
    y: node.y,
    children: node.children?.length ?? 0,
    visible: node.visible,
  };
}

/** Make sure result is JSON-serializable (strip Figma node refs etc) */
function sanitize(val) {
  if (val === null || val === undefined) return val;
  try { return JSON.parse(JSON.stringify(val)); } catch { return String(val); }
}

// ── UI messages ───────────────────────────────────────────────────────────────

figma.ui.onmessage = (msg) => {
  if (msg.type === 'RECONNECT') { ws?.close(); connect(); }
  if (msg.type === 'CLOSE')     { figma.closePlugin(); }
};
