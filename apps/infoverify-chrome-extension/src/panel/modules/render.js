// ---------- Panel mode buttons, loading state, and result rendering ----------
import { minLoadingMs } from "./constants.js";
import { state } from "./state.js";
import {
  elapsedEl,
  thinkingBannerEl,
  thinkingHintEl,
  verdictPillEl,
  confidenceEl,
  summaryEl,
  conclusionReasonEl,
  rationaleEl,
  reproScoreEl,
  crossScoreEl,
  detailScoreEl,
  reproSummaryEl,
  reproNoteEl,
  crossSummaryEl,
  crossNoteEl,
  detailSummaryEl,
  detailNoteEl,
  evidenceEl,
  googleNewsSummaryEl,
  googleNewsQueryEl,
  newsQueryLabelEl,
  newsSummaryLabelEl,
  modePillEl
} from "./dom.js";
import { setStatus } from "./logging.js";
import { normalizeRuleScores, formatScore } from "./normalize.js";
import { startProgress, finishProgress } from "./progress.js";

// `rulesOnly`: the shown result was produced without the relevance filter.
export function updateModePill(mode = "local", rulesOnly = false) {
  modePillEl.textContent = mode === "cloud" ? "Cloud AI" : rulesOnly ? "Rules only" : "Local AI";
}

// While loading, the "Thinking" banner shows the step, elapsed time, and a
// progress bar; the status line stays empty until the run ends.
export function setLoading(loading, mode = "local") {
  if (loading) {
    if (state.loadingHideTimer) {
      window.clearTimeout(state.loadingHideTimer);
      state.loadingHideTimer = 0;
    }
    state.loadingStartAt = performance.now();
    startProgress(mode);
    // Cold-start note applies to the on-device model only.
    thinkingHintEl.hidden = mode === "cloud";
    thinkingBannerEl.classList.add("active");
    setStatus("");
    elapsedEl.textContent = "";
    elapsedEl.removeAttribute("title");
    updateModePill(mode);
    return;
  }

  finishProgress();
  const elapsed = performance.now() - state.loadingStartAt;
  const remaining = Math.max(0, minLoadingMs - elapsed);
  state.loadingHideTimer = window.setTimeout(() => {
    thinkingBannerEl.classList.remove("active");
    state.loadingHideTimer = 0;
  }, remaining);
}

const STAGE_LABELS = {
  sourcesShown: "First sources shown after",
  inputTranslation: "Translate input",
  newsFetch: "Google News",
  filtering: "Relevance filter (incl. loading)",
  labeling: "Support / contradict labels"
};

function formatSeconds(ms) {
  return `${(ms / 1000).toFixed(1)}s`;
}

// Total run time next to "Done"; the per-stage breakdown (local mode only) is
// kept as its tooltip for troubleshooting. Stages under 50 ms are omitted.
function renderTimings(payload) {
  elapsedEl.textContent = payload.elapsed_ms ? formatSeconds(payload.elapsed_ms) : "";
  const timings = payload.timings || {};
  const stages = Object.entries(timings)
    .filter(([name, ms]) => STAGE_LABELS[name] && ms >= 50)
    .map(([name, ms]) => `${STAGE_LABELS[name]} ${formatSeconds(ms)}`);
  if (stages.length) elapsedEl.title = stages.join("\n");
  else elapsedEl.removeAttribute("title");
}

// Clears the result cards back to their placeholder state at the start of a run.
export function resetResultsView(mode = "local") {
  setVerdict("—");
  summaryEl.textContent = "—";
  rationaleEl.textContent = "—";
  conclusionReasonEl.hidden = true;
  renderRuleScores(null, null);
  renderEvidence([]);
  googleNewsQueryEl.textContent = "—";
  googleNewsSummaryEl.textContent = "—";
  newsQueryLabelEl.textContent = mode === "cloud" ? "Google Search queries" : "Google News query";
  newsSummaryLabelEl.textContent = mode === "cloud" ? "Google Search grounding" : "Google News cross-validation";
}

export function renderVerification(payload) {
  setLoading(false);
  setStatus("Done");
  renderTimings(payload);
  renderResultCards(payload);
}

// Articles found so far, before the unrelated ones are filtered out. The scores
// stay blank: a number that later flips would mislead.
export function renderSources(sources) {
  summaryEl.textContent = sources.summary || "…";
  renderEvidence(sources.evidence, true);
  googleNewsQueryEl.textContent = sources.news_query || "—";
  googleNewsSummaryEl.textContent = sources.news_summary || "—";
}

function renderResultCards(payload) {
  const mode = payload?.mode === "cloud" ? "cloud" : "local";
  updateModePill(mode, payload?.rules_only);
  // Local mode only says what was found, so it shows no verdict or credibility.
  setVerdict(payload.verdict_label || payload.verdict, payload.confidence);
  if (mode === "local") confidenceEl.textContent = "";
  summaryEl.textContent = payload.summary || "—";
  const rationale = String(payload.rationale || "").trim();
  const summary = String(payload.summary || "").trim();
  rationaleEl.textContent = rationale || "—";
  conclusionReasonEl.hidden = !rationale || rationale === summary;
  renderRuleScores(payload.rule_scores || null, payload.rule_notes || null, {
    specificity: payload.specificity_summary || "",
    cross_validation: payload.cross_validation_summary || "",
    reproducibility: payload.reproducibility_summary || ""
  });
  renderEvidence(payload.evidence, mode === "local");
  newsQueryLabelEl.textContent = mode === "cloud" ? "Google Search queries" : "Google News query";
  newsSummaryLabelEl.textContent = mode === "cloud" ? "Google Search grounding" : "Google News cross-validation";
  googleNewsQueryEl.textContent = payload.news_query || "—";
  googleNewsSummaryEl.textContent = payload.news_summary || "—";
}

