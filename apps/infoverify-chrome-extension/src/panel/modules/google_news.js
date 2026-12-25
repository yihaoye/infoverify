// ---------- Google News RSS query generation, caching, and parsing ----------
import { googleNewsCacheTtlMs } from "./constants.js";
import { reportError } from "./logging.js";
import { resolveOutputLanguage, translateText } from "./language.js";
import { normalizeHostname } from "./mbfc.js";
import { formatDateOnly, safeReadText, sanitizeModelText } from "./utils.js";

function emptyNewsBundle(query, errorMessage, anchorDate, outputLanguage) {
  return {
    query,
    items: [],
    anchorDate: anchorDate ? anchorDate.toISOString().slice(0, 10) : "",
    errorMessage,
    summary: summarizeGoogleNewsBundle(query, [], errorMessage, anchorDate, outputLanguage)
  };
}

// Searches Google News for an English query (plus the claim's own language
// edition). Failures are returned as `errorMessage`, never thrown, so one failed
// search cannot discard another; only an aborted run throws.
export async function searchGoogleNews(input, englishQuery, signal, outputLanguage = "en") {
  const anchorDate = extractAnchorDate(input);
  try {
    if (!(await hasGoogleNewsPermission(input))) {
      return emptyNewsBundle("", "Google News access was not granted.", anchorDate, outputLanguage);
    }
    return await fetchGoogleNewsBundle(input, englishQuery, anchorDate, signal, outputLanguage);
  } catch (err) {
    if (signal?.aborted) throw err;
    reportError("searchGoogleNews", err, {
      input: { url: input.url, title: input.title },
      outputLanguage
    });
    const errorMessage = `Google News fetch failed: ${String(err?.message || err)}`;
    return emptyNewsBundle("", errorMessage, anchorDate, outputLanguage);
  }
}

async function fetchGoogleNewsBundle(input, englishQuery, anchorDate, signal, outputLanguage) {
  const localLanguage = detectClaimLanguage(input);
  const localQuery = localLanguage ? await buildLocalNewsQuery(input, englishQuery, localLanguage, signal) : "";
  const query = joinQueries([englishQuery, localQuery]);
  if (!query) return emptyNewsBundle("", "", anchorDate, outputLanguage);

  const cacheKey = buildGoogleNewsCacheKey(input, query, anchorDate);
  const cached = await getGoogleNewsCachedBundle(cacheKey);
  if (cached) {
    return {
      ...cached,
      summary: summarizeGoogleNewsBundle(query, cached.items || [], cached.errorMessage || "", anchorDate, outputLanguage)
    };
  }

  const noResults = { items: [], errorMessage: "" };
  const [english, local] = await Promise.all([
    englishQuery ? fetchGoogleNewsItems(englishQuery, signal) : noResults,
    localQuery ? fetchGoogleNewsItems(localQuery, signal, NEWS_EDITIONS[localLanguage]) : noResults
  ]);
  const localItems = await addEnglishTitles(
    rankGoogleNewsItems(local.items, anchorDate).slice(0, MAX_LOCAL_ITEMS),
    localLanguage,
    signal
  );
  const englishItems = rankGoogleNewsItems(english.items, anchorDate);
  const topItems = mergeNewsItems(localItems, englishItems, localItems.length > 0 ? MAX_ITEMS_WITH_LOCAL : MAX_ITEMS);
  // Report a failure only when nothing came back from either edition.
  const errorMessage = topItems.length === 0 ? (english.errorMessage || local.errorMessage || "") : "";
  const bundle = {
    query,
    items: topItems,
    anchorDate: anchorDate ? anchorDate.toISOString().slice(0, 10) : "",
    errorMessage,
    summary: summarizeGoogleNewsBundle(query, topItems, errorMessage, anchorDate, outputLanguage)
  };
  // Only cache successful results so transient RSS errors do not become stuck.
  if (!bundle.errorMessage) {
    await setGoogleNewsCachedBundle(cacheKey, bundle);
  }
  return bundle;
}

function joinQueries(queries) {
  return [...new Set(queries.filter(Boolean))].join(" · ");
}

