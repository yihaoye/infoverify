// The words that are searched for.
import test from "node:test";
import assert from "node:assert/strict";
import { buildEnglishQueries, countContentWords, englishQueries, findNames, headlineOf, keyWords, longestWords, splitSentences } from "../apps/infoverify-chrome-extension/src/modules/keywords.js";

test("sentences end where one would say so", () => {
  assert.deepEqual(splitSentences("The U.S. Supreme Court ruled. Mr. Smith left.\nIt cost 3.5 dollars."), ["The U.S. Supreme Court ruled.", "Mr. Smith left.", "It cost 3.5 dollars."]);
  assert.deepEqual(splitSentences("今天下雨。明天晴！"), ["今天下雨。", "明天晴！"]);
  assert.deepEqual(splitSentences(null), []);
});

test("names are found with their number, the most frequent first", () => {
  assert.deepEqual(findNames("NASA flew Apollo 8. William Anders was on board. The photo was taken by Anders."), ["William Anders", "NASA", "Apollo 8"]);
  assert.deepEqual(findNames("Yesterday it rained. The dog slept on Monday."), []);
});

test("key words are names, then numbers, wherever they are in the sentence", () => {
  assert.equal(keyWords("The report, which took two long years, says that Boeing will pay 243 million dollars"), "Boeing pay 243 million dollars");
  const words = (sentence) => new Set(keyWords(sentence).split(" "));
  for (const sentence of ["Boeing pays 243 million after a long and difficult dispute", "After a long and difficult dispute, 243 million will be paid by Boeing"]) {
    assert.ok(words(sentence).has("Boeing") && words(sentence).has("243"), sentence);
  }
});

test("a short claim is searched for as a whole, in one search", () => {
  assert.deepEqual(buildEnglishQueries("NASA confirms water on the Moon"), { opening: "NASA confirms water Moon", topic: "", detail: "" });
  assert.deepEqual(englishQueries("NASA confirms water on the Moon", []), ["NASA confirms water Moon"]);
});

test("a long text is searched for by its facts, not by its start", () => {
  const talk = "The morning was quiet and the coffee tasted better than usual, so nobody hurried.";
  const fact = "Boeing fired 2,000 workers in Seattle";
  for (const text of [`${fact}. ${talk}`, `${talk} ${fact}. ${talk}`, `${talk} ${talk} ${fact}.`]) {
    const [first, ...others] = englishQueries(text, [{ text: fact }]);
    assert.equal(first, "Boeing fired 2000 workers Seattle");
    assert.ok(others.length <= 2);
  }
});

test("no English search for a text in another script", () => assert.deepEqual(englishQueries("美联储宣布降息", []), []));

test("words that say nothing do not count", () => {
  assert.equal(countContentWords("This week brought many new things"), 1);
  assert.equal(countContentWords("Boeing fired workers in Seattle"), 4);
});

test("the headline of the page is used when the text is about it", () => {
  const text = "The governor vetoed the housing bill on Friday after months of talks.";
  assert.equal(headlineOf(text, "Governor Vetoes Housing Bill - Slashdot"), "Governor Vetoes Housing Bill");
  assert.equal(headlineOf(text, "Slashdot: News for nerds, stuff that matters"), "");
});

test("a sentence in another language is searched for by its longest words, wherever they are", () => {
  assert.equal(longestWords("Y el lunes por la tarde Boeing despidió a 2.000 trabajadores en Seattle", "es"), "Boeing despidió trabajadores Seattle");
  // Grammar, single characters and figures say the least.
  assert.equal(longestWords("古巴空域受限，美国航空暂停往返委内瑞拉航班", "zh"), "古巴 空域 受限 委内瑞拉");
  assert.match(longestWords("これは新しいニュースですが、トヨタは工場を閉鎖した", "ja"), /トヨタ.*工場.*閉鎖/);
});
