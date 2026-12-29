// ---------- Statements in a text that can be checked, as opposed to opinions ----------
// They are what gets searched. Rules, not a model: they take no time and no download. Compared with models in tools/fact-eval.
import { findNames, splitSentences } from "./keywords.js";
import { pastPeriod } from "./dates.js";
import { findDetails } from "./details.js";
import { textUnits } from "./utils.js";

// Something that happened or was done, or an outcome that can be looked up.
const EVENT = new RegExp([
  String.raw`\b(?:announc|admit|indict|collaps|block(?:ed|s|ing)\b|shut(?:s|ting)?\b|strikes?\b|quit(?:s)?\b|step(?:s|ped|ping) down|launch|releas|unveil|su(?:ed|es|ing)\b|fin(?:ed|es)\b|acquir|merge[rd]|resign|appoint|elect(?:ed|s|ion)\b|arrest|charg(?:ed|es)\b|convict|sentenc|bann(?:ed|ing)\b|bans?\b|recall|layoff|la(?:id|ys|ying) off|fir(?:ed|es)\b|die[ds]?\b|kill|injur|crash|explo[ds]|erupt|struck|hit(?:s)?\b|earthquake|won\b|wins?\b|lost\b|defeat|beat(?:s)?\b|overtak|surpass|exceed|boom|surg(?:ed|es|ing)\b|soar|plung|slump|doubl(?:ed|es)\b|tripl(?:ed|es)\b|expand|reject|approv|cancel|delay|postpon|suspend|clos(?:ed|es|ing)\b|open(?:ed|s)\b|rais(?:ed|es|ing)\b|cut(?:s|ting)?\b|ris(?:es|en|ing)\b|rose\b|f[ae]ll(?:s|en)?\b|drop(?:s|ped)\b|grew\b|declin|increas|decreas|sold\b|sell(?:s|ing)\b|bought\b|buys?\b|paid\b|pay(?:s|ing)\b|sign(?:ed|s)\b|agree[ds]\b|ended\b|start(?:ed|s)\b|join(?:ed|s)\b|left\b|return(?:ed|s)\b|report(?:ed|s)\b|confirm|den(?:ied|ies)\b|warn(?:ed|s)\b|found\b|discover|caus(?:e[ds]?|ing)\b|lawsuits?\b|caught fire|evacuat|stole\b|leak|hack|breach|investigat|extend|introduc|reduc|prohibit|negotiat|registr|invest(?:ed|s|ing)\b|clear(?:ed|s)\b|resum|replac|prevent(?:s|ed)\b|spread|train(?:ed|s)\b|turned\b|put\b|slowed\b|failed\b|became\b|becom(?:es|ing)\b)`
].join("|"), "iu");

// A judgement, a feeling, advice, or talk about oneself.
const OPINION = new RegExp([
  String.raw`\b(?:I|I['’](?:m|d|ve|ll)|me|my|mine|we|our|you|your|yours|let['’]s)\b`,
  String.raw`\b(?:should|shouldn['’]t|ought|hope|wish|feel|seems?|maybe|perhaps|probably|obviously|clearly|frankly|honestly|everybody knows|everyone knows|no[- ]brainer|big deal|good luck|good news|bad news|ashamed|ridiculous|terrible|awful|amazing|brilliant|beautiful|wonderful|best|worst|great|stupid|evil|hypocrites?|sad|pity|quite|reasonable|easier|hard to)\b`
].join("|"), "u");

