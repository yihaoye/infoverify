// The rule scores: what raises them, what lowers them, and what must not.
import test from "node:test";
import assert from "node:assert/strict";
import { findFacts } from "../apps/infoverify-chrome-extension/src/modules/facts.js";
import { scoreByRules } from "../apps/infoverify-chrome-extension/src/modules/scoring.js";
import { COVERED, DETAIL_WEIGHTS, OVERALL_WEIGHTS } from "../apps/infoverify-chrome-extension/src/modules/weights.js";

const TEXT = "Boeing fired 2,000 workers in Seattle.";
const FOUND = findFacts({ original: TEXT });
const articles = (count, more = {}) => Array.from({ length: count }, (_, index) => ({
  title: "Boeing cuts jobs", domain: `paper${index}.com`, source: `Paper ${index}`, stance: "related", retrieved_at: "Tue, 01 Dec 2026 08:00:00 GMT", ...more
}));
const rated = (level) => ({ site: { ratings: [{ level, list: "en" }] } });
const page = (level) => ({ url: "https://page.example/", ratings: level ? [{ level, list: "en" }] : [] });
const score = (items, { found = FOUND, own = page() } = {}) => scoreByRules(found, items, own);

test("the shares add up", () => {
  const sum = (values) => Math.round(values.reduce((total, value) => total + value, 0) * 100) / 100;
  assert.equal(sum(Object.values(OVERALL_WEIGHTS)), 1);
  const { vagueStep, vagueCap, opinion, roughTime, ...gains } = DETAIL_WEIGHTS;
  // An exact time takes the place of a rough one.
  assert.equal(sum(Object.values(gains).flat()), 1);
});

test("more publishers score higher, more articles of one publisher do not", () => {
  const cross = (items) => score(items).scores.cross_validation;
  assert.ok(cross([]) < cross(articles(1)));
  assert.ok(cross(articles(1)) < cross(articles(3)));
  assert.equal(cross(articles(3, { domain: "one.com" })), cross(articles(1)));
  assert.equal(cross(articles(3, { stance: "irrelevant" })), cross([]));
});

test("a denial lowers the score, and then repeated details add nothing", () => {
  const same = articles(3, { title: "Boeing fires 2,000 workers" });
  const denied = [...same, ...articles(1, { domain: "check.org", stance: "contradict" })];
  const detailsOf = (items) => score(items).details.cross_validation.find(({ id }) => id === "details").points;
  assert.ok(score(denied).scores.cross_validation < score(same).scores.cross_validation);
  assert.ok(detailsOf(same) > 0);
  assert.equal(detailsOf(denied), 0);
});

test("the reasons shown add up to the score", () => {
  const { scores, details } = score(articles(4));
  for (const rule of ["cross_validation", "detail_richness"]) {
    assert.equal(Math.round(scores[rule] * 100), details[rule].reduce((sum, { points }) => sum + points, 0));
  }
});

test("exact details score, their place, repetition and small talk do not", () => {
  const detail = (original) => score([], { found: findFacts({ original }) }).scores.detail_richness;
  const exact = "On January 15, 2025 Boeing fired 2,000 workers in Seattle because orders fell 12%.";
  const talk = "The morning was quiet and nobody hurried.";
  assert.ok(detail(exact) > detail("Some people at a company lost their jobs recently."));
  for (const text of [`${exact} ${talk}`, `${talk} ${exact}`, `${talk} ${exact} ${talk}`, `${exact} ${exact}`]) assert.equal(detail(text), detail(exact), text);
});

test("nothing is scored that cannot be judged", () => {
  const { scores, overall } = score(articles(3), { found: findFacts({ original: "보잉이 직원을 해고했다", language: "ko" }) });
  assert.equal(scores.detail_richness, null);
  assert.equal(scores.source_reputation, null);
  assert.equal(overall, scores.cross_validation);
});

test("good publishers do not make up for a bad website, bad ones lower a good one", () => {
  const reputation = (own, level, stance = "related") => score(articles(3, { ...rated(level), stance }), { own: page(own) }).scores.source_reputation;
  assert.equal(reputation("unreliable", "reliable"), 0.2);
  assert.ok(reputation("reliable", "unreliable") < 0.85);
  // Known to agree, they count.
  assert.ok(reputation("unreliable", "reliable", "support") > 0.2);
});

test("what a text says counts for more than the website it is on", () => {
  const overall = (original, level) => score([], { found: findFacts({ original }), own: page(level) }).overall;
  assert.ok(overall("On January 15, 2025 Boeing fired 2,000 workers in Seattle because orders fell 12%.", "mixed") > overall("Some workers lost their jobs.", "reliable"));
});

test("a publisher that denies the text does not lend it its reputation", () => {
  assert.equal(score(articles(2, { ...rated("reliable"), stance: "contradict" })).scores.source_reputation, null);
});


test("agreeing publishers count for less when the text hardly says anything", () => {
  const supported = articles(6, { ...rated("reliable"), stance: "support" });
  const scored = (original) => score(supported, { found: findFacts({ original }) });
  const [vague, plain, exact] = ["Boeing fired workers.", "Boeing fired workers in Seattle.", "On January 15, 2025 Boeing fired 2,000 workers in Seattle because orders fell 12%."].map(scored);
  assert.ok(vague.scores.cross_validation < plain.scores.cross_validation && plain.scores.cross_validation < exact.scores.cross_validation);
  assert.ok(exact.overall - vague.overall > 0.15, `${vague.overall} ${exact.overall}`);
  const lost = (result) => result.details.cross_validation.find(({ id }) => id === "sparse").points;
  assert.ok(lost(vague) < 0);
  assert.equal(Math.abs(lost(exact)), 0);
});

test("Wikipedia supports a text, but has no reputation as a publisher", () => {
  const wikipedia = articles(1, { domain: "en.wikipedia.org", stance: "support", ...rated("unreliable") });
  const good = articles(2, { stance: "support", ...rated("reliable") });
  const both = score([...good, ...wikipedia]);
  assert.ok(both.scores.cross_validation > score(good).scores.cross_validation);
  assert.equal(both.scores.source_reputation, score(good).scores.source_reputation);
});

test("Wikipedia alone gives a green text a score that fits, also a short one, unless someone denies it", () => {
  const [wikipedia] = articles(1, { domain: "en.wikipedia.org", stance: "support" });
  const short = { found: findFacts({ original: "Nauru has no official capital city." }) };
  assert.ok(score([wikipedia], short).overall >= COVERED.minOverall);
  assert.ok(score(articles(1, { stance: "support" }), short).overall < COVERED.minOverall);
  const denied = [wikipedia, ...articles(1, { stance: "contradict" })];
  assert.deepEqual(score(denied).scores, score(denied.map((item) => ({ ...item, domain: `${item.domain}.example` }))).scores);
});
