/**
 * Bridge Script Linter
 * Validates Figma Plugin API scripts against known pitfalls before execution.
 * Returns { errors: [], warnings: [] }
 *   - errors: block execution (script will fail or cause damage)
 *   - warnings: advisory (script may behave unexpectedly)
 */

function lintScript(code) {
  const errors = [];
  const warnings = [];
  const lines = code.split('\n');

  // ── Error checks (block execution) ──

  // Missing async IIFE wrapper
  if (!code.includes('async function') && !code.includes('async ()') && !code.includes('async(')) {
    // Check if it's a simple expression (no await needed)
    if (code.includes('await ')) {
      errors.push({
        rule: 'missing-async-wrapper',
        message: 'Script uses await but is not wrapped in an async function. Wrap in: return (async function() { ... })();',
      });
    }
  }

  // ── Warning checks (advisory) ──

  // FILL before appendChild
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/layoutSizing(?:Horizontal|Vertical)\s*=\s*["']FILL["']/.test(line)) {
      // Look backwards for appendChild in the next few lines after this
      const context = lines.slice(Math.max(0, i + 1), i + 5).join('\n');
      if (/\.appendChild\(/.test(context)) {
        warnings.push({
          rule: 'fill-before-append',
          line: i + 1,
          message: 'layoutSizing = "FILL" set before appendChild(). FILL must come AFTER the node is appended to a parent with auto-layout.',
        });
      }
    }
  }

  // resize() after layout modes
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/(?:primaryAxisSizingMode|counterAxisSizingMode|layoutMode)\s*=/.test(line)) {
      // Look forward for resize
      const after = lines.slice(i + 1, i + 8).join('\n');
      if (/\.resize\s*\(/.test(after)) {
        // That's fine — resize after layout is OK (means user is setting size after mode)
      }
    }
    if (/\.resize\s*\(/.test(line)) {
      // Look forward for layout modes being set (which is correct)
      // Look backward — if layout modes were set before this resize, that's wrong
      const before = lines.slice(Math.max(0, i - 8), i).join('\n');
      if (/(?:primaryAxisSizingMode|layoutMode)\s*=\s*["']AUTO["']/.test(before)) {
        warnings.push({
          rule: 'resize-after-layout',
          line: i + 1,
          message: 'resize() called after setting layout mode to AUTO. resize() resets sizing to FIXED. Call resize() BEFORE setting layout modes.',
        });
      }
    }
  }

  // setBoundVariable instead of setBoundVariableForPaint
  if (/\.setBoundVariable\s*\(\s*['"]fills['"]/.test(code)) {
    warnings.push({
      rule: 'wrong-variable-bind',
      message: 'Using setBoundVariable("fills", ...) — this does not work for colors. Use: figma.variables.setBoundVariableForPaint(paint, "color", variable)',
    });
  }

  // Text characters without font loading
  if (/\.characters\s*=/.test(code) && !/loadFontAsync/.test(code)) {
    warnings.push({
      rule: 'missing-font-load',
      message: 'Setting .characters without loadFontAsync(). Always load fonts before setting text: await figma.loadFontAsync({ family: "Inter", style: "Regular" })',
    });
  }

  // textAutoResize before characters
  for (let i = 0; i < lines.length; i++) {
    if (/\.textAutoResize\s*=/.test(lines[i])) {
      const after = lines.slice(i + 1, i + 5).join('\n');
      if (/\.characters\s*=/.test(after)) {
        warnings.push({
          rule: 'resize-before-characters',
          line: i + 1,
          message: 'textAutoResize set before .characters. Set characters first, then textAutoResize.',
        });
      }
    }
  }

  // Direct color assignment without variable binding (informational)
  const hexMatches = code.match(/fills\s*=\s*\[\s*\{\s*type:\s*['"]SOLID['"]/g);
  if (hexMatches && hexMatches.length > 2 && !/importVariableByKeyAsync/.test(code) && !/setBoundVariableForPaint/.test(code)) {
    warnings.push({
      rule: 'hardcoded-colors',
      message: `Found ${hexMatches.length} hardcoded color fills without variable binding. Consider using design system variables for consistency.`,
    });
  }

  return { errors, warnings };
}

module.exports = { lintScript };
