// Automatic checks: which paragraphs are checked, where, and how often. Chrome is faked.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { runIdOf } from "../apps/infoverify-chrome-extension/src/modules/history.js";
import { save } from "../apps/infoverify-chrome-extension/src/modules/saved_checks.js";
import { emptyDatabase } from "./helpers/database.mjs";
import { fakeModel } from "./helpers/fake_model.mjs";
import { isByline } from "../apps/infoverify-chrome-extension/src/auto/byline.js";
import { choose, chooseTranslated } from "../apps/infoverify-chrome-extension/src/auto/choose.js";
import { findSite, siteOf } from "../apps/infoverify-chrome-extension/src/auto/sites.js";
import { AUTO_COPY } from "../apps/infoverify-chrome-extension/src/auto/auto_copy.js";
import { buildMark } from "../apps/infoverify-chrome-extension/src/card/card_view.js";

const NEWS = "Tyson Foods announced on Monday that it is closing a beef plant in Nebraska with 3,200 workers.";
const CHAT = "I think we should all just calm down and enjoy the weekend, because life is short.";

test("a website is recognised in what the user types", () => {
  for (const typed of ["https://www.bbc.com/news/1", "bbc.com", " WWW.BBC.com "]) assert.equal(siteOf(typed), "bbc.com");
  assert.equal(siteOf("news.bbc.co.uk"), "news.bbc.co.uk");
  for (const typed of ["", "news", "chrome://settings", "my news site", "10.0.0.1", "file:///a.html", "*.com"]) assert.equal(siteOf(typed), "", typed);
});

test("subdomains belong to a website, others do not", () => {
  assert.equal(findSite(["bbc.com"], "https://news.bbc.com/a"), "bbc.com");
  assert.equal(findSite(["bbc.com"], "https://notbbc.com/"), "");
});

test("the paragraph with the news is chosen, wherever it is", () => {
  for (const place of [0, 1, 2]) {
    const paragraphs = [CHAT, CHAT, CHAT].map((text, index) => ({ text: index === place ? NEWS : text, position: 0.5 }));
    const { best, skip } = choose(paragraphs);
    assert.equal(best, place);
    assert.equal(skip.length, 2);
  }
  // Also when it comes after small talk in the same paragraph.
  assert.equal(choose([{ text: `${CHAT} ${CHAT} ${NEWS}`, position: 0 }]).best, 0);
});

test("nothing is chosen from small talk", () => assert.deepEqual(choose([{ text: CHAT, position: 1 }]), { skip: [0], best: -1 }));

test("grey unless many report it or several deny it", () => {
  const markOf = (coverage, more) => buildMark({ isAuto: true, state: "done", result: { evidence: [], coverage: { filtered: true, publishers: 0, related: 0, supportingPublishers: 1, denyingPublishers: 0, ...coverage }, ...more } }, "en");
  const running = buildMark({ isAuto: true, state: "loading", stage: "news" }, "en");
  assert.equal(running.state, "waiting");
  assert.equal(markOf({ publishers: 2, related: 2 }).state, "unclear");
  assert.equal(markOf({ reason: "newsFailed" }).state, "unclear");
  assert.equal(markOf({ publishers: 8, related: 8 }, { overall_score: 0.6 }).state, "covered");
  assert.equal(markOf({ publishers: 5, related: 5, denyingPublishers: 3 }).state, "disputed");
  const single = markOf({ publishers: 2, related: 2, denyingPublishers: 1 }, { overall_score: 0.1 });
  assert.deepEqual([single.state, single.badge], ["unclear", "10"]);
});

for (const language of ["es", "ja", "zh"]) {
  test(`AUTO_COPY ${language}`, () => assert.deepEqual(Object.keys(AUTO_COPY[language]), Object.keys(AUTO_COPY.en)));
}

// ---------- The background side ----------
const { answerReader, noteModelChange, startReader } = await import("../apps/infoverify-chrome-extension/src/auto/auto_check.js");
const { noteFinished, readStatus } = await import("../apps/infoverify-chrome-extension/src/auto/limits.js");

function area(stored) {
  return {
    stored,
    get: async (query) => (typeof query === "string" ? { [query]: stored[query] } : Array.isArray(query) ? Object.fromEntries(query.map((key) => [key, stored[key]])) : Object.fromEntries(Object.entries(query).map(([key, value]) => [key, stored[key] ?? value]))),
    getKeys: async () => Object.keys(stored),
    set: async (values) => void Object.assign(stored, structuredClone(values))
  };
}

