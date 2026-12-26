// ---------- How concrete a text is: 5W1H and the levels of DIKW ----------
// The more precise details a text gives, the more ways there are to catch it out, so
// invented stories tend to stay vague. Who did what is the part they give most readily
// and says little. Rules, not a model. The whole text is read; its length earns
// nothing, only details that differ from each other do.
//
// - Data: amounts, and names of exact things (formulas, substances, models, codes).
// - Information: who, what, when, where.
// - Knowledge: why, how, and a source that can be looked up.
// - Wisdom: what the data means, by comparison or consequence.
import { findNames, splitSentences } from "./keywords.js";

const MONTH = String.raw`(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)`;
const DAY = String.raw`\d{1,2}(?:st|nd|rd|th)?`;

// A day, a month of a year, or a time of day.
const EXACT_TIME = new RegExp([
  String.raw`\b${MONTH}\.? ${DAY}\b(?!\d)(?:,? (?:19|20)\d{2}\b)?`,
  String.raw`\b${DAY} (?:of |de )?${MONTH}\b(?:,?(?: de)? (?:19|20)\d{2}\b)?`,
  String.raw`\b${MONTH},? (?:de )?(?:19|20)\d{2}\b`,
  String.raw`\b(?:19|20)\d{2}[-/.]\d{1,2}[-/.]\d{1,2}\b|\b\d{1,2}/\d{1,2}/(?:19|20)?\d{2}\b`,
  String.raw`\b\d{1,2}(?::\d{2}(?::\d{2})?)? ?(?:[ap]\.?m\b\.?)|\b\d{1,2}:\d{2}(?::\d{2})?\b`,
  String.raw`(?:(?:19|20)\d{2}年)?\d{1,2}月\d{1,2}[日号]|(?:19|20)\d{2}年\d{1,2}月|(?:上午|下午|凌晨|晚上)?\d{1,2}[点時时](?:\d{1,2}分)?`
].join("|"), "giu");
// A year, or a time that depends on when the text was written.
const ROUGH_TIME = new RegExp(String.raw`\b(?:in|of|on|since|by|until|en) (?:early |mid-|late )?${MONTH}\b|` + /\b(?:in |since |by |during |of |en )?(?:19|20)\d{2}s?\b(?![-,.]?\d|%)|(?:19|20)\d{2}年|\b(?:yesterday|today|tonight|(?:last|this|next) (?:week(?:end)?|month|year|quarter|spring|summer|autumn|fall|winter|night)|(?:mon|tues|wednes|thurs|fri|satur|sun)day|ayer|hoy)\b|今年|去年|昨天|昨日|今天|本周|上周|本月|上月|上半年|下半年|周[一二三四五六日]|\d{1,2}月/u.source, "giu");

// "in Galway", "near Manaus", "at the University of Tartu".
const NOT_A_PLACE = new RegExp(String.raw`^(?:${MONTH}|(?:mon|tues|wednes|thurs|fri|satur|sun)day|covid|christmas|easter|english|spanish|chinese|french|german|facebook|twitter|instagram|tiktok|youtube|reddit|whatsapp|telegram|google|wikipedia)\b`, "i");
const PLACE = new RegExp([
  String.raw`(?<=\b(?:[Ii]n|[Aa]t|[Nn]ear|[Oo]utside|[Aa]cross|[Oo]ff|[Oo]n|[Ff]rom|[Ee]n)(?: the| el| la| downtown| central| northern| southern| eastern| western)? )(?:(?:U\.?S\.?(?:A\.?)?|U\.?K\.?|UAE|EU)(?![\p{L}\d])|\p{Lu}\p{Ll}[\p{L}’'-]*(?: (?:of |de |del )?\p{Lu}\p{Ll}[\p{L}’'-]*)*)`,
  String.raw`(?![在于於])\p{Script=Han}{2,6}(?:省|市|县|縣|区|區|镇|鎮|村|路|街|州|大学|大學|医院|醫院)|(?<=[在于於])(?!于|於)\p{Script=Han}{2,4}(?=登陆|登陸|举行|發生|发生|召开|开幕|上市)`
].join("|"), "gu");

const WHY = /\b(?:because|due to|owing to|thanks to|as a result of|caused by|driven by|blamed on|attributed to|in response to|in order to|so that|the reason|porque|debido a|a causa de)\b|因为|因為|由于|由於|(?<!原)因(?=[^此而果素])|原因是|为了|為了|ため|によって/giu;
const HOW = /\b(?:by (?:\w+ly )?\w+ing|through (?:a|an|the|its|their)|using|via|by means of|with the help of|mediante|a través de|utilizando)\b|通过|通過|利用|采用|採用|借助|方法是|を使って|を用いて/giu;

