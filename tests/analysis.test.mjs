// A whole check, with Google News and the model replaced.
import test from "node:test";
import assert from "node:assert/strict";
import { runAnalysis } from "../apps/infoverify-chrome-extension/src/modules/analysis.js";
import { fakeModel, sharedWords } from "./helpers/fake_model.mjs";
import { fakeNews } from "./helpers/fake_news.mjs";
import { headlineSite } from "./helpers/headline_site.mjs";
import { fakeWikipedia } from "./helpers/fake_wikipedia.mjs";
import { isReusable, outcomeOf } from "../apps/infoverify-chrome-extension/src/modules/outcome.js";
import { buildCardView } from "../apps/infoverify-chrome-extension/src/card/card_view.js";

const POINT = "Boeing announced on Monday that it fired 2,000 workers in Seattle.";
const TALK = ["The morning was quiet and the coffee tasted better than usual.", "Nobody in our street hurried, and the dog slept until ten.", "Later we painted the old fence, which took the whole afternoon."];
const NEWS = ["one.com", "two.com", "three.com", "four.com", "five.com"].map((publisher) => ({ title: "Boeing fired workers in Seattle", publisher, date: "Tue, 01 Dec 2026 08:00:00 GMT" }));

const analyse = (text, title = "") => runAnalysis({ selectionText: text, title, url: "" }, { useGoogleNews: true }, undefined, () => {});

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
  const result = await runAnalysis({ selectionText: text, title: "", url }, { useGoogleNews: true, ...settings }, undefined, () => {});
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
    await runAnalysis({ selectionText: TALK.toSpliced(at, 0, POINT).join(" "), title: "", url: "" }, { useGoogleNews: true, useWikipedia: true }, undefined, () => {});
    assert.equal(searches.length, 1);
    assert.match(searches[0], /Boeing/);
  }
});

// Chrome's translation, with the sentences that it knows. Without one, any text stays as it is.
const SPANISH = new Map([[POINT, "Boeing anunció el lunes que despidió a 2.000 trabajadores en Seattle."], [TALK[0], "La mañana fue tranquila y el café sabía mejor que nunca."], [TALK[1], "Nadie tenía prisa y el perro durmió hasta las diez."], [TALK[2], "Luego pintamos la vieja valla durante toda la tarde."], [NEWS[0].title, "Boeing despidió a trabajadores en Seattle"]]);
const known = new Map([...SPANISH].flatMap(([english, spanish]) => [[english, spanish], [spanish, english]]));

function translation(t, language = "es") {
  globalThis.LanguageDetector = { availability: async () => "available", create: async () => ({ detect: async () => [{ detectedLanguage: language, confidence: 1 }] }) };
  globalThis.Translator = { availability: async () => "available", create: async () => ({ translate: async (text) => known.get(text) ?? text }) };
  t.after(() => { delete globalThis.LanguageDetector; delete globalThis.Translator; });
}

test("a text in another language is checked like its English translation, wherever the point is", async (t) => {
  for (const at of [0, 1, 3]) {
    const english = TALK.toSpliced(at, 0, POINT);
    const results = [];
    for (const text of [english.join(" "), english.map((sentence) => SPANISH.get(sentence)).join(" ")]) {
      if (results.length > 0) translation(t);
      const searches = start(({ query }) => (query.includes("Boeing") ? NEWS : []));
      results.push({ ...await runAnalysis({ selectionText: text, title: "", url: "" }, { useGoogleNews: true, outputLanguage: "en" }, undefined, () => {}), searches });
      delete globalThis.LanguageDetector;
    }
    const [own, translated] = results.map(({ excerpts, searches, news_query: query, ...result }) => result);
    assert.deepEqual(translated, own);
    // The page has the text in its own language.
    assert.deepEqual(results.map(({ excerpts }) => excerpts), [[POINT], [SPANISH.get(POINT)]]);
  }
});

test("a text in another language is also searched for in its own words and edition, within sixteen searches", async (t) => {
  translation(t);
  // Only the local edition has the story.
  const local = NEWS.map((article) => ({ ...article, title: SPANISH.get(article.title) ?? article.title }));
  const searches = start(({ query, language }) => (language === "es" && query.includes("Boeing") ? local : []));
  const text = [...TALK, POINT].map((sentence) => SPANISH.get(sentence)).join(" ");
  const { coverage, evidence } = await runAnalysis({ selectionText: text, title: SPANISH.get(POINT), url: "" }, { useGoogleNews: true, outputLanguage: "es" }, undefined, () => {});
  assert.equal(coverage.supportingPublishers, 5);
  assert.ok(evidence.every(({ title, own }) => title === local[0].title && !own));
  assert.ok(searches.length <= 16, `${searches.length} searches`);
  assert.ok(searches.some(({ query, language }) => language === "es" && /despidió/.test(query)));
});

