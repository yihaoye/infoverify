// ---------- The numbers in a text, and whether two of them are the same ----------
const SCALES = [[/trillion|万亿|萬億|兆/i, 1e12], [/billion|\dbn\b/i, 1e9], [/亿|億/, 1e8], [/million|\dM\b/, 1e6], [/万|萬/, 1e4], [/thousand|\dk\b/i, 1e3]];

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
