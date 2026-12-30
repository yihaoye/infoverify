// The words of a headline or a search, with every way to write a number made the same:
// "7,000" and "7000", "Eight" and "8".
const NUMBERS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
const DIGITS = new Map(NUMBERS.map((word, number) => [word, String(number)]));

export const wordsOf = (text) => (text.toLowerCase().replace(/(\d),(?=\d{3}\b)/g, "$1").replace(/['’]s\b/g, "")
  .match(/\p{N}+(?:\.\p{N}+)?|[\p{L}\p{N}]+/gu) ?? []).map((word) => DIGITS.get(word) ?? word);
