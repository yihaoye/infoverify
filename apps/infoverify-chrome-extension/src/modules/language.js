// ---------- Language resolution, detection, and translation ----------
import { SUPPORTED_OUTPUT_LANGUAGES } from "./constants.js";
import { splitSentences, titleParts } from "./keywords.js";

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

// For when Chrome's detector is missing: the languages with a script of their own.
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

// For the others then: Chrome's older detector, which needs no download. Many names make it
// take English for something else, so only these common languages count, and only when it is
// sure: it was wrong for 14 of 3045 English headlines, and found 554 of 670 in these
// languages. Without being sure it was 73 and 631. Only the background script has it (see
// getCheckSettings).
const GUESSED = ["es", "fr", "de", "pt", "it"];
const MIN_SAMPLE_CHARS = 20;

export async function guessLanguage(input) {
  const { isReliable, languages: [top] } = await chrome.i18n.detectLanguage(languageSample(input));
  return isReliable && GUESSED.includes(top?.language) ? top.language : "";
}

// `guess`: from guessLanguage.
export async function detectLanguage(text, guess = "") {
  const sample = String(text || "").trim();
  if (sample.length < MIN_SAMPLE_CHARS) return detectByScript(sample);

  const withoutDetector = () => {
    const found = detectByScript(sample);
    return found.language === "unknown" && guess ? { language: guess, confidence: 1 } : found;
  };
  const api = globalThis.LanguageDetector;
  if (!api) return withoutDetector();

  try {
    // Creating it fails while its model still has to be downloaded.
    if (await api.availability() !== "available") return withoutDetector();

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

// Automatic checks ask for the same paragraph several times before it is checked.
const translations = new Map();
const MAX_TRANSLATIONS = 2000;

export async function translateText(value, sourceLanguage, targetLanguage) {
  const text = String(value || "");
  if (!text) return text;
  if (sourceLanguage === targetLanguage) return text;

  const translator = await getTranslator(sourceLanguage, targetLanguage);
  if (!translator) return text;

  const key = JSON.stringify([sourceLanguage, targetLanguage, text]);
  if (translations.has(key)) return translations.get(key);
  try {
    const translated = await translator.translate(text);
    if (translations.size >= MAX_TRANSLATIONS) translations.clear();
    translations.set(key, translated);
    return translated;
  } catch {
    return text;
  }
}

// Short texts have no detected language, but their script may tell.
const mayBeEnglish = (text, language) => /^(?:en|unknown)/.test(language || "unknown") && detectByScript(text).language === "unknown";

// "available", "downloadable", "downloading" or "unavailable". Chrome only starts a
// download after a click on an extension page: see downloadTranslation.
export async function translationAvailability(from, to) {
  try {
    const states = await Promise.all([
      // Only a text to check has a language that must be found out.
      to === "en" ? LanguageDetector.availability() : "available",
      Translator.availability({ sourceLanguage: from, targetLanguage: to })
    ]);
    return ["unavailable", "downloading", "downloadable"].find((state) => states.includes(state)) || "available";
  } catch {
    return "unavailable";
  }
}

// Must be called directly from a click. Chrome allows one direction per click, also when the
// language itself is there already. `onProgress` receives an integer percentage.
export async function downloadTranslation(from, to, onProgress) {
  const monitor = (target) => target.addEventListener("downloadprogress", ({ loaded }) => onProgress(Math.floor(loaded * 100)));
  const created = await Promise.all([
    to === "en" && LanguageDetector.create(),
    Translator.create({ sourceLanguage: from, targetLanguage: to, monitor })
  ]);
  created.forEach((api) => api && api.destroy());
}

function needsEnglishTranslation({ language, confidence }) {
  // TODO: Tune this threshold after we have a few real-world examples.
  return language !== "unknown" && language !== "en" && confidence >= 0.45;
}

function languageSample(input) {
  return [input?.selectionText, input?.title].filter(Boolean).join(" ").slice(0, 2400);
}

// A text in another language is checked like an English one, so it is translated first:
// `selectionText` and `title` are in English unless `isEnglish` is false. `originalOf` finds
// the sentence of the text that an English one, or a part of it, was translated from.
export async function prepareEnglishAnalysisInput(input, languageGuess) {
  const selectionText = String(input?.selectionText || "");
  const title = String(input?.title || "");
  const detected = await detectLanguage(languageSample(input), languageGuess);
  const language = String(detected.language || "unknown").toLowerCase();
  const prepared = { ...input, analysisLanguage: language, sourceSelectionText: selectionText, translationPending: "", originalOf: (text) => text };
  if (!needsEnglishTranslation({ language, confidence: detected.confidence })) return { ...prepared, isEnglish: mayBeEnglish(selectionText, language) };

  const translated = (parts) => Promise.all(parts.map(async (original) => ({ original, english: await translateText(original, language, "en") })));
  const paragraphs = await Promise.all(selectionText.split(/\n+/).map((paragraph) => translated(splitSentences(paragraph))));
  // Without the name of the website, which is another part.
  const headlines = await translated(titleParts(title));
  const sentences = paragraphs.flat();
  const english = paragraphs.map((paragraph) => paragraph.map((sentence) => sentence.english).join(" ")).join("\n");
  const isEnglish = sentences.some(({ original, english }) => english !== original);
  return {
    ...prepared,
    isEnglish,
    selectionText: english,
    title: headlines.map(({ english }) => english).join(" - "),
    originalOf: (text) => text === english.trim() ? selectionText : [...sentences, ...headlines].find((part) => part.english.includes(text))?.original || text,
    translationPending: !isEnglish && /^download/.test(await translationAvailability(detected.language, "en")) ? detected.language : ""
  };
}

export const toEnglish = async (text) => (await prepareEnglishAnalysisInput({ selectionText: text })).selectionText;

// `result` for the reader: what is quoted in it, in their language. The sentences of a text
// that is in that language already are shown as they are.
export async function translateResult(result, { originalOf, analysisLanguage }, outputLanguage) {
  const translate = (text) => translateText(text, "en", outputLanguage);
  const isOwn = analysisLanguage.split("-")[0] === outputLanguage;
  const quote = (text) => isOwn && originalOf(text) !== text ? originalOf(text) : translate(text);
  const all = (list, change) => Promise.all(list.map(change));
  return {
    ...result,
    checked: (await all(result.checked, quote)).join(" "),
    facts: result.facts && [...new Set(await all(result.facts, quote))],
    evidence: await all(result.evidence, async ({ own, ...item }) => ({ ...item, title: own?.language === outputLanguage ? own.title : await translate(item.title) })),
    score_details: Object.fromEntries(await all(Object.entries(result.score_details), async ([rule, parts]) =>
      [rule, parts && await all(parts, async (reason) => reason.id === "missing" || !reason.items ? reason : { ...reason, items: await all(reason.items, translate) })]))
  };
}
