/**
 * Bridge Screen Templates
 * Generate complete screen designs using actual DS tokens.
 */

const { sendScript, loadRegistry, findColorKey } = require('./utils');

const AVAILABLE_TEMPLATES = ['login', 'dashboard', 'settings', 'onboarding', 'pricing'];

async function generateTemplate(name, registriesDir, ui) {
  const lowerName = name.toLowerCase();
  if (!AVAILABLE_TEMPLATES.includes(lowerName)) {
    ui.err(`Unknown template: "${name}"`);
    ui.log(`Available: ${AVAILABLE_TEMPLATES.join(', ')}`);
    return null;
  }

  const variables = loadRegistry(registriesDir, 'variables');
  const primaryKey = findColorKey(variables, 'primary', 'brand', 'accent', 'blue');
  const bgKey = findColorKey(variables, 'background', 'surface', 'bg');
  const textKey = findColorKey(variables, 'text.*primary', 'foreground', 'on.surface');

  const tokens = { primaryKey, bgKey, textKey };

  ui.log(`Generating "${lowerName}" template…`);

  switch (lowerName) {
    case 'login':      return await templateLogin(tokens, ui);
    case 'dashboard':  return await templateDashboard(tokens, ui);
    case 'settings':   return await templateSettings(tokens, ui);
    case 'onboarding': return await templateOnboarding(tokens, ui);
    case 'pricing':    return await templatePricing(tokens, ui);
  }
}

// ── Helpers ──

function bindColor(varName, key, fallback) {
  if (!key) return `${varName}.fills = [figma.util.solidPaint("${fallback}")];`;
  return `var __${varName}Var = await figma.variables.importVariableByKeyAsync("${key}");
  var __${varName}Paint = figma.util.solidPaint("${fallback}");
  __${varName}Paint = figma.variables.setBoundVariableForPaint(__${varName}Paint, "color", __${varName}Var);
  ${varName}.fills = [__${varName}Paint];`;
}

// ── Login Template ──

