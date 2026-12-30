// ---------- Searching older headlines, which stay on the website ----------
// There are too many to download. For a search only the words and the headlines that it needs
// are fetched. Files made by tools/headline-index/archive.mjs:
// - about.json: { folder, days: [[day, first headline]], count, parts: [[where each block starts]] }.
// - <folder>/words-<n>: for each word that belongs there, the headlines with it.
// - <folder>/titles-<n>: blocks of headlines, each compressed on its own.
import { restore } from "./address.js";
import { chanceWeight, stemOf, wordsOf } from "./search.js";
import { unzip } from "./website.js";

export const ARCHIVE_URL = "https://yihaoye.github.io/infoverify-headlines-archive/";
export const WORD_FILES = 2048;
export const BLOCK = 256;
const DAY_MS = 24 * 60 * 60 * 1000;

// What a word is listed under, so that its other forms are found too.
const termOf = (word) => (stemOf(word) === word ? word.replace(/s$/, "") : stemOf(word));
export const termsOf = (text) => [...new Set(wordsOf(text).map(termOf))].filter(Boolean);

// The file with the word (FNV-1a).
export const wordFileOf = (word) => [...word].reduce((hash, letter) => Math.imul(hash ^ letter.codePointAt(0), 0x01000193) >>> 0, 0x811c9dc5) % WORD_FILES;

async function get(name, signal, range) {
  const response = await fetch(ARCHIVE_URL + name, { credentials: "omit", referrerPolicy: "no-referrer", signal, headers: range ? { Range: `bytes=${range[0]}-${range[1] - 1}` } : {} });
  if (!response.ok) throw new Error(`Older headlines HTTP ${response.status}`);
  return response;
}

// Kept while the document that searches is open. A failed one is asked for again.
const kept = new Map();
function once(name, load) {
  if (!kept.has(name)) {
    kept.set(name, load());
    kept.get(name).catch(() => kept.delete(name));
  }
  return kept.get(name);
}

// The headlines with the word: their numbers, in ascending order, each stored as the
// distance from the one before, seven bits to a byte.
function readNumbers(bytes) {
  const numbers = [];
  let last = -1, value = 0, shift = 0;
  for (const byte of bytes) {
    value += (byte & 127) * 2 ** shift;
    shift += 7;
    if (byte > 127) continue;
    last += value;
    numbers.push(last);
    value = shift = 0;
  }
  return numbers;
}

async function headlinesWith({ folder }, word) {
  const name = `${folder}/words-${wordFileOf(word)}`;
  const file = await once(name, async () => unzip(await get(name)));
  const end = file.indexOf("\n".charCodeAt());
  const [from, to] = JSON.parse(new TextDecoder().decode(file.subarray(0, end)))[word] ?? [0, 0];
  return readNumbers(file.subarray(end + 1 + from, end + 1 + to));
}

// The last index whose value is at most `wanted`.
function lastUpTo(list, wanted, valueOf = (item) => item) {
  let low = 0, high = list.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (valueOf(list[middle]) <= wanted) low = middle;
    else high = middle - 1;
  }
  return low;
}

async function readHeadline(about, number, signal) {
  let block = Math.floor(number / BLOCK), part = 0;
  for (; block >= about.parts[part].length - 1; part += 1) block -= about.parts[part].length - 1;
  const starts = about.parts[part];
  const lines = await once(`titles-${part}/${block}`, async () => new TextDecoder().decode(await unzip(await get(`${about.folder}/titles-${part}`, signal, [starts[block], starts[block + 1]]))).split("\n"));
  const line = number % BLOCK;
  const title = lines[line];
  return { title, url: restore(lines[lines.length / 2 + line], title), time: about.days[lastUpTo(about.days, number, ([, first]) => first)][0] };
}

// The older headlines with the most, and the rarest, words of `query`: { title, url, time }.
// Limited to the days from `after` to `before`.
export async function searchArchive(query, limit, signal, { after = 0, before = Infinity } = {}) {
  const about = await once("about", async () => (await get("about.json")).json());
  const found = await Promise.all(termsOf(query).map((word) => headlinesWith(about, word)));
  signal?.throwIfAborted();
  const firstOf = (time) => about.days.find(([day]) => day + DAY_MS > time)?.[1] ?? about.count;
  const [from, to] = [firstOf(after), firstOf(before)];
  const sums = new Map();
  for (const numbers of found) {
    const weight = chanceWeight(about.count, numbers.length);
    for (const number of numbers) if (number >= from && number < to) sums.set(number, (sums.get(number) ?? 0) + weight);
  }
  // Of equals the newest: an event is reported more than once, and looked back at.
  const best = [...sums].filter(([, sum]) => sum >= Math.log(about.count)).sort((left, right) => right[1] - left[1] || right[0] - left[0]).slice(0, limit);
  return Promise.all(best.map(([number]) => readHeadline(about, number, signal)));
}
