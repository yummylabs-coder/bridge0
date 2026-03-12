/**
 * Bridge Component Scaffolder
 * Generates base Figma components using DS tokens from registries.
 */

const { sendScript, loadRegistry, findColorKey, findSpacingKey } = require('./utils');

const AVAILABLE_SCAFFOLDS = ['button', 'input', 'card', 'badge', 'avatar', 'chip'];

async function scaffoldComponent(name, registriesDir, ui) {
  const lowerName = name.toLowerCase();

  if (!AVAILABLE_SCAFFOLDS.includes(lowerName)) {
    ui.err(`Unknown scaffold: "${name}"`);
    ui.log(`Available: ${AVAILABLE_SCAFFOLDS.join(', ')}`);
    return;
  }

  const variables = loadRegistry(registriesDir, 'variables');

  // Find common token keys
  const primaryColorKey = findColorKey(variables, 'primary', 'brand', 'accent', 'blue');
  const bgColorKey = findColorKey(variables, 'background', 'surface', 'bg', 'white');
  const textColorKey = findColorKey(variables, 'text.*primary', 'foreground', 'on.surface', 'black');
  const borderColorKey = findColorKey(variables, 'border', 'outline', 'separator', 'gray.*200', 'grey.*200');

  const tokenHints = {
    primaryColor: primaryColorKey,
    bgColor: bgColorKey,
    textColor: textColorKey,
    borderColor: borderColorKey,
  };

  switch (lowerName) {
    case 'button':  await scaffoldButton(tokenHints, ui);  break;
    case 'input':   await scaffoldInput(tokenHints, ui);   break;
    case 'card':    await scaffoldCard(tokenHints, ui);    break;
    case 'badge':   await scaffoldBadge(tokenHints, ui);   break;
    case 'avatar':  await scaffoldAvatar(tokenHints, ui);  break;
    case 'chip':    await scaffoldChip(tokenHints, ui);    break;
  }
}

// ── Scaffold: Button ──

async function scaffoldButton(tokens, ui) {
  const bindPrimary = tokens.primaryColor
    ? `var primaryVar = await figma.variables.importVariableByKeyAsync("${tokens.primaryColor}");
    var paint = figma.util.solidPaint("#2563EB");
    paint = figma.variables.setBoundVariableForPaint(paint, "color", primaryVar);
    btn.fills = [paint];`
    : `btn.fills = [figma.util.solidPaint("#2563EB")];`;

  const code = `return (async function() {
  await figma.loadFontAsync({ family: "Inter", style: "Medium" });
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });

  // Create component set frame
  var compSet = figma.createFrame();
  compSet.name = "Button";
  compSet.resize(600, 10);
  compSet.layoutMode = "HORIZONTAL";
  compSet.primaryAxisSizingMode = "AUTO";
  compSet.counterAxisSizingMode = "AUTO";
  compSet.itemSpacing = 24;
  compSet.fills = [];
  figma.currentPage.appendChild(compSet);

  // --- Primary variant ---
  var btn = figma.createComponent();
  btn.name = "Variant=Primary";
  btn.resize(120, 40);
  btn.layoutMode = "HORIZONTAL";
  btn.primaryAxisSizingMode = "AUTO";
  btn.counterAxisSizingMode = "FIXED";
  btn.paddingLeft = btn.paddingRight = 20;
  btn.counterAxisAlignItems = "CENTER";
  btn.primaryAxisAlignItems = "CENTER";
  btn.cornerRadius = 8;
  btn.itemSpacing = 8;
  ${bindPrimary}
  compSet.appendChild(btn);

  var label = figma.createText();
  label.characters = "Button";
  label.fontSize = 14;
  label.fontName = { family: "Inter", style: "Medium" };
  label.fills = [figma.util.solidPaint("#FFFFFF")];
  btn.appendChild(label);

  // --- Secondary variant ---
  var btnSec = figma.createComponent();
  btnSec.name = "Variant=Secondary";
  btnSec.resize(120, 40);
  btnSec.layoutMode = "HORIZONTAL";
  btnSec.primaryAxisSizingMode = "AUTO";
  btnSec.counterAxisSizingMode = "FIXED";
  btnSec.paddingLeft = btnSec.paddingRight = 20;
  btnSec.counterAxisAlignItems = "CENTER";
  btnSec.primaryAxisAlignItems = "CENTER";
  btnSec.cornerRadius = 8;
  btnSec.itemSpacing = 8;
  btnSec.fills = [figma.util.solidPaint("#F3F4F6")];
  compSet.appendChild(btnSec);

  var labelSec = figma.createText();
  labelSec.characters = "Button";
  labelSec.fontSize = 14;
  labelSec.fontName = { family: "Inter", style: "Medium" };
  labelSec.fills = [figma.util.solidPaint("#1F2937")];
  btnSec.appendChild(labelSec);

  // --- Ghost variant ---
  var btnGhost = figma.createComponent();
  btnGhost.name = "Variant=Ghost";
  btnGhost.resize(120, 40);
  btnGhost.layoutMode = "HORIZONTAL";
  btnGhost.primaryAxisSizingMode = "AUTO";
  btnGhost.counterAxisSizingMode = "FIXED";
  btnGhost.paddingLeft = btnGhost.paddingRight = 20;
  btnGhost.counterAxisAlignItems = "CENTER";
  btnGhost.primaryAxisAlignItems = "CENTER";
  btnGhost.cornerRadius = 8;
  btnGhost.itemSpacing = 8;
  btnGhost.fills = [];
  compSet.appendChild(btnGhost);

  var labelGhost = figma.createText();
  labelGhost.characters = "Button";
  labelGhost.fontSize = 14;
  labelGhost.fontName = { family: "Inter", style: "Medium" };
  labelGhost.fills = [figma.util.solidPaint("#2563EB")];
  btnGhost.appendChild(labelGhost);

  return { success: true, frameId: compSet.id, variants: 3 };
})();`;

  const result = await sendScript(code);
  ui.ok(`Button component created with ${result.variants} variants (${result.frameId})`);
}

