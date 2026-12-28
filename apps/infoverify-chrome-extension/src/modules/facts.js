// ---------- Statements in a text that can be checked, as opposed to opinions ----------
// They are what gets searched. Rules, not a model: they take no time and no download. Compared with models in tools/fact-eval.
import { chineseKeyWords, findNames, headlineOf, sharesTopic, splitSentences } from "./keywords.js";
import { pastPeriod } from "./dates.js";
import { findDetails } from "./details.js";
import { textUnits } from "./utils.js";

const HAN = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

// Something that happened or was done, or an outcome that can be looked up.
const EVENT = new RegExp([
  String.raw`\b(?:announc|admit|indict|collaps|block(?:ed|s|ing)\b|shut(?:s|ting)?\b|strikes?\b|quit(?:s)?\b|step(?:s|ped|ping) down|launch|releas|unveil|su(?:ed|es|ing)\b|fin(?:ed|es)\b|acquir|merge[rd]|resign|appoint|elect(?:ed|s|ion)\b|arrest|charg(?:ed|es)\b|convict|sentenc|bann(?:ed|ing)\b|bans?\b|recall|layoff|la(?:id|ys|ying) off|fir(?:ed|es)\b|die[ds]?\b|kill|injur|crash|explo[ds]|erupt|struck|hit(?:s)?\b|earthquake|won\b|wins?\b|lost\b|defeat|beat(?:s)?\b|overtak|surpass|exceed|boom|surg(?:ed|es|ing)\b|soar|plung|slump|doubl(?:ed|es)\b|tripl(?:ed|es)\b|expand|reject|approv|cancel|delay|postpon|suspend|clos(?:ed|es|ing)\b|open(?:ed|s)\b|rais(?:ed|es|ing)\b|cut(?:s|ting)?\b|ris(?:es|en|ing)\b|rose\b|f[ae]ll(?:s|en)?\b|drop(?:s|ped)\b|grew\b|declin|increas|decreas|sold\b|sell(?:s|ing)\b|bought\b|buys?\b|paid\b|pay(?:s|ing)\b|sign(?:ed|s)\b|agree[ds]\b|ended\b|start(?:ed|s)\b|join(?:ed|s)\b|left\b|return(?:ed|s)\b|report(?:ed|s)\b|confirm|den(?:ied|ies)\b|warn(?:ed|s)\b|found\b|discover|cause[ds]?\b|lawsuits?\b|caught fire|evacuat|stole\b|leak|hack|breach|investigat|extend|introduc|invest(?:ed|s|ing)\b|clear(?:ed|s)\b|resum|replac|prevent(?:s|ed)\b|spread|train(?:ed|s)\b|turned\b|put\b|slowed\b|failed\b|became\b|becom(?:es|ing)\b)`,
  String.raw`\b(?:anunci|lanz[óa]|public[óa]|denunci|demand[óa]|mult[óa]|compr[óa]|vendi|dimiti|renunci|nombr[óa]|eligi|detuv|detenid|arrest|conden|prohibi|retir[óa]|despid|despedi|muri[óo]|falleci|mat[óo]|herid|explot|terremoto|incendi|gan[óo]|perdi[óo]|super[óa]|rechaz|aprob|aplaz|suspend|cerr[óa]|abri[óo]|subi[óo]|sube[n]?\b|baj[óa]|cay[óo]|aument|redu[cj]|recort|firm[óa]|acord|confirm|neg[óo]|advirti|descubri|caus|provoc|investig|invirti|pag[óa]|registr)`,
  "発表|発売|開始|提訴|買収|辞任|就任|逮捕|禁止|リコール|解雇|削減|死亡|死去|爆発|火災|地震|上陸|受賞|優勝|超え|突破|達し|増加|減少|上昇|下落|値上げ|値下げ|利上げ|利下げ|赤字|黒字|承認|延期|中止|停止|閉鎖|開業|締結|投資|発見|確認|否定|警告|調査|打ち上げ|引き起こ|感染|当選|退任|撤退|売上",
  "宣布|公布|发布|發布|推出|上市|起诉|起訴|追授|授予|罚款|罰款|处罚|收购|收購|合并|辞职|辭職|卸任|上任|任命|当选|當選|被捕|逮捕|拘留|判处|判決|禁止|禁令|召回|裁员|裁員|裁到|裁掉|解雇|降薪|去世|逝世|死亡|遇难|受伤|坠毁|爆炸|起火|火灾|火災|地震|登陆|登陸|洪水|获得|獲得|获奖|夺冠|击败|超过|超過|突破|创下|创历史|达到|达成|增至|降至|增长|增長|上涨|上漲|下跌|下降|下滑|上升|涨超|跌超|[涨跌]近?\\d|涨价|降价|降息|加息|亏损|虧損|盈利|利润|營收|营收|销量|銷量|交付|批准|否决|取消|推迟|推遲|暂停|暫停|停飞|停产|关闭|關閉|开业|开通|签署|签订|投资|投資|融资|赔偿|賠償|采购|捐赠|没收|要求|邀请|退出|加入|返回|住院|感染|确诊|確診|检出|检测出|发现|發現|证实|證實|否认|否認|回应|指控|批评|警告|称|稱|表示|表明|显示|顯示|致癌|导致|導致|杀死|殺死|传播|傳播|引发|引發|治愈|预防|提高|降低|撞|泄露|洩露|调查|調查|启动|啟動|发射|發射|击中|撞击"
].join("|"), "iu");

