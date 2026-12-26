// ---------- Normalization of model output, verdicts, and parsed payloads ----------
import { clamp, sanitizeModelText } from "./utils.js";

export function normalizeResult(payload, mode) {
  return {
    mode,
    // Cloud mode only; local mode reports what was found instead.
    verdict: normalizeVerdict(payload.verdict),
    summary: sanitizeModelText(payload.summary),
    rule_scores: normalizeRuleScores(payload.rule_scores),
    score_details: payload.score_details,
    reputation: payload.reputation,
    facts: payload.facts ?? null,
    checked: String(payload.checked || ""),
    // null when there was too little to score.
    overall_score: payload.overall_score == null ? null : normalizeConfidence(payload.overall_score),
    rule_notes: normalizeRuleNotes(payload.rule_notes),
    evidence: payload.evidence,
    news_query: String(payload.news_query || ""),
    coverage: payload.coverage || null
  };
}

export function errorResult({ mode, message, needsSettings = false }) {
  return { mode, failed: true, summary: message, needs_settings: needsSettings };
}

function normalizeRuleScores(scores) {
  return {
    // null when no source has a rating.
    source_reputation: scores.source_reputation == null ? null : normalizeConfidence(scores.source_reputation),
    cross_validation: normalizeConfidence(scores.cross_validation),
    // null when the language is not covered and there is no translation.
    detail_richness: scores.detail_richness == null ? null : normalizeConfidence(scores.detail_richness)
  };
}

export function normalizeRuleNotes(ruleNotes) {
  if (!ruleNotes || typeof ruleNotes !== "object") return null;
  return {
    cross_validation: sanitizeModelText(ruleNotes.cross_validation || ruleNotes.cross || ""),
    detail_richness: sanitizeModelText(ruleNotes.detail_richness || ruleNotes.detail || "")
  };
}

export function normalizeVerdict(verdict) {
  const value = String(verdict || "").toLowerCase();
  if (value === "supported" || value === "contradicted" || value === "unclear") {
    return value;
  }
  return "unclear";
}

function normalizeConfidence(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return clamp(num, 0, 1);
}

export function parseAssessmentJson(raw) {
  const text = String(raw || "").trim();
  if (!text) return null;

  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  let candidate = fenced ? fenced[1].trim() : text;
  const first = candidate.indexOf("{");
  const last = candidate.lastIndexOf("}");
  if (first >= 0 && last > first) {
    candidate = candidate.slice(first, last + 1);
  }

  try {
    return JSON.parse(candidate);
  } catch {
    return null;
  }
}
