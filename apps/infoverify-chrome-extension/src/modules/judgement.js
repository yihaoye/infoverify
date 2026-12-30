// ---------- Which articles concern the claim, and which clearly take a side ----------
import { withoutDates } from "./dates.js";
import { newsworthiness } from "./facts.js";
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
// `parts` take less time. An article found in the language of the text is compared in that
// language, which the model reads as well: a translation of both would garble the names twice.
export async function matchParts(claim, items, signal, parts = MAX_CLAIM_PARTS) {
  const pairs = items.flatMap((item, index) =>
    claimParts(claim.text, claim.isList, parts).map(({ part, statement }) =>
      ({ index, part, statement, pair: item.own ? [claim.originalOf(part), item.own.title] : [part, item.title] })));
  if (pairs.length === 0) return [];
  const logits = await scorePairs("relevance", pairs.map(({ pair }) => pair), signal);
  const matches = items.map(() => ({ score: -Infinity, part: "", statement: "" }));
  pairs.forEach(({ index, part, statement }, i) => {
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
  const pick = (test, stance) => scored.filter(({ score }) => test(score)).map(({ item, score }) => ({ ...item, score, stance }));
  return {
    related: pick((score) => score >= threshold, "related"),
    offTopic: pick((score) => score < threshold, "irrelevant")
  };
}

// How sure the model must be before a headline counts as supporting or contradicting. Set in
// tools/claims-eval.
const SURE = 0.8;

// How close a headline must be to the text, as scored by the relevance model, to be about the
// same event. Higher than to be related, and needed to contradict it: a similar accident in
// another town has other numbers, and that denies nothing. Set in tools/headline-index on 627 headlines that contradicted 1052 checks.
export const SAME_EVENT_THRESHOLD = 2.5;

const chancesOf = (logits) => {
  const sizes = logits.map((logit) => Math.exp(logit - Math.max(...logits)));
  const total = sizes.reduce((sum, size) => sum + size, 0);
  return sizes.map((size) => size / total);
};

// `forward`: whether the text follows from the headline. `back`: whether the headline follows
// from the text. A headline is shorter than the text, so it supports the text as well when it
// only says a part of the same. The second is only asked when the first decides nothing.
function stanceOf(forward) {
  const [entailed, , contradicted] = chancesOf(forward);
  if (contradicted > SURE) return "contradict";
  return entailed > SURE ? "support" : "";
}

const isPartOf = (back) => chancesOf(back)[0] > SURE;

// A headline reports one thing, so it never says all that a list of statements says. Each
// item is therefore compared with its `statement`, the one that matches it best, or with
// the whole claim when it has none. Measured in tools/stance-eval/README.md.
// A headline that was translated may support a text but not contradict it: a name translated in
// two ways reads like a contradiction, never like support. Measured in tools/claims-eval.
export async function labelStances(claim, items, signal) {
  const pairs = items.map((item) => [item.title, item.statement || claim.text]);
  // Headlines of the day do not name the day, so to the model a claim with its date says more
  // than they do.
  const forward = await scorePairs("stance", pairs.map(([title, text], index) => [title, items[index].inPeriod ? withoutDates(text) : text]), signal);
  const stances = forward.map(stanceOf);
  const undecided = pairs.filter((_, index) => !stances[index]);
  const back = undecided.length > 0 ? await scorePairs("stance", undecided.map((pair) => pair.toReversed()), signal) : [];
  return items.map((item, index) => {
    const stance = stances[index] || (isPartOf(back.shift()) ? "support" : "related");
    return { ...item, stance: stance === "contradict" && (item.own || item.score < SAME_EVENT_THRESHOLD) ? "related" : stance };
  });
}
