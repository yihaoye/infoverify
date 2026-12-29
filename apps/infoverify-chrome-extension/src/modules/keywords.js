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
  if (isChinese(sentence)) return chineseKeyWords(sentence).length;
  return cleanQueryTokens(sentence).filter((token) => !isStopword(token) && !GENERIC_WORDS.has(token.toLowerCase()) && !DATE_WORDS.has(token.toLowerCase())).length;
}

// The words of a sentence worth searching for, wherever they are in it: names, then
// numbers, then other words. A few of them find more than the whole sentence does
// (tools/fact-eval).
const MAX_KEY_WORDS = 5;

export function keyWords(sentence) {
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
    .slice(0, MAX_KEY_WORDS)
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

// ---------- Key words of a Chinese text ----------
// Google News finds little for a whole Chinese sentence, and a text says what it is
// about by coming back to it. So the words that recur in the text, or that the title
// of its page has too, are searched together. Compared in tools/fact-eval.
const MAX_CHINESE_KEY_WORDS = 4;

// Single characters that belong to no name.
const LOOSE_HAN = /[的了是在我有和人这那就不都也很上下来去说看到个一二三四五六七八九十百千万亿又再把被给还没怎大小多少好后前里外中年月日时天想要会能做让跟与或而但只才已从对向为以用过着得出起所如当最更太几两每各他她它你们啊吧呢吗嘛呀可真些样将于无需致因由其该此使指称则且并及等约近超逾至自成次名篇款项种位台部家起件条张倍半内间未应须曾仍均即若虽却既遭受获控]/u;

const GENERIC_CHINESE = new Set((
  "表示 表明 显示 认为 指出 透露 宣布 报道 报告 称为 发现 发布 公布 释出 研究 人员 研究人员 团队 公司 企业 机构 用户 消费者 问题 情况 " +
  "可能 可以 能够 需要 应该 必须 已经 正在 目前 现在 如今 最近 近日 今年 去年 明年 本周 上周 周一 周二 周三 周四 周五 周六 周日 当天 随后 之后 " +
  "以前 之前 以来 期间 时间 开始 继续 进行 使用 提供 包括 包含 通过 根据 由于 因此 因为 所以 但是 然而 如果 虽然 以及 并且 同时 此外 其中 其他 " +
  "其它 任何 所有 一些 一个 一种 一项 一名 这些 那些 这种 这个 他们 她们 它们 我们 你们 自己 没有 不是 不会 就是 成为 作为 相关 主要 重要 不同 " +
  "大量 部分 大部分 完全 非常 比较 更多 许多 很多 数百 首次 第一 方面 方式 工作 结果 原因 影响 要求 存在 出现 产生 导致 增加 增长 得到 获得 位于 " +
  "来自 关于 对于 相比 例如 比如 甚至 仍然 只有 只能 无法 不能 是否 如何 什么 为何 达到 左右 以上 以下 之间 万人 美元 欧元"
).split(" "));

export const isChinese = (text) => /\p{Script=Han}/u.test(text) && !/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(text);

// Words and names. The segmenter takes names it does not know apart ("肯 德 基"),
// so loose characters in a row are joined again.
function chineseWords(text) {
  const words = [];
  let loose = "";
  const endLoose = () => {
    if (loose.length > 1) words.push(loose);
    loose = "";
  };
  // "Claude Opus 5.6" and "Freenet 1.0" are one name each.
  for (const piece of text.split(/([A-Za-z][A-Za-z0-9.+-]*(?: (?:[A-Z][A-Za-z0-9.+-]*|\d+(?:\.\d+)+))*)/)) {
    if (/^[A-Za-z]/.test(piece)) {
      endLoose();
      words.push(piece.replace(/[.-]+$/, ""));
      continue;
    }
    for (const { segment, isWordLike } of new Intl.Segmenter("zh", { granularity: "word" }).segment(piece)) {
      if (isWordLike && /^\p{Script=Han}$/u.test(segment) && !LOOSE_HAN.test(segment)) {
        loose += segment;
        continue;
      }
      endLoose();
      if (isWordLike && /^\p{Script=Han}{2,}$/u.test(segment)) words.push(segment);
    }
    endLoose();
  }
  return words.filter((word) => word.length > 1 && !/^的|的$/.test(word) && !GENERIC_CHINESE.has(word));
}

const countOf = (text, word) => text.split(word).length - 1;

// [{ word, weight, recurs }], the most telling first; empty for other languages. The title only
// adds weight to words of the text: the text may be about something else on the page. For a
// sentence, `whole` is the text that it is from, where its words may recur.
export function chineseKeyWords(text, title = "", whole = text) {
  if (!isChinese(text)) return [];
  const weighted = [...new Set(chineseWords(text))].map((word) => {
    const count = countOf(whole, word);
    const inTitle = title.includes(word);
    return { word, weight: Math.min(count, 4) + (inTitle ? 3 : 0) + (/^[A-Za-z]/.test(word) ? 1 : 0), recurs: count > 1 || inTitle };
  });
  // Among equals the longer word says more. Two equally long ones keep their order,
  // which decides only which of them fills the last place.
  return weighted.sort((left, right) => right.weight - left.weight || right.word.length - left.word.length);
}

export function chineseQuery(text, title, whole) {
  const words = [];
  for (const { word } of chineseKeyWords(text, title, whole)) {
    if (words.length === MAX_CHINESE_KEY_WORDS) break;
    if (!words.some((other) => other.includes(word) || word.includes(other))) words.push(word);
  }
  // A single word brings all news about it, unless it is as exact as "Freenet 1.0".
  return words.length > 1 || /[A-Za-z].*\d/.test(words[0] || "") ? words.join(" ") : "";
}

// The headline of the page, without the name of the website, when a longer Chinese text
// is what it is about: most of its key words are in the text. "" otherwise, e.g. for a
// paragraph on something else or on the front page of a website.
const HEADLINE_SHARE = 0.6;

export function headlineOf(text, title) {
  if (!isChinese(text)) return "";
  const covered = String(title || "").split(/\s+[-–—|]\s+|[_|｜]/).map((part) => {
    const words = [...new Set(chineseWords(part))];
    return { part: part.trim(), words, share: words.filter((word) => text.includes(word)).length / words.length };
  }).filter(({ words, share }) => words.length >= 2 && share >= HEADLINE_SHARE);
  return covered.sort((left, right) => right.words.length - left.words.length)[0]?.part || "";
}

// The same for an English text. Words count as the same when they begin alike
// ("Vetoes" and "vetoed").
export function englishHeadlineOf(text, title) {
  const stem = (word) => word.toLowerCase().slice(0, 5);
  const stems = (value) => new Set(cleanQueryTokens(value)
    .filter((word) => !isStopword(word) && !GENERIC_WORDS.has(word.toLowerCase())).map(stem));
  const inText = stems(text);
  const covered = String(title || "").split(/\s+[-–—|]\s+/).map((part) => {
    const words = [...stems(part)];
    return { part: part.trim(), words, share: words.filter((word) => inText.has(word)).length / words.length };
  }).filter(({ words, share }) => words.length >= 3 && share >= HEADLINE_SHARE);
  return covered.sort((left, right) => right.words.length - left.words.length)[0]?.part || "";
}

// Whether a fact is about what the headline says, not a side detail.
export function sharesTopic(fact, headline) {
  return new Set(chineseWords(headline).filter((word) => fact.includes(word))).size >= 2;
}
