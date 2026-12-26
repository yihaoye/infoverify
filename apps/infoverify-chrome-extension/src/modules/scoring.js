// ---------- Deterministic rule scores (both modes) and the cloud verdict ----------
import { clamp, normalizeHostname } from "./utils.js";
import { normalizeVerdict } from "./normalize.js";
import {
  FACT_WEIGHTS as FW,
  CROSS_VALIDATION_WEIGHTS as CW,
  SITE_RATING_SCORES,
  OWN_WEBSITE_SHARE,
  VERDICT_THRESHOLDS as VT,
  OVERALL_WEIGHTS,
  capped,
  part
} from "./weights.js";
import { stanceStats, distinctDates } from "./stance.js";

// Each rule score with the reasons it is made of: { scores, details, reputation,
// overall }. A score is null for sources without a rating and for facts that could
// not be judged. `found` comes from findFacts in facts.js; `page` and the `site` of
// each article from site_rating.js.
// `modelSpecificity` (cloud mode) is the model's own 0-1 specificity judgement; when present
// it is averaged with the rules so neither one dominates.
export function buildDeterministicRuleScores(found, items, page, { modelSpecificity } = {}) {
  const reputation = judgeSources(page, items);
  const details = {
    cross_validation: explainCrossValidation(items),
    detail_richness: explainFacts(found)
  };
  const model = modelSpecificity == null || modelSpecificity === "" ? Number.NaN : Number(modelSpecificity);
  if (Number.isFinite(model)) {
    const judged = clamp(model, 0, 1);
    if (details.detail_richness) details.detail_richness.push(part("modelAverage", (judged - scoreOf(details.detail_richness)) / 2));
    else details.detail_richness = [part("modelOnly", judged)];
  }
  const scores = Object.fromEntries(Object.entries(details).map(([rule, parts]) => [rule, parts && scoreOf(parts)]));
  scores.source_reputation = reputation.score;
  return { scores, details, reputation, overall: combine(scores, reputation) };
}

function scoreOf(parts) {
  return clamp(parts.reduce((sum, { points }) => sum + points, 0) / 100, 0, 1);
}

function overallScore(scores) {
  const scored = Object.entries(OVERALL_WEIGHTS).filter(([rule]) => scores[rule] != null);
  const total = scored.reduce((sum, [, weight]) => sum + weight, 0);
  return scored.reduce((sum, [rule, weight]) => sum + scores[rule] * weight, 0) / total;
}

// Whether the text says something that can be looked up at all. Only its clearest
// fact counts: more facts, numbers or words do not raise the score, because invented
// stories have plenty of them.
function explainFacts({ facts, opinion }) {
  if (!facts) return null;
  if (facts.length === 0) return [opinion ? part("opinion", FW.opinion) : part("vague", FW.vague)];
  const value = (fact) => Object.keys(FW.fact).reduce((sum, key) => sum + (fact[key] ? FW.fact[key] : 0), 0);
  const [clearest] = [...facts].sort((left, right) => value(right) - value(left));
  return Object.entries(FW.fact).map(([key, points]) => part(key, clearest[key] ? points : 0));
}

// Independent publishers that support the claim raise the score; publishers that
// contradict it lower it. Irrelevant hits (keyword overlap only) count for
// nothing. Unlabeled ones count for less, since they may turn out to disagree.
function explainCrossValidation(items) {
  const stats = stanceStats(items);
  if (stats.support + stats.contradict + stats.unknown === 0) return [part("noEvidence", CW.noEvidence)];

  const support = capped(stats.supportDomains, CW.supportStep, CW.supportCap);
  const unknown = Math.min(capped(stats.unknownDomains, CW.unknownStep, CW.unknownCap), CW.supportCap - support);
  const days = distinctDates(stats.corroborating);
  return [
    part("base", CW.base),
    part("support", support, stats.supportDomains),
    part("related", unknown, stats.unknownDomains),
    part("days", capped(Math.max(0, days - 1), CW.dateStep, CW.dateCap), days),
    part("contradict", -capped(stats.contradictDomains, CW.contradictStep, CW.contradictCap), stats.contradictDomains)
  ];
}

const average = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

// The average when several communities rated a website, null when nobody did.
function siteScore(site) {
  return site?.ratings?.length ? average(site.ratings.map(({ level }) => SITE_RATING_SCORES[level])) : null;
}

const isSameSite = (left, right) => left === right || left.endsWith(`.${right}`) || right.endsWith(`.${left}`);

// How reputable the page's own website and the publishers found are, whatever this
// text says. How many publishers there are only matters for cross-validation.
//
// Publishers that deny the claim are left out: it must not gain from a good
// publisher debunking it. For the same reason good publishers raise nothing while it
// is unknown whether they agree (`confirmed` is false); poor ones still lower it.
function judgeSources(page, items) {
  const { corroborating, supportDomains } = stanceStats(items);
  const confirmed = supportDomains > 0;
  const counted = confirmed ? corroborating.filter((item) => item.stance === "support") : corroborating;
  const pageHost = normalizeHostname(page?.url);
  const publishers = new Map();
  for (const { domain, source, site } of counted) {
    // The page's own publisher is already counted, and two articles are one publisher.
    if (!domain || publishers.has(domain) || (pageHost && isSameSite(domain, pageHost))) continue;
    publishers.set(domain, { name: source || domain, ratings: site?.ratings || [], score: siteScore(site) });
  }
  const found = [...publishers.values()];
  const rated = found.filter(({ score }) => score != null);
  const own = siteScore(page);
  const others = rated.length ? average(rated.map(({ score }) => score)) : null;
  let score = own ?? others;
  if (own != null && others != null) {
    score = own * OWN_WEBSITE_SHARE + others * (1 - OWN_WEBSITE_SHARE);
    if (!confirmed) score = Math.min(score, own);
  }
  return { score, own, others, confirmed, page, found };
}

// Without a rated website of its own, the page is only as good as before the
// publishers were looked at, unless they are known to agree.
function combine(scores, { own, confirmed }) {
  const overall = overallScore(scores);
  return own == null && !confirmed ? Math.min(overall, overallScore({ ...scores, source_reputation: null })) : overall;
}

// The verdict and the headline score. The verdict is about the claim, so it leaves
// out how reputable the sources are; the headline score includes it.
//
// - contradicted: more independent publishers contradict than support, or the
//   model says contradicted and the rule scores agree the claim is weak.
// - supported: at least one publisher supports it, the rule scores are solid,
//   and the model does not object.
// - otherwise unclear. Thin or off-topic evidence is "unclear", never
//   "contradicted".
export function assessVerdict({ modelVerdict, ruleScores, overall, items }) {
  const evidence = overallScore({ ...ruleScores, source_reputation: null });
  const stats = stanceStats(items);
  const model = modelVerdict ? normalizeVerdict(modelVerdict) : "";

  let verdict = "unclear";
  if (stats.contradictDomains > stats.supportDomains) {
    verdict = "contradicted";
  } else if (model === "contradicted" && evidence < VT.modelContradictedBelow) {
    verdict = "contradicted";
  } else if (model !== "contradicted" && stats.supportDomains > 0 && evidence >= VT.supportedMin) {
    verdict = "supported";
  }

  const confidence = verdict === "contradicted" ? Math.min(overall, VT.contradictedCap) : overall;
  return { verdict, confidence: clamp(confidence, 0, 1) };
}
