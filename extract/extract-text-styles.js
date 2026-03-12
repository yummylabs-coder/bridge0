/**
 * extract-text-styles.js
 * Extracts all text styles with font info.
 */
return (async function() {
  var styles = await figma.getLocalTextStylesAsync();
  return styles.map(function(s) {
    return {
      key: s.key,
      id: s.id,
      name: s.name,
      fontFamily: s.fontName ? s.fontName.family : null,
      fontStyle: s.fontName ? s.fontName.style : null,
      fontSize: s.fontSize,
      lineHeight: s.lineHeight,
      letterSpacing: s.letterSpacing,
      paragraphSpacing: s.paragraphSpacing,
      textCase: s.textCase,
      textDecoration: s.textDecoration,
      description: s.description || '',
    };
  }).sort(function(a, b) { return a.name.localeCompare(b.name); });
})();
