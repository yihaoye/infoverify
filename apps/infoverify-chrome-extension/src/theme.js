// ---------- Colours ----------
// All colours of the extension. A classic script, because the card and the marks are injected
// into pages, where no stylesheet of the extension can be loaded. tests/theme.test.mjs checks
// that they can be read and told apart.
(() => {
  // The interface is black, white and grey. Blue is for switches, progress and the focus.
  // On the card, the scores and what can be clicked are teal: a bluish one, because a score is
  // no result and must not look like a green one. Results have their own colours, and
  // "disputed" is also used for errors and for what deletes something. On black, muted
  // colours of the same brightness look alike, so there they are stronger and the grey is
  // darker.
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
    --evidence: light-dark(#0e7490, #4cc3d9);
    --covered: light-dark(#55735a, #84d696);
    --disputed: light-dark(#9b5049, #f0887e);
    --unclear: light-dark(#8c8983, #828282);
  `;

  // Behind the white number next to the text.
  const badges = { waiting: "#7b6832", running: "#7b6832", covered: "#3f7a4e", disputed: "#b0453b", unclear: "#6b6862" };

  // Behind the text on the page: the part that was checked, and paler what surrounds it. The
  // dark letters keep it readable on dark pages too. The grey is lighter than the others, so
  // that those who cannot tell red from green see a difference in brightness.
  const marks = {
    waiting: "#f4ecd0", running: "#f2d86f",
    covered: "#98d8a8", "covered-around": "#dcefe1",
    disputed: "#ea8b80", "disputed-around": "#f8dfdb",
    unclear: "#d6d6d6", "unclear-around": "#ededed"
  };

  // The sign of a result, for those who cannot tell the colours apart: the same as next to the
  // text on the page. Screen readers get the words beside it only.
  const signs = `
    .sign::before { content: "?" / ""; flex: none; display: inline-grid; place-items: center; width: 16px; height: 16px; border-radius: 50%; background: var(--unclear); color: var(--surface); font: 700 11px/1 system-ui, sans-serif; }
    .sign.running::before { content: "…" / ""; }
    .sign.covered::before { content: "✓" / ""; background: var(--covered); }
    .sign.disputed::before { content: "!" / ""; background: var(--disputed); }
  `;

  globalThis.infoverifyTheme = { tokens, signs, badges, marks, onBadge: "#ffffff", onMark: "#191919", shadow: "rgba(0, 0, 0, 0.2)" };

  // Our own pages use the tokens as they are. Nothing is added to other pages.
  if (globalThis.document && location.protocol === "chrome-extension:") {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(`:root { ${tokens} } ${signs}`);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }
})();
