// ---------- Notices which paragraph is being read ----------
// Runs only on the websites that the user chose for automatic checks, together with
// card.js and marks.js. A paragraph that stays in view long enough is offered to the
// background script, which decides on this device whether it is worth a check. The page
// itself and the user's selection are not touched.
(() => {
  if (globalThis.infoverifyReader?.isAlive()) return;

  const TICK_MS = 500;
  // Reading the text of a page takes a while, so only after it changed.
  const COLLECT_AGAIN_MS = 2000;
  // Scrolling further than this in one tick is not reading.
  const MAX_SCROLL_PX = 150;
  // Without any movement the user has probably left.
  const AWAY_AFTER_MS = 60_000;
  // Of the height of the paragraph, or of the window for a tall one.
  const MIN_VISIBLE = 0.6;
  const MIN_CHARS = 25;
  const MIN_HAN_CHARS = 10;
  // Longer ones are a whole page in one element, not a paragraph.
  const MAX_CHARS = 3000;
  const MAX_NODES = 60_000;

  const BLOCKS = "p, div, li, td, th, dd, dt, blockquote, h1, h2, h3, h4, h5, h6, article, section, main, figcaption, body";
  const SKIPPED = "nav, footer, aside, button, form, input, textarea, select, code, pre, script, style, noscript, svg, [contenteditable]:not([contenteditable=false]), [role=navigation], [role=banner], [role=contentinfo], [role=complementary], [role=textbox], [aria-hidden=true]";
  // Where the page says that its content is. What is around it are banners, pop-ups and menus.
  const CONTENT = "main, [role=main]";
  const HAN = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

  let settings = null;
  let paragraphs = [];
  let isChanged = true;
  let collectedAt = 0;
  let scrolledTo = scrollY;
  let movedAt = Date.now();
  let isAsking = false;
  let askAgainAt = 0;
  let address = location.href;
  // By text, because pages such as X take paragraphs out and put them in again.
  const seconds = new Map();
  // Until when each is not offered again.
  const finished = new Map();

  const events = new AbortController();
  const { signal } = events;

  // Some pages have their styles in the middle of a paragraph.
  function textOf(range, block) {
    if (!block.querySelector("style, script")) return range.toString();
    const copy = range.cloneContents();
    copy.querySelectorAll("style, script").forEach((node) => node.remove());
    return copy.textContent;
  }

  const clean = (text) => text.replace(/\s+/g, " ").trim();

  // ---------- Paragraphs ----------
  function isSkipped(block, hasContent) {
    if (block.closest(SKIPPED) || (hasContent && !block.closest(CONTENT))) return true;
    // The header of an article has its headline, the one of a page has menus.
    return Boolean(block.closest("header")) && !block.closest("article, main");
  }

  // Runs of text between two block elements or line breaks.
  function collect() {
    const found = [];
    const skipped = new Map();
    const hasContent = [...document.querySelectorAll(CONTENT)].some((part) => part.textContent.trim());
    let run = [];
    let runBlock = null;
    const finish = () => {
      if (run.length > 0) found.push({ nodes: run, block: runBlock });
      run = [];
    };
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let count = 0; walker.nextNode() && count < MAX_NODES; count += 1) {
      const node = walker.currentNode;
      if (node.nodeType === Node.ELEMENT_NODE) {
        if (node.tagName === "BR") finish();
        continue;
      }
      if (!node.data.trim()) continue;
      const block = node.parentElement.closest(BLOCKS);
      if (!block) continue;
      if (block !== runBlock) finish();
      runBlock = block;
      if (!skipped.has(block)) skipped.set(block, isSkipped(block, hasContent));
      if (!skipped.get(block) && !node.parentElement.closest(SKIPPED)) run.push(node);
    }
    finish();
    return found.map(toParagraph).filter(Boolean);
  }

  function toParagraph({ nodes, block }) {
    const range = new Range();
    range.setStart(nodes[0], nodes[0].data.search(/\S/));
    range.setEnd(nodes.at(-1), nodes.at(-1).data.trimEnd().length);
    const text = clean(textOf(range, block));
    if (text.length < (HAN.test(text) ? MIN_HAN_CHARS : MIN_CHARS) || text.length > MAX_CHARS) return null;
    // Lists of links are menus and teasers. A headline may be a link.
    const linked = nodes.filter((node) => node.parentElement.closest("a")).reduce((sum, node) => sum + clean(node.data).length, 0);
    if (linked > text.length * 0.6 && !block.closest("h1, h2, h3")) return null;
    return { range, block, text };
  }

  // 0 at the edge of the window, 1 in the middle; null when too little is in view.
  function positionOf({ range, block }) {
    if (!range.startContainer.isConnected) return null;
    // Words for screen readers can be far outside of the paragraph.
    const [text, box] = [range, block].map((part) => part.getBoundingClientRect());
    const top = Math.max(text.top, box.top);
    const bottom = Math.min(text.bottom, box.bottom);
    const height = bottom - top;
    if (text.width === 0 || height <= 0) return null;
    const visible = Math.min(bottom, innerHeight) - Math.max(top, 0);
    if (visible < Math.min(height, innerHeight) * MIN_VISIBLE) return null;
    return Math.max(0, 1 - Math.abs((top + bottom) / 2 - innerHeight / 2) / (innerHeight / 2));
  }

  // ---------- Reading time ----------
  function tick() {
    if (!isAlive()) return stop();
    const scrolled = Math.abs(scrollY - scrolledTo);
    scrolledTo = scrollY;
    if (location.href !== address) {
      // Another page in the same document. What it shares with the last one stays finished.
      address = location.href;
      seconds.clear();
      isChanged = true;
    }
    // Not by the focus of the keyboard: it stays in the side panel or the address bar when
    // the user only scrolls afterwards.
    if (document.hidden || Date.now() - movedAt > AWAY_AFTER_MS || scrolled > MAX_SCROLL_PX) return;
    if (isChanged && Date.now() - collectedAt > COLLECT_AGAIN_MS) {
      paragraphs = collect();
      isChanged = false;
      collectedAt = Date.now();
    }
    const read = [];
    for (const paragraph of paragraphs) {
      const { text } = paragraph;
      if (Date.now() < finished.get(text)) continue;
      const position = positionOf(paragraph);
      if (position == null) {
        seconds.delete(text);
        continue;
      }
      seconds.set(text, (seconds.get(text) || 0) + TICK_MS / 1000);
      if (seconds.get(text) >= settings.seconds) read.push({ ...paragraph, position });
    }
    if (read.length > 0 && !isAsking && Date.now() >= askAgainAt) void offer(read);
  }

  // The answer: `skip` lists those with nothing to look up, `check` is the one that is
  // checked now and `validMs` for how long that counts, `waitMs` says when to ask again, `stop` that this website was removed.
  async function offer(read) {
    isAsking = true;
    try {
      const answer = await chrome.runtime.sendMessage({ type: "AUTO_READ", paragraphs: read.map(({ text, position }) => ({ text, position })) });
      // No answer at all is an error, and the next one may be fine.
      if (answer.stop) return stop();
      settings.seconds = answer.seconds;
      for (const index of answer.skip) finished.set(read[index].text, Infinity);
      if (answer.check) {
        const { text, range } = read[answer.check.index];
        finished.set(text, Date.now() + answer.check.validMs);
        globalThis.infoverifyMarks.startQuietly(answer.check.runId, range);
      }
      askAgainAt = Date.now() + answer.waitMs;
    } catch {
      askAgainAt = Date.now() + COLLECT_AGAIN_MS;
    } finally {
      isAsking = false;
    }
  }

  // ---------- Start and end ----------
  const observer = new MutationObserver(() => {
    isChanged = true;
  });
  let timer = 0;

  function isAlive() {
    return Boolean(chrome.runtime?.id) && !signal.aborted;
  }

  // The side panel asks whether this runs, and how much had nothing to look up.
  function onMessage(message, sender, respond) {
    if (message?.type === "READER_STATUS") respond({ passed: [...finished.values()].filter((until) => until === Infinity).length });
  }

  function stop() {
    chrome.runtime?.onMessage?.removeListener(onMessage);
    clearInterval(timer);
    observer.disconnect();
    events.abort();
  }

  async function start() {
    while (!settings) {
      settings = await chrome.runtime.sendMessage({ type: "AUTO_START" }).catch(() => null);
      if (!isAlive() || settings?.stop) return stop();
      if (!settings) await new Promise((resolve) => setTimeout(resolve, COLLECT_AGAIN_MS));
    }
    chrome.runtime.onMessage.addListener(onMessage);
    observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
    for (const type of ["pointermove", "pointerdown", "keydown", "wheel", "scroll", "touchmove"]) {
      addEventListener(type, () => { movedAt = Date.now(); }, { capture: true, passive: true, signal });
    }
    timer = setInterval(tick, TICK_MS);
  }

  globalThis.infoverifyReader = { isAlive };
  void start();
})();
