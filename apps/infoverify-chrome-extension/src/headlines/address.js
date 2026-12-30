// Addresses mostly repeat the headline ("/8-dead-in-delhi-bus-crash.html"). Those words are
// replaced by their place in the headline, which makes the addresses half as big.
const PREFIX = /^https:\/\/(?:www\.)?/;
const MIN_WORDS = 2;
const LONGEST = 200;
const FIRST_CODE = 0x100;

const slugOf = (title) => title.normalize("NFKD").replace(/[\u0300-\u036f'’‘"“”.,]/g, "").toLowerCase().match(/[a-z0-9]+/g)?.slice(0, LONGEST) ?? [];

// The run of words that starts at `words[from]` and is the longest one in `slug` too.
function longestRun(words, from, slug) {
  let best = { at: 0, count: 0 };
  slug.forEach((_, at) => {
    let count = 0;
    while (at + count < slug.length && slug[at + count] === words[from + count]) count += 1;
    if (count > best.count) best = { at, count };
  });
  return best;
}

export function shorten(url, title) {
  const slug = slugOf(title);
  // An address that has a character used as a code stays as it is.
  if ([...url].some((character) => character.charCodeAt(0) >= FIRST_CODE)) return url;
  // "https://www." is the usual start and is left out; "/" stands for one without "www.".
  const start = url.match(PREFIX)?.[0];
  const rest = start === undefined ? url : `${start.endsWith("www.") ? "" : "/"}${url.slice(start.length)}`;
  return rest.replace(/[a-z0-9]+(?:-[a-z0-9]+)+/g, (text) => {
    const words = text.split("-");
    const parts = [];
    for (let index = 0; index < words.length;) {
      const { at, count } = longestRun(words, index, slug);
      parts.push(count >= MIN_WORDS ? String.fromCharCode(FIRST_CODE + at, FIRST_CODE + count) : words[index]);
      index += Math.max(count >= MIN_WORDS ? count : 1, 1);
    }
    return parts.join("-");
  });
}

export function restore(address, title) {
  const slug = slugOf(title);
  const rest = address.replace(/([\u0100-\u01ff])([\u0100-\u01ff])/g, (_, at, count) => {
    const first = at.charCodeAt(0) - FIRST_CODE;
    return slug.slice(first, first + count.charCodeAt(0) - FIRST_CODE).join("-");
  });
  if (/^http/.test(rest)) return rest;
  return rest.startsWith("/") ? `https://${rest.slice(1)}` : `https://www.${rest}`;
}
