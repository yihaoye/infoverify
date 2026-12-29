// A whole check, with Google News and the model replaced.
import test from "node:test";
import assert from "node:assert/strict";
import { runAnalysis } from "../apps/infoverify-chrome-extension/src/modules/analysis.js";
import { fakeModel, sharedWords } from "./helpers/fake_model.mjs";
import { fakeNews } from "./helpers/fake_news.mjs";
import { fakeWikipedia } from "./helpers/fake_wikipedia.mjs";
import { outcomeOf } from "../apps/infoverify-chrome-extension/src/modules/outcome.js";
import { buildCardView } from "../apps/infoverify-chrome-extension/src/card/card_view.js";

const POINT = "Boeing announced on Monday that it fired 2,000 workers in Seattle.";
const TALK = ["The morning was quiet and the coffee tasted better than usual.", "Nobody in our street hurried, and the dog slept until ten.", "Later we painted the old fence, which took the whole afternoon."];
const NEWS = ["one.com", "two.com", "three.com", "four.com", "five.com"].map((publisher) => ({ title: "Boeing fired workers in Seattle", publisher, date: "Tue, 01 Dec 2026 08:00:00 GMT" }));

const analyse = (text, title = "") => runAnalysis({ selectionText: text, title, url: "" }, { googleNewsAllowed: true }, undefined, () => {});

function start(answer, score = sharedWords) {
  fakeModel(score);
  const lists = { json: async () => ({ savedAt: Date.now(), ratings: [], platforms: [] }) };
  caches.open = async () => ({ match: async () => lists });
  globalThis.chrome = { runtime: { getURL: () => "https://extension.example/ratings.json" } };
  const searches = fakeNews(answer);
  const search = globalThis.fetch;
  globalThis.fetch = async (address) => (String(address).startsWith("https://extension.example/") ? Response.json({ ratings: [], platforms: [] }) : search(address));
  return searches;
}

for (const [place, at] of [["start", 0], ["middle", 1], ["end", 3]]) {
  test(`the point is found, counted and shown, wherever it is: ${place}`, async () => {
    start(({ query }) => (query.includes("Boeing") ? NEWS : []));
    const { coverage, checked, excerpts, overall_score: overall } = await analyse(TALK.toSpliced(at, 0, POINT).join(" "));
    assert.deepEqual([coverage.publishers, coverage.filtered, coverage.denyingPublishers], [5, true, 0]);
    assert.equal(checked, POINT);
    assert.deepEqual(excerpts, [POINT]);
    assert.ok(overall > 0);
  });
}

const CHINESE_POINT = "波音公司周一宣布在西雅图裁员两千人。";
const CHINESE_TALK = ["这家公司成立于 1916 年，最早生产木制的水上飞机。", "当时的工厂设在一间旧船坞里，只有二十多名工人。", "1958 年推出的客机卖出了一千多架。"];

// Two characters in a row stand for a word.
const sharedPairs = ([left, right]) => [[...right].filter((_, index) => index > 0 && left.includes(right.slice(index - 1, index + 1))).length >= 3 ? 9 : -9];

for (const at of [0, 1, 3]) {
  test(`a Chinese text without a headline is checked by its point, not its background: ${at}`, async () => {
    const news = NEWS.map((article) => ({ ...article, title: "波音西雅图裁员两千人" }));
    start(({ query }) => (/裁员/.test(query) ? news : []), (pair, name) => name === "stance" ? [0, 9, 0] : sharedPairs(pair));
    const { coverage, checked } = await analyse(CHINESE_TALK.toSpliced(at, 0, CHINESE_POINT).join(""), "某某资讯网");
    assert.deepEqual([checked, coverage.publishers], [CHINESE_POINT, 5]);
  });
}

test("a short text is checked as a whole", async () => {
  start(() => NEWS);
  const { checked, excerpts } = await analyse("Boeing fired 2,000 workers in Seattle.");
  assert.deepEqual([checked, excerpts], ["", null]);
});

test("articles about something else do not count", async () => {
  start(() => NEWS.map((article) => ({ ...article, title: "Rain expected at the weekend" })));
  const { coverage, evidence, overall_score: overall } = await analyse("Boeing hired 3,000 workers in Renton.");
  assert.deepEqual([coverage.related, overall], [0, null]);
  assert.ok(evidence.every(({ stance }) => stance === "irrelevant"));
});

// The outputs of the model that compares a headline with the text: [supports, neutral, contradicts].
const comparing = (outputs) => (pair, name) => (name === "stance" ? outputs : sharedWords(pair));

test("the publishers whose headline supports or contradicts the text are counted", async () => {
  for (const [outputs, expected] of [[[9, 0, 0], [5, 0]], [[0, 9, 0], [0, 0]], [[0, 0, 9], [0, 5]]]) {
    start(() => NEWS, comparing(outputs));
    // The outputs are remembered by text.
    const { coverage } = await analyse(`Boeing fired ${expected.join(" and ")} workers in Seattle.`);
    assert.deepEqual([coverage.supportingPublishers, coverage.denyingPublishers, coverage.labeled], [...expected, true]);
  }
});