// What makes a number mean something: a comparison, or what follows from it.
const MEANING = /\b(?:compared (?:with|to)|(?:up|down) from|(?:rose|fell|grew|dropped|increased|decreased|cut|raised|expanded|extended) (?:\S+ ){0,6}?(?:from|to) \D{0,3}\d|(?:more|less|higher|lower|fewer|larger|smaller|faster|slower|better) than (?:\S+ ){0,3}?(?:a year|last|the (?:previous|average|control|placebo))|year[- ]on[- ]year|year[- ]over[- ]year|a year earlier|versus|per capita|on average|control group|placebo|confidence interval|which means|meaning that|as a result,|therefore|en comparación con)\b|相比|同比|环比|環比|较上年|較上年|高于|低于|对照组|對照組|平均|意味着|意味著|因此|前年比/giu;

// Someone or something named that the text can be held against.
const SOURCE = new RegExp([
  String.raw`https?://\S+|\b(?:doi|arxiv)[:. ]\S+|\b10\.\d{4,}/\S+|\bwww\.\S+`,
  String.raw`\b[Aa]ccording to (?:(?:a|an|the|its|data from|figures from|\p{Ll}+) ){0,4}\p{Lu}[\p{L}.&-]+`,
  String.raw`\b(?:published|reported|posted|appeared|printed) (?:\w+ ){0,3}?(?:in|on|by) (?:the (?:journal )?)?\p{Lu}[\p{L}.&-]+`,
  String.raw`(?:\p{Lu}[\p{L}.’'-]+ )*\p{Lu}[\p{L}.’'-]+,? (?:\p{Ll}+ ){0,3}?(?:said|told|wrote|testified|announced|reported|confirmed)\b`,
  String.raw`\b(?:said|told|wrote|testified) (?:Dr\.? |Prof\.? )?\p{Lu}\p{Ll}+`,
  String.raw`《[^》]{2,30}》|(?:据|据|根据|根據)\p{Script=Han}{2,12}(?:报道|報道|公告|数据|數據|统计|統計)`
].join("|"), "gu");

const NO_PLACE_NAME = /(?:城市|全国|各|某|多|家|的)\p{Script=Han}{0,3}$/u;

// "The company told" names nobody.
const NOT_A_SOURCE = /^(?:the|a|an|it|he|she|they|we|you|i|this|that|these|those|one|some|many|most|experts?|scientists?|doctors?|people|officials?|studies|researchers|but|and|who|what|everyone|everybody|nobody|employees|residents|workers|witnesses|critics|sources)\b|\b(?:was|were|been|being) told$/i;

// Numbers written as words count when they count something.
const NUMBER_WORD = String.raw`(?:[Tt]wo|[Tt]hree|[Ff]our|[Ff]ive|[Ss]ix|[Ss]even|[Ee]ight|[Nn]ine|[Tt]en|[Ee]leven|[Tt]welve|[Tt]hirteen|[Ff]ourteen|[Ff]ifteen|[Ss]ixteen|[Ss]eventeen|[Ee]ighteen|[Nn]ineteen|[Tt]wenty|[Tt]hirty|[Ff]orty|[Ff]ifty|[Ss]ixty|[Ss]eventy|[Ee]ighty|[Nn]inety)(?:-(?:one|two|three|four|five|six|seven|eight|nine))?`;
const AMOUNT = new RegExp([
  String.raw`(?<![A-Za-z\d.,-])(?:US|A|C|HK|NT)?[$€£¥₹]? ?\d+(?:[.,]\d+)*(?:[–-]\d+(?:\.\d+)?)?(?: ?(?:%|°[CF]?|‰)|[ -]?(?:[Tt]housand|[Mm]illion|[Bb]illion|[Tt]rillion|percent(?:age points?)?|per cent|por ciento|millones|mil|bn|[kmµμn]?[gmlLWJ]|mcg|IU|ppm|ppb|dB|Hz|[kMGT]?Hz|[KMGT]B|M|[kMG]?Wh?|km/h|mph|hours?|minutes?|seconds?|days?|weeks?|months?|years?|miles?|feet|foot|inch(?:es)?|pounds?|tons?|tonnes?|times)\b| ?(?:[万亿千百]+)?(?:美元|元|欧元|日元|人|名|台|辆|架|家|例|次|岁|倍|公里|米|吨|克|碗|毫克|毫升|度|小时|分钟|天|年|个|個|円|件|回|歳|年間|万|亿|億|成)| (?!(?:and|or|in|on|at|to|of|the|a|an|for|with|from|by|as|is|are|was|were|has|have|had|but|that|who|which|because|after|before|this|last|since|when|while)\b)\p{Ll}{3,})?`,
  String.raw`\b${NUMBER_WORD}(?= (?:hundred|thousand|million|billion|percent|per cent|times|\p{Ll}{3,}))(?: (?:hundred|thousand|million|billion|percent|per cent|times))?`,
  String.raw`[两三四五六七八九十百千]+(?:成|倍|万|亿|千|百|名|人|架|家|辆|次|例|个|分之[一二三四五六七八九十])`
].join("|"), "gu");

