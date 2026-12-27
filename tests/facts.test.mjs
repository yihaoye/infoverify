// Which parts of a text are picked for the search. The texts and counts of
// tools/fact-eval keep a change of a word list from quietly making the rest worse: a
// number here may go up, and only goes down for a reason that is written down.
import test from "node:test";
import assert from "node:assert/strict";
import { extractFacts, findFacts, focusOnFacts, newsworthiness, pastOf, shorten, tellingParts } from "../apps/infoverify-chrome-extension/src/modules/facts.js";
import { longPosts, readData } from "./helpers/data.mjs";

const textsOf = (facts) => facts.map(({ text }) => text).join("\n");

const correctOf = (sentences) => sentences.filter(({ text, fact }) => (extractFacts(text).length > 0) === Boolean(fact)).length;

test("facts are told from opinions as well as before", () => {
  assert.ok(correctOf(readData("fact-eval/sentences.json")) >= 112, "of 120 sentences");
  assert.ok(correctOf(readData("fact-eval/posts.json")) >= 85, "of 89 posts");
});

for (const [place, least] of [["start", 24], ["middle", 21], ["end", 21], ["far", 21]]) {
  test(`the point of a long post is among its facts: ${place}`, () => {
    const posts = longPosts(place);
    const found = posts.filter(({ text, need }) => need.every((pattern) => pattern.test(textsOf(extractFacts(text)))));
    assert.ok(found.length >= least, `${found.length} of ${posts.length}`);
  });
}

const TALK = "I woke up late and made some coffee for everyone.";
const NEWS = "Tyson Foods announced on Monday that it is closing a beef plant in Nebraska.";
const around = (point, talk = TALK, space = " ") => [[point, talk, talk], [talk, point, talk], [talk, talk, point]].map((parts) => parts.join(space));

test("a fact is found wherever it is, without who said it", () => {
  for (const text of around("According to a report, Boeing fired 2,000 workers in Seattle.")) {
    assert.deepEqual(extractFacts(text).map((fact) => fact.text), ["Boeing fired 2,000 workers in Seattle"]);
  }
});

test("a fact says what it holds", () => {
  const [{ who, what, extent }] = extractFacts("Boeing fired 2,000 workers in Seattle.");
  assert.deepEqual([who, what, extent], [true, true, true]);
});

test("news counts more than its background", () => {
  const now = new Date("2026-12-27");
  assert.ok(newsworthiness(NEWS, now) > newsworthiness("Tyson Foods opened a beef plant in Nebraska in 1996.", now));
  assert.ok(newsworthiness(NEWS, now) > newsworthiness(TALK, now));
});

test("old years in the background do not make news a text about the past", () => {
  for (const { id, text } of longPosts("middle")) assert.equal(pastOf(text), null, id);
});

test("last year's date is news in January, not in December", () => {
  const text = "Boeing fired 2,000 workers in 2025.";
  assert.ok(newsworthiness(text, new Date("2026-01-15")) > newsworthiness(text, new Date("2026-12-15")));
});

test("a text of opinions is called one, a plain statement is not", () => {
  assert.equal(findFacts({ original: "I think we should all be ashamed. What a terrible idea!" }).opinion, true);
  assert.equal(findFacts({ original: "The Earth is flat." }).opinion, false);
});

test("a language without word lists is judged by its translation", () => {
  const original = "보잉이 시애틀에서 직원 2,000명을 해고했다.";
  const { facts, inOriginalWords } = findFacts({ original, english: "Boeing fired 2,000 workers in Seattle.", language: "ko" });
  assert.equal(inOriginalWords, false);
  assert.equal(textsOf(facts), "Boeing fired 2,000 workers in Seattle");
  assert.equal(findFacts({ original, language: "ko" }).facts, null);
});

// ---------- Texts in which no fact is recognised ----------
test("the part with the name is picked, wherever it is", () => {
  const { filler, cases } = readData("fact-eval/no-facts.json");
  let picked = 0;
  let total = 0;
  for (const { set, lang, key, point } of cases) {
    const [space, stop] = lang === "zh" ? ["", "。"] : [" ", "."];
    for (const text of around(point + stop, filler[set][lang].join(space), space)) {
      total += 1;
      picked += tellingParts(text, 40, 2, { brief: true }).some((part) => part.includes(key));
    }
  }
  assert.ok(picked >= 72, `${picked} of ${total}`);
});

test("shortening keeps the telling sentence and the order", () => {
  for (const text of around("Jensen Huang met the BMW board.")) {
    const short = shorten(text, 90);
    assert.ok(short.length <= 90 && short.includes("Jensen Huang met the BMW board."), short);
  }
  assert.equal(shorten("A short text.", 90), "A short text.");
});

test("a long text is compared by its facts, a short one as it is", () => {
  const [text] = around(NEWS);
  assert.equal(focusOnFacts(text, [{ text: "One" }, { text: "Two" }]), "One\nTwo");
  assert.equal(focusOnFacts("Short.", [{ text: "One" }]), "Short.");
});