let started = [];
let reused = [];
let badge = "";
let title = "";
let bylines = [];
const start = async (check) => {
  started.push(check);
};
const tab = { id: 3, url: "https://news.example.com/a", title: "News" };
const read = (texts, more = {}) => answerReader({ tab: { ...tab, ...more } }, texts.map((text) => ({ text, position: 0 })), { start, reuse: async (runId, page) => void reused.push([runId, page]), choose: chooseTranslated, isByline: async (text) => bylines.includes(text) });

beforeEach(async () => {
  await emptyDatabase();
  started = [];
  reused = [];
  bylines = [];
  badge = "";
  globalThis.caches = { open: async () => ({ match: async () => ({}), keys: async () => [] }), has: async () => true, match: async () => ({}) };
  globalThis.chrome = {
    storage: { local: area({ autoSites: ["example.com"] }), session: area({}), sync: area({}) },
    action: { getBadgeText: async () => badge, setBadgeText: async ({ text }) => void (badge = text), setTitle: async (change) => void (title = change.title), setBadgeBackgroundColor: async () => {} }
  };
});

test("one check at a time, with a pause in between", async (context) => {
  context.mock.timers.enable({ apis: ["Date"], now: 1_000_000_000 });
  const first = await read([CHAT, NEWS]);
  assert.deepEqual([first.skip, first.check.index, started.length], [[0], 1, 1]);
  const other = NEWS.replace("Tyson Foods", "Cargill");
  assert.equal((await read([other])).check, undefined);
  context.mock.timers.tick(5001);
  assert.equal((await read([other])).check.index, 0);
  assert.equal(started.length, 2);
});

test("the title of the page is kept for the history, and is not part of what is checked", async () => {
  await read([NEWS]);
  assert.deepEqual([started[0].pageTitle, started[0].input.title], ["News", ""]);
});

test("a byline is neither checked nor counted, and the news after it is checked at once", async () => {
  const byline = "Posted by BeauHD on Tuesday December 29, 2026 @05:00PM from the sign-of-the-times dept.";
  // The rules alone take it for news.
  assert.equal(choose([{ text: byline }]).best, 0);
  bylines = [byline];
  assert.deepEqual(await read([byline]), { seconds: 3, skip: [0], waitMs: 1000 });
  assert.deepEqual([started.length, badge], [0, "on"]);
  assert.equal((await read([NEWS])).check.index, 0);
});

test("a paragraph in another language is chosen and judged by its translation", async (t) => {
  const zh = "泰森食品周一宣布，将关闭内布拉斯加州一家有3200名工人的牛肉加工厂。";
  const chat = "我觉得大家都应该冷静下来，好好享受周末，因为人生苦短。";
  const line = "简·米勒发表于2026年12月29日17时00分星期二";
  const english = { [zh]: NEWS, [chat]: CHAT, [line]: "Posted by Jane Miller on Tuesday December 29, 2026 at 17:00." };
  let translated = 0;
  globalThis.Translator = { availability: async () => "available", create: async () => ({ translate: async (text) => { translated += 1; return english[text]; } }) };
  t.after(() => { delete globalThis.Translator; });
  for (const place of [0, 1, 2]) {
    const paragraphs = [chat, chat, chat].map((text, index) => ({ text: index === place ? zh : text, position: 0.5 }));
    const { best, skip } = await chooseTranslated(paragraphs);
    assert.deepEqual([best, skip.length], [place, 2]);
  }
  // The original is what is shown and kept.
  await read([chat, zh]);
  assert.equal(started[0].input.selectionText, zh);
  const before = translated;
  await chooseTranslated([{ text: zh, position: 0 }]);
  assert.equal(translated, before);
  fakeModel(([query, sentence]) => [query.startsWith("byline") && sentence.startsWith("Posted") ? 0 : -8]);
  assert.deepEqual([await isByline(line), await isByline(zh)], [true, false]);
});

test("a paragraph is a byline only when every sentence worth a check is one", async () => {
  // As the relevance model answers: [the description or the question, the sentence].
  fakeModel(([query, sentence]) => [query.startsWith("byline") && /^(?:Posted|Updated)/.test(sentence) ? 0 : -8]);
  const posted = "Posted by Jane Miller on Tuesday December 29, 2026 at 05:00 PM.";
  assert.equal(await isByline(posted), true);
  assert.equal(await isByline(`${posted} Updated by John Smith on Wednesday December 30, 2026.`), true);
  assert.equal(await isByline(NEWS), false);
  for (const text of [`${posted} ${NEWS}`, `${NEWS} ${posted}`]) assert.equal(await isByline(text), false);
  // Without an answer nothing is lost.
  fakeModel(() => undefined);
  assert.equal(await isByline(posted.replace("Miller", "Brown")), false);
});