export function renderRuleScores(ruleScores, ruleNotes, extraContext = {}) {
  // No scores yet (run in progress): show "—", not a misleading 0%.
  const scores = ruleScores ? normalizeRuleScores(ruleScores) : {};
  reproScoreEl.textContent = formatScore(scores.reproducibility);
  crossScoreEl.textContent = formatScore(scores.cross_validation);
  detailScoreEl.textContent = formatScore(scores.detail_richness);

  reproSummaryEl.textContent = extraContext.reproducibility || "—";
  crossSummaryEl.textContent = extraContext.cross_validation || "—";
  detailSummaryEl.textContent = extraContext.specificity || "—";

  // Model-written notes only exist in cloud mode; hide the box otherwise.
  setNote(reproNoteEl, ruleNotes?.reproducibility);
  setNote(crossNoteEl, ruleNotes?.cross_validation);
  setNote(detailNoteEl, ruleNotes?.detail_richness);
}

function setNote(el, text) {
  el.textContent = text || "";
  el.hidden = !text;
}

export function setVerdict(verdict, confidence) {
  verdictPillEl.className = "pill";
  verdictPillEl.textContent = verdict || "—";
  if (verdict === "supported") verdictPillEl.classList.add("good");
  else if (verdict === "contradicted") verdictPillEl.classList.add("bad");
  else if (verdict === "unclear") verdictPillEl.classList.add("warn");

  confidenceEl.textContent =
    typeof confidence === "number" ? `Credibility ${(confidence * 100).toFixed(0)}%` : "—";
}

const STANCE_TAGS = {
  support: { label: "Supports", tone: "good" },
  contradict: { label: "Contradicts", tone: "bad" },
  irrelevant: { label: "Off-topic", tone: "" }
};
const STANCE_ORDER = { contradict: 0, support: 1, unknown: 2, related: 2, irrelevant: 3 };

// Evidence URLs come from model / API output, so only web links are clickable.
function safeHref(url) {
  try {
    const parsed = new URL(String(url || ""));
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : "#";
  } catch {
    return "#";
  }
}

let renderedEvidenceKey = "";

// `tentative`: labels come from the small local model, so they are hedged.
export function renderEvidence(evidence, tentative = false) {
  // Leave an unchanged list alone, so
  // a link being clicked or text being selected is not replaced mid-action.
  const key = JSON.stringify(evidence || []);
  if (key === renderedEvidenceKey) return;
  renderedEvidenceKey = key;

  evidenceEl.innerHTML = "";
  if (!Array.isArray(evidence) || evidence.length === 0) {
    evidenceEl.textContent = "—";
    return;
  }

  // Contradicting evidence first (most decision-relevant), off-topic hits last.
  const ordered = [...evidence].sort(
    (left, right) => (STANCE_ORDER[left.stance] ?? 2) - (STANCE_ORDER[right.stance] ?? 2)
  );
  // The filter can be wrong, so what it removed stays reachable.
  const folded = document.createElement("details");
  folded.className = "evidenceFolded";
  // Nothing passed the filter: show the closest results rather than an empty list.
  folded.open = ordered.every((item) => item.stance === "irrelevant");
  const foldedTitle = document.createElement("summary");
  foldedTitle.textContent = `Probably unrelated (${ordered.filter((item) => item.stance === "irrelevant").length})`;
  folded.appendChild(foldedTitle);
  for (const item of ordered) {
    const wrap = document.createElement("div");
    wrap.className = item.stance === "irrelevant" ? "evidenceItem irrelevant" : "evidenceItem";

    const title = document.createElement("div");
    title.className = "evidenceTitle";
    // Tentative off-topic items are already under "Probably unrelated".
    const tag = tentative && item.stance === "irrelevant" ? null : STANCE_TAGS[item.stance];
    if (tag) {
      const pill = document.createElement("span");
      pill.className = tag.tone ? `pill stancePill ${tag.tone}` : "pill stancePill";
      pill.textContent = tentative && tag.tone ? `Likely ${tag.label.toLowerCase()}` : tag.label;
      title.appendChild(pill);
    }
    const a = document.createElement("a");
    a.href = safeHref(item.url);
    a.target = "_blank";
    a.rel = "noreferrer";
    a.textContent = item.title || item.url || "Evidence";
    title.appendChild(a);

    const quote = document.createElement("div");
    quote.className = "evidenceQuote";
    quote.textContent = [item.byline, item.quote].filter(Boolean).join("\n");

    wrap.appendChild(title);
    wrap.appendChild(quote);
    (tentative && item.stance === "irrelevant" ? folded : evidenceEl).appendChild(wrap);
  }
  if (folded.children.length > 1) evidenceEl.appendChild(folded);
}
