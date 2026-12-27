// What the badge next to a checked text says.
import test from "node:test";
import assert from "node:assert/strict";
import { buildMark } from "../apps/infoverify-chrome-extension/src/card/card_view.js";

const markOf = (coverage, more = {}) => {
  const result = { mode: "local", evidence: [], coverage: { filtered: true, publishers: 0, related: 0, denyingPublishers: 0, ...coverage }, ...more };
  const { state, badge, text } = buildMark({ state: "done", result }, "en");
  return [state, badge, text];
};

test("the badge gives the result in words", () => {
  assert.deepEqual(markOf({ publishers: 8, related: 9 }, { overall_score: 0.6 }), ["covered", "8", "8 publishers"]);
  assert.deepEqual(markOf({ publishers: 1, related: 1 }), ["unclear", "?", "1 publisher"]);
  assert.deepEqual(markOf({ publishers: 5, related: 5, denyingPublishers: 3 }), ["disputed", "!", "Called false by 3 of 5"]);
  assert.deepEqual(markOf({ publishers: 8, related: 8, denyingPublishers: 1 }), ["unclear", "?", "Called false by 1 of 8"]);
  assert.deepEqual(markOf({}), ["unclear", "?", "Nothing found"]);
  assert.deepEqual(markOf({ opinion: true }), ["unclear", "?", "Mostly opinion"]);
  assert.deepEqual(markOf({ filtered: false, publishers: 9, related: 9, reason: "needsDownload" }), ["unclear", "?", "Not filtered"]);
  assert.deepEqual(markOf({ reason: "newsFailed" }), ["unclear", "?", "Search failed"]);
  assert.deepEqual(markOf({}, { failed: true }), ["unclear", "?", "Not finished"]);
  assert.deepEqual(markOf(undefined, { mode: "cloud", verdict: "supported", evidence: [{}, {}], coverage: undefined }), ["covered", "2", "2 sources"]);
});

test("a check in progress has no words", () => {
  assert.equal(buildMark({ state: "loading", stage: "news" }, "en").text, undefined);
});
