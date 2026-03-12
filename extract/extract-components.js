/**
 * extract-components.js
 * Extracts all component keys from the open Figma DS library.
 * Run via: bridge extract
 * Or directly via runScript action.
 */
return (async function() {
  var components = figma.root.findAllWithCriteria({ types: ['COMPONENT'] });
  var result = components.map(function(c) {
    return {
      key: c.key,
      name: c.name,
      id: c.id,
      description: c.description || '',
      remote: c.remote,
      pageId: c.parent ? (function(n) {
        while (n && n.type !== 'PAGE') n = n.parent;
        return n ? n.id : null;
      })(c) : null,
      pageName: c.parent ? (function(n) {
        while (n && n.type !== 'PAGE') n = n.parent;
        return n ? n.name : null;
      })(c) : null,
    };
  });
  // Sort by name for easier reading
  result.sort(function(a, b) { return a.name.localeCompare(b.name); });
  return result;
})();
