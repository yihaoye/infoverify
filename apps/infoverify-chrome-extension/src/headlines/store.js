// ---------- The lists of recent headlines, kept on this device ----------
// Files made by tools/headline-index/collect.mjs. A list never changes: once downloaded it is
// used until the index no longer names it.
import { reportError } from "../modules/logging.js";
import { prepareList, searcherOf } from "./search.js";

const CACHE_NAME = "infoverify-headlines";
export const HEADLINES_URL = "https://yihaoye.github.io/infoverify-headlines/";
const INDEX_URL = `${HEADLINES_URL}index.json`;
const HOUR_MS = 60 * 60 * 1000;
// How often new lists come out.
const UPDATE_EVERY_MS = 3 * HOUR_MS;
const AT_ONCE = 6;
// Read again in under a second.
const IDLE_MS = 2 * 60 * 1000;

const get = async (url) => {
  const response = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer" });
  if (!response.ok) throw new Error(`Headlines HTTP ${response.status}`);
  return response;
};

// The index: { languages: { en: [{ file, from, to }] } }, with the times of the news in it.
// The stored one while it is new enough, and when no other can be had.
async function currentIndex(cache) {
  const stored = await cache.match(INDEX_URL);
  if (stored && Date.now() - Number(stored.headers.get("x-stored-at")) < UPDATE_EVERY_MS) return stored.json();
  try {
    const text = await (await get(INDEX_URL)).text();
    await cache.put(INDEX_URL, new Response(text, { headers: { "x-stored-at": String(Date.now()) } }));
    return JSON.parse(text);
  } catch (err) {
    if (!stored) throw err;
    reportError("headline index", err);
    return stored.json();
  }
}

// Downloads the lists that are new and deletes those that are too old. Returns the ones
// that are on this device then.
async function update(language) {
  const cache = await caches.open(CACHE_NAME);
  const { languages } = await currentIndex(cache);
  const named = new Set([INDEX_URL, ...Object.values(languages).flat().map(({ file }) => HEADLINES_URL + file)]);
  const stored = new Set((await cache.keys()).map(({ url }) => url));
  await Promise.all([...stored].filter((url) => !named.has(url)).map((url) => cache.delete(url)));

  const lists = (languages[language] ?? []).map((list) => ({ ...list, url: HEADLINES_URL + list.file }));
  const missing = lists.filter(({ url }) => !stored.has(url));
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let list = missing.pop(); list; list = missing.pop()) {
      const response = await get(list.url);
      await cache.put(list.url, new Response(await response.arrayBuffer()));
    }
  }));
  return { cache, lists };
}

const unzip = async (response) => new Uint8Array(await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());

async function open(language) {
  const { cache, lists } = await update(language);
  const prepared = await Promise.all(lists.map(async (list) => prepareList(await unzip(await cache.match(list.url)), list)));
  return { find: searcherOf(prepared), until: Math.max(0, ...lists.map(({ to }) => to)) };
}

const opened = new Map();

// { find, until }: what searches the headlines in `language` (see search.js), and up to when
// there are any. All searches at the same time share the download, so none of them stops it.
export function openHeadlines(language) {
  const entry = opened.get(language) ?? { ready: open(language) };
  const close = () => {
    clearTimeout(entry.idleTimer);
    opened.delete(language);
  };
  clearTimeout(entry.idleTimer);
  entry.idleTimer = setTimeout(close, IDLE_MS);
  opened.set(language, entry);
  entry.ready.catch(close);
  return entry.ready;
}
