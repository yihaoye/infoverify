// ---------- Generic helpers with no dependencies ----------
// Evidence URLs come from model / API output, so only web links are clickable.
export function safeHref(url) {
  try {
    const parsed = new URL(String(url || ""));
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : "#";
  } catch {
    return "#";
  }
}

export function normalizeHostname(url) {
  try {
    return new URL(url).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return String(url || "").trim().replace(/^www\./i, "").toLowerCase();
  }
}

export function getAnalysisText(input) {
  const analysisText = String(input?.analysisText || "").trim();
  if (analysisText) return analysisText;
  const selection = String(input?.selectionText || "").trim();
  return selection;
}

// Words, counting two CJK characters as one.
export function textUnits(text) {
  const cjk = (text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu) || []).length;
  return text.split(/\s+/).filter(Boolean).length + cjk / 2;
}

export function countDistinctValues(values) {
  return new Set(values.filter(Boolean)).size;
}

// Sentinel returned by formatDateOnly when a date is missing or unparsable.
export const UNKNOWN_DATE = "unknown";

export function formatDateOnly(value) {
  if (!value) return UNKNOWN_DATE;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return UNKNOWN_DATE;
  return parsed.toISOString().slice(0, 10);
}

export function clamp(v, lo, hi) {
  if (v < lo) return lo;
  if (v > hi) return hi;
  return v;
}

export function formatError(err) {
  const message = String(err?.message || err || "Unknown error");
  return `Analysis unavailable: ${message}`;
}

export function sanitizeModelText(value) {
  const text = String(value || "")
    .replace(/^﻿/, "")
    .trim();
  if (!text) return "";

  const fenced = text.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const candidate = fenced ? fenced[1].trim() : text;
  try {
    const parsed = JSON.parse(candidate);
    if (Array.isArray(parsed)) {
      return parsed.map((item) => sanitizeModelText(item)).filter(Boolean).join(" ");
    }
    if (parsed && typeof parsed === "object") {
      return sanitizeModelText(parsed.summary || parsed.rationale || parsed.message || parsed.text || "");
    }
    if (typeof parsed === "string") return parsed.trim();
  } catch {
    // Plain text is the expected UI format.
  }
  return text;
}

export async function safeReadText(resp) {
  try {
    return await resp.text();
  } catch {
    return "";
  }
}
