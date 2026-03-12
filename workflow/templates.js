/**
 * Bridge Workflow Templates
 * Ready-to-send scripts for common UI patterns.
 * Usage: copy a template, customize the tokens, send via bridge.
 *
 * All templates follow the atomic generation pattern:
 *   - Load fonts first
 *   - Import DS tokens
 *   - Build structure
 *   - Apply tokens
 *   - Return IDs for next step
 */

// ── TEMPLATE: Card ────────────────────────────────────────────────────────────

export const card = `return (async function() {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  await figma.loadFontAsync({ family: "Inter", style: "SemiBold" });

  // ── Tokens (replace with your DS keys from registries/variables.json) ──
  // var bgVar = await figma.variables.importVariableByKeyAsync("YOUR_BG_KEY");
  // var textVar = await figma.variables.importVariableByKeyAsync("YOUR_TEXT_KEY");

  // ── Card frame ──
  var card = figma.createFrame();
  card.name = "Card";
  card.resize(360, 10);
  card.layoutMode = "VERTICAL";
  card.primaryAxisSizingMode = "AUTO";
  card.counterAxisSizingMode = "FIXED";
  card.paddingTop = card.paddingBottom = 24;
  card.paddingLeft = card.paddingRight = 24;
  card.itemSpacing = 12;
  card.cornerRadius = 12;
  card.fills = [{ type: "SOLID", color: { r: 0.082, g: 0.082, b: 0.082 } }];
  card.strokes = [{ type: "SOLID", color: { r: 1, g: 1, b: 1 }, opacity: 0.08 }];
  card.strokeWeight = 1;
  figma.currentPage.appendChild(card);

  // ── Title ──
  var title = figma.createText();
  title.characters = "Card title";
  card.appendChild(title);
  title.layoutSizingHorizontal = "FILL";
  title.fontSize = 16;
  title.fontName = { family: "Inter", style: "SemiBold" };
  title.fills = [{ type: "SOLID", color: { r: 0.941, g: 0.937, b: 0.918 } }];
  title.textAutoResize = "HEIGHT";

  // ── Body ──
  var body = figma.createText();
  body.characters = "Supporting description text that explains what this card is about.";
  card.appendChild(body);
  body.layoutSizingHorizontal = "FILL";
  body.fontSize = 13;
  body.fontName = { family: "Inter", style: "Regular" };
  body.fills = [{ type: "SOLID", color: { r: 0.549, g: 0.545, b: 0.525 } }];
  body.textAutoResize = "HEIGHT";
  body.lineHeight = { value: 160, unit: "PERCENT" };

  // ── Footer ──
  var footer = figma.createFrame();
  footer.name = "Footer";
  footer.layoutMode = "HORIZONTAL";
  footer.primaryAxisSizingMode = "AUTO";
  footer.counterAxisSizingMode = "AUTO";
  footer.fills = [];
  footer.itemSpacing = 8;
  footer.paddingTop = 12;
  footer.itemSpacing = 8;
  card.appendChild(footer);
  footer.layoutSizingHorizontal = "FILL";
  footer.primaryAxisAlignItems = "MIN";

  return { success: true, cardId: card.id };
})();`;

// ── TEMPLATE: Nav bar ─────────────────────────────────────────────────────────

export const navbar = `return (async function() {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  await figma.loadFontAsync({ family: "Inter", style: "Medium" });

  var nav = figma.createFrame();
  nav.name = "Nav";
  nav.resize(1440, 64);
  nav.layoutMode = "HORIZONTAL";
  nav.primaryAxisSizingMode = "FIXED";
  nav.counterAxisSizingMode = "FIXED";
  nav.paddingLeft = nav.paddingRight = 40;
  nav.primaryAxisAlignItems = "SPACE_BETWEEN";
  nav.counterAxisAlignItems = "CENTER";
  nav.fills = [{ type: "SOLID", color: { r: 0.082, g: 0.082, b: 0.082 } }];
  nav.strokes = [{ type: "SOLID", color: { r: 1, g: 1, b: 1 }, opacity: 0.08 }];
  nav.strokeWeight = 1;
  nav.strokeAlign = "INSIDE";
  figma.currentPage.appendChild(nav);

  // Logo
  var logo = figma.createText();
  logo.characters = "Bridge";
  nav.appendChild(logo);
  logo.fontName = { family: "Inter", style: "Medium" };
  logo.fontSize = 16;
  logo.fills = [{ type: "SOLID", color: { r: 0.961, g: 0.902, b: 0.259 } }];

  // Nav links frame
  var links = figma.createFrame();
  links.name = "Links";
  links.layoutMode = "HORIZONTAL";
  links.primaryAxisSizingMode = "AUTO";
  links.counterAxisSizingMode = "AUTO";
  links.fills = [];
  links.itemSpacing = 32;
  links.counterAxisAlignItems = "CENTER";
  nav.appendChild(links);

  ["Docs", "Changelog", "GitHub"].forEach(function(label) {
    var t = figma.createText();
    t.characters = label;
    links.appendChild(t);
    t.fontName = { family: "Inter", style: "Regular" };
    t.fontSize = 14;
    t.fills = [{ type: "SOLID", color: { r: 0.549, g: 0.545, b: 0.525 } }];
  });

  return { success: true, navId: nav.id };
})();`;

