// ---------- What a long text is about: the sentence to check ----------
// Rules alone cannot tell the news in a text from background with figures in it, but
// the news itself can: an event is reported by several publishers within days,
// background is not. So a few promising sentences are searched, wherever they are in
// the text, and the one that the news covers best is checked. Compared with letting a
// model write the point in tools/fact-eval.
import { focusOf, isLongText, newsworthiness, pastOf } from "./facts.js";
import { hasNews, pastPeriod } from "./dates.js";
import { countContentWords, findNames, isChinese, splitSentences } from "./keywords.js";
import { isModelReady, scorePairs } from "./local_models.js";

// Chrome's language detector is not always there. These words make up about a
// quarter of any English text and are rare in other languages.
const ENGLISH_WORDS = /\b(?:the|of|and|to|is|was|for|that|with|by|has|are|said)\b/gi;

function isEnglish(text, language) {
  if (language && language !== "unknown") return language.startsWith("en");
  return (text.match(ENGLISH_WORDS) || []).length >= text.split(/\s+/).length * 0.08;
}

// Whether this can be used: the text is long, in English or Chinese, and the model that
// tells which articles match is downloaded.
export async function canFindPoint(text, language) {
  return isLongText(text) && (isChinese(text) || isEnglish(text, language)) && await isModelReady("relevance");
}

// Each one is a search. With the three of the rules and the headline that makes ten,
// the most that PRIVACY.md allows.
const MAX_CANDIDATES = 6;
// The headline of the page already says what the text is about; fewer take less time.
const MAX_CANDIDATES_WITH_HEADLINE = 3;
const MAX_SEARCHES = 6;
// For a Chinese text the rules search in both languages, and once more for the past.
const maxChineseSearches = (isPast) => isPast ? 3 : 4;
const NEWS_QUESTION = "What happened this week?";
const QUESTION_WEIGHT = 0.5;
// "This week brought a new turn" is recent but says nothing. One point less for each
// missing word.
const MIN_CONTENT_WORDS = 4;
// "Guitar Center is where I bought my first guitar": nothing the news would report.
const PERSONAL = /\b(?:I|me|[Mm]y|mine|[Ww]e|us|[Oo]ur|[Yy]ou|[Yy]our)\b(?!\.)/;

// Who or what is meant is only said earlier.
const REFERS_BACK = /^(?:(?:but|and|then|now|on \w+|by \w+|in \w+),? )?(?:its?|he|his|she|her|they|their|the (?:company|court|firm|agency|bank|group|drug|deal|airline))\b|\b(?:it|him|them)\b/i;
// A name is usually said at most this many sentences before "he" or "it".
const SENTENCES_BEFORE = 2;

// "It has confirmed the breach" finds nothing on its own, so the name is put in front.
// `names` has those of the whole text, most frequent first; one that was just
// mentioned goes before the others.
function withSubject(sentence, before, names) {
  if (isChinese(sentence)) return sentence;
  if (findNames(`x ${sentence}`).length > 0 && !REFERS_BACK.test(sentence)) return sentence;
  const others = names.filter((name) => !sentence.includes(name));
  const name = others.find((other) => before.includes(other)) || others[0];
  return name ? `${name}: ${sentence}` : sentence;
}

// The first ones whose searches are not too many: a sentence with an old date is also
// searched in that time.
function withinSearches(candidates, max) {
  let searches = 0;
  return candidates.filter(({ period }) => (searches += period ? 2 : 1) <= max);
}

// The sentences that look most like the news, best first: { text, sentence, score, period }.
// `sentence` is `text` as it stands in the text, without an added name. `period` is the
// time to search in when the text is about the past, or null.
export async function findCandidates(text, hasHeadline, signal) {
  const sentences = splitSentences(text);
  const isPast = Boolean(pastOf(text));
  const periodOf = (sentence) => {
    const period = isPast ? pastPeriod(sentence) : null;
    return hasNews(period) ? period : null;
  };
  const names = findNames(text);
  const focus = focusOf(text, "");
  const answers = await scorePairs("relevance", sentences.map((sentence) => [NEWS_QUESTION, sentence]), signal);
  const candidates = sentences
    .map((sentence, index) => ({
      sentence,
      text: withSubject(sentence, sentences.slice(Math.max(0, index - SENTENCES_BEFORE), index).join(" "), names),
      period: periodOf(sentence),
      score: newsworthiness(sentence, new Date(), isPast) + QUESTION_WEIGHT * answers[index][0] + focus(sentence)
        - (PERSONAL.test(sentence) ? 1 : 0) - Math.max(0, MIN_CONTENT_WORDS - countContentWords(sentence))
    }))
    .sort((left, right) => right.score - left.score);
  if (isChinese(text)) return withinSearches(candidates, maxChineseSearches(isPast));
  return withinSearches(candidates.slice(0, hasHeadline ? MAX_CANDIDATES_WITH_HEADLINE : MAX_CANDIDATES), MAX_SEARCHES);
}

const COVERAGE_WEIGHT = 1.5;
const SAME_TIME_MS = 7 * 24 * 60 * 60 * 1000;

// The most publishers with an article in the same seven days.
function countPublishers(articles) {
  const dated = articles.map(({ domain, retrieved_at: date }) => ({ domain, time: Date.parse(date) }));
  return Math.max(0, ...dated.map(({ time: from }) =>
    new Set(dated.filter(({ time }) => time >= from && time <= from + SAME_TIME_MS).map(({ domain }) => domain)).size));
}

// `candidates` with the `articles` that match each. Returns the best one, and another
// one when it led to the same articles.
export function choosePoints(candidates) {
  const [best, ...others] = candidates
    .map((candidate) => ({ ...candidate, publishers: countPublishers(candidate.articles) }))
    .map((candidate) => ({ ...candidate, rank: candidate.score + COVERAGE_WEIGHT * Math.log2(1 + candidate.publishers) }))
    .sort((left, right) => right.rank - left.rank);
  if (!best) return [];
  const found = new Set(best.articles.map(({ url }) => url));
  const second = others.find(({ publishers, articles }) => publishers >= 2 && articles.some(({ url }) => found.has(url)));
  return second ? [best, second] : [best];
}
