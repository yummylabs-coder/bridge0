/**
 * Bridge Knowledge Base Generator
 * Reads registries/ and generates .bridge/guides/ + .bridge/rules/
 */

const fs = require('fs');
const path = require('path');

function generateGuides(baseDir) {
  const registriesDir = path.join(baseDir, 'registries');
  const guidesDir = path.join(baseDir, '.bridge', 'guides');
  const rulesDir = path.join(baseDir, '.bridge', 'rules');
  const tokensDir = path.join(guidesDir, 'tokens');
  const componentsDir = path.join(guidesDir, 'components');

  // Ensure directories
  [guidesDir, rulesDir, tokensDir, componentsDir].forEach(d => fs.mkdirSync(d, { recursive: true }));

  // Load registries
  const components = safeLoad(path.join(registriesDir, 'components.json'), []);
  const variables = safeLoad(path.join(registriesDir, 'variables.json'), []);
  const textStyles = safeLoad(path.join(registriesDir, 'text-styles.json'), []);
  const effects = safeLoad(path.join(registriesDir, 'effects.json'), []);

  const generated = [];

  // ── Component Guides ──
  if (components.length > 0) {
    const categories = groupBy(components, c => {
      const parts = c.name.split('/');
      return parts.length > 1 ? parts[0].trim() : 'Uncategorized';
    });

    for (const [category, comps] of Object.entries(categories)) {
      const filename = `${slugify(category)}.md`;
      const content = `# ${category} Components (${comps.length})

${comps.map(c => `## ${c.name}
- **Key**: \`${c.key}\`
- **Description**: ${c.description || '_none_'}
${c.remote ? '- **Remote**: Yes (from linked library)' : ''}

\`\`\`js
// Import and create instance
var comp = await figma.importComponentByKeyAsync("${c.key}");
var instance = comp.createInstance();
parent.appendChild(instance);
instance.layoutSizingHorizontal = "FILL"; // after appendChild
\`\`\`
`).join('\n---\n\n')}
`;
      fs.writeFileSync(path.join(componentsDir, filename), content);
      generated.push(`guides/components/${filename}`);
    }
  }

  // ── Color Tokens ──
  const colorVars = variables.filter(v => v.resolvedType === 'COLOR');
  if (colorVars.length > 0) {
    const byCollection = groupBy(colorVars, v => v.collection);
    let content = `# Color Tokens (${colorVars.length})\n\n`;

    for (const [collection, vars] of Object.entries(byCollection)) {
      content += `## ${collection}\n\n`;
      content += '| Name | Key | Value |\n|------|-----|-------|\n';
      for (const v of vars) {
        const val = formatColorValue(v);
        content += `| ${v.name} | \`${v.key}\` | ${val} |\n`;
      }
      content += '\n```js\n// Usage: bind a color variable\n';
      content += `var colorVar = await figma.variables.importVariableByKeyAsync("${vars[0]?.key || 'YOUR_KEY'}");\n`;
      content += 'var paint = figma.util.solidPaint("#000000");\n';
      content += 'paint = figma.variables.setBoundVariableForPaint(paint, "color", colorVar);\n';
      content += 'frame.fills = [paint];\n```\n\n';
    }
    fs.writeFileSync(path.join(tokensDir, 'colors.md'), content);
    generated.push('guides/tokens/colors.md');
  }

  // ── Spacing / Number Tokens ──
  const numberVars = variables.filter(v => v.resolvedType === 'FLOAT');
  if (numberVars.length > 0) {
    const byCollection = groupBy(numberVars, v => v.collection);
    let content = `# Spacing & Number Tokens (${numberVars.length})\n\n`;

    for (const [collection, vars] of Object.entries(byCollection)) {
      content += `## ${collection}\n\n`;
      content += '| Name | Key | Value |\n|------|-----|-------|\n';
      for (const v of vars) {
        const val = formatNumberValue(v);
        content += `| ${v.name} | \`${v.key}\` | ${val} |\n`;
      }
      content += '\n```js\n// Usage: bind a number variable\n';
      content += `var spacingVar = await figma.variables.importVariableByKeyAsync("${vars[0]?.key || 'YOUR_KEY'}");\n`;
      content += '// Bind to padding, gap, etc.\n';
      content += 'frame.setBoundVariable("paddingTop", spacingVar);\n```\n\n';
    }
    fs.writeFileSync(path.join(tokensDir, 'spacing.md'), content);
    generated.push('guides/tokens/spacing.md');
  }

  // ── Text Styles ──
  if (textStyles.length > 0) {
    let content = `# Text Styles (${textStyles.length})\n\n`;
    content += '| Name | Key | Font | Size | Weight |\n|------|-----|------|------|--------|\n';
    for (const t of textStyles) {
      content += `| ${t.name} | \`${t.key}\` | ${t.fontFamily || '?'} | ${t.fontSize || '?'} | ${t.fontStyle || '?'} |\n`;
    }
    content += '\n```js\n// Usage: apply a text style\n';
    content += `var style = await figma.importTextStyleByKeyAsync("${textStyles[0]?.key || 'YOUR_KEY'}");\n`;
    content += 'textNode.textStyleId = style.id;\n```\n';
    fs.writeFileSync(path.join(tokensDir, 'typography.md'), content);
    generated.push('guides/tokens/typography.md');
  }

  // ── Effects ──
  if (effects.length > 0) {
    let content = `# Effect Styles (${effects.length})\n\n`;
    for (const e of effects) {
      content += `## ${e.name}\n- **Key**: \`${e.key}\`\n- **Effects**: ${JSON.stringify(e.effects || [])}\n\n`;
    }
    content += '```js\n// Usage: apply an effect style\n';
    content += `var effectStyle = await figma.importEffectStyleByKeyAsync("${effects[0]?.key || 'YOUR_KEY'}");\n`;
    content += 'frame.effectStyleId = effectStyle.id;\n```\n';
    fs.writeFileSync(path.join(tokensDir, 'effects.md'), content);
    generated.push('guides/tokens/effects.md');
  }

  // ── Design Patterns ──
  const patternsContent = generateDesignPatterns(components, variables, textStyles);
  fs.writeFileSync(path.join(guidesDir, 'design-patterns.md'), patternsContent);
  generated.push('guides/design-patterns.md');

  // ── Rules (always generated) ──
  fs.writeFileSync(path.join(rulesDir, 'figma-api-rules.md'), FIGMA_API_RULES);
  generated.push('rules/figma-api-rules.md');

  fs.writeFileSync(path.join(rulesDir, 'quality-gates.md'), QUALITY_GATES);
  generated.push('rules/quality-gates.md');

  return generated;
}

