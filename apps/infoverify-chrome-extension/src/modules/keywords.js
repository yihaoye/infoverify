// ---------- Search queries for an English claim or post ----------
const MAX_QUERY_TOKENS = 8;
const MAX_NAMES = 3;
const MAX_TOPIC_WORDS = 3;

// English function words dropped from queries. The claim has already been
// translated to English when possible (see prepareEnglishAnalysisInput).
const STOPWORDS = new Set((
  "the and for are was were been being has have had does did not but with from that this these those " +
  "than then into onto over under about after before while when where which who whom whose what why how " +
  "its it's his her hers their theirs our ours your yours they them she him you can could will would " +
  "shall should may might must also just only very more most such some any each every all both other " +
  "said says say according reported reports reportedly report there here out off per via upon amid"
).split(" "));

// Too general to describe a topic, however often they are repeated.
const GENERIC_WORDS = new Set((
  "one two three first second third last next new old many much few several people everyone someone thing " +
  "things time times day days week weeks month months year years hour hours ago now still even again already " +
  "ever never always make makes made take takes taken took get gets got give given come came see seen show " +
  "shows like well good best big small long same because until during between around through against being"
).split(" "));

const DATE_WORDS = new Set((
  "january february march april may june july august september october november december " +
  "monday tuesday wednesday thursday friday saturday sunday"
).split(" "));

const isStopword = (token) => STOPWORDS.has(token.toLowerCase());

