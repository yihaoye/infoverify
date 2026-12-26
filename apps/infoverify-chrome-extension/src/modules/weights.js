// ------ Rule-scoring weights and verdict thresholds -------
// Every rule score is 0-1: a base plus capped bonuses, each computed as
// min(cap, count × step). The values are hand-tuned against a handful of
// claims; tools/score-check shows how real claims score after a change.

// What the clearest fact of the text states. "Who did what" is enough to look it up.
export const FACT_WEIGHTS = {
  // Nothing to look up: the text is mostly opinion.
  opinion: 0.1,
  // A statement in which no person, event or figure was recognised.
  vague: 0.4,
  fact: { who: 0.4, what: 0.4, extent: 0.2 }
};

export const CROSS_VALIDATION_WEIGHTS = {
  // No support, contradiction, or unlabeled result at all.
  noEvidence: 0.12,
  base: 0.2,
  // Per independent publisher domain.
  supportStep: 0.15,
  supportCap: 0.45,
  // Related, but not known to support the claim: worth less than support, and
  // never enough for a top score. Shares supportCap with labeled support.
  unknownStep: 0.1,
  unknownCap: 0.4,
  // Per extra distinct publication day among corroborating results.
  dateStep: 0.05,
  dateCap: 0.15,
  // Subtracted per contradicting publisher domain.
  contradictStep: 0.2,
  contradictCap: 0.4
};

// Score of a website by its rating from Wikipedia's editors.
export const SITE_RATING_SCORES = {
  reliable: 0.85,
  mixed: 0.5,
  replaceable: 0.35,
  unreliable: 0.2,
  deprecated: 0.05
};

// Share of the page's own website in the source reputation; the publishers found
// share the rest. It counts more, so that good publishers writing about a text do
// not make up for the bad website it is on.
export const OWN_WEBSITE_SHARE = 2 / 3;

// Share of each rule in the overall score. Detail counts least: it says that a
// text can be checked, not that it holds up, and most claims get it all. A rule
// without a score (sources nobody has rated) is left out and the others keep their
// proportions.
export const OVERALL_WEIGHTS = {
  cross_validation: 0.6,
  source_reputation: 0.3,
  detail_richness: 0.1
};

// Fewer publishers than this say too little for a score (local mode).
export const MIN_SCORED_PUBLISHERS = 2;

export const VERDICT_THRESHOLDS = {
  // Minimum score without the source reputation for "supported" (plus at least one supporting
  // publisher and no model objection).
  supportedMin: 0.6,
  // A model "contradicted" is accepted only below this score.
  modelContradictedBelow: 0.55,
  // Headline score cap for "contradicted", so the pill and % never disagree.
  contradictedCap: 0.35
};

export function capped(count, step, cap) {
  return Math.min(cap, count * step);
}

// One reason for a score. Points are whole hundredths, so the reasons shown to
// the user add up to the score.
export function part(id, points, count = 0) {
  return { id, points: Math.round(points * 100), count };
}
