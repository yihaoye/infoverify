// ---------- Google News RSS query generation, caching, and parsing ----------
import { googleNewsCacheTtlMs } from "./constants.js";
import { reportError } from "./logging.js";
import { translateText } from "./language.js";
import { buildEnglishQueries, englishQueries } from "./keywords.js";
import { normalizeHostname, safeReadText } from "./utils.js";

function emptyNewsBundle(errorMessage) {
  return { query: "", items: [], anchorDate: "", errorMessage };
}

// Collects candidate articles for the claim: English searches plus the claim's
// own language edition. `found` holds its facts (see facts.js). More are returned
// than are shown, because unrelated ones are filtered out afterwards. Failures are
// returned as `errorMessage`, never thrown; only an aborted run throws.
export async function searchGoogleNews(input, found, signal, { googleNewsAllowed }) {
  const anchorDate = extractAnchorDate(input);
  try {
    if (!googleNewsAllowed) {
      return { ...emptyNewsBundle("Google News access was not granted."), denied: true };
    }
    return await fetchGoogleNewsBundle(input, found, anchorDate, signal);
  } catch (err) {
    if (signal?.aborted) throw err;
    reportError("searchGoogleNews", err, {
      input: { url: input.url, title: input.title }
    });
    return emptyNewsBundle(`Google News fetch failed: ${String(err?.message || err)}`);
  }
}

async function fetchGoogleNewsBundle(input, found, anchorDate, signal) {
  // The selection is the claim to verify; page text is intentionally not used.
  const claim = String(input?.selectionText || "").trim() || String(input?.analysisText || "").trim();
  const inEnglish = englishQueries(claim, found.english);
  const localLanguage = detectClaimLanguage(input);
  const localQueries = localLanguage
    ? await buildLocalNewsQueries(input, found, inEnglish[0], localLanguage, signal)
    : [];
  const query = joinQueries([...localQueries, ...inEnglish]);
  if (!query) return emptyNewsBundle("");

  const cacheKey = buildGoogleNewsCacheKey(input, query, anchorDate);
  const cached = getGoogleNewsCachedBundle(cacheKey);
  if (cached) return cached;

  const search = async (searchQuery, index, language) => {
    const { items, errorMessage } = await fetchGoogleNewsItems(searchQuery, signal, NEWS_EDITIONS[language]);
    const kept = rankGoogleNewsItems(items, anchorDate).slice(0, index === 0 ? FIRST_QUERY_ITEMS : EXTRA_QUERY_ITEMS);
    return { items: kept.map((item) => ({ ...item, language })), errorMessage };
  };
  const results = await Promise.all([
    ...localQueries.map((text, index) => search(text, index, localLanguage)),
    ...inEnglish.map((text, index) => search(text, index, "en"))
  ]);
  const items = mergeNewsItems(results.map((result) => result.items)).slice(0, MAX_CANDIDATES);
  const bundle = {
    query,
    items,
    anchorDate: anchorDate ? anchorDate.toISOString().slice(0, 10) : "",
    // Report a failure only when nothing came back from any search.
    errorMessage: items.length === 0 ? results.find((result) => result.errorMessage)?.errorMessage || "" : ""
  };
  // Only cache successful results so transient RSS errors do not become stuck.
  if (!bundle.errorMessage) setGoogleNewsCachedBundle(cacheKey, bundle);
  return bundle;
}

// Adds what one search per sentence of the statement finds (see statement.js).
// The first searches stay as they are when these fail.
export async function searchStatement(news, sentences, input, signal) {
  const done = new Set(news.query.split(QUERY_SEPARATOR));
  const queries = sentences.map((sentence) => buildEnglishQueries(sentence).opening).filter((query) => query && !done.has(query));
  if (news.denied || queries.length === 0) return news;
  const anchorDate = extractAnchorDate(input);
  try {
    const results = await Promise.all(queries.map((query) => fetchGoogleNewsItems(query, signal)));
    const lists = results.map(({ items }) => rankGoogleNewsItems(items, anchorDate)
      .slice(0, FIRST_QUERY_ITEMS)
      .map((item) => ({ ...item, language: "en" })));
    const items = mergeNewsItems([...lists, news.items]).slice(0, MAX_CANDIDATES);
    return { ...news, items, query: joinQueries([news.query, ...queries]), errorMessage: items.length > 0 ? "" : news.errorMessage };
  } catch (err) {
    if (signal?.aborted) throw err;
    reportError("searchStatement", err);
    return news;
  }
}

