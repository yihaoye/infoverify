// ---------- Local mode: find news about the claim, on this device ----------
import { reportError } from "./logging.js";
import { prepareEnglishAnalysisInput } from "./language.js";
import { isModelReady, preloadModel } from "./local_models.js";
import { scoreRelevance, addSameStory, splitByRelevance, labelStances, markDenials } from "./judgement.js";
import { searchGoogleNews } from "./google_news.js";
import { findFacts, focusOnFacts, isLongText } from "./facts.js";
import { rateSite } from "./site_rating.js";
import { buildDeterministicRuleScores, overallScore } from "./scoring.js";
import { MIN_SCORED_PUBLISHERS } from "./weights.js";
import { stanceStats, distinctDomains } from "./stance.js";
import { mergeEvidence } from "./evidence.js";

// Most related articles listed and counted; the search returns more candidates
// than that so the relevance filter has something to choose from.
const MAX_RELATED = 8;
// Without the filter only Google's own top results are listed.
const MAX_UNFILTERED = 6;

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

// What was found, never whether the claim is true. `translationPending` is the
// language Chrome still has to download, or "". `opinion`: the text states no fact.
function describeCoverage({ related, filtered, labeled, reason }, news, translationPending, opinion) {
  return {
    related: related.length,
    publishers: distinctDomains(related),
    filtered,
    labeled,
    denials: labeled ? 0 : stanceStats(related).contradict,
    reason: news.denied ? "newsDenied" : related.length === 0 && news.errorMessage ? "newsFailed" : filtered ? "" : reason,
    translationPending,
    opinion
  };
}

// `onUpdate` receives each stage as it starts.
export async function runLocalAnalysis(input, settings, signal, onUpdate) {
  // Loading takes seconds after a pause; do it while Google News is searched.
  void isModelReady("relevance").then((ready) => ready && preloadModel("relevance"));

  // May download the website lists, so it runs next to everything else.
  const siteRating = rateSite(input.url, signal);
  // Handled where it is awaited; a check that is replaced earlier never gets there.
  siteRating.catch(() => {});

  const preparedInput = await prepareEnglishAnalysisInput(input);
  signal?.throwIfAborted();
  onUpdate({ stage: "news" });
  const { sourceSelectionText: original, selectionText: english, analysisLanguage: language } = preparedInput;
  const found = findFacts({ original, english, language });
  const news = await searchGoogleNews(preparedInput, found, signal, settings);

  onUpdate({ stage: "filtering" });
  // Headlines report facts, so a long text is compared by those alone.
  const claim = {
    original: focusOnFacts(original, found.facts),
    english: focusOnFacts(english, found.english),
    isLong: isLongText(original)
  };
  const filtered = await filterArticles(claim, news.items, signal);
  const canLabel = settings.stanceLabels && await isModelReady("stance");
  const [articles, site] = await Promise.all([
    labelArticles(claim, filtered, canLabel, signal, onUpdate),
    siteRating
  ]);
  const related = markDenials({ original, english }, articles.related);
  // Only related articles count towards the scores.
  const { scores, details } = buildDeterministicRuleScores(found, { items: related }, site);
  // Unfiltered articles may be about something else, and one publisher says too
  // little: a low score would then read as "false".
  const scored = articles.filtered && distinctDomains(related) >= MIN_SCORED_PUBLISHERS;
  return {
    coverage: describeCoverage({ ...articles, related }, news, preparedInput.translationPending, found.opinion),
    rule_scores: scores,
    score_details: details,
    site,
    facts: found.facts?.map((fact) => fact.text) ?? null,
    overall_score: scored ? overallScore(scores) : null,
    evidence: mergeEvidence([...related, ...articles.offTopic], preparedInput),
    news_query: news.query
  };
}
