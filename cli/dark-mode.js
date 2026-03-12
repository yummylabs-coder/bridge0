/**
 * Bridge Dark Mode Generator
 * Clone a frame and switch its variable mode to dark.
 */

const { sendScript } = require('./utils');

async function generateDarkMode(frameId, ui) {
  if (!frameId) {
    ui.err('Usage: bridge dark-mode <frameId>');
    return null;
  }

  // 1. Discover variable collections and their modes
  ui.log('Scanning variable collections for dark mode…');

  const collectionsCode = `return (async function() {
  var collections = await figma.variables.getLocalVariableCollectionsAsync();
  return collections.map(function(c) {
    return { id: c.id, name: c.name, modes: c.modes };
  });
})();`;

  const collections = await sendScript(collectionsCode);

  // 2. Find dark mode
  let darkModeId = null;
  let darkCollectionId = null;
  let darkModeName = null;

  for (const col of collections) {
    if (col.modes.length <= 1) continue;
    for (const mode of col.modes) {
      if (/dark/i.test(mode.name)) {
        darkModeId = mode.modeId;
        darkCollectionId = col.id;
        darkModeName = mode.name;
        break;
      }
    }
    if (darkModeId) break;
  }

  if (!darkModeId) {
    ui.err('No dark mode found in your variable collections.');
    ui.log('');
    ui.log('To add dark mode:');
    ui.log('  1. Open your DS library in Figma');
    ui.log('  2. Go to Local Variables');
    ui.log('  3. Add a mode column named "Dark" to your color collection');
    ui.log('  4. Set dark values for each color variable');
    ui.log('  5. Re-run: bridge dark-mode <frameId>');
    return null;
  }

  ui.ok(`Found dark mode: "${darkModeName}" in collection "${collections.find(c => c.id === darkCollectionId).name}"`);

  // 3. Clone frame and set dark mode
  ui.log('Generating dark variant…');

  const cloneCode = `return (async function() {
  var src = figma.getNodeById("${frameId}");
  if (!src) throw new Error("Frame not found: ${frameId}");

  var clone = src.clone();
  clone.name = src.name + " — Dark";
  clone.x = src.x + src.width + 100;
  clone.y = src.y;

  // Set explicit variable mode — cascades to all descendants
  clone.setExplicitVariableModeForCollection("${darkCollectionId}", "${darkModeId}");

  return {
    success: true,
    sourceId: src.id,
    sourceName: src.name,
    cloneId: clone.id,
    cloneName: clone.name,
  };
})();`;

  const result = await sendScript(cloneCode);

  ui.ok(`Dark variant created: "${result.cloneName}" (${result.cloneId})`);
  ui.dim(`  Original: "${result.sourceName}" (${result.sourceId})`);
  ui.dim(`  Dark clone positioned ${100}px to the right`);

  // 4. Screenshot both
  try {
    await fetch('http://localhost:9001/screenshot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nodeId: result.sourceId }),
    });
    await fetch('http://localhost:9001/screenshot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nodeId: result.cloneId }),
    });
    ui.dim('  Screenshots saved to .bridge/screenshots/');
  } catch { /* screenshots optional */ }

  return result;
}

module.exports = { generateDarkMode };
