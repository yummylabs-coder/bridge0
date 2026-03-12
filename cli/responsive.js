/**
 * Bridge Responsive Cloning
 * Clone a desktop frame into mobile (375px) and tablet (768px) variants.
 */

const { sendScript, sendAction } = require('./utils');

const BREAKPOINTS = [
  { name: 'Tablet', width: 768, paddingScale: 0.8, reflowThreshold: null },
  { name: 'Mobile', width: 375, paddingScale: 0.6, reflowThreshold: 3 },
];

async function generateResponsive(frameId, ui) {
  if (!frameId) {
    ui.err('Usage: bridge responsive <frameId>');
    return null;
  }

  // Validate frame exists
  const nodeInfo = await sendAction('getNodeInfo', { nodeId: frameId });
  if (!nodeInfo) {
    ui.err(`Frame not found: ${frameId}`);
    return null;
  }
  ui.ok(`Source frame: "${nodeInfo.name}" (${nodeInfo.width}x${nodeInfo.height})`);

  const results = [];

  for (const bp of BREAKPOINTS) {
    ui.log(`Generating ${bp.name} variant (${bp.width}px)…`);

    const code = `return (async function() {
  var src = figma.getNodeById("${frameId}");
  if (!src) throw new Error("Frame not found");

  var clone = src.clone();
  clone.name = src.name + " — ${bp.name}";
  clone.x = src.x + src.width + 100 + ${results.length} * (${bp.width} + 100);
  clone.y = src.y;

  // Resize to target width
  clone.resize(${bp.width}, clone.height);

  ${bp.reflowThreshold ? `
  // Reflow: convert wide HORIZONTAL layouts to VERTICAL for mobile
  function reflowChildren(node, depth) {
    if (depth > 6) return;
    if (node.children) {
      for (var i = 0; i < node.children.length; i++) {
        var child = node.children[i];
        if (child.layoutMode === "HORIZONTAL" && child.children && child.children.length >= ${bp.reflowThreshold}) {
          child.layoutMode = "VERTICAL";
        }
        reflowChildren(child, depth + 1);
      }
    }
  }
  reflowChildren(clone, 0);
  ` : '// Tablet: auto-layout handles reflow naturally'}

  // Scale padding
  function scalePadding(node, factor, depth) {
    if (depth > 6) return;
    if (node.paddingLeft !== undefined) {
      node.paddingLeft = Math.max(8, Math.round(node.paddingLeft * factor));
      node.paddingRight = Math.max(8, Math.round(node.paddingRight * factor));
      node.paddingTop = Math.max(8, Math.round(node.paddingTop * factor));
      node.paddingBottom = Math.max(8, Math.round(node.paddingBottom * factor));
    }
    if (node.itemSpacing !== undefined && node.itemSpacing > 0) {
      node.itemSpacing = Math.max(4, Math.round(node.itemSpacing * factor));
    }
    if (node.children) {
      for (var i = 0; i < node.children.length; i++) {
        scalePadding(node.children[i], factor, depth + 1);
      }
    }
  }
  scalePadding(clone, ${bp.paddingScale}, 0);

  ${bp.reflowThreshold ? `
  // Reduce large font sizes for mobile
  function scaleFonts(node, depth) {
    if (depth > 8) return;
    if (node.type === "TEXT" && node.fontSize > 24) {
      node.fontSize = Math.round(node.fontSize * 0.8);
    }
    if (node.children) {
      for (var i = 0; i < node.children.length; i++) {
        scaleFonts(node.children[i], depth + 1);
      }
    }
  }
  scaleFonts(clone, 0);
  ` : ''}

  return {
    success: true,
    cloneId: clone.id,
    cloneName: clone.name,
    width: ${bp.width},
  };
})();`;

    const result = await sendScript(code);
    results.push(result);
    ui.ok(`${bp.name}: "${result.cloneName}" (${result.cloneId})`);
  }

  // Screenshot all variants
  try {
    await fetch('http://localhost:9001/screenshot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nodeId: frameId }),
    });
    for (const r of results) {
      await fetch('http://localhost:9001/screenshot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nodeId: r.cloneId }),
      });
    }
    ui.dim('  Screenshots saved to .bridge/screenshots/');
  } catch { /* optional */ }

  ui.ok(`Responsive variants created: Desktop + ${results.map(r => r.cloneName).join(' + ')}`);
  return results;
}

module.exports = { generateResponsive };
