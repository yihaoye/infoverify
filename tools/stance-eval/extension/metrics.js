// Shared by the extension page and run.mjs.
export const LABELS = ["support", "contradict", "irrelevant"];

export function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length === 0 ? NaN : sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

// `rows`: [{ lang, gold, pred }]. A missing prediction counts as wrong.
export function score(rows) {
  const correct = rows.filter((row) => row.gold === row.pred).length;
  const perLabel = Object.fromEntries(LABELS.map((label) => {
    const tp = rows.filter((row) => row.gold === label && row.pred === label).length;
    const gold = rows.filter((row) => row.gold === label).length;
    const pred = rows.filter((row) => row.pred === label).length;
    return [label, {
      precision: pred ? tp / pred : 0,
      recall: gold ? tp / gold : 0,
      f1: gold + pred ? (2 * tp) / (gold + pred) : 0
    }];
  }));
  return {
    n: rows.length,
    correct,
    accuracy: correct / rows.length,
    macroF1: LABELS.reduce((sum, label) => sum + perLabel[label].f1, 0) / LABELS.length,
    // The costliest mistakes: support shown as contradict, or the reverse.
    flips: rows.filter((row) => row.pred !== row.gold && row.pred && row.pred !== "irrelevant" && row.gold !== "irrelevant").length,
    // An unrelated or neutral headline counted as evidence.
    falseEvidence: rows.filter((row) => row.gold === "irrelevant" && row.pred && row.pred !== "irrelevant").length,
    missing: rows.filter((row) => !row.pred).length,
    perLabel
  };
}
