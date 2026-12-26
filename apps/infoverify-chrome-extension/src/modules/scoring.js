// ---------- Deterministic rule scores (both modes) and the cloud verdict ----------
import { clamp, getAnalysisText } from "./utils.js";
import { normalizeVerdict } from "./normalize.js";
import {
  SPECIFICITY_WEIGHTS as SW,
  CROSS_VALIDATION_WEIGHTS as CW,
  SITE_RATING_SCORES,
  VERDICT_THRESHOLDS as VT,
  OVERALL_WEIGHTS,
  capped,
  part
} from "./weights.js";
import { stanceStats, distinctDates } from "./stance.js";

// Each rule score with the reasons it is made of: { scores, details }. Both are
// null for a website without a rating. `site` comes from site_rating.js.
// `modelSpecificity` (cloud mode) is the model's own 0-1 specificity judgement; when present
// it is averaged with the regex heuristic so neither one dominates.
export function buildDeterministicRuleScores(input, newsBundle, site, { modelSpecificity } = {}) {
  const details = {
    cross_validation: explainCrossValidation(newsBundle),
    site_credibility: explainSite(site),
    detail_richness: explainSpecificity(input)
  };
  const model = modelSpecificity == null || modelSpecificity === "" ? Number.NaN : Number(modelSpecificity);
  if (Number.isFinite(model)) {
    details.detail_richness.push(part("modelAverage", (clamp(model, 0, 1) - scoreOf(details.detail_richness)) / 2));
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

function explainSpecificity(input) {
  const text = getAnalysisText(input) || String(input?.selectionText || "");
  const normalized = String(text || "");
  // CJK text has no spaces between words (cloud mode sends it untranslated),
  // so count roughly one word per two ideographs / kana / hangul characters.
  const cjkChars = (normalized.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu) || []).length;
  const words = normalized.split(/\s+/).filter(Boolean).length + cjkChars / 2;
  const numbers = (normalized.match(/\b\d+(?:\.\d+)?%?\b/g) || []).length;
  const dates = (normalized.match(/(?:\d{4}[/-]\d{1,2}[/-]\d{1,2})|(?:\d{4}年\d{1,2}月\d{1,2}日)|(?:\d{1,2}\/\d{1,2}\/\d{4})/g) || []).length;
  const hasSpecificMarkers = /(?:%|\$|\b[A-Z]{2,5}(?:\.[A-Z]{1,2})?\b)/.test(normalized);
  return [
    part("base", SW.base),
    part("length", Math.min(SW.wordsCap, words / SW.wordsDivisor)),
    part("numbers", capped(numbers, SW.numberStep, SW.numberCap), numbers),
    part("fullDates", capped(dates, SW.dateStep, SW.dateCap), dates),
    part("markers", hasSpecificMarkers ? SW.markerBonus : 0)
  ];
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
