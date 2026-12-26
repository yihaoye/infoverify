// Usage (repo root): node tools/score-check/run.mjs
// Prints the scores of real claims, to see what a change in weights.js or in the
// denial words in judgement.js does. claims.json holds the articles that passed
// the relevance filter on 2026-12-25, so results do not depend on today's news.
import { readFile } from "node:fs/promises";
import { findFacts } from "../../apps/infoverify-chrome-extension/src/modules/facts.js";
import { markDenials } from "../../apps/infoverify-chrome-extension/src/modules/judgement.js";
import { buildDeterministicRuleScores } from "../../apps/infoverify-chrome-extension/src/modules/scoring.js";
import { distinctDomains, stanceStats } from "../../apps/infoverify-chrome-extension/src/modules/stance.js";
import { MIN_SCORED_PUBLISHERS } from "../../apps/infoverify-chrome-extension/src/modules/weights.js";

import { rateSources, startRating } from "../../apps/infoverify-chrome-extension/src/modules/site_rating.js";

// Only the bundled ratings are used, so results do not depend on today's lists.
const EXTENSION = new URL("../../apps/infoverify-chrome-extension/", import.meta.url);
globalThis.chrome = { runtime: { getURL: (path) => new URL(path, EXTENSION).href } };
globalThis.fetch = async (url) => new Response(await readFile(new URL(url)));
globalThis.caches = { open: async () => ({ match: async () => Response.json({ savedAt: Date.now(), ratings: [], platforms: [] }) }) };

const claims = JSON.parse(await readFile(new URL("claims.json", import.meta.url)));
const points = (score) => (score == null ? "-" : Math.round(score * 100));
const rows = [];
for (const { set, claim, items } of claims) {
  const marked = markDenials({ original: claim, english: "" }, items.map((item) => ({ ...item, stance: "related" })));
  const { items: rated } = await rateSources(startRating(), "", marked);
  const found = findFacts({ original: claim });
  const score = (level, articles = rated) => buildDeterministicRuleScores(found, articles, { ratings: level ? [{ level }] : [] });
  const overall = (level, articles) => (distinctDomains(marked) < MIN_SCORED_PUBLISHERS ? "not scored" : points(score(level, articles).overall));
  const { scores, reputation } = score("");
  rows.push({
    set,
    claim: claim.slice(0, 40),
    articles: marked.length,
    denials: stanceStats(marked).contradict,
    // The same text on a website without a rating, a good one and a bad one.
    unrated: overall(""),
    reliable: overall("reliable"),
    unreliable: overall("unreliable"),
    // As if every article that is not a denial were known to support the text.
    supported: overall("", rated.map((item) => (item.stance === "related" ? { ...item, stance: "support" } : item))),
    cross: points(scores.cross_validation),
    publishers: points(reputation.others),
    detail: points(scores.detail_richness)
  });
}
console.table(rows);
