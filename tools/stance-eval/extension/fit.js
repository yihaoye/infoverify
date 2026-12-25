// Thresholds are fitted on dataset.json only and scored on dataset-news.json,
// so no example is used for both.
const isRelevant = (row) => row.gold !== "irrelevant";

// Lowest relevance score that counts as relevant, maximizing balanced accuracy.
export function fitRelevance(rows) {
  const relevant = rows.filter(isRelevant);
  const other = rows.filter((row) => !isRelevant(row));
  let best = { value: -Infinity, threshold: 0 };
  for (const { relevance: threshold } of rows) {
    const value = relevant.filter((row) => row.relevance >= threshold).length / relevant.length +
      other.filter((row) => row.relevance < threshold).length / other.length;
    if (value > best.value) best = { value, threshold };
  }
  return best.threshold;
}

// `scores` are [support, contradict, irrelevant] logits. Returns the offsets for
// the first two that maximize accuracy; small models are strongly biased.
export function fitOffsets(rows) {
  let best = { value: -1, offsets: [0, 0] };
  for (let support = -8; support <= 8; support += 0.5) {
    for (let contradict = -8; contradict <= 8; contradict += 0.5) {
      const offsets = [support, contradict];
      const value = rows.filter((row) => pick(row.scores, offsets) === row.gold).length;
      if (value > best.value) best = { value, offsets };
    }
  }
  return best.offsets;
}

// Offset that best separates support from contradict among relevant rows.
export function fitPolarity(rows) {
  const relevant = rows.filter(isRelevant);
  let best = { value: -1, offset: 0 };
  for (let offset = -6; offset <= 6; offset += 0.25) {
    const value = relevant.filter((row) => polarity(row.scores, offset) === row.gold).length;
    if (value > best.value) best = { value, offset };
  }
  return best.offset;
}

export function polarity(scores, offset) {
  return scores[0] + offset >= scores[1] ? "support" : "contradict";
}

export function pick(scores, [support, contradict]) {
  const values = [scores[0] + support, scores[1] + contradict, scores[2]];
  return ["support", "contradict", "irrelevant"][values.indexOf(Math.max(...values))];
}
