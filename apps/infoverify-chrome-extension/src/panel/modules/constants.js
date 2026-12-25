// ---------- Shared constants ----------
export const DEBUG_PREFIX = "[InfoVerify]";
export const minLoadingMs = 700;
export const GOOGLE_NEWS_ORIGIN = "https://news.google.com/*";
// Avoid repeated searches for the same claim.
export const googleNewsCacheTtlMs = 15 * 60 * 1000;

// ---------- Cloud AI (BYOK) defaults ----------
// Only Google Gemini is supported for now. The model is user-editable in Options.
export const GEMINI_ORIGIN = "https://generativelanguage.googleapis.com/*";
export const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
export const GEMINI_DEFAULT_MODEL = "gemini-3.5-flash-lite";

export const SUPPORTED_OUTPUT_LANGUAGES = new Set(["en", "es", "ja", "zh"]);
export const OUTPUT_LANGUAGE_LABELS = {
  en: "English",
  es: "Spanish",
  ja: "Japanese",
  zh: "Chinese"
};
