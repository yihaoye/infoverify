// Usage (repo root): node tools/score-check/run.mjs
// Prints the scores of real claims, to see what a change in weights.js or in the
// denial words in judgement.js does. claims.json holds the articles that passed
// the relevance filter on 2026-12-25, so results do not depend on today's news.
import { readFile } from "node:fs/promises";
import { findFacts } from "../../apps/infoverify-chrome-extension/src/modules/facts.js";
import { markDenials } from "../../apps/infoverify-chrome-extension/src/modules/judgement.js";
import { buildDeterministicRuleScores, overallScore } from "../../apps/infoverify-chrome-extension/src/modules/scoring.js";
import { distinctDomains, stanceStats } from "../../apps/infoverify-chrome-extension/src/modules/stance.js";
import { MIN_SCORED_PUBLISHERS } from "../../apps/infoverify-chrome-extension/src/modules/weights.js";

const claims = JSON.parse(await readFile(new URL("claims.json", import.meta.url)));
const points = (score) => Math.round(score * 100);
console.table(claims.map(({ set, claim, items }) => {
  const marked = markDenials({ original: claim, english: "" }, items.map((item) => ({ ...item, stance: "related" })));
  const found = findFacts({ original: claim });
  const overall = (level) => {
    if (distinctDomains(marked) < MIN_SCORED_PUBLISHERS) return "not scored";
    return points(overallScore(buildDeterministicRuleScores(found, { items: marked }, { ratings: level ? [{ level }] : [] }).scores));
  };
  const { scores } = buildDeterministicRuleScores(found, { items: marked }, null);
  return {
    set,
    claim: claim.slice(0, 48),
    articles: marked.length,
    denials: stanceStats(marked).contradict,
    // The same text on a website without a rating, a good one and a bad one.
    unrated: overall(""),
    reliable: overall("reliable"),
    unreliable: overall("unreliable"),
    cross: points(scores.cross_validation),
    detail: points(scores.detail_richness)
  };
}));