// Combines the first search (rule-based query, already on screen) with the
// refined one (model-written query).
//
// - `bundle` is what the model reads and the rules score: the refined results,
//   topped up from the first search only when there is room, so its size and the
//   model's reading time stay the same as with a single search.
// - `displayItems` keeps every source already on screen in its place and appends
//   the new ones, so nothing moves or disappears while the user is reading.
export function combineNewsSearches(first, refined, input, outputLanguage = "en") {
  if (refined.items.length === 0) {
    return { bundle: first.items.length > 0 || !refined.query ? first : refined, displayItems: first.items };
  }
  const items = mergeNewsItems(refined.items, first.items, Math.max(MAX_ITEMS, refined.items.length));
  const refinedKeys = new Set(refined.items.map(newsItemKey));
  const toppedUp = items.some((item) => !refinedKeys.has(newsItemKey(item)));
  const query = toppedUp ? joinQueries([refined.query, first.query]) : refined.query;
  return {
    bundle: {
      ...refined,
      query,
      items,
      summary: summarizeGoogleNewsBundle(query, items, "", extractAnchorDate(input), outputLanguage)
    },
    displayItems: mergeNewsItems(first.items, refined.items, Infinity)
  };
}

// ------------ Local-language Google News edition ------------
// The English (US) edition is always searched. 
// A claim written in one of these languages also searches that language's edition,
// since local stories are often missing from the English one.
const ENGLISH_EDITION = { hl: "en-US", gl: "US", ceid: "US:en" };
const NEWS_EDITIONS = {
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
const MAX_ITEMS = 5;
// With a local edition: up to 3 local results, the rest from the english one.
const MAX_ITEMS_WITH_LOCAL = 6;
const MAX_LOCAL_ITEMS = 3;
// Fallback local query when there is no english query to translate.
const MAX_LOCAL_QUERY_CHARS = 40;

// Language of the original claim: the detector's result when it ran, otherwise
// a script guess (short selections are not sent to the detector).
export function detectClaimLanguage(input) {
  const detected = String(input?.analysisLanguage || "").toLowerCase().split("-")[0];
  if (NEWS_EDITIONS[detected]) return detected;
  if (detected && detected !== "unknown") return "";
  const text = String(input?.sourceSelectionText || input?.selectionText || "");
  if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text)) return "ja";
  if (/[\p{Script=Hangul}]/u.test(text)) return "ko";
  if (/[\p{Script=Han}]/u.test(text)) return "zh";
  return "";
}

// The english query translated into the claim's language; without an english
// query (no local model), the start of the original claim itself.
async function buildLocalNewsQuery(input, englishQuery, language, signal) {
  if (englishQuery) {
    const translated = await translateText(englishQuery, "en", language, signal);
    return translated && translated !== englishQuery ? cleanLocalQuery(translated) : "";
  }
  const original = String(input?.sourceSelectionText || input?.selectionText || "");
  return cleanLocalQuery(original).slice(0, MAX_LOCAL_QUERY_CHARS);
}

