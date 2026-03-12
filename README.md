# Bridge

AI-powered design generation using your real design system components and tokens.

Bridge lets [Claude Code](https://claude.ai/code) design directly in Figma using your actual design system — real components, bound variables, and text styles. Not mockups, not screenshots — production-ready Figma layers.

```
Claude Code  ──→  Bridge Server (:9001)  ←──WebSocket──→  Figma Plugin  ──→  Your Figma File
                                                                              (real DS components
                                                                               bound variables,
                                                                               text styles)
```

**v2.0 improvements over the original:**
- Auto-reconnect with exponential backoff — the plugin never stays silently dead
- Structured error responses back to Claude Code (error + stack, never silent timeout)
- Multi-client support — connect multiple Figma files at once, target by `clientId`
- Watch mode — stream Figma selection/document changes to Claude Code
- Better CLAUDE.md generation with components, variables, text styles, and effect styles
- Reliable DS key extraction for components, variables, text styles, and effects

---

## Install

```bash
curl -fsSL https://raw.githubusercontent.com/yummylabs-coder/bridge/main/install.sh | bash
```

Or manually:

```bash
git clone https://github.com/yummylabs-coder/bridge.git
cd bridge
npm install
```

---

## Quick start

```bash
bridge init
```

The interactive setup will:
1. Install dependencies
2. Guide you to install the Figma plugin
3. Extract your DS keys (components, variables, text styles, effects) from Figma
4. Generate a `CLAUDE.md` with Bridge instructions + your DS keys

Then open Claude Code and start designing.

---

## Commands

```bash
bridge init       # Interactive project setup
bridge start      # Start the Bridge server
bridge extract    # Extract DS keys from current Figma file
bridge watch      # Watch mode — stream Figma changes to terminal
bridge status     # Show server and connected clients
bridge help       # Show all commands
```

---

## Usage with Claude Code

Open Claude Code in any project and tell it to design in Figma. Bridge is the transport layer — Claude Code generates the Figma Plugin API scripts, Bridge executes them.

### Sending scripts

```bash
# Inline
curl -s -X POST http://localhost:9001/command \
  -H "Content-Type: application/json" \
  -d '{"action":"runScript","code":"return (async function() { var f = figma.createFrame(); f.name=\"test\"; figma.currentPage.appendChild(f); return f.id; })();"}' | jq '.'

# From a file
cat my-script.js | jq -Rs '{"action":"runScript","code":.}' | \
  curl -s --max-time 60 -X POST http://localhost:9001/command \
  -H "Content-Type: application/json" -d @- | jq '.'
```

### Script structure

Every script sent via `runScript` must follow this pattern:

```js
return (async function() {
  // 1. Load fonts (required before any text operation)
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });

  // 2. Import variables, styles, components from your DS
  var myVar  = await figma.variables.importVariableByKeyAsync("your-key");
  var myComp = await figma.importComponentByKeyAsync("your-comp-key");

  // 3. Build your design
  var frame = figma.createFrame();
  frame.name = "my-frame";
  frame.layoutMode = "VERTICAL";
  frame.resize(400, 10);
  frame.primaryAxisSizingMode = "AUTO";

  // 4. Return results
  return { success: true, frameId: frame.id };
})();
```

The `return` before the IIFE is mandatory — without it, the Promise is lost and Bridge gets `undefined`.

---

## Multi-library: targeting a specific Figma file

```bash
# List connected files
curl -s http://localhost:9001/clients | jq '.'

# Target one by clientId
curl -s -X POST http://localhost:9001/command \
  -d '{"action":"runScript","clientId":"abc123","code":"..."}' | jq '.'
```

---

## Watch mode

```bash
bridge watch
```

Streams Figma selection and document changes to your terminal. Useful for inspecting what Claude just built, or for live sync workflows.

---

## Built-in actions

| Action | Description |
|--------|-------------|
| `ping` | Check connection + file name |
| `getSelection` | Info about current selection |
| `getNodeInfo` | Detailed info about a node |
| `getChildren` | List children of a node |
| `findByName` | Find nodes by name |
| `rename` | Rename a node |
| `resize` | Resize a node |
| `cloneNode` | Clone a node N times |
| `deleteNode` | Delete a node |
| `getPages` | List all pages |
| `getCurrentPage` | Current page info |
| `exportNode` | Export a node as PNG/SVG |
| `runScript` | Execute arbitrary Figma Plugin API code |

---

## Figma Plugin API — Key patterns

These are real bugs from the original Bridge. Breaking them = broken layout.

### FILL after appendChild

```js
// WRONG — crashes
child.layoutSizingHorizontal = "FILL";
parent.appendChild(child);

// CORRECT — append first, then FILL
parent.appendChild(child);
child.layoutSizingHorizontal = "FILL";
```

### resize() overrides sizing modes

```js
// WRONG — resize overrides AUTO back to FIXED
frame.primaryAxisSizingMode = "AUTO";
frame.resize(700, 10);

// CORRECT — resize first, then set modes
frame.resize(700, 10);
frame.primaryAxisSizingMode = "AUTO";
frame.counterAxisSizingMode = "FIXED";
```

### Colors via setBoundVariableForPaint

```js
// WRONG — setBoundVariable doesn't work for fills
frame.setBoundVariable('fills', colorVar);

// CORRECT
var paint = figma.util.solidPaint("#000000");
paint = figma.variables.setBoundVariableForPaint(paint, "color", colorVar);
frame.fills = [paint];
```

### Text: set characters before textAutoResize

```js
// WRONG — 0-width text wraps vertically
var t = figma.createText();
t.textAutoResize = "HEIGHT";
t.characters = "Long text...";

// CORRECT — characters first, append, FILL, then textAutoResize
var t = figma.createText();
t.characters = "Long text...";
parent.appendChild(t);
t.layoutSizingHorizontal = "FILL";
t.textAutoResize = "HEIGHT";
```

### Always load fonts before text operations

```js
await figma.loadFontAsync({ family: "Inter", style: "Regular" });
await figma.loadFontAsync({ family: "Inter", style: "Bold" });
// THEN create or modify text nodes
```

---

## Atomic generation (recommended)

When generating complex designs, don't put everything in one huge script. Split into small sequential steps (~30–80 lines each):

| Step | What | Returns |
|------|------|---------|
| 1. Structure | Root frame + section frames (empty) | rootId, sectionIds |
| 2. Top bar / Nav | Populate nav with components | — |
| 3. Content | One step per major section | sectionId |
| 4. Details | Footer, labels, secondary elements | — |
| 5. States | Clone root + modify for additional states | stateIds |

After each step: take a screenshot (via Figma MCP `get_screenshot`) to verify before proceeding.

---

## Workflow templates

Pre-built scripts for common patterns are in `workflow/templates.js`:

- `card` — Content card with title, body, footer
- `navbar` — Full-width navigation bar
- `form` — Form with labelled inputs
- `hero` — Hero section with headline + subtext

---

## Using with your Design System

Bridge works with any Figma library. Run `bridge extract` with your DS library open to get component keys, variable keys, and style keys into `registries/` — then `bridge extract` generates a `CLAUDE.md` that Claude Code can reference automatically.

---

## How it works

1. **Claude Code** generates a Figma Plugin API script and sends it via HTTP
2. **Bridge Server** relays the command to the Figma plugin via WebSocket
3. **Bridge Plugin** executes the script in Figma's sandbox and returns the result
4. The result flows back: Plugin → Server → Claude Code

---

## Configuration

| Environment variable | Default | Description |
|---------------------|---------|-------------|
| `BRIDGE_PORT` | `9001` | Server port (HTTP + WebSocket) |
| `BRIDGE_TIMEOUT` | `30000` | Command timeout in ms |

---

## FAQ

**Why not use the Figma REST API directly?** The REST API can read files but not create layers or modify structure. Only the Plugin API (accessible from a plugin inside Figma) can create frames, import components, and bind variables.

**Why a WebSocket bridge?** The Plugin API only runs inside Figma. Bridge creates a tunnel so external tools (Claude Code, scripts, CI) can execute Plugin API code remotely.

**Why auto-reconnect?** The original Bridge silently stayed disconnected after a Figma crash or sleep. v2.0 uses exponential backoff — the plugin reconnects automatically with increasing delays (1s, 1.5s, 2.25s… up to 30s).

**Why atomic generation instead of one big script?** Bug in step 3? Fix and re-run step 3 only. Screenshot after each step catches issues early. Fewer imports per script = less timeout risk.

**Can I use this without Claude Code?** Yes. Bridge is just an HTTP/WebSocket server. Any tool that can `curl POST` can send commands to Figma.

---

## License

MIT — made by [Yummy Labs](https://yummy-labs.com)
