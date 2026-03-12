# Bridge — Claude Code Design Instructions

> Run `bridge extract` with your Figma DS library open to populate this file with your actual component keys, variables, and text styles.

## Architecture

```
Claude Code  →  curl POST /command  →  Bridge Server (:9001)  →  WebSocket  →  Figma Plugin  →  Your File
```

## Send a command

```bash
curl -s -X POST http://localhost:9001/command \
  -H "Content-Type: application/json" \
  -d '{"action":"runScript","code":"return (async function() { /* your code */ })();"}' | jq '.result'
```

## Script template (always use this)

```js
return (async function() {
  // 1. Load fonts first — always, before any text node
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  await figma.loadFontAsync({ family: "Inter", style: "SemiBold" });

  // 2. Import DS tokens from your registry
  // var colorVar = await figma.variables.importVariableByKeyAsync("YOUR_VAR_KEY");
  // var myComp   = await figma.importComponentByKeyAsync("YOUR_COMP_KEY");

  // 3. Build design atomically
  var frame = figma.createFrame();
  frame.name = "My Frame";
  frame.resize(400, 300);               // resize BEFORE setting layout modes
  frame.layoutMode = "VERTICAL";
  frame.primaryAxisSizingMode = "AUTO";
  frame.counterAxisSizingMode = "FIXED";
  frame.paddingTop = frame.paddingBottom = 24;
  frame.paddingLeft = frame.paddingRight = 24;
  frame.itemSpacing = 16;
  figma.currentPage.appendChild(frame);

  // 4. Return IDs for next step
  return { success: true, frameId: frame.id };
})();
```

## Critical patterns — read before writing any script

### FILL after appendChild
```js
parent.appendChild(child);              // append FIRST
child.layoutSizingHorizontal = "FILL";  // THEN set FILL
```

### resize() before layout modes
```js
frame.resize(700, 10);                  // resize FIRST
frame.primaryAxisSizingMode = "AUTO";   // THEN set modes
frame.counterAxisSizingMode = "FIXED";
```

### Bind color variables
```js
var paint = figma.util.solidPaint("#000000");
paint = figma.variables.setBoundVariableForPaint(paint, "color", colorVar);
frame.fills = [paint];
```

### Text: characters before FILL + resize
```js
var t = figma.createText();
t.characters = "Hello";                 // characters FIRST
parent.appendChild(t);                  // append
t.layoutSizingHorizontal = "FILL";      // FILL after append
t.textAutoResize = "HEIGHT";
```

## Built-in actions

```bash
# Check connection
curl -s -X POST http://localhost:9001/command -d '{"action":"ping"}' | jq '.'

# Get selection
curl -s -X POST http://localhost:9001/command -d '{"action":"getSelection"}' | jq '.'

# Find by name
curl -s -X POST http://localhost:9001/command -d '{"action":"findByName","name":"Button"}' | jq '.'

# List pages
curl -s -X POST http://localhost:9001/command -d '{"action":"getPages"}' | jq '.'

# Server health + connected clients
curl -s http://localhost:9001/health | jq '.'
```

## Multi-library

```bash
# List connected Figma files
curl -s http://localhost:9001/clients | jq '.'

# Target a specific file by clientId
curl -s -X POST http://localhost:9001/command \
  -d '{"action":"ping","clientId":"abc123"}' | jq '.'
```

## Atomic generation order

| Step | What to build | Verify |
|------|--------------|--------|
| 1 | Root frame + empty section frames | screenshot |
| 2 | Nav / header | screenshot |
| 3 | First content section | screenshot |
| 4 | Repeat per section | screenshot |
| 5 | Footer + secondary elements | screenshot |
| 6 | States (hover, error, empty) | screenshot |

---

## Components
_Run `bridge extract` with your DS library open in Figma to populate this section._

## Variables
_Run `bridge extract` to populate._

## Text Styles
_Run `bridge extract` to populate._
