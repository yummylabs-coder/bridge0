/**
 * Bridge CLI — Shared Utilities
 * Common functions used across all CLI feature modules.
 */

const fs = require('fs');
const path = require('path');

const COMMAND_URL = 'http://localhost:9001/command';

async function sendScript(code, opts = {}) {
  const payload = { action: 'runScript', code };
  if (opts.clientId) payload.clientId = opts.clientId;
  if (opts.diff) payload.diff = true;
  if (opts.snapshot) payload.snapshot = true;

  const res = await fetch(COMMAND_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || 'Script failed');
  return data.result;
}

async function sendAction(action, params = {}) {
  const res = await fetch(COMMAND_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...params }),
  });
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || `Action "${action}" failed`);
  return data.result;
}

function loadRegistry(registriesDir, name) {
  try {
    return JSON.parse(fs.readFileSync(path.join(registriesDir, `${name}.json`), 'utf8'));
  } catch {
    return [];
  }
}

function findColorKey(variables, ...patterns) {
  for (const pattern of patterns) {
    const re = new RegExp(pattern, 'i');
    const found = variables.find(v => v.resolvedType === 'COLOR' && re.test(v.name));
    if (found) return found.key;
  }
  return null;
}

function findSpacingKey(variables, target) {
  const floats = variables.filter(v => v.resolvedType === 'FLOAT');
  const exact = floats.find(v => v.name.includes(String(target)));
  if (exact) return exact.key;
  for (const v of floats) {
    const firstMode = Object.keys(v.values || {})[0];
    if (firstMode && v.values[firstMode] === target) return v.key;
  }
  return null;
}

async function checkServer() {
  const res = await fetch('http://localhost:9001/health');
  const data = await res.json();
  if (!data.clients || data.clients.length === 0) {
    throw new Error('No Figma plugin connected. Open Figma and run the Bridge plugin.');
  }
  return data;
}

module.exports = {
  COMMAND_URL,
  sendScript,
  sendAction,
  loadRegistry,
  findColorKey,
  findSpacingKey,
  checkServer,
};
