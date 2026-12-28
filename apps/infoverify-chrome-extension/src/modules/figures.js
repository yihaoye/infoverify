// ---------- The numbers in a text, and whether two of them are the same ----------
const SCALES = [[/trillion|万亿|萬億|兆/i, 1e12], [/billion|\dbn\b/i, 1e9], [/亿|億/, 1e8], [/million|\dM\b/, 1e6], [/万|萬/, 1e4], [/thousand|\dk\b/i, 1e3]];

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const TENS_WORD = `(${TENS.join("|")})`;
// "one" is seldom a number, so it only counts in "twenty-one".
const NUMBER_WORDS = new RegExp(String.raw`\b(?:${TENS_WORD}(?:[- ](${ONES.slice(1, 10).join("|")}))?|(${ONES.slice(2).join("|")}))\b`, "gi");

const significant = (number) => number.replace(/\D/g, "").replace(/^0+|0+$/g, "").length;

// A number written in digits, times the scale named after it. null when there is none.
export function readNumber(text) {
  const number = text.replace(/,(?=\d{3})/g, "").match(/\d+(?:\.\d+)?/)?.[0];
  if (!number) return null;
  const scale = SCALES.find(([pattern]) => pattern.test(text))?.[1] || 1;
  return { value: Number(number) * scale, digits: significant(number) };
}

// "$1.66 billion" and "$1.7 billion" agree: one is the other, rounded.
export function sameValue(left, right) {
  if (left.value === right.value) return true;
  const digits = Math.min(left.digits, right.digits);
  return digits >= 2 && Number(left.value.toPrecision(digits)) === Number(right.value.toPrecision(digits));
}

const inDigits = (_, tens, one, small) => String(small
  ? ONES.indexOf(small.toLowerCase())
  : (TENS.indexOf(tens.toLowerCase()) + 2) * 10 + (one ? ONES.indexOf(one.toLowerCase()) : 0));

// Years are left out: headlines add the year of an event, texts seldom do. So are codes
// such as G20 and COVID-19.
const FIGURE = /(?<![\p{Script=Latin}\d.,]|\p{Script=Latin}-)\d+(?:,\d{3})*(?:\.\d+)?(?: ?(?:thousand|[mb]illion|trillion|bn|k|M)\b| ?[万亿萬億兆])?(?:[ -](?:second|minute|hour|day|week|month|year)(?=s?\b))?/gu;
const TIME_UNIT = /second|minute|hour|day|week|month|year/;
const YEAR = /^(?:19|20)\d{2}$/;

function figuresOf(text) {
  const figures = text.replace(NUMBER_WORDS, inDigits).match(FIGURE) || [];
  return figures.filter((figure) => !YEAR.test(figure)).map((figure) => ({ ...readNumber(figure), unit: figure.match(TIME_UNIT)?.[0] ?? "" }));
}

// "18 months" is not "18 years". A headline may leave the unit out.
const isSameFigure = (left, right) => sameValue(left, right) && (!left.unit || !right.unit || left.unit === right.unit);

// Whether `headline` gives a number that `text` does not. It then says something else, or
// more, whatever the words around the number are.
export function addsFigure(headline, text) {
  const known = figuresOf(text);
  return figuresOf(headline).some((figure) => !known.some((other) => isSameFigure(figure, other)));
}