function cleanLocalQuery(value) {
  return String(value || "")
    .normalize("NFKC")
    .replace(/["'`“”‘’「」『』《》【】()（）\[\]]/g, " ")
    .replace(/[。，、；：！？.,;:!?]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Local-edition items keep their original title for display; `title_en` /
// `quote_en` are what the english-input model reads.
async function addEnglishTitles(items, language, signal) {
  return await Promise.all(items.map(async (item) => ({
    ...item,
    title_en: await translateText(item.title, language, "en", signal),
    quote_en: item.quote ? await translateText(item.quote, language, "en", signal) : ""
  })));
}

export function newsItemKey(item) {
  return item.url || `${item.domain}|${item.title}`;
}

function mergeNewsItems(firstItems, secondItems, limit) {
  const seen = new Set();
  const merged = [];
  for (const item of [...firstItems, ...secondItems]) {
    const key = newsItemKey(item);
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
    if (merged.length >= limit) break;
  }
  return merged;
}

export async function hasGoogleNewsPermission(input) {
  if (input?.googleNewsPermissionGranted) return true;
  return await chrome.permissions.contains({ origins: ["https://news.google.com/*"] });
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

export async function getGoogleNewsCachedBundle(cacheKey) {
  const key = `googleNewsCache:${cacheKey}`;
  const { [key]: cached } = await chrome.storage.session.get({ [key]: null });
  if (!cached || typeof cached !== "object") return null;

  const createdAt = Number(cached.createdAt || 0);
  if (!Number.isFinite(createdAt) || Date.now() - createdAt > googleNewsCacheTtlMs) {
    await chrome.storage.session.remove(key);
    return null;
  }

  return cached.bundle || null;
}

export async function setGoogleNewsCachedBundle(cacheKey, bundle) {
  const key = `googleNewsCache:${cacheKey}`;
  await chrome.storage.session.set({
    [key]: {
      createdAt: Date.now(),
      bundle
    }
  });
}

export async function fetchGoogleNewsItems(query, signal, edition = ENGLISH_EDITION) {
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
// Such a snippet adds nothing, but would be translated and read by the model.
function repeatsHeadline(snippet, headline, source) {
  const compact = (value) => value.normalize("NFKC").replace(/[\s\p{P}]+/gu, "").toLowerCase();
  const text = compact(snippet);
  return text === compact(headline) || text === compact(`${headline}${source}`);
}

export function summarizeGoogleNewsBundle(query, items, errorMessage, anchorDate, outputLanguage = "en") {
  const language = resolveOutputLanguage(outputLanguage);
  const copy = {
    en: {
      failed: (message) => `Google News search failed: ${message}`,
      empty: (queryText) => (queryText ? `No close Google News results were found (query: ${queryText}).` : "No close Google News results were found."),
      query: "Google News query",
      anchor: "News anchor date",
      hits: "Google News results",
      top: "Top results"
    },
    es: {
      failed: (message) => `La búsqueda en Google News falló: ${message}`,
      empty: (queryText) => (queryText ? `No se encontraron resultados cercanos en Google News (consulta: ${queryText}).` : "No se encontraron resultados cercanos en Google News."),
      query: "Consulta de Google News",
      anchor: "Fecha ancla de noticias",
      hits: "Resultados de Google News",
      top: "Primeros resultados"
    },
    ja: {
      failed: (message) => `Google News 検索に失敗しました: ${message}`,
      empty: (queryText) => (queryText ? `Google News で近い結果は見つかりませんでした（検索語: ${queryText}）。` : "Google News で近い結果は見つかりませんでした。"),
      query: "Google News クエリ",
      anchor: "ニュースのアンカーデート",
      hits: "Google News の結果",
      top: "上位の結果"
    },
    zh: {
      failed: (message) => `Google News 搜索失败：${message}`,
      empty: (queryText) => (queryText ? `Google News 未找到接近的结果（查询：${queryText}）。` : "Google News 未找到接近的结果。"),
      query: "Google News 查询词",
      anchor: "新闻锚定日期",
      hits: "Google News 结果数",
      top: "排在前面的结果"
    }
  }[language];

  if (errorMessage && items.length === 0) {
    return copy.failed(errorMessage);
  }

  if (!items || items.length === 0) {
    return copy.empty(query);
  }

  const lines = items.slice(0, 3).map((item) => {
    const source = item.source ? ` · ${item.source}` : "";
    return `${formatDateOnly(item.retrieved_at)}${source} · ${item.title}`;
  });
  const queryLine = query ? `${copy.query}: ${query}\n` : "";
  const anchorLine = anchorDate
    ? `${copy.anchor}: ${anchorDate.toISOString().slice(0, 10)}\n`
    : "";
  return `${queryLine}${anchorLine}${copy.hits}: ${items.length}; ${copy.top}:\n${lines.join("\n")}`;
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

// Max tokens kept in a search query (also enforced by cleanGoogleNewsQuery).
const MAX_QUERY_TOKENS = 8;
// Model input cap for query generation; longer claims are not left in context.
const MAX_QUERY_PROMPT_CHARS = 2000;

// English function words dropped from rule-based queries. The claim has already
// been translated to English when possible (see prepareEnglishAnalysisInput).
const QUERY_STOPWORDS = new Set((
  "the and for are was were been being has have had does did not but with from that this these those " +
  "than then into onto over under about after before while when where which who whom whose what why how " +
  "its it's his her hers their theirs our ours your yours they them she him you can could will would " +
  "shall should may might must also just only very more most such some any each every all both other " +
  "said says say according reported reports reportedly report there here out off per via upon amid"
).split(" "));

// Content words of `text` in order, deduplicated, or null when the text is not
// in a Latin script (e.g. untranslated Chinese has no spaces to split on).
function contentTokens(text) {
  const normalized = String(text || "").normalize("NFKC");
  if (/[^\p{Script=Latin}\p{N}\p{P}\p{S}\s]/u.test(normalized)) return null;
  const tokens = cleanGoogleNewsQuery(normalized, Infinity).split(" ").filter(Boolean);
  return tokens.filter((token) => !QUERY_STOPWORDS.has(token.toLowerCase()));
}

// The user's selection is the claim to verify. Page text is intentionally not
// captured or used, so the query stays focused on the chosen statement.
function claimText(input) {
  return String(input?.selectionText || "").trim() || String(input?.analysisText || "").trim();
}

// Search terms available immediately, without the model: the first content words
// of the claim. `complete` means they cover the whole claim, so a model-written
// query would cost seconds for no gain; a longer claim needs the model to pick
// out its main statement.
export function buildRuleNewsQuery(input) {
  const claim = claimText(input);
  if (!claim) return { query: "", complete: true };
  const tokens = contentTokens(claim) || [];
  return {
    query: tokens.slice(0, MAX_QUERY_TOKENS).join(" "),
    complete: tokens.length > 0 && tokens.length <= MAX_QUERY_TOKENS
  };
}

// Runs on the shared analysis session (not a throwaway one): the claim text
// sent here stays in the session context, so the analysis prompt can refer to
// it instead of sending it again. `claimInContext` is only true when the whole
// claim fit, so the analysis never judges a truncated claim.
export async function buildModelNewsQuery(input, signal, session) {
  const claim = claimText(input);
  const title = String(input?.title || "").trim();
  const fullText = [claim, title].filter(Boolean).join("\n\n").trim();
  const text = fullText.slice(0, MAX_QUERY_PROMPT_CHARS);

  const queryPrompt = [
    "You are creating a news search query to fact-check a specific claim.",
    "From the text below, identify the SINGLE main claim it is making — usually the first or most prominent statement — and ignore secondary, background, or example details mentioned later.",
    "Output one short English search query (4 to 8 words) using only the key searchable terms of that main claim: its core subject, organizations, products, locations, dates, numbers, and the main action.",
    "If the main subject is unnamed (for example 'an unnamed company'), do NOT switch to a different, named topic from a later sentence; instead use the other concrete terms of the main claim, such as the product, the amount, or the reporting outlet.",
    "Return only the query string: no explanation, no markdown, no quotes, and no bullets.",
    "Avoid filler words and avoid tokens shorter than 3 characters.",
    "Claim text:",
    text
  ].join("\n");

  try {
    const raw = sanitizeModelText(await session.prompt(queryPrompt, { signal }));
    const query = cleanGoogleNewsQuery(raw);
    return { query, claimInContext: Boolean(query) && fullText.length <= MAX_QUERY_PROMPT_CHARS };
  } catch (err) {
    if (signal?.aborted || err?.name === "AbortError") throw err;
    reportError("Google News query generation", err);
    return { query: "", claimInContext: false };
  }
}

export function cleanGoogleNewsQuery(value, maxTokens = MAX_QUERY_TOKENS) {
  const normalized = String(value || "")
    .normalize("NFKC")
    .replace(/["'`]/g, " ")
    .replace(/[^\p{L}\p{N}%&\-. ]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!normalized) return "";

  const seen = new Set();
  const tokens = [];
  for (const rawToken of normalized.split(" ")) {
    const token = rawToken.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9%]+$/g, "").trim();
    if (!token) continue;
    const shortToken = token.length < 3;
    const numericToken = /^\d+(?:[.,]\d+)?%?$/.test(token);
    // Keep short all-caps acronyms (AI, EU, UN, US, NASA) — they are meaningful
    // search terms even though they fall under the 3-char minimum.
    const upperAcronym = /^[A-Z]{2,5}$/.test(token);
    if (shortToken && !numericToken && !upperAcronym) continue;
    const key = token.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tokens.push(token);
    if (tokens.length >= maxTokens) break;
  }
  return tokens.join(" ").trim();
}
