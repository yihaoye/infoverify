// ---------- Which articles concern the claim, and which clearly take a side ----------
import { isLongText, newsworthiness } from "./facts.js";
import { splitSentences } from "./keywords.js";
import { scorePairs } from "./local_models.js";
import { textUnits } from "./utils.js";

// Fitted on tools/stance-eval/dataset.json and checked on dataset-news.json with
// tools/stance-eval/run-extension.mjs. Refit when a model in model_files.js changes.
export const RELEVANCE_THRESHOLD = 1.558;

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

function claimParts(text, limit) {
  const parts = splitSentences(text).flatMap((sentence) =>
    textUnits(sentence) > LONG_SENTENCE_UNITS ? [sentence, ...clauseRuns(sentence)] : [sentence]);
  const unique = [...new Set(parts.map((part) => part.trim()))].filter((part) => textUnits(part) >= 3);
  if (unique.length === 0) return [text];
  return unique.sort((left, right) => newsworthiness(right) - newsworthiness(left) || right.length - left.length).slice(0, limit);
}

// One score per article: its best match with any part of the claim. Fewer `parts` take
// less time.
export async function scoreRelevance(claim, items, signal, parts = MAX_CLAIM_PARTS) {
  const pairs = items.flatMap((item, index) =>
    claimParts(claimFor(claim, item), parts).map((part) => ({ index, pair: [part, item.title] })));
  if (pairs.length === 0) return [];
  const logits = await scorePairs("relevance", pairs.map(({ pair }) => pair), signal);
  const scores = items.map(() => -Infinity);
  pairs.forEach(({ index }, i) => {
    scores[index] = Math.max(scores[index], logits[i][0]);
  });
  return scores;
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

// "related" whenever the model finds the headline neutral. Forcing a side on
// every article made about 4 in 10 "contradict" labels wrong.
function stanceFromLogits([entailment, neutral, contradiction]) {
  if (entailment > neutral && entailment > contradiction) return "support";
  if (contradiction > neutral && contradiction > entailment) return "contradict";
  return "related";
}

// Headlines that say outright that something is false. Checked without a model, so
// that a debunked rumor does not score as well as a reported event. It misses
// articles that simply report the opposite.
const DENIAL = new RegExp([
  String.raw`\b(?:fact[- ]?check\w*|debunk\w*|hoax\w*|bogus|unfounded|myths?|misinformation|disinformation|conspiracy theor\w+|falsely)\b`,
  String.raw`\b(?:(?:is|are|was|were) (?:false|not true|untrue)|false (?:claims?|rumou?rs?)|den(?:y|ies|ied))\b`,
  String.raw`\b(?:no (?:evidence|link)|no,? there (?:is|are)n[’']t)\b`,
  "辟谣|闢謠|谣言|謠言|造谣|不实|不實|虚构|虛構|假的|假消息|假新闻|假新聞|事实核查|事實查核|否认|否認|(?:没有|缺乏)(?:充分)?科学依据",
  "デマ|誤情報|偽情報|ファクトチェック|否定",
  String.raw`\b(?:bulos?|desmiente\w*|es fals[oa]|no hay (?:evidencia|pruebas))\b`
].join("|"), "iu");

// News of a denial need not use the words above: "the bank said the data was fake". A
// hoax says "is fake" too ("the Moon landing was fake"), so it only counts in a longer
// text that also says who found or stated it.
const SAYS_FALSE = new RegExp([
  String.raw`\b(?:(?:is|are|was|were) (?:all |entirely |completely )?(?:fake|fabricated|made up)|(?:did not|didn['’]t) happen)\b`,
  "(?:是|为|為|属|屬)(?:虚假|假(?:数据|數據|消息|新闻|新聞|的))|不属实|不屬實|子虚乌有|子虛烏有",
  "(?:信息|内容|說法|说法|传言|傳言|消息|数据|數據)[^，。；]{0,20}不符|不存在[^，。；]{0,15}(?:情况|情況|问题|問題|行为|行為)"
].join("|"), "iu");

const STATED_BY = /\b(?:said|says|told|stated|statement|spokes\w+|confirmed|according to)\b|声明|聲明|回应|回應|告诉|告訴|核查|核实|核實|通报|通報/iu;

const reportsDenial = (text) => DENIAL.test(text) || (isLongText(text) && SAYS_FALSE.test(text) && STATED_BY.test(text));

// Words, and pairs of neighbouring Chinese characters.
const piecesOf = (text) => new Set([...(text.toLowerCase().match(/[a-z0-9]{2,}/g) || []), ...[...text.matchAll(/(?=(\p{Script=Han}{2}))/gu)].map((match) => match[1])]);

// A news digest puts several stories in one headline: only the one closest to the
// claim can deny it.
function closestStory(title, text) {
  const stories = title.split(/[；;]/).filter((story) => story.trim());
  if (stories.length < 2) return title;
  const known = piecesOf(text);
  const shared = (story) => [...piecesOf(story)].filter((piece) => known.has(piece)).length;
  return stories.reduce((best, story) => (shared(story) > shared(best) ? story : best));
}

// A claim that is itself a denial would be supported by such headlines.
export function markDenials(claim, items) {
  const text = `${claim.original} ${claim.english}`;
  if (reportsDenial(claim.original) || reportsDenial(claim.english)) return items;
  return items.map((item) => (item.stance === "related" && DENIAL.test(closestStory(item.title, text)) ? { ...item, stance: "contradict" } : item));
}

export async function labelStances(claim, items, signal) {
  // The headline is the premise, the claim the hypothesis.
  const logits = await scorePairs("stance", items.map((item) => [item.title, claimFor(claim, item)]), signal);
  return items.map((item, index) => ({ ...item, stance: stanceFromLogits(logits[index]) }));
}