async function templateLogin(tokens, ui) {
  // Step 1: Root frame
  ui.log('  Step 1/3: Root frame…');
  const step1 = await sendScript(`return (async function() {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  await figma.loadFontAsync({ family: "Inter", style: "Medium" });
  await figma.loadFontAsync({ family: "Inter", style: "Bold" });

  var root = figma.createFrame();
  root.name = "Login Screen";
  root.resize(1440, 900);
  root.layoutMode = "HORIZONTAL";
  root.primaryAxisSizingMode = "FIXED";
  root.counterAxisSizingMode = "FIXED";
  root.primaryAxisAlignItems = "CENTER";
  root.counterAxisAlignItems = "CENTER";
  root.fills = [figma.util.solidPaint("#F9FAFB")];
  figma.currentPage.appendChild(root);

  return { rootId: root.id };
})();`);

  // Step 2: Login card with form
  ui.log('  Step 2/3: Login card + form…');
  const step2 = await sendScript(`return (async function() {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  await figma.loadFontAsync({ family: "Inter", style: "Medium" });
  await figma.loadFontAsync({ family: "Inter", style: "Bold" });

  var root = figma.getNodeById("${step1.rootId}");

  var card = figma.createFrame();
  card.name = "Login Card";
  card.resize(420, 10);
  card.layoutMode = "VERTICAL";
  card.primaryAxisSizingMode = "AUTO";
  card.counterAxisSizingMode = "FIXED";
  card.paddingTop = card.paddingBottom = 48;
  card.paddingLeft = card.paddingRight = 40;
  card.itemSpacing = 24;
  card.cornerRadius = 16;
  card.fills = [figma.util.solidPaint("#FFFFFF")];
  card.effects = [{ type: "DROP_SHADOW", color: { r: 0, g: 0, b: 0, a: 0.08 }, offset: { x: 0, y: 4 }, radius: 24, spread: 0, visible: true }];
  root.appendChild(card);

  // Title
  var title = figma.createText();
  title.characters = "Welcome back";
  title.fontSize = 28;
  title.fontName = { family: "Inter", style: "Bold" };
  card.appendChild(title);
  title.layoutSizingHorizontal = "FILL";

  var subtitle = figma.createText();
  subtitle.characters = "Sign in to your account to continue";
  subtitle.fontSize = 15;
  subtitle.fills = [figma.util.solidPaint("#6B7280")];
  card.appendChild(subtitle);
  subtitle.layoutSizingHorizontal = "FILL";

  // Fields
  function makeField(parent, label, placeholder, isPassword) {
    var field = figma.createFrame();
    field.name = "Field: " + label;
    field.resize(100, 10);
    field.layoutMode = "VERTICAL";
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
    lbl.fills = [figma.util.solidPaint("#374151")];
    field.appendChild(lbl);
    lbl.layoutSizingHorizontal = "FILL";

    var input = figma.createFrame();
    input.name = "Input";
    input.resize(100, 44);
    input.layoutMode = "HORIZONTAL";
    input.primaryAxisSizingMode = "FIXED";
    input.counterAxisSizingMode = "FIXED";
    input.paddingLeft = input.paddingRight = 14;
    input.counterAxisAlignItems = "CENTER";
    input.cornerRadius = 8;
    input.fills = [figma.util.solidPaint("#FFFFFF")];
    input.strokes = [figma.util.solidPaint("#D1D5DB")];
    input.strokeWeight = 1;
    field.appendChild(input);
    input.layoutSizingHorizontal = "FILL";

    var txt = figma.createText();
    txt.characters = isPassword ? "••••••••" : placeholder;
    txt.fontSize = 15;
    txt.fills = [figma.util.solidPaint("#9CA3AF")];
    input.appendChild(txt);

    return field;
  }

  makeField(card, "Email address", "you@example.com", false);
  makeField(card, "Password", "", true);

  return { rootId: root.id, cardId: card.id };
})();`);

  // Step 3: Buttons and footer
  ui.log('  Step 3/3: Buttons + footer…');
  await sendScript(`return (async function() {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  await figma.loadFontAsync({ family: "Inter", style: "Medium" });

  var card = figma.getNodeById("${step2.cardId}");

  // Primary button
  var btn = figma.createFrame();
  btn.name = "Sign In Button";
  btn.resize(100, 48);
  btn.layoutMode = "HORIZONTAL";
  btn.primaryAxisSizingMode = "FIXED";
  btn.counterAxisSizingMode = "FIXED";
  btn.primaryAxisAlignItems = "CENTER";
  btn.counterAxisAlignItems = "CENTER";
  btn.cornerRadius = 8;
  btn.fills = [figma.util.solidPaint("#2563EB")];
  card.appendChild(btn);
  btn.layoutSizingHorizontal = "FILL";

  var btnLabel = figma.createText();
  btnLabel.characters = "Sign in";
  btnLabel.fontSize = 15;
  btnLabel.fontName = { family: "Inter", style: "Medium" };
  btnLabel.fills = [figma.util.solidPaint("#FFFFFF")];
  btn.appendChild(btnLabel);

  // Divider
  var divRow = figma.createFrame();
  divRow.name = "Divider";
  divRow.resize(100, 20);
  divRow.layoutMode = "HORIZONTAL";
  divRow.primaryAxisSizingMode = "FIXED";
  divRow.counterAxisSizingMode = "FIXED";
  divRow.primaryAxisAlignItems = "CENTER";
  divRow.counterAxisAlignItems = "CENTER";
  divRow.itemSpacing = 12;
  divRow.fills = [];
  card.appendChild(divRow);
  divRow.layoutSizingHorizontal = "FILL";

  var orText = figma.createText();
  orText.characters = "or continue with";
  orText.fontSize = 13;
  orText.fills = [figma.util.solidPaint("#9CA3AF")];
  divRow.appendChild(orText);

  // Social buttons row
  var socials = figma.createFrame();
  socials.name = "Social Login";
  socials.resize(100, 10);
  socials.layoutMode = "HORIZONTAL";
  socials.primaryAxisSizingMode = "FIXED";
  socials.counterAxisSizingMode = "AUTO";
  socials.itemSpacing = 12;
  socials.fills = [];
  card.appendChild(socials);
  socials.layoutSizingHorizontal = "FILL";

  ["Google", "GitHub"].forEach(function(provider) {
    var socialBtn = figma.createFrame();
    socialBtn.name = provider;
    socialBtn.resize(100, 44);
    socialBtn.layoutMode = "HORIZONTAL";
    socialBtn.primaryAxisSizingMode = "FIXED";
    socialBtn.counterAxisSizingMode = "FIXED";
    socialBtn.primaryAxisAlignItems = "CENTER";
    socialBtn.counterAxisAlignItems = "CENTER";
    socialBtn.cornerRadius = 8;
    socialBtn.fills = [figma.util.solidPaint("#FFFFFF")];
    socialBtn.strokes = [figma.util.solidPaint("#D1D5DB")];
    socialBtn.strokeWeight = 1;
    socials.appendChild(socialBtn);
    socialBtn.layoutSizingHorizontal = "FILL";

    var lbl = figma.createText();
    lbl.characters = provider;
    lbl.fontSize = 14;
    lbl.fontName = { family: "Inter", style: "Medium" };
    socialBtn.appendChild(lbl);
  });

  // Footer link
  var footer = figma.createText();
  footer.characters = "Don't have an account? Sign up";
  footer.fontSize = 13;
  footer.fills = [figma.util.solidPaint("#6B7280")];
  card.appendChild(footer);
  footer.layoutSizingHorizontal = "FILL";
  footer.textAlignHorizontal = "CENTER";

  return { success: true };
})();`);

  ui.ok(`Login template created (${step1.rootId})`);
  return step1;
}

// ── Dashboard Template ──

