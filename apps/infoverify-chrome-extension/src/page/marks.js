// ---------- Marks on the checked text ----------
// Injected into the page on right-click only, after theme.js, card.js and preview.js. Marks the selected
// text while it is checked, shows the outcome by its colour and a small badge with the score,
// a preview under the pointer, and opens the card on a click. Nothing in the page itself is changed.
(() => {
  // A new right-click finds the marks still there. After an update of the extension the
  // old script cannot be reached any more, so this one takes its place.
  if (globalThis.infoverifyMarks?.isAlive()) return;
  globalThis.infoverifyMarks?.destroy();

  const highlightName = (state) => `infoverify-${state}`;
  // Pages move their text at any time without saying so.
  const CHECK_POSITION_MS = 400;
  // Reading a whole page takes longer, so text that is gone is looked for less often.
  const SEARCH_AGAIN_MS = 2000;
  // Enough to tell two copies of a text on a page apart.
  const CONTEXT_CHARS = 40;
  const MAX_PAGE_CHARS = 3_000_000;

  const { badges, marks: markColors, onBadge, onMark, shadow } = globalThis.infoverifyTheme;
  const STYLES = `
    button {
      position: fixed; display: grid; place-items: center; min-width: 20px; height: 20px; padding: 0 5px; margin: 0;
      border: 2px solid ${onBadge}; border-radius: 10px; box-shadow: 0 1px 4px ${shadow};
      color: ${onBadge}; font: 700 11px/1 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; cursor: pointer; white-space: nowrap;
    }
    button::before { content: ""; position: absolute; inset: -6px; }
    button:focus-visible { outline: 3px solid ${onMark}; box-shadow: 0 0 0 5px ${onBadge}; }
    ${Object.entries(badges).map(([state, color]) => `.${state} { background: ${color}; }`).join("\n")}
    .running { animation: pulse 1.2s ease-in-out infinite; }
    @keyframes pulse { 50% { opacity: 0.45; } }
    @media (prefers-reduced-motion: reduce) { .running { animation: none; } }
  `;

  // The end of the names of the colours for what surrounds the checked part.
  const AROUND = "-around";
  const markSheet = new CSSStyleSheet();
  markSheet.replaceSync(Object.entries(markColors).map(([state, color]) => `::highlight(${highlightName(state)}) { background-color: ${color}; color: ${onMark}; }`).join("\n"));
  // Red is the one that matters most, so it can be seen without its colour too.
  markSheet.insertRule(`::highlight(${highlightName("disputed")}) { text-decoration: underline 2px ${badges.disputed}; }`, markSheet.cssRules.length);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, markSheet];

  // Those of automatic checks have `isAuto`, and `isHidden` until
  // the background script has said how they look.
  // By run id: { range, text, before, after, state, excerpts, parts, badge, searchAt }.
  // `range` is null while the text is not on the page. `excerpts` are the words that were
  // checked, null for the whole text, and `parts` their ranges. After `expiresAt` a mark is
  // taken away.
  const marks = new Map();

  const host = document.createElement("div");
  // Inline and important, so that no style of the page applies.
  host.style.cssText = "all: initial !important; position: fixed !important; left: 0 !important; top: 0 !important; z-index: 2147483646 !important;";
  const root = host.attachShadow({ mode: "closed" });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(STYLES);
  root.adoptedStyleSheets = [sheet];

  const events = new AbortController();
  const { signal } = events;

  // ---------- Finding the text again ----------
  // Pages such as X take posts out while they are off screen, and put new ones in.
  function textNodes(root = document.body) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let length = 0;
    while (walker.nextNode() && length < MAX_PAGE_CHARS) {
      nodes.push({ node: walker.currentNode, start: length });
      length += walker.currentNode.data.length;
    }
    return { nodes, all: nodes.map(({ node }) => node.data).join("") };
  }

  // Where a range is in the text of the page, or null.
  function placeOf(range, { nodes }) {
    const first = nodes.find(({ node }) => range.intersectsNode(node) && range.comparePoint(node, node.length) >= 0);
    if (!first) return null;
    const start = first.start + (first.node === range.startContainer ? range.startOffset : 0);
    return { start, end: start + range.toString().length };
  }

  // The text around a range, to recognise the same place later.
  function contextOf(range) {
    const page = textNodes();
    const { all } = page;
    const place = placeOf(range, page);
    if (!place) return { before: "", after: "" };
    const { start, end } = place;
    return { before: all.slice(Math.max(0, start - CONTEXT_CHARS), start), after: all.slice(end, end + CONTEXT_CHARS) };
  }

  function rangeOf(start, end, { nodes }) {
    const boundary = (offset, isEnd) => {
      const found = nodes.findLast((entry) => (isEnd ? entry.start < offset : entry.start <= offset));
      return [found.node, offset - found.start];
    };
    const range = new Range();
    range.setStart(...boundary(start, false));
    range.setEnd(...boundary(end, true));
    return range;
  }

  // Finds a text although spaces and line breaks differ.
  function patternOf(text) {
    const words = text.trim().split(/\s+/).map((word) => word.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&"));
    return new RegExp(words.join("\\s*"), "gu");
  }

  // The ranges of the words that were checked, inside the marked text.
  function findParts({ range, excerpts }) {
    if (!range || !excerpts?.length) return [];
    const { commonAncestorContainer: root } = range;
    const page = textNodes(root.nodeType === Node.TEXT_NODE ? root.parentNode : root);
    const place = placeOf(range, page);
    if (!place) return [];
    const text = page.all.slice(place.start, place.end);
    return excerpts.flatMap((excerpt) => {
      const [found] = text.matchAll(patternOf(excerpt));
      return found ? [rangeOf(place.start + found.index, place.start + found.index + found[0].length, page)] : [];
    });
  }

  // For a mark of an earlier visit, of which only the text is known. Scripts in the page can hold a copy of the text, so only one that is shown
  // counts. Of several the first is taken: they say the same.
  function findStored({ stored }, page) {
    for (const { index, 0: { length } } of page.all.matchAll(patternOf(stored))) {
      const range = rangeOf(index, index + length, page);
      if (visibleRects(range).length > 0) return range;
    }
    return null;
  }

  function findAgain({ text, before, after }, page) {
    const { all } = page;
    const inContext = all.indexOf(before + text + after);
    let start = inContext + before.length;
    if (inContext < 0) {
      // Neighbours such as "2h" change. Without them only a text that is there once is certain.
      start = all.indexOf(text);
      if (start < 0 || all.indexOf(text, start + 1) >= 0) return null;
    }
    return rangeOf(start, start + text.length, page);
  }

  // ---------- Drawing ----------
  function paint() {
    const ranges = Object.fromEntries(Object.keys(markColors).map((name) => [name, []]));
    for (const { range, isHidden, state, excerpts, parts } of marks.values()) {
      if (!range || isHidden) continue;
      ranges[excerpts ? state + AROUND : state].push(range);
      if (excerpts) ranges[state].push(...parts);
    }
    for (const [name, found] of Object.entries(ranges)) {
      if (found.length === 0) {
        CSS.highlights.delete(highlightName(name));
        continue;
      }
      const highlight = new Highlight(...found);
      // Painted over the paler colour of the whole text.
      highlight.priority = name.endsWith(AROUND) ? 0 : 1;
      CSS.highlights.set(highlightName(name), highlight);
    }
  }

  const visibleRects = (range) => [...range.getClientRects()].filter(({ width, height }) => width > 0 && height > 0);

  // At the upper right corner of the last line.
  function place(mark) {
    const { range, badge } = mark;
    const rect = range && !mark.isHidden && visibleRects(range).at(-1);
    const isShown = rect && rect.top > -20 && rect.top < innerHeight + 20;
    badge.style.display = isShown ? "" : "none";
    if (!isShown) return;
    badge.style.left = `${Math.max(0, Math.min(rect.right - 4, document.documentElement.clientWidth - badge.offsetWidth - 6))}px`;
    badge.style.top = `${rect.top - 11}px`;
  }

  const placeAll = () => marks.forEach(place);

  function check() {
    if (document.hidden) return;
    if (!host.isConnected && marks.size > 0) document.documentElement.append(host);
    let page = null;
    let changed = false;
    for (const [runId, mark] of marks) {
      // The reader offers the text again when it is read again.
      if (Date.now() > mark.expiresAt) {
        remove(runId);
        continue;
      }
      if (!mark.stored && mark.range?.toString() === mark.text) continue;
      if (!mark.range && Date.now() < mark.searchAt) continue;
      page ??= textNodes();
      const range = mark.stored ? findStored(mark, page) : findAgain(mark, page);
      mark.searchAt = Date.now() + SEARCH_AGAIN_MS;
      changed ||= Boolean(range || mark.range);
      if (range && mark.stored) {
        // A newer check of the same text is marked already.
        if ([...marks.values()].some((other) => other.range && overlap(other.range, range))) {
          remove(runId);
          continue;
        }
        Object.assign(mark, { stored: "", range, text: range.toString() }, contextOf(range));
      } else {
        mark.range = range;
      }
      mark.parts = findParts(mark);
    }
    if (changed) paint();
    placeAll();
  }

  // ---------- Marks ----------
  function openCard(runId) {
    // The extension was updated or removed: nobody could fill the card.
    if (!isAlive()) return destroy();
    const mark = marks.get(runId);
    globalThis.infoverifyPreview.hide();
    globalThis.infoverifyCard.open({ runId, range: mark?.range?.cloneRange() });
  }

  // Its text is left alone from now on. The history keeps the result.
  function ignore(runId) {
    if (!isAlive()) return destroy();
    remove(runId);
    chrome.runtime.sendMessage({ type: "IGNORE_CHECK", runId }).catch(() => {});
  }

  function remove(runId) {
    globalThis.infoverifyPreview.hide(runId);
    marks.get(runId)?.badge.remove();
    marks.delete(runId);
    paint();
  }

  function update(runId, { state, badge, label, preview, excerpts = null, expiresAt = Infinity, isHidden = false }) {
    const mark = marks.get(runId);
    if (!mark) return;
    mark.isHidden = isHidden;
    mark.state = state;
    mark.excerpts = excerpts;
    // One that the user asked for stays, however old it is.
    mark.expiresAt = mark.isAsked ? Infinity : expiresAt;
    mark.parts = findParts(mark);
    mark.preview = preview;
    globalThis.infoverifyPreview.update(runId, preview);
    mark.badge.className = state;
    mark.badge.textContent = badge;
    mark.badge.setAttribute("aria-label", label);
    paint();
    place(mark);
  }

  const overlap = (one, other) => one.compareBoundaryPoints(Range.START_TO_END, other) > 0 && one.compareBoundaryPoints(Range.END_TO_START, other) < 0;

  function addMark(runId, mark, view) {
    const badge = document.createElement("button");
    badge.type = "button";
    badge.addEventListener("click", () => openCard(runId));
    badge.addEventListener("pointerenter", () => pointAt(runId, badge.getBoundingClientRect()));
    badge.addEventListener("pointerleave", () => pointAt(null));
    root.append(badge);
    marks.set(runId, { ...mark, badge });
    if (!host.isConnected) document.documentElement.append(host);
    update(runId, view);
  }

  function add(runId, range, isAuto = false) {
    addMark(runId, { range, text: range.toString(), ...contextOf(range), isAuto }, { state: "waiting", badge: "…", label: "InfoVerify", preview: null, isHidden: isAuto });
  }

  // After a reload: `list` has the earlier checks of this page, the newest first.
  function restore(list) {
    for (const { runId, text, isAuto, isAsked, view } of list) {
      if (!marks.has(runId) && text.trim()) addMark(runId, { range: null, stored: text, searchAt: 0, isAuto, isAsked }, view);
    }
    check();
  }

  // Goes to the text of a check from the side panel. Returns whether it is on the page.
  function show(stored) {
    const { runId } = stored;
    if (marks.has(runId)) marks.get(runId).searchAt = 0;
    restore([{ ...stored, isAsked: true }]);
    const mark = marks.get(runId);
    if (!mark?.range) return false;
    // At once: the card is placed next to where the text is now.
    mark.range.startContainer.parentElement.scrollIntoView({ block: "center", behavior: "instant" });
    openCard(runId);
    return true;
  }

  // For the paragraph `range` of an automatic check. It leaves the
  // user's selection alone.
  function startQuietly(runId, range) {
    for (const [id, mark] of marks) {
      if (!mark.range || !overlap(mark.range, range)) continue;
      // Shown already, or the user's own. Otherwise the text has changed, as after "Show more".
      if (id === runId || !mark.isAuto) return;
      remove(id);
    }
    remove(runId);
    add(runId, range.cloneRange(), true);
    // It may be an earlier check of the same text, which is finished.
    chrome.runtime.sendMessage({ type: "CARD_READY", runId }).catch(() => {});
  }

  // Marks the selected text. Where that is not possible, as in a text field, a PDF or an
  // embedded frame, the card opens right away.
  function start(runId) {
    const selection = getSelection();
    const range = selection?.rangeCount && !selection.isCollapsed ? selection.getRangeAt(0).cloneRange() : null;
    const text = range?.toString() || "";
    if (!text.trim() || visibleRects(range).length === 0) {
      globalThis.infoverifyCard.open({ runId });
      return;
    }
    // The same text once more: the new check takes the place of the old one.
    for (const [id, mark] of marks) {
      if (mark.range && overlap(mark.range, range)) remove(id);
    }
    globalThis.infoverifyCard.close();
    // The same text elsewhere on the page: the mark goes to the one that was selected.
    remove(runId);
    add(runId, range);
    // The selection would hide the mark.
    selection.removeAllRanges();
  }

  // ---------- Events ----------
  function onMessage(message, sender, respond) {
    if (message?.type === "CARD_VIEW") update(message.runId, message.mark);
    if (message?.type === "CHECKS_GONE") message.runIds.forEach(remove);
    if (message?.type === "SHOW_CHECK") respond(show(message.mark));
  }

  const CONTROLS = "a, button, input, textarea, select, summary, label, [role=button], [contenteditable]";

  // The marked text under the pointer: its run id and the line, or null.
  function hitBy({ target, clientX, clientY }) {
    const isInside = ({ left, right, top, bottom }) => clientX >= left && clientX <= right && clientY >= top && clientY <= bottom;
    for (const [runId, { range, isHidden }] of marks) {
      const line = range && !isHidden && range.intersectsNode(target) && visibleRects(range).find(isInside);
      if (line) return { runId, line };
    }
    return null;
  }

  // A click on marked text opens the card too, but links in it still work.
  function onClick(event) {
    if (event.button !== 0 || !getSelection().isCollapsed || event.target === host || event.target.closest?.(CONTROLS)) return;
    const hit = hitBy(event);
    if (!hit) return;
    event.preventDefault();
    event.stopPropagation();
    openCard(hit.runId);
  }

  function pointAt(runId, rect) {
    const mark = marks.get(runId);
    globalThis.infoverifyPreview.point(mark && isAlive() ? { runId, rect, view: mark.preview, open: () => openCard(runId), ignore: () => ignore(runId) } : null);
  }

  // Not while text is being selected or the card is there.
  function onMove(event) {
    if (marks.size === 0 || event.target === host || event.target === globalThis.infoverifyPreview.host) return;
    const isFree = event.buttons === 0 && getSelection().isCollapsed && !globalThis.infoverifyCard.isOpen();
    const hit = isFree && hitBy(event);
    if (hit) pointAt(hit.runId, new DOMRect(event.clientX, hit.line.top, 0, hit.line.height));
    else pointAt(null);
  }

  chrome.runtime.onMessage.addListener(onMessage);
  addEventListener("click", onClick, { capture: true, signal });
  addEventListener("pointermove", onMove, { capture: true, passive: true, signal });
  addEventListener("scroll", placeAll, { capture: true, passive: true, signal });
  addEventListener("resize", placeAll, { signal });
  for (const type of ["pointerdown", "mousedown", "mouseup", "click", "keydown", "keypress", "keyup"]) {
    host.addEventListener(type, (event) => event.stopPropagation());
  }
  const timer = setInterval(check, CHECK_POSITION_MS);

  function isAlive() {
    return Boolean(chrome.runtime?.id);
  }

  function destroy() {
    clearInterval(timer);
    events.abort();
    for (const runId of [...marks.keys()]) remove(runId);
    host.remove();
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter((sheet) => sheet !== markSheet);
  }

  globalThis.infoverifyMarks = { start, startQuietly, restore, isAlive, destroy };
})();
