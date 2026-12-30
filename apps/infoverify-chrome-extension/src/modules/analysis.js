// ---------- A check: find news about the claim, on this device ----------
import { reportError } from "./logging.js";
import { prepareEnglishAnalysisInput, translateResult } from "./language.js";
import { isModelReady, preloadModel } from "./local_models.js";
import { partsOf } from "./model_files.js";
import { RELEVANCE_THRESHOLD, matchParts, scoreRelevance, addSameStory, splitByRelevance, labelStances } from "./judgement.js";
import { searchNews, searchOlder, searchOlderQueries, searchSentences, addSearches, editionsOf } from "./news_search.js";
import { pastPeriod } from "./dates.js";
import { findFacts, focusOnFacts, isLongText } from "./facts.js";
import { headlineOf } from "./keywords.js";
import { canFindPoint, choosePoints, findCandidates } from "./statement.js";
import { startRating, rateSources } from "./site_rating.js";
import { scoreByRules } from "./scoring.js";
import { MIN_SCORED_PUBLISHERS } from "./weights.js";
import { stanceStats, distinctDomains } from "./stance.js";
import { mergeEvidence } from "./evidence.js";
import { findExcerpts } from "./excerpts.js";
import { normalizeHostname } from "./utils.js";
import { claimToLookUp, findInWikipedia, isWikipedia } from "./wikipedia.js";

// Most related articles listed and counted; the search returns more candidates
// than that so the relevance filter has something to choose from.
const MAX_RELATED = 8;
// Without the filter only Google's own top results are listed.
const MAX_UNFILTERED = 6;

// Keeps the articles about the claim. `filtered` is false when the model is not
// downloaded or failed; Google's top results are then returned as they are. `part` of an
// article is the part of the claim that it matches, if it matches any directly, and
// `statement` the statement of the claim that comes closest to it.
async function filterArticles(claim, items, signal) {
  const unfiltered = { related: items.slice(0, MAX_UNFILTERED), offTopic: [], filtered: false };
  if (!(await isModelReady("relevance"))) return { ...unfiltered, reason: "needsDownload" };
  try {
    const matches = await matchParts(claim, items, signal);
    const scores = await addSameStory(claim, items, matches.map(({ score }) => score), signal);
    const matched = items.map((item, index) => ({ ...item, part: matches[index].score >= RELEVANCE_THRESHOLD ? matches[index].part : "", statement: matches[index].statement }));
    const { related, offTopic } = splitByRelevance(matched, scores);
    return { related: related.slice(0, MAX_RELATED), offTopic, filtered: true };
  } catch (err) {
    if (signal?.aborted) throw err;
    reportError("relevance filter", err);
    return { ...unfiltered, reason: "failed" };
  }
}

// `labeled` is false when their model is not downloaded yet, or failed. Losing the labels
// never discards the articles.
async function labelArticles(claim, articles, signal, onUpdate) {
  if (!articles.filtered || articles.related.length === 0 || !(await isModelReady("stance"))) return { ...articles, labeled: false };
  onUpdate({ stage: "labeling" });
  try {
    return { ...articles, related: await labelStances(claim, articles.related, signal), labeled: true };
  } catch (err) {
    if (signal?.aborted) throw err;
    reportError("stance labels", err);
    return { ...articles, labeled: false };
  }
}

// GDELT, where the headlines come from, is at most some hours behind.
const NEWS_DELAY_MS = 24 * 60 * 60 * 1000;

// What was found, never whether the claim is true. `translationPending` is the
// language Chrome still has to download, or "". `opinion`: the text states no fact.
// `incomplete`: some searches failed, so there may be more, also denials.
function describeCoverage({ related, filtered, labeled, reason }, news, { isEnglish, translationPending }, opinion, incomplete) {
  const { supportDomains, contradictDomains } = stanceStats(related);
  return {
    related: related.length,
    publishers: distinctDomains(related),
    supportingPublishers: supportDomains,
    denyingPublishers: contradictDomains,
    inWikipedia: related.some((item) => isWikipedia(item) && item.stance === "support"),
    filtered,
    labeled,
    reason: !isEnglish ? "untranslated" : related.length === 0 && news.errorMessage ? "newsFailed" : filtered ? "" : reason,
    translationPending,
    opinion,
    incomplete,
    // The day on which the news on this device ends, if that is some time ago.
    newsUntil: news.until < Date.now() - NEWS_DELAY_MS ? new Date(news.until).toISOString() : ""
  };
}