async function templateDashboard(tokens, ui) {
  ui.log('  Step 1/3: Root + sidebar…');
  const step1 = await sendScript(`return (async function() {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  await figma.loadFontAsync({ family: "Inter", style: "Medium" });
  await figma.loadFontAsync({ family: "Inter", style: "SemiBold" });
  await figma.loadFontAsync({ family: "Inter", style: "Bold" });

  var root = figma.createFrame();
  root.name = "Dashboard";
  root.resize(1440, 900);
  root.layoutMode = "HORIZONTAL";
  root.primaryAxisSizingMode = "FIXED";
  root.counterAxisSizingMode = "FIXED";
  root.fills = [figma.util.solidPaint("#F9FAFB")];
  figma.currentPage.appendChild(root);

  // Sidebar
  var sidebar = figma.createFrame();
  sidebar.name = "Sidebar";
  sidebar.resize(260, 900);
  sidebar.layoutMode = "VERTICAL";
  sidebar.primaryAxisSizingMode = "FIXED";
  sidebar.counterAxisSizingMode = "FIXED";
  sidebar.paddingTop = 24;
  sidebar.paddingLeft = sidebar.paddingRight = 16;
  sidebar.itemSpacing = 4;
  sidebar.fills = [figma.util.solidPaint("#FFFFFF")];
  sidebar.strokes = [figma.util.solidPaint("#E5E7EB")];
  sidebar.strokeWeight = 1;
  sidebar.strokeAlign = "INSIDE";
  root.appendChild(sidebar);

  var logo = figma.createText();
  logo.characters = "Dashboard";
  logo.fontSize = 20;
  logo.fontName = { family: "Inter", style: "Bold" };
  sidebar.appendChild(logo);
  logo.layoutSizingHorizontal = "FILL";

  // Spacer
  var spacer = figma.createFrame();
  spacer.name = "Spacer";
  spacer.resize(10, 20);
  spacer.fills = [];
  sidebar.appendChild(spacer);
  spacer.layoutSizingHorizontal = "FILL";

  ["Overview", "Analytics", "Projects", "Team", "Settings"].forEach(function(label, i) {
    var item = figma.createFrame();
    item.name = "Nav: " + label;
    item.resize(100, 40);
    item.layoutMode = "HORIZONTAL";
    item.primaryAxisSizingMode = "FIXED";
    item.counterAxisSizingMode = "FIXED";
    item.paddingLeft = item.paddingRight = 12;
    item.counterAxisAlignItems = "CENTER";
    item.cornerRadius = 8;
    item.fills = i === 0 ? [figma.util.solidPaint("#EFF6FF")] : [];
    sidebar.appendChild(item);
    item.layoutSizingHorizontal = "FILL";

    var txt = figma.createText();
    txt.characters = label;
    txt.fontSize = 14;
    txt.fontName = { family: "Inter", style: i === 0 ? "Medium" : "Regular" };
    txt.fills = [figma.util.solidPaint(i === 0 ? "#2563EB" : "#374151")];
    item.appendChild(txt);
  });

  return { rootId: root.id, sidebarId: sidebar.id };
})();`);

  ui.log('  Step 2/3: Top bar + stat cards…');
  const step2 = await sendScript(`return (async function() {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  await figma.loadFontAsync({ family: "Inter", style: "Medium" });
  await figma.loadFontAsync({ family: "Inter", style: "SemiBold" });

  var root = figma.getNodeById("${step1.rootId}");

  var main = figma.createFrame();
  main.name = "Main Content";
  main.resize(1180, 900);
  main.layoutMode = "VERTICAL";
  main.primaryAxisSizingMode = "FIXED";
  main.counterAxisSizingMode = "FIXED";
  main.fills = [];
  root.appendChild(main);
  main.layoutSizingHorizontal = "FILL";

  // Top bar
  var topBar = figma.createFrame();
  topBar.name = "Top Bar";
  topBar.resize(100, 64);
  topBar.layoutMode = "HORIZONTAL";
  topBar.primaryAxisSizingMode = "FIXED";
  topBar.counterAxisSizingMode = "FIXED";
  topBar.paddingLeft = topBar.paddingRight = 32;
  topBar.counterAxisAlignItems = "CENTER";
  topBar.primaryAxisAlignItems = "SPACE_BETWEEN";
  topBar.fills = [figma.util.solidPaint("#FFFFFF")];
  topBar.strokes = [figma.util.solidPaint("#E5E7EB")];
  topBar.strokeWeight = 1;
  main.appendChild(topBar);
  topBar.layoutSizingHorizontal = "FILL";

  var pageTitle = figma.createText();
  pageTitle.characters = "Overview";
  pageTitle.fontSize = 18;
  pageTitle.fontName = { family: "Inter", style: "SemiBold" };
  topBar.appendChild(pageTitle);

  var avatar = figma.createFrame();
  avatar.name = "Avatar";
  avatar.resize(36, 36);
  avatar.cornerRadius = 18;
  avatar.fills = [figma.util.solidPaint("#E0E7FF")];
  topBar.appendChild(avatar);

  // Content area with padding
  var content = figma.createFrame();
  content.name = "Content";
  content.resize(100, 10);
  content.layoutMode = "VERTICAL";
  content.primaryAxisSizingMode = "AUTO";
  content.counterAxisSizingMode = "FIXED";
  content.paddingTop = content.paddingBottom = 32;
  content.paddingLeft = content.paddingRight = 32;
  content.itemSpacing = 24;
  content.fills = [];
  main.appendChild(content);
  content.layoutSizingHorizontal = "FILL";

  // Stat cards row
  var statsRow = figma.createFrame();
  statsRow.name = "Stats";
  statsRow.resize(100, 10);
  statsRow.layoutMode = "HORIZONTAL";
  statsRow.primaryAxisSizingMode = "FIXED";
  statsRow.counterAxisSizingMode = "AUTO";
  statsRow.itemSpacing = 20;
  statsRow.fills = [];
  content.appendChild(statsRow);
  statsRow.layoutSizingHorizontal = "FILL";

  var stats = [
    { label: "Total Revenue", value: "$45,231", change: "+20.1%" },
    { label: "Active Users", value: "2,350", change: "+15.3%" },
    { label: "Conversion", value: "12.5%", change: "+2.4%" },
    { label: "Avg. Order", value: "$89.50", change: "-3.1%" },
  ];

  stats.forEach(function(s) {
    var card = figma.createFrame();
    card.name = "Stat: " + s.label;
    card.resize(200, 10);
    card.layoutMode = "VERTICAL";
    card.primaryAxisSizingMode = "AUTO";
    card.counterAxisSizingMode = "FIXED";
    card.paddingTop = card.paddingBottom = 20;
    card.paddingLeft = card.paddingRight = 20;
    card.itemSpacing = 8;
    card.cornerRadius = 12;
    card.fills = [figma.util.solidPaint("#FFFFFF")];
    card.strokes = [figma.util.solidPaint("#E5E7EB")];
    card.strokeWeight = 1;
    statsRow.appendChild(card);
    card.layoutSizingHorizontal = "FILL";

    var lbl = figma.createText();
    lbl.characters = s.label;
    lbl.fontSize = 13;
    lbl.fills = [figma.util.solidPaint("#6B7280")];
    card.appendChild(lbl);
    lbl.layoutSizingHorizontal = "FILL";

    var val = figma.createText();
    val.characters = s.value;
    val.fontSize = 28;
    val.fontName = { family: "Inter", style: "SemiBold" };
    card.appendChild(val);
    val.layoutSizingHorizontal = "FILL";

    var chg = figma.createText();
    chg.characters = s.change;
    chg.fontSize = 13;
    chg.fontName = { family: "Inter", style: "Medium" };
    chg.fills = [figma.util.solidPaint(s.change.startsWith("+") ? "#059669" : "#DC2626")];
    card.appendChild(chg);
    chg.layoutSizingHorizontal = "FILL";
  });

  return { rootId: root.id, contentId: content.id };
})();`);

  ui.log('  Step 3/3: Chart placeholder + table…');
  await sendScript(`return (async function() {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  await figma.loadFontAsync({ family: "Inter", style: "Medium" });
  await figma.loadFontAsync({ family: "Inter", style: "SemiBold" });

  var content = figma.getNodeById("${step2.contentId}");

  // Chart placeholder
  var chart = figma.createFrame();
  chart.name = "Chart Area";
  chart.resize(100, 300);
  chart.layoutMode = "HORIZONTAL";
  chart.primaryAxisSizingMode = "FIXED";
  chart.counterAxisSizingMode = "FIXED";
  chart.primaryAxisAlignItems = "CENTER";
  chart.counterAxisAlignItems = "CENTER";
  chart.cornerRadius = 12;
  chart.fills = [figma.util.solidPaint("#FFFFFF")];
  chart.strokes = [figma.util.solidPaint("#E5E7EB")];
  chart.strokeWeight = 1;
  content.appendChild(chart);
  chart.layoutSizingHorizontal = "FILL";

  var chartText = figma.createText();
  chartText.characters = "Revenue Chart — Placeholder";
  chartText.fontSize = 14;
  chartText.fills = [figma.util.solidPaint("#9CA3AF")];
  chart.appendChild(chartText);

  // Recent activity table header
  var tableHeader = figma.createFrame();
  tableHeader.name = "Table Header";
  tableHeader.resize(100, 48);
  tableHeader.layoutMode = "HORIZONTAL";
  tableHeader.primaryAxisSizingMode = "FIXED";
  tableHeader.counterAxisSizingMode = "FIXED";
  tableHeader.paddingLeft = tableHeader.paddingRight = 20;
  tableHeader.counterAxisAlignItems = "CENTER";
  tableHeader.cornerRadius = 12;
  tableHeader.fills = [figma.util.solidPaint("#FFFFFF")];
  tableHeader.strokes = [figma.util.solidPaint("#E5E7EB")];
  tableHeader.strokeWeight = 1;
  content.appendChild(tableHeader);
  tableHeader.layoutSizingHorizontal = "FILL";

  var headerText = figma.createText();
  headerText.characters = "Recent Activity";
  headerText.fontSize = 16;
  headerText.fontName = { family: "Inter", style: "SemiBold" };
  tableHeader.appendChild(headerText);

  return { success: true };
})();`);

  ui.ok(`Dashboard template created (${step1.rootId})`);
  return step1;
}