const QUERY_SEPARATOR = " · ";

function joinQueries(queries) {
  return [...new Set(queries.filter(Boolean))].join(QUERY_SEPARATOR);
}

// ------------ Local-language Google News edition ------------
// The English (US) edition is always searched. 
// A claim written in one of these languages also searches that language's edition,
// since local stories are often missing from the English one.
const NEWS_EDITIONS = {
  en: { hl: "en-US", gl: "US", ceid: "US:en" },
  zh: { hl: "zh-CN", gl: "CN", ceid: "CN:zh-Hans" },
  ja: { hl: "ja", gl: "JP", ceid: "JP:ja" },
  ko: { hl: "ko", gl: "KR", ceid: "KR:ko" },
  es: { hl: "es", gl: "ES", ceid: "ES:es" },
  fr: { hl: "fr", gl: "FR", ceid: "FR:fr" },
  de: { hl: "de", gl: "DE", ceid: "DE:de" },
  pt: { hl: "pt-BR", gl: "BR", ceid: "BR:pt-419" },
  it: { hl: "it", gl: "IT", ceid: "IT:it" },
  ru: { hl: "ru", gl: "RU", ceid: "RU:ru" }
};
// Articles taken from the main search of an edition and from the extra ones.
const FIRST_QUERY_ITEMS = 8;
const EXTRA_QUERY_ITEMS = 6;
// Each candidate costs time in the relevance filter.
const MAX_CANDIDATES = 20;
const MAX_LOCAL_QUERY_CHARS = 40;
const MAX_LOCAL_FACTS = 2;

// Language of the original claim: the detector's result when it ran, otherwise
// a script guess (short selections are not sent to the detector).
export function detectClaimLanguage(input) {
  const detected = String(input?.analysisLanguage || "").toLowerCase().split("-")[0];
  if (detected === "en") return "";
  if (NEWS_EDITIONS[detected]) return detected;
  if (detected && detected !== "unknown") return "";
  const text = String(input?.sourceSelectionText || input?.selectionText || "");
  if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text)) return "ja";
  if (/[\p{Script=Hangul}]/u.test(text)) return "ko";
  if (/[\p{Script=Han}]/u.test(text)) return "zh";
  return "";
}

// The facts in their original words, which keeps names that a translation garbles.
// Without facts: the English query translated into the claim's language, and the
// start of the original claim.
async function buildLocalNewsQueries(input, { facts, inOriginalWords }, englishQuery, language, signal) {
  const whole = cleanLocalQuery(input?.sourceSelectionText || input?.selectionText);
  if (whole.length > MAX_LOCAL_QUERY_CHARS && inOriginalWords && facts.length > 0) {
    return facts.slice(0, MAX_LOCAL_FACTS).map((fact) => cleanLocalQuery(fact.text).slice(0, MAX_LOCAL_QUERY_CHARS));
  }
  const translated = englishQuery ? await translateText(englishQuery, "en", language) : "";
  const original = whole.slice(0, MAX_LOCAL_QUERY_CHARS);
  const queries = [translated === englishQuery ? "" : cleanLocalQuery(translated), original];
  return [...new Set(queries.filter(Boolean))];
}

