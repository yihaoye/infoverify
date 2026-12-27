// The words that are searched for.
import test from "node:test";
import assert from "node:assert/strict";
import { buildEnglishQueries, chineseKeyWords, chineseQuery, countContentWords, englishHeadlineOf, englishQueries, findNames, headlineOf, keyWords, sharesTopic, splitSentences } from "../apps/infoverify-chrome-extension/src/modules/keywords.js";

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

// ---------- Chinese ----------
const KFC = "肯德基宣布在上海关闭门店。门店关闭后，肯德基员工获得赔偿。";

test("a Chinese text is searched for by the words that recur, wherever they are", () => {
  assert.equal(chineseQuery(KFC, ""), "肯德基 关闭 门店 上海");
  const talk = "昨晚下了一场大雨，楼下的小猫一直在叫。";
  const more = "早上起来洗完衣服，又去菜场转了一圈。";
  for (const text of [KFC + talk + more, talk + KFC + more, talk + more + KFC]) {
    const words = chineseQuery(text, "").split(" ");
    assert.ok(words.includes("肯德基") && words.includes("门店"), words.join(" "));
  }
  assert.deepEqual(chineseKeyWords("ニュースを見た"), []);
});

test("one Chinese word alone is no search, unless it is exact", () => {
  assert.equal(chineseQuery("肯德基", ""), "");
  assert.equal(chineseQuery("Freenet 1.0 发布了", ""), "Freenet 1.0");
});

test("the headline of the page is used when the text is about it", () => {
  assert.equal(headlineOf(KFC, "肯德基关闭上海门店 - 新浪"), "肯德基关闭上海门店");
  assert.equal(headlineOf(KFC, "世界杯决赛今晚开始 - 新浪"), "");
  const text = "The governor vetoed the housing bill on Friday after months of talks.";
  assert.equal(englishHeadlineOf(text, "Governor Vetoes Housing Bill - Slashdot"), "Governor Vetoes Housing Bill");
  assert.equal(englishHeadlineOf(text, "Slashdot: News for nerds, stuff that matters"), "");
});

test("a fact belongs to a headline when they share two words", () => {
  assert.equal(sharesTopic("肯德基在上海关闭了三家店", "肯德基关闭上海门店"), true);
  assert.equal(sharesTopic("肯德基推出新品", "肯德基关闭上海门店"), false);
});