// ── Helpers ──

function safeLoad(filepath, fallback) {
  try { return JSON.parse(fs.readFileSync(filepath, 'utf8')); } catch { return fallback; }
}

function groupBy(arr, fn) {
  const groups = {};
  for (const item of arr) {
    const key = fn(item);
    if (!groups[key]) groups[key] = [];
    groups[key].push(item);
  }
  return groups;
}

function slugify(str) {
  return str.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function formatColorValue(v) {
  const firstMode = Object.keys(v.values)[0];
  if (!firstMode) return '?';
  let val = v.values[firstMode];
  if (val && val.resolved) val = val.resolved;
  if (val && typeof val === 'object' && 'r' in val) {
    const r = Math.round(val.r * 255);
    const g = Math.round(val.g * 255);
    const b = Math.round(val.b * 255);
    return `rgb(${r},${g},${b})`;
  }
  return JSON.stringify(val);
}

function formatNumberValue(v) {
  const firstMode = Object.keys(v.values)[0];
  if (!firstMode) return '?';
  let val = v.values[firstMode];
  if (val && val.resolved !== undefined) val = val.resolved;
  return String(val);
}

function generateDesignPatterns(components, variables, textStyles) {
  // Find likely tokens for patterns
  const colorKeys = variables.filter(v => v.resolvedType === 'COLOR').slice(0, 3);
  const spacingKeys = variables.filter(v => v.resolvedType === 'FLOAT').slice(0, 3);
  const fontKey = textStyles[0];

  const colorExample = colorKeys[0] ? `"${colorKeys[0].key}"` : '"YOUR_COLOR_KEY"';
  const spacingExample = spacingKeys[0] ? `"${spacingKeys[0].key}"` : '"YOUR_SPACING_KEY"';
  const fontExample = fontKey ? `"${fontKey.key}"` : '"YOUR_TEXT_STYLE_KEY"';

  return `# Design Patterns

Common UI patterns using your design system tokens.

## Card Pattern

\`\`\`js
return (async function() {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  await figma.loadFontAsync({ family: "Inter", style: "SemiBold" });

  var colorVar = await figma.variables.importVariableByKeyAsync(${colorExample});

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
  card.fills = [figma.util.solidPaint("#FFFFFF")];
  card.strokes = [figma.util.solidPaint("#E5E7EB")];
  card.strokeWeight = 1;
  figma.currentPage.appendChild(card);

  var title = figma.createText();
  title.characters = "Card Title";
  title.fontSize = 18;
  title.fontName = { family: "Inter", style: "SemiBold" };
  card.appendChild(title);
  title.layoutSizingHorizontal = "FILL";

  var body = figma.createText();
  body.characters = "Card body text goes here. This is a description.";
  body.fontSize = 14;
  card.appendChild(body);
  body.layoutSizingHorizontal = "FILL";
  body.textAutoResize = "HEIGHT";

  return { success: true, cardId: card.id };
})();
\`\`\`

## Form Pattern

\`\`\`js
return (async function() {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  await figma.loadFontAsync({ family: "Inter", style: "Medium" });

  var form = figma.createFrame();
  form.name = "Form";
  form.resize(400, 10);
  form.layoutMode = "VERTICAL";
  form.primaryAxisSizingMode = "AUTO";
  form.counterAxisSizingMode = "FIXED";
  form.paddingTop = form.paddingBottom = 32;
  form.paddingLeft = form.paddingRight = 32;
  form.itemSpacing = 20;
  figma.currentPage.appendChild(form);

  function createField(parent, label, placeholder) {
    var field = figma.createFrame();
    field.name = "Field: " + label;
    field.layoutMode = "VERTICAL";
    field.resize(100, 10);
    field.primaryAxisSizingMode = "AUTO";
    field.counterAxisSizingMode = "FIXED";
    field.itemSpacing = 6;
    field.fills = [];
    parent.appendChild(field);
    field.layoutSizingHorizontal = "FILL";

    var lbl = figma.createText();
    lbl.characters = label;
    lbl.fontSize = 13;
    lbl.fontName = { family: "Inter", style: "Medium" };
    field.appendChild(lbl);
    lbl.layoutSizingHorizontal = "FILL";

    var input = figma.createFrame();
    input.name = "Input";
    input.resize(100, 40);
    input.layoutMode = "HORIZONTAL";
    input.primaryAxisSizingMode = "FIXED";
    input.counterAxisSizingMode = "FIXED";
    input.paddingLeft = input.paddingRight = 12;
    input.counterAxisAlignItems = "CENTER";
    input.cornerRadius = 8;
    input.fills = [figma.util.solidPaint("#FFFFFF")];
    input.strokes = [figma.util.solidPaint("#D1D5DB")];
    input.strokeWeight = 1;
    field.appendChild(input);
    input.layoutSizingHorizontal = "FILL";

    var txt = figma.createText();
    txt.characters = placeholder;
    txt.fontSize = 14;
    txt.fills = [figma.util.solidPaint("#9CA3AF")];
    input.appendChild(txt);

    return field;
  }

  createField(form, "Email", "you@example.com");
  createField(form, "Password", "Enter password");

  return { success: true, formId: form.id };
})();
\`\`\`

## Navigation Bar Pattern

\`\`\`js
return (async function() {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  await figma.loadFontAsync({ family: "Inter", style: "SemiBold" });

  var nav = figma.createFrame();
  nav.name = "Navbar";
  nav.resize(1440, 64);
  nav.layoutMode = "HORIZONTAL";
  nav.primaryAxisSizingMode = "FIXED";
  nav.counterAxisSizingMode = "FIXED";
  nav.paddingLeft = nav.paddingRight = 32;
  nav.counterAxisAlignItems = "CENTER";
  nav.primaryAxisAlignItems = "SPACE_BETWEEN";
  nav.fills = [figma.util.solidPaint("#FFFFFF")];
  nav.strokes = [figma.util.solidPaint("#E5E7EB")];
  nav.strokeWeight = 1;
  nav.strokeAlign = "INSIDE";
  figma.currentPage.appendChild(nav);

  var logo = figma.createText();
  logo.characters = "Brand";
  logo.fontSize = 20;
  logo.fontName = { family: "Inter", style: "SemiBold" };
  nav.appendChild(logo);

  var links = figma.createFrame();
  links.name = "Nav Links";
  links.layoutMode = "HORIZONTAL";
  links.resize(100, 10);
  links.primaryAxisSizingMode = "AUTO";
  links.counterAxisSizingMode = "AUTO";
  links.itemSpacing = 32;
  links.fills = [];
  nav.appendChild(links);

  ["Home", "Features", "Pricing", "About"].forEach(function(label) {
    var link = figma.createText();
    link.characters = label;
    link.fontSize = 14;
    links.appendChild(link);
  });

  return { success: true, navId: nav.id };
})();
\`\`\`

---
_Auto-generated by Bridge. Re-run \`bridge guides\` after updating your design system._
`;
}

// ── Static content ──

const FIGMA_API_RULES = `# Figma Plugin API Rules

Critical patterns that MUST be followed in every Bridge script.

## Rule 1: FILL after appendChild

\`\`\`js
// WRONG — crashes
child.layoutSizingHorizontal = "FILL";
parent.appendChild(child);

// CORRECT
parent.appendChild(child);
child.layoutSizingHorizontal = "FILL";
\`\`\`

**Why**: FILL requires the node to be inside a parent with auto-layout. Setting it before appendChild means the node has no parent yet.

## Rule 2: resize() before layout modes

\`\`\`js
// WRONG — resize resets AUTO back to FIXED
frame.primaryAxisSizingMode = "AUTO";
frame.resize(700, 10);

// CORRECT
frame.resize(700, 10);
frame.primaryAxisSizingMode = "AUTO";
frame.counterAxisSizingMode = "FIXED";
\`\`\`

**Why**: resize() implicitly sets sizing modes to FIXED. Always call it before setting layout modes.

## Rule 3: Color variable binding

\`\`\`js
// WRONG — setBoundVariable doesn't work for fills
frame.setBoundVariable('fills', colorVar);

// CORRECT
var paint = figma.util.solidPaint("#000000");
paint = figma.variables.setBoundVariableForPaint(paint, "color", colorVar);
frame.fills = [paint];
\`\`\`

**Why**: Fills are arrays of Paint objects. You must create a paint, bind the variable to it, then assign the array.

## Rule 4: Load fonts before text operations

\`\`\`js
// ALWAYS load fonts first
await figma.loadFontAsync({ family: "Inter", style: "Regular" });

var t = figma.createText();
t.characters = "Hello";         // characters FIRST
parent.appendChild(t);          // append
t.layoutSizingHorizontal = "FILL";  // FILL after append
t.textAutoResize = "HEIGHT";
\`\`\`

**Why**: Figma requires fonts to be loaded before setting characters. Setting characters before FILL ensures the text node has content to measure.

## Rule 5: Atomic generation

Always build designs step-by-step:
1. Root frame + empty section frames → verify with screenshot
2. Nav / header → verify
3. Content sections (one at a time) → verify each
4. Footer + secondary elements → verify
5. States (hover, error, empty) → verify

**Why**: Large scripts that build everything at once are hard to debug. Atomic steps let you catch issues early.

## Rule 6: Always return results

\`\`\`js
return (async function() {
  // ... your code ...
  return { success: true, frameId: frame.id, name: frame.name };
})();
\`\`\`

**Why**: The Bridge server expects a return value. Without it, you can't verify what was created or reference it in subsequent steps.
`;

const QUALITY_GATES = `# Quality Gates

Validation checks for design review.

## Gate 1: Token Usage
- All colors MUST use design system variables (no hardcoded hex)
- All spacing MUST use design system spacing tokens
- All text MUST use design system text styles

## Gate 2: Layout
- All frames MUST use auto-layout (no absolute positioning)
- Responsive: frames should use FILL or HUG sizing, not fixed widths
- Padding and spacing must be consistent within a section

## Gate 3: Naming
- All layers must have descriptive names (no "Frame 123")
- Component instances should keep their original names
- Groups should describe their content

## Gate 4: Accessibility
- Text contrast must meet WCAG AA (4.5:1 for body, 3:1 for large text)
- Interactive elements must have minimum 44x44px touch targets
- Focus states must be defined for all interactive components

## Gate 5: Consistency
- Same component should be used for same purpose (don't mix button styles)
- Spacing between similar elements should be uniform
- Color usage should follow the token hierarchy (primary, secondary, etc.)
`;

module.exports = { generateGuides };
