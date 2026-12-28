// ---------- Which articles concern the claim, and which clearly take a side ----------
import { withoutDates } from "./dates.js";
import { newsworthiness } from "./facts.js";
import { addsFigure } from "./figures.js";
import { splitSentences } from "./keywords.js";
import { scorePairs } from "./local_models.js";
import { textUnits } from "./utils.js";

// Fitted on tools/stance-eval/dataset.json and checked on dataset-news.json with
// tools/stance-eval/run-extension.mjs. Refit when a model in model_files.js changes.
export const RELEVANCE_THRESHOLD = 1.558;

// An article that came out in the days that the claim names needs less of a match. Set on
// tools/old-events: at 0 and above, such headlines were about the event, and for invented
// events there were none.
const PERIOD_BONUS = RELEVANCE_THRESHOLD;

// The claim in the headline's language when a translation exists: matching
// across languages is the relevance model's weak spot.
function claimFor(claim, item) {
  return item.language === "en" ? claim.english || claim.original : claim.original || claim.english;
}

// A headline covers one point, so against a long text even an exact match scores
// low. Long claims are therefore also compared part by part.
const LONG_SENTENCE_UNITS = 20;
const PART_UNITS = 16;
const MAX_CLAIM_PARTS = 8;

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

// The statements of a claim. With `isList` each line is one, taken from a long text.
// Otherwise the claim is a single one, whatever its line breaks.
const statementsOf = (text, isList) => isList ? text.split("\n").filter((line) => line.trim()) : [text];

// The parts to compare, most telling first: { part, statement }, with the statement that
// the part is from.
function claimParts(text, isList, limit) {
  const parts = statementsOf(text, isList).flatMap((statement) =>
    splitSentences(statement)
      .flatMap((sentence) => textUnits(sentence) > LONG_SENTENCE_UNITS ? [sentence, ...clauseRuns(sentence)] : [sentence])
      .map((part) => ({ part: part.trim(), statement })));
  const unique = parts.filter(({ part }, index) => textUnits(part) >= 3 && parts.findIndex((other) => other.part === part) === index);
  if (unique.length === 0) return [{ part: text, statement: text }];
  return unique.sort((left, right) => newsworthiness(right.part) - newsworthiness(left.part) || right.part.length - left.part.length).slice(0, limit);
}

// The best match of each article with any part of the claim: { score, part, statement }. Fewer
// `parts` take less time.
export async function matchParts(claim, items, signal, parts = MAX_CLAIM_PARTS) {
  const pairs = items.flatMap((item, index) =>
    claimParts(claimFor(claim, item), claim.isList, parts).map(({ part, statement }) => ({ index, statement, pair: [part, item.title] })));
  if (pairs.length === 0) return [];
  const logits = await scorePairs("relevance", pairs.map(({ pair }) => pair), signal);
  const matches = items.map(() => ({ score: -Infinity, part: "", statement: "" }));
  pairs.forEach(({ index, statement, pair: [part] }, i) => {
    const score = logits[i][0] + (items[index].inPeriod ? PERIOD_BONUS : 0);
    if (score > matches[index].score) matches[index] = { score, part, statement };
  });
  return matches;
}

export async function scoreRelevance(claim, items, signal, parts) {
  return (await matchParts(claim, items, signal, parts)).map(({ score }) => score);
}

// A long post matches few headlines directly, although several may report its event.
// The best matches are therefore compared with the headlines just missed, and a
// close match counts as related too. Short claims are left alone: they match
// directly, and this would only add other news on the same subject.
const SEED_THRESHOLD = 0.8;
const MAX_SEEDS = 3;
const SAME_STORY_THRESHOLD = 2;
// The second round compares the rest with the headlines the first one added.
const SAME_STORY_ROUNDS = 2;

export async function addSameStory(claim, items, scores, signal) {
  if (!claim.isLong) return scores;
  const result = [...scores];
  let seeds = scores
    .map((score, index) => ({ score, index }))
    .filter(({ score }) => score >= SEED_THRESHOLD)
    .sort((left, right) => right.score - left.score)
    .slice(0, MAX_SEEDS)
    .map(({ index }) => index);
  for (let round = 0; round < SAME_STORY_ROUNDS && seeds.length > 0; round += 1) {
    const pairs = items.flatMap((item, index) => result[index] >= RELEVANCE_THRESHOLD
      ? []
      : seeds.filter((seed) => seed !== index).map((seed) => ({ index, pair: [items[seed].title, item.title] })));
    const logits = await scorePairs("relevance", pairs.map(({ pair }) => pair), signal);
    const matches = pairs
      .map(({ index }, i) => ({ index, score: logits[i][0] }))
      .filter(({ score }) => score >= SAME_STORY_THRESHOLD)
      .sort((left, right) => right.score - left.score);
    // Ranked below everything that matched the claim itself.
    for (const { index } of matches) result[index] = RELEVANCE_THRESHOLD;
    seeds = [...new Set(matches.map(({ index }) => index))].slice(0, MAX_SEEDS);
  }
  return result;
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

// How sure the model must be that a headline follows from the text. It takes "acquitted" for
// "convicted" with a chance of 0.5 to 0.66 (tools/claims-eval).
const PARTIAL_SUPPORT_CHANCE = 0.65;

const entailmentChance = ([entailment, neutral, contradiction]) => 1 / (1 + Math.exp(neutral - entailment) + Math.exp(contradiction - entailment));

// "related" whenever the model finds the headline neutral. Forcing a side on
// every article made about 4 in 10 "contradict" labels wrong.
function stanceFromLogits([entailment, neutral, contradiction]) {
  if (entailment > neutral && entailment > contradiction) return "support";
  if (contradiction > neutral && contradiction > entailment) return "contradict";
  return "related";
}

// A headline reports one thing, so it never says all that a list of statements says. Each
// item is therefore compared with its `statement`, the one that matches it best, or with
// the whole claim when it has none. Measured in tools/stance-eval/README.md.
export async function labelStances(claim, items, signal) {
  const textFor = (item) => item.statement || claimFor(claim, item);
  // The headline is the premise, the claim the hypothesis. Headlines of the day do not name
  // the day, so to the model a claim with its date says more than they do.
  const hypothesis = (item) => item.inPeriod ? withoutDates(textFor(item)) : textFor(item);
  const logits = await scorePairs("stance", items.map((item) => [item.title, hypothesis(item)]), signal);
  const labeled = items.map((item, index) => ({ ...item, stance: stanceFromLogits(logits[index]) }));
  return addPartialSupport(labeled, textFor, signal);
}

// A question says nothing that a text could agree with.
const isQuestion = (title) => /[?？]\s*$/.test(title);

// A headline is shorter than the text, so a text with more details than the headline never
// follows from it. The headline also supports the text when it follows from the text: it
// then says a part of the same. The model misses changed numbers, so a headline with a
// number that the text does not have is left as it is. Measured in tools/claims-eval.
async function addPartialSupport(labeled, textFor, signal) {
  const open = labeled.filter((item) => item.stance === "related" && !isQuestion(item.title) && !addsFigure(item.title, textFor(item)));
  if (open.length === 0) return labeled;
  const logits = await scorePairs("stance", open.map((item) => [textFor(item), item.title]), signal);
  const partial = new Set(open.filter((_, index) => entailmentChance(logits[index]) > PARTIAL_SUPPORT_CHANCE));
  return labeled.map((item) => partial.has(item) ? { ...item, stance: "support" } : item);
}
