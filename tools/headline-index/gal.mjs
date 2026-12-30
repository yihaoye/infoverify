// The headlines in GDELT's Article List: one file for each minute with news, in UTC.
import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { wordsOf } from "../../apps/infoverify-chrome-extension/src/headlines/search.js";

// The same files as data.gdeltproject.org.
const SOURCE = "https://storage.googleapis.com/data.gdeltproject.org/gdeltv3/gal";
export const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const AT_ONCE = 24;

const { ratings } = JSON.parse(await readFile(new URL("../../apps/infoverify-chrome-extension/src/data/site_ratings.json", import.meta.url)));
const rated = new Set(ratings.map(({ site }) => site.split("/", 1)[0]));
export const isRated = (domain) => domain.split(".").some((_, index, labels) => rated.has(labels.slice(index).join(".")));

const parts = (time) => new Date(time).toISOString().match(/\d+/g).slice(0, 5).join("");

// The articles that GDELT saw from `from` up to `to`, by the minute.
async function readArticles(from, to, onArticle) {
  const minutes = Array.from({ length: Math.round((to - from) / MINUTE_MS) }, (_, minute) => from + minute * MINUTE_MS);
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let minute = minutes.shift(); minute !== undefined; minute = minutes.shift()) {
      const name = `${parts(minute)}00.gal.json.gz`;
      const response = await fetch(`${SOURCE}/${name}`);
      // Not every minute has news.
      if (response.status === 404) continue;
      if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
      for (const line of gunzipSync(Buffer.from(await response.arrayBuffer())).toString().split("\n")) if (line) onArticle(JSON.parse(line));
    }
  }));
}

const decode = (text) => text.replace(/&quot;/g, "\"").replace(/&#0?39;|&apos;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

// "Headline - Politics - BBC News" without what the website adds. That is the end which this
// often comes back on the same website, so no names of publishers and sections are needed.
const MIN_REPEATS = 3;
const REPEATED_SHARE = 0.3;
const MAX_ENDS = 3;
const LAST_PART = /^(.*[^\s|｜_：–—-])\s*(?:[|｜_：]|[-–—]+)\s*([^|｜_：–—-]{1,60})$/u;

export function withoutRepeatedEnds(headlines) {
  let titles = headlines.map(({ title }) => title);
  const websites = headlines.map(({ url }) => new URL(url).host);
  const count = (keys) => keys.reduce((counts, key) => counts.set(key, (counts.get(key) ?? 0) + 1), new Map());
  const pages = count(websites);
  for (let round = 0; round < MAX_ENDS; round += 1) {
    const parts = titles.map((title) => title.match(LAST_PART));
    const ends = parts.map((part, index) => part && `${websites[index]} ${part[2]}`);
    const repeats = count(ends);
    titles = titles.map((title, index) => parts[index] && repeats.get(ends[index]) >= Math.max(MIN_REPEATS, REPEATED_SHARE * pages.get(websites[index])) ? parts[index][1] : title);
  }
  return headlines.map((headline, index) => ({ ...headline, title: titles[index] }));
}

// Whether a headline is new, by its address and its words.
export function remember() {
  const seen = new Set();
  return ({ url, title }) => {
    const keys = [url, wordsOf(title).join(" ")];
    const isNew = !keys.some((key) => seen.has(key));
    keys.forEach((key) => seen.add(key));
    return isNew;
  };
}

// The headlines in `languages` that GDELT saw from `from` up to `to`: Map of language to
// [{ title, url }]. Those of websites with a rating come first, so that of the same headline
// on several websites one of them is kept.
export async function readHeadlines(from, to, languages, { onlyRated = false } = {}) {
  const headlines = new Map(languages.map((language) => [language, []]));
  await readArticles(from, to, (article) => {
    // Chinese is "zh" or "zh-Hant".
    const list = headlines.get(article.lang?.split("-")[0]);
    if (!list || !article.title?.trim() || !URL.canParse(article.url)) return;
    const reliable = isRated(new URL(article.url).hostname);
    if (reliable || !onlyRated) list.push({ title: decode(article.title), url: article.url, reliable });
  });
  // Downloads end in any order; the address makes the result the same each time.
  return new Map([...headlines].map(([language, list]) => [language, withoutRepeatedEnds(list)
    .sort((left, right) => right.reliable - left.reliable || (left.url < right.url ? -1 : 1))]));
}

// A file of a website made here earlier, or null when it is not there yet.
export async function readPublished(website, name) {
  const response = await fetch(website + name);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}
