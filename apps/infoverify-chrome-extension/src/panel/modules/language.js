// ---------- Language resolution, detection, and translation ----------
import {
  SUPPORTED_OUTPUT_LANGUAGES,
  OUTPUT_LANGUAGE_LABELS
} from "./constants.js";
import { state } from "./state.js";

export async function getPreferredOutputLanguage() {
  const { outputLanguage = "auto" } = await chrome.storage.sync.get({
    outputLanguage: "auto"
  });
  return resolveOutputLanguage(outputLanguage);
}

export function resolveOutputLanguage(value) {
  const normalized = String(value || "").toLowerCase();
  if (SUPPORTED_OUTPUT_LANGUAGES.has(normalized)) return normalized;
  const detected = String(navigator.language || navigator.languages?.[0] || "en").toLowerCase();
  if (detected.startsWith("zh")) return "zh";
  if (detected.startsWith("es")) return "es";
  if (detected.startsWith("ja")) return "ja";
  return "en";
}

export function getLanguageLabel(value) {
  return OUTPUT_LANGUAGE_LABELS[resolveOutputLanguage(value)] || "English";
}

export async function detectLanguage(text, signal) {
  const sample = String(text || "").trim();
  if (!sample || sample.length < 20) {
    return { language: "unknown", confidence: 0, results: [] };
  }

  const api = globalThis.LanguageDetector;
  if (!api) return { language: "unknown", confidence: 0, results: [] };

  try {
    const availability = await api.availability();
    if (availability === "unavailable") return { language: "unknown", confidence: 0, results: [] };

    if (!state.languageDetectorCache) {
      state.languageDetectorCache = await api.create();
    }

    const results = await state.languageDetectorCache.detect(sample);
    if (!Array.isArray(results) || results.length === 0) {
      return { language: "unknown", confidence: 0, results: [] };
    }

    const [top] = results;
    return {
      language: String(top?.detectedLanguage || "unknown"),
      confidence: Number(top?.confidence || 0),
      results
    };
  } catch {
    return { language: "unknown", confidence: 0, results: [] };
  }
}

export async function getTranslator(sourceLanguage, targetLanguage, signal) {
  const key = `${sourceLanguage}->${targetLanguage}`;
  if (state.translatorCache.has(key)) return state.translatorCache.get(key);

  const api = globalThis.Translator;
  if (!api) return null;

  try {
    const availability = await api.availability({ sourceLanguage, targetLanguage });
    if (availability === "unavailable") return null;

    const translator = await api.create({
      sourceLanguage,
      targetLanguage
    });
    state.translatorCache.set(key, translator);
    return translator;
  } catch {
    return null;
  }
}

export async function translateText(value, sourceLanguage, targetLanguage, signal) {
  const text = String(value || "");
  if (!text) return text;
  if (sourceLanguage === targetLanguage) return text;

  const translator = await getTranslator(sourceLanguage, targetLanguage, signal);
  if (!translator) return text;

  try {
    return await translator.translate(text);
  } catch {
    return text;
  }
}

// True when Chrome can translate this language but first has to download it, which
// it only does after a click on an extension page.
export async function translationNeedsClick(sourceLanguage, targetLanguage) {
  try {
    const availability = await globalThis.Translator?.availability({ sourceLanguage, targetLanguage });
    return availability === "downloadable" || availability === "downloading";
  } catch {
    return false;
  }
}

function needsEnglishTranslation({ language, confidence }) {
  // TODO: Tune this threshold after we have a few real-world examples.
  return language !== "unknown" && language !== "en" && confidence >= 0.45;
}

function languageSample(input) {
  return [input?.selectionText, input?.title].filter(Boolean).join(" ").slice(0, 2400);
}

// Call from a click in the panel: checks run in a page the user never clicks, so
// they can only use languages that are already downloaded.
export async function downloadTranslationFor(input) {
  const detected = await detectLanguage(languageSample(input));
  const language = detected.language.toLowerCase();
  if (needsEnglishTranslation({ ...detected, language })) await getTranslator(language, "en");
}

export async function prepareEnglishAnalysisInput(input, signal) {
  const selectionText = String(input?.selectionText || "");
  const title = String(input?.title || "");

  const detected = await detectLanguage(languageSample(input), signal);
  const detectedLanguage = String(detected.language || "unknown").toLowerCase();

  if (!needsEnglishTranslation({ language: detectedLanguage, confidence: detected.confidence })) {
    return {
      ...input,
      analysisLanguage: detectedLanguage,
      analysisLanguageConfidence: detected.confidence,
      analysisText: String(input?.analysisText || input?.selectionText || ""),
      sourceSelectionText: selectionText,
      sourceTitle: title,
      sourcePageText: ""
    };
  }

  const translatedSelectionText = await translateText(selectionText, detectedLanguage, "en", signal);
  const translatedTitle = await translateText(title, detectedLanguage, "en", signal);
  const translatedAnalysisText = String(translatedSelectionText || translatedTitle || input?.analysisText || input?.selectionText || "");

  return {
    ...input,
    selectionText: translatedSelectionText || selectionText,
    title: translatedTitle || title,
    analysisText: translatedAnalysisText,
    analysisLanguage: detectedLanguage,
    analysisLanguageConfidence: detected.confidence,
    sourceSelectionText: selectionText,
    sourceTitle: title,
    sourcePageText: "",
    inputWasTranslated: true,
    translationPending: translatedSelectionText === selectionText && await translationNeedsClick(detectedLanguage, "en")
  };
}
