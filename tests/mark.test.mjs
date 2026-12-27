// What the badge next to a checked text says.
import test from "node:test";
import assert from "node:assert/strict";
import { buildCardView, buildMark } from "../apps/infoverify-chrome-extension/src/card/card_view.js";

const markOf = (coverage, more = {}) => {
  const result = { evidence: [], coverage: { filtered: true, publishers: 0, related: 0, supportingPublishers: 1, denyingPublishers: 0, ...coverage }, ...more };
  const { state, badge, text } = buildMark({ state: "done", result }, "en");
  return [state, badge, text];
};

test("the badge gives the result in words", () => {
  assert.deepEqual(markOf({ publishers: 8, related: 9 }, { overall_score: 0.6 }), ["covered", "8", "8 publishers"]);
  assert.deepEqual(markOf({ publishers: 8, related: 9, supportingPublishers: 0 }, { overall_score: 0.6 }), ["unclear", "?", "Related reports: 8"]);
  assert.deepEqual(markOf({ publishers: 1, related: 1 }), ["unclear", "?", "Related reports: 1"]);
  assert.deepEqual(markOf({ publishers: 5, related: 5, denyingPublishers: 3 }), ["disputed", "!", "Contradicted by 3 of 5"]);
  assert.deepEqual(markOf({ publishers: 8, related: 8, denyingPublishers: 1 }), ["unclear", "?", "Contradicted by 1 of 8"]);
  assert.deepEqual(markOf({}), ["unclear", "?", "Nothing found"]);
  assert.deepEqual(markOf({ opinion: true }), ["unclear", "?", "Mostly opinion"]);
  assert.deepEqual(markOf({ filtered: false, publishers: 9, related: 9, reason: "needsDownload" }), ["unclear", "?", "Not filtered"]);
  assert.deepEqual(markOf({ reason: "newsFailed" }), ["unclear", "?", "Search failed"]);
  assert.deepEqual(markOf({}, { failed: true }), ["unclear", "?", "Not finished"]);
});

test("a check in progress has no words", () => {
  assert.equal(buildMark({ state: "loading", stage: "news" }, "en").text, undefined);
});

test("the card says when no headline says the same", () => {
  const notes = (supportingPublishers) => buildCardView({ state: "done", runId: "a", input: {}, result: { evidence: [], overall_score: null, coverage: { filtered: true, labeled: true, publishers: 3, related: 3, denyingPublishers: 0, supportingPublishers } } }, "en").notes;
  assert.match(notes(0)[0], /No headline clearly says the same/);
  assert.match(notes(1)[0], /Related does not mean confirmed/);
});