// ── Settings Template ──

async function templateSettings(tokens, ui) {
  ui.log('  Step 1/2: Root + sidebar…');
  const step1 = await sendScript(`return (async function() {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  await figma.loadFontAsync({ family: "Inter", style: "Medium" });
  await figma.loadFontAsync({ family: "Inter", style: "SemiBold" });
  await figma.loadFontAsync({ family: "Inter", style: "Bold" });

  var root = figma.createFrame();
  root.name = "Settings";
  root.resize(1440, 900);
  root.layoutMode = "HORIZONTAL";
  root.primaryAxisSizingMode = "FIXED";
  root.counterAxisSizingMode = "FIXED";
  root.fills = [figma.util.solidPaint("#F9FAFB")];
  figma.currentPage.appendChild(root);

  // Settings sidebar
  var sidebar = figma.createFrame();
  sidebar.name = "Settings Nav";
  sidebar.resize(240, 900);
  sidebar.layoutMode = "VERTICAL";
  sidebar.primaryAxisSizingMode = "FIXED";
  sidebar.counterAxisSizingMode = "FIXED";
  sidebar.paddingTop = 32;
  sidebar.paddingLeft = sidebar.paddingRight = 16;
  sidebar.itemSpacing = 4;
  sidebar.fills = [figma.util.solidPaint("#FFFFFF")];
  sidebar.strokes = [figma.util.solidPaint("#E5E7EB")];
  sidebar.strokeWeight = 1;
  root.appendChild(sidebar);

  var heading = figma.createText();
  heading.characters = "Settings";
  heading.fontSize = 20;
  heading.fontName = { family: "Inter", style: "Bold" };
  sidebar.appendChild(heading);
  heading.layoutSizingHorizontal = "FILL";

  var spacer = figma.createFrame();
  spacer.name = "Spacer";
  spacer.resize(10, 16);
  spacer.fills = [];
  sidebar.appendChild(spacer);
  spacer.layoutSizingHorizontal = "FILL";

  ["Profile", "Account", "Notifications", "Appearance", "Security", "Billing"].forEach(function(label, i) {
    var item = figma.createFrame();
    item.name = label;
    item.resize(100, 40);
    item.layoutMode = "HORIZONTAL";
    item.primaryAxisSizingMode = "FIXED";
    item.counterAxisSizingMode = "FIXED";
    item.paddingLeft = item.paddingRight = 12;
    item.counterAxisAlignItems = "CENTER";
    item.cornerRadius = 8;
    item.fills = i === 0 ? [figma.util.solidPaint("#F3F4F6")] : [];
    sidebar.appendChild(item);
    item.layoutSizingHorizontal = "FILL";

    var txt = figma.createText();
    txt.characters = label;
    txt.fontSize = 14;
    txt.fontName = { family: "Inter", style: i === 0 ? "Medium" : "Regular" };
    item.appendChild(txt);
  });

  return { rootId: root.id };
})();`);

  ui.log('  Step 2/2: Settings form…');
  await sendScript(`return (async function() {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  await figma.loadFontAsync({ family: "Inter", style: "Medium" });
  await figma.loadFontAsync({ family: "Inter", style: "SemiBold" });

  var root = figma.getNodeById("${step1.rootId}");

  var main = figma.createFrame();
  main.name = "Content";
  main.resize(100, 900);
  main.layoutMode = "VERTICAL";
  main.primaryAxisSizingMode = "FIXED";
  main.counterAxisSizingMode = "FIXED";
  main.paddingTop = main.paddingBottom = 40;
  main.paddingLeft = main.paddingRight = 48;
  main.itemSpacing = 32;
  main.fills = [];
  root.appendChild(main);
  main.layoutSizingHorizontal = "FILL";

  var title = figma.createText();
  title.characters = "Profile Settings";
  title.fontSize = 24;
  title.fontName = { family: "Inter", style: "SemiBold" };
  main.appendChild(title);
  title.layoutSizingHorizontal = "FILL";

  // Form section
  function makeSection(parent, label, fields) {
    var section = figma.createFrame();
    section.name = "Section: " + label;
    section.resize(100, 10);
    section.layoutMode = "VERTICAL";
    section.primaryAxisSizingMode = "AUTO";
    section.counterAxisSizingMode = "FIXED";
    section.itemSpacing = 16;
    section.paddingBottom = 24;
    section.fills = [];
    parent.appendChild(section);
    section.layoutSizingHorizontal = "FILL";

    var heading = figma.createText();
    heading.characters = label;
    heading.fontSize = 16;
    heading.fontName = { family: "Inter", style: "SemiBold" };
    section.appendChild(heading);
    heading.layoutSizingHorizontal = "FILL";

    fields.forEach(function(f) {
      var field = figma.createFrame();
      field.name = "Field: " + f.label;
      field.resize(100, 10);
      field.layoutMode = "VERTICAL";
      field.primaryAxisSizingMode = "AUTO";
      field.counterAxisSizingMode = "FIXED";
      field.itemSpacing = 6;
      field.fills = [];
      section.appendChild(field);
      field.layoutSizingHorizontal = "FILL";

      var lbl = figma.createText();
      lbl.characters = f.label;
      lbl.fontSize = 13;
      lbl.fontName = { family: "Inter", style: "Medium" };
      lbl.fills = [figma.util.solidPaint("#374151")];
      field.appendChild(lbl);

      var input = figma.createFrame();
      input.name = "Input";
      input.resize(480, 40);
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

      var txt = figma.createText();
      txt.characters = f.value || f.placeholder;
      txt.fontSize = 14;
      txt.fills = [figma.util.solidPaint(f.value ? "#111827" : "#9CA3AF")];
      input.appendChild(txt);
    });
  }

  makeSection(main, "Personal Information", [
    { label: "Full name", value: "John Doe" },
    { label: "Email", value: "john@example.com" },
    { label: "Bio", placeholder: "Tell us about yourself…" },
  ]);

  makeSection(main, "Preferences", [
    { label: "Language", value: "English" },
    { label: "Timezone", value: "UTC-8 (Pacific)" },
  ]);

  // Save button
  var btn = figma.createFrame();
  btn.name = "Save Button";
  btn.resize(120, 44);
  btn.layoutMode = "HORIZONTAL";
  btn.primaryAxisSizingMode = "AUTO";
  btn.counterAxisSizingMode = "FIXED";
  btn.paddingLeft = btn.paddingRight = 24;
  btn.primaryAxisAlignItems = "CENTER";
  btn.counterAxisAlignItems = "CENTER";
  btn.cornerRadius = 8;
  btn.fills = [figma.util.solidPaint("#2563EB")];
  main.appendChild(btn);

  var btnLabel = figma.createText();
  btnLabel.characters = "Save changes";
  btnLabel.fontSize = 14;
  btnLabel.fontName = { family: "Inter", style: "Medium" };
  btnLabel.fills = [figma.util.solidPaint("#FFFFFF")];
  btn.appendChild(btnLabel);

  return { success: true };
})();`);

  ui.ok(`Settings template created (${step1.rootId})`);
  return step1;
}

