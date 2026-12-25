// ---------- Local mode: find news about the claim, on this device ----------
import { reportError } from "./logging.js";
import { prepareEnglishAnalysisInput } from "./language.js";
import { isModelReady, preloadModel } from "./local_models.js";
import { scoreRelevance, addSameStory, splitByRelevance, labelStances, markDenials } from "./judgement.js";
import { localCopy } from "./local_copy.js";
import { searchGoogleNews, summarizeNews } from "./google_news.js";
import { lookupMbfcEntry, annotateSourceCredibility } from "./mbfc.js";
import { buildDeterministicRuleScores, overallScore } from "./scoring.js";
import { MIN_SCORED_PUBLISHERS } from "./weights.js";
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
async function labelArticles(claim, articles, canLabel, signal, onUpdate) {
  if (!canLabel || !articles.filtered || articles.related.length === 0) return { ...articles, labeled: false };
  onUpdate({ stage: "labeling" });
  try {
    return { ...articles, related: await labelStances(claim, articles.related, signal), labeled: true };
  } catch (err) {
    if (signal?.aborted) throw err;
    reportError("stance labels", err);
    return { ...articles, labeled: false };
  }
}

// Says what was found, never whether the claim is true.
function describeCoverage(articles, news, translationPending, copy) {
  const { errorMessage } = news;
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
  } else if (filtered && found) {
    const { contradict } = stanceStats(related);
    lines.push(contradict > 0 ? copy.denials(contradict) : copy.stanceUnknown);
  }
  return {
    verdict_label: found ? (filtered ? copy.pill.related : copy.pill.unfiltered) : errorMessage ? copy.pill.failed : copy.pill.none,
    summary: lines.join("\n"),
    rationale: [filtered ? "" : copy.reason[reason], translationPending ? copy.reason.translationPending : ""].filter(Boolean).join("\n"),
    coverage: {
      related: related.length,
      publishers: distinctDomains(related),
      filtered,
      labeled,
      denials: labeled ? 0 : stanceStats(related).contradict,
      reason: news.denied ? "newsDenied" : !found && errorMessage ? "newsFailed" : filtered ? "" : reason,
      translationPending: Boolean(translationPending)
    }
  };
}

// `onUpdate` receives the stage that starts, stages that will not run, and the
// articles: as soon as they are found, and again once unrelated ones are filtered
// out.
export async function runLocalAnalysis(input, settings, signal, onUpdate) {
  const { outputLanguage } = settings;
  const copy = localCopy(outputLanguage);
  const timer = createStageTimer();
  // Loading takes seconds after a pause; do it while Google News is searched.
  void isModelReady("relevance").then((ready) => ready && preloadModel("relevance"));
  const canLabel = settings.stanceLabels && await isModelReady("stance");
  if (!canLabel) onUpdate({ skippedStages: ["labeling"] });

  const preparedInput = await timer.time("inputTranslation", prepareEnglishAnalysisInput(input, signal));
  signal?.throwIfAborted();
  onUpdate({ stage: "news" });
  const news = await timer.time("newsFetch", searchGoogleNews(preparedInput, signal, settings));

  const showSources = (items, summary) => {
    if (items.length === 0) return;
    timer.markSourcesShown();
    onUpdate({ sources: { evidence: mergeEvidenceLists([], items, preparedInput), news_query: news.query, summary } });
  };
  showSources(news.items.slice(0, MAX_UNFILTERED), copy.filtering);

  onUpdate({ stage: "filtering" });
  const claim = { original: preparedInput.sourceSelectionText, english: preparedInput.selectionText };
  const filtered = await timer.time("filtering", filterArticles(claim, news.items, signal));
  showSources([...filtered.related, ...filtered.offTopic], copy.filtered(filtered.related.length));

  const [articles, mbfcEntry] = await Promise.all([
    timer.time("labeling", labelArticles(claim, filtered, canLabel, signal, onUpdate)),
    lookupMbfcEntry(preparedInput.url || "")
  ]);
  articles.related = await annotateSourceCredibility(markDenials(claim, articles.related));
  const { related } = articles;
  // Only related articles count towards the scores.
  const bundle = { items: related };
  const { scores, details } = buildDeterministicRuleScores(preparedInput, bundle, mbfcEntry);
  // Unfiltered articles may be about something else, and one publisher says too
  // little: a low score would then read as "false".
  const scored = articles.filtered && distinctDomains(related) >= MIN_SCORED_PUBLISHERS;
  return {
    ...describeCoverage(articles, news, preparedInput.translationPending, copy),
    rule_scores: scored ? scores : { ...scores, cross_validation: null, reproducibility: null },
    score_details: details,
    overall_score: scored ? overallScore(scores) : null,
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
