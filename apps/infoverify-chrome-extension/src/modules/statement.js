// ---------- What a long text says, in a sentence or two ----------
// A small model reads the whole text, so it can name who "he" is and find a point
// that comes late, which the rules in facts.js cannot. English only: that is the
// language the model knows. Compared with the rules in tools/fact-eval.
import { isLongText } from "./facts.js";
import { isModelReady, summarizeText } from "./local_models.js";
import { reportError } from "./logging.js";

const MAX_SENTENCES = 2;

const SAME_NAME = { us: "united states", uk: "united kingdom", eu: "european union", un: "united nations" };

const plain = (text) => text.normalize("NFKC").replace(/[’‘]/g, "'").replace(/(?<=\d),(?=\d{3})/g, "").toLowerCase();
const wordsOf = (text) => plain(text).replace(/\.(?=\p{L}\b)|(?<=\b\p{L})\./gu, "").match(/[\p{L}\p{N}]+(?:[.'-][\p{L}\p{N}]+)*/gu) || [];
const withoutEnding = (word) => word.replace(/'s$|'$/, "");

// The model sometimes makes up a name or a number. Every one it writes must be in
// the text. The first word is checked only if the text does not use it in lower case.
function addsNothing(sentence, source) {
  const known = new Set(wordsOf(source).flatMap((word) => [word, withoutEnding(word), ...word.split("-")]));
  const whole = plain(source);
  const raw = sentence.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word));
  return raw.every((word, index) => {
    const isNumber = /\p{N}/u.test(word);
    const isName = /^[^\p{L}\p{N}]*\p{Lu}/u.test(word) && (index > 0 || /^\p{Lu}{2,}/u.test(word));
    if (!isNumber && !isName) return true;
    return wordsOf(word).map(withoutEnding).every((part) =>
      known.has(part) || part.split("-").every((piece) => known.has(piece)) || whole.includes(SAME_NAME[part] || "\0") ||
      Object.entries(SAME_NAME).some(([short, long]) => long.split(" ").includes(part) && known.has(short)));
  });
}

// It also repeats itself: "BMW recalls 106,400 cars. BMW recalled the cars."
function repeats(sentence, earlier) {
  const before = new Set(wordsOf(earlier).map((word) => word.slice(0, 5)));
  const words = wordsOf(sentence).filter((word) => word.length > 3).map((word) => word.slice(0, 5));
  return words.filter((word) => before.has(word)).length >= words.length * 0.7;
}

// "Guitar Center is where I bought my first guitar": nothing the news would report.
const PERSONAL = /\b(?:I|me|[Mm]y|mine|[Ww]e|us|[Oo]ur|[Yy]ou|[Yy]our)\b(?!\.)/;

// Leaves the sentences that can be looked up and are backed by the text.
export function usableSentences(sentences, source) {
  return sentences
    // "Everyone in my family shares it: X will resign."
    .map((sentence) => PERSONAL.test(sentence) ? sentence.replace(/^[^:]*:\s+/, "") : sentence)
    .filter((sentence) => !PERSONAL.test(sentence) && addsNothing(sentence, source))
    .filter((sentence, index, all) => index === 0 || !repeats(sentence, all[0]));
}

// Chrome's language detector is not always there. These words make up about a
// quarter of any English text and are rare in other languages.
const ENGLISH_WORDS = /\b(?:the|of|and|to|is|was|for|that|with|by|has|are|said)\b/gi;

function isEnglish(text, language) {
  if (language && language !== "unknown") return language.startsWith("en");
  return (text.match(ENGLISH_WORDS) || []).length >= text.split(/\s+/).length * 0.08;
}

// Whether the model can be used: the text is long and English, and it is downloaded.
export async function canWriteStatement(text, language) {
  return isLongText(text) && isEnglish(text, language) && await isModelReady("summary");
}

// null when it failed or wrote nothing usable. The rules then decide alone.
export async function writeStatement(text, signal) {
  try {
    const sentences = usableSentences(await summarizeText(text, MAX_SENTENCES, signal), text);
    return sentences.length > 0 ? sentences : null;
  } catch (err) {
    if (signal?.aborted) throw err;
    reportError("statement", err);
    return null;
  }
}