// ── Onboarding Template ──

async function templateOnboarding(tokens, ui) {
  const result = await sendScript(`return (async function() {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  await figma.loadFontAsync({ family: "Inter", style: "Medium" });
  await figma.loadFontAsync({ family: "Inter", style: "Bold" });

  var root = figma.createFrame();
  root.name = "Onboarding";
  root.resize(1440, 900);
  root.layoutMode = "VERTICAL";
  root.primaryAxisSizingMode = "FIXED";
  root.counterAxisSizingMode = "FIXED";
  root.primaryAxisAlignItems = "CENTER";
  root.counterAxisAlignItems = "CENTER";
  root.fills = [figma.util.solidPaint("#FFFFFF")];
  figma.currentPage.appendChild(root);

  // Progress bar
  var progressRow = figma.createFrame();
  progressRow.name = "Progress";
  progressRow.resize(400, 10);
  progressRow.layoutMode = "HORIZONTAL";
  progressRow.primaryAxisSizingMode = "FIXED";
  progressRow.counterAxisSizingMode = "AUTO";
  progressRow.itemSpacing = 8;
  progressRow.fills = [];
  root.appendChild(progressRow);

  for (var i = 0; i < 4; i++) {
    var dot = figma.createFrame();
    dot.name = "Step " + (i + 1);
    dot.resize(i === 0 ? 32 : 8, 8);
    dot.cornerRadius = 4;
    dot.fills = [figma.util.solidPaint(i === 0 ? "#2563EB" : "#D1D5DB")];
    progressRow.appendChild(dot);
  }

  // Spacer
  var spacer1 = figma.createFrame();
  spacer1.name = "Spacer";
  spacer1.resize(10, 60);
  spacer1.fills = [];
  root.appendChild(spacer1);

  // Illustration placeholder
  var illustration = figma.createFrame();
  illustration.name = "Illustration";
  illustration.resize(320, 240);
  illustration.cornerRadius = 16;
  illustration.fills = [figma.util.solidPaint("#EFF6FF")];
  illustration.layoutMode = "HORIZONTAL";
  illustration.primaryAxisAlignItems = "CENTER";
  illustration.counterAxisAlignItems = "CENTER";
  root.appendChild(illustration);

  var illuText = figma.createText();
  illuText.characters = "Illustration";
  illuText.fontSize = 16;
  illuText.fills = [figma.util.solidPaint("#93C5FD")];
  illustration.appendChild(illuText);

  // Spacer
  var spacer2 = figma.createFrame();
  spacer2.name = "Spacer";
  spacer2.resize(10, 40);
  spacer2.fills = [];
  root.appendChild(spacer2);

  // Title + subtitle
  var title = figma.createText();
  title.characters = "Welcome to your workspace";
  title.fontSize = 32;
  title.fontName = { family: "Inter", style: "Bold" };
  title.textAlignHorizontal = "CENTER";
  root.appendChild(title);

  var subtitle = figma.createText();
  subtitle.characters = "Let's get you set up. This will only take a few minutes.";
  subtitle.fontSize = 16;
  subtitle.fills = [figma.util.solidPaint("#6B7280")];
  subtitle.textAlignHorizontal = "CENTER";
  root.appendChild(subtitle);

  // Spacer
  var spacer3 = figma.createFrame();
  spacer3.name = "Spacer";
  spacer3.resize(10, 32);
  spacer3.fills = [];
  root.appendChild(spacer3);

  // CTA button
  var btn = figma.createFrame();
  btn.name = "Get Started Button";
  btn.resize(200, 52);
  btn.layoutMode = "HORIZONTAL";
  btn.primaryAxisSizingMode = "FIXED";
  btn.counterAxisSizingMode = "FIXED";
  btn.primaryAxisAlignItems = "CENTER";
  btn.counterAxisAlignItems = "CENTER";
  btn.cornerRadius = 10;
  btn.fills = [figma.util.solidPaint("#2563EB")];
  root.appendChild(btn);

  var btnLabel = figma.createText();
  btnLabel.characters = "Get started";
  btnLabel.fontSize = 16;
  btnLabel.fontName = { family: "Inter", style: "Medium" };
  btnLabel.fills = [figma.util.solidPaint("#FFFFFF")];
  btn.appendChild(btnLabel);

  return { success: true, rootId: root.id };
})();`);

  ui.ok(`Onboarding template created (${result.rootId})`);
  return result;
}