test("in a long text a headline only has to say what one of the checked sentences says", async () => {
  const title = "Boeing fired workers in Seattle, orders collapse";
  // Follows from the news unless the title is in the same text.
  const strict = (pair, name) => (name === "stance" ? (pair[1].includes("collapse") ? [0, 9, 0] : [9, 0, 0]) : sharedWords(pair));
  const news = NEWS.map((article) => ({ ...article, title: "Boeing announced Monday it fired workers in Seattle" }));
  for (const at of [0, 1, 3]) {
    start(({ query }) => (query.includes("Boeing") ? news : []), strict);
    const { coverage, checked } = await analyse(TALK.toSpliced(at, 0, POINT).join(" "), title);
    assert.equal(checked, `${title}. ${POINT}`);
    assert.deepEqual([coverage.publishers, coverage.supportingPublishers], [5, 5]);
  }
});

test("without the model that compares, the articles stay and none counts as support", async () => {
  start(() => NEWS, (pair, name) => { if (name === "stance") throw new Error("not there"); return sharedWords(pair); });
  caches.open = async () => ({ match: async (url) => (String(url).includes("deberta") ? undefined : { json: async () => ({ savedAt: Date.now(), ratings: [], platforms: [] }) }) });
  const { coverage } = await analyse("Boeing fired 700 workers in Seattle.");
  assert.deepEqual([coverage.publishers, coverage.supportingPublishers, coverage.labeled], [5, 0, false]);
});

// Checks a text that is in Wikipedia but not in the news. `outputs`: what the model says when
// it compares the two.
async function checkWithWikipedia(outputs, { settings = { useWikipedia: true }, url = "", news = [] } = {}) {
  start(() => news, comparing(outputs));
  // The outputs are remembered by text.
  const text = `The Berlin Wall fell in November 1989 after ${Math.max(...outputs)} weeks of protest ${outputs.indexOf(9)}.`;
  const searches = fakeWikipedia({ "Berlin Wall": `It was long. ${text}` });
  const result = await runAnalysis({ selectionText: text, title: "", url }, { googleNewsAllowed: true, ...settings }, undefined, () => {});
  return { text, searches, result, outcome: outcomeOf(result) };
}

test("Wikipedia counts as a source: alone it makes a text green or red", async () => {
  for (const [outputs, expected, counts] of [[[9, 0, 0], "covered", [1, 1, 0]], [[0, 9, 0], "unclear", [1, 0, 0]], [[0, 0, 9], "disputed", [1, 0, 1]]]) {
    const { text, result, outcome } = await checkWithWikipedia(outputs);
    const { publishers, supportingPublishers, denyingPublishers } = result.coverage;
    assert.deepEqual([outcome, publishers, supportingPublishers, denyingPublishers], [expected, ...counts]);
    // Green always has a score, which the badge shows.
    assert.equal(result.overall_score != null, expected === "covered");
    assert.deepEqual(buildCardView({ state: "done", result }, "en").articles.related.map(({ title, byline }) => [title, byline]), [[`Berlin Wall: ${text}`, "Wikipedia"]]);
  }
});

test("Wikipedia is not asked by automatic checks, nor about its own articles", async () => {
  for (const options of [{ settings: { useWikipedia: false } }, { url: "https://en.m.wikipedia.org/wiki/Berlin_Wall" }]) {
    const { searches, outcome } = await checkWithWikipedia([9, 0, 0], options);
    assert.deepEqual([searches, outcome], [[], "unclear"]);
  }
});

test("in a long text the point is looked up, wherever it is", async () => {
  for (const at of [0, 1, 3]) {
    start(({ query }) => (query.includes("Boeing") ? NEWS : []));
    const searches = fakeWikipedia({});
    await runAnalysis({ selectionText: TALK.toSpliced(at, 0, POINT).join(" "), title: "", url: "" }, { googleNewsAllowed: true, useWikipedia: true }, undefined, () => {});
    assert.equal(searches.length, 1);
    assert.match(searches[0], /Boeing/);
  }
});

test("text in another language is not looked up in English Wikipedia", async () => {
  start(() => []);
  globalThis.LanguageDetector = { availability: async () => "available", create: async () => ({ detect: async () => [{ detectedLanguage: "es", confidence: 1 }] }) };
  const searches = fakeWikipedia({});
  await runAnalysis({ selectionText: "El Muro de Berlín cayó en noviembre de 1989.", title: "", url: "" }, { googleNewsAllowed: true, useWikipedia: true }, undefined, () => {});
  delete globalThis.LanguageDetector;
  assert.deepEqual(searches, []);
});

test("nor is a text too short for its language to be detected", async () => {
  start(() => []);
  const searches = fakeWikipedia({});
  await runAnalysis({ selectionText: "柏林墙于1989年倒塌", title: "", url: "" }, { googleNewsAllowed: true, useWikipedia: true }, undefined, () => {});
  assert.deepEqual(searches, []);
});
