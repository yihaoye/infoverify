// ---------- What a check came to, in one word ----------
// It is what the colours stand for:
// - "covered" (green): many publishers report it and none is known to deny it. That is
//   not the same as true.
// - "disputed" (red): publishers call it false. Never used for a low score.
// - "unclear" (grey): everything else.
// - "failed" (grey too): nothing was searched, so the coverage is not known.
import { stanceStats } from "./stance.js";
import { COVERED } from "./weights.js";

const BY_VERDICT = { supported: "covered", contradicted: "disputed", unclear: "unclear" };
// Reasons given by analysis.js.
const NOT_SEARCHED = ["newsDenied", "newsFailed"];

export function outcomeOf({ mode, failed, verdict, evidence = [], coverage, overall_score: overall }) {
  if (failed || NOT_SEARCHED.includes(coverage?.reason)) return "failed";
  if (mode === "cloud") return evidence.length > 0 ? BY_VERDICT[verdict] : "unclear";
  // Google's results as they came may be about something else.
  if (!coverage.filtered) return "unclear";
  const related = evidence.filter(({ stance }) => stance !== "irrelevant");
  if (stanceStats(related).contradict > 0) return "disputed";
  const isCovered = coverage.publishers >= COVERED.minPublishers && overall >= COVERED.minOverall;
  return isCovered ? "covered" : "unclear";
}