// Sentences end at a paragraph break or at punctuation followed by a new start,
// so "U.S. government" stays together.
export function splitSentences(text) {
  return String(text || "")
    // "U.S. Supreme Court" and "Mr. Smith" are not two sentences.
    .split(/\n+|(?<=[.!?]["”’)]?)(?<!\b(?:\p{Lu}|Mr|Mrs|Ms|Dr|St|Gen|Sen|Rep|Gov|vs|No)\.)\s+(?=["“‘(]?[\p{Lu}\p{Script=Hangul}\p{N}])|(?<=[。！？])/u)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function cleanQueryTokens(value) {
  const normalized = String(value || "")
    .normalize("NFKC")
    .replace(/["'`]/g, " ")
    // "41,000" stays one number.
    .replace(/(?<=\d),(?=\d{3})/g, "")
    .replace(/[^\p{L}\p{N}%&\-. ]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  const seen = new Set();
  const tokens = [];
  for (const rawToken of normalized.split(" ")) {
    const token = rawToken.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9%]+$/g, "").trim();
    if (!token) continue;
    const numericToken = /^\d+(?:[.,]\d+)?%?$/.test(token);
    // Keep short all-caps acronyms (AI, EU, UN, US) although they are under the
    // 3-character minimum.
    const upperAcronym = /^[A-Z]{2,5}$/.test(token);
    if (token.length < 3 && !numericToken && !upperAcronym) continue;
    const key = token.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tokens.push(token);
  }
  return tokens;
}

// Capitalized only because a sentence starts with them.
const SHORT_WORDS = /^(?:An?|As|At|By|He|I|If|In|Is|It|My|No|Of|On|Or|So|To|Up|We)$/;

// Runs of capitalized words, with a number that belongs to them ("Apollo 8"),
// most frequent first. A capital that only starts a sentence does not count.
export function findNames(text) {
  const lowercaseWords = new Set(text.match(/\b\p{Ll}[\p{L}-]+/gu) || []);
  const isCapitalized = (token) => !SHORT_WORDS.test(token) && /^\p{Lu}[\p{L}\p{N}.’-]*$/u.test(token);
  const counts = new Map();
  for (const sentence of splitSentences(text)) {
    let run = [];
    const endRun = () => {
      if (run.length > 0) counts.set(run.join(" "), (counts.get(run.join(" ")) || 0) + 1);
      run = [];
    };
    const words = sentence.split(/\s+/).map((raw) => ({
      token: raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "").replace(/['’]s$/, ""),
      endsRun: /[,;:.!?)"”]$/.test(raw)
    })).filter(({ token }) => token);
    words.forEach(({ token, endsRun }, index) => {
      const startsSentence = index === 0 && !/^\p{Lu}{2,}/u.test(token) &&
        (lowercaseWords.has(token.toLowerCase()) || !isCapitalized(words[1]?.token || ""));
      if (isCapitalized(token) && !isStopword(token) && !DATE_WORDS.has(token.toLowerCase()) && !startsSentence) {
        run.push(token);
      } else {
        if (run.length > 0 && /^\d{1,3}(?:\.\d+)?$/.test(token)) run.push(token);
        endRun();
      }
      if (endsRun) endRun();
    });
    endRun();
  }
  // "Anders" is counted as another mention of "William Anders".
  const names = [...counts].map(([name, count]) => ({ name, count }));
  for (const short of names) {
    const full = names.find((other) => other !== short && other.count > 0 && ` ${other.name} `.includes(` ${short.name} `));
    if (!full) continue;
    full.count += short.count;
    short.count = 0;
  }
  return names.filter(({ count }) => count > 0).sort((left, right) => right.count - left.count).map(({ name }) => name);
}

// Lowercase words used more than once, most frequent first.
function repeatedWords(text) {
  const counts = new Map();
  for (const word of text.match(/\b\p{Ll}[\p{L}-]{2,}/gu) || []) {
    if (!isStopword(word) && !GENERIC_WORDS.has(word)) counts.set(word, (counts.get(word) || 0) + 1);
  }
  return [...counts].filter(([, count]) => count > 1).sort((left, right) => right[1] - left[1]).map(([word]) => word);
}

// Up to three queries, as different ways into the same story:
// - `opening`: the first content words, which cover a short claim completely.
// - `topic`: the names and words a long text keeps coming back to.
// - `detail`: the later sentence with the most names. Posts often open with a
//   hook and name the people and things only further down.
// All are empty for text that is not in a Latin script.
export function buildEnglishQueries(text) {
  const normalized = String(text || "").normalize("NFKC");
  if (/[^\p{Script=Latin}\p{N}\p{P}\p{S}\s]/u.test(normalized)) return { opening: "", topic: "", detail: "" };
  const contentWords = (value) => cleanQueryTokens(value).filter((token) => !isStopword(token));
  const toQuery = (value) => contentWords(value).slice(0, MAX_QUERY_TOKENS).join(" ");
  const opening = toQuery(normalized);
  if (contentWords(normalized).length <= MAX_QUERY_TOKENS) return { opening, topic: "", detail: "" };

  const names = findNames(normalized);
  const topic = toQuery([...names.slice(0, MAX_NAMES), ...repeatedWords(normalized).slice(0, MAX_TOPIC_WORDS)].join(" "));
  const detail = splitSentences(normalized).slice(1)
    .map((sentence) => ({ sentence, count: names.filter((name) => sentence.includes(name)).length }))
    .sort((left, right) => right.count - left.count)[0]?.sentence;
  // A single long sentence has no later one: continue where `opening` stopped.
  const rest = contentWords(normalized).slice(MAX_QUERY_TOKENS, MAX_QUERY_TOKENS * 2).join(" ");
  return { opening, topic, detail: detail ? toQuery(detail) : rest };
}

// How many words of a sentence say what it is about.
export function countContentWords(sentence) {
  return cleanQueryTokens(sentence).filter((token) => !isStopword(token) && !GENERIC_WORDS.has(token.toLowerCase()) && !DATE_WORDS.has(token.toLowerCase())).length;
}

// The words of a sentence worth searching for, wherever they are in it: names, then
// numbers, then other words. A few of them find more than the whole sentence does
// (tools/fact-eval).
const MAX_KEY_WORDS = 5;

export function keyWords(sentence, count = MAX_KEY_WORDS) {
  const words = cleanQueryTokens(sentence.normalize("NFKC")).filter((token) => !isStopword(token));
  // The added word keeps a name at the start from being taken for a plain first word.
  const names = new Set(findNames(`x ${sentence}`).flatMap((name) => name.toLowerCase().split(/\s+/)));
  const weight = (word) => {
    const key = word.toLowerCase();
    if (GENERIC_WORDS.has(key) || DATE_WORDS.has(key)) return 0;
    return names.has(key) ? 3 : /^\d/.test(word) ? 2 : 1;
  };
  return words
    .map((word, index) => ({ word, index, weight: weight(word) }))
    .sort((left, right) => right.weight - left.weight || left.index - right.index)
    .slice(0, count)
    .sort((left, right) => left.index - right.index)
    .map(({ word }) => word)
    .join(" ");
}

// The same for a sentence in any other language, which is searched for in its own words because
// a translation garbles names. Common words are short in every language, so the longest ones
// say the most, and a capital marks a name; no word lists. Compared in tools/fact-eval.
const MAX_LONGEST_WORDS = 4;
// A character of Chinese or Japanese says as much as some letters.
const LETTERS_PER_CHARACTER = 2.5;
const CAPITAL_LETTERS = 4;

export function longestWords(text, language) {
  const words = [...new Intl.Segmenter(language, { granularity: "word" }).segment(text.normalize("NFKC"))].filter(({ isWordLike }) => isWordLike).map(({ segment }) => segment);
  const lengthOf = (word) => {
    if (/^\p{N}/u.test(word)) return 1;
    const characters = (word.match(/[\p{Script=Han}\p{Script=Katakana}]/gu) || []).length;
    return word.length + characters * (LETTERS_PER_CHARACTER - 1) + (/^\p{Lu}/u.test(word) ? CAPITAL_LETTERS : 0);
  };
  return [...new Set(words)]
    // A single character, and a word in Hiragana only, is grammar.
    .filter((word) => word.length > 1 && !/^\p{Script=Hiragana}+$/u.test(word))
    .map((word, index) => ({ word, index, length: lengthOf(word) }))
    .sort((left, right) => right.length - left.length)
    .slice(0, MAX_LONGEST_WORDS)
    .sort((left, right) => left.index - right.index)
    .map(({ word }) => word)
    .join(" ");
}

// Up to three searches. A long text is searched by its facts, clearest first, which
// skips hooks and opinions; the topic of the whole text fills a free place.
export const MAX_ENGLISH_QUERIES = 3;

export function englishQueries(text, facts) {
  const { opening, topic, detail } = buildEnglishQueries(text);
  // Without `topic` the text is short enough to be searched as it is.
  const isShort = !topic && !detail;
  const byFact = isShort ? [] : facts.map((fact) => buildEnglishQueries(fact.text));
  const queries = byFact.length > 0
    // A topic of one word ("AI") only brings unrelated news.
    ? [byFact[0].opening, byFact[0].detail, ...byFact.slice(1).map((query) => query.opening), topic.includes(" ") ? topic : ""]
    : [opening, topic, detail];
  return [...new Set(queries.filter(Boolean))].slice(0, MAX_ENGLISH_QUERIES);
}

// ---------- The headline of the page ----------
// It is used when a longer text is what it is about: most of its key words are in the text.
// "" otherwise, e.g. for a paragraph on something else or on the front page of a website.
// Words count as the same when they begin alike ("Vetoes" and "vetoed").
const HEADLINE_SHARE = 0.6;

// "Headline - Website", and "标题_网站" in Chinese.
export const titleParts = (title) => String(title || "").split(/\s+[-–—|]\s+|[_|｜]/).filter((part) => part.trim());

export function headlineOf(text, title) {
  const stem = (word) => word.toLowerCase().slice(0, 5);
  const stems = (value) => new Set(cleanQueryTokens(value)
    .filter((word) => !isStopword(word) && !GENERIC_WORDS.has(word.toLowerCase())).map(stem));
  const inText = stems(text);
  const covered = titleParts(title).map((part) => {
    const words = [...stems(part)];
    return { part: part.trim(), words, share: words.filter((word) => inText.has(word)).length / words.length };
  }).filter(({ words, share }) => words.length >= 3 && share >= HEADLINE_SHARE);
  return covered.sort((left, right) => right.words.length - left.words.length)[0]?.part || "";
}
