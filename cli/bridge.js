#!/usr/bin/env node
/**
 * Bridge CLI
 * Usage: bridge <command> [options]
 */

const { execSync, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const { generateGuides } = require('./generate-guides');

const VERSION = '3.0.0';
const COMMANDS = ['init', 'start', 'extract', 'guides', 'create-ds', 'scaffold', 'review', 'dark-mode', 'template', 'responsive', 'export', 'snapshots', 'watch', 'status', 'help'];

const command = process.argv[2];
const args = process.argv.slice(3);

const colors = {
  reset: '\x1b[0m',
  yellow: '\x1b[33m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  cyan: '\x1b[36m',
  dim: '\x1b[2m',
  bold: '\x1b[1m',
};

function c(color, str) { return `${colors[color]}${str}${colors.reset}`; }
function log(msg) { console.log(msg); }
function ok(msg) { console.log(c('green', '✓ ') + msg); }
function err(msg) { console.error(c('red', '✕ ') + msg); }
function info(msg) { console.log(c('cyan', '→ ') + msg); }
function dim(msg) { console.log(c('dim', msg)); }

// ── Commands ──────────────────────────────────────────────────────────────────

async function cmdInit() {
  log(`\n${c('yellow', c('bold', 'Bridge'))}\n`);
  log('This will set up Bridge in your project.\n');

  // 1. Install server deps
  const serverDir = path.join(__dirname, '..', 'server');
  const pkgPath = path.join(__dirname, '..', 'package.json');

  if (!fs.existsSync(path.join(serverDir, 'node_modules'))) {
    info('Installing server dependencies…');
    try {
      execSync('npm install', { cwd: path.join(__dirname, '..'), stdio: 'inherit' });
      ok('Dependencies installed');
    } catch {
      err('npm install failed. Make sure Node.js ≥18 is installed.');
      process.exit(1);
    }
  } else {
    ok('Dependencies already installed');
  }

  // 2. Figma plugin instructions
  log('\n' + c('bold', 'Install the Figma plugin:'));
  log('  1. Open Figma');
  log('  2. Plugins → Development → Import plugin from manifest…');
  log('  3. Select: ' + c('yellow', path.resolve(__dirname, '..', 'plugin', 'manifest.json')));
  log('  4. Run the plugin — it should say "Connecting…"\n');

  // 3. Extract DS keys
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  rl.question('Do you want to extract design system keys from Figma now? (y/N) ', async (ans) => {
    rl.close();
    if (ans.toLowerCase() === 'y') {
      log('');
      await cmdExtract();
    } else {
      log('');
      info('When ready, run: ' + c('yellow', 'bridge extract'));
    }
    log('\nRun ' + c('yellow', 'bridge start') + ' to start the server.\n');
  });
}

async function cmdStart() {
  const serverPath = path.join(__dirname, '..', 'server', 'server.js');
  if (!fs.existsSync(serverPath)) {
    err('server/server.js not found. Are you running this from the bridge directory?');
    process.exit(1);
  }

  const port = process.env.BRIDGE_PORT || 9001;
  info(`Starting Bridge server on port ${port}…`);
  info('Open Figma and run the Bridge plugin to connect.\n');

  const proc = spawn('node', [serverPath], {
    stdio: 'inherit',
    env: { ...process.env },
  });

  proc.on('exit', (code) => {
    if (code !== 0) {
      err(`Server exited with code ${code}`);
      process.exit(code);
    }
  });

  process.on('SIGINT', () => proc.kill('SIGINT'));
}

async function cmdExtract() {
  const extractDir = path.join(__dirname, '..', 'extract');
  const registriesDir = path.join(__dirname, '..', 'registries');

  // Check server is running
  try {
    const res = await fetch(`http://localhost:9001/health`);
    const data = await res.json();
    if (!data.clients || data.clients.length === 0) {
      err('Bridge server is running but no Figma plugin connected.');
      info('Open Figma, open your DS library file, and run the Bridge plugin first.');
      process.exit(1);
    }
    ok(`Bridge server connected (${data.clients.length} Figma client(s))`);
  } catch {
    err('Bridge server is not running. Start it first with: bridge start');
    process.exit(1);
  }

  if (!fs.existsSync(registriesDir)) fs.mkdirSync(registriesDir, { recursive: true });

  // Extract components, variables, text styles in parallel
  log('');
  info('Extracting design system keys from Figma…');

  const scripts = [
    { name: 'components', file: path.join(extractDir, 'extract-components.js') },
    { name: 'variables', file: path.join(extractDir, 'extract-variables.js') },
    { name: 'text-styles', file: path.join(extractDir, 'extract-text-styles.js') },
    { name: 'effects', file: path.join(extractDir, 'extract-effects.js') },
  ];

  let allOk = true;
  for (const { name, file } of scripts) {
    if (!fs.existsSync(file)) {
      dim(`  skip: ${name} (no extract script)`);
      continue;
    }
    try {
      const code = fs.readFileSync(file, 'utf8');
      const res = await fetch('http://localhost:9001/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'runScript', code }),
      });
      const data = await res.json();
      if (!data.ok) {
        err(`  ${name}: ${data.error}`);
        allOk = false;
        continue;
      }
      const outPath = path.join(registriesDir, `${name}.json`);
      fs.writeFileSync(outPath, JSON.stringify(data.result, null, 2));
      const count = Array.isArray(data.result) ? data.result.length : Object.keys(data.result || {}).length;
      ok(`  ${name}: ${count} keys → registries/${name}.json`);
    } catch (e) {
      err(`  ${name}: ${e.message}`);
      allOk = false;
    }
  }

  if (allOk) {
    log('');
    ok('Extraction complete. Generating CLAUDE.md…');
    await generateClaudeMd();
  } else {
    log('');
    info('Some extractions failed. Fix errors above and re-run: bridge extract');
  }
}

async function cmdWatch() {
  // Check server
  try {
    await fetch('http://localhost:9001/health');
  } catch {
    err('Bridge server not running. Start it first: bridge start');
    process.exit(1);
  }

  // Enable watch mode in Figma
  await fetch('http://localhost:9001/watch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ enabled: true }),
  });

  ok('Watch mode started. Figma selection/document changes will stream here.\n');
  info('Press Ctrl+C to stop.\n');

  // Poll health every 2s and stream events
  const poll = setInterval(async () => {
    try {
      const res = await fetch('http://localhost:9001/health');
      const data = await res.json();
      process.stdout.write(`\r${c('dim', `clients: ${data.clients.length} | pending: ${data.pendingCommands} | uptime: ${Math.round(data.uptime)}s`)}`);
    } catch {
      clearInterval(poll);
      err('\nLost connection to Bridge server.');
    }
  }, 2000);

  process.on('SIGINT', () => { clearInterval(poll); log('\n'); process.exit(0); });
}

