// ---------- What Wikipedia says about the claim ----------
// It covers what the news does not: events from before news was online, and general
// knowledge. The closest sentence is one more article about the claim, compared and counted
// like the news. Measured in tools/old-events.
import { withoutDates } from "./dates.js";
import { tellingParts, isLongText } from "./facts.js";
import { editionsOf } from "./google_news.js";
import { keyWords, longestWords, splitSentences } from "./keywords.js";
import { translateText } from "./language.js";
import { isModelReady, scorePairs } from "./local_models.js";
import { reportError } from "./logging.js";
import { WIKIPEDIA_THRESHOLD } from "./weights.js";

// All languages are one source: articles are often translations of each other.
const DOMAIN = "wikipedia.org";
const siteOf = (language) => `https://${language}.${DOMAIN}`;

export const isWikipedia = ({ domain }) => domain === DOMAIN;
const MAX_ARTICLES = 3;
// The model takes time for each, so only those that share the most words with the claim.
const MAX_SENTENCES = 15;
// It has to fit on the card.
const MAX_SENTENCE_CHARS = 400;
// The news is what a check is about; it does not wait longer for this.
const MAX_MS = 10_000;

async function ask(language, path, params, signal) {
  const response = await fetch(`${siteOf(language)}/w/${path}?${new URLSearchParams(params)}`, { signal, credentials: "omit", referrerPolicy: "no-referrer" });
  if (!response.ok) throw new Error(`Wikipedia HTTP ${response.status}`);
  return response.json();
}

async function findArticles(language, query, signal) {
  const { pages = [] } = await ask(language, "rest.php/v1/search/page", { q: query, limit: MAX_ARTICLES }, signal);
  return pages.map(({ title }) => title);
}

async function readArticle(language, title, signal) {
  // `origin` asks for an answer that any website may read, so no access is needed.
  const { query } = await ask(language, "api.php", { action: "query", prop: "extracts", explaintext: 1, redirects: 1, format: "json", formatversion: 2, origin: "*", titles: title }, signal);
  return query?.pages?.[0]?.extract || "";
}

// Two letters are seldom a word that says much; two characters of Chinese are.
const wordsOf = (text) => new Set([...new Intl.Segmenter(undefined, { granularity: "word" }).segment(text.toLowerCase())]
  .filter(({ isWordLike, segment }) => isWordLike && (segment.length > 2 || /[^\p{Script=Latin}\p{N}]/u.test(segment)))
  .map(({ segment }) => segment));

// Those that share the most words with the claim, wherever they are in the articles. Among
// equals the shorter one says it more directly.
function closestSentences(claim, articles) {
  const known = wordsOf(claim);
  return articles
    .flatMap(({ title, text }) => splitSentences(text).map((sentence) => ({ title, sentence })))
    // Headings have no full stop.
    .filter(({ sentence }) => sentence.length <= MAX_SENTENCE_CHARS && /[.!?。！？]["”’）)]*$/u.test(sentence))
    .map((found) => ({ ...found, shared: [...wordsOf(found.sentence)].filter((word) => known.has(word)).length }))
    .sort((left, right) => right.shared - left.shared || left.sentence.length - right.sentence.length)
    .slice(0, MAX_SENTENCES);
}

// Opens the article at the sentence. Its first five words are enough, or its first clause in
// Chinese and Japanese, and footnotes later in it would keep the browser from finding it.
const FRAGMENT = /^(?:\S+\s+){0,4}[^\s，、；]+/u;

function linkTo(language, title, sentence) {
  const start = encodeURIComponent(sentence.match(FRAGMENT)?.[0] || "").replaceAll("-", "%2D");
  return `${siteOf(language)}/wiki/${encodeURIComponent(title.replaceAll(" ", "_"))}#:~:text=${start}`;
}

// The one sentence to look up: `chosen` if the check settled on one,
// the clearest fact, or the most telling part.
export function claimToLookUp(text, facts, chosen = "") {
  if (!isLongText(text)) return text;
  return chosen || facts?.[0]?.text || tellingParts(text, Infinity, 1)[0] || "";
}

// The sentence closest to `claim`, as an article like those of google_news.js. A claim that
// was translated is looked up in the Wikipedia of its language as well, in its own words. null
// when there is none, when the model is missing, and when Wikipedia does not answer in time.
export async function findInWikipedia(claim, input, signal) {
  const [, own] = editionsOf(input);
  const original = input.originalOf(claim);
  const found = await Promise.all([findQuote("en", claim, claim, keyWords(withoutDates(claim)), signal), own && findQuote(own, claim, original, longestWords(original, own), signal)]);
  const [best] = found.filter(Boolean).sort((left, right) => right.score - left.score);
  if (!best) return null;
  // The sentence alone often does not name what it is about.
  const title = `${best.title}: ${best.sentence}`;
  const isOwn = best.language !== "en";
  return {
    title: isOwn ? await translateText(title, best.language, "en") : title,
    ...(isOwn ? { own: { title, language: best.language } } : {}),
    url: linkTo(best.language, best.title, best.sentence),
    domain: DOMAIN,
    source: "Wikipedia",
    part: claim,
    statement: claim
  };
}

// `original` is the claim in that language.
async function findQuote(language, claim, original, query, signal) {
  // A single word finds an article, but none about the claim.
  if (!query.includes(" ") || !(await isModelReady("relevance"))) return null;
  const limited = AbortSignal.any([signal, AbortSignal.timeout(MAX_MS)].filter(Boolean));
  try {
    const titles = await findArticles(language, query, limited);
    const articles = await Promise.all(titles.map(async (title) => ({ title, text: await readArticle(language, title, limited) })));
    const sentences = closestSentences(original, articles);
    const english = await Promise.all(sentences.map(({ sentence }) => translateText(sentence, language, "en")));
    const scores = await scorePairs("relevance", english.map((sentence) => [claim, sentence]), limited);
    const [best] = sentences.map((found, index) => ({ ...found, language, score: scores[index][0] })).sort((left, right) => right.score - left.score);
    return best?.score >= WIKIPEDIA_THRESHOLD ? best : null;
  } catch (err) {
    if (signal?.aborted) throw err;
    reportError("wikipedia", err);
    return null;
  }
}
