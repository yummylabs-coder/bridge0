/**
 * extract-effects.js
 * Extracts effect styles (shadows, blurs) from the DS library.
 */
return (async function() {
  var styles = await figma.getLocalEffectStylesAsync();
  return styles.map(function(s) {
    return {
      key: s.key,
      id: s.id,
      name: s.name,
      effects: s.effects.map(function(e) {
        return {
          type: e.type,
          visible: e.visible,
          radius: e.radius,
          spread: e.spread,
          color: e.color,
          offset: e.offset,
          blendMode: e.blendMode,
        };
      }),
      description: s.description || '',
    };
  }).sort(function(a, b) { return a.name.localeCompare(b.name); });
})();