async function cmdStatus() {
  try {
    const res = await fetch('http://localhost:9001/health');
    const data = await res.json();
    log(`\n${c('bold', 'Bridge Server Status')}\n`);
    ok(`Server running (uptime ${Math.round(data.uptime)}s)`);
    log(`  Figma clients connected: ${c('yellow', data.clients.length)}`);
    data.clients.forEach(cl => {
      log(`  ${c('dim', '→')} ${cl.id}  ${cl.state === 'open' ? c('green', '●') : c('red', '●')} ${cl.state}`);
    });
    log(`  Pending commands: ${data.pendingCommands}`);
    log('');
  } catch {
    err('Bridge server is not running on :9001');
    info('Start it with: bridge start');
  }
}

function cmdHelp() {
  log(`
${c('yellow', c('bold', 'Bridge'))} ${c('dim', `v${VERSION}`)} — Design in Figma with Claude Code

${c('bold', 'Setup:')}
  ${c('yellow', 'bridge init')}         Interactive setup (install deps, Figma plugin, extract DS)
  ${c('yellow', 'bridge start')}        Start the Bridge server
  ${c('yellow', 'bridge extract')}      Extract DS keys from Figma → registries/
  ${c('yellow', 'bridge guides')}       Generate knowledge base from registries → .bridge/guides/

${c('bold', 'Create:')}
  ${c('yellow', 'bridge create-ds')} ${c('dim', '<spec.json>')}  Create a DS in Figma from a JSON spec
  ${c('yellow', 'bridge scaffold')} ${c('dim', '<component>')}   Scaffold a component (button, input, card…)
  ${c('yellow', 'bridge template')} ${c('dim', '<name>')}        Generate a screen (login, dashboard, settings…)

${c('bold', 'Adapt:')}
  ${c('yellow', 'bridge dark-mode')} ${c('dim', '<frameId>')}    Generate dark mode variant
  ${c('yellow', 'bridge responsive')} ${c('dim', '<frameId>')}   Generate mobile + tablet variants
  ${c('yellow', 'bridge export')} ${c('dim', '<frameId>')}       Export to React JSX or HTML (--format=react|html)

${c('bold', 'Quality:')}
  ${c('yellow', 'bridge review')} ${c('dim', '[frameId]')}       Run automated design QA (5 quality gates)
  ${c('yellow', 'bridge snapshots')}                         List iteration timeline sessions
  ${c('yellow', 'bridge snapshots view')} ${c('dim', '<session>')}  View steps in a session

${c('bold', 'Monitor:')}
  ${c('yellow', 'bridge watch')}        Watch mode — stream Figma changes to terminal
  ${c('yellow', 'bridge status')}       Show server and connected clients
  ${c('yellow', 'bridge help')}         Show this help

${c('bold', 'Environment:')}
  BRIDGE_PORT      Server port (default: 9001)
  BRIDGE_TIMEOUT   Command timeout in ms (default: 30000)

${c('bold', 'Quick start:')}
  bridge init
  bridge start        # in one terminal
  # open Figma, run Bridge plugin
  bridge extract      # extract your DS keys
  # open Claude Code and design
`);
}