// ── Scaffold: Input ──

async function scaffoldInput(tokens, ui) {
  const code = `return (async function() {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  await figma.loadFontAsync({ family: "Inter", style: "Medium" });

  var comp = figma.createComponent();
  comp.name = "Input";
  comp.resize(280, 10);
  comp.layoutMode = "VERTICAL";
  comp.primaryAxisSizingMode = "AUTO";
  comp.counterAxisSizingMode = "FIXED";
  comp.itemSpacing = 6;
  comp.fills = [];
  figma.currentPage.appendChild(comp);

  var label = figma.createText();
  label.characters = "Label";
  label.fontSize = 13;
  label.fontName = { family: "Inter", style: "Medium" };
  label.fills = [figma.util.solidPaint("#374151")];
  comp.appendChild(label);
  label.layoutSizingHorizontal = "FILL";

  var inputFrame = figma.createFrame();
  inputFrame.name = "Input Field";
  inputFrame.resize(280, 40);
  inputFrame.layoutMode = "HORIZONTAL";
  inputFrame.primaryAxisSizingMode = "FIXED";
  inputFrame.counterAxisSizingMode = "FIXED";
  inputFrame.paddingLeft = inputFrame.paddingRight = 12;
  inputFrame.counterAxisAlignItems = "CENTER";
  inputFrame.cornerRadius = 8;
  inputFrame.fills = [figma.util.solidPaint("#FFFFFF")];
  inputFrame.strokes = [figma.util.solidPaint("#D1D5DB")];
  inputFrame.strokeWeight = 1;
  comp.appendChild(inputFrame);
  inputFrame.layoutSizingHorizontal = "FILL";

  var placeholder = figma.createText();
  placeholder.characters = "Placeholder text";
  placeholder.fontSize = 14;
  placeholder.fills = [figma.util.solidPaint("#9CA3AF")];
  inputFrame.appendChild(placeholder);

  return { success: true, componentId: comp.id };
})();`;

  const result = await sendScript(code);
  ui.ok(`Input component created (${result.componentId})`);
}

// ── Scaffold: Card ──