// A judgement, a feeling, advice, or talk about oneself.
const OPINION = new RegExp([
  String.raw`\b(?:I|I['’](?:m|d|ve|ll)|me|my|mine|we|our|you|your|yours|let['’]s)\b`,
  String.raw`\b(?:should|shouldn['’]t|ought|hope|wish|feel|seems?|maybe|perhaps|probably|obviously|clearly|frankly|honestly|everybody knows|everyone knows|no[- ]brainer|big deal|good luck|good news|bad news|ashamed|ridiculous|terrible|awful|amazing|brilliant|beautiful|wonderful|best|worst|great|stupid|evil|hypocrites?|sad|pity|quite|reasonable|easier|hard to)\b`,
  String.raw`\b(?:creo|pienso|opino|me|mi|mis|yo|nosotros|nuestr[oa]s?|deber[ií]an?|ojal[áa]|espero|quiz[áa]s?|tal vez|seguramente|probablemente|obviamente|sinceramente|incre[ií]ble|horrible|maravillos[oa]|mejor|peor|verg[üu]enza|l[áa]stima|genial)\b`,
  "私|僕|俺|思う|思い|感じ|べき|かもしれ|だろう|でしょう|ほしい|欲しい|すごい|最高|最悪|素晴らし|残念|ひどい|ありがとう|頑張|皆さん|みんな",
  "我|咱|你|您|大家|觉得|覺得|感觉|感覺|希望|但愿|应该|應該|应当|值得|建议|建議|欢迎|歡迎|感谢|感謝|谢谢|加油|祝|前途|未来可期|太(?:牛|棒|美|帅|差|难|惨|好|香|强|累|扯|假|可怕|过分|厉害|难受|贵了)|真的|真是|真让|真叫|才叫|厉害|牛逼|之光|良心|垃圾|恶心|可怜|可惜|遗憾|其实|说白|不管怎么|无论如何|显然|当然|难道|岂不|廉价感|伟大|英雄|幸福|美好|最差|最好|最美|小道消息"
].join("|"), "u");

