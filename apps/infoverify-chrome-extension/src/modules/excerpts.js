// ---------- Which words of a long text a result stands for ----------
// Only a sentence or two of a long text are checked. The page shows them darker than the
// rest, so that the colour is not taken for a judgement of the whole text.

// Spaces and line breaks differ between a selection and the page it is from.
const plain = (text) => text.normalize("NFC").replace(/\s+/g, "");

// `parts` were checked: { text, sentence }, as compared with the articles and in the words
// of the text. Those that a related article matches, or all when none does. A headline of
// the page or a translation is not in the text and has no excerpt.
export function findExcerpts(original, parts, related) {
  const isReported = ({ text }) => related.some(({ part }) => part && plain(text).includes(plain(part)));
  const reported = parts.filter(isReported);
  const all = plain(original);
  return (reported.length > 0 ? reported : parts).map(({ sentence }) => sentence.trim()).filter((sentence) => sentence && all.includes(plain(sentence)));
}
