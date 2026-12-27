// ---------- What a check came to, in one word ----------
// It is what the colours stand for:
// - "covered" (green): many publishers report it and none is known to deny it. That is
//   not the same as true.
// - "disputed" (red): publishers call it false. Never used for a low score.
// - "mixed" (grey): a few publishers call it false, most do not.
// - "unclear" (grey): everything else.
// - "failed" (grey too): nothing was searched, so the coverage is not known.
import { COVERED, DISPUTED_SHARE } from "./weights.js";

// Reasons given by analysis.js.
const NOT_SEARCHED = ["newsDenied", "newsFailed"];

// In place of a result, for a check that did not finish.
export const failedResult = (reason) => ({ failed: true, summary: reason });

// How many publishers call it false. Checks saved by version 0.3.0 only have the articles.
export function denyingCount({ evidence = [], coverage }) {
  return coverage.denyingPublishers ?? evidence.filter(({ stance }) => stance === "contradict").length;
}

export function outcomeOf({ failed, evidence = [], coverage, overall_score: overall }) {
  if (failed || NOT_SEARCHED.includes(coverage?.reason)) return "failed";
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

// ---------- How long a result counts ----------
// News changes, so no result counts for good. A denial often comes hours after the first
// reports, so green, which is the worst to be wrong about, counts for the shortest time.
// Not measured: a choice between old results and more searches. A text is only searched
// again when it is read again.
const HOUR_MS = 60 * 60 * 1000;
const VALID_MS = { covered: 6 * HOUR_MS, disputed: 24 * HOUR_MS, mixed: 24 * HOUR_MS, unclear: 24 * HOUR_MS, failed: 0 };
export const SHORTEST_VALID_MS = VALID_MS.covered;

// When the result of a finished check ends to count, in the time of Date.now().
export const expiryOf = ({ result, startedAt }) => startedAt + VALID_MS[outcomeOf(result)];

const isFresh = (check) => check.state !== "done" || Date.now() < expiryOf(check);

// Whether a mark is still shown. What the user had checked stays theirs; the mark then says
// how old it is.
export const isCurrent = (check) => !check.isAuto || isFresh(check);

export const isOutdated = (check) => !isFresh(check);

// Whether a right-click on the same text may show the result that is there already. Not
// after the settings changed, and not what the user typed in place of the text.
export function isReusable(check, { stanceLabels }) {
  if (!check || check.input.edited || Boolean(check.stanceLabels) !== stanceLabels) return false;
  // The filter may be there now.
  if (check.result?.coverage?.reason === "needsDownload") return false;
  return isFresh(check);
}
