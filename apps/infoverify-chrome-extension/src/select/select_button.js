// ---------- A button next to selected text that checks it ----------
// Runs on all websites once the user turned the button on, after theme.js. It looks at the
// selection only, and nothing leaves the page before a click.
(() => {
  if (globalThis.infoverifySelect?.isAlive()) return;
  globalThis.infoverifySelect?.destroy();

  // A double click for a word is not over before.
  const DELAY_MS = 250;
  // One or two words are selected to be copied or looked up, and say nothing to check.
  const MIN_WORDS = 3;
  const GAP = 5;
  // Translation buttons are where the pointer stopped, centred on it or to its right: mostly
  // below the text after selecting forwards and above it after selecting backwards (Google
  // Translate, DeepL and Immersive Translate, 2026-12-30). This one goes to the left of that
  // point and to the other side, so that both can be used.
  const ASIDE = 18;

  const { tokens, shadow } = globalThis.infoverifyTheme;
  const STYLES = `
    button {${tokens}
      display: flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px; margin: 0;
      border: 1px solid var(--line); border-radius: 14px; background: var(--surface); box-shadow: 0 2px 8px ${shadow};
      color: var(--text); font: 600 13px/1 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; cursor: pointer; white-space: nowrap;
    }
    button:hover { background: var(--fill); }
    svg { width: 18px; height: 18px; fill: none; stroke: currentcolor; stroke-width: 1.6; stroke-linecap: round; }
  `;
  // The glasses of the extension's icon.
  const ICON = "M8.5 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0zm9 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0zm-9-.5q1.5-1 3 0M2.5 10 1 8.5M17.5 10 19 8.5";

  const words = new Intl.Segmenter(undefined, { granularity: "word" });
  const host = document.createElement("div");
  // Inline and important, so that no style of the page applies.
  host.style.cssText = "all: initial !important; position: fixed !important; z-index: 2147483646 !important;";
  const root = host.attachShadow({ mode: "closed" });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(STYLES);
  root.adoptedStyleSheets = [sheet];

  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("viewBox", "0 0 20 20");
  icon.setAttribute("aria-hidden", "true");
  icon.append(document.createElementNS("http://www.w3.org/2000/svg", "path"));
  icon.firstChild.setAttribute("d", ICON);
  const button = document.createElement("button");
  button.type = "button";
  button.title = "Check with InfoVerify";
  button.append(icon, "Check");
  root.append(button);

  const events = new AbortController();
  const { signal } = events;
  let timer = 0;
  let isPressed = false;
  // From the end of a click or key until Esc or the next click.
  let isWanted = false;

  function hasEnoughWords(text) {
    let count = 0;
    for (const { isWordLike } of words.segment(text)) {
      if (isWordLike) count += 1;
      if (count === MIN_WORDS) return true;
    }
    return false;
  }

  // The first or last line that can be seen, where the user stopped selecting.
  function lineOf(selection, isBackward) {
    const lines = [...selection.getRangeAt(0).getClientRects()].filter(({ width, height, top, bottom }) => width > 0 && height > 0 && top >= 0 && bottom <= innerHeight);
    return lines.at(isBackward ? 0 : -1);
  }

  function show() {
    if (!isAlive()) return destroy();
    const selection = getSelection();
    if (isPressed) return;
    // What a script of the page selects later on is not the user's.
    if (selection.isCollapsed || !selection.rangeCount) return hide();
    const { anchorNode } = selection;
    // Somebody writes there. A text field keeps its selection to itself.
    if ((anchorNode.parentElement ?? anchorNode).isContentEditable || anchorNode.isContentEditable) return;
    const isBackward = selection.direction === "backward";
    const line = lineOf(selection, isBackward);
    if (!line || !hasEnoughWords(selection.toString())) return;

    document.documentElement.append(host);
    const { offsetWidth: width, offsetHeight: height } = button;
    const above = line.top - GAP - height;
    const below = line.bottom + GAP;
    const isBelow = isBackward ? below + height <= innerHeight : above < 0;
    const x = isBackward ? line.left : line.right;
    host.style.setProperty("top", `${isBelow ? below : above}px`, "important");
    host.style.setProperty("left", `${x - ASIDE - width >= 0 ? x - ASIDE - width : x + ASIDE}px`, "important");
  }

  function hide() {
    isWanted = false;
    clearTimeout(timer);
    host.remove();
  }

  function showSoon() {
    isWanted = true;
    clearTimeout(timer);
    timer = setTimeout(show, DELAY_MS);
  }

  function check() {
    // As Chrome gives it to the right-click menu.
    const text = getSelection().toString().replace(/\s+/g, " ").trim();
    hide();
    // The mark takes the place of the selection. Nobody answers after the extension was updated.
    if (text) chrome.runtime.sendMessage({ type: "CHECK_SELECTION", text }).catch(destroy);
  }

  // ---------- Events ----------
  const listen = (type, listener) => addEventListener(type, (event) => {
    if (event.isTrusted && event.target !== host) listener(event);
  }, { capture: true, passive: true, signal });

  listen("pointerdown", ({ button: pressed }) => {
    isPressed = pressed === 0;
    if (isPressed) isWanted = false;
  });
  for (const type of ["pointerup", "pointercancel"]) {
    listen(type, () => {
      isPressed = false;
      showSoon();
    });
  }
  listen("keydown", ({ key }) => key === "Escape" && hide());
  // After selecting with the keyboard.
  listen("keyup", ({ key }) => key !== "Escape" && !host.isConnected && showSoon());
  // The text moved, or it is another one, which Chrome can say after the click that selected
  // it. The button comes back when everything stands still.
  for (const type of ["selectionchange", "scroll", "resize"]) {
    listen(type, () => {
      host.remove();
      if (isWanted) showSoon();
    });
  }

  // The click is not for the page, and its selection stays.
  for (const type of ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "keydown", "keypress", "keyup"]) {
    host.addEventListener(type, (event) => event.stopPropagation());
  }
  button.addEventListener("mousedown", (event) => event.preventDefault());
  button.addEventListener("click", check);

  function onMessage(message) {
    if (message?.type === "SELECT_BUTTON_OFF") destroy();
  }

  const isAlive = () => Boolean(chrome.runtime?.id) && !signal.aborted;

  function destroy() {
    hide();
    events.abort();
    chrome.runtime?.onMessage?.removeListener(onMessage);
  }

  chrome.runtime.onMessage.addListener(onMessage);
  globalThis.infoverifySelect = { isAlive, destroy };
})();
