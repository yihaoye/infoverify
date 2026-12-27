// ---------- What a check came to, in one word ----------
// It is what the colours stand for:
// - "covered" (green): many publishers report it and none is known to deny it. That is
//   not the same as true.
// - "disputed" (red): publishers call it false. Never used for a low score.
// - "mixed" (grey): a few publishers call it false, most do not.
// - "unclear" (grey): everything else.
// - "failed" (grey too): nothing was searched, so the coverage is not known.
import { COVERED, DISPUTED_SHARE } from "./weights.js";

const BY_VERDICT = { supported: "covered", contradicted: "disputed", unclear: "unclear" };
// Reasons given by analysis.js.
const NOT_SEARCHED = ["newsDenied", "newsFailed"];

// How many publishers call it false. Checks saved by version 0.3.0 only have the articles.
export function denyingCount({ evidence = [], coverage }) {
  return coverage.denyingPublishers ?? evidence.filter(({ stance }) => stance === "contradict").length;
}

export function outcomeOf({ mode, failed, verdict, evidence = [], coverage, overall_score: overall }) {
  if (failed || NOT_SEARCHED.includes(coverage?.reason)) return "failed";
  if (mode === "cloud") return evidence.length > 0 ? BY_VERDICT[verdict] : "unclear";
  // Google's results as they came may be about something else.
  if (!coverage.filtered) return "unclear";
  const denying = denyingCount({ evidence, coverage });
  if (denying > 0) return denying >= coverage.publishers * DISPUTED_SHARE ? "disputed" : "mixed";
  const isCovered = coverage.publishers >= COVERED.minPublishers && overall >= COVERED.minOverall;
  return isCovered ? "covered" : "unclear";
}

// Whether a check that the user did not ask for found something. A single denial may be
// about something else.
const MIN_DENYING = 2;

export function isWorthInterrupting(result) {
  const outcome = outcomeOf(result);
  if (outcome === "covered") return true;
  return ["disputed", "mixed"].includes(outcome) && denyingCount(result) >= MIN_DENYING;
}

// After a day the news may have come.
const CURRENT_MS = 24 * 60 * 60 * 1000;

// An automatic check that found little is then done again.
export function isCurrent({ isAuto, state, result, startedAt }) {
  return !isAuto || state !== "done" || isWorthInterrupting(result) || (outcomeOf(result) !== "failed" && Date.now() - startedAt < CURRENT_MS);
}

// Whether a right-click on the same text may show the result that is there already. Not
// after the settings changed, and not what the user typed in place of the text.
export function isReusable(check, { mode, stanceLabels }) {
  if (!check || check.input.edited || check.mode !== mode || Boolean(check.stanceLabels) !== stanceLabels) return false;
  // The filter may be there now.
  if (check.result?.coverage?.reason === "needsDownload") return false;
  return check.state !== "done" || (outcomeOf(check.result) !== "failed" && Date.now() - check.startedAt < CURRENT_MS);
}