function cleanLocalQuery(value) {
  return String(value || "")
    .normalize("NFKC")
    .replace(/["'`“”‘’「」『』《》【】()（）\[\]]/g, " ")
    .replace(/[。，、；：！？.,;:!?]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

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

export function buildGoogleNewsCacheKey(input, query, anchorDate) {
  return [
    normalizeHostname(input?.url || ""),
    String(query || "").trim().toLowerCase(),
    String(anchorDate ? anchorDate.toISOString().slice(0, 10) : ""),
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

export async function fetchGoogleNewsItems(query, signal, edition = NEWS_EDITIONS.en) {
  const endpoint = new URL("https://news.google.com/rss/search");
  endpoint.searchParams.set("q", query);
  endpoint.searchParams.set("hl", edition.hl);
  endpoint.searchParams.set("gl", edition.gl);
  endpoint.searchParams.set("ceid", edition.ceid);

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

export function normalizeGoogleNewsItem(item) {
  const getText = (selector) => item?.querySelector(selector)?.textContent?.trim() || "";
  const title = getText("title");
  const publishedAt = getText("pubDate");
  const description = getText("description");
  const url = getText("link");
  const sourceNode = item?.querySelector("source");
  const sourceURL = sourceNode?.getAttribute("url") || "";
  const sourceName = sourceNode?.textContent?.trim() || "";
  // Google News titles and with " - Publisher" even when <source>  names it too;
  // drop that suffix so the publisher is not repeated in the title.
  const titleParts = title.split(" - ");
  const suffix = titleParts.length > 1 ? titleParts[titleParts.length - 1].trim() : "";
  if (suffix && (!sourceName || suffix.toLowerCase() === sourceName.toLowerCase())) titleParts.pop();
  const source = sourceName || suffix || "Google News";
  const snippet = description ? new DOMParser().parseFromString(description, "text/html").body?.textContent?.trim() || "" : "";
  const headline = titleParts.join(" - ").trim();
  const quote = repeatsHeadline(snippet, headline, source) ? "" : snippet;
  return {
    title: headline || title || url || "Google News hit",
    url,
    quote: quote ? quote.slice(0, 240) : "",
    retrieved_at: publishedAt || new Date().toISOString(),
    source_type: "google_news",
    source,
    domain: normalizeHostname(sourceURL) || normalizeHostname(url)
  };
}

// Google News descriptions are normally just the headline plus the publisher.
// Such a snippet adds nothing.
function repeatsHeadline(snippet, headline, source) {
  const compact = (value) => value.normalize("NFKC").replace(/[\s\p{P}]+/gu, "").toLowerCase();
  const text = compact(snippet);
  return text === compact(headline) || text === compact(`${headline}${source}`);
}

export function extractAnchorDate(input) {
  const text = [input?.selectionText, input?.title].filter(Boolean).join(" ");
  const patterns = [
    /(\d{4})[/-](\d{1,2})[/-](\d{1,2})/,
    /(\d{4})年(\d{1,2})月(\d{1,2})日/,
    /(\d{1,2})\/(\d{1,2})\/(\d{4})/
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (!match) continue;

    let year;
    let month;
    let day;

    if (pattern.source.includes("\\d{4})[/-]")) {
      year = Number(match[1]);
      month = Number(match[2]);
      day = Number(match[3]);
    } else if (pattern.source.includes("年")) {
      year = Number(match[1]);
      month = Number(match[2]);
      day = Number(match[3]);
    } else {
      month = Number(match[1]);
      day = Number(match[2]);
      year = Number(match[3]);
    }

    const date = new Date(Date.UTC(year, month - 1, day));
    if (!Number.isNaN(date.getTime())) return date;
  }

  return null;
}

// With a date in the claim, how far down Google's ranking to look, and how close
// to that date an article must be to move ahead of the others.
const ANCHOR_CANDIDATES = 20;
const ANCHOR_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

// Keeps the order Google News returned, which is by relevance: re-sorting by date
// and then keeping only a few drops the most relevant articles. When the claim
// names a date, relevant articles published around it come first; both groups
// stay in Google's order.
export function rankGoogleNewsItems(items, anchorDate) {
  const list = Array.isArray(items) ? items : [];
  if (!anchorDate) return [...list];

  const anchorTime = anchorDate.getTime();
  const isNear = (item) => Math.abs(getItemDate(item) - anchorTime) <= ANCHOR_WINDOW_MS;
  const candidates = list.slice(0, ANCHOR_CANDIDATES);
  return [
    ...candidates.filter(isNear),
    ...candidates.filter((item) => !isNear(item)),
    ...list.slice(ANCHOR_CANDIDATES)
  ];
}

export function getItemDate(item) {
  const value = Date.parse(item?.retrieved_at || "");
  if (Number.isFinite(value)) return value;
  return 0;
}
