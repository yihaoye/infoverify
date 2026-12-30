// ---------- Shared constants ----------
export const DEBUG_PREFIX = "[InfoVerify]";
export const GOOGLE_NEWS_ORIGIN = "https://news.google.com/*";
// Avoid repeated searches for the same claim.
export const googleNewsCacheTtlMs = 15 * 60 * 1000;

// Injected into a page, in this order.
export const CARD_SCRIPTS = ["src/theme.js", "src/card/card.js"];
export const MARK_SCRIPTS = [...CARD_SCRIPTS, "src/page/preview.js", "src/page/marks.js"];

export const SUPPORTED_OUTPUT_LANGUAGES = new Set(["en", "es", "ja", "zh"]);
