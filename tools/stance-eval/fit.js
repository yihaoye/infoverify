// The threshold is fitted on dataset.json only and scored on dataset-news.json, so
// no example is used for both.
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
