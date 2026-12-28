// ---------- Card next to the selected text ----------
// Injected into the page on right-click only, together with marks.js, which opens it. It
// reads where the text is and nothing else, and lives in a closed shadow root, so the
// page can neither style it nor read the results.
(() => {
  // Drawn by an earlier right-click, maybe before the extension was updated.
  globalThis.infoverifyCard?.close();

  // Set in the small window that stands in for pages where no card can be drawn.
  const windowRunId = location.protocol === "chrome-extension:" ? new URLSearchParams(location.search).get("run") : null;

  const GAP = 8;
  const MARGIN = 12;
  // Room for a finished result, so the card does not jump sides when it arrives.
  const EXPECTED_HEIGHT = 300;

  const STYLES = `
    * { box-sizing: border-box; margin: 0; }
    .card {
      color-scheme: light dark;
      --text: light-dark(#0f172a, #e8ecff);
      --muted: light-dark(#55617a, #a8b0d6);
      --line: light-dark(#e2e8f0, #2a3560);
      --accent: light-dark(#0f766e, #2dd4bf);
      --bad: light-dark(#be123c, #fb7185);
      width: min(360px, calc(100vw - ${2 * MARGIN}px));
      max-height: calc(100vh - ${2 * MARGIN}px);
      overflow: auto;
      padding: 12px 14px 14px;
      border: 1px solid var(--line);
      border-radius: 14px;
      background: light-dark(#ffffff, #121a33);
      box-shadow: 0 12px 32px rgba(15, 23, 42, 0.24);
      color: var(--text);
      font: 13px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      text-align: left;
    }
    header { display: flex; align-items: center; justify-content: space-between; color: var(--muted); font-size: 11px; font-weight: 600; }
    button { font: inherit; cursor: pointer; border: 0; border-radius: 8px; }
    button:focus-visible, a:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .close { width: 28px; height: 28px; margin: -4px -6px -4px 0; background: none; color: var(--muted); font-size: 18px; line-height: 1; }
    .close:hover { color: var(--text); }
    .title { display: flex; align-items: center; gap: 8px; margin-top: 4px; font-size: 15px; font-weight: 650; line-height: 1.35; }
    .spinner { flex: none; width: 14px; height: 14px; border: 2px solid var(--line); border-top-color: var(--accent); border-radius: 50%; animation: spin 0.8s linear infinite; }
    @keyframes spin { to { transform: rotate(1turn); } }
    @media (prefers-reduced-motion: reduce) { .spinner { animation-duration: 3s; } }
    .note { margin-top: 4px; color: var(--muted); font-size: 12px; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 5; overflow: hidden; }
    .checked { display: flex; align-items: baseline; gap: 8px; margin-top: 8px; font-size: 12px; }
    .checked p { flex: 1; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; }
    .checked b, .edit { color: var(--muted); font-weight: 600; }
    .link { flex: none; padding: 0; background: none; color: var(--accent); font-weight: 600; }
    .link:hover { text-decoration: underline; }
    .edit { display: block; margin-top: 8px; font-size: 12px; }
    textarea { display: block; width: 100%; margin: 4px 0 8px; padding: 6px 8px; border: 1px solid var(--line); border-radius: 8px; background: none; color: var(--text); font: inherit; font-weight: 400; resize: vertical; }
    .submit { padding: 6px 12px; background: var(--accent); color: light-dark(#ffffff, #0b1020); font-size: 12px; font-weight: 600; }
    ul { list-style: none; padding: 0; margin-top: 10px; border-top: 1px solid var(--line); }
    li { padding: 8px 0; border-bottom: 1px solid var(--line); }
    a { color: inherit; font-weight: 550; text-decoration: none; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
    a:not([href]) { pointer-events: none; }
    a:hover { color: var(--accent); text-decoration: underline; }
    .byline { margin-top: 2px; color: var(--muted); font-size: 11.5px; }
    .tag { color: var(--accent); font-weight: 600; }
    .tag.contradict { color: var(--bad); }
    .title.covered::before, .title.disputed::before, .title.mixed::before, .title.unconfirmed::before, .title.unclear::before { content: ""; flex: none; width: 10px; height: 10px; border-radius: 50%; background: #94a3b8; }
    .title.covered::before { background: #22a35a; }
    .title.disputed::before { background: #e11d48; }
    .score { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-top: 10px; font-weight: 600; }
    .score b { font-size: 22px; line-height: 1.2; font-variant-numeric: tabular-nums; }
    .score small { color: var(--muted); font-size: 12px; font-weight: 500; }
    .score.none { color: var(--muted); }
    .about { color: var(--muted); font-size: 11.5px; }
    .rules { margin-top: 10px; border-top: 1px solid var(--line); }
    details { border-bottom: 1px solid var(--line); }
    summary { display: grid; grid-template-columns: 9.5em 1fr 2em 10px; align-items: center; gap: 8px; padding: 9px 0; cursor: pointer; font-weight: 550; list-style: none; }
    summary::-webkit-details-marker { display: none; }
    summary::after { content: "›"; color: var(--muted); transition: rotate 0.15s; }
    details[open] > summary::after { rotate: 90deg; }
    summary:hover, summary:hover::after { color: var(--accent); }
    summary:focus-visible { outline: 2px solid var(--accent); }
    .bar { height: 6px; border-radius: 3px; background: var(--line); overflow: hidden; }
    .bar i { display: block; height: 100%; border-radius: 3px; background: var(--accent); }
    .unscored { grid-column: 2 / 4; text-align: right; color: var(--muted); font-weight: 500; }
    details .about { padding-bottom: 8px; }
    dt a { font-weight: 400; text-decoration: underline; text-underline-offset: 2px; }
    .number { text-align: right; font-variant-numeric: tabular-nums; }
    dl { display: grid; grid-template-columns: 1fr auto; gap: 2px 12px; margin: 0 0 10px; font-size: 12px; }
    dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; }
    dd.minus { color: var(--bad); }
    details ul { margin: 0 0 4px; }
    details li:last-child { border-bottom: 0; }
    .rules details:last-child { border-bottom: 0; }
    details > details { border-top: 1px solid var(--line); }
    .group { margin: 10px 0 0; color: var(--muted); font-size: 11.5px; font-weight: 600; }
    .group + dl { margin: 2px 0 4px; }
    .group + ul { margin-top: 6px; }
    .quotes li { padding: 6px 0; font-size: 12px; overflow-wrap: anywhere; }
    .wikipedia { margin-top: 10px; }
    .wikipedia blockquote { margin: 4px 0; padding-left: 10px; border-left: 3px solid var(--line); overflow-wrap: anywhere; }
    .wikipedia a { color: var(--accent); font-size: 12px; }
    .wikipedia .about { margin-top: 4px; }
    .query { margin: 4px 0 8px; color: var(--muted); font-size: 11.5px; overflow-wrap: anywhere; }
    /* The page behind it does not scroll, so what does not fit scrolls in the card. */
    .card.window { width: 100vw; height: 100vh; max-height: none; border: 0; border-radius: 0; box-shadow: none; }
    footer { display: flex; gap: 8px; margin-top: 12px; }
    footer button { padding: 7px 12px; background: none; color: var(--accent); border: 1px solid var(--line); font-weight: 600; }
    footer button:hover { border-color: var(--accent); }
    footer button.primary { background: var(--accent); border-color: var(--accent); color: light-dark(#ffffff, #0b1020); }
  `;

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  // Shows the check `runId` next to the text in `range`, or next to the element `near`.
  // Without either it goes next to the focused field, or to a corner of the page.
  function open({ runId, range = null, near = null }) {
    globalThis.infoverifyCard.close();

    // ---------- Position ----------
    // Text fields, PDFs and embedded frames keep their selection to themselves.
    const focused = near || (document.activeElement === document.body ? null : document.activeElement);

    function anchorRect() {
      for (const target of [range, focused]) {
        const rect = target?.getBoundingClientRect();
        if (rect && (rect.width > 0 || rect.height > 0)) return rect;
      }
      return null;
    }

    const host = element("div");
    // Inline and important, so that no style of the page applies.
    host.style.cssText = "all: initial !important; display: block !important; position: fixed !important; z-index: 2147483647 !important;";
    const setPosition = (left, top) => {
      host.style.setProperty("left", `${left}px`, "important");
      host.style.setProperty("top", `${top}px`, "important");
    };
    const clamp = (value, max) => Math.max(MARGIN, Math.min(value, max));

    let offset = null;

    // Below the text, or above it when there is more room, and always on screen.
    function place() {
      if (windowRunId) return;
      const { width, height } = host.getBoundingClientRect();
      const viewWidth = document.documentElement.clientWidth || innerWidth;
      const rect = anchorRect();
      if (!rect) {
        offset = null;
        setPosition(viewWidth - width - MARGIN, MARGIN);
        return;
      }
      const needed = Math.max(height, EXPECTED_HEIGHT) + GAP + MARGIN;
      const below = innerHeight - rect.bottom >= needed || rect.top < needed;
      const left = clamp(rect.left, viewWidth - width - MARGIN);
      const top = clamp(below ? rect.bottom + GAP : rect.top - GAP - height, innerHeight - height - MARGIN);
      offset = { left: left - rect.left, top: top - rect.top };
      setPosition(left, top);
    }

    // Scrolls along with the text.
    function follow() {
      const rect = offset && anchorRect();
      if (rect) setPosition(rect.left + offset.left, rect.top + offset.top);
    }

    // ---------- Content ----------
    const root = host.attachShadow({ mode: "closed" });
    // Unlike a <style> element, this is not subject to the page's security policy.
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES);
    root.adoptedStyleSheets = [sheet];
    const card = element("div", windowRunId ? "card window" : "card");
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-label", "InfoVerify");
    const closeButton = element("button", "close", "×");
    closeButton.addEventListener("click", close);
    const header = element("header");
    // The history page shows a check in a frame, which has nothing to close.
    const isFramed = windowRunId && window !== top;
    header.append(element("span", "", "InfoVerify"), ...(isFramed ? [] : [closeButton]));
    const body = element("div");
    body.setAttribute("aria-live", "polite");
    card.append(header, body);
    root.append(card);

    // Every action so far leads to Settings.
    function actionButton(label) {
      const button = element("button", "primary", label);
      button.addEventListener("click", () => {
        // Fails only when the extension was updated or removed after the card opened.
        try {
          chrome.runtime.sendMessage({ type: "OPEN_SETTINGS" }).catch(() => {});
        } catch {}
        if (!isFramed) close();
      });
      return button;
    }

    // What was looked up. "Edit" turns it into a field, and sending that checks again.
    function checkedPart({ label, edit, submit, question, text, runId }) {
      const part = element("div", "checked");
      const shown = element("p");
      shown.append(element("b", "", `${label}: `), text);
      const editButton = element("button", "link", edit);
      part.append(shown, editButton);
      editButton.addEventListener("click", () => {
        const form = textForm({ type: "CHECK_AGAIN", submit, question, text, runId, rows: 3 });
        part.replaceWith(form);
        form.querySelector("textarea").focus();
        place();
      });
      return part;
    }

    // A field with a text to check. Sends it in a message of the given `type`.
    function textForm({ type, submit, question, text, runId, rows }) {
      const form = element("form");
      const field = element("label", "edit", question);
      const input = element("textarea");
      input.rows = rows;
      input.value = text;
      field.append(input);
      form.append(field, element("button", "submit", submit));
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        if (!input.value.trim()) return;
        try {
          chrome.runtime.sendMessage({ type, runId, text: input.value }).catch(() => {});
        } catch {
          close();
        }
      });
      input.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
        event.preventDefault();
        form.requestSubmit();
      });
      return form;
    }

    // Without a usable address it stays plain text.
    function outsideLink(text, url) {
      const link = element("a", "", text);
      if (url) link.href = url;
      link.target = "_blank";
      link.rel = "noreferrer";
      return link;
    }

    function itemList(items) {
      const list = element("ul");
      for (const item of items) {
        const link = outsideLink(item.title, item.url);
        const byline = element("div", "byline");
        if (item.tag) byline.append(element("span", `tag ${item.stance}`, item.tag), item.byline ? " · " : "");
        byline.append(item.byline);
        const row = element("li");
        row.append(link, byline);
        list.append(row);
      }
      return list;
    }

    // Below the articles, and with a note that it does not count towards the score.
    function wikipediaPart({ label, note, title, url, sentence }) {
      const part = element("section", "wikipedia");
      const quote = element("blockquote", "", sentence);
      quote.lang = "en";
      const source = outsideLink(title, url);
      source.lang = "en";
      part.append(element("p", "group", label), quote, source, element("p", "about", note));
      return part;
    }

    // A row that opens. Opening one closes the others of its group, which keeps the card short.
    function foldedRow(group, ...summaryParts) {
      const row = element("details");
      row.name = group;
      const summary = element("summary");
      summary.append(...summaryParts);
      row.append(summary);
      row.addEventListener("toggle", place);
      return row;
    }

    // What a score is made of: points that add up, or each one's own score.
    function reasonList(reasons) {
      const list = element("dl");
      for (const { text, url, points, value: ownScore } of reasons) {
        const reason = element("dt", "", url ? "" : text);
        if (url) reason.append(outsideLink(text, url));
        const signed = points < 0 ? `−${-points}` : `+${points}`;
        list.append(reason, element("dd", points < 0 ? "minus" : "", ownScore == null ? signed : String(ownScore)));
      }
      return list;
    }

    // `label` stands in for the value of a rule without a score.
    function ruleRow({ name, label, about, value, reasons = [], groups = [], quotes }) {
      const bar = element("span", "bar");
      const fill = element("i");
      fill.style.width = `${value}%`;
      bar.append(fill);
      const row = label
        ? foldedRow("rules", element("span", "", name), element("span", "unscored", label))
        : foldedRow("rules", element("span", "", name), bar, element("span", "number", String(value)));
      row.append(element("p", "about", about));
      if (reasons.length) row.append(reasonList(reasons));
      for (const { heading, notes, reasons: own = [] } of groups) {
        row.append(element("p", "group", heading));
        if (own.length) row.append(reasonList(own));
        row.append(...notes.filter(Boolean).map((note) => element("p", "about", note)));
      }
      if (quotes) {
        const texts = element("ul", "quotes");
        texts.append(...quotes.texts.map((text) => element("li", "", text)));
        row.append(element("p", "group", quotes.heading), texts);
      }
      return row;
    }

    // What was found about the text, with what the filter removed folded at its end.
    function articleParts({ related, wikipedia, unrelated, unrelatedLabel, query }) {
      const parts = [];
      if (related.length) parts.push(itemList(related));
      if (wikipedia) parts.push(wikipediaPart(wikipedia));
      if (unrelated.length) {
        const row = foldedRow("articles", element("span", "", unrelatedLabel), element("span"), element("span", "number", String(unrelated.length)));
        row.append(itemList(unrelated));
        parts.push(row);
      }
      if (query) parts.push(element("p", "query", query));
      return parts;
    }

    // `label` stands alone when there is too little for a score.
    function scoreParts({ label, value, note }) {
      if (value == null) return [element("p", "score none", label)];
      const line = element("p", "score");
      const number = element("b", "", String(value));
      number.append(element("small", "", " / 100"));
      line.append(element("span", "", label), number);
      return [line, element("p", "about", note)];
    }

    // The rules, with the articles in the one that is about them.
    function ruleList(rules, articles) {
      const list = element("div", "rules");
      list.append(...rules.map(ruleRow));
      list.children[rules.findIndex(({ id }) => id === "cross_validation")].append(...articles);
      return list;
    }

    let finished = false;

    function render(view) {
      // A click elsewhere would lose what was typed.
      finished = !view.loading && !view.form;
      card.lang = view.language;
      closeButton.setAttribute("aria-label", view.closeLabel);
      const title = element("div", `title ${view.tone || ""}`.trim());
      if (view.loading) title.append(element("span", "spinner"));
      title.append(element("span", "", view.title));
      const parts = [title, ...(view.notes || []).map((note) => element("p", "note", note))];
      if (view.checked) parts.push(checkedPart(view.checked));
      if (view.form) parts.push(textForm(view.form));
      if (view.items?.length) parts.push(itemList(view.items));
      if (view.score) parts.push(...scoreParts(view.score));
      const articles = view.articles ? articleParts(view.articles) : [];
      parts.push(...(view.score?.rules ? [ruleList(view.score.rules, articles)] : articles));
      if (view.action) {
        const footer = element("footer");
        footer.append(actionButton(view.action));
        parts.push(footer);
      }
      body.replaceChildren(...parts);
      place();
    }

    // ---------- Events ----------
    const events = new AbortController();
    const { signal } = events;

    function close() {
      events.abort();
      chrome.runtime?.onMessage?.removeListener(onMessage);
      host.remove();
      if (closeOpenCard === close) closeOpenCard = null;
      if (windowRunId) window.close();
    }

    function onMessage(message) {
      if (message?.type === "CARD_VIEW" && message.runId === runId) render(message.view);
      if (message?.type === "CHECKS_GONE" && message.runIds.includes(runId)) close();
    }

    chrome.runtime.onMessage.addListener(onMessage);
    addEventListener("scroll", follow, { capture: true, passive: true, signal });
    addEventListener("resize", place, { signal });
    addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || isFramed) return;
      event.stopPropagation();
      close();
    }, { capture: true, signal });
    // A click elsewhere dismisses the card, unless a check is still running and no marked
    // text would bring it back.
    addEventListener("pointerdown", (event) => {
      if ((finished || range) && !windowRunId && event.target !== host) close();
    }, { capture: true, signal });
    // Keeps clicks and typing in the card from triggering the page's own handlers.
    for (const type of ["pointerdown", "mousedown", "mouseup", "click", "keydown", "keypress", "keyup", "beforeinput", "input", "paste"]) {
      host.addEventListener(type, (event) => event.stopPropagation());
    }

    // The top layer is above everything on the page. While a modal dialog is open,
    // only its own content can be clicked.
    const dialog = (range?.commonAncestorContainer.parentElement || focused)?.closest("dialog:modal");
    (dialog || document.documentElement).append(host);
    host.popover = "manual";
    host.showPopover();
    closeOpenCard = close;
    chrome.runtime.sendMessage({ type: "CARD_READY", runId }).catch(() => {});
  }

  let closeOpenCard = null;
  globalThis.infoverifyCard = { open, close: () => closeOpenCard?.() };
  if (windowRunId) open({ runId: windowRunId });
})();
