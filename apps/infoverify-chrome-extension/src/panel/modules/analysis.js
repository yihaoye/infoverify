// ---------- Local AI orchestration and scoring pipeline ----------
import { USE_LOCAL_RESPONSE_CONSTRAINT } from "./constants.js";
import { googleNewsSummaryEl } from "./dom.js";
import { reportError } from "./logging.js";
import { setProgressStage, skipProgressStage } from "./progress.js";
import { sanitizeModelText } from "./utils.js";
import {
  getPreferredOutputLanguage,
  resolveModelOutputLanguage,
  prepareEnglishAnalysisInput,
  localizeAssessmentResult,
  fallbackLanguageText
} from "./language.js";
import { createLanguageModelSession } from "./model.js";
import { buildRulesOnlySummary, buildRulesOnlyReason, localAiCopy } from "./local_ai_copy.js";
import {
  buildRuleNewsQuery,
  buildModelNewsQuery,
  combineNewsSearches,
  hasGoogleNewsPermission,
  newsItemKey,
  searchGoogleNews
} from "./google_news.js";
import { lookupMbfcEntry, annotateSourceCredibility } from "./mbfc.js";
import {
  buildLocalPrompt,
  buildLocalInstructions,
  buildLocalEvidencePrompt,
  buildLocalResponseSchema
} from "./prompt.js";
import {
  buildDeterministicLocalAssessment,
  buildDeterministicRuleScores,
  assessVerdict
} from "./scoring.js";
import { applyStances } from "./stance.js";
import { parseAssessmentJson, extractStreamingAssessment } from "./normalize.js";
import { mergeEvidenceLists } from "./evidence.js";
import {
  buildReproducibilitySummary,
  buildCrossValidationSummary,
  buildSpecificitySummary
} from "./summaries.js";

// Streams the response, passing the accumulated text to `onText` after each
// chunk (chunks are deltas). Also records the time to the first token (prompt
// processing) apart from the time spent generating output.
async function streamPrompt(session, prompt, options, stats, onText) {
  const startedAt = performance.now();
  let text = "";
  for await (const chunk of session.promptStreaming(prompt, options)) {
    if (!text && chunk) stats.firstTokenMs = Math.round(performance.now() - startedAt);
    text += chunk;
    onText?.(text);
  }
  stats.outputChars = text.length;
  return text;
}

// Constrained decoding guarantees parsable JSON. If this Chrome build rejects
// the constraint itself, retry once unconstrained rather than losing the run.
// `stats` receives firstTokenMs / outputChars for the timing line.
export async function promptLocalAssessment(session, prompt, signal, stats = {}, onText) {
  if (!USE_LOCAL_RESPONSE_CONSTRAINT) return await streamPrompt(session, prompt, { signal }, stats, onText);
  try {
    return await streamPrompt(session, prompt, {
      signal,
      responseConstraint: buildLocalResponseSchema(),
      // The prompt already describes the format; don't prepend the schema too.
      omitResponseConstraintInput: true
    }, stats, onText);
  } catch (err) {
    if (signal?.aborted || err?.name === "AbortError") throw err;
    reportError("local AI constrained prompt", err);
    return await streamPrompt(session, prompt, { signal }, stats, onText);
  }
}

// Sends the fixed analysis instructions to the session ahead of the evidence,
// so the model processes them while Google News is being fetched. Resolves
// false when unsupported or failed; the caller then sends them inline.
function appendInstructions(session, instructions, signal) {
  if (typeof session?.append !== "function") return Promise.resolve(false);
  return session.append([{ role: "user", content: instructions }], { signal }).then(
    () => true,
    (err) => {
      if (!signal?.aborted) reportError("local AI append instructions", err);
      return false;
    }
  );
}

// Wall-clock per pipeline step, shown as the tooltip of the total time to find
// the slow one. Steps overlap, so each is timed on its own and they do not add up
// to the total.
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
        stages[name] = (stages[name] || 0) + since(from);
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

// Everything the model can do before the news results are in: load the session,
// write a better query when the rule-based one does not cover the claim, and
// read the fixed instructions. Never rejects except when the run is aborted.
async function prepareModel({ sessionReady, inputReady, languages, signal, timer }) {
  const { session, error } = await sessionReady;
  if (!session) return { session: null, error, query: "", claimInContext: false };

  const input = await inputReady;
  let modelQuery = { query: "", claimInContext: false };
  if (!buildRuleNewsQuery(input).complete && await hasGoogleNewsPermission(input)) {
    modelQuery = await timer.time("searchQuery", buildModelNewsQuery(input, signal, session));
  }
  // Not awaited: it runs alongside the refined news search.
  const instructionsAppended = appendInstructions(
    session,
    buildLocalInstructions(languages.model, languages.output),
    signal
  );
  return { session, error: null, ...modelQuery, instructionsAppended };
}

