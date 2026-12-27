// ---------- Dates in a text, and the time in the past that it is about ----------
// News on an old event is found by searching the days after it. Without that, Google News
// answers with recent articles that look back or are about something similar.

const MONTHS = "january february march april may june july august september october november december".split(" ");
const MONTH = MONTHS.map((name) => `${name[0].toUpperCase()}${name.slice(1, 3)}(?:${name.slice(3)}|t?\\.?)`).join("|");
const YEAR = "(?<year>(?:1[5-9]|20)\\d\\d)(?![\\d,.]*\\d)";
const DAY = "(?<day>\\d{1,2})";
const WEEKDAY = "(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day";

// The most exact first; what one pattern took is not read again by the next.
const PATTERNS = [
  String.raw`(?<!\d)${YEAR}[/-](?<month>\d{1,2})[/-]${DAY}(?!\d)`,
  String.raw`(?<year>\d{4})年(?<month>\d{1,2})月${DAY}[日号號]`,
  String.raw`(?<!\d)(?<month>\d{1,2})/${DAY}/${YEAR}`,
  String.raw`\b(?:${WEEKDAY},? )?(?<name>${MONTH}) ${DAY}(?:st|nd|rd|th)?,? ${YEAR}`,
  String.raw`\b(?:${WEEKDAY},? )?${DAY}(?:st|nd|rd|th)? (?:of )?(?<name>${MONTH}),? ${YEAR}`,
  String.raw`(?<year>\d{4})年(?<month>\d{1,2})月`,
  String.raw`\b(?<name>${MONTH}),? (?:of )?${YEAR}`,
  String.raw`(?<year>(?:1[5-9]|20)\d\d)年`,
  // A bare number is a year only where a year is expected: "2000 workers" is none.
  String.raw`(?<=\b(?:[Ii]n|[Oo]f|[Dd]uring|[Bb]y|[Tt]he|[Ee]arly|[Ll]ate|[Mm]id|[Ss]ince|[Tt]han|[Uu]ntil)[ -]|\()${YEAR}(?!s)\b`
];
// "Since 2009" and "more than in 2009" compare something with a year; nothing is said
// to have happened in it.
const COMPARES = /\b(?:since|than|until|than in|than the|since the|compared (?:with|to)(?: the)?|since (?:early|late|mid))[ -]$/i;
const COMPARES_AFTER = /^\s*(?:年?\d*月?\d*[日号號]?)(?:以来|以來|至今|起)/u;

function toDate({ year, month, name, day }) {
  const monthIndex = name ? MONTHS.findIndex((full) => full.startsWith(name.slice(0, 3).toLowerCase())) : month && month - 1;
  const start = Date.UTC(year, monthIndex || 0, day || 1);
  if (monthIndex > 11 || monthIndex < 0 || (day && new Date(start).getUTCMonth() !== monthIndex)) return null;
  const end = day ? start + DAY_MS : monthIndex === undefined ? Date.UTC(Number(year) + 1, 0, 1) : Date.UTC(year, monthIndex + 1, 1);
  return { start, end, exactness: day ? 2 : monthIndex === undefined ? 0 : 1 };
}

const DAY_MS = 24 * 60 * 60 * 1000;

// { start, end, exactness, text, index }: from `start` up to `end`, in milliseconds.
// `exactness` is 0 for a year, 1 for a month and 2 for a day.
export function findDates(text) {
  let rest = String(text || "");
  const dates = [];
  for (const pattern of PATTERNS) {
    rest = rest.replace(new RegExp(pattern, "gu"), (match, ...groups) => {
      const index = groups.at(-3);
      const date = toDate(groups.at(-1));
      if (!date) return match;
      const compares = COMPARES.test(rest.slice(0, index)) || COMPARES_AFTER.test(rest.slice(index + match.length));
      if (!compares) dates.push({ ...date, text: match, index });
      return " ".repeat(match.length);
    });
  }
  return dates.sort((left, right) => left.index - right.index);
}

// In January, news from December still carries the old year.
const RECENT_DAYS = 60;
// Reports come out in the days after an event.
const REPORTED_WITHIN_DAYS = 7;

// Google News has next to nothing from before.
const FIRST_YEAR = 1980;

const isoDay = (time) => new Date(time).toISOString().slice(0, 10);

// The day that a text on recent news names, in milliseconds. null for none, and for
// several, because the text may only mention them.
export function recentDay(text, now = Date.now()) {
  const days = new Set(findDates(text).filter(({ exactness }) => exactness === 2).map(({ start }) => start));
  const [day] = days;
  return days.size === 1 && day > now - RECENT_DAYS * DAY_MS ? day : null;
}

// "Yesterday", "has confirmed" and "will close" are how news talks, whatever old dates
// are in its background. Not the weekday of a full date.
const FRESH = new RegExp([
  String.raw`\b(?:today|yesterday|tonight|this (?:week|weekend|month|morning|year)|last (?:night|week|month)|${WEEKDAY})\b`,
  String.raw`\b(?:is|are) (?:\w+ )?\w+ing\b|\bhas \w+ed\b|\bwill\b`,
  "今[天日早晚年]|昨[天日晚]|近日|日前|本[周月]|上周"
].join("|"), "iu");

// The time in the past that `text` is about: { start, end, exactness } with the days in
// which it was reported. null without one, and for news. Of several dates the most exact ones count.
export function pastPeriod(text, now = Date.now()) {
  const dates = findDates(text);
  if (dates.length === 0 || dates.some(({ end }) => end > now - RECENT_DAYS * DAY_MS)) return null;
  if (FRESH.test(withoutDates(text))) return null;
  const exactness = Math.max(...dates.map((date) => date.exactness));
  const best = dates.filter((date) => date.exactness === exactness);
  return {
    exactness,
    start: Math.min(...best.map(({ start }) => start)),
    end: Math.max(...best.map(({ end }) => end)) + REPORTED_WITHIN_DAYS * DAY_MS
  };
}

// Whether a search limited to the period can find something.
export const hasNews = (period) => Boolean(period) && period.end >= Date.UTC(FIRST_YEAR, 0, 1);

export const isWithin = (period, time) => Boolean(period) && time >= period.start - DAY_MS && time < period.end;

// Limits a Google News search to a period. Both days are left out of it, and it starts a
// day early because of time zones.
export const searchLimit = ({ start, end }) => `after:${isoDay(start - 2 * DAY_MS)} before:${isoDay(end)}`;

export function withoutDates(text) {
  let result = text;
  for (const { text: date, index } of findDates(text).reverse()) result = result.slice(0, index) + result.slice(index + date.length);
  return result.replace(/\s+/g, " ").trim();
}
