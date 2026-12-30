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
const isRated = (domain) => domain.split(".").some((_, index, labels) => rated.has(labels.slice(index).join(".")));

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

const letters = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const decode = (text) => text.replace(/&quot;/g, "\"").replace(/&#0?39;|&apos;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
// "Headline | BBC News" without the publisher's name.
function headlineOf({ title, outletName = "", domain }) {
  const [, headline, end] = decode(title).match(/^(.+)\s[|–—-]\s(.+?)$/u) ?? [];
  const isPublisher = end && [letters(outletName), letters(domain)].some((name) => name && (name.includes(letters(end)) || letters(end).includes(name)));
  return isPublisher ? headline : decode(title);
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
    if (!list || !article.title || !article.url) return;
    const reliable = isRated(article.domain);
    if (reliable || !onlyRated) list.push({ title: headlineOf(article), url: article.url, reliable });
  });
  // Downloads end in any order; the address makes the result the same each time.
  for (const list of headlines.values()) list.sort((left, right) => right.reliable - left.reliable || (left.url < right.url ? -1 : 1));
  return headlines;
}

// A file of a website made here earlier, or null when it is not there yet.
export async function readPublished(website, name) {
  const response = await fetch(website + name);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}