const HYPOTHETICAL = /\b(?:if|would|could|might|imagine|suppose)\b/iu;
const QUESTION = /\?\s*["”’]?$|\b(?:who|why) (?:would|does|do|is|are)\b/iu;

const FIGURE = /\d|\b(?:hundreds|thousands|millions|billions|dozens|a (?:third|quarter)|half)\b/iu;
const DATE = /\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\b(?:19|20)\d{2}\b|\b(?:yesterday|today|last (?:week|month|year)|this (?:week|month|year)|january|february|march|april|june|july|august|september|october|november|december)\b/iu;

const namesSomeone = (text) => findNames(`x ${text}`).length > 0;

function describe(text) {
  const figure = FIGURE.test(text);
  const event = EVENT.test(text);
  const named = namesSomeone(text);
  const dated = DATE.test(text);
  let score = (event ? 1.5 : 0) + (named ? 1 : 0) + (figure ? 1 : 0) + (dated ? 0.5 : 0);
  if (OPINION.test(text)) score -= 1.5;
  if (HYPOTHETICAL.test(text)) score -= 0.75;
  if (QUESTION.test(text)) score -= 2;
  return { text, score, who: named, what: event || figure, extent: figure || dated };
}

// News says "on Thursday" and "is recalling"; background says "in 1996" and "every
// year". Counts the more, the less a text says at its start what it is about.
const RECENT = /\b(?:today|yesterday|tonight|this (?:week|weekend|month|morning)|last (?:night|week)|(?:on )?(?:mon|tues|wednes|thurs|fri|satur|sun)day|now|just)\b/i;
const UNDER_WAY = /\b(?:is|are) (?:\w+ )?\w+ing\b|\bhas \w+ed\b|\bwill\b/;
const LONG_AGO = /\b(?:decades?|for (?:years|more than|almost)|every year|a year)\b/i;

const YEAR = /\b(?:1[5-9]|20)\d\d(?=s?\b)/g;
// In January, news from December still carries the old year.
const NEWS_MONTHS = 2;
// "An adviser said that Google should pay" reports an opinion, which is a fact.
const REPORTED = /\b(?:said|says|told \w+|ruled|decided|warned|announced|argued) that\b/i;
const FIRST_PERSON = /\b(?:I|me|my|we|our)\b/;

function isLongAgo(sentence, now) {
  const oldest = new Date(now.getFullYear(), now.getMonth() - NEWS_MONTHS).getFullYear();
  return LONG_AGO.test(sentence) || (sentence.match(YEAR) || []).some((year) => Number(year) < oldest);
}

// How much an English sentence looks like the news in a text. In a text about the past
// (`isPast`) an old date is part of the event, not a sign of background.
export function newsworthiness(sentence, now = new Date(), isPast = false) {
  const reported = REPORTED.test(sentence) && !FIRST_PERSON.test(sentence) && OPINION.test(sentence);
  return describe(sentence).score + (reported ? 1.5 : 0) + (RECENT.test(sentence) ? 1.5 : 0) + (UNDER_WAY.test(sentence) ? 0.5 : 0) - (!isPast && isLongAgo(sentence, now) ? 1.5 : 0);
}

// Below this a statement counts as an opinion. Checked in tools/fact-eval.
const MIN_SCORE = 1.5;
const MAX_FACTS = 3;
// One search works best with about one clause or two.
const MAX_WORDS = 18;
// The first clause with a name usually says who the sentence is about.
const SUBJECT_BONUS = 1;

// Clauses that only say where something was heard.
const ATTRIBUTION = /^(?:according to|as reported by)(?![^,]*:.)/iu;
const REPORTED_THAT = /^.*?\b(?:says?|said|told \w+|shows?|showed|found|announced|reports?|reported|believes?|claims?|claimed) that\s+/i;
const LEADING_LINK = /^(?:and|but|with|while|which|that|so)\s+(?:that\s+)?/i;

const fitsSearch = (text) => text.split(/\s+/).length <= MAX_WORDS;

// The run of neighbouring clauses that is most worth checking, without the
// "according to people familiar with the matter" around it.
function bestPart(sentence) {
  const all = sentence.split(/(?<=[,;:]\s)(?!\d{4}\b)/u).filter((clause) => clause.trim());
  const best = bestRun(all, (clause) => ATTRIBUTION.test(clause.trim()));
  // With nothing else to check, that someone said it is the fact.
  return best?.score >= MIN_SCORE ? best : bestRun(all, () => false);
}

function bestRun(clauses, skip) {
  const subject = clauses.findIndex((clause) => !skip(clause) && namesSomeone(clause));
  let best = null;
  for (let start = 0; start < clauses.length; start += 1) {
    for (let end = start + 1; end <= clauses.length; end += 1) {
      if (skip(clauses[end - 1])) break;
      const text = clauses.slice(start, end).join("").trim().replace(/[\s,;:.]+$/u, "").replace(LEADING_LINK, "");
      if (end > start + 1 && !fitsSearch(text)) break;
      const inner = describe(text.replace(REPORTED_THAT, ""));
      const part = inner.score >= MIN_SCORE ? inner : describe(text);
      const rank = part.score + (start <= subject && subject < end ? SUBJECT_BONUS : 0);
      if (!best || rank > best.rank) best = { ...part, rank };
    }
  }
  return best;
}

// Up to three statements that a stranger could look up, clearest first.
export function extractFacts(text) {
  const normalized = String(text || "").normalize("NFC");
  return splitSentences(normalized)
    .map((sentence) => bestPart(sentence))
    .filter((part) => part && part.score >= MIN_SCORE)
    // Among equals the clearest name wins, not the first in the text.
    .sort((left, right) => right.rank - left.rank || nameStrength(right.text) - nameStrength(left.text))
    .slice(0, MAX_FACTS)
    .map(({ text: fact, who, what, extent }) => ({ text: fact, who, what, extent }));
}

// ---------- Shortening a text in which no fact was recognised ----------
// The parts that say the most, wherever they are: a name, a number or a date still
// gives away what a text is about. See CLAUDE.md on why the start will not do.

// How clearly a text names something: "BMW" and "Jensen Huang" more than a single capital.
function nameStrength(text) {
  const names = findNames(text);
  // "Local Council" at the start need not be a full name.
  const isClear = (name) => /\p{Lu}{2}|\p{Ll}\p{Lu}/u.test(name) || /\s/.test(name) && !(text.startsWith(name) && name.split(" ").length === 2);
  if (names.some(isClear)) return 1;
  return names.length > 0 ? 0.5 : 0;
}

// The word lists found nothing, so a clear name counts for more than they do. It replaces the
// names of describe(), which takes any capital at the start for one.
function telling(text) {
  const { score, who } = describe(text);
  return score - (who ? 1 : 0) + 4 * nameStrength(text);
}

const startsClause = (text, index) => index === 0 || /[\s\p{P}]/u.test(text[index - 1]) && /[\p{P}\n]\s*$/u.test(text.slice(0, index));

// Stretches of up to `maxChars`, each from the start of a clause, or from any word
// of a clause that is longer than that.
function stretches(sentence, maxChars) {
  if (sentence.length <= maxChars) return [sentence];
  const words = [...new Intl.Segmenter(undefined, { granularity: "word" }).segment(sentence)];
  const clauseStarts = words.filter(({ index }) => startsClause(sentence, index)).map(({ index }) => index);
  const isLongClause = (index) => {
    const start = clauseStarts.findLast((clauseStart) => clauseStart <= index);
    return (clauseStarts.find((clauseStart) => clauseStart > index) ?? sentence.length) - start > maxChars;
  };
  return words
    .filter(({ index, isWordLike }) => isWordLike && (clauseStarts.includes(index) || isLongClause(index)))
    .map(({ index }) => {
      const end = words.filter((word) => word.index + word.segment.length <= index + maxChars).at(-1);
      // A single word can be longer than the limit.
      return sentence.slice(index, end?.index >= index ? end.index + end.segment.length : index + maxChars);
    })
    // Not the last word or two of a long clause.
    .filter((part, position) => position === 0 || part.length * 2 >= maxChars);
}

// The `count` most telling stretches from different sentences, best first. Small talk
// next to a better one is left out.
export function tellingParts(text, maxChars, count) {
  const best = (sentence) => stretches(sentence, maxChars)
    .map((part) => ({ part: part.trim(), score: telling(part.trim()) }))
    // Among equals the longest says the most.
    .sort((left, right) => right.score - left.score || right.part.length - left.part.length)[0].part;
  return [...new Set(splitSentences(text))]
    .map((sentence) => ({ sentence, score: telling(sentence) }))
    // Among equals the longest says the most; the first would again be the start.
    .sort((left, right) => right.score - left.score || right.sentence.length - left.sentence.length)
    .filter(({ score }, index, sorted) => index === 0 || sorted[0].score <= 0 || score * 2 >= sorted[0].score)
    .slice(0, count)
    .map(({ sentence }) => best(sentence));
}

// As many of the most telling sentences as fit, in their own order.
export function shorten(text, maxChars) {
  if (text.length <= maxChars) return text;
  // Only a sentence longer than the limit is cut.
  const sentences = splitSentences(text).flatMap((sentence) => tellingParts(sentence, maxChars, 1));
  const kept = new Set();
  let length = 0;
  for (const [index] of sentences.map((sentence, index) => [index, telling(sentence)]).sort((left, right) => right[1] - left[1])) {
    if (length + sentences[index].length > maxChars) continue;
    kept.add(index);
    length += sentences[index].length + 1;
  }
  return sentences.filter((_, index) => kept.has(index)).join("\n");
}

// Judgements, wishes and questions make up at least half of the sentences.
function isMostlyOpinion(text) {
  const sentences = splitSentences(text);
  const opinions = sentences.filter((sentence) => OPINION.test(sentence) || QUESTION.test(sentence));
  return opinions.length * 2 >= sentences.length;
}

// - `facts`: the statements that can be looked up.
// - `details`: how concrete the text is.
// - `opinion`: there is nothing to look up. A plain statement in which no fact was
//   recognised ("The Earth is flat") is not called an opinion.
// `text` is in English, translated if need be. All null for one that is not.
export function findFacts(text, isEnglish = true) {
  if (!isEnglish) return { facts: null, details: null, opinion: false };
  const facts = extractFacts(text);
  return { facts, details: findDetails(text), opinion: facts.length === 0 && isMostlyOpinion(text) };
}

// A text up to this many words is a claim already.
const SHORT_TEXT_UNITS = 20;
export const isLongText = (text) => textUnits(text) > SHORT_TEXT_UNITS;

// The time in the past that a whole text is about, or null. In a long one a year alone is
// in the background of news as often as in a text about the past.
export function pastOf(text) {
  const period = pastPeriod(text);
  return isLongText(text) && period?.exactness === 0 ? null : period;
}

// Each headline costs time in proportion to the length of what it is compared with.
const MAX_COMPARED_CHARS = 600;

// What a long text is compared with: its facts, one per line, or its most telling
// sentences when no fact was recognised.
export function focusOnFacts(text, facts) {
  if (!isLongText(text)) return text;
  return facts?.length > 0 ? facts.map((fact) => fact.text).join("\n") : shorten(text, MAX_COMPARED_CHARS);
}
