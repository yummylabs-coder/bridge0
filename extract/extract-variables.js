/**
 * extract-variables.js
 * Extracts all variables (design tokens) from the open Figma file.
 * Includes collections, resolved types, values, and resolved alias values.
 */
return (async function() {
  var collections = await figma.variables.getLocalVariableCollectionsAsync();

  // Build a lookup map of variableId → variable for alias resolution
  var varMap = {};
  for (var ci = 0; ci < collections.length; ci++) {
    var col = collections[ci];
    for (var vi = 0; vi < col.variableIds.length; vi++) {
      var v = await figma.variables.getVariableByIdAsync(col.variableIds[vi]);
      if (v) varMap[v.id] = v;
    }
  }

  // Resolve an alias chain (max 10 hops to prevent cycles)
  function resolveAlias(val, modeId, depth) {
    if (depth > 10) return { _unresolved: true, reason: 'alias chain too deep' };
    if (val && typeof val === 'object' && val.type === 'VARIABLE_ALIAS') {
      var target = varMap[val.id];
      if (!target) return { _unresolved: true, reason: 'target variable not found', aliasId: val.id };
      // Try same modeId first, fall back to first available mode
      var targetVal = target.valuesByMode[modeId];
      if (targetVal === undefined) {
        var modeIds = Object.keys(target.valuesByMode);
        if (modeIds.length > 0) targetVal = target.valuesByMode[modeIds[0]];
      }
      return resolveAlias(targetVal, modeId, depth + 1);
    }
    return val;
  }

  var result = [];

  for (var i = 0; i < collections.length; i++) {
    var col = collections[i];
    for (var j = 0; j < col.variableIds.length; j++) {
      var v = varMap[col.variableIds[j]];
      if (!v) continue;

      var modeValues = {};
      col.modes.forEach(function(mode) {
        var val = v.valuesByMode[mode.modeId];
        if (val && typeof val === 'object' && val.type === 'VARIABLE_ALIAS') {
          var resolved = resolveAlias(val, mode.modeId, 0);
          modeValues[mode.name] = {
            alias: val.id,
            aliasName: varMap[val.id] ? varMap[val.id].name : null,
            resolved: resolved,
          };
        } else {
          modeValues[mode.name] = val;
        }
      });

      result.push({
        key: v.key,
        id: v.id,
        name: v.name,
        resolvedType: v.resolvedType,
        collection: col.name,
        collectionId: col.id,
        modes: col.modes.map(function(m) { return m.name; }),
        values: modeValues,
        scopes: v.scopes || [],
        hiddenFromPublishing: v.hiddenFromPublishing,
      });
    }
  }

  result.sort(function(a, b) { return a.name.localeCompare(b.name); });
  return result;
})();
