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
  // Always below and to the left of the pointer, so that the user knows where it comes.
  // Translation buttons are centred on the pointer or to its right (Google Translate, DeepL and
  // Immersive Translate, 2026-12-30), so both fit in a row.
  const GAP = 12;
  const ASIDE = 16;
  // From the selected text. A pointer further away is somewhere else on the page.
  const MAX_AWAY = 60;
  // Chrome does not arrange the buttons of extensions. When something is there already, this
  // one goes further left. From this z-index on, it is taken for a button or a menu.
  const MIN_LAYER = 1000;
  const PROBE_STEP = 7;
  const STEPS_LEFT = 6;
  // So often the button is used with its word, until the icon is known.
  const LEARNED_AFTER = 3;

  const { tokens, shadow } = globalThis.infoverifyTheme;
  const STYLES = `
    button {${tokens}
      display: flex; align-items: center; height: 28px; padding: 0 4px; margin: 0;
      border: 1px solid var(--line); border-radius: 14px; background: var(--surface); box-shadow: 0 2px 8px ${shadow};
      color: var(--text); font: 600 13px/1 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; cursor: pointer; white-space: nowrap;
    }
    button:hover { background: var(--fill); }
    span { max-width: 0; overflow: hidden; transition: max-width 0.15s; }
    .new span, button:hover span, button:focus-visible span { max-width: 80px; }
    span::before { content: ""; padding-left: 6px; }
    span::after { content: ""; padding-left: 6px; }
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
  const word = document.createElement("span");
  word.textContent = "Check";
  button.append(icon, word);
  root.append(button);

  const events = new AbortController();
  const { signal } = events;
  let timer = 0;
  let isPressed = false;
  let used = 0;
  // Where the mouse button was released, or null after a key.
  let pointer = null;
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

  // The last line that can be seen.
  function lineOf(selection) {
    return [...selection.getRangeAt(0).getClientRects()].findLast(({ width, height, top, bottom }) => width > 0 && height > 0 && top >= 0 && bottom <= innerHeight);
  }

  // Whether something floats above the page there. `text` is a part of the page.
  function isTaken(x, y, text) {
    const top = document.elementFromPoint(x, y);
    if (!top || top.contains(text)) return false;
    for (let node = top; node && !node.contains(text); node = node.parentElement) {
      if (Number(getComputedStyle(node).zIndex) >= MIN_LAYER) return true;
    }
    // Drawn in a shadow root: the element itself is empty and somewhere else.
    const box = top.getBoundingClientRect();
    return !top.hasChildNodes() && (x < box.left || x > box.right || y < box.top || y > box.bottom);
  }

  function isFree(left, top, { width, height }, text) {
    for (let x = left; x <= left + width; x += PROBE_STEP) {
      for (let y = top; y <= top + height; y += PROBE_STEP) {
        if (isTaken(x, y, text)) return false;
      }
    }
    return true;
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
    const line = lineOf(selection);
    if (!line || !hasEnoughWords(selection.toString())) return;

    button.classList.toggle("new", used < LEARNED_AFTER);
    // Measured out of sight, so that it does not hide what may be there.
    host.style.setProperty("top", "-99px", "important");
    document.documentElement.append(host);
    const size = { width: button.offsetWidth, height: button.offsetHeight };
    // The pointer can be far from the end of the text: after a triple click, or when the mouse
    // was released beside it. Without a pointer nearby, as if it were at the end.
    const area = selection.getRangeAt(0).getBoundingClientRect();
    const isNear = pointer && pointer.y > area.top - MAX_AWAY && pointer.y < area.bottom + MAX_AWAY;
    const { x, y } = isNear ? pointer : { x: line.right, y: line.bottom - GAP / 2 };
    const top = y + GAP + size.height <= innerHeight ? y + GAP : y - GAP - size.height;
    const right = Math.max(x - ASIDE, size.width);
    const steps = Array.from({ length: STEPS_LEFT }, (_, step) => right - step * size.height).filter((edge) => edge >= size.width);
    const edge = steps.find((at) => isFree(at - size.width, top, size, selection.anchorNode)) ?? right;
    host.style.setProperty("top", `${top}px`, "important");
    // By its right edge: the word opens to the left, away from the others.
    host.style.setProperty("right", `${document.documentElement.clientWidth - edge}px`, "important");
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
    used += 1;
    void chrome.storage.local.set({ selectUsed: used });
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
    listen(type, ({ clientX: x, clientY: y }) => {
      isPressed = false;
      pointer = { x, y };
      showSoon();
    });
  }
  listen("keydown", ({ key }) => key === "Escape" && hide());
  // After selecting with the keyboard.
  listen("keyup", ({ key }) => {
    if (key === "Escape" || host.isConnected) return;
    pointer = null;
    showSoon();
  });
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
  void chrome.storage.local.get({ selectUsed: 0 }).then(({ selectUsed }) => {
    used = selectUsed;
  });
  globalThis.infoverifySelect = { isAlive, destroy };
})();
