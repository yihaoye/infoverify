// ---------- Preview under the pointer ----------
// Injected before marks.js, which says what the pointer is on. Shows the result of a marked
// text in a sentence, with the headline that says most about it. The card has the rest.
(() => {
  globalThis.infoverifyPreview?.hide();

  // A pointer that only passes by shows nothing.
  const SHOW_MS = 350;
  // Time to move from the text into the preview.
  const HIDE_MS = 250;
  const GAP = 6;
  const MARGIN = 8;

  const { tokens, signs, shadow } = globalThis.infoverifyTheme;
  const STYLES = `
    * { box-sizing: border-box; margin: 0; }
    div {${tokens}
      width: max-content; max-width: min(320px, calc(100vw - ${2 * MARGIN}px)); padding: 10px 12px;
      border: 1px solid var(--line); border-radius: 12px; background: var(--surface); box-shadow: 0 6px 20px ${shadow};
      color: var(--text); font: 13px/1.4 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; text-align: left;
    }
    .title { display: flex; align-items: center; gap: 8px; font-weight: 650; }
    .item { margin-top: 6px; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; }
    .byline, .note { margin-top: 2px; color: var(--muted); font-size: 11.5px; }
    .byline b { color: var(--covered); font-weight: 600; }
    .byline b.contradict { color: var(--disputed); }
    footer { display: flex; gap: 14px; margin-top: 8px; }
    button { padding: 0; border: 0; background: none; color: var(--evidence); font: inherit; font-weight: 600; cursor: pointer; }
    button:last-child { color: var(--muted); }
    button:hover { text-decoration: underline; }
    ${signs}
  `;

  const host = document.createElement("div");
  // Inline and important, so that no style of the page applies.
  host.style.cssText = "all: initial !important; position: fixed !important; z-index: 2147483647 !important;";
  const root = host.attachShadow({ mode: "closed" });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(STYLES);
  root.adoptedStyleSheets = [sheet];
  const box = document.createElement("div");
  box.setAttribute("role", "tooltip");
  root.append(box);

  // What the pointer is on: { runId, rect, view, open, ignore }.
  let target = null;
  let timer = 0;
  // Of the listeners while it is shown.
  let events = new AbortController();

  function element(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
  }

  function button(label, action) {
    const node = element("button", "", label);
    node.type = "button";
    node.addEventListener("click", () => {
      hide();
      action();
    });
    return node;
  }

  function draw({ view, open, ignore }) {
    const { tone = "running", title, item, note, details, ignore: ignoreLabel } = view;
    const parts = [element("p", `title sign ${tone}`, title)];
    if (item) {
      const byline = element("p", "byline", "");
      if (item.tag) byline.append(element("b", item.stance, item.tag), item.byline ? " · " : "");
      byline.append(item.byline);
      parts.push(element("p", "item", item.title), byline);
    }
    if (note) parts.push(element("p", "note", note));
    const footer = element("footer", "", "");
    footer.append(button(details, open), button(ignoreLabel, ignore));
    box.replaceChildren(...parts, footer);
  }

  // Below the line under the pointer, or above it.
  function place({ rect }) {
    const { offsetWidth: width, offsetHeight: height } = box;
    const isBelow = rect.bottom + GAP + height + MARGIN <= innerHeight || rect.top < height + GAP + MARGIN;
    const left = Math.max(MARGIN, Math.min(rect.left - 24, document.documentElement.clientWidth - width - MARGIN));
    host.style.setProperty("left", `${left}px`, "important");
    host.style.setProperty("top", `${isBelow ? rect.bottom + GAP : rect.top - GAP - height}px`, "important");
  }

  function show() {
    timer = 0;
    // A new mark hears a moment later how its check is going; update() then shows it.
    if (!target.view) return;
    draw(target);
    document.documentElement.append(host);
    place(target);
    events.abort();
    events = new AbortController();
    const options = { capture: true, passive: true, signal: events.signal };
    addEventListener("scroll", () => hide(), options);
    addEventListener("pointerdown", ({ target: pressed }) => pressed !== host && hide(), options);
    addEventListener("keydown", ({ key }) => key === "Escape" && hide(), options);
  }

  // Of any text, or only of the one with this run id.
  function hide(runId = target?.runId) {
    if (runId !== target?.runId) return;
    clearTimeout(timer);
    timer = 0;
    target = null;
    events.abort();
    host.remove();
  }

  // `next` is null when the pointer is on no marked text.
  function point(next) {
    if (next?.runId === target?.runId) {
      if (!next) return;
      // Back before it was hidden, or still waiting: it stays where it is.
      if (host.isConnected) {
        clearTimeout(timer);
        timer = 0;
      } else {
        target = next;
      }
      return;
    }
    if (next) {
      hide();
      target = next;
      timer = setTimeout(show, SHOW_MS);
    } else if (!host.isConnected) {
      hide();
    } else if (!timer) {
      timer = setTimeout(hide, HIDE_MS);
    }
  }

  // The check went on while its preview was open.
  function update(runId, view) {
    if (target?.runId !== runId || !view) return;
    target = { ...target, view };
    if (host.isConnected) {
      draw(target);
      place(target);
    } else if (!timer) {
      show();
    }
  }

  host.addEventListener("pointerenter", () => {
    clearTimeout(timer);
    timer = 0;
  });
  host.addEventListener("pointerleave", () => point(null));
  // A click in it is not for the page.
  for (const type of ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "keydown", "keypress", "keyup"]) {
    host.addEventListener(type, (event) => event.stopPropagation());
  }

  globalThis.infoverifyPreview = { host, point, update, hide };
})();