// ── Guides ────────────────────────────────────────────────────────────────────

async function cmdGuides() {
  const baseDir = path.join(__dirname, '..');
  const registriesDir = path.join(baseDir, 'registries');

  if (!fs.existsSync(registriesDir) || fs.readdirSync(registriesDir).filter(f => f.endsWith('.json')).length === 0) {
    err('No registries found. Run `bridge extract` first to populate registries/.');
    process.exit(1);
  }

  info('Generating knowledge base from registries…');
  const generated = generateGuides(baseDir);
  const guideFiles = generated.filter(f => f.startsWith('guides/'));
  const ruleFiles = generated.filter(f => f.startsWith('rules/'));
  ok(`Guides generated → .bridge/guides/ (${guideFiles.length} files)`);
  ok(`Rules generated → .bridge/rules/ (${ruleFiles.length} files)`);
  generated.forEach(f => dim(`  .bridge/${f}`));
  log('');
  dim('These files are used by Claude Code to understand your design system.');
}

// ── Create DS ─────────────────────────────────────────────────────────────────

async function cmdCreateDs() {
  const { createDesignSystem } = require('./create-ds');

  const specFile = args[0] || args.find(a => a.startsWith('--spec='))?.split('=')[1];
  if (!specFile) {
    err('Usage: bridge create-ds <spec.json>');
    log('');
    log('  Spec format:');
    log('  {');
    log('    "name": "MyDS",');
    log('    "colors": { "primary": "#2563EB", "secondary": "#7C3AED" },');
    log('    "spacing": [4, 8, 12, 16, 24, 32, 48, 64],');
    log('    "radii": [4, 8, 12, 16, 9999],');
    log('    "typography": {');
    log('      "heading-xl": { "family": "Inter", "style": "Bold", "size": 48 }');
    log('    }');
    log('  }');
    process.exit(1);
  }

  if (!fs.existsSync(specFile)) {
    err(`Spec file not found: ${specFile}`);
    process.exit(1);
  }

  let spec;
  try {
    spec = JSON.parse(fs.readFileSync(specFile, 'utf8'));
  } catch (e) {
    err(`Invalid JSON in spec file: ${e.message}`);
    process.exit(1);
  }

  // Check server connection
  try {
    const res = await fetch('http://localhost:9001/health');
    const data = await res.json();
    if (!data.clients || data.clients.length === 0) {
      err('No Figma plugin connected. Open Figma and run the Bridge plugin.');
      process.exit(1);
    }
    ok(`Bridge connected (${data.clients.length} client(s))`);
  } catch {
    err('Bridge server not running. Start it with: bridge start');
    process.exit(1);
  }

  log('');
  await createDesignSystem(spec, { log: info, ok, err, dim });

  // Auto-extract and generate guides
  log('');
  info('Auto-extracting updated design system…');
  await cmdExtract();
  log('');
  info('Regenerating knowledge base…');
  await cmdGuides();
}

// ── Scaffold ──────────────────────────────────────────────────────────────────

