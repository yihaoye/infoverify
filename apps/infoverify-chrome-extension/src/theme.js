// ---------- Colours ----------
// All colours of the extension. A classic script, because the card and the marks are injected
// into pages, where no stylesheet of the extension can be loaded. tests/theme.test.mjs checks
// that they can be read and told apart.
(() => {
  // The interface is black, white and grey. Blue is for switches, progress and the focus.
  // Results have their own colours, and "disputed" is also used for errors and for what
  // deletes something.
  const tokens = `
    color-scheme: light dark;
    --text: light-dark(#191919, #ededed);
    --muted: light-dark(#666666, #a8a8a8);
    --line: light-dark(#e3e3e3, #303030);
    --fill: light-dark(#ededed, #3b3b3b);
    --off: light-dark(#8f8f8f, #737373);
    --surface: light-dark(#ffffff, #191919);
    --accent: light-dark(#2370cd, #407bd9);
    --knob: light-dark(#ffffff, #ffffff);
    --covered: light-dark(#55735a, #a5c0a6);
    --disputed: light-dark(#9b5049, #dba49c);
    --unclear: light-dark(#8c8983, #a8a49d);
  `;

  // Behind the white number next to the text.
  const badges = { waiting: "#7b6832", running: "#7b6832", covered: "#55735a", disputed: "#9b5049", unclear: "#6b6862" };

  // Behind the text on the page: the part that was checked, and paler what surrounds it. The
  // dark letters keep it readable on dark pages too. The grey is lighter than the others, so
  // that those who cannot tell red from green see a difference in brightness.
  const marks = {
    waiting: "#f4ecd0", running: "#ead690",
    covered: "#a9c9b3", "covered-around": "#e0ebe3",
    disputed: "#d7978d", "disputed-around": "#f3dfdb",
    unclear: "#d9d6d2", "unclear-around": "#efedea"
  };

  globalThis.infoverifyTheme = { tokens, badges, marks, onBadge: "#ffffff", onMark: "#191919", shadow: "rgba(0, 0, 0, 0.2)" };

  // Our own pages use the tokens as they are. Nothing is added to other pages.
  if (globalThis.document && location.protocol === "chrome-extension:") {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(`:root { ${tokens} }`);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }
})();