test("what the card quotes is in the language of the reader", async (t) => {
  translation(t);
  start(({ query }) => (query.includes("Boeing") ? NEWS : []));
  const text = [...TALK, POINT].map((sentence) => SPANISH.get(sentence)).join(" ");
  const { checked, evidence } = await runAnalysis({ selectionText: text, title: "", url: "" }, { useGoogleNews: true, outputLanguage: "es" }, undefined, () => {});
  assert.equal(checked, SPANISH.get(POINT));
  assert.ok(evidence.length > 0 && evidence.every(({ title }) => title === SPANISH.get(NEWS[0].title)));
});

test("a text that cannot be translated is not searched, and the card says so", async () => {
  for (const text of ["柏林墙于1989年倒塌", "보잉이 월요일에 시애틀에서 직원 2,000명을 해고했다고 발표했다."]) {
    const searches = [start(() => []), fakeWikipedia({})];
    const result = await runAnalysis({ selectionText: text, title: "", url: "" }, { useGoogleNews: true, useWikipedia: true }, undefined, () => {});
    assert.deepEqual(searches, [[], []]);
    assert.deepEqual([outcomeOf(result), buildCardView({ state: "done", result }, "en").title], ["failed", "This text could not be translated into English"]);
  }
});

test("when Google News refuses some of the searches, the result says so and is not used again", async () => {
  const refused = (isRefused) => {
    let count = 0;
    return start(({ query }) => (isRefused(count += 1) ? 429 : query.includes("Boeing") ? NEWS : []));
  };
  const { error } = console;
  console.error = () => {};
  try {
    for (const [number, isRefused] of [[2100, () => false], [2200, (count) => count === 1], [2300, (count) => count === 5], [2400, (count) => count > 1]]) {
      const searches = refused(isRefused);
      const result = await analyse([...TALK, POINT.replace("2,000", number)].join(" "));
      const isIncomplete = number !== 2100;
      assert.ok(searches.length >= 5);
      assert.equal(result.coverage.incomplete, isIncomplete, `${number}`);
      const check = { state: "done", startedAt: Date.now(), input: {}, result };
      assert.equal(isReusable(check), !isIncomplete);
      assert.equal(buildCardView(check, "en").notes.some((note) => /searches got no answer/.test(note)), isIncomplete);
    }
  } finally {
    console.error = error;
  }
});

test("without Chrome's detector, a text in a guessed language is not taken for English", async () => {
  const searches = start(() => NEWS);
  const text = "Boeing a annoncé lundi avoir licencié 2 000 employés à Seattle.";
  const result = await runAnalysis({ selectionText: text, title: "", url: "" }, { useGoogleNews: true, languageGuess: "fr" }, undefined, () => {});
  assert.deepEqual([outcomeOf(result), result.coverage.reason, searches], ["failed", "untranslated", []]);
});

test("older headlines are searched when the recent ones have too few publishers or are only roughly about it, and the card says when the news ends", async (t) => {
  const NOW = Date.UTC(2026, 11, 29, 12);
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: NOW });
  const reports = (day, count, about = "Boeing fired workers in Seattle") => ["one", "two", "three", "four", "five"].slice(0, count).map((publisher) => ({ title: `${about}, ${publisher} says`, url: `https://${publisher}.com/a`, day }));
  const others = Array.from({ length: 300 }, (_, index) => ({ title: `Town ${index} elects a mayor`, url: `https://town.com/${index}`, day: "2026-12-01" }));
  for (const [lastDay, recent, older, isBehind, about] of [["2026-12-29", 4, 0, false], ["2026-12-29", 1, 5, false], ["2026-12-29", 4, 5, false, "Boeing opens a Seattle museum"], ["2026-12-25", 4, 0, true]]) {
    start(() => []);
    const lists = caches.open;
    const stored = new Map();
    caches.open = async (name) => (name === "infoverify-headlines" ? { match: async (url) => stored.get(url)?.clone(), put: async (url, response) => void stored.set(url, response), keys: async () => [], delete: async () => true } : lists());
    const asked = headlineSite({ recent: [...others.map((row) => ({ ...row, day: lastDay })), ...reports(lastDay, recent, about)], older: [...others, ...reports("2026-12-02", older)] });
    const result = await runAnalysis({ selectionText: `Boeing fired workers in Seattle, ${recent}${older}${lastDay} say.`, title: "", url: "" }, {}, undefined, () => {});
    assert.equal(result.coverage.publishers, older || recent);
    assert.equal(asked.some((name) => name.startsWith("archive/one/titles")), older > 0);
    const { notes } = buildCardView({ state: "done", startedAt: NOW, input: {}, result }, "en");
    assert.equal(notes.some((note) => /ends on Dec 2\d, 2026/.test(note)), isBehind);
    // The lists in memory are given up.
    t.mock.timers.tick(5 * 60 * 1000);
  }
});
