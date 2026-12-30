// ---------- Rule-scoring weights and the limits for the colours ----------
// Every rule score is 0-1: a base plus capped bonuses, each computed as
// min(cap, count × step). The values are hand-tuned against a handful of
// claims; tools/score-check shows how real claims score after a change.

// How concrete the text is (see details.js). Exact amounts and names count most, since
// they are the hardest to invent without being caught; who did what counts least. The
// first detail of a kind is worth more than the next, so that a short text can score.
// Everything together makes 1.
export const DETAIL_WEIGHTS = {
  // Data
  amounts: [0.14, 0.07, 0.04, 0.02],
  names: [0.1, 0.06, 0.04],
  // Information
  who: 0.03,
  what: 0.03,
  exactTime: 0.1,
  roughTime: 0.06,
  where: 0.08,
  // Knowledge
  why: 0.08,
  how: 0.08,
  evidence: 0.08,
  // Wisdom
  meaning: 0.05,
  // Subtracted: per empty phrase, and when the text is mostly opinion.
  vagueStep: 0.06,
  vagueCap: 0.24,
  opinion: 0.1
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
  // Per amount, exact name or date of the text that two other publishers give too; half
  // for one publisher. Agreement on details is hard to fake.
  detailStep: 0.08,
  detailCap: 0.2,
  // Publishers can only confirm what a text says, so for a text with few details they count
  // for less: from this share for none at all, up to all of it from `enoughDetail` on, which
  // a quarter of the claims in tools/claims-eval reach.
  sparseShare: 0.5,
  enoughDetail: 0.28,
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

// Share of each rule in the overall score. Coverage counts most: a hoax can be full of
// invented details, and only the coverage shows that they are wrong. Then what the text
// itself says, and last who published it (yihao, 2026-12-29; tools/claims-eval). A rule
// without a score (sources nobody has rated) is left out and the others keep their
// proportions.
export const OVERALL_WEIGHTS = {
  cross_validation: 0.5,
  source_reputation: 0.2,
  detail_richness: 0.3
};

// Fewer publishers than this say too little for a score.
export const MIN_SCORED_PUBLISHERS = 2;

// When a checked text is marked as covered (see outcome.js). What separates reported
// events from rumors best is how many publishers write about them; the overall score
// alone does not (tools/score-check/outcomes.mjs). News with one fact changed finds the same
// articles as the real news, so a headline must also say the same as the text. Asking for two
// would lose half of the true news (tools/auto-check/README.md). The score only keeps out
// the weakest: with these weights 0.4 gives the same greens as 0.45 did when reputation
// counted for more than detail (tools/claims-eval/README.md).
export const COVERED = { minPublishers: 5, minOverall: 0.4, minSupporting: 1 };

// How close a sentence in Wikipedia must be to the text to be quoted, as scored by the
// relevance model. Higher than for headlines, because an article says many things about its
// subject that are not about the claim (tools/old-events).
export const WIKIPEDIA_THRESHOLD = 4;

// From this share of the publishers on, a text is marked as disputed. One of eight that
// denies something is often about a side of the story.
export const DISPUTED_SHARE = 1 / 3;

// What the relevance model must answer for a line to count as a byline (auto/byline.js): its
// score for the description of one, less this share of its score for news. Set on 191 lines
// and paragraphs, see tools/auto-check/README.md.
export const BYLINE_LIMITS = { min: -2.14, newsShare: 0.5 };

export function capped(count, step, cap) {
  return Math.min(cap, count * step);
}

// One reason for a score. Points are whole hundredths, so the reasons shown to
// the user add up to the score.
export function part(id, points, count = 0, items = []) {
  return { id, points: Math.round(points * 100), count, items };
}
