// A whole check, with Google News and the model replaced.
import test from "node:test";
import assert from "node:assert/strict";
import { runAnalysis } from "../apps/infoverify-chrome-extension/src/modules/analysis.js";
import { fakeModel, sharedWords } from "./helpers/fake_model.mjs";
import { fakeNews } from "./helpers/fake_news.mjs";
import { fakeWikipedia } from "./helpers/fake_wikipedia.mjs";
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

test("a publisher that calls it false is counted as denying it", async () => {
  start(() => [...NEWS, { title: "Fact check: Boeing fired no workers in Seattle", publisher: "check.org", date: NEWS[0].date }]);
  const { coverage } = await analyse("Boeing fired 2,000 workers in Seattle yesterday.");
  assert.deepEqual([coverage.publishers, coverage.denyingPublishers], [6, 1]);
});

// The outputs of the model that compares a headline with the text: [supports, neutral, contradicts].
const comparing = (outputs) => (pair, name) => (name === "stance" ? outputs : sharedWords(pair));

test("the publishers whose headline supports or contradicts the text are counted", async () => {
  for (const [outputs, expected] of [[[1, 0, 0], [5, 0]], [[0, 1, 0], [0, 0]], [[0, 0, 1], [0, 5]]]) {
    start(() => NEWS, comparing(outputs));
    // The outputs are remembered by text.
    const { coverage } = await analyse(`Boeing fired ${expected.join(" and ")} workers in Seattle.`);
    assert.deepEqual([coverage.supportingPublishers, coverage.denyingPublishers, coverage.labeled], [...expected, true]);
  }
});

test("in a long text a headline only has to say what one of the checked sentences says", async () => {
  const title = "Boeing fired workers in Seattle, orders collapse";
  // Follows from the news unless the title is in the same text.
  const strict = (pair, name) => (name === "stance" ? (pair[1].includes("collapse") ? [0, 1, 0] : [1, 0, 0]) : sharedWords(pair));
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
  caches.open = async () => ({ match: async (url) => (String(url).includes("mDeBERTa") ? undefined : { json: async () => ({ savedAt: Date.now(), ratings: [], platforms: [] }) }) });
  const { coverage } = await analyse("Boeing fired 700 workers in Seattle.");
  assert.deepEqual([coverage.publishers, coverage.supportingPublishers, coverage.labeled], [5, 0, false]);
});

test("Wikipedia is quoted next to the news and changes nothing else", async () => {
  const text = "The Berlin Wall fell in November 1989 after weeks of protest.";
  const run = async (useWikipedia) => {
    start(() => []);
    const searches = fakeWikipedia({ "Berlin Wall": `It was long. ${text}` });
    const result = await runAnalysis({ selectionText: text, title: "", url: "" }, { googleNewsAllowed: true, useWikipedia }, undefined, () => {});
    return { ...result, searches };
  };
  const { wikipedia, searches, ...others } = await run(true);
  assert.deepEqual([wikipedia.sentence, searches.length], [text, 1]);
  const without = await run(false);
  assert.deepEqual(without, { ...others, wikipedia: null, searches: [] });
  assert.equal(buildCardView({ state: "done", result: { ...others, wikipedia } }, "en").wikipedia.sentence, text);
  assert.equal(buildCardView({ state: "done", result: others }, "en").wikipedia, null);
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
