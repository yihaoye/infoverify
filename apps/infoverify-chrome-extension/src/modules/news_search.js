// ---------- What is searched for in the news, and which articles are kept ----------
import { newsCacheTtlMs } from "./constants.js";
import { reportError } from "./logging.js";
import { hasNews, isWithin, pastPeriod, recentDay, searchLimit, withoutDates } from "./dates.js";
import { isLongText, pastOf, tellingParts } from "./facts.js";
import { MAX_ENGLISH_QUERIES, englishQueries, keyWords, longestWords } from "./keywords.js";
import { translateText } from "./language.js";
import { EDITIONS, fetchGoogleNews } from "./google_news.js";
import { fetchHeadlines, fetchOlderHeadlines } from "../headlines/headlines.js";
import { normalizeHostname } from "./utils.js";

// The headlines on this device, or Google News for those who turned it on in Settings.
const sourceOf = ({ useGoogleNews }) => (useGoogleNews ? fetchGoogleNews : fetchHeadlines);

function emptyNewsBundle(errorMessage) {
  return { query: "", items: [], errorMessage, incomplete: Boolean(errorMessage) };
}

// Collects candidate articles for the claim. `found` holds its facts (see facts.js). More are returned
// than are shown, because unrelated ones are filtered out afterwards. Failures are
// returned as `errorMessage`, never thrown; only an aborted run throws.
export async function searchNews(input, found, signal, settings) {
  const anchorTime = extractAnchorTime(input);
  try {
    return await findNews(input, found, anchorTime, signal, sourceOf(settings));
  } catch (err) {
    if (signal?.aborted) throw err;
    reportError("searchNews", err, {
      input: { url: input.url, title: input.title }
    });
    return emptyNewsBundle(`News search failed: ${String(err?.message || err)}`);
  }
}