// ── Pricing Template ──

async function templatePricing(tokens, ui) {
  const result = await sendScript(`return (async function() {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  await figma.loadFontAsync({ family: "Inter", style: "Medium" });
  await figma.loadFontAsync({ family: "Inter", style: "SemiBold" });
  await figma.loadFontAsync({ family: "Inter", style: "Bold" });

  var root = figma.createFrame();
  root.name = "Pricing";
  root.resize(1440, 900);
  root.layoutMode = "VERTICAL";
  root.primaryAxisSizingMode = "FIXED";
  root.counterAxisSizingMode = "FIXED";
  root.counterAxisAlignItems = "CENTER";
  root.paddingTop = 80;
  root.itemSpacing = 48;
  root.fills = [figma.util.solidPaint("#FFFFFF")];
  figma.currentPage.appendChild(root);

  // Header
  var header = figma.createFrame();
  header.name = "Header";
  header.resize(600, 10);
  header.layoutMode = "VERTICAL";
  header.primaryAxisSizingMode = "AUTO";
  header.counterAxisSizingMode = "FIXED";
  header.counterAxisAlignItems = "CENTER";
  header.itemSpacing = 16;
  header.fills = [];
  root.appendChild(header);

  var title = figma.createText();
  title.characters = "Simple, transparent pricing";
  title.fontSize = 40;
  title.fontName = { family: "Inter", style: "Bold" };
  title.textAlignHorizontal = "CENTER";
  header.appendChild(title);
  title.layoutSizingHorizontal = "FILL";

  var subtitle = figma.createText();
  subtitle.characters = "Choose the plan that works best for your team";
  subtitle.fontSize = 18;
  subtitle.fills = [figma.util.solidPaint("#6B7280")];
  subtitle.textAlignHorizontal = "CENTER";
  header.appendChild(subtitle);
  subtitle.layoutSizingHorizontal = "FILL";

  // Cards row
  var cards = figma.createFrame();
  cards.name = "Pricing Cards";
  cards.resize(960, 10);
  cards.layoutMode = "HORIZONTAL";
  cards.primaryAxisSizingMode = "FIXED";
  cards.counterAxisSizingMode = "AUTO";
  cards.primaryAxisAlignItems = "CENTER";
  cards.itemSpacing = 24;
  cards.fills = [];
  root.appendChild(cards);

  var plans = [
    { name: "Starter", price: "$9", features: ["5 projects", "1 team member", "5GB storage", "Basic support"], highlight: false },
    { name: "Pro", price: "$29", features: ["Unlimited projects", "10 team members", "50GB storage", "Priority support", "Analytics"], highlight: true },
    { name: "Enterprise", price: "$99", features: ["Unlimited everything", "Unlimited members", "500GB storage", "24/7 support", "Analytics", "Custom integrations"], highlight: false },
  ];

  plans.forEach(function(plan) {
    var card = figma.createFrame();
    card.name = "Plan: " + plan.name;
    card.resize(300, 10);
    card.layoutMode = "VERTICAL";
    card.primaryAxisSizingMode = "AUTO";
    card.counterAxisSizingMode = "FIXED";
    card.paddingTop = card.paddingBottom = 32;
    card.paddingLeft = card.paddingRight = 28;
    card.itemSpacing = 20;
    card.cornerRadius = 16;
    if (plan.highlight) {
      card.fills = [figma.util.solidPaint("#2563EB")];
      card.effects = [{ type: "DROP_SHADOW", color: { r: 0.15, g: 0.39, b: 0.92, a: 0.3 }, offset: { x: 0, y: 8 }, radius: 32, spread: 0, visible: true }];
    } else {
      card.fills = [figma.util.solidPaint("#FFFFFF")];
      card.strokes = [figma.util.solidPaint("#E5E7EB")];
      card.strokeWeight = 1;
    }
    cards.appendChild(card);

    var textColor = plan.highlight ? "#FFFFFF" : "#111827";
    var subColor = plan.highlight ? "#BFDBFE" : "#6B7280";

    var planName = figma.createText();
    planName.characters = plan.name;
    planName.fontSize = 18;
    planName.fontName = { family: "Inter", style: "SemiBold" };
    planName.fills = [figma.util.solidPaint(textColor)];
    card.appendChild(planName);
    planName.layoutSizingHorizontal = "FILL";

    var priceRow = figma.createFrame();
    priceRow.name = "Price";
    priceRow.resize(100, 10);
    priceRow.layoutMode = "HORIZONTAL";
    priceRow.primaryAxisSizingMode = "AUTO";
    priceRow.counterAxisSizingMode = "AUTO";
    priceRow.counterAxisAlignItems = "MAX";
    priceRow.itemSpacing = 4;
    priceRow.fills = [];
    card.appendChild(priceRow);
    priceRow.layoutSizingHorizontal = "FILL";

    var priceNum = figma.createText();
    priceNum.characters = plan.price;
    priceNum.fontSize = 48;
    priceNum.fontName = { family: "Inter", style: "Bold" };
    priceNum.fills = [figma.util.solidPaint(textColor)];
    priceRow.appendChild(priceNum);

    var perMonth = figma.createText();
    perMonth.characters = "/month";
    perMonth.fontSize = 16;
    perMonth.fills = [figma.util.solidPaint(subColor)];
    priceRow.appendChild(perMonth);

    // Features list
    var featuresList = figma.createFrame();
    featuresList.name = "Features";
    featuresList.resize(100, 10);
    featuresList.layoutMode = "VERTICAL";
    featuresList.primaryAxisSizingMode = "AUTO";
    featuresList.counterAxisSizingMode = "FIXED";
    featuresList.itemSpacing = 10;
    featuresList.fills = [];
    card.appendChild(featuresList);
    featuresList.layoutSizingHorizontal = "FILL";

    plan.features.forEach(function(feat) {
      var row = figma.createText();
      row.characters = "✓  " + feat;
      row.fontSize = 14;
      row.fills = [figma.util.solidPaint(plan.highlight ? "#DBEAFE" : "#374151")];
      featuresList.appendChild(row);
      row.layoutSizingHorizontal = "FILL";
    });

    // CTA button
    var btn = figma.createFrame();
    btn.name = "CTA";
    btn.resize(100, 48);
    btn.layoutMode = "HORIZONTAL";
    btn.primaryAxisSizingMode = "FIXED";
    btn.counterAxisSizingMode = "FIXED";
    btn.primaryAxisAlignItems = "CENTER";
    btn.counterAxisAlignItems = "CENTER";
    btn.cornerRadius = 8;
    if (plan.highlight) {
      btn.fills = [figma.util.solidPaint("#FFFFFF")];
    } else {
      btn.fills = [figma.util.solidPaint("#2563EB")];
    }
    card.appendChild(btn);
    btn.layoutSizingHorizontal = "FILL";

    var btnLabel = figma.createText();
    btnLabel.characters = "Get started";
    btnLabel.fontSize = 15;
    btnLabel.fontName = { family: "Inter", style: "Medium" };
    btnLabel.fills = [figma.util.solidPaint(plan.highlight ? "#2563EB" : "#FFFFFF")];
    btn.appendChild(btnLabel);
  });

  return { success: true, rootId: root.id };
})();`);

  ui.ok(`Pricing template created (${result.rootId})`);
  return result;
}

module.exports = { generateTemplate, AVAILABLE_TEMPLATES };