async function scaffoldCard(tokens, ui) {
  const code = `return (async function() {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  await figma.loadFontAsync({ family: "Inter", style: "SemiBold" });

  var comp = figma.createComponent();
  comp.name = "Card";
  comp.resize(360, 10);
  comp.layoutMode = "VERTICAL";
  comp.primaryAxisSizingMode = "AUTO";
  comp.counterAxisSizingMode = "FIXED";
  comp.paddingTop = comp.paddingBottom = 24;
  comp.paddingLeft = comp.paddingRight = 24;
  comp.itemSpacing = 12;
  comp.cornerRadius = 12;
  comp.fills = [figma.util.solidPaint("#FFFFFF")];
  comp.strokes = [figma.util.solidPaint("#E5E7EB")];
  comp.strokeWeight = 1;
  figma.currentPage.appendChild(comp);

  var title = figma.createText();
  title.characters = "Card Title";
  title.fontSize = 18;
  title.fontName = { family: "Inter", style: "SemiBold" };
  comp.appendChild(title);
  title.layoutSizingHorizontal = "FILL";

  var body = figma.createText();
  body.characters = "Card description text goes here.";
  body.fontSize = 14;
  body.fills = [figma.util.solidPaint("#6B7280")];
  comp.appendChild(body);
  body.layoutSizingHorizontal = "FILL";
  body.textAutoResize = "HEIGHT";

  return { success: true, componentId: comp.id };
})();`;

  const result = await sendScript(code);
  ui.ok(`Card component created (${result.componentId})`);
}

// ── Scaffold: Badge ──

async function scaffoldBadge(tokens, ui) {
  const code = `return (async function() {
  await figma.loadFontAsync({ family: "Inter", style: "Medium" });

  var compSet = figma.createFrame();
  compSet.name = "Badge";
  compSet.resize(400, 10);
  compSet.layoutMode = "HORIZONTAL";
  compSet.primaryAxisSizingMode = "AUTO";
  compSet.counterAxisSizingMode = "AUTO";
  compSet.itemSpacing = 12;
  compSet.fills = [];
  figma.currentPage.appendChild(compSet);

  var variants = [
    { name: "default", bg: "#F3F4F6", text: "#374151" },
    { name: "success", bg: "#D1FAE5", text: "#065F46" },
    { name: "warning", bg: "#FEF3C7", text: "#92400E" },
    { name: "error",   bg: "#FEE2E2", text: "#991B1B" },
  ];

  for (var i = 0; i < variants.length; i++) {
    var v = variants[i];
    var badge = figma.createComponent();
    badge.name = "Variant=" + v.name;
    badge.resize(60, 24);
    badge.layoutMode = "HORIZONTAL";
    badge.primaryAxisSizingMode = "AUTO";
    badge.counterAxisSizingMode = "AUTO";
    badge.paddingLeft = badge.paddingRight = 8;
    badge.paddingTop = badge.paddingBottom = 2;
    badge.primaryAxisAlignItems = "CENTER";
    badge.counterAxisAlignItems = "CENTER";
    badge.cornerRadius = 9999;
    badge.fills = [figma.util.solidPaint(v.bg)];
    compSet.appendChild(badge);

    var label = figma.createText();
    label.characters = v.name.charAt(0).toUpperCase() + v.name.slice(1);
    label.fontSize = 12;
    label.fontName = { family: "Inter", style: "Medium" };
    label.fills = [figma.util.solidPaint(v.text)];
    badge.appendChild(label);
  }

  return { success: true, frameId: compSet.id, variants: variants.length };
})();`;

  const result = await sendScript(code);
  ui.ok(`Badge component created with ${result.variants} variants (${result.frameId})`);
}

// ── Scaffold: Avatar ──

