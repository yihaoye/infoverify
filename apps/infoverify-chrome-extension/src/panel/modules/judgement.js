// ---------- Which articles concern the claim, and which clearly take a side ----------
import { scorePairs } from "./local_models.js";

// Fitted on tools/stance-eval/dataset.json and checked on dataset-news.json with
// tools/stance-eval/run-extension.mjs. Refit when a model in model_files.js changes.
export const RELEVANCE_THRESHOLD = 1.558;

// Each headline costs time in proportion to the claim's length.
const MAX_CLAIM_CHARS = 600;

// The claim in the headline's language when a translation exists: matching
// across languages is the relevance model's weak spot.
function claimFor(claim, item) {
  const text = item.language === "en" ? claim.english || claim.original : claim.original || claim.english;
  return text.slice(0, MAX_CLAIM_CHARS);
}

// A headline covers one point, so against a long text even an exact match scores
// low. Long claims are therefore also compared part by part.
const LONG_SENTENCE_UNITS = 20;
const PART_UNITS = 16;
const MAX_CLAIM_PARTS = 8;

// Words, counting two CJK characters as one.
function textUnits(text) {
  const cjk = (text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu) || []).length;
  return text.split(/\s+/).filter(Boolean).length + cjk / 2;
}

// Runs of neighbouring clauses, each as long as fits in PART_UNITS.
function clauseRuns(sentence) {
  const clauses = sentence.split(/(?<=[,;:]\s)|(?<=[，；：、])/).filter((clause) => clause.trim());
  const runs = [];
  for (let start = 0; start < clauses.length; start += 1) {
    let end = start + 1;
    let run = clauses[start];
    while (end < clauses.length && textUnits(run + clauses[end]) <= PART_UNITS) {
      run += clauses[end];
      end += 1;
    }
    runs.push(run);
    if (end >= clauses.length) break;
  }
  return runs;
}

export function claimParts(text) {
  const sentences = text.split(/(?<=[.!?]["”’)]?)\s+(?=["“‘(]?[\p{Lu}\p{N}])|(?<=[。！？])/u);
  const parts = sentences.flatMap((sentence) =>
    textUnits(sentence) > LONG_SENTENCE_UNITS ? [sentence, ...clauseRuns(sentence)] : [sentence]);
  const unique = [...new Set(parts.map((part) => part.trim()))].filter((part) => textUnits(part) >= 3);
  return unique.length > 0 ? unique.slice(0, MAX_CLAIM_PARTS) : [text];
}

// One score per article: its best match with any part of the claim.
export async function scoreRelevance(claim, items, signal) {
  const pairs = items.flatMap((item, index) =>
    claimParts(claimFor(claim, item)).map((part) => ({ index, pair: [part, item.title] })));
  if (pairs.length === 0) return [];
  const logits = await scorePairs("relevance", pairs.map(({ pair }) => pair), signal);
  const scores = items.map(() => -Infinity);
  pairs.forEach(({ index }, i) => {
    scores[index] = Math.max(scores[index], logits[i][0]);
  });
  return scores;
}

// Splits articles into `related` and `offTopic`, best match first.
export function splitByRelevance(items, scores, threshold = RELEVANCE_THRESHOLD) {
  const scored = items
    .map((item, index) => ({ item, score: scores[index] }))
    .sort((left, right) => right.score - left.score);
  const pick = (test, stance) => scored.filter(({ score }) => test(score)).map(({ item }) => ({ ...item, stance }));
  return {
    related: pick((score) => score >= threshold, "related"),
    offTopic: pick((score) => score < threshold, "irrelevant")
  };
}

// "related" whenever the model finds the headline neutral. Forcing a side on
// every article made about 4 in 10 "contradict" labels wrong.
export function stanceFromLogits([entailment, neutral, contradiction]) {
  if (entailment > neutral && entailment > contradiction) return "support";
  if (contradiction > neutral && contradiction > entailment) return "contradict";
  return "related";
}

export async function labelStances(claim, items, signal) {
  // The headline is the premise, the claim the hypothesis.
  const logits = await scorePairs("stance", items.map((item) => [item.title, claimFor(claim, item)]), signal);
  return items.map((item, index) => ({ ...item, stance: stanceFromLogits(logits[index]) }));
}
