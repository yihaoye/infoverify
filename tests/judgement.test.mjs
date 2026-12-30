// How articles are compared with a claim. The model is replaced.
import test from "node:test";
import assert from "node:assert/strict";
import { RELEVANCE_THRESHOLD, labelStances, matchParts, scoreRelevance } from "../apps/infoverify-chrome-extension/src/modules/judgement.js";
import { fakeModel, sharedWords } from "./helpers/fake_model.mjs";

const text = "Microsoft agreed to buy LinkedIn in June 2016.";
const claim = { text };
const items = [true, false].map((inPeriod) => ({ title: "Microsoft buys LinkedIn", inPeriod }));

test("an article from the time of the event needs less of a match", async () => {
  fakeModel(() => [0]);
  const [then, later] = await scoreRelevance(claim, items);
  assert.ok(then >= RELEVANCE_THRESHOLD && later < RELEVANCE_THRESHOLD);
});

test("its headline does not have to name the date", async () => {
  // Only a claim without a year follows from the headline.
  fakeModel(([premise, hypothesis]) => (premise === text || /\d{4}/.test(hypothesis) ? [0, 9, 0] : [9, 0, 0]));
  assert.deepEqual((await labelStances(claim, items)).map(({ stance }) => stance), ["support", "related"]);
});

const FIRED = "Boeing fired 2,000 workers in Seattle.";
const OPENED = "Airbus opened a factory in Toulouse.";
const headlines = [{ title: "Boeing fired workers in Seattle" }, { title: "Airbus opened factory in Toulouse" }];
// Nothing follows from or to a text about both.
const strict = (pair, name) => (name === "stance" ? (pair.some((side) => side.includes("Boeing") && side.includes("Airbus")) ? [0, 9, 0] : [9, 0, 0]) : sharedWords(pair));
const label = async (claim) => {
  const matches = await matchParts(claim, headlines);
  return labelStances(claim, headlines.map((item, index) => ({ ...item, statement: matches[index].statement })));
};

test("a headline is compared with the statement that it is about, wherever that is", async () => {
  fakeModel(strict);
  for (const statements of [[FIRED, OPENED], [OPENED, FIRED]]) {
    const list = statements.join("\n");
    const labeled = await label({ text: list, isList: true });
    assert.deepEqual(labeled.map(({ statement, stance }) => [statement, stance]), [[FIRED, "support"], [OPENED, "support"]]);
  }
});

test("a text that was selected as it is stays whole", async () => {
  fakeModel(strict);
  const text = `${FIRED}\n${OPENED} `;
  assert.deepEqual((await label({ text })).map(({ stance }) => stance), ["related", "related"]);
});

const DETAILED = "Floods in Kinshasa killed 115 people and 12 others are missing.";
// Nothing follows from a headline; the headline follows from the text, as sure as `sure`.
const oneWay = (sure) => ([premise]) => (premise === DETAILED ? [sure, 0, 0] : [0, 9, 0]);
const stanceOf = async (title) => (await labelStances({ text: DETAILED }, [{ title }]))[0].stance;

test("a headline that says a part of the text supports it", async () => {
  fakeModel(oneWay(9));
  assert.equal(await stanceOf("Floods kill 115 in Kinshasa"), "support");
  assert.equal(await stanceOf("Deadly floods in Kinshasa"), "support");
});

test("not when the model is not sure", async () => {
  fakeModel(oneWay(1));
  // Another headline, because results are kept.
  assert.equal(await stanceOf("Kinshasa floods kill 115"), "related");
});

test("a headline that contradicts the text stays against it", async () => {
  fakeModel(([premise]) => (premise === DETAILED ? [9, 0, 0] : [0, 0, 9]));
  assert.equal(await stanceOf("No deaths in Kinshasa"), "contradict");
});

test("an article in the language of the text is compared in that language", async () => {
  const pairs = [];
  fakeModel((pair) => { pairs.push(pair); return [9]; });
  const [{ part }] = await matchParts({ text: FIRED, originalOf: () => "Boeing despidió a 2.000 trabajadores en Seattle." }, [{ title: "Boeing said goodbye", own: { title: "Boeing despide a miles", language: "es" } }]);
  assert.deepEqual(pairs, [["Boeing despidió a 2.000 trabajadores en Seattle.", "Boeing despide a miles"]]);
  assert.equal(part, FIRED);
});

test("a translated headline can support a text, but not contradict it", async () => {
  const own = { title: "Boeing despide a miles", language: "es" };
  // A headline for each, because results are kept.
  for (const [logits, expected] of [[[9, 0, 0], "support"], [[0, 0, 9], "related"]]) {
    fakeModel(() => logits);
    const [{ stance }] = await labelStances({ text: FIRED }, [{ title: `Boeing ${expected}`, own }]);
    assert.equal(stance, expected);
  }
});

test("a headline that is only roughly about the same does not contradict the text", async () => {
  fakeModel(() => [0, 0, 9]);
  const items = [1.7, 4].map((score) => ({ title: "Two killed in Cairo", score }));
  assert.deepEqual((await labelStances({ text: "Three killed in Asyut" }, items)).map(({ stance }) => stance), ["related", "contradict"]);
});