// Results reach the panel in two steps, because the news search takes about a
// second and the model many:
// - `onSources(sources)`: the articles found, before the model has judged them.
//   Called again if a refined search adds more; articles already shown stay put.
// - `onPreview(result)`: provisional results while the model is still writing.
//   The verdict, scores, and evidence stances are final as soon as the model has
//   emitted them, and only the summary keeps growing.
export async function runLocalAnalysis(input, signal, { onSources, onPreview } = {}) {
  const outputLanguage = await getPreferredOutputLanguage();
  const modelOutputLanguage = resolveModelOutputLanguage(outputLanguage);
  const timer = createStageTimer();
  if (outputLanguage !== "zh") skipProgressStage("translatingOutput");

  // A failure here must NOT discard the run: the three rule scores are derived
  // from Google News / MBFC / specificity, not from the AI verdict, so when the
  // model is unsupported or not downloaded yet we still return rule-based
  // scores (with a clear reason) instead of an empty 0% result.
  const sessionReady = timer.time("session", createLanguageModelSession(modelOutputLanguage, signal)).then(
    (session) => ({ session, error: null }),
    (error) => {
      if (!signal?.aborted) {
        reportError("createLanguageModelSession", error, { outputLanguage, modelOutputLanguage });
        for (const id of ["searchQuery", "writing", "translatingOutput"]) skipProgressStage(id);
      }
      return { session: null, error };
    }
  );
  const inputReady = timer.time("inputTranslation", prepareEnglishAnalysisInput(input, signal));
  const modelReady = prepareModel({
    sessionReady,
    inputReady,
    languages: { model: modelOutputLanguage, output: outputLanguage },
    signal,
    timer
  });
  // Awaited below; an abort before that point must not surface as unhandled.
  modelReady.catch(() => {});

  const preparedInput = await inputReady;
  const ruleQuery = buildRuleNewsQuery(preparedInput);
  if (ruleQuery.complete) skipProgressStage("searchQuery");
  setProgressStage("news");
  googleNewsSummaryEl.textContent = "Searching Google News...";

  const showSources = (items, bundle, searching) => {
    if (items.length > 0) timer.markSourcesShown();
    onSources?.({
      evidence: mergeEvidenceLists([], items, preparedInput),
      news_query: bundle.query,
      // "No results" is premature while a better query is still being written.
      news_summary: items.length === 0 && searching ? "" : bundle.summary,
      summary: localAiCopy(outputLanguage).pending(items.length, searching)
    });
  };

  // First search: rule-based terms, so it does not wait for the model.
  let newsBundle = await timer.time(
    "newsFetch",
    searchGoogleNews(preparedInput, ruleQuery.query, signal, outputLanguage)
  );
  let displayItems = newsBundle.items;
  showSources(displayItems, newsBundle, !ruleQuery.complete);

  // Refined search: only for longer claims, once the model has written a query.
  setProgressStage(ruleQuery.complete ? "reading" : "searchQuery");
  const { session, error: sessionError, query: modelQuery, claimInContext, instructionsAppended } = await modelReady;
  if (modelQuery) {
    const refined = await timer.time(
      "newsFetch",
      searchGoogleNews(preparedInput, modelQuery, signal, outputLanguage)
    );
    ({ bundle: newsBundle, displayItems } = combineNewsSearches(newsBundle, refined, preparedInput, outputLanguage));
  }
  if (session && !ruleQuery.complete) showSources(displayItems, newsBundle, false);

  setProgressStage("reading");
  const [mbfcEntry, credibleItems] = await Promise.all([
    lookupMbfcEntry(preparedInput.url || ""),
    annotateSourceCredibility(newsBundle.items)
  ]);
  newsBundle = { ...newsBundle, items: credibleItems };

  // Evidence in the order already on screen. `judgedItems` carry the model's
  // stances; sources it was not given are marked instead of silently dropped.
  const buildEvidence = (judgedItems) => {
    const judged = new Map(judgedItems.map((item) => [newsItemKey(item), item]));
    const items = displayItems.map((item) => judged.get(newsItemKey(item)) || { ...item, stance: "unchecked" });
    return mergeEvidenceLists([], items, preparedInput);
  };

  // AI session unavailable: keep the rule-based scores and surface the reason.
  if (!session) {
    const fallback = buildDeterministicLocalAssessment(preparedInput, newsBundle, mbfcEntry, "", outputLanguage);
    fallback.summary = buildRulesOnlySummary(newsBundle, outputLanguage);
    fallback.rationale = buildRulesOnlyReason(sessionError, outputLanguage);
    fallback.rules_only = true;
    fallback.timings = timer.report();
    return fallback;
  }

  const promptOptions = { claimInContext };
  const prompt = (instructionsAppended && await instructionsAppended)
    ? buildLocalEvidencePrompt(preparedInput, newsBundle, mbfcEntry, promptOptions)
    : buildLocalPrompt(preparedInput, newsBundle, mbfcEntry, modelOutputLanguage, outputLanguage, promptOptions);

  // Builds the full result from the model's fields. Used for the live preview
  // (partial stream) and for the final parsed output.
  const assembleResult = (fields) => {
    const stancedBundle = { ...newsBundle, items: applyStances(newsBundle.items, fields.stances) };
    const ruleScores = buildDeterministicRuleScores(preparedInput, stancedBundle, mbfcEntry, {
      modelSpecificity: fields.specificity
    });
    const { verdict, confidence } = assessVerdict({
      modelVerdict: fields.verdict,
      ruleScores,
      items: stancedBundle.items
    });
    return {
      verdict,
      confidence,
      summary: sanitizeModelText(fields.summary || ""),
      rationale: "",
      rule_scores: ruleScores,
      rule_notes: null,
      evidence: buildEvidence(stancedBundle.items),
      news_query: newsBundle.query || "",
      news_summary: newsBundle.summary,
      reproducibility_summary: buildReproducibilitySummary(stancedBundle, mbfcEntry, outputLanguage),
      cross_validation_summary: buildCrossValidationSummary(stancedBundle, outputLanguage),
      specificity_summary: buildSpecificitySummary(preparedInput, outputLanguage)
    };
  };

  // Chinese output is translated after generation, so the English summary is
  // not streamed there; the verdict and scores still show early.
  const streamSummary = outputLanguage !== "zh";
  let lastPreviewKey = "";
  let writing = false;
  const handleStreamText = (text) => {
    // The first token ends prompt processing; the rest is output generation.
    if (!writing) {
      writing = true;
      setProgressStage("writing");
    }
    if (!onPreview) return;
    const fields = extractStreamingAssessment(text);
    if (!fields.ready) return;
    const summary = streamSummary ? fields.summary : "";
    const key = `${fields.verdict}|${summary}`;
    if (key === lastPreviewKey) return;
    lastPreviewKey = key;
    onPreview(assembleResult({ ...fields, summary }));
  };

  let raw = "";
  const modelStats = {};
  try {
    raw = await timer.time(
      "modelPrompt",
      promptLocalAssessment(session, prompt, signal, modelStats, handleStreamText)
    );
  } catch (err) {
    reportError("local AI prompt", err, {
      outputLanguage,
      modelOutputLanguage
    });
    raw = "";
  }
  session.destroy?.();
  const parsed = parseAssessmentJson(raw);
  if (!parsed) {
    const fallback = buildDeterministicLocalAssessment(preparedInput, newsBundle, mbfcEntry, raw, outputLanguage);
    // Nothing was judged, so every source on screen is equally unlabeled.
    fallback.evidence = mergeEvidenceLists([], displayItems, preparedInput);
    // An empty `raw` was already reported by the prompt failure above.
    if (raw) {
      reportError("local AI parse fallback", new Error("model output did not parse as JSON"), {
        rawPreview: String(raw).slice(0, 500)
      });
    }
    fallback.timings = { ...timer.report(), model: modelStats };
    return fallback;
  }

  const result = assembleResult(parsed);
  if (!result.summary) result.summary = fallbackLanguageText(outputLanguage, "analysisDone");

  if (outputLanguage === "zh") setProgressStage("translatingOutput");
  const localizedResult = outputLanguage === "zh"
    ? await timer.time("outputTranslation", localizeAssessmentResult(result, outputLanguage, signal))
    : result;
  return { ...localizedResult, timings: { ...timer.report(), model: modelStats } };
}
