// How articles from the time that a text names are treated. The model is replaced.
import test from "node:test";
import assert from "node:assert/strict";
import { RELEVANCE_THRESHOLD, labelStances, scoreRelevance } from "../apps/infoverify-chrome-extension/src/modules/judgement.js";
import { fakeModel } from "./helpers/fake_model.mjs";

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
