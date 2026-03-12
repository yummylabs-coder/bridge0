/**
 * Bridge Design Review
 * Automated quality checks against design system gates.
 */

const fs = require('fs');
const path = require('path');
const { sendScript, sendAction } = require('./utils');

const GATES = ['tokens', 'naming', 'layout', 'spacing', 'textStyles'];

async function runReview(frameId, ui) {
  // 1. Resolve target frame
  if (!frameId) {
    ui.log('No frameId provided, using current selection…');
    const sel = await sendAction('getSelection');
    if (!sel || sel.length === 0) {
      ui.err('Nothing selected in Figma. Select a frame or pass a frameId.');
      return null;
    }
    frameId = sel[0].id;
    ui.ok(`Using selected frame: "${sel[0].name}" (${frameId})`);
  }

  // 2. Deep audit walk
  ui.log('Auditing frame tree…');
  const auditCode = `return (async function() {
  var target = figma.getNodeById("${frameId}");
  if (!target) throw new Error("Frame not found: ${frameId}");

  var results = [];
  var defaultNameRe = /^(Frame|Rectangle|Group|Ellipse|Line|Vector|Text|Section|Polygon|Star|Boolean)\\s+\\d+$/;

  function audit(node, parentId) {
    var entry = {
      id: node.id,
      name: node.name,
      type: node.type,
      parentId: parentId,
      isDefaultName: defaultNameRe.test(node.name),
      hasBoundFills: false,
      hasBoundStrokes: false,
      hasTextStyleId: false,
      hasFills: false,
      layoutMode: null,
      itemSpacing: null,
      childCount: 0,
    };

    if (node.fills && node.fills.length > 0 && node.fills[0].visible !== false) {
      entry.hasFills = true;
      try {
        var bv = node.boundVariables;
        if (bv && bv.fills && bv.fills.length > 0) entry.hasBoundFills = true;
      } catch (e) {}
    }

    if (node.strokes && node.strokes.length > 0) {
      try {
        var bv = node.boundVariables;
        if (bv && bv.strokes && bv.strokes.length > 0) entry.hasBoundStrokes = true;
      } catch (e) {}
    }

    if (node.type === "TEXT") {
      entry.hasTextStyleId = !!node.textStyleId && node.textStyleId !== "";
    }

    if (node.layoutMode) entry.layoutMode = node.layoutMode;
    if (node.itemSpacing !== undefined) entry.itemSpacing = node.itemSpacing;
    if (node.children) entry.childCount = node.children.length;

    results.push(entry);

    if (node.children && results.length < 500) {
      for (var i = 0; i < node.children.length; i++) {
        if (results.length >= 500) break;
        audit(node.children[i], node.id);
      }
    }
  }

  audit(target, null);
  return { frameName: target.name, nodes: results };
})();`;

  const auditData = await sendScript(auditCode);
  const nodes = auditData.nodes;

  ui.ok(`Audited ${nodes.length} nodes in "${auditData.frameName}"`);

  // 3. Run checks
  const report = {
    frame: { id: frameId, name: auditData.frameName },
    timestamp: new Date().toISOString(),
    gates: {},
    summary: { pass: 0, warn: 0, fail: 0 },
  };

  // Gate 1: Token usage
  const unboundFills = nodes.filter(n => n.hasFills && !n.hasBoundFills && n.type !== 'TEXT');
  report.gates.tokens = {
    status: score(unboundFills.length),
    violations: unboundFills.length,
    details: unboundFills.slice(0, 10).map(n => `${n.name} (${n.id})`),
  };

  // Gate 2: Naming
  const defaultNames = nodes.filter(n => n.isDefaultName);
  report.gates.naming = {
    status: score(defaultNames.length),
    violations: defaultNames.length,
    details: defaultNames.slice(0, 10).map(n => `${n.name} (${n.id})`),
  };

  // Gate 3: Layout
  const noLayout = nodes.filter(n =>
    (n.type === 'FRAME' || n.type === 'GROUP') && n.childCount > 0 && !n.layoutMode
  );
  report.gates.layout = {
    status: score(noLayout.length),
    violations: noLayout.length,
    details: noLayout.slice(0, 10).map(n => `${n.name} (${n.id}) — ${n.childCount} children, no auto-layout`),
  };

  // Gate 4: Spacing consistency
  const spacingByParent = {};
  for (const n of nodes) {
    if (n.parentId && n.itemSpacing !== null) {
      if (!spacingByParent[n.parentId]) spacingByParent[n.parentId] = new Set();
      spacingByParent[n.parentId].add(n.itemSpacing);
    }
  }
  const inconsistentParents = Object.entries(spacingByParent).filter(([, s]) => s.size > 2);
  report.gates.spacing = {
    status: score(inconsistentParents.length),
    violations: inconsistentParents.length,
    details: inconsistentParents.slice(0, 5).map(([pid, spacings]) => {
      const parent = nodes.find(n => n.id === pid);
      return `${parent?.name || pid} — ${[...spacings].join(', ')}px`;
    }),
  };

  // Gate 5: Text styles
  const textNodes = nodes.filter(n => n.type === 'TEXT');
  const unstyledText = textNodes.filter(n => !n.hasTextStyleId);
  report.gates.textStyles = {
    status: score(unstyledText.length),
    violations: unstyledText.length,
    details: unstyledText.slice(0, 10).map(n => `${n.name} (${n.id})`),
  };

  // Summary
  for (const gate of Object.values(report.gates)) {
    report.summary[gate.status]++;
  }

  // 4. Screenshot
  try {
    const res = await fetch('http://localhost:9001/screenshot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nodeId: frameId }),
    });
    const ssData = await res.json();
    if (ssData.ok) report.screenshot = ssData.path;
  } catch { /* screenshot is optional */ }

  // 5. Save report
  const reviewsDir = path.join(process.cwd(), '.bridge', 'reviews');
  fs.mkdirSync(reviewsDir, { recursive: true });
  const filename = `${Date.now()}_report.json`;
  const reportPath = path.join(reviewsDir, filename);
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

  // 6. Print results
  ui.log('');
  ui.log(`Design Review: "${auditData.frameName}"`);
  ui.log('─'.repeat(50));

  const icons = { pass: '✓', warn: '⚠', fail: '✕' };
  const colors = { pass: 'green', warn: 'yellow', fail: 'red' };

  for (const [name, gate] of Object.entries(report.gates)) {
    const icon = icons[gate.status];
    const label = name.charAt(0).toUpperCase() + name.slice(1);
    ui.log(`  ${icon} ${label}: ${gate.violations} violation(s)`);
    if (gate.violations > 0 && gate.details.length > 0) {
      gate.details.forEach(d => ui.dim(`    → ${d}`));
    }
  }

  ui.log('─'.repeat(50));
  ui.log(`  PASS: ${report.summary.pass}  WARN: ${report.summary.warn}  FAIL: ${report.summary.fail}`);
  ui.dim(`  Report saved → ${reportPath}`);

  return report;
}

function score(violations) {
  if (violations === 0) return 'pass';
  if (violations <= 3) return 'warn';
  return 'fail';
}

module.exports = { runReview };
