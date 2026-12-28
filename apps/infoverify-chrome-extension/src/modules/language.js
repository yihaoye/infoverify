// ---------- Language resolution, detection, and translation ----------
import { SUPPORTED_OUTPUT_LANGUAGES } from "./constants.js";

let detector = null;
const translators = new Map();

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

// For when Chrome's detector is missing: enough to notice that a translation is
// needed for the languages with a script of their own.
const SCRIPTS = [
  ["ja", /[\p{Script=Hiragana}\p{Script=Katakana}]/gu],
  ["ko", /\p{Script=Hangul}/gu],
  ["zh", /\p{Script=Han}/gu],
  ["ru", /\p{Script=Cyrillic}/gu]
];

function detectByScript(sample) {
  const letters = (sample.match(/\p{L}/gu) || []).length;
  // Japanese mixes in many Chinese characters, so its own ones need fewer.
  const found = SCRIPTS.find(([language, script]) => (sample.match(script) || []).length > letters * (language === "ja" ? 0.15 : 0.4));
  return found ? { language: found[0], confidence: 1 } : { language: "unknown", confidence: 0 };
}

export async function detectLanguage(text) {
  const sample = String(text || "").trim();
  if (!sample || sample.length < 20) {
    return { language: "unknown", confidence: 0 };
  }

  const api = globalThis.LanguageDetector;
  if (!api) return detectByScript(sample);

  try {
    // Creating it fails while its model still has to be downloaded.
    if (await api.availability() !== "available") return detectByScript(sample);

    if (!detector) {
      detector = await api.create();
    }

    const results = await detector.detect(sample);
    if (!Array.isArray(results) || results.length === 0) {
      return { language: "unknown", confidence: 0 };
    }

    const [top] = results;
    return {
      language: String(top?.detectedLanguage || "unknown"),
      confidence: Number(top?.confidence || 0)
    };
  } catch {
    return { language: "unknown", confidence: 0 };
  }
}

async function getTranslator(sourceLanguage, targetLanguage) {
  const key = `${sourceLanguage}->${targetLanguage}`;
  if (translators.has(key)) return translators.get(key);

  const api = globalThis.Translator;
  if (!api) return null;

  try {
    const availability = await api.availability({ sourceLanguage, targetLanguage });
    if (availability === "unavailable") return null;

    const creating = api.create({ sourceLanguage, targetLanguage });
    if (availability !== "available") {
      // This may start the download, or be refused for lack of a click. Either way
      // the check goes on without it: waiting could take minutes.
      creating.then((translator) => translators.set(key, translator), () => {});
      return null;
    }
    const translator = await creating;
    translators.set(key, translator);
    return translator;
  } catch {
    return null;
  }
}

export async function translateText(value, sourceLanguage, targetLanguage) {
  const text = String(value || "");
  if (!text) return text;
  if (sourceLanguage === targetLanguage) return text;

  const translator = await getTranslator(sourceLanguage, targetLanguage);
  if (!translator) return text;

  try {
    return await translator.translate(text);
  } catch {
    return text;
  }
}

// null when Chrome cannot translate it.
export async function translateToEnglish(text, language) {
  const english = await translateText(text, language, "en");
  return english === text ? null : english;
}

// Short texts have no detected language, but their script may tell.
export const mayBeEnglish = (text, language) => /^(?:en|unknown)/.test(language || "unknown") && detectByScript(text).language === "unknown";

// "available", "downloadable", "downloading" or "unavailable". Chrome only starts a
// download after a click on an extension page: see downloadTranslation.
export async function translationAvailability(language) {
  try {
    const states = await Promise.all([
      LanguageDetector.availability(),
      Translator.availability({ sourceLanguage: language, targetLanguage: "en" })
    ]);
    return ["unavailable", "downloading", "downloadable"].find((state) => states.includes(state)) || "available";
  } catch {
    return "unavailable";
  }
}

// Must be called directly from a click. `onProgress` receives an integer percentage.
export async function downloadTranslation(language, onProgress) {
  const monitor = (target) => target.addEventListener("downloadprogress", ({ loaded }) => onProgress(Math.floor(loaded * 100)));
  const created = await Promise.all([
    LanguageDetector.create(),
    Translator.create({ sourceLanguage: language, targetLanguage: "en", monitor }),
    // Search terms are translated the other way too; the check works without it.
    Translator.create({ sourceLanguage: "en", targetLanguage: language }).catch(() => null)
  ]);
  created.forEach((api) => api?.destroy());
}

function needsEnglishTranslation({ language, confidence }) {
  // TODO: Tune this threshold after we have a few real-world examples.
  return language !== "unknown" && language !== "en" && confidence >= 0.45;
}

function languageSample(input) {
  return [input?.selectionText, input?.title].filter(Boolean).join(" ").slice(0, 2400);
}

export async function prepareEnglishAnalysisInput(input) {
  const selectionText = String(input?.selectionText || "");
  const title = String(input?.title || "");

  const detected = await detectLanguage(languageSample(input));
  const detectedLanguage = String(detected.language || "unknown").toLowerCase();

  if (!needsEnglishTranslation({ language: detectedLanguage, confidence: detected.confidence })) {
    return { ...input, analysisLanguage: detectedLanguage, sourceSelectionText: selectionText, translationPending: "" };
  }

  const translatedSelectionText = await translateText(selectionText, detectedLanguage, "en");
  const translatedTitle = await translateText(title, detectedLanguage, "en");
  return {
    ...input,
    selectionText: translatedSelectionText || selectionText,
    title: translatedTitle || title,
    analysisLanguage: detectedLanguage,
    sourceSelectionText: selectionText,
    sourceTitle: title,
    translationPending: translatedSelectionText === selectionText && /^download/.test(await translationAvailability(detected.language)) ? detected.language : ""
  };
}