async function scaffoldAvatar(tokens, ui) {
  const code = `return (async function() {
  await figma.loadFontAsync({ family: "Inter", style: "Medium" });

  var compSet = figma.createFrame();
  compSet.name = "Avatar";
  compSet.resize(300, 10);
  compSet.layoutMode = "HORIZONTAL";
  compSet.primaryAxisSizingMode = "AUTO";
  compSet.counterAxisSizingMode = "AUTO";
  compSet.itemSpacing = 16;
  compSet.fills = [];
  figma.currentPage.appendChild(compSet);

  var sizes = [
    { name: "sm", size: 32, fontSize: 12 },
    { name: "md", size: 40, fontSize: 14 },
    { name: "lg", size: 56, fontSize: 20 },
  ];

  for (var i = 0; i < sizes.length; i++) {
    var s = sizes[i];
    var avatar = figma.createComponent();
    avatar.name = "Size=" + s.name;
    avatar.resize(s.size, s.size);
    avatar.layoutMode = "HORIZONTAL";
    avatar.primaryAxisSizingMode = "FIXED";
    avatar.counterAxisSizingMode = "FIXED";
    avatar.primaryAxisAlignItems = "CENTER";
    avatar.counterAxisAlignItems = "CENTER";
    avatar.cornerRadius = s.size / 2;
    avatar.fills = [figma.util.solidPaint("#E0E7FF")];
    compSet.appendChild(avatar);

    var initials = figma.createText();
    initials.characters = "AB";
    initials.fontSize = s.fontSize;
    initials.fontName = { family: "Inter", style: "Medium" };
    initials.fills = [figma.util.solidPaint("#4338CA")];
    avatar.appendChild(initials);
  }

  return { success: true, frameId: compSet.id, variants: sizes.length };
})();`;

  const result = await sendScript(code);
  ui.ok(`Avatar component created with ${result.variants} size variants (${result.frameId})`);
}

// ── Scaffold: Chip ──

async function scaffoldChip(tokens, ui) {
  const code = `return (async function() {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });

  var compSet = figma.createFrame();
  compSet.name = "Chip";
  compSet.resize(300, 10);
  compSet.layoutMode = "HORIZONTAL";
  compSet.primaryAxisSizingMode = "AUTO";
  compSet.counterAxisSizingMode = "AUTO";
  compSet.itemSpacing = 12;
  compSet.fills = [];
  figma.currentPage.appendChild(compSet);

  // Default chip
  var chip = figma.createComponent();
  chip.name = "Variant=Default";
  chip.resize(80, 32);
  chip.layoutMode = "HORIZONTAL";
  chip.primaryAxisSizingMode = "AUTO";
  chip.counterAxisSizingMode = "FIXED";
  chip.paddingLeft = chip.paddingRight = 12;
  chip.primaryAxisAlignItems = "CENTER";
  chip.counterAxisAlignItems = "CENTER";
  chip.cornerRadius = 16;
  chip.fills = [figma.util.solidPaint("#F3F4F6")];
  compSet.appendChild(chip);

  var chipLabel = figma.createText();
  chipLabel.characters = "Chip";
  chipLabel.fontSize = 13;
  chipLabel.fills = [figma.util.solidPaint("#374151")];
  chip.appendChild(chipLabel);

  // Selected chip
  var chipSel = figma.createComponent();
  chipSel.name = "Variant=Selected";
  chipSel.resize(80, 32);
  chipSel.layoutMode = "HORIZONTAL";
  chipSel.primaryAxisSizingMode = "AUTO";
  chipSel.counterAxisSizingMode = "FIXED";
  chipSel.paddingLeft = chipSel.paddingRight = 12;
  chipSel.primaryAxisAlignItems = "CENTER";
  chipSel.counterAxisAlignItems = "CENTER";
  chipSel.cornerRadius = 16;
  chipSel.fills = [figma.util.solidPaint("#2563EB")];
  compSet.appendChild(chipSel);

  var chipSelLabel = figma.createText();
  chipSelLabel.characters = "Chip";
  chipSelLabel.fontSize = 13;
  chipSelLabel.fills = [figma.util.solidPaint("#FFFFFF")];
  chipSel.appendChild(chipSelLabel);

  return { success: true, frameId: compSet.id, variants: 2 };
})();`;

  const result = await sendScript(code);
  ui.ok(`Chip component created with ${result.variants} variants (${result.frameId})`);
}

module.exports = { scaffoldComponent, AVAILABLE_SCAFFOLDS };
