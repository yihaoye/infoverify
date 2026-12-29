// ---------- Google News RSS query generation, caching, and parsing ----------
import { googleNewsCacheTtlMs } from "./constants.js";
import { reportError } from "./logging.js";
import { hasNews, isWithin, pastPeriod, recentDay, searchLimit, withoutDates } from "./dates.js";
import { isLongText, pastOf, tellingParts } from "./facts.js";
import { MAX_ENGLISH_QUERIES, englishQueries, keyWords } from "./keywords.js";
import { normalizeHostname, safeReadText } from "./utils.js";

function emptyNewsBundle(errorMessage) {
  return { query: "", items: [], errorMessage };
}

// Collects candidate articles for the claim. `found` holds its facts (see facts.js). More are returned
// than are shown, because unrelated ones are filtered out afterwards. Failures are
// returned as `errorMessage`, never thrown; only an aborted run throws.
export async function searchGoogleNews(input, found, signal, { googleNewsAllowed }) {
  const anchorTime = extractAnchorTime(input);
  try {
    if (!googleNewsAllowed) {
      return { ...emptyNewsBundle("Google News access was not granted."), denied: true };
    }
    return await fetchGoogleNewsBundle(input, found, anchorTime, signal);
  } catch (err) {
    if (signal?.aborted) throw err;
    reportError("searchGoogleNews", err, {
      input: { url: input.url, title: input.title }
    });
    return emptyNewsBundle(`Google News fetch failed: ${String(err?.message || err)}`);
  }
}

async function fetchGoogleNewsBundle(input, found, anchorTime, signal) {
  // The selection is the claim to verify; page text is intentionally not used.
  const claim = String(input?.selectionText || "").trim();
  const [mainPoint] = tellingParts(claim, Infinity, 1);
  const facts = found.facts.length > 0 || !mainPoint ? found.facts : [{ text: mainPoint }];
  const searches = addDatedSearch(englishQueries(claim, facts), claim, facts).slice(0, MAX_ENGLISH_QUERIES);
  const query = joinQueries(searches.map((search) => search.query));
  if (!query) return emptyNewsBundle("");

  const cacheKey = buildGoogleNewsCacheKey(input, query, anchorTime);
  const cached = getGoogleNewsCachedBundle(cacheKey);
  if (cached) return cached;

  const results = await Promise.all(searches.map(async ({ query: text, period, isMain }) => {
    const { items, errorMessage } = await fetchGoogleNewsItems(text, signal);
    return { items: keepBest(items, anchorTime, period, isMain ? FIRST_QUERY_ITEMS : EXTRA_QUERY_ITEMS), errorMessage };
  }));
  const items = mergeNewsItems(results.map((result) => result.items)).slice(0, MAX_CANDIDATES);
  const bundle = {
    query,
    items,
    // Report a failure only when nothing came back from any search.
    errorMessage: items.length === 0 ? results.find((result) => result.errorMessage)?.errorMessage || "" : ""
  };
  // Only cache successful results so transient RSS errors do not become stuck.
  if (!bundle.errorMessage) setGoogleNewsCachedBundle(cacheKey, bundle);
  return bundle;
}

// `queries` as searches, and for a text about the past one more, second in order, that is
// limited to the time of the event. That one leaves the date out of its words: news on
// the day seldom names it.
function addDatedSearch(queries, text, facts) {
  const [main, ...others] = queries.map((query, index) => ({ query, period: pastOf(text), isMain: index === 0 }));
  if (!main || !main.period) return main ? [main, ...others] : [];
  const about = isLongText(text) ? facts?.find((fact) => pastPeriod(fact.text))?.text ?? facts?.[0]?.text ?? "" : text;
  const period = pastPeriod(about) ?? main.period;
  const words = keyWords(withoutDates(about));
  if (!words || !hasNews(period)) return [main, ...others];
  return [main, { query: `${words} ${searchLimit(period)}`, period, isMain: true }, ...others];
}

// `inPeriod`: published when the event in the text is said to have happened.
function keepBest(items, anchorTime, period, count) {
  return rankGoogleNewsItems(items, anchorTime).slice(0, count)
    .map((item) => ({ ...item, inPeriod: isWithin(period, getItemDate(item)) }));
}

