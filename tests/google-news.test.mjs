// What Google News is asked, and what is kept of the answers. No network.
import test from "node:test";
import assert from "node:assert/strict";
import { findFacts } from "../apps/infoverify-chrome-extension/src/modules/facts.js";
import { addSearches, searchGoogleNews, searchSentences } from "../apps/infoverify-chrome-extension/src/modules/google_news.js";
import { fakeNews } from "./helpers/fake_news.mjs";

const allowed = { googleNewsAllowed: true };
const search = (text, { language = "", title = "", ...settings } = {}) =>
  searchGoogleNews({ selectionText: text, sourceSelectionText: text, analysisLanguage: language, title }, findFacts({ original: text, language, title }), undefined, { ...allowed, ...settings });
const article = (title, publisher = "paper.com", date = "Tue, 01 Dec 2026 08:00:00 GMT") => ({ title, publisher, date });
const quietly = async (work) => {
  const { error } = console;
  console.error = () => {};
  try {
    return await work();
  } finally {
    console.error = error;
  }
};

test("a short claim is one search", async () => {
  const searches = fakeNews(() => []);
  await search("NASA confirms water on the Moon", { language: "en" });
  assert.deepEqual(searches, [{ query: "NASA confirms water Moon", language: "en-US" }]);
});

test("the key point is searched for, wherever it is in the text", async () => {
  const talk = "The morning was quiet and the coffee tasted better than usual, so nobody hurried.";
  const point = "Boeing fired 2,000 workers in Seattle.";
  for (const parts of [[point, talk, talk], [talk, point, talk], [talk, talk, point]]) {
    const searches = fakeNews(() => []);
    await search(parts.join(" "), { language: "en" });
    assert.equal(searches[0].query, "Boeing fired 2000 workers Seattle");
  }
});

test("so is the telling part of a text in which no fact is recognised", async () => {
  const talk = "The morning was quiet and the coffee tasted better than usual, so nobody hurried.";
  const point = "Jensen Huang and the BMW board had dinner together in a small restaurant.";
  for (const parts of [[point, talk, talk], [talk, point, talk], [talk, talk, point]]) {
    const searches = fakeNews(() => []);
    await search(parts.join(" "), { language: "en" });
    assert.ok(searches[0].query.startsWith("Jensen Huang BMW board"), searches[0].query);
  }
});

test("a Chinese text also searches the Chinese edition, in short pieces", async () => {
  const talk = "昨晚下了一场大雨，楼下的小猫一直在叫，怎么哄都不听，后来大家就都去睡了，谁也没有再说什么。";
  const point = "肯德基宣布关闭上海30家门店。";
  for (const [index, text] of [point + talk, talk + point].entries()) {
    const searches = fakeNews(() => []);
    await search(text, { language: "zh" });
    assert.ok(searches.every(({ language, query }) => language === "zh-CN" && query.length <= 40), String(index));
    assert.ok(searches.some(({ query }) => query.includes("肯德基")), JSON.stringify(searches));
  }
});

test("nothing is searched without access", async () => {
  const searches = fakeNews(() => []);
  const { denied, items } = await search("NASA confirms ice on Mars", { googleNewsAllowed: false });
  assert.deepEqual([denied, items, searches], [true, [], []]);
});

test("articles are read with their publisher, and repeated ones dropped", async () => {
  fakeNews(() => [article("NASA finds ice"), article("NASA finds ice"), article("Ice on Mars", "other.org")]);
  const { items } = await search("NASA confirms new ice on Mars");
  assert.deepEqual(items.map(({ title, domain }) => [title, domain]), [["NASA finds ice", "paper.com"], ["Ice on Mars", "other.org"]]);
});

test("the order of Google News stays, except for articles near the date in the text", async () => {
  const daysAgo = (days) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const answer = () => [article("New", "new.com", daysAgo(0).toUTCString()), article("Then", "then.com", daysAgo(29).toUTCString())];
  fakeNews(answer);
  assert.equal((await search("NASA tested a rocket")).items[0].title, "New");
  assert.equal((await search(`NASA tested a rocket on ${daysAgo(30).toISOString().slice(0, 10)}`)).items[0].title, "Then");
});

test("an old event is also searched in its time, wherever the text names it", async () => {
  const point = "The Morandi bridge in Genoa collapsed on 14 August 2018, and 43 people were killed.";
  const about = ["Many bridges of that age have never been checked from the inside.", "The road had carried far more lorries than its builders had expected."];
  for (const text of [point, ...[0, 1, 2].map((place) => about.toSpliced(place, 0, point).join(" "))]) {
    const searches = fakeNews(({ query }) => [article("Bridge", query.includes("after:") ? "then.com" : "now.com", query.includes("after:") ? "Tue, 14 Aug 2018 12:00:00 GMT" : "Tue, 01 Dec 2026 08:00:00 GMT")]);
    const { items } = await search(text, { language: "en" });
    assert.match(searches[1].query, /^Morandi bridge Genoa collapsed (?:43 )?after:2018-08-12 before:2018-08-22$/);
    assert.ok(searches.length <= 3);
    assert.deepEqual(items.map(({ inPeriod }) => inPeriod).sort(), [false, true]);
  }
});

test("news with old dates in its background is searched as before", async () => {
  const searches = fakeNews(() => []);
  await search("Boeing fired 2,000 workers in Seattle on Monday. The plant opened in March 2011 after years of planning.", { language: "en" });
  assert.ok(searches.every(({ query }) => !query.includes("after:")), JSON.stringify(searches));
});

test("an old event in Chinese is searched in its time too", async () => {
  const searches = fakeNews(() => []);
  await search("2008年9月15日，雷曼兄弟申请破产。", { language: "zh" });
  assert.ok(searches.some(({ query, language }) => language === "zh-CN" && query.startsWith("雷曼") && query.endsWith("after:2008-09-13 before:2008-09-23")), JSON.stringify(searches));
});

test("a failure is reported, and not remembered", async () => {
  fakeNews(() => 503);
  const failed = await quietly(() => search("NASA repairs an old telescope"));
  assert.match(failed.errorMessage, /503/);
  const searches = fakeNews(() => [article("NASA repairs telescope")]);
  assert.equal((await search("NASA repairs an old telescope")).items.length, 1);
  await search("NASA repairs an old telescope");
  assert.equal(searches.length, 1);
});

test("one search that fails does not lose the others", async () => {
  fakeNews(({ query }) => (query.includes("Boeing") ? 503 : [article("NASA finds ice")]));
  const found = await quietly(() => searchSentences([{ text: "Boeing fired workers" }, { text: "NASA finds ice on Mars" }], {}));
  assert.deepEqual(found.map(({ items }) => items.length), [0, 1]);
});

test("added searches come first in turn, and none crowds out another", () => {
  const items = (name, count) => Array.from({ length: count }, (_, index) => ({ title: `${name}${index}`, url: `https://${name}.com/${index}`, domain: `${name}.com` }));
  const { items: merged, query } = addSearches({ query: "a", items: items("a", 15), errorMessage: "" }, [{ query: "b", items: items("b", 15) }]);
  assert.deepEqual(merged.slice(0, 4).map(({ title }) => title), ["b0", "a0", "b1", "a1"]);
  assert.equal(merged.length, 20);
  assert.equal(query, "a · b");
});