async function findNews(input, found, anchorTime, signal, search) {
  // The selection is the claim to verify; page text is intentionally not used.
  const claim = String(input?.selectionText || "").trim();
  const [mainPoint] = tellingParts(claim, Infinity, 1);
  const facts = found.facts.length > 0 || !mainPoint ? found.facts : [{ text: mainPoint }];
  const [, own] = editionsOf(input);
  const inEnglish = addDatedSearch(globalThis.VARIANT === "words" && search === fetchHeadlines ? [...new Set((facts.length ? facts : [{ text: claim }]).map((fact) => keyWords(fact.text, 12)))].slice(0, 3) : englishQueries(claim, facts), claim, facts, "en", (text) => keyWords(withoutDates(text))).slice(0, MAX_ENGLISH_QUERIES);
  const inOwn = own ? addDatedSearch([ownWords(isLongText(claim) ? facts[0]?.text || "" : claim, input)], claim, facts, own, (text) => ownWords(text, input)) : [];
  const searches = takeTurns([inEnglish, inOwn]).slice(0, own ? MAX_QUERIES_IN_TWO : MAX_ENGLISH_QUERIES);
  const query = joinQueries(searches.map((search) => search.query));
  if (!query) return emptyNewsBundle("");

  const cacheKey = `${search.name}::${cacheKeyOf(input, query, anchorTime)}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const results = await Promise.all(searches.map(async ({ query: text, language, period, isMain }) => {
    const { items, errorMessage, until } = await search(text, signal, language);
    return { until, items: await inEnglishWords(keepBest(items, anchorTime, period, isMain ? FIRST_QUERY_ITEMS : EXTRA_QUERY_ITEMS), language), errorMessage };
  }));
  const items = mergeNewsItems(results.map((result) => result.items)).slice(0, MAX_CANDIDATES);
  const bundle = {
    query,
    items,
    // Report a failure only when nothing came back from any search.
    errorMessage: items.length === 0 ? results.find((result) => result.errorMessage)?.errorMessage || "" : "",
    incomplete: results.some((result) => result.errorMessage),
    // Unknown for Google News, which is never behind.
    until: Math.min(...results.map(({ until = Infinity }) => until))
  };
  // Only cache successful results so transient RSS errors do not become stuck.
  if (!bundle.incomplete) setCached(cacheKey, bundle);
  return bundle;
}

// `queries` as searches, and for a text about the past one more, second in order, that is
// limited to the time of the event. That one leaves the date out of its words: news on
// the day seldom names it.
function addDatedSearch(queries, text, facts, language, toQuery) {
  const [main, ...others] = queries.filter(Boolean).map((query, index) => ({ query, language, period: pastOf(text), isMain: index === 0 }));
  if (!main || !main.period) return main ? [main, ...others] : [];
  const about = isLongText(text) ? facts?.find((fact) => pastPeriod(fact.text))?.text ?? facts?.[0]?.text ?? "" : text;
  const period = pastPeriod(about) ?? main.period;
  const words = toQuery(about);
  if (!words || !hasNews(period)) return [main, ...others];
  return [main, { query: `${words} ${searchLimit(period)}`, language, period, isMain: true }, ...others];
}

// `inPeriod`: published when the event in the text is said to have happened.
function keepBest(items, anchorTime, period, count) {
  return rankItems(items, anchorTime).slice(0, count)
    .map((item) => ({ ...item, inPeriod: isWithin(period, getItemDate(item)) }));
}

// One search per sentence and edition, for its most important words, and another in its
// `period` if it has one. Returns the articles of each: { query, items, incomplete }. A
// search that fails has none, and `incomplete` says that there was one.
export const searchSentences = (sentences, input, signal, settings) => searchEach(sentences, input, signal, sourceOf(settings), editionsOf(input), globalThis.VARIANT === "words" ? 12 : undefined);

// The same in the headlines from before those on this device. There a headline does not need all
// the words, and more of them tell one event of two years from the others: with 12 instead of
// 5, 45 of 60 old true claims had publishers instead of 28 (tools/headline-index).
const OLDER_KEY_WORDS = 12;
export const searchOlder = (sentences, input, signal) => searchEach(sentences, input, signal, fetchOlderHeadlines, ["en"], 12);

async function searchEach(sentences, input, signal, fetchNews, editions, wordCount) {
  const anchorTime = extractAnchorTime(input);
  const search = async (query, language, period) => {
    try {
      const { items, errorMessage } = await fetchNews(query, signal, language);
      return { items: await inEnglishWords(keepBest(items, anchorTime, period, FIRST_QUERY_ITEMS), language), failed: Boolean(errorMessage) };
    } catch (err) {
      if (signal?.aborted) throw err;
      reportError("searchSentences", err);
      return { items: [], failed: true };
    }
  };
  const queriesOf = ({ text, sentence = text, period = null }) => editions.flatMap((language) => {
    const words = language === "en" ? keyWords(text, wordCount) : ownWords(sentence, input);
    const undated = period && (language === "en" ? keyWords(withoutDates(text), wordCount) : words);
    return [undated && { query: `${undated} ${searchLimit(period)}`, language, period }, words && { query: words, language, period }].filter(Boolean);
  });
  return await Promise.all(sentences.map(async (sentence) => {
    const queries = queriesOf(sentence);
    const results = await Promise.all(queries.map(({ query, language, period }) => search(query, language, period)));
    return { query: joinQueries(queries.map(({ query }) => query)), items: mergeNewsItems(results.map(({ items }) => items)), incomplete: results.some(({ failed }) => failed) };
  }));
}

// `news` with the articles of `searches` before its own.
export function addSearches(news, searches) {
  const items = mergeNewsItems([...searches.map((search) => search.items), news.items]).slice(0, MAX_CANDIDATES);
  return {
    ...news,
    items,
    query: joinQueries([...(news.query ? news.query.split(QUERY_SEPARATOR) : []), ...searches.map(({ query }) => query)]),
    errorMessage: items.length > 0 ? "" : news.errorMessage
  };
}

const QUERY_SEPARATOR = " · ";

function joinQueries(queries) {
  return [...new Set(queries.filter(Boolean))].join(QUERY_SEPARATOR);
}

// ------------ Editions of Google News ------------
// The English (US) edition is always searched. What happens in one country is often missing
// there, so a text in one of these languages is searched for in its own edition as well. The
// headlines found are translated, and from then on treated like English ones.
// The searches for a text as a whole, next to those for its sentences (see statement.js).
const MAX_QUERIES_IN_TWO = 4;

export function editionsOf({ analysisLanguage = "" }) {
  const own = analysisLanguage.split("-")[0];
  return own !== "en" && EDITIONS[own] ? ["en", own] : ["en"];
}

const ownWords = (text, { originalOf, analysisLanguage }) => longestWords(originalOf(text), analysisLanguage);

// `own` is the headline as it was published.
const inEnglishWords = async (items, language) => language === "en" ? items
  : Promise.all(items.map(async (item) => ({ ...item, title: await translateText(item.title, language, "en"), own: { title: item.title, language } })));

// Articles taken from the main search of an edition and from the extra ones.
const FIRST_QUERY_ITEMS = 8;
const EXTRA_QUERY_ITEMS = 6;
// Each candidate costs time in the relevance filter.
const MAX_CANDIDATES = 20;

// The first of each list, then the second of each, and so on.
const takeTurns = (lists) => lists.flatMap((items) => items.map((item, rank) => ({ item, rank })))
  .sort((left, right) => left.rank - right.rank).map(({ item }) => item);

// Takes the best result of each search in turn, so that no search crowds out the
// others, and drops articles that came back more than once.
function mergeNewsItems(lists) {
  const seen = new Set();
  return takeTurns(lists).filter((item) => {
    const keys = [item.url, `${item.domain}|${item.title}`].filter(Boolean);
    if (keys.some((key) => seen.has(key))) return false;
    keys.forEach((key) => seen.add(key));
    return true;
  });
}

function cacheKeyOf(input, query, anchorTime) {
  return [
    normalizeHostname(input?.url || ""),
    String(query || "").trim().toLowerCase(),
    String(anchorTime ?? ""),
    String(input?.selectionText || "").trim().slice(0, 120),
    String(input?.title || "").trim().slice(0, 120)
  ].join("::");
}

// Kept in memory: the offscreen document outlives a check but has no storage API.
const newsCache = new Map();

function getCached(cacheKey) {
  for (const [key, { createdAt }] of newsCache) {
    if (Date.now() - createdAt > newsCacheTtlMs) newsCache.delete(key);
  }
  return newsCache.get(cacheKey)?.bundle || null;
}

function setCached(cacheKey, bundle) {
  newsCache.set(cacheKey, { createdAt: Date.now(), bundle });
}

// The page's title can give the day too.
function extractAnchorTime(input) {
  return recentDay([input?.selectionText, input?.title].filter(Boolean).join(" "));
}

// With a date in the claim, how far down Google's ranking to look, and how close
// to that date an article must be to move ahead of the others.
const ANCHOR_CANDIDATES = 20;
const ANCHOR_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

// Keeps the order Google News returned, which is by relevance: re-sorting by date
// and then keeping only a few drops the most relevant articles. When the claim
// names a date, relevant articles published around it come first; both groups
// stay in Google's order.
function rankItems(items, anchorTime) {
  const list = Array.isArray(items) ? items : [];
  if (anchorTime === null) return [...list];

  const isNear = (item) => Math.abs(getItemDate(item) - anchorTime) <= ANCHOR_WINDOW_MS;
  const candidates = list.slice(0, ANCHOR_CANDIDATES);
  return [
    ...candidates.filter(isNear),
    ...candidates.filter((item) => !isNear(item)),
    ...list.slice(ANCHOR_CANDIDATES)
  ];
}

function getItemDate(item) {
  const value = Date.parse(item?.retrieved_at || "");
  if (Number.isFinite(value)) return value;
  return 0;
}
