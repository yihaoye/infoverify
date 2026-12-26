// ---------- News item stance labels and per-stance statistics ----------
import { countDistinctValues, formatDateOnly, UNKNOWN_DATE } from "./utils.js";

// News item stance toward the claim. "unknown" covers everything no
// model took a side on: local mode's related articles and unlabeled cloud sources.
// It is only a weak signal.
export const STANCES = ["support", "contradict", "irrelevant"];

// Contradicting evidence first (most decision-relevant), off-topic hits last.
const STANCE_ORDER = { contradict: 0, support: 1, unknown: 2, related: 2, irrelevant: 3 };

export function sortByStance(items) {
  return [...items].sort((left, right) => (STANCE_ORDER[left.stance] ?? 2) - (STANCE_ORDER[right.stance] ?? 2));
}

function itemStance(item) {
  return STANCES.includes(item?.stance) ? item.stance : "unknown";
}

export function distinctDomains(items) {
  return countDistinctValues(items.map((item) => item.domain).filter(Boolean));
}

export function distinctDates(items) {
  return countDistinctValues(items.map((item) => formatDateOnly(item.retrieved_at)).filter((value) => value && value !== UNKNOWN_DATE));
}

export function stanceStats(items) {
  const list = Array.isArray(items) ? items : [];
  const by = (stance) => list.filter((item) => itemStance(item) === stance);
  const support = by("support");
  const contradict = by("contradict");
  const unknown = by("unknown");
  return {
    support: support.length,
    contradict: contradict.length,
    irrelevant: by("irrelevant").length,
    unknown: unknown.length,
    supportDomains: distinctDomains(support),
    contradictDomains: distinctDomains(contradict),
    unknownDomains: distinctDomains(unknown),
    // Items that could corroborate the claim: labeled support, or unlabeled.
    corroborating: [...support, ...unknown]
  };
}