// Headlines report facts, so a long text is compared by those alone.
const claimFromFacts = (text, facts) => ({ text: focusOnFacts(text, facts), isLong: isLongText(text), isList: isLongText(text) });

// What the card says is being checked, as a list of sentences. Empty for a short text, which is
// checked as it is.
function describeChecked(text, facts, statement) {
  const checked = statement || (isLongText(text) ? (facts || []).map((fact) => fact.text) : []);
  return checked.map((sentence) => /[.!?]["'’”]?$/.test(sentence) ? sentence : `${sentence}.`);
}

// The parts of a long text that were checked: { text, sentence }, as compared with the
// articles and as it stands in the text. null when the text was checked as a whole.
function checkedParts(text, claim, chosen) {
  if (chosen) return chosen.map(({ text: checked, sentence = checked }) => ({ text: checked, sentence }));
  return isLongText(text) ? claim.text.split("\n").map((part) => ({ text: part, sentence: part })) : null;
}

// With fewer publishers in the news of the last days, a text may be about something older. The
// headlines from before are on a website and take longer to search.
const ENOUGH_PUBLISHERS = 3;
const MAX_OLDER_SEARCHES = 2;

// Six sentences with eight articles each: comparing every part of them would take long.
const PARTS_FOR_CHOICE = 1;

// The sentences to check in a long text, each with what its search found:
// the page's headline if it fits, then the point of the text. `chosen` is empty when it
// failed; the rules then decide alone. `incomplete`: a search failed, for whichever sentence.
async function findStatement(input, signal, settings) {
  try {
    const headline = headlineOf(input.selectionText, input.title);
    const candidates = await findCandidates(input.selectionText, Boolean(headline), signal, editionsOf(input).length);
    const sentences = [...(headline ? [{ text: headline }] : []), ...candidates];
    const searches = await searchSentences(sentences, input, signal, settings);
    const results = sentences.map(({ text }, index) => ({ text, search: searches[index] }));
    const forHeadline = headline ? results.shift() : null;
    const matched = [];
    for (const [index, { text, search }] of results.entries()) {
      const scores = await scoreRelevance({ text, originalOf: input.originalOf }, search.items, signal, PARTS_FOR_CHOICE);
      matched.push({ ...candidates[index], search, articles: search.items.filter((_, item) => scores[item] >= RELEVANCE_THRESHOLD) });
    }
    return { chosen: [...(forHeadline ? [forHeadline] : []), ...choosePoints(matched)], incomplete: searches.some((search) => search.incomplete) };
  } catch (err) {
    if (signal?.aborted) throw err;
    reportError("statement", err);
    return { chosen: [], incomplete: false };
  }
}

// `onUpdate` receives each stage as it starts.
export async function runAnalysis(input, settings, signal, onUpdate) {
  // Loading takes seconds after a pause; do it while Google News is searched.
  for (const name of partsOf("news")) void isModelReady(name).then((ready) => ready && preloadModel(name));

  // May download the website lists, so it runs next to everything else.
  const rate = startRating(signal);

  const preparedInput = await prepareEnglishAnalysisInput(input, settings.languageGuess);
  signal?.throwIfAborted();
  onUpdate({ stage: "news" });
  const { sourceSelectionText: original, selectionText: text, isEnglish, originalOf } = preparedInput;
  const found = findFacts(text, isEnglish);
  // The rules search as well, in case that this misses the point. The headline of the
  // page says best what a text is about, when it is about the same.
  const choosing = isEnglish && await canFindPoint(text) ? findStatement(preparedInput, signal, settings) : null;
  choosing?.catch(() => {});
  // Wikipedia cannot confirm what it says itself.
  const mayLookUp = settings.useWikipedia && isEnglish && !found.opinion && !/(^|\.)wikipedia\.org$/.test(normalizeHostname(input.url));
  const lookUp = (chosen) => {
    const point = mayLookUp ? claimToLookUp(text, found.facts, chosen) : "";
    const looking = point ? findInWikipedia(point, preparedInput, signal) : Promise.resolve(null);
    // Rejects only when the check is stopped, which the search below notices too.
    looking.catch(() => {});
    return looking;
  };
  // Next to the news search when the claim is known already.
  let wikipedia = choosing ? null : lookUp();
  let news = isEnglish ? await searchNews(preparedInput, found, signal, settings) : { query: "", items: [], errorMessage: "" };

  let claim = { ...claimFromFacts(text, found.facts), originalOf };
  let statement = null;
  let parts = checkedParts(text, claim);
  let filtered = null;
  let { incomplete = false } = news;
  if (choosing) {
    onUpdate({ stage: "refining" });
    const { chosen, incomplete: choiceIncomplete } = await choosing;
    incomplete ||= choiceIncomplete;
    onUpdate({ stage: "filtering" });
    if (chosen.length > 0) {
      statement = chosen.map((sentence) => sentence.text);
      const point = { text: statement.join("\n"), isLong: false, isList: true, originalOf };
      const added = addSearches(news, chosen.map(({ search }) => search));
      const again = await filterArticles(point, added.items, signal);
      // Finding too little to score, and less than the rules do, means that it missed the point.
      const isEnough = distinctDomains(again.related) >= MIN_SCORED_PUBLISHERS
        || again.related.length >= (await filterArticles({ ...claim, isLong: false }, news.items, signal)).related.length;
      if (isEnough) {
        claim = point;
        parts = checkedParts(text, claim, chosen);
        news = added;
        filtered = again;
      } else {
        statement = null;
      }
    }
  } else {
    onUpdate({ stage: "filtering" });
  }
  // With a headline of the page in front, that is the clearest.
  wikipedia ??= lookUp(statement?.[0]);
  filtered ??= await filterArticles(claim, news.items, signal);
  if (isEnglish && !settings.useGoogleNews && filtered.filtered && distinctDomains(filtered.related) < ENOUGH_PUBLISHERS) {
    const texts = parts ? [...new Set([parts[0].text, found.facts[0]?.text].filter(Boolean))].map((text) => ({ text })) : [{ text }];
    const older = globalThis.VARIANT === "2" ? await searchOlderQueries(news.query.split(" · "), preparedInput, signal) : await searchOlder(texts.slice(0, MAX_OLDER_SEARCHES).map((part) => ({ text: part.text, period: pastPeriod(part.text) })), preparedInput, signal);
    news = addSearches(news, older);
    incomplete ||= older.some((search) => search.incomplete);
    filtered = await filterArticles(claim, news.items, signal);
  }
  const quote = filtered.filtered && await wikipedia;
  if (quote) filtered.related.push(quote);
  const articles = await labelArticles(claim, filtered, signal, onUpdate);
  const { page, items: related } = await rateSources(rate, input.url, articles.related);
  // Only related articles count towards the scores.
  const { scores, details, reputation, overall } = scoreByRules(found, related, { ...page, url: input.url });
  const coverage = describeCoverage({ ...articles, related }, news, preparedInput, found.opinion, incomplete);
  // Unfiltered articles may be about something else, and one publisher says too
  // little: a low score would then read as "false".
  const scored = articles.filtered && (coverage.publishers >= MIN_SCORED_PUBLISHERS || coverage.inWikipedia);
  const result = {
    coverage,
    rule_scores: scores,
    score_details: details,
    reputation,
    facts: found.facts?.map((fact) => fact.text) ?? null,
    checked: describeChecked(text, found.facts, statement),
    excerpts: parts && findExcerpts(original, parts.map((part) => ({ ...part, sentence: originalOf(part.sentence) })), related),
    overall_score: scored ? overall : null,
    evidence: mergeEvidence([...related, ...articles.offTopic], preparedInput),
    news_query: news.query
  };
  return translateResult(result, preparedInput, settings.outputLanguage || "en");
}