test("no more than 100 an hour", async (context) => {
  context.mock.timers.enable({ apis: ["Date"], now: 1_000_000_000 });
  for (let count = 0; count < 130; count += 1) {
    await read([NEWS.replace("3,200", String(1000 + count))]);
    context.mock.timers.tick(16_000);
  }
  assert.equal(started.length, 100);
});

test("the same text is not searched again", async (context) => {
  context.mock.timers.enable({ apis: ["Date"], now: 1_000_000_000 });
  const { check: { runId } } = await read([NEWS]);
  context.mock.timers.tick(60_000);
  // The user deleted it.
  assert.deepEqual((await read([NEWS])).skip, [0]);
  assert.equal(started.length, 1);
});

test("a result from before a restart of the browser is used again, but none for good", async (context) => {
  context.mock.timers.enable({ apis: ["Date"], now: 1_000_000_000 });
  const runId = await runIdOf(NEWS);
  const store = (coverage = {}) => save({
    runId, isAuto: true, state: "done", startedAt: 1_000_000_000, input: { selectionText: NEWS }, result: { evidence: [], coverage: { filtered: true, publishers: 1, related: 1, supportingPublishers: 1, denyingPublishers: 0, ...coverage }, overall_score: 0.6 }
  });
  await store({ reason: "newsFailed" });
  assert.equal((await read([NEWS])).check.index, 0);
  assert.equal(started.length, 1);
  await store();
  // Read on another page, with other spaces.
  assert.equal((await read([NEWS.replace(" ", "  ")], { url: "https://example.com/b" })).check.runId, runId);
  assert.deepEqual(reused, [[runId, { url: "https://example.com/b", tabId: 3 }]]);
  const HOUR = 60 * 60 * 1000;
  context.mock.timers.tick(5 * HOUR);
  await store({ publishers: 8 });
  // The page asks again when the result ends to count.
  assert.equal((await read([NEWS])).check.validMs, HOUR);
  assert.equal(started.length, 1);
  context.mock.timers.tick(2 * HOUR);
  await read([NEWS]);
  assert.equal(started.length, 2);
  // Little was found, or many deny it.
  for (const coverage of [{}, { publishers: 5, denyingPublishers: 3 }]) {
    await store(coverage);
    const before = started.length;
    await read([NEWS]);
    assert.equal(started.length, before);
  }
  context.mock.timers.tick(18 * HOUR);
  await store({ publishers: 5, denyingPublishers: 3 });
  await read([NEWS]);
  assert.equal(started.length, 3);
});

test("a text that the user ignores is passed by", async () => {
  await save({ runId: await runIdOf(NEWS), state: "done", isAuto: true, isIgnored: true, startedAt: 0, input: { selectionText: NEWS, url: "" }, result: { evidence: [], coverage: { filtered: true, publishers: 0 } } });
  assert.deepEqual((await read([NEWS])).skip, [0]);
  assert.deepEqual([started.length, reused.length], [0, 0]);
});

test("several can wait, but not many", async (context) => {
  context.mock.timers.enable({ apis: ["Date"], now: 1_000_000_000 });
  for (let count = 0; count < 5; count += 1) {
    await read([NEWS.replace("3,200", String(1000 + count))]);
    const { runId } = started.at(-1);
    chrome.storage.session.stored[`check:${runId}`] = { runId, isAuto: true, state: "loading" };
    context.mock.timers.tick(6000);
  }
  assert.equal(started.length, 3);
});

test("a pause after Google News did not answer", async (context) => {
  context.mock.timers.enable({ apis: ["Date"], now: 1_000_000_000 });
  await noteFinished({ coverage: { reason: "newsFailed" } });
  assert.equal((await read([NEWS])).waitMs, 15 * 60 * 1000);
  assert.equal(started.length, 0);
});

test("never elsewhere or in incognito windows", async () => {
  assert.deepEqual(await read([NEWS], { url: "https://other.org/" }), { stop: true });
  assert.deepEqual(await read([NEWS], { incognito: true }), { stop: true });
  assert.equal(started.length, 0);
});