async function cmdScaffold() {
  const { scaffoldComponent } = require('./scaffold');

  const componentName = args[0];
  if (!componentName) {
    err('Usage: bridge scaffold <component>');
    log('');
    log('  Available scaffolds:');
    log('    button, input, card, badge, avatar, chip');
    process.exit(1);
  }

  // Check server connection
  try {
    const res = await fetch('http://localhost:9001/health');
    const data = await res.json();
    if (!data.clients || data.clients.length === 0) {
      err('No Figma plugin connected.');
      process.exit(1);
    }
  } catch {
    err('Bridge server not running. Start it with: bridge start');
    process.exit(1);
  }

  const registriesDir = path.join(__dirname, '..', 'registries');
  if (!fs.existsSync(registriesDir) || fs.readdirSync(registriesDir).filter(f => f.endsWith('.json')).length === 0) {
    err('No registries found. Run `bridge extract` first.');
    process.exit(1);
  }

  info(`Scaffolding ${componentName} component…`);
  await scaffoldComponent(componentName, registriesDir, { log: info, ok, err, dim });
}

// ── Review ────────────────────────────────────────────────────────────────────

async function cmdReview() {
  const { runReview } = require('./review');

  try {
    const res = await fetch('http://localhost:9001/health');
    const data = await res.json();
    if (!data.clients || data.clients.length === 0) {
      err('No Figma plugin connected.');
      process.exit(1);
    }
  } catch {
    err('Bridge server not running. Start it with: bridge start');
    process.exit(1);
  }

  const frameId = args[0] || null;
  await runReview(frameId, { log: info, ok, err, dim });
}

// ── Dark Mode ─────────────────────────────────────────────────────────────────

async function cmdDarkMode() {
  const { generateDarkMode } = require('./dark-mode');

  try {
    const res = await fetch('http://localhost:9001/health');
    const data = await res.json();
    if (!data.clients || data.clients.length === 0) {
      err('No Figma plugin connected.');
      process.exit(1);
    }
  } catch {
    err('Bridge server not running. Start it with: bridge start');
    process.exit(1);
  }

  const frameId = args[0];
  await generateDarkMode(frameId, { log: info, ok, err, dim });
}

// ── Template ──────────────────────────────────────────────────────────────────

async function cmdTemplate() {
  const { generateTemplate, AVAILABLE_TEMPLATES } = require('./templates');

  const templateName = args[0];
  if (!templateName) {
    err('Usage: bridge template <name>');
    log('');
    log('  Available templates:');
    AVAILABLE_TEMPLATES.forEach(t => log(`    ${t}`));
    process.exit(1);
  }

  try {
    const res = await fetch('http://localhost:9001/health');
    const data = await res.json();
    if (!data.clients || data.clients.length === 0) {
      err('No Figma plugin connected.');
      process.exit(1);
    }
  } catch {
    err('Bridge server not running. Start it with: bridge start');
    process.exit(1);
  }

  const registriesDir = path.join(__dirname, '..', 'registries');
  if (!fs.existsSync(registriesDir) || fs.readdirSync(registriesDir).filter(f => f.endsWith('.json')).length === 0) {
    err('No registries found. Run `bridge extract` first.');
    process.exit(1);
  }

  await generateTemplate(templateName, registriesDir, { log: info, ok, err, dim });
}

// ── Responsive ────────────────────────────────────────────────────────────────

async function cmdResponsive() {
  const { generateResponsive } = require('./responsive');

  try {
    const res = await fetch('http://localhost:9001/health');
    const data = await res.json();
    if (!data.clients || data.clients.length === 0) {
      err('No Figma plugin connected.');
      process.exit(1);
    }
  } catch {
    err('Bridge server not running. Start it with: bridge start');
    process.exit(1);
  }

  const frameId = args[0];
  await generateResponsive(frameId, { log: info, ok, err, dim });
}

// ── Export ─────────────────────────────────────────────────────────────────────

async function cmdExport() {
  const { exportDesign } = require('./export');

  const frameId = args[0];
  const formatArg = args.find(a => a.startsWith('--format='));
  const format = formatArg ? formatArg.split('=')[1] : 'react';

  const registriesDir = path.join(__dirname, '..', 'registries');
  await exportDesign(frameId, format, registriesDir, { log: info, ok, err, dim });
}

