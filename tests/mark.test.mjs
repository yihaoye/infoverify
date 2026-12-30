// What the badge next to a checked text says.
import test from "node:test";
import assert from "node:assert/strict";
import { buildCardView, buildMark } from "../apps/infoverify-chrome-extension/src/card/card_view.js";

const resultOf = (coverage, more = {}) => ({ evidence: [], coverage: { filtered: true, publishers: 0, related: 0, supportingPublishers: 1, denyingPublishers: 0, ...coverage }, ...more });
const markOf = (...args) => {
  const { state, badge, label } = buildMark({ state: "done", result: resultOf(...args) }, "en");
  return [state, badge, label.split(/[.\n]/)[0]];
};

test("the badge has the score, and the tooltip the result in words", () => {
  assert.deepEqual(markOf({ publishers: 8, related: 9 }, { overall_score: 0.6 }), ["covered", "60", "Reported by 8 sources"]);
  assert.deepEqual(markOf({ publishers: 2, related: 2, inWikipedia: true }, { overall_score: 0.4 }), ["covered", "40", "Wikipedia says the same"]);
  assert.deepEqual(markOf({ publishers: 8, related: 9, supportingPublishers: 0 }, { overall_score: 0.6 }), ["unclear", "60", "Related reports: 8"]);
  assert.deepEqual(markOf({ publishers: 1, related: 1 }), ["unclear", "?", "Related reports: 1"]);
  assert.deepEqual(markOf({ publishers: 5, related: 5, denyingPublishers: 3 }, { overall_score: 0 }), ["disputed", "! 0", "Contradicted by 3 of 5"]);
  assert.deepEqual(markOf({ publishers: 1, related: 1, denyingPublishers: 1 }), ["disputed", "!", "Contradicted by 1 of 1"]);
  assert.deepEqual(markOf({ publishers: 8, related: 8, denyingPublishers: 1 }, { overall_score: 0.4 }), ["unclear", "40", "Contradicted by 1 of 8"]);
  assert.deepEqual(markOf({}), ["unclear", "?", "Nothing found"]);
  assert.deepEqual(markOf({ opinion: true }), ["unclear", "?", "Mostly opinion"]);
  assert.deepEqual(markOf({ filtered: false, publishers: 9, related: 9, reason: "needsDownload" }), ["unclear", "?", "Not filtered"]);
  assert.deepEqual(markOf({ reason: "newsFailed" }), ["unclear", "?", "Search failed"]);
  assert.deepEqual(markOf({}, { failed: true }), ["unclear", "?", "Not finished"]);
});

test("the tooltip says that the score is not the chance that the text is true", () => {
  const labelOf = (more) => buildMark({ state: "done", result: resultOf({ publishers: 8, related: 9 }, more) }, "en").label;
  assert.match(labelOf({ overall_score: 0.6 }), /Evidence score 60\/100\n.*Not the chance that it is true/);
  assert.doesNotMatch(labelOf({}), /score/);
});

test("the card lists every article once, those that deny it first, with or without a score", () => {
  const evidence = ["irrelevant", "unknown", "support", "contradict"].map((stance) => ({ title: stance, url: `https://${stance}.com`, stance }));
  const articles = buildCardView({ state: "done", runId: "a", input: {}, result: { ...resultOf({ publishers: 1, related: 3 }), evidence } }, "en").articles;
  assert.deepEqual(articles.related.map(({ title }) => title), ["contradict", "support", "unknown"]);
  assert.deepEqual(articles.unrelated.map(({ title }) => title), ["irrelevant"]);
});

test("the card says when no headline says the same", () => {
  const notes = (supportingPublishers) => buildCardView({ state: "done", runId: "a", input: {}, result: { evidence: [], overall_score: null, coverage: { filtered: true, labeled: true, publishers: 3, related: 3, denyingPublishers: 0, supportingPublishers } } }, "en").notes;
  assert.match(notes(0)[0], /No headline clearly says the same/);
  assert.match(notes(1)[0], /Related does not mean confirmed/);
});

test("the tooltip says that searches are missing, not that the result is old", () => {
  const labelOf = (more) => buildMark({ state: "done", startedAt: Date.now(), result: resultOf({ publishers: 1, related: 1, ...more }) }, "en").label;
  assert.match(labelOf({ incomplete: true }), /did not answer every search/);
  assert.doesNotMatch(labelOf({ incomplete: true }), /Checked on/);
  assert.doesNotMatch(labelOf({}), /every search/);
});

test("the preview has the result in a sentence and the headline that says most about it", () => {
  const evidence = ["irrelevant", "related", "support", "contradict"].map((stance) => ({ title: `${stance} headline`, byline: "A paper", url: "https://a.com", stance }));
  const previewOf = (coverage, more = {}, check = {}) => buildMark({ state: "done", startedAt: Date.now(), result: { ...resultOf({ labeled: true, ...coverage }), evidence, ...more }, ...check }, "en").preview;
  const denied = previewOf({ publishers: 3, related: 3, denyingPublishers: 2 });
  assert.deepEqual([denied.tone, denied.title, denied.item.title, denied.item.tag, denied.note], ["disputed", "2 of 3 sources deny it or report the opposite", "contradict headline", "Likely contradicts", ""]);
  const covered = previewOf({ publishers: 6, related: 6 }, { overall_score: 0.7, evidence: evidence.slice(0, 3) });
  assert.deepEqual([covered.tone, covered.title, covered.item.title], ["covered", "Reported by 6 sources", "support headline"]);
  const nothing = previewOf({ publishers: 0, related: 0 }, { evidence: evidence.slice(0, 1) });
  assert.equal(nothing.item, null);
  assert.match(nothing.note, /does not make it false/);
  assert.match(previewOf({ publishers: 3, related: 3, incomplete: true }).note, /did not answer every search/);
  assert.equal(previewOf({}, { failed: true, coverage: undefined, evidence: undefined }).title, "The check did not finish");
  // An automatic check does not call it disputed because of a single denial.
  assert.equal(previewOf({ publishers: 2, related: 2, denyingPublishers: 1 }, {}, { isAuto: true }).tone, "unclear");
});

test("the card can repeat a check that failed or missed something, and no other", () => {
  const actionOf = (result) => buildCardView({ state: "done", runId: "a", input: {}, result }, "en").action?.type;
  assert.equal(actionOf({ failed: true, summary: "" }), "CHECK_AGAIN");
  assert.equal(actionOf(resultOf({ reason: "newsFailed" })), "CHECK_AGAIN");
  assert.equal(actionOf(resultOf({ publishers: 1, related: 1, incomplete: true }, { overall_score: null })), "CHECK_AGAIN");
  assert.equal(actionOf(resultOf({ publishers: 1, related: 1 }, { overall_score: null })), undefined);
});
