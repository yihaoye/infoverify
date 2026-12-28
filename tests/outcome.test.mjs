import test from "node:test";
import assert from "node:assert/strict";
import { buildMark } from "../apps/infoverify-chrome-extension/src/card/card_view.js";
import { isCurrent, isReusable, outcomeOf } from "../apps/infoverify-chrome-extension/src/modules/outcome.js";
import { readData } from "./helpers/data.mjs";

const local = (coverage, overall_score = 0.6, evidence = []) =>
  outcomeOf({ evidence, coverage: { filtered: true, reason: "", supportingPublishers: 1, denyingPublishers: 0, ...coverage }, overall_score });

test("green needs many publishers and a fair score", () => {
  assert.equal(local({ publishers: 5 }), "covered");
  assert.equal(local({ publishers: 4 }), "unclear");
  assert.equal(local({ publishers: 5 }, 0.3), "unclear");
  assert.equal(local({ publishers: 5 }, null), "unclear");
});

test("green needs a headline that says the same, else the details are to be compared", () => {
  assert.equal(local({ publishers: 8, supportingPublishers: 0 }), "unconfirmed");
  assert.equal(local({ publishers: 8, supportingPublishers: 8, denyingPublishers: 1 }), "mixed");
  // Saved before headlines were compared.
  assert.equal(local({ publishers: 8, supportingPublishers: undefined }), "unconfirmed");
  assert.equal(local({ publishers: 8, supportingPublishers: undefined }, 0.6, [{ stance: "support" }]), "covered");
});

test("a result is not used again while the headlines were not compared", () => {
  const check = (coverage) => ({ state: "done", startedAt: Date.now(), input: {}, result: { overall_score: 0.6, coverage: { filtered: true, reason: "", publishers: 8, related: 8, ...coverage } } });
  assert.equal(isReusable(check({ labeled: true })), true);
  assert.equal(isReusable(check({ labeled: false })), false);
  // There was nothing to compare.
  assert.equal(isReusable(check({ labeled: false, related: 0, publishers: 0 })), true);
});

test("a low score alone is never red", () => assert.equal(local({ publishers: 8 }, 0.01), "unclear"));

test("red needs a third of the publishers", () => {
  assert.equal(local({ publishers: 1, denyingPublishers: 1 }, null), "disputed");
  assert.equal(local({ publishers: 3, denyingPublishers: 1 }), "disputed");
  assert.equal(local({ publishers: 8, denyingPublishers: 1 }), "mixed");
});

test("checks saved by version 0.3.0 have no number of denying publishers", () => {
  assert.equal(local({ publishers: 2, denyingPublishers: undefined }, 0.1, [{ stance: "contradict" }]), "disputed");
});

test("nothing is claimed when nothing was searched or filtered", () => {
  assert.equal(outcomeOf({ failed: true }), "failed");
  assert.equal(local({ reason: "newsFailed", publishers: 0 }), "failed");
  assert.equal(local({ filtered: false, publishers: 6 }), "unclear");
});

// 54 claims with what was found for them, see tools/score-check/outcomes.mjs.
test("the limits for green and red separate true claims from false ones as well as before", () => {
  const claims = readData("score-check/outcomes.json");
  const count = (isTrue, outcome) => claims.filter((claim) => claim.true === isTrue)
    .filter(({ overall, publishers, supports, denials }) => local({ publishers, supportingPublishers: supports, denyingPublishers: denials }, overall) === outcome).length;
  // 17 and 1 before green needed a headline that says the same, and 10 red: another search,
  // on the same day, found other articles.
  assert.ok(count(true, "covered") >= 16);
  assert.equal(count(false, "covered"), 0);
  assert.equal(count(true, "disputed"), 0);
  assert.ok(count(false, "disputed") >= 9);
});

test("every colour expires, green first; the user's own mark stays and says how old it is", (context) => {
  const HOUR = 60 * 60 * 1000;
  context.mock.timers.enable({ apis: ["Date"], now: 1000 * HOUR });
  const check = (publishers, denyingPublishers, more) => ({
    state: "done", startedAt: Date.now(), input: { selectionText: "A" }, ...more,
    result: { overall_score: 0.6, checked: "", evidence: [], coverage: { filtered: true, reason: "", labeled: true, related: publishers, publishers, supportingPublishers: publishers, denyingPublishers } }
  });
  const [green, red, grey] = [check(8, 0, { isAuto: true }), check(5, 3, { isAuto: true }), check(1, 0, { isAuto: true })];
  const own = check(8, 0);
  assert.ok([green, red, grey].every(isCurrent) && isReusable(own));
  assert.doesNotMatch(buildMark(own, "en").label, /Checked on/);
  assert.equal(buildMark(green, "en").expiresAt, Date.now() + 6 * HOUR);
  context.mock.timers.tick(7 * HOUR);
  assert.deepEqual([green, red, grey, own].map(isCurrent), [false, true, true, true]);
  assert.equal(isReusable(own), false);
  assert.match(buildMark(own, "en").label, /Checked on/);
  assert.equal(buildMark(own, "en").expiresAt, undefined);
  context.mock.timers.tick(18 * HOUR);
  assert.deepEqual([red, grey].map(isCurrent), [false, false]);
});