// ── TEMPLATE: Form ────────────────────────────────────────────────────────────

export const form = `return (async function() {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  await figma.loadFontAsync({ family: "Inter", style: "Medium" });

  var formFrame = figma.createFrame();
  formFrame.name = "Form";
  formFrame.resize(400, 10);
  formFrame.layoutMode = "VERTICAL";
  formFrame.primaryAxisSizingMode = "AUTO";
  formFrame.counterAxisSizingMode = "FIXED";
  formFrame.paddingTop = formFrame.paddingBottom = 32;
  formFrame.paddingLeft = formFrame.paddingRight = 32;
  formFrame.itemSpacing = 20;
  formFrame.cornerRadius = 12;
  formFrame.fills = [{ type: "SOLID", color: { r: 0.082, g: 0.082, b: 0.082 } }];
  figma.currentPage.appendChild(formFrame);

  function makeField(label, placeholder) {
    var group = figma.createFrame();
    group.name = label;
    group.layoutMode = "VERTICAL";
    group.primaryAxisSizingMode = "AUTO";
    group.counterAxisSizingMode = "AUTO";
    group.fills = [];
    group.itemSpacing = 6;
    formFrame.appendChild(group);
    group.layoutSizingHorizontal = "FILL";

    var lbl = figma.createText();
    lbl.characters = label;
    group.appendChild(lbl);
    lbl.layoutSizingHorizontal = "FILL";
    lbl.fontName = { family: "Inter", style: "Medium" };
    lbl.fontSize = 12;
    lbl.fills = [{ type: "SOLID", color: { r: 0.549, g: 0.545, b: 0.525 } }];

    var input = figma.createFrame();
    input.name = "Input";
    input.resize(336, 40);
    input.layoutMode = "HORIZONTAL";
    input.counterAxisAlignItems = "CENTER";
    input.paddingLeft = input.paddingRight = 12;
    input.cornerRadius = 8;
    input.fills = [{ type: "SOLID", color: { r: 0.082, g: 0.082, b: 0.082 } }];
    input.strokes = [{ type: "SOLID", color: { r: 1, g: 1, b: 1 }, opacity: 0.16 }];
    input.strokeWeight = 1;
    group.appendChild(input);
    input.layoutSizingHorizontal = "FILL";

    var ph = figma.createText();
    ph.characters = placeholder;
    input.appendChild(ph);
    ph.layoutSizingHorizontal = "FILL";
    ph.fontName = { family: "Inter", style: "Regular" };
    ph.fontSize = 13;
    ph.fills = [{ type: "SOLID", color: { r: 0.353, g: 0.349, b: 0.333 } }];
  }

  makeField("Company name", "e.g. Yummy Labs");
  makeField("Email", "hello@yummy-labs.com");
  makeField("Budget", "€5,000–€20,000");

  return { success: true, formId: formFrame.id };
})();`;

// ── TEMPLATE: Hero section ────────────────────────────────────────────────────

export const hero = `return (async function() {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  await figma.loadFontAsync({ family: "Inter", style: "SemiBold" });

  var section = figma.createFrame();
  section.name = "Hero";
  section.resize(1440, 640);
  section.layoutMode = "VERTICAL";
  section.primaryAxisSizingMode = "FIXED";
  section.counterAxisSizingMode = "FIXED";
  section.primaryAxisAlignItems = "CENTER";
  section.counterAxisAlignItems = "CENTER";
  section.itemSpacing = 24;
  section.fills = [{ type: "SOLID", color: { r: 0.051, g: 0.051, b: 0.051 } }];
  figma.currentPage.appendChild(section);

  var eyebrow = figma.createText();
  eyebrow.characters = "BRIDGE FOR CLAUDE CODE";
  section.appendChild(eyebrow);
  eyebrow.fontName = { family: "Inter", style: "Regular" };
  eyebrow.fontSize = 11;
  eyebrow.letterSpacing = { value: 10, unit: "PERCENT" };
  eyebrow.fills = [{ type: "SOLID", color: { r: 0.961, g: 0.902, b: 0.259 } }];
  eyebrow.textAlignHorizontal = "CENTER";

  var headline = figma.createText();
  headline.characters = "Design directly in Figma.\\nWith your real design system.";
  section.appendChild(headline);
  headline.fontName = { family: "Inter", style: "SemiBold" };
  headline.fontSize = 56;
  headline.lineHeight = { value: 115, unit: "PERCENT" };
  headline.letterSpacing = { value: -2, unit: "PERCENT" };
  headline.fills = [{ type: "SOLID", color: { r: 0.941, g: 0.937, b: 0.918 } }];
  headline.textAlignHorizontal = "CENTER";

  var sub = figma.createText();
  sub.characters = "Not mockups. Not screenshots.\\nProduction-ready Figma layers bound to your actual components and tokens.";
  section.appendChild(sub);
  sub.fontName = { family: "Inter", style: "Regular" };
  sub.fontSize = 18;
  sub.lineHeight = { value: 160, unit: "PERCENT" };
  sub.fills = [{ type: "SOLID", color: { r: 0.549, g: 0.545, b: 0.525 } }];
  sub.textAlignHorizontal = "CENTER";

  return { success: true, sectionId: section.id };
})();`;

export default { card, navbar, form, hero };
