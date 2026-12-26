// ---------- Deterministic rule scores (both modes) and the cloud verdict ----------
import { clamp } from "./utils.js";
import { normalizeVerdict } from "./normalize.js";
import {
  FACT_WEIGHTS as FW,
  CROSS_VALIDATION_WEIGHTS as CW,
  SITE_RATING_SCORES,
  VERDICT_THRESHOLDS as VT,
  OVERALL_WEIGHTS,
  capped,
  part
} from "./weights.js";
import { stanceStats, distinctDates } from "./stance.js";

// Each rule score with the reasons it is made of: { scores, details }. Both are
// null for a website without a rating and for facts that could not be judged.
// `found` comes from findFacts in facts.js, `site` from site_rating.js.
// `modelSpecificity` (cloud mode) is the model's own 0-1 specificity judgement; when present
// it is averaged with the rules so neither one dominates.
export function buildDeterministicRuleScores(found, newsBundle, site, { modelSpecificity } = {}) {
  const details = {
    cross_validation: explainCrossValidation(newsBundle),
    site_credibility: explainSite(site),
    detail_richness: explainFacts(found)
  };
  const model = modelSpecificity == null || modelSpecificity === "" ? Number.NaN : Number(modelSpecificity);
  if (Number.isFinite(model)) {
    const judged = clamp(model, 0, 1);
    if (details.detail_richness) details.detail_richness.push(part("modelAverage", (judged - scoreOf(details.detail_richness)) / 2));
    else details.detail_richness = [part("modelOnly", judged)];
  }
  const scores = Object.fromEntries(Object.entries(details).map(([rule, parts]) => [rule, parts && scoreOf(parts)]));
  return { scores, details };
}

function scoreOf(parts) {
  return clamp(parts.reduce((sum, { points }) => sum + points, 0) / 100, 0, 1);
}

export function overallScore(scores) {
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
function explainCrossValidation(newsBundle) {
  const stats = stanceStats(newsBundle?.items);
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

// How reliable the website of the page is, whatever this text says: the average
// when several communities rated it. Null when nobody did.
function explainSite(site) {
  const ratings = site?.ratings || [];
  if (ratings.length === 0) return null;
  return ratings.map(({ level, list }) => part(level, SITE_RATING_SCORES[level] / ratings.length));
}

// The verdict and the headline score. The verdict is about the claim, so it leaves
// out the website the claim was read on; the headline score includes it.
//
// - contradicted: more independent publishers contradict than support, or the
//   model says contradicted and the rule scores agree the claim is weak.
// - supported: at least one publisher supports it, the rule scores are solid,
//   and the model does not object.
// - otherwise unclear. Thin or off-topic evidence is "unclear", never
//   "contradicted".
export function assessVerdict({ modelVerdict, ruleScores, items }) {
  const credibility = overallScore(ruleScores);
  const evidence = overallScore({ ...ruleScores, site_credibility: null });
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

  const confidence = verdict === "contradicted" ? Math.min(credibility, VT.contradictedCap) : credibility;
  return { verdict, confidence: clamp(confidence, 0, 1) };
}
