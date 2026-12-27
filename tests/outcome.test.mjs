import test from "node:test";
import assert from "node:assert/strict";
import { outcomeOf } from "../apps/infoverify-chrome-extension/src/modules/outcome.js";

const local = (coverage, overall_score = 0.6, evidence = []) =>
  outcomeOf({ mode: "local", evidence, coverage: { filtered: true, reason: "", denyingPublishers: 0, ...coverage }, overall_score });

test("green needs many publishers and a fair score", () => {
  assert.equal(local({ publishers: 5 }), "covered");
  assert.equal(local({ publishers: 4 }), "unclear");
  assert.equal(local({ publishers: 5 }, 0.3), "unclear");
  assert.equal(local({ publishers: 5 }, null), "unclear");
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