const HYPOTHETICAL = /\b(?:if|would|could|might|imagine|suppose|si|podr[ií]an?)\b|もし|如果|假如|要是|万一|也许|或许|说不定/iu;
const QUESTION = /[?？]\s*["”’」』]?$|为什么|為什麼|怎么会|凭什么|何时才|究竟|\b(?:who|why) (?:would|does|do|is|are)\b/iu;

const FIGURE = /\d|[一二两三四五六七八九十百千]+(?:成|倍|万|亿|千|百|名|人|架|家|辆|起|次|例)|\b(?:hundreds|thousands|millions|billions|dozens|a (?:third|quarter)|half)\b/iu;
const DATE = /\d{4}年|\d{1,2}月(?:\d{1,2}日)?|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\b(?:19|20)\d{2}\b|今年|去年|昨天|昨日|今天|近日|上半年|下半年|昨年|\b(?:ayer|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b|\b(?:yesterday|today|last (?:week|month|year)|this (?:week|month|year)|january|february|march|april|june|july|august|september|october|november|december)\b/iu;

// Endings of places, organisations and offices: Chinese has no capital letters.
const HAN_NAME = /[《“「『][^》”」』]{2,20}[》”」』]|\p{Script=Han}{1,8}(?:公司|集团|集團|银行|銀行|大学|大學|医院|醫院|法院|政府|警方|部长|部長|总统|總統|首相|主席|主任|总理|市长|市長|委员会|委員會|协会|协會|研究所|研究院|航空|汽车|汽車|手机|科技|卫生部|外交部|财政部|海关|省|市|县|區|区|州|国|國|镇|队|隊|奖|獎|号|號|飞船|卫星|疫苗|病毒|台风|颱風|股|指数)|\p{Script=Katakana}[\p{Script=Katakana}ー]{2,}|[A-Za-z][A-Za-z0-9.-]+/u;

// Subjects that say nothing about who is meant.
const VAGUE_SUBJECT = /^(?:他|她|它|他们|她们|它们|有人|有的|网友|網友|某|这|那|這|此|该|該|最近|目前|现在|相关|相關|不少|很多|许多|許多|一些|所有|公司|企业|员工|后来|然后|但|而|也|还|又|就|都|已|不)/u;

function namesSomeone(text) {
  if (!HAN.test(text)) return findNames(`x ${text}`).length > 0;
  if (HAN_NAME.test(text)) return true;
  // "美联储宣布降息": whatever stands before the event is who did it.
  const subject = text.slice(0, Math.max(0, text.search(EVENT))).replace(/^[\s\p{P}]+/u, "");
  return subject.length >= 2 && !VAGUE_SUBJECT.test(subject);
}

function describe(text) {
  const figure = FIGURE.test(text);
  const event = EVENT.test(text);
  const named = namesSomeone(text);
  const dated = DATE.test(text);
  let score = (event ? 1.5 : 0) + (named ? 1 : 0) + (figure ? 1 : 0) + (dated ? 0.5 : 0);
  if (OPINION.test(text)) score -= 1.5;
  if (HYPOTHETICAL.test(text)) score -= 0.75;
  if (QUESTION.test(text)) score -= 2;
  return { text, score, who: named, what: event || figure, extent: figure || dated };
}

// News says "on Thursday" and "is recalling"; background says "in 1996" and "every
// year". Counts the more, the less a text says at its start what it is about.
const RECENT = /\b(?:today|yesterday|tonight|this (?:week|weekend|month|morning)|last (?:night|week)|(?:on )?(?:mon|tues|wednes|thurs|fri|satur|sun)day|now|just)\b/i;
const UNDER_WAY = /\b(?:is|are) (?:\w+ )?\w+ing\b|\bhas \w+ed\b|\bwill\b/;
const LONG_AGO = /\b(?:decades?|for (?:years|more than|almost)|every year|a year)\b/i;

const YEAR = /\b(?:1[5-9]|20)\d\d(?=s?\b)/g;
// In January, news from December still carries the old year.
const NEWS_MONTHS = 2;
// "An adviser said that Google should pay" reports an opinion, which is a fact.
const REPORTED = /\b(?:said|says|told \w+|ruled|decided|warned|announced|argued) that\b/i;
const FIRST_PERSON = /\b(?:I|me|my|we|our)\b/;

function isLongAgo(sentence, now) {
  const oldest = new Date(now.getFullYear(), now.getMonth() - NEWS_MONTHS).getFullYear();
  return LONG_AGO.test(sentence) || (sentence.match(YEAR) || []).some((year) => Number(year) < oldest);
}

// How much an English sentence looks like the news in a text. In a text about the past
// (`isPast`) an old date is part of the event, not a sign of background.
export function newsworthiness(sentence, now = new Date(), isPast = false) {
  const reported = REPORTED.test(sentence) && !FIRST_PERSON.test(sentence) && OPINION.test(sentence);
  return describe(sentence).score + (reported ? 1.5 : 0) + (RECENT.test(sentence) ? 1.5 : 0) + (UNDER_WAY.test(sentence) ? 0.5 : 0) - (!isPast && isLongAgo(sentence, now) ? 1.5 : 0);
}

// Below this a statement counts as an opinion. Checked in tools/fact-eval.
const MIN_SCORE = 1.5;
const MAX_FACTS = 3;
// One search works best with about one clause or two.
const MAX_HAN_CHARS = 40;
const MAX_WORDS = 18;
// The first clause with a name usually says who the sentence is about.
const SUBJECT_BONUS = 1;

// Clauses that only say where something was heard.
const ATTRIBUTION = /^(?:according to|as reported by|据|根据|根據|según|de acuerdo con)(?![^,，]*[:：].)|(?:发现|發現|表示|宣布|介绍|介紹|透露|显示|顯示|报道|報道|指出|称|稱)[，：,:\s]*$/iu;
const REPORTED_THAT = /^.*?\b(?:says?|said|told \w+|shows?|showed|found|announced|reports?|reported|believes?|claims?|claimed) that\s+/i;
const LEADING_LINK = /^(?:and|but|with|while|which|that|so)\s+(?:that\s+)?/i;

const fitsSearch = (text) => HAN.test(text) ? text.length <= MAX_HAN_CHARS : text.split(/\s+/).length <= MAX_WORDS;

// The run of neighbouring clauses that is most worth checking, without the
// "according to people familiar with the matter" around it.
function bestPart(sentence, focus) {
  const all = sentence.split(/(?<=[,;:]\s)(?!\d{4}\b)|(?<=[，；：])/u).filter((clause) => clause.trim());
  const best = bestRun(all, (clause) => ATTRIBUTION.test(clause.trim()), focus);
  // With nothing else to check, that someone said it is the fact.
  return best?.score >= MIN_SCORE ? best : bestRun(all, () => false, focus);
}

function bestRun(clauses, skip, focus) {
  const subject = clauses.findIndex((clause) => !skip(clause) && namesSomeone(clause));
  let best = null;
  for (let start = 0; start < clauses.length; start += 1) {
    for (let end = start + 1; end <= clauses.length; end += 1) {
      if (skip(clauses[end - 1])) break;
      const text = clauses.slice(start, end).join("").trim().replace(/[\s,;:.，；：。]+$/u, "").replace(LEADING_LINK, "");
      if (end > start + 1 && !fitsSearch(text)) break;
      const inner = describe(text.replace(REPORTED_THAT, ""));
      const part = inner.score >= MIN_SCORE ? inner : describe(text);
      const rank = part.score + (start <= subject && subject < end ? SUBJECT_BONUS : 0) + (part.score >= MIN_SCORE ? focus(text) : 0);
      if (!best || rank > best.rank) best = { ...part, rank };
    }
  }
  return best;
}

// Numbers and dates are in side details as often as in the main point, which is what a
// Chinese text keeps coming back to. English texts have a model for this (statement.js).
const FOCUS_WORDS = 6;
const FOCUS_BONUS = 4;

function focusOf(text, title) {
  const words = chineseKeyWords(text, title).filter(({ recurs }) => recurs).slice(0, FOCUS_WORDS);
  const total = words.reduce((sum, { weight }) => sum + weight, 0);
  return (part) => (total ? FOCUS_BONUS * words.reduce((sum, { word, weight }) => sum + (part.includes(word) ? weight : 0), 0) / total : 0);
}

// Up to three statements that a stranger could look up, clearest first. `title` is
// that of the page.
export function extractFacts(text, title = "") {
  const normalized = String(text || "").normalize("NFC");
  const focus = focusOf(normalized, title);
  return splitSentences(normalized)
    .map((sentence) => bestPart(sentence, focus))
    .filter((part) => part && part.score >= MIN_SCORE)
    // Among equals the clearest name wins, not the first in the text.
    .sort((left, right) => right.rank - left.rank || nameStrength(right.text) - nameStrength(left.text))
    .slice(0, MAX_FACTS)
    .map(({ text: fact, who, what, extent }) => ({ text: fact, who, what, extent }));
}

// ---------- Shortening a text in which no fact was recognised ----------
// The parts that say the most, wherever they are: a name, a number or a date still
// gives away what a text is about. See CLAUDE.md on why the start will not do.

// Chinese names that no word list knows fall apart into single characters.
const COMMON_HAN = /[的了是在我有和人这那就不都也很上下来去说看到个一二三又再把被给还没什么怎大小多少好后前里外中年月日时天家想要会能做走坐吃喝买叫让跟与或而但只才已从对向为以用过着地得出起开回所如当最更太真几两每各他她它你们啊吧呢吗嘛呀哦可真听话事点些样心头手眼水路楼雨风猫狗车门书钱话笑哭聊玩等找拿放读写打飞哄]/u;
const HAN_CHARACTER = /^\p{Script=Han}$/u;

// How clearly a text names something, in any language: "BMW", "Jensen Huang" and
// "白鱀豚" more than a single capital, which in German is any noun.
function nameStrength(text) {
  if (HAN.test(text) || /\p{Script=Hangul}/u.test(text)) {
    if (/[A-Za-z]{2,}/.test(text)) return 1;
    let run = 0;
    for (const { segment } of new Intl.Segmenter("zh", { granularity: "word" }).segment(text)) {
      run = HAN_CHARACTER.test(segment) && !COMMON_HAN.test(segment) ? run + 1 : 0;
      if (run === 2) return 1;
    }
    // "公司" after "到" is no company's name.
    const name = text.match(HAN_NAME)?.[0] || "";
    const beforeEnding = name.match(/^(\p{Script=Han}+?)(?:公司|集团|集團|\p{Script=Han})$/u)?.[1];
    return name && !(beforeEnding && COMMON_HAN.test(beforeEnding.at(-1))) ? 0.5 : 0;
  }
  const names = findNames(text);
  // "Der Nachbar" at the start need not be a full name.
  const isClear = (name) => /\p{Lu}{2}|\p{Ll}\p{Lu}/u.test(name) || /\s/.test(name) && !(text.startsWith(name) && name.split(" ").length === 2);
  if (names.some(isClear)) return 1;
  return names.length > 0 ? 0.5 : 0;
}

// The word lists know few languages, so a clear name counts for more than they do.
// They replace the names of describe(), which takes any capital at the start for one.
function telling(text) {
  const { score, who } = describe(text);
  return score - (who ? 1 : 0) + 4 * nameStrength(text);
}

const startsClause = (text, index) => index === 0 || /[\s\p{P}]/u.test(text[index - 1]) && /[\p{P}\n]\s*$/u.test(text.slice(0, index));

// Stretches of up to `maxChars`, each from the start of a clause, or from any word
// of a clause that is longer than that.
function stretches(sentence, maxChars) {
  if (sentence.length <= maxChars) return [sentence];
  const words = [...new Intl.Segmenter(undefined, { granularity: "word" }).segment(sentence)];
  const clauseStarts = words.filter(({ index }) => startsClause(sentence, index)).map(({ index }) => index);
  const isLongClause = (index) => {
    const start = clauseStarts.findLast((clauseStart) => clauseStart <= index);
    return (clauseStarts.find((clauseStart) => clauseStart > index) ?? sentence.length) - start > maxChars;
  };
  return words
    .filter(({ index, isWordLike }) => isWordLike && (clauseStarts.includes(index) || isLongClause(index)))
    .map(({ index }) => {
      const end = words.filter((word) => word.index + word.segment.length <= index + maxChars).at(-1);
      // A single word can be longer than the limit.
      return sentence.slice(index, end?.index >= index ? end.index + end.segment.length : index + maxChars);
    })
    // Not the last word or two of a long clause.
    .filter((part, position) => position === 0 || part.length * 2 >= maxChars);
}

const splitClauses = (sentence) => sentence.split(/(?<=[,;:]\s)|(?<=[，；：])/u).filter((clause) => textUnits(clause) >= 3);

// The `count` most telling stretches from different sentences, best first. Small talk
// next to a better one is left out. With `brief`, a single clause wins when it says as
// much as the sentence: a search for a whole chatty sentence finds nothing.
export function tellingParts(text, maxChars, count, { brief = false } = {}) {
  const best = (sentence) => {
    const parts = [...stretches(sentence, maxChars), ...(brief ? splitClauses(sentence).filter((clause) => clause.length <= maxChars) : [])]
      .map((part) => ({ part: part.trim(), score: telling(part.trim()) }))
      .sort((left, right) => right.score - left.score || right.part.length - left.part.length);
    const equal = parts.filter(({ score }) => score === parts[0].score);
    return (brief && parts[0].score > 0 ? equal.at(-1) : equal[0]).part;
  };
  return [...new Set(splitSentences(text))]
    .map((sentence) => ({ sentence, score: telling(sentence) }))
    // Among equals the longest says the most; the first would again be the start.
    .sort((left, right) => right.score - left.score || right.sentence.length - left.sentence.length)
    .filter(({ score }, index, sorted) => index === 0 || sorted[0].score <= 0 || score * 2 >= sorted[0].score)
    .slice(0, count)
    .map(({ sentence }) => best(sentence));
}

// As many of the most telling sentences as fit, in their own order.
export function shorten(text, maxChars) {
  if (text.length <= maxChars) return text;
  // Only a sentence longer than the limit is cut.
  const sentences = splitSentences(text).flatMap((sentence) => tellingParts(sentence, maxChars, 1));
  const kept = new Set();
  let length = 0;
  for (const [index] of sentences.map((sentence, index) => [index, telling(sentence)]).sort((left, right) => right[1] - left[1])) {
    if (length + sentences[index].length > maxChars) continue;
    kept.add(index);
    length += sentences[index].length + 1;
  }
  return sentences.filter((_, index) => kept.has(index)).join("\n");
}

// The word lists cover these languages. Texts too short for language detection are
// recognised by their script.
const FACT_LANGUAGES = new Set(["en", "zh", "es", "ja"]);
const COVERED_SCRIPTS = /^[\p{Script=Latin}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Common}\p{Script=Inherited}]*$/u;

// Judgements, wishes and questions make up at least half of the sentences.
function isMostlyOpinion(text) {
  const sentences = splitSentences(text);
  const opinions = sentences.filter((sentence) => OPINION.test(sentence) || QUESTION.test(sentence));
  return opinions.length * 2 >= sentences.length;
}

// - `facts`: in the words of the text. In a language without word lists they come
//   from the English translation (`inOriginalWords` is false); without one, null.
// - `topic`: what a long text is searched for and compared by: its facts, or the
//   headline of its page with the facts that belong to it.
// - `english`: the facts of the English text, for the English searches.
// - `details`: how concrete the text is, once in its own words and once in English. A
//   translation can lose details but does not add any. Null when neither can be judged.
// - `opinion`: there is nothing to look up. A plain statement in which no fact was
//   recognised ("The Earth is flat") is not called an opinion.
export function findFacts({ original, english = "", language = "", title = "" }) {
  const base = language.toLowerCase().split("-")[0];
  const covered = FACT_LANGUAGES.has(base) || ((!base || base === "unknown") && COVERED_SCRIPTS.test(original));
  const translated = english && english !== original ? extractFacts(english) : null;
  const facts = covered ? extractFacts(original, title) : translated;
  const headline = isLongText(original) ? headlineOf(original, title) : "";
  return {
    facts,
    topic: headline ? [{ text: headline }, ...(facts || []).filter(({ text }) => sharesTopic(text, headline))] : facts,
    inOriginalWords: covered,
    english: translated || (covered ? facts : []),
    details: covered || translated ? [covered && original, translated && english].filter(Boolean).map(findDetails) : null,
    opinion: facts?.length === 0 && isMostlyOpinion(covered ? original : english)
  };
}

// A text up to this many words is a claim already.
const SHORT_TEXT_UNITS = 20;
export const isLongText = (text) => textUnits(text) > SHORT_TEXT_UNITS;

// The time in the past that a whole text is about, or null. In a long one a year alone is
// in the background of news as often as in a text about the past.
export function pastOf(text) {
  const period = pastPeriod(text);
  return isLongText(text) && period?.exactness === 0 ? null : period;
}

// Each headline costs time in proportion to the length of what it is compared with.
const MAX_COMPARED_CHARS = 600;

// What a long text is compared with: its facts, one per line, or its most telling
// sentences when no fact was recognised.
export function focusOnFacts(text, facts) {
  if (!isLongText(text)) return text;
  return facts?.length > 0 ? facts.map((fact) => fact.text).join("\n") : shorten(text, MAX_COMPARED_CHARS);
}
