// ---------- Shared constants ----------
export const DEBUG_PREFIX = "[InfoVerify]";
export const GOOGLE_NEWS_ORIGIN = "https://news.google.com/*";
// Avoid repeated searches for the same claim.
export const googleNewsCacheTtlMs = 15 * 60 * 1000;

export const SUPPORTED_OUTPUT_LANGUAGES = new Set(["en", "es", "ja", "zh"]);
