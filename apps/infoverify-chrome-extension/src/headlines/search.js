// ---------- Searching the headlines on the device ----------
// Each word is looked for in the text of all headlines, without an index: building one takes
// longer and needs twice the memory (tools/headline-index/README.md).

// "Eight" and "8" are the same, and so are "7000" and "7,000".
const NUMBERS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
const VALUES = new Map(NUMBERS.map((word, value) => [word, String(value)]));
const WORDS = /\p{N}+(?:\.\p{N}+)?|[\p{L}\p{M}\p{N}]+/gu;
const ENDING = /(?:ies|ied|ing|ed|es|ly|y|e|s)$/;
const ENDINGS = "(?:i?e[sd]|ing|e?s|ly|y|e)?";
const MIN_STEM = 4;
// Scripts that do not put spaces between words.
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;
const INSIDE_A_WORD = /[\p{L}\p{N}]/u;

export const wordsOf = (text) => [...new Set((text.toLowerCase().replace(/(\d),(?=\d{3}(?!\d))/g, "$1").replace(/['’]s(?!\p{L})/gu, "").match(WORDS) ?? [])
  .map((word) => VALUES.get(word) ?? word))];

// The part that the forms of a word have in common.
export function stemOf(word) {
  const stem = word.replace(ENDING, "");
  return stem.length < MIN_STEM || UNSPACED.test(word) ? word : stem;
}

// Of a word that `count` of `total` headlines have. Rare ones say more.
export const chanceWeight = (total, count) => Math.log(1 + (total - count + 0.5) / (count + 0.5));

// How `word` can start in a headline, and what may follow. "attacks" is to find "attack" and
// "attacked" too.
function formsOf(word) {
  if (UNSPACED.test(word)) return { starts: [word], end: null };
  const end = (endings) => new RegExp(`${endings}(?![\\p{L}\\p{N}])`, "uy");
  if (/^\d+$/.test(word)) return { starts: [...new Set([word, word.replace(/\B(?=(?:\d{3})+$)/g, ","), NUMBERS[word] ?? word])], end: end("") };
  const stem = stemOf(word);
  return { starts: [stem], end: end(stem.length < MIN_STEM ? "s?" : ENDINGS) };
}

// Where each line of a text or of its bytes starts.
function lineStarts(lines, newLine) {
  const starts = [0];
  for (let at = lines.indexOf(newLine); at !== -1; at = lines.indexOf(newLine, at + 1)) starts.push(at + 1);
  return starts;
}

// `file`: the bytes of headlines, one per line, and then of their addresses in the same order.
export function prepareList(file, about) {
  const inFile = lineStarts(file, "\n".charCodeAt());
  const count = inFile.length / 2;
  const read = (from, to) => new TextDecoder().decode(file.subarray(inFile[from], (inFile[to] ?? file.length + 1) - 1));
  const text = read(0, count).toLowerCase();
  return { ...about, text, starts: lineStarts(text, "\n"), read: (line) => ({ title: read(line, line + 1), address: read(count + line, count + line + 1) }) };
}

// The lines of `list` with the word.
function linesWith({ text, starts }, forms) {
  const lines = new Set();
  for (const start of forms.starts) {
    let line = 0;
    for (let at = text.indexOf(start); at !== -1; at = text.indexOf(start, at + start.length)) {
      if (forms.end) {
        forms.end.lastIndex = at + start.length;
        if ((at > 0 && INSIDE_A_WORD.test(text[at - 1])) || !forms.end.test(text)) continue;
      }
      while (starts[line + 1] <= at) line += 1;
      lines.add(line);
    }
  }
  return lines;
}

// BM25, with its usual parameters: rare words count more, and a headline that is long less.
const K1 = 1.2;
const B = 0.75;

// A headline that shares only a few common words with the query is left out, because the models
// would take long to read them all. The weight of a word is about ln(headlines / headlines with
// it), so the sum of a headline reaches ln(headlines) when chance would give less than one with
// the same words. The first few stay in any case: a short query may have nothing better.
// Measured in tools/headline-index/README.md.
const ALWAYS_KEPT = 3;
const isByChance = (sum, total) => sum < Math.log(total);

// `lists`: from `prepareList`. Returns what finds the best headlines for a query, among the
// lists that `accepts` takes: { list, title, address }. A word is looked for only once.
export function searcherOf(lists) {
  const total = lists.reduce((sum, { starts }) => sum + starts.length, 0);
  const usual = lists.reduce((sum, { text }) => sum + text.length, 0) / total;
  const found = new Map();
  const find = (word) => {
    if (!found.has(word)) {
      const forms = formsOf(word);
      const lines = lists.map((list) => linesWith(list, forms));
      const count = lines.reduce((sum, { size }) => sum + size, 0);
      found.set(word, { lines, weight: chanceWeight(total, count) });
    }
    return found.get(word);
  };
  return (query, limit, accepts = () => true) => {
    const words = wordsOf(query).map(find);
    return lists.flatMap((list, index) => {
      if (!accepts(list)) return [];
      const sums = new Map();
      for (const { lines, weight } of words) for (const line of lines[index]) sums.set(line, (sums.get(line) ?? 0) + weight);
      const lengthOf = (line) => (list.starts[line + 1] ?? list.text.length + 1) - 1 - list.starts[line];
      return [...sums].map(([line, sum]) => ({ list, line, sum, score: sum / (1 + K1 * (1 - B + B * lengthOf(line) / usual)) }));
    }).sort((left, right) => right.score - left.score).slice(0, limit)
      .filter(({ sum }, rank) => rank < ALWAYS_KEPT || !isByChance(sum, total))
      .map(({ list, line }) => ({ list, ...list.read(line) }));
  };
}