test("the icon says whether it is running, and why not", async () => {
  await startReader({ tab });
  assert.equal(badge, "on");
  await read([NEWS]);
  assert.equal(badge, "1");
  // The number stays when the scripts are started again.
  await startReader({ tab });
  assert.equal(badge, "1");
  chrome.storage.local.stored.autoSites = [];
  await read([NEWS]);
  assert.equal(badge, "");
});

test("the icon says that the model is still missing", async () => {
  caches.open = async () => ({ match: async () => undefined, keys: async () => [] });
  await startReader({ tab });
  assert.equal(badge, "↓");
  assert.equal((await read([NEWS])).check, undefined);
  assert.equal(started.length, 0);
  caches.open = async () => ({ match: async () => ({}), keys: async () => [] });
  chrome.tabs = { query: async () => [tab] };
  await noteModelChange();
  assert.equal(badge, "on");
});

test("a shorter pause when it refused only some of the searches, longer when that goes on", async (context) => {
  context.mock.timers.enable({ apis: ["Date"], now: 1_000_000_000 });
  const MINUTE = 60 * 1000;
  for (const minutes of [2, 5, 15, 15]) {
    await noteFinished({ coverage: { reason: "", incomplete: true } });
    assert.equal((await read([NEWS])).waitMs, minutes * MINUTE);
    context.mock.timers.tick(minutes * MINUTE);
    assert.equal((await readStatus()).name, "on");
  }
  context.mock.timers.tick(60 * MINUTE);
  await noteFinished({ coverage: { reason: "newsFailed" } });
  // A later one of only some searches does not shorten it.
  await noteFinished({ coverage: { incomplete: true } });
  assert.equal((await read([NEWS])).waitMs, 15 * MINUTE);
  // An answer to every search changes nothing.
  await noteFinished({ coverage: {} });
  assert.equal((await readStatus()).name, "paused");
});

test("a text whose translation is still missing is not given up", async (t) => {
  let isDownloaded = false;
  globalThis.LanguageDetector = { availability: async () => "available", create: async () => ({ detect: async () => [{ detectedLanguage: "ja", confidence: 1 }] }) };
  globalThis.Translator = { availability: async () => (isDownloaded ? "available" : "downloadable"), create: async () => (isDownloaded ? { translate: async () => NEWS } : Promise.reject(new Error("needs a click"))) };
  t.after(() => { delete globalThis.Translator; delete globalThis.LanguageDetector; });
  const ja = "カーギルは月曜日、従業員三千人余りのネブラスカ州の牛肉工場を閉鎖すると発表した。";
  const reply = await read([ja]);
  assert.deepEqual([reply.skip, reply.waitMs, badge], [[], 3000, "!"]);
  assert.match(title, /translation/);
  assert.equal(chrome.storage.session.stored.translationPending, "ja");
  isDownloaded = true;
  assert.equal((await read([ja])).check.index, 0);
});

test("an answer that never comes does not hold up the next page", async (context) => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const hanging = answerReader({ tab }, [{ text: NEWS }], { choose: () => new Promise(() => {}) });
  const next = read([NEWS]);
  const failed = assert.rejects(hanging);
  for (let count = 0; count < 5; count += 1) await new Promise(setImmediate);
  context.mock.timers.tick(30_000);
  await failed;
  assert.equal((await next).check.index, 0);
});

test("if every check meets a refusal, there are at most 6 an hour", async (context) => {
  context.mock.timers.enable({ apis: ["Date"], now: 1_000_000_000 });
  for (let second = 0; second < 3600; second += 10) {
    const { check } = await read([NEWS.replace("3,200", String(1000 + second))]);
    if (check) await noteFinished({ coverage: { incomplete: true } });
    context.mock.timers.tick(10_000);
  }
  assert.ok(started.length <= 6, String(started.length));
});

test("the icon shows a pause also next to a number, and until when", async (context) => {
  context.mock.timers.enable({ apis: ["Date"], now: 1_000_000_000 });
  await read([NEWS]);
  await noteFinished({ coverage: { incomplete: true } });
  await read([CHAT]);
  assert.equal(badge, "1!");
  assert.match(title, /1 paragraph .*until \d+:\d\d.*Google News/);
  context.mock.timers.tick(2 * 60 * 1000);
  await read([CHAT]);
  assert.equal(badge, "1");
  assert.doesNotMatch(title, /pause/);
  await read([NEWS.replace("3,200", "4,100")]);
  assert.equal(badge, "2");
});