// Substances whose amounts and effects can be checked, but not every noun in "-ine".
const SUBSTANCE = /\b(?:(?:sodium|potassium|calcium|magnesium|ammonium|hydrogen|aluminium|aluminum|zinc|iron|copper|lithium|titanium|silver|lead|chlorine|carbon|nitrous|sulfur|sulphur) (?:\w+ate|\w+ite|\w+ide|dioxide|monoxide)|(?:acetic|citric|ascorbic|hyaluronic|sulfuric|sulphuric|hydrochloric|lactic|folic|salicylic|oleic|linoleic) acid|vitamin [A-K]\d{0,2}|acetaminophen|paracetamol|ibuprofen|aspirin|metformin|ivermectin|hydroxychloroquine|semaglutide|tirzepatide|caffeine|nicotine|glyphosate|formaldehyde|benzene|aspartame|acrylamide|graphene oxide|thimerosal|polysorbate \d+|polyethylene glycol|\p{Ll}{3,}(?:mycin|cillin|statin|prazole|sartan|mab|tinib|vir)|omega-3|bisphenol [A-Z])\b/giu;
// Letter and digit runs: chemical formulas, models, standards, case and flight numbers.
const ELEMENT = String.raw`(?:H|He|Li|Be|B|C|N|O|F|Ne|Na|Mg|Al|Si|P|S|Cl|Ar|K|Ca|Ti|Cr|Mn|Fe|Co|Ni|Cu|Zn|As|Br|Ag|Cd|I|Ba|Pt|Au|Hg|Pb|U)`;
const EXACT_NAME = new RegExp([
  String.raw`(?<![\p{L}\d])(?=[A-Za-z]*[\d₀-₉])(?:${ELEMENT}[\d₀-₉]*){2,}(?![\p{L}\d])|(?<![\p{L}\d])(?:NaCl|NaOH|HCl|KCl|CO|LiCoO₂)(?![\p{L}\d])`,
  String.raw`(?<![\p{L}\d])(?=[A-Z\d/.-]*[A-Z])(?=[A-Z\d/.-]*\d)[A-Z\d]+(?:[-/.:][A-Z\d]+)*(?![\p{L}\d])`,
  String.raw`(?<![\p{L}\d])\p{Lu}[\p{L}]*-\d+[\p{L}\d.]*(?![\p{L}\d])`,
  String.raw`\b(?:(?!(?:In|On|At|By|From|Since|About|Over|Nearly|Only|Under|The|And|But|Some|Around|Just|Of|For|With|All)\b)\p{Lu}\p{L}+) \d{1,4}(?:\.\d+)*(?= (?:is|was|has|will|can|and|rocket|test|flight|processor|phone|chip)\b|[,;:!?)]|\.(?!\d)|$)`,
  String.raw`\b(?:[Vv]ersion|[Ff]light|[Ss]ection|[Aa]rticle|[Cc]ase|[Nn]o\.|[Bb]atch|[Ll]ot|[Pp]atent|[Bb]ill|[Rr]oute) [A-Z]{0,3}-?\d(?:[\w.:-]*\w)?`,
  "(?:氯|氧|硫|碳|氮|硝|磷|钙|鈣|钠|鈉|钾|镁)化\\p{Script=Han}{1,2}|\\p{Script=Han}{0,3}(?:硫酸|硝酸|盐酸|碳酸|柠檬酸|水杨酸)\\p{Script=Han}?|维生素[A-K]\\d?|布洛芬|对乙酰氨基酚|阿司匹林|咖啡因|甲醛|苯甲酸钠|亚硝酸盐"
].join("|"), "gu");
// Topics rather than details, although they are written like codes.
const COMMON_CODE = /^(?:COVID-19|[2-6]G|G7|G20|24\/7|9\/11|MP[34]|\d+(?:K|M|B|AM|PM|ST|ND|RD|TH|S)|A1|H1|Q[1-4])$/i;

