// How articles are compared with a claim. The model is replaced.
import test from "node:test";
import assert from "node:assert/strict";
import { RELEVANCE_THRESHOLD, labelStances, matchParts, scoreRelevance } from "../apps/infoverify-chrome-extension/src/modules/judgement.js";
import { fakeModel, sharedWords } from "./helpers/fake_model.mjs";

const text = "Microsoft agreed to buy LinkedIn in June 2016.";
const claim = { original: text, english: text };
const items = [true, false].map((inPeriod) => ({ title: "Microsoft buys LinkedIn", language: "en", inPeriod }));

test("an article from the time of the event needs less of a match", async () => {
  fakeModel(() => [0]);
  const [then, later] = await scoreRelevance(claim, items);
  assert.ok(then >= RELEVANCE_THRESHOLD && later < RELEVANCE_THRESHOLD);
});

test("its headline does not have to name the date", async () => {
  // Only a claim without a year follows from the headline.
  fakeModel(([, hypothesis]) => (/\d{4}/.test(hypothesis) ? [0, 1, 0] : [1, 0, 0]));
  assert.deepEqual((await labelStances(claim, items)).map(({ stance }) => stance), ["support", "related"]);
});

const FIRED = "Boeing fired 2,000 workers in Seattle.";
const OPENED = "Airbus opened a factory in Toulouse.";
const headlines = [{ title: "Boeing fired workers in Seattle", language: "en" }, { title: "Airbus opened factory in Toulouse", language: "en" }];
// A headline supports a text only when the text says nothing else.
const strict = (pair, name) => (name === "stance" ? (pair[1].includes("Boeing") && pair[1].includes("Airbus") ? [0, 1, 0] : [1, 0, 0]) : sharedWords(pair));
const label = async (claim) => {
  const matches = await matchParts(claim, headlines);
  return labelStances(claim, headlines.map((item, index) => ({ ...item, statement: matches[index].statement })));
};

test("a headline is compared with the statement that it is about, wherever that is", async () => {
  fakeModel(strict);
  for (const statements of [[FIRED, OPENED], [OPENED, FIRED]]) {
    const list = statements.join("\n");
    const labeled = await label({ original: list, english: list, isList: true });
    assert.deepEqual(labeled.map(({ statement, stance }) => [statement, stance]), [[FIRED, "support"], [OPENED, "support"]]);
  }
});

test("a text that was selected as it is stays whole", async () => {
  fakeModel(strict);
  const text = `${FIRED}\n${OPENED} `;
  assert.deepEqual((await label({ original: text, english: text })).map(({ stance }) => stance), ["related", "related"]);
});
