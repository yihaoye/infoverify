// ---------- What English Wikipedia says about the claim ----------
// It covers what the news does not: events from before news was online, and general
// knowledge. The closest sentence is one more article about the claim, compared and counted
// like the news. Measured in tools/old-events.
import { withoutDates } from "./dates.js";
import { tellingParts, isLongText } from "./facts.js";
import { keyWords, splitSentences } from "./keywords.js";
import { isModelReady, scorePairs } from "./local_models.js";
import { reportError } from "./logging.js";
import { WIKIPEDIA_THRESHOLD } from "./weights.js";

const DOMAIN = "en.wikipedia.org";
const SITE = `https://${DOMAIN}`;

export const isWikipedia = ({ domain }) => domain === DOMAIN;
const MAX_ARTICLES = 3;
// The model takes time for each, so only those that share the most words with the claim.
const MAX_SENTENCES = 15;
// It has to fit on the card.
const MAX_SENTENCE_CHARS = 400;
// The news is what a check is about; it does not wait longer for this.
const MAX_MS = 10_000;

async function ask(path, params, signal) {
  const response = await fetch(`${SITE}/w/${path}?${new URLSearchParams(params)}`, { signal, credentials: "omit", referrerPolicy: "no-referrer" });
  if (!response.ok) throw new Error(`Wikipedia HTTP ${response.status}`);
  return response.json();
}

async function findArticles(query, signal) {
  const { pages = [] } = await ask("rest.php/v1/search/page", { q: query, limit: MAX_ARTICLES }, signal);
  return pages.map(({ title }) => title);
}

async function readArticle(title, signal) {
  // `origin` asks for an answer that any website may read, so no access is needed.
  const { query } = await ask("api.php", { action: "query", prop: "extracts", explaintext: 1, redirects: 1, format: "json", formatversion: 2, origin: "*", titles: title }, signal);
  return query?.pages?.[0]?.extract || "";
}

const wordsOf = (text) => new Set(text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []);

// Those that share the most words with the claim, wherever they are in the articles. Among
// equals the shorter one says it more directly.
function closestSentences(claim, articles) {
  const known = wordsOf(claim);
  return articles
    .flatMap(({ title, text }) => splitSentences(text).map((sentence) => ({ title, sentence })))
    // Headings have no full stop.
    .filter(({ sentence }) => sentence.length <= MAX_SENTENCE_CHARS && /[.!?]["”’)]*$/.test(sentence))
    .map((found) => ({ ...found, shared: [...wordsOf(found.sentence)].filter((word) => known.has(word)).length }))
    .sort((left, right) => right.shared - left.shared || left.sentence.length - right.sentence.length)
    .slice(0, MAX_SENTENCES);
}

// Opens the article at the sentence. Its first words are enough, and footnotes later in
// it would keep the browser from finding it.
const FRAGMENT_WORDS = 5;

function linkTo(title, sentence) {
  const start = encodeURIComponent(sentence.split(/\s+/).slice(0, FRAGMENT_WORDS).join(" ")).replaceAll("-", "%2D");
  return `${SITE}/wiki/${encodeURIComponent(title.replaceAll(" ", "_"))}#:~:text=${start}`;
}

// The one sentence to look up in an English text: `chosen` if the check settled on one,
// the clearest fact, or the most telling part. "" for other languages.
export function claimToLookUp(english, facts, chosen = "") {
  if (/[^\p{Script=Latin}\p{Script=Greek}\p{N}\p{P}\p{S}\s]/u.test(english)) return "";
  if (!isLongText(english)) return english;
  return chosen || facts[0]?.text || tellingParts(english, Infinity, 1)[0] || "";
}

// The sentence closest to `claim`, as an article like those of google_news.js. null when
// there is none, when the model is missing, and when Wikipedia does not answer in time.
export async function findInWikipedia(claim, signal) {
  const query = keyWords(withoutDates(claim));
  // A single word finds an article, but none about the claim.
  if (!query.includes(" ") || !(await isModelReady("relevance"))) return null;
  const limited = AbortSignal.any([signal, AbortSignal.timeout(MAX_MS)].filter(Boolean));
  try {
    const titles = await findArticles(query, limited);
    const articles = await Promise.all(titles.map(async (title) => ({ title, text: await readArticle(title, limited) })));
    const sentences = closestSentences(claim, articles);
    if (sentences.length === 0) return null;
    const scores = await scorePairs("relevance", sentences.map(({ sentence }) => [claim, sentence]), limited);
    const [best] = sentences.map((found, index) => ({ ...found, score: scores[index][0] })).sort((left, right) => right.score - left.score);
    if (best.score < WIKIPEDIA_THRESHOLD) return null;
    // The sentence alone often does not name what it is about.
    return { title: `${best.title}: ${best.sentence}`, url: linkTo(best.title, best.sentence), domain: DOMAIN, source: "Wikipedia", language: "en", part: claim, statement: claim };
  } catch (err) {
    if (signal?.aborted) throw err;
    reportError("wikipedia", err);
    return null;
  }
}
