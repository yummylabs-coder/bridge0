/**
 * Bridge DS Creator
 * Creates a design system in Figma from a JSON spec.
 *
 * Spec format:
 * {
 *   "name": "MyDS",
 *   "colors": { "primary": "#2563EB", ... },
 *   "spacing": [4, 8, 12, 16, 24, 32, 48, 64],
 *   "radii": [4, 8, 12, 16, 9999],
 *   "typography": {
 *     "heading-xl": { "family": "Inter", "style": "Bold", "size": 48 },
 *     ...
 *   }
 * }
 */

const { sendScript } = require('./utils');

async function createDesignSystem(spec, ui) {
  const name = spec.name || 'Design System';

  // ── Step 1: Create color variable collection ──
  if (spec.colors && Object.keys(spec.colors).length > 0) {
    ui.log(`Creating color collection (${Object.keys(spec.colors).length} colors)…`);

    const colorEntries = Object.entries(spec.colors).map(([n, hex]) => {
      const r = parseInt(hex.slice(1, 3), 16) / 255;
      const g = parseInt(hex.slice(3, 5), 16) / 255;
      const b = parseInt(hex.slice(5, 7), 16) / 255;
      const a = hex.length > 7 ? parseInt(hex.slice(7, 9), 16) / 255 : 1;
      return { name: n, r, g, b, a };
    });

    const code = `return (async function() {
  var collection = figma.variables.createVariableCollection("${name}/Colors");
  var modeId = collection.modes[0].modeId;
  var created = [];
  var colors = ${JSON.stringify(colorEntries)};

  for (var i = 0; i < colors.length; i++) {
    var c = colors[i];
    var v = figma.variables.createVariable(c.name, collection, "COLOR");
    v.setValueForMode(modeId, { r: c.r, g: c.g, b: c.b, a: c.a });
    created.push({ id: v.id, name: v.name, key: v.key });
  }
  return { collection: collection.name, count: created.length, variables: created };
})();`;

    const result = await sendScript(code);
    ui.ok(`Colors: ${result.count} variables created in "${result.collection}"`);
  }

  // ── Step 2: Create spacing variable collection ──
  if (spec.spacing && spec.spacing.length > 0) {
    ui.log(`Creating spacing collection (${spec.spacing.length} tokens)…`);

    const code = `return (async function() {
  var collection = figma.variables.createVariableCollection("${name}/Spacing");
  var modeId = collection.modes[0].modeId;
  var created = [];
  var values = ${JSON.stringify(spec.spacing)};

  for (var i = 0; i < values.length; i++) {
    var v = figma.variables.createVariable("spacing/" + values[i], collection, "FLOAT");
    v.setValueForMode(modeId, values[i]);
    created.push({ id: v.id, name: v.name, key: v.key });
  }
  return { collection: collection.name, count: created.length, variables: created };
})();`;

    const result = await sendScript(code);
    ui.ok(`Spacing: ${result.count} variables created in "${result.collection}"`);
  }

  // ── Step 3: Create radii variable collection ──
  if (spec.radii && spec.radii.length > 0) {
    ui.log(`Creating radii collection (${spec.radii.length} tokens)…`);

    const code = `return (async function() {
  var collection = figma.variables.createVariableCollection("${name}/Radii");
  var modeId = collection.modes[0].modeId;
  var created = [];
  var values = ${JSON.stringify(spec.radii)};

  for (var i = 0; i < values.length; i++) {
    var label = values[i] === 9999 ? "full" : String(values[i]);
    var v = figma.variables.createVariable("radius/" + label, collection, "FLOAT");
    v.setValueForMode(modeId, values[i]);
    created.push({ id: v.id, name: v.name, key: v.key });
  }
  return { collection: collection.name, count: created.length, variables: created };
})();`;

    const result = await sendScript(code);
    ui.ok(`Radii: ${result.count} variables created in "${result.collection}"`);
  }

  // ── Step 4: Create text styles ──
  if (spec.typography && Object.keys(spec.typography).length > 0) {
    ui.log(`Creating text styles (${Object.keys(spec.typography).length} styles)…`);

    const entries = Object.entries(spec.typography).map(([n, t]) => ({
      name: n,
      family: t.family || 'Inter',
      style: t.style || 'Regular',
      size: t.size || 16,
      lineHeight: t.lineHeight || null,
      letterSpacing: t.letterSpacing || null,
    }));

    const code = `return (async function() {
  var entries = ${JSON.stringify(entries)};
  var created = [];

  for (var i = 0; i < entries.length; i++) {
    var e = entries[i];
    await figma.loadFontAsync({ family: e.family, style: e.style });
    var style = figma.createTextStyle();
    style.name = e.name;
    style.fontName = { family: e.family, style: e.style };
    style.fontSize = e.size;
    if (e.lineHeight) {
      style.lineHeight = typeof e.lineHeight === 'number'
        ? { value: e.lineHeight, unit: "PIXELS" }
        : { value: parseFloat(e.lineHeight), unit: "PERCENT" };
    }
    if (e.letterSpacing) {
      style.letterSpacing = { value: e.letterSpacing, unit: "PIXELS" };
    }
    created.push({ id: style.id, name: style.name, key: style.key });
  }
  return { count: created.length, styles: created };
})();`;

    const result = await sendScript(code);
    ui.ok(`Typography: ${result.count} text styles created`);
  }

  // ── Step 5: Create showcase frame ──
  ui.log('Creating token showcase frame…');

  const showcaseColors = spec.colors
    ? Object.entries(spec.colors).slice(0, 12).map(([n, hex]) => ({ name: n, hex }))
    : [];
  const showcaseSpacing = spec.spacing || [];

  const code = `return (async function() {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  await figma.loadFontAsync({ family: "Inter", style: "Bold" });

  var page = figma.currentPage;
  var frame = figma.createFrame();
  frame.name = "${name} — Token Showcase";
  frame.resize(900, 10);
  frame.layoutMode = "VERTICAL";
  frame.primaryAxisSizingMode = "AUTO";
  frame.counterAxisSizingMode = "FIXED";
  frame.paddingTop = frame.paddingBottom = 48;
  frame.paddingLeft = frame.paddingRight = 48;
  frame.itemSpacing = 32;
  frame.fills = [figma.util.solidPaint("#FFFFFF")];
  page.appendChild(frame);

  // Title
  var title = figma.createText();
  title.characters = "${name}";
  title.fontSize = 36;
  title.fontName = { family: "Inter", style: "Bold" };
  frame.appendChild(title);
  title.layoutSizingHorizontal = "FILL";

  // Color swatches
  var colors = ${JSON.stringify(showcaseColors)};
  if (colors.length > 0) {
    var colorSection = figma.createFrame();
    colorSection.name = "Colors";
    colorSection.resize(100, 10);
    colorSection.layoutMode = "VERTICAL";
    colorSection.primaryAxisSizingMode = "AUTO";
    colorSection.counterAxisSizingMode = "FIXED";
    colorSection.itemSpacing = 12;
    colorSection.fills = [];
    frame.appendChild(colorSection);
    colorSection.layoutSizingHorizontal = "FILL";

    var colorLabel = figma.createText();
    colorLabel.characters = "Colors";
    colorLabel.fontSize = 20;
    colorLabel.fontName = { family: "Inter", style: "Bold" };
    colorSection.appendChild(colorLabel);

    var swatchRow = figma.createFrame();
    swatchRow.name = "Swatches";
    swatchRow.resize(100, 10);
    swatchRow.layoutMode = "HORIZONTAL";
    swatchRow.primaryAxisSizingMode = "AUTO";
    swatchRow.counterAxisSizingMode = "AUTO";
    swatchRow.itemSpacing = 12;
    swatchRow.layoutWrap = "WRAP";
    swatchRow.fills = [];
    colorSection.appendChild(swatchRow);
    swatchRow.layoutSizingHorizontal = "FILL";

    for (var i = 0; i < colors.length; i++) {
      var swatch = figma.createFrame();
      swatch.name = colors[i].name;
      swatch.resize(80, 80);
      swatch.layoutMode = "VERTICAL";
      swatch.primaryAxisSizingMode = "FIXED";
      swatch.counterAxisSizingMode = "FIXED";
      swatch.primaryAxisAlignItems = "MAX";
      swatch.paddingBottom = 6;
      swatch.counterAxisAlignItems = "CENTER";
      swatch.cornerRadius = 8;
      swatch.fills = [figma.util.solidPaint(colors[i].hex)];
      swatchRow.appendChild(swatch);

      var label = figma.createText();
      label.characters = colors[i].name;
      label.fontSize = 9;
      label.fills = [figma.util.solidPaint("#FFFFFF")];
      swatch.appendChild(label);
    }
  }

  // Spacing scale
  var spacingValues = ${JSON.stringify(showcaseSpacing)};
  if (spacingValues.length > 0) {
    var spacingSection = figma.createFrame();
    spacingSection.name = "Spacing";
    spacingSection.resize(100, 10);
    spacingSection.layoutMode = "VERTICAL";
    spacingSection.primaryAxisSizingMode = "AUTO";
    spacingSection.counterAxisSizingMode = "FIXED";
    spacingSection.itemSpacing = 12;
    spacingSection.fills = [];
    frame.appendChild(spacingSection);
    spacingSection.layoutSizingHorizontal = "FILL";

    var spacingLabel = figma.createText();
    spacingLabel.characters = "Spacing Scale";
    spacingLabel.fontSize = 20;
    spacingLabel.fontName = { family: "Inter", style: "Bold" };
    spacingSection.appendChild(spacingLabel);

    var barRow = figma.createFrame();
    barRow.name = "Bars";
    barRow.resize(100, 10);
    barRow.layoutMode = "VERTICAL";
    barRow.primaryAxisSizingMode = "AUTO";
    barRow.counterAxisSizingMode = "FIXED";
    barRow.itemSpacing = 8;
    barRow.fills = [];
    spacingSection.appendChild(barRow);
    barRow.layoutSizingHorizontal = "FILL";

    for (var i = 0; i < spacingValues.length; i++) {
      var row = figma.createFrame();
      row.name = "spacing/" + spacingValues[i];
      row.resize(100, 24);
      row.layoutMode = "HORIZONTAL";
      row.primaryAxisSizingMode = "FIXED";
      row.counterAxisSizingMode = "FIXED";
      row.counterAxisAlignItems = "CENTER";
      row.itemSpacing = 8;
      row.fills = [];
      barRow.appendChild(row);
      row.layoutSizingHorizontal = "FILL";

      var bar = figma.createFrame();
      bar.name = "bar";
      bar.resize(spacingValues[i] * 4, 16);
      bar.cornerRadius = 4;
      bar.fills = [figma.util.solidPaint("#3B82F6")];
      row.appendChild(bar);

      var valLabel = figma.createText();
      valLabel.characters = String(spacingValues[i]) + "px";
      valLabel.fontSize = 12;
      row.appendChild(valLabel);
    }
  }

  return { success: true, frameId: frame.id, name: frame.name };
})();`;

  const result = await sendScript(code);
  ui.ok(`Showcase frame created: "${result.name}" (${result.frameId})`);

  ui.ok(`Design system "${name}" created successfully!`);
}

module.exports = { createDesignSystem };