// One search per sentence, for its most important words, and another in its
// `period` if it has one. Returns the articles of each: { query, items }. One that fails
// has none.
export async function searchSentences(sentences, input, signal) {
  const anchorTime = extractAnchorTime(input);
  const search = async (query, period) => {
    if (!query) return [];
    try {
      const { items } = await fetchGoogleNewsItems(query, signal);
      return keepBest(items, anchorTime, period, FIRST_QUERY_ITEMS);
    } catch (err) {
      if (signal?.aborted) throw err;
      reportError("searchSentences", err);
      return [];
    }
  };
  return await Promise.all(sentences.map(async ({ text, period = null }) => {
    const words = period && keyWords(withoutDates(text));
    const queries = [words && `${words} ${searchLimit(period)}`, keyWords(text)].filter(Boolean);
    return { query: joinQueries(queries), items: mergeNewsItems(await Promise.all(queries.map((query) => search(query, period)))) };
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

// Articles taken from the main search of an edition and from the extra ones.
const FIRST_QUERY_ITEMS = 8;
const EXTRA_QUERY_ITEMS = 6;
// Each candidate costs time in the relevance filter.
const MAX_CANDIDATES = 20;

// Takes the best result of each search in turn, so that no search crowds out the
// others, and drops articles that came back more than once.
function mergeNewsItems(lists) {
  const seen = new Set();
  const ranked = lists.flatMap((items) => items.map((item, rank) => ({ item, rank })));
  return ranked.sort((left, right) => left.rank - right.rank).map(({ item }) => item).filter((item) => {
    const keys = [item.url, `${item.domain}|${item.title}`].filter(Boolean);
    if (keys.some((key) => seen.has(key))) return false;
    keys.forEach((key) => seen.add(key));
    return true;
  });
}

function buildGoogleNewsCacheKey(input, query, anchorTime) {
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

function getGoogleNewsCachedBundle(cacheKey) {
  for (const [key, { createdAt }] of newsCache) {
    if (Date.now() - createdAt > googleNewsCacheTtlMs) newsCache.delete(key);
  }
  return newsCache.get(cacheKey)?.bundle || null;
}

function setGoogleNewsCachedBundle(cacheKey, bundle) {
  newsCache.set(cacheKey, { createdAt: Date.now(), bundle });
}

async function fetchGoogleNewsItems(query, signal) {
  const endpoint = new URL("https://news.google.com/rss/search");
  endpoint.searchParams.set("q", query);
  endpoint.searchParams.set("hl", "en-US");
  endpoint.searchParams.set("gl", "US");
  endpoint.searchParams.set("ceid", "US:en");

  const resp = await fetch(endpoint.toString(), {
    signal,
    credentials: "omit",
    referrerPolicy: "no-referrer"
  });
  if (!resp.ok) {
    // The response body is an HTML error page: log it, but keep it out of the UI.
    const text = await safeReadText(resp);
    reportError("Google News HTTP error", new Error(`HTTP ${resp.status}`), {
      statusText: resp.statusText,
      payloadPreview: text.slice(0, 600)
    });
    return {
      items: [],
      errorMessage: `Google News HTTP ${resp.status}${resp.statusText ? ` ${resp.statusText}` : ""}`
    };
  }

  const text = await safeReadText(resp);
  const document = new DOMParser().parseFromString(text, "application/xml");
  if (document.querySelector("parsererror")) {
    return {
      items: [],
      errorMessage: "Google News returned invalid RSS"
    };
  }
  const rawItems = Array.from(document.querySelectorAll("item"));

  return {
    items: rawItems.map(normalizeGoogleNewsItem).filter((item) => item.title || item.url),
    errorMessage: ""
  };
}

function normalizeGoogleNewsItem(item) {
  const getText = (selector) => item?.querySelector(selector)?.textContent?.trim() || "";
  const title = getText("title");
  const publishedAt = getText("pubDate");
  const url = getText("link");
  const sourceNode = item?.querySelector("source");
  const sourceURL = sourceNode?.getAttribute("url") || "";
  const sourceName = sourceNode?.textContent?.trim() || "";
  // Google News titles end with " - Publisher" even when <source> names it too;
  // drop that suffix so the publisher is not repeated in the title.
  const titleParts = title.split(" - ");
  const suffix = titleParts.length > 1 ? titleParts[titleParts.length - 1].trim() : "";
  if (suffix && (!sourceName || suffix.toLowerCase() === sourceName.toLowerCase())) titleParts.pop();
  const source = sourceName || suffix || "Google News";
  const headline = titleParts.join(" - ").trim();
  return {
    title: headline || title || url || "Google News hit",
    url,
    retrieved_at: publishedAt || new Date().toISOString(),
    source,
    domain: normalizeHostname(sourceURL) || normalizeHostname(url)
  };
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
function rankGoogleNewsItems(items, anchorTime) {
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
