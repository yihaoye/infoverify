// ---------- Headlines that say that the text is false ----------
// Read without a model, so that a debunked rumor does not score as well as a reported
// event. It misses articles that simply report the opposite.
//
// Words such as "denied" and "hoax" are often part of the news itself: "bail denied",
// "hoax bomb", "charged with bribery, denies wrongdoing". They only count when what is
// denied is what the text says. Examples: tests/denial.test.mjs.
import { isLongText } from "./facts.js";

const any = (...patterns) => new RegExp(patterns.join("|"), "iu");

const FACT_CHECK = String.raw`\bfact[- ]?check(?:ed|s|ing)?\b(?! (?:program|partner|team|site|group|law|contract|deal|on|in|at)|$)(?!\W+(?:yes|true|correct|it[’']?s true|it is true)\b)`;
// Judge whether something is true, whatever the rest of the headline says.
const CALLS_FALSE = any(
  FACT_CHECK,
  String.raw`\b(?:debunk\w*|bogus|unfounded|myths?|conspiracy theor\w+)\b`,
  String.raw`\bfalsely (?:claim|say|said|stat|suggest|assert|attribut|link|report|shared|circulat)\w*`,
  String.raw`\b(?:is|are|was|were) (?:false|not true|untrue)\b`,
  String.raw`\b(?:misinformation|disinformation)\b`,
  "辟谣|闢謠|谣言|謠言|造谣|不实|不實|虚构|虛構|假的|假消息|假新闻|假新聞|事实核查|事實查核|否认|否認|(?:没有|缺乏)(?:充分)?科学依据",
  "デマ|誤情報|偽情報|ファクトチェック|否定",
  String.raw`\b(?:bulos?|desmiente\w*|es fals[oa]|no hay (?:evidencia|pruebas))\b`
);
const HOAX = /\bhoax\w*\b/iu;
const DENIES = /\bden(?:y|ies|ied)\b/iu;
// Followed by what is denied.
const FALSE_CLAIM = /\bfalse (?:claims?|rumou?rs?)\b(?! act\b)(?: (?:of|that|about))?/iu;
const NO_EVIDENCE = /\bno (?:evidence|link)\b(?: (?:of|that|for|between))?|\bno,? there (?:is|are)n[’']t\b/iu;

// ---------- What the text itself says ----------
// News of a denial need not use the words above: "the bank said the data was fake". A
// hoax says "is fake" too ("the Moon landing was fake"), so it only counts in a longer
// text that also says who found or stated it.
const SAYS_FALSE = any(
  String.raw`\b(?:(?:is|are|was|were) (?:all |entirely |completely )?(?:fake|fabricated|made up)|(?:did not|didn['’]t) happen)\b`,
  "(?:是|为|為|属|屬)(?:虚假|假(?:数据|數據|消息|新闻|新聞|的))|不属实|不屬實|子虚乌有|子虛烏有",
  "(?:信息|内容|說法|说法|传言|傳言|消息|数据|數據)[^，。；]{0,20}不符|不存在[^，。；]{0,15}(?:情况|情況|问题|問題|行为|行為)"
);
const STATED_BY = /\b(?:said|says|told|stated|statement|spokes\w+|confirmed|according to)\b|声明|聲明|回应|回應|告诉|告訴|核查|核实|核實|通报|通報/iu;

const reportsDenial = (text) =>
  [CALLS_FALSE, HOAX, DENIES, FALSE_CLAIM, NO_EVIDENCE].some((pattern) => pattern.test(text)) || (isLongText(text) && SAYS_FALSE.test(text) && STATED_BY.test(text));

// The accused denying it does not make the news of the accusation false.
const ACCUSATION = /\b(?:accus|alleg|indict|prosecut|arrest|lawsuit)\w*|\b(?:charged|charges|sues?|sued|suing|trial|pleaded|suspected|suspect)\b/iu;
const ABOUT_FAKE = /\b(?:fake\w*|fraud\w*|scam\w*|swatting|prank\w*|invented|false alarm)\b/iu;
const REFUSED = /\b(?:reject|refus|declin|block|dismiss|prevent|withh[eo]ld|ban|stopp|halt|bar)(?:s|ed|es|ned|red|ing|ning)?\b|\bturn\w* (?:away|down)\b|\bkept (?:from|out)\b|\bstruck down\b/iu;
const GRANTED = /\b(?:grant|approv|allow|permit|accept|releas|admit)\w*|\b(?:got|received|given|won|free on)\b/iu;

// ---------- What a headline denies ----------
// "Denied" also means refused.
const REFUSABLE = /\b(?:bail|bond|parole|visas?|entry|access|requests?|motions?|appeals?|permits?|permission|applications?|petitions?|asylum|coverage|care|treatment|boarding|check-in|licen[cs]es?|approval|release|protection|services?|benefits|loans?|clemency|pardon|injunction|bids?|aid|spots?|hearing|education|right|rights|win|victory|goal|equali[sz]er|penalty|touchdown|td|title|chance|dunk)\b/iu;
const REFUSER = /\b(?:judges?|courts?|magistrate|tribunal|jury|board|commission|council|regulators?|parole board|insurers?|goalkeeper|keeper)\b/iu;
const SAYINGS = /\b(?:claims?|reports?|rumou?rs?|allegations?|accusations?|speculation|suggestions?|it|this|that|them)\b/giu;
// Where the denied thing ends: "denies dirty play after Bears' Monangai is hurt".
const NEXT_CLAUSE = /[,;:|–—]|\b(?:after|as|amid|following|while|despite|when|but|though|because|before)\b/iu;

const COMMON = new Set("the and for with from that this was were are has have had its his her their not but who will would been into over than then any all about says said".split(" "));
const wordsOf = (text) => (text.match(/[\p{L}\p{N}]+/gu) || []).filter((word) => (word.length >= 3 || /\d/.test(word)) && !COMMON.has(word.toLowerCase()));

// "leaked" and "leak", "closure" and "close".
function isSameWord(left, right) {
  const shortest = Math.min(left.length, right.length);
  let shared = 0;
  while (shared < shortest && left[shared] === right[shared]) shared += 1;
  return shared === shortest ? shared >= 3 : shared >= 4 && shared >= shortest * 0.7;
}

// Names alone prove nothing: whoever is in the news denies all kinds of things. So the
// denied thing must share one of the other words with the text.
function isAbout(object, text) {
  const words = wordsOf(text);
  const plain = words.filter((word) => !/^\p{Lu}/u.test(word));
  const said = (plain.length > 0 ? plain : words).map((word) => word.toLowerCase());
  return wordsOf(object).some((word) => said.some((other) => isSameWord(word.toLowerCase(), other)));
}

const objectAfter = (title, match) => title.slice(match.index + match[0].length).split(NEXT_CLAUSE)[0].trim();

function deniesText(title, text) {
  const match = title.match(DENIES);
  if (!match) return false;
  const subject = title.slice(0, match.index);
  const object = objectAfter(title, match);
  const isPassive = /^denied$/iu.test(match[0]) && (!object || /^(?:by|to|for|in|at|on)\b/iu.test(object)) && !/\b(?:has|have|had)\s*$/iu.test(subject);
  const isRefusal = isPassive ? !subject.match(SAYINGS) : REFUSABLE.test(object) || REFUSER.test(subject) || REFUSED.test(text);
  if (isRefusal) return GRANTED.test(text) && !REFUSED.test(text);
  if (ACCUSATION.test(text)) return false;
  const thing = object.replace(SAYINGS, " ");
  // "The palace denies the reports".
  if (isPassive || wordsOf(thing).length === 0) return true;
  return isAbout(thing, text);
}

// Whether what follows the match is what the text says.
function isFollowedByText(pattern, title, text) {
  const match = title.match(pattern);
  return Boolean(match) && isAbout(objectAfter(title, match) || title, text);
}

// "Hoax bomb" and "swatting hoax" name what happened; "the video is a hoax" judges it.
const HOAX_EVENT = /\bhoax\W+(?:\w+\W+)?(?:bombs?|devices?|calls?|threats?|shooting|packages?|explosives?|emergency)\b|\b(?:bomb|swatting|threat|shooting|medal|prize|911|school) hoax/iu;
const callsHoax = (title, text) => HOAX.test(title) && !HOAX_EVENT.test(title) && !ABOUT_FAKE.test(text);

// Most fact checks find that something is false, but some confirm it and stress the verb:
// "he DID say it", "she IS his cousin". What follows the verb must be what the text says:
// "the video IS AI-generated" confirms nothing. Without a "?", "Did" after a subject is
// stressed too.
const STRESSED = /(?<=[\p{L}\p{N},.'"’”] )(?:[Dd]id|DID|DOES|DO|IS|ARE|WAS|WERE|HAS|HAVE|HAD)\b/u;
const STRESSED_NO = /\b(?:NOT|NEVER|NO)\b|\b(?:[Dd]id|DID)(?:[Nn]['’][Tt]| [Nn]ot| [Nn]ever)\b/u;
const AFTER_FACT_CHECK = new RegExp(FACT_CHECK, "giu");

function confirms(title, text) {
  const verdict = title.replace(AFTER_FACT_CHECK, "|");
  // In capitals throughout, no word is stressed.
  if (verdict === title || verdict === verdict.toUpperCase() || verdict.includes("?") || STRESSED_NO.test(verdict) || CALLS_FALSE.test(verdict)) return false;
  return isFollowedByText(STRESSED, verdict, text);
}

// ---------- Marking articles ----------
// Words, and pairs of neighbouring Chinese characters.
const piecesOf = (text) => new Set([...(text.toLowerCase().match(/[a-z0-9]{2,}/g) || []), ...[...text.matchAll(/(?=(\p{Script=Han}{2}))/gu)].map((match) => match[1])]);

// A news digest puts several stories in one headline: only the one closest to the
// claim can deny it.
function closestStory(title, text) {
  const stories = title.split(/[；;]/).filter((story) => story.trim());
  if (stories.length < 2) return title;
  const known = piecesOf(text);
  const shared = (story) => [...piecesOf(story)].filter((piece) => known.has(piece)).length;
  return stories.reduce((best, story) => (shared(story) > shared(best) ? story : best));
}

// A claim that is itself a denial would be supported by such headlines.
export function markDenials(claim, items) {
  if (reportsDenial(claim.original) || reportsDenial(claim.english)) return items;
  const all = `${claim.original} ${claim.english}`;
  // The headlines these rules read are English.
  const text = claim.english || claim.original;
  const isDenial = (title) => (CALLS_FALSE.test(title) && !confirms(title, text)) || deniesText(title, text) || isFollowedByText(FALSE_CLAIM, title, text) || isFollowedByText(NO_EVIDENCE, title, text) || callsHoax(title, text);
  // The model takes "Fact check: did he say X?" for support of X. When it and the words
  // disagree, the headline counts for neither side.
  const marked = { related: "contradict", support: "related" };
  return items.map((item) => (marked[item.stance] && isDenial(closestStory(item.title, all)) ? { ...item, stance: marked[item.stance] } : item));
}
