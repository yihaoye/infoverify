// ---------- Google News: one search, read from its RSS ----------
import { reportError } from "./logging.js";
import { normalizeHostname, safeReadText } from "./utils.js";

export const EDITIONS = {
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

// Returns { items, errorMessage }. Only an aborted search throws, or one without a network.
export async function fetchGoogleNews(query, signal, language) {
  const edition = EDITIONS[language];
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
