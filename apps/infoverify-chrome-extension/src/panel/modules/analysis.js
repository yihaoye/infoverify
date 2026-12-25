// ---------- Local mode: find news about the claim, on this device ----------
import { googleNewsSummaryEl } from "./dom.js";
import { reportError } from "./logging.js";
import { setProgressStage, skipProgressStage } from "./progress.js";
import { getPreferredOutputLanguage, prepareEnglishAnalysisInput } from "./language.js";
import { isModelReady, preloadModel } from "./local_models.js";
import { scoreRelevance, addSameStory, splitByRelevance, labelStances } from "./judgement.js";
import { localCopy } from "./local_copy.js";
import { searchGoogleNews, summarizeNews } from "./google_news.js";
import { lookupMbfcEntry, annotateSourceCredibility } from "./mbfc.js";
import { buildDeterministicRuleScores } from "./scoring.js";
import { stanceStats, distinctDomains } from "./stance.js";
import { mergeEvidenceLists } from "./evidence.js";
import {
  buildReproducibilitySummary,
  buildCrossValidationSummary,
  buildSpecificitySummary
} from "./summaries.js";

// Most related articles listed and counted; the search returns more candidates
// than that so the relevance filter has something to choose from.
const MAX_RELATED = 8;
// Without the filter only Google's own top results are listed.
const MAX_UNFILTERED = 6;

// Support / contradict labels are off by default (Settings).
export async function stanceLabelsEnabled() {
  const { stanceLabels } = await chrome.storage.sync.get({ stanceLabels: false });
  return stanceLabels === true;
}

// Wall-clock per pipeline step, shown as the tooltip of the total time to find
// the slow one. Steps overlap, so they do not add up to the total.
function createStageTimer() {
  const startedAt = performance.now();
  const stages = {};
  const since = (from) => Math.round(performance.now() - from);
  return {
    async time(name, promise) {
      const from = performance.now();
      try {
        return await promise;
      } finally {
        stages[name] = since(from);
      }
    },
    markSourcesShown() {
      stages.sourcesShown ??= since(startedAt);
    },
    report() {
      return { ...stages, total: since(startedAt) };
    }
  };
}

// Keeps the articles about the claim. `filtered` is false when the model is not
// downloaded or failed; Google's top results are then returned as they are.
async function filterArticles(claim, items, signal) {
  const unfiltered = { related: items.slice(0, MAX_UNFILTERED), offTopic: [], filtered: false };
  if (!(await isModelReady("relevance"))) return { ...unfiltered, reason: "needsDownload" };
  try {
    const scores = await addSameStory(claim, items, await scoreRelevance(claim, items, signal), signal);
    const { related, offTopic } = splitByRelevance(items, scores);
    return { related: related.slice(0, MAX_RELATED), offTopic, filtered: true };
  } catch (err) {
    if (signal?.aborted) throw err;
    reportError("relevance filter", err);
    return { ...unfiltered, reason: "failed" };
  }
}

// `labeled` is false when labels are off, not downloaded, or failed. Losing them
// never discards the articles.
async function labelArticles(claim, articles, signal) {
  if (!articles.filtered || articles.related.length === 0) return { ...articles, labeled: false };
  if (!(await stanceLabelsEnabled()) || !(await isModelReady("stance"))) return { ...articles, labeled: false };
  setProgressStage("labeling");
  try {
    return { ...articles, related: await labelStances(claim, articles.related, signal), labeled: true };
  } catch (err) {
    if (signal?.aborted) throw err;
    reportError("stance labels", err);
    return { ...articles, labeled: false };
  }
}

// Says what was found, never whether the claim is true.
function describeCoverage(articles, errorMessage, copy) {
  const { related, offTopic, filtered, labeled, reason } = articles;
  const found = related.length > 0;
  const lines = [];
  if (!found) lines.push(errorMessage ? copy.newsFailed : copy.noneFound);
  else if (filtered) lines.push(copy.found(related.length, distinctDomains(related)));
  else lines.push(copy.foundUnfiltered(related.length, distinctDomains(related)));
  if (offTopic.length > 0) lines.push(copy.hidden(offTopic.length));
  if (labeled) {
    const { support, contradict } = stanceStats(related);
    lines.push(support + contradict > 0 ? copy.labels(support, contradict) : copy.noLabels);
  }
  return {
    verdict_label: found ? (filtered ? copy.pill.related : copy.pill.unfiltered) : errorMessage ? copy.pill.failed : copy.pill.none,
    summary: lines.join("\n"),
    rationale: filtered ? "" : copy.reason[reason] || ""
  };
}

// `onSources(sources)` shows articles as soon as they are found, and again once
// the unrelated ones are filtered out.
export async function runLocalAnalysis(input, signal, { onSources } = {}) {
  const outputLanguage = await getPreferredOutputLanguage();
  const copy = localCopy(outputLanguage);
  const timer = createStageTimer();
  // Loading takes seconds after a pause; do it while Google News is searched.
  void isModelReady("relevance").then((ready) => ready && preloadModel("relevance"));
  if (!(await stanceLabelsEnabled()) || !(await isModelReady("stance"))) skipProgressStage("labeling");

  const preparedInput = await timer.time("inputTranslation", prepareEnglishAnalysisInput(input, signal));
  signal?.throwIfAborted();
  setProgressStage("news");
  googleNewsSummaryEl.textContent = "Searching Google News...";
  const news = await timer.time("newsFetch", searchGoogleNews(preparedInput, signal, outputLanguage));

  const showSources = (items, summary) => {
    if (items.length === 0) return;
    timer.markSourcesShown();
    onSources?.({ evidence: mergeEvidenceLists([], items, preparedInput), news_query: news.query, summary });
  };
  showSources(news.items.slice(0, MAX_UNFILTERED), copy.filtering);

  setProgressStage("filtering");
  const claim = { original: preparedInput.sourceSelectionText, english: preparedInput.selectionText };
  const filtered = await timer.time("filtering", filterArticles(claim, news.items, signal));
  showSources([...filtered.related, ...filtered.offTopic], copy.filtered(filtered.related.length));

  const [articles, mbfcEntry] = await Promise.all([
    timer.time("labeling", labelArticles(claim, filtered, signal)),
    lookupMbfcEntry(preparedInput.url || "")
  ]);
  const related = await annotateSourceCredibility(articles.related);
  // Only related articles count towards the scores.
  const bundle = { items: related };
  return {
    ...describeCoverage(articles, news.errorMessage, copy),
    rule_scores: buildDeterministicRuleScores(preparedInput, bundle, mbfcEntry),
    rule_notes: null,
    evidence: mergeEvidenceLists([], [...related, ...articles.offTopic], preparedInput),
    rules_only: !articles.filtered,
    news_query: news.query,
    news_summary: summarizeNews(news, related, outputLanguage),
    reproducibility_summary: buildReproducibilitySummary(bundle, mbfcEntry, outputLanguage),
    cross_validation_summary: buildCrossValidationSummary(bundle, outputLanguage, { showStances: articles.labeled }),
    specificity_summary: buildSpecificitySummary(preparedInput, outputLanguage),
    timings: timer.report()
  };
}
