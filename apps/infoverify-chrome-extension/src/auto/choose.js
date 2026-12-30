// ---------- Which paragraph is worth a check ----------
// By what they say, on this device: nothing is searched for the others.
import { prepareEnglishAnalysisInput } from "../modules/language.js";
import { newsworthiness } from "../modules/facts.js";
import { countContentWords, splitSentences } from "../modules/keywords.js";

// Only text that could not be translated still has these.
const HAN = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
// "Guitar Center is where I bought my first guitar": nothing the news would report.
const PERSONAL = /\b(?:I|me|[Mm]y|mine|[Ww]e|us|[Oo]ur|[Yy]ou|[Yy]our)\b(?!\.)/;
const MIN_CONTENT_WORDS = 4;
// Set on paragraphs of real articles, see tools/auto-check/README.md.
export const MIN_WORTH = 2;
// The middle of the window decides only between similar ones.
const POSITION_WEIGHT = 1;

function worthOf(sentence) {
  const missing = HAN.test(sentence) ? 0 : Math.max(0, MIN_CONTENT_WORDS - countContentWords(sentence));
  return newsworthiness(sentence) - (PERSONAL.test(sentence) ? 1 : 0) - missing;
}

// That of its best sentence, wherever it is.
export const worthOfText = (text) => Math.max(-Infinity, ...splitSentences(text).map(worthOf));

// Those that make a paragraph worth a check, best first.
export const worthySentences = (text) => splitSentences(text)
  .map((sentence) => ({ sentence, worth: worthOf(sentence) }))
  .filter(({ worth }) => worth >= MIN_WORTH)
  .sort((left, right) => right.worth - left.worth)
  .map(({ sentence }) => sentence);

// `skip`: the indexes of those with nothing to look up. `best`: the index of the one to
// check, or -1.
export function choose(paragraphs) {
  const rated = paragraphs.map(({ text, position = 0 }, index) => ({ index, worth: worthOfText(text), position }));
  const worthy = rated.filter(({ worth }) => worth >= MIN_WORTH);
  const [best] = worthy.sort((left, right) => right.worth + POSITION_WEIGHT * right.position - left.worth - POSITION_WEIGHT * left.position);
  return { skip: rated.filter(({ worth }) => worth < MIN_WORTH).map(({ index }) => index), best: best?.index ?? -1 };
}

// The rules read English, so other languages are translated first, like in a check.
// `untranslated`: a language whose translation Chrome has to download first. Texts in it are
// not skipped, because that may happen while the page is open.
export async function chooseTranslated(paragraphs) {
  const inputs = await Promise.all(paragraphs.map(({ text }) => prepareEnglishAnalysisInput({ selectionText: text })));
  const { skip, best } = choose(paragraphs.map(({ position }, index) => ({ text: inputs[index].selectionText, position })));
  return { skip: skip.filter((index) => !inputs[index].translationPending), best, untranslated: inputs.find(({ translationPending }) => translationPending)?.translationPending || "" };
}