// ── Snapshots ─────────────────────────────────────────────────────────────────

async function cmdSnapshots() {
  const { listSessions, viewSession } = require('./snapshots');

  const sub = args[0];
  if (sub === 'view' && args[1]) {
    viewSession(args[1], { log: info, ok, err, dim });
  } else {
    listSessions({ log: info, ok, err, dim });
  }
}

// ── CLAUDE.md generator ───────────────────────────────────────────────────────

async function generateClaudeMd() {
  const registriesDir = path.join(__dirname, '..', 'registries');
  const claudemd = path.join(process.cwd(), 'CLAUDE.md');

  let components = [], variables = [], textStyles = [], effects = [];

  try { components = JSON.parse(fs.readFileSync(path.join(registriesDir, 'components.json'), 'utf8')); } catch {}
  try { variables = JSON.parse(fs.readFileSync(path.join(registriesDir, 'variables.json'), 'utf8')); } catch {}
  try { textStyles = JSON.parse(fs.readFileSync(path.join(registriesDir, 'text-styles.json'), 'utf8')); } catch {}
  try { effects = JSON.parse(fs.readFileSync(path.join(registriesDir, 'effects.json'), 'utf8')); } catch {}

  const compBlock = components.length
    ? `## Components (${components.length})\n\n` + components.slice(0, 60).map(c =>
        `- \`${c.key}\` — **${c.name}**${c.description ? ` — ${c.description}` : ''}`
      ).join('\n') + (components.length > 60 ? `\n… and ${components.length - 60} more (see registries/components.json)` : '')
    : '## Components\n\n_None extracted yet. Run `bridge extract`._';

  const varBlock = variables.length
    ? `## Variables (${variables.length})\n\n` + variables.slice(0, 80).map(v =>
        `- \`${v.key}\` — **${v.name}** (${v.resolvedType || v.type || 'unknown'})`
      ).join('\n') + (variables.length > 80 ? `\n… and ${variables.length - 80} more (see registries/variables.json)` : '')
    : '## Variables\n\n_None extracted yet._';

  const tsBlock = textStyles.length
    ? `## Text Styles (${textStyles.length})\n\n` + textStyles.map(t =>
        `- \`${t.key}\` — **${t.name}**`
      ).join('\n')
    : '## Text Styles\n\n_None extracted yet._';

  const content = `# Bridge — Claude Code Design Instructions

Use this file as your reference for designing in Figma via Bridge.

## Architecture

Claude Code → \`curl POST /command\` → Bridge Server (:9001) → WebSocket → Figma Plugin → Your File

## How to send a command

\`\`\`bash
# One-liner
curl -s -X POST http://localhost:9001/command \\
  -H "Content-Type: application/json" \\
  -d '{"action":"runScript","code":"return (async function() { /* your code */ })();"}' | jq '.result'

# Target a specific Figma file (multi-library)
curl -s -X POST http://localhost:9001/command \\
  -H "Content-Type: application/json" \\
  -d '{"action":"runScript","clientId":"abc123","code":"..."}' | jq '.'
\`\`\`

## Script template (always use this pattern)

\`\`\`js
return (async function() {
  // 1. Always load fonts before any text operation
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  await figma.loadFontAsync({ family: "Inter", style: "Bold" });

  // 2. Import DS tokens
  var colorVar = await figma.variables.importVariableByKeyAsync("YOUR_VAR_KEY");
  var myComp   = await figma.importComponentByKeyAsync("YOUR_COMP_KEY");

  // 3. Build design
  var frame = figma.createFrame();
  frame.name = "My Frame";
  frame.resize(400, 300);                    // resize BEFORE setting layout modes
  frame.layoutMode = "VERTICAL";
  frame.primaryAxisSizingMode = "AUTO";
  frame.counterAxisSizingMode = "FIXED";
  frame.paddingTop = frame.paddingBottom = 24;
  frame.paddingLeft = frame.paddingRight = 24;
  frame.itemSpacing = 16;
  figma.currentPage.appendChild(frame);

  // 4. Return result
  return { success: true, frameId: frame.id, name: frame.name };
})();
\`\`\`

## Critical Figma API patterns (bugs in the original Bridge, fixed here)

### FILL after appendChild (not before)
\`\`\`js
// WRONG — crashes
child.layoutSizingHorizontal = "FILL";
parent.appendChild(child);

// CORRECT
parent.appendChild(child);                   // append first
child.layoutSizingHorizontal = "FILL";       // then FILL
\`\`\`

### resize() before layout modes
\`\`\`js
// WRONG — resize overrides AUTO back to FIXED
frame.primaryAxisSizingMode = "AUTO";
frame.resize(700, 10);

// CORRECT
frame.resize(700, 10);                       // resize first
frame.primaryAxisSizingMode = "AUTO";
frame.counterAxisSizingMode = "FIXED";
\`\`\`

### Bind color variables
\`\`\`js
// WRONG
frame.setBoundVariable('fills', colorVar);

// CORRECT
var paint = figma.util.solidPaint("#000000");
paint = figma.variables.setBoundVariableForPaint(paint, "color", colorVar);
frame.fills = [paint];
\`\`\`

### Text: set characters before FILL + resize
\`\`\`js
var t = figma.createText();
t.characters = "Hello world";               // characters first
parent.appendChild(t);
t.layoutSizingHorizontal = "FILL";          // FILL after appendChild
t.textAutoResize = "HEIGHT";
\`\`\`

## Built-in actions (no script needed)

\`\`\`bash
# Ping / check connection
curl -s -X POST http://localhost:9001/command -H "Content-Type: application/json" \\
  -d '{"action":"ping"}' | jq '.'

# Get current selection
curl -s -X POST http://localhost:9001/command -H "Content-Type: application/json" \\
  -d '{"action":"getSelection"}' | jq '.'

# Find nodes by name
curl -s -X POST http://localhost:9001/command -H "Content-Type: application/json" \\
  -d '{"action":"findByName","name":"Card"}' | jq '.'

# List all pages
curl -s -X POST http://localhost:9001/command -H "Content-Type: application/json" \\
  -d '{"action":"getPages"}' | jq '.'
\`\`\`

## Multi-library: targeting a specific Figma file

\`\`\`bash
# 1. Check which files are connected
curl -s http://localhost:9001/clients | jq '.'

# 2. Target one by clientId
curl -s -X POST http://localhost:9001/command \\
  -d '{"action":"ping","clientId":"abc123"}' | jq '.'
\`\`\`

## Atomic generation (always build step by step)

| Step | What | Verify |
|------|------|--------|
| 1 | Root frame + section frames (empty) | screenshot |
| 2 | Nav / top bar | screenshot |
| 3 | One content section | screenshot |
| 4 | Repeat for remaining sections | screenshot |
| 5 | Footer, labels, secondary elements | screenshot |
| 6 | States (hover, empty, error) | screenshot |

After each step: \`bridge watch\` or take a screenshot with Figma MCP to verify before continuing.

---

${compBlock}

---

${varBlock}

---

${tsBlock}

---

_Generated by Bridge v${VERSION} — ${new Date().toISOString().split('T')[0]}_
`;

  // Backup existing CLAUDE.md before overwriting
  if (fs.existsSync(claudemd)) {
    const backupPath = claudemd + '.backup';
    fs.copyFileSync(claudemd, backupPath);
    dim(`  Backed up existing CLAUDE.md → ${backupPath}`);
  }

  fs.writeFileSync(claudemd, content);
  ok(`CLAUDE.md written → ${claudemd}`);
}

// ── Router ────────────────────────────────────────────────────────────────────

(async () => {
  switch (command) {
    case 'init':      await cmdInit();     break;
    case 'start':     await cmdStart();    break;
    case 'extract':   await cmdExtract();  break;
    case 'guides':    await cmdGuides();   break;
    case 'create-ds': await cmdCreateDs(); break;
    case 'scaffold':  await cmdScaffold();   break;
    case 'review':    await cmdReview();    break;
    case 'dark-mode': await cmdDarkMode();  break;
    case 'template':  await cmdTemplate();  break;
    case 'responsive':await cmdResponsive();break;
    case 'export':    await cmdExport();    break;
    case 'snapshots': await cmdSnapshots(); break;
    case 'watch':     await cmdWatch();     break;
    case 'status':    await cmdStatus();   break;
    case 'help':
    case '--help':
    case '-h':
    case undefined: cmdHelp(); break;
    default:
      err(`Unknown command: "${command}"`);
      log(`Valid commands: ${COMMANDS.join(', ')}`);
      process.exit(1);
  }
})();
