/**
 * Bridge Snapshots — Iteration Timeline
 * View auto-captured state after each design step.
 */

const fs = require('fs');
const path = require('path');

function listSessions(ui) {
  const snapshotsDir = path.join(process.cwd(), '.bridge', 'snapshots');

  if (!fs.existsSync(snapshotsDir)) {
    ui.log('No snapshots yet. Snapshots are captured automatically when using --snapshot flag.');
    return null;
  }

  const sessions = fs.readdirSync(snapshotsDir)
    .filter(d => fs.statSync(path.join(snapshotsDir, d)).isDirectory())
    .sort()
    .reverse();

  if (sessions.length === 0) {
    ui.log('No snapshot sessions found.');
    return null;
  }

  ui.log(`\nSnapshot Sessions (${sessions.length}):`);
  ui.log('─'.repeat(50));

  for (const session of sessions) {
    const sessionDir = path.join(snapshotsDir, session);
    const steps = fs.readdirSync(sessionDir).filter(f => f.endsWith('.json')).sort();
    const first = steps.length > 0 ? readStep(path.join(sessionDir, steps[0])) : null;
    const last = steps.length > 0 ? readStep(path.join(sessionDir, steps[steps.length - 1])) : null;

    const timeRange = first && last
      ? `${formatTime(first.timestamp)} → ${formatTime(last.timestamp)}`
      : 'empty';

    ui.log(`  ${session}  ${steps.length} step(s)  ${timeRange}`);
  }

  ui.log('');
  ui.log('View a session: bridge snapshots view <session-id>');
  return sessions;
}

function viewSession(sessionId, ui) {
  const sessionDir = path.join(process.cwd(), '.bridge', 'snapshots', sessionId);

  if (!fs.existsSync(sessionDir)) {
    ui.err(`Session not found: ${sessionId}`);
    return null;
  }

  const steps = fs.readdirSync(sessionDir)
    .filter(f => f.endsWith('.json'))
    .sort();

  if (steps.length === 0) {
    ui.log('Session is empty — no steps recorded.');
    return null;
  }

  ui.log(`\nSession: ${sessionId} (${steps.length} steps)`);
  ui.log('─'.repeat(60));

  for (const stepFile of steps) {
    const step = readStep(path.join(sessionDir, stepFile));
    if (!step) continue;

    const time = formatTime(step.timestamp);
    const cmd = step.command || 'unknown';
    const screenshot = step.screenshotPath ? ' [screenshot]' : '';

    ui.log(`  Step ${step.step}  ${time}  ${cmd}${screenshot}`);

    if (step.tree) {
      const nodeCount = countTreeNodes(step.tree);
      ui.dim(`    ${nodeCount} nodes in tree`);
    }
  }

  ui.log('─'.repeat(60));
  return steps;
}

function readStep(filepath) {
  try {
    return JSON.parse(fs.readFileSync(filepath, 'utf8'));
  } catch {
    return null;
  }
}

function formatTime(ts) {
  if (!ts) return '?';
  const d = new Date(ts);
  return d.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function countTreeNodes(node) {
  let count = 1;
  if (node.children) node.children.forEach(c => { count += countTreeNodes(c); });
  return count;
}

module.exports = { listSessions, viewSession };