// Claims that name nobody, set no time, or only play on feelings.
const VAGUE = [
  // Unnamed authorities.
  /\b(?:(?:some|many|most|several|top|leading|unnamed|anonymous|countless|numerous) )?(?:experts?|scientists?|doctors?|researchers?|studies|research|sources|insiders?|analysts|critics|people|observers)(?: (?:now|have|has|also|all|recently|close to \w+(?: \w+)?|familiar with [\w ]+?))* (?:says?|said|agree|believe|warn(?:ed)?|claim(?:ed)?|show(?:s|n|ed)?|prove[sdn]?|suggests?|confirm(?:ed)?|admit(?:ted)?|discovered|found)\b(?! (?:in|at) \p{Lu})/giu,
  /\b(?:it is (?:said|believed|known|rumou?red)|they say|word is|reportedly|allegedly|rumou?r has it|everyone knows|everybody knows|as we all know|people are saying)\b/giu,
  // No time and no amount.
  /\b(?:recently|lately|soon|in recent (?:years|times|weeks|months)|for a long time|these days|nowadays|sooner or later|any day now|a lot of|lots of|tons of|countless|huge|massive|enormous|tremendous|significantly|dramatically|some kind of|certain (?:people|groups|companies|foods|chemicals)|and more|toxins|chemicals)\b/giu,
  // Promises and alarm.
  /\b(?:shocking|bombshell|miracle|secret(?:ly)?|hidden truth|the truth|they don[’']t want you|wake up|cover[- ]?up|unbelievable|incredible|life[- ]changing|game[- ]changer|revolutionary|100% (?:effective|safe|natural|proven|guaranteed)|share (?:this )?before|do your own research|something big|big changes|the elites?|mainstream media)\b/giu,
  /有关(?:专家|部门|人士)|相关(?:专家|部门|人士)|(?:有|多位|不少|许多|某)(?:专家|医生|网友|知情人士)|据说|据悉|听说|众所周知|最近|近日|很多|不少|大量|某些|震惊|惊人|秘密|真相|神奇|奇迹|赶紧转发|快转/gu
];

const key = (text) => text.toLowerCase().replace(/^(?:in|since|by|during|of|en) /, "").replace(/[\s,]/g, "");

// Each match once, however often the text repeats it.
function distinct(matches) {
  const byKey = new Map(matches.map((match) => [key(match), match.trim().replace(/[.,;:]$/, "")]));
  return [...byKey.values()].filter(Boolean);
}

export function findDetails(text) {
  let rest = splitSentences(String(text || "").normalize("NFC"))
    // "1. " and "2) " number a list.
    .map((sentence) => sentence.replace(/^[-•*]?\s*\d{1,2}[.)、]\s*/u, ""))
    .filter((sentence) => !/^\d*$/.test(sentence))
    .join("\n");
  const take = (pattern, keep = () => true) => {
    const found = [];
    rest = rest.replace(pattern, (match) => {
      if (!keep(match)) return match;
      found.push(match);
      return " · ";
    });
    return distinct(found);
  };
  const look = (pattern, keep = () => true) => distinct((rest.match(pattern) || []).filter(keep));

  const named = findNames(rest);
  const vague = VAGUE.flatMap((pattern) => look(pattern));
  const evidence = look(SOURCE, (source) => !NOT_A_SOURCE.test(source));
  const why = look(WHY);
  const how = look(HOW);
  const meaning = look(MEANING);
  const where = look(PLACE, (place) => !NOT_A_PLACE.test(place) && !NO_PLACE_NAME.test(place));
  // A date or the number in a name is not an amount as well.
  rest = rest.replace(/https?:\/\/\S+/g, " ");
  const exactTime = take(EXACT_TIME);
  const names = distinct([...take(SUBSTANCE), ...take(EXACT_NAME, (name) => !COMMON_CODE.test(name.trim()))]);
  const roughTime = take(ROUGH_TIME);
  rest = rest.replace(/\b(?:COVID-19|[2-6]G|G7|G20|24\/7|9\/11|100% (?:effective|safe|natural|proven|guaranteed))\b/gi, " ");
  const amounts = take(AMOUNT);
  return { named, exactTime, roughTime, where, why, how, evidence, meaning, amounts, names, vague };
}
