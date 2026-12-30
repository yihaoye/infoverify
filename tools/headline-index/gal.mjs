// The headlines in GDELT's Article List: one file for each minute with news, in UTC.
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { wordsOf } from "../../apps/infoverify-chrome-extension/src/headlines/search.js";

// The same files as data.gdeltproject.org.
const SOURCE = "https://storage.googleapis.com/data.gdeltproject.org/gdeltv3/gal";
export const DAY_MS = 24 * 60 * 60 * 1000;
const AT_ONCE = 24;

const { ratings } = JSON.parse(await readFile(new URL("../../apps/infoverify-chrome-extension/src/data/site_ratings.json", import.meta.url)));
const rated = new Set(ratings.map(({ site }) => site.split("/", 1)[0]));
const isRated = (domain) => domain.split(".").some((_, index, labels) => rated.has(labels.slice(index).join(".")));

async function download(day, folder) {
  await mkdir(folder, { recursive: true });
  const minutes = Array.from({ length: 24 * 60 }, (_, minute) => [Math.floor(minute / 60), minute % 60].map((part) => String(part).padStart(2, "0")).join(""));
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let minute = minutes.shift(); minute; minute = minutes.shift()) {
      const name = `${day.replaceAll("-", "")}${minute}00.gal.json.gz`;
      const response = await fetch(`${SOURCE}/${name}`);
      if (response.ok) await writeFile(join(folder, name), Buffer.from(await response.arrayBuffer()));
      else if (response.status !== 404) throw new Error(`${name}: HTTP ${response.status}`);
    }
  }));
}

const letters = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const decode = (text) => text.replace(/&quot;/g, "\"").replace(/&#0?39;|&apos;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
// "Headline | BBC News" without the publisher's name.
function headlineOf({ title, outletName, domain }) {
  const [, headline, end] = decode(title).match(/^(.+)\s[|–—-]\s(.+?)$/u) ?? [];
  const isPublisher = end && [letters(outletName), letters(domain)].some((name) => name && (name.includes(letters(end)) || letters(end).includes(name)));
  return isPublisher ? headline : decode(title);
}

async function headlinesOf(folder, language, onlyRated) {
  const headlines = [];
  for (const name of (await readdir(folder)).sort()) {
    const [, year, month, date, hour] = name.match(/^(\d{4})(\d\d)(\d\d)(\d\d)/);
    const seen = Date.UTC(year, month - 1, date, hour);
    for (const line of gunzipSync(await readFile(join(folder, name))).toString().split("\n")) {
      // Chinese is "zh" or "zh-Hant".
      if (!line.includes(`"lang": "${language}"`) && !line.includes(`"lang": "${language}-`)) continue;
      const article = JSON.parse(line);
      const reliable = isRated(article.domain);
      if (article.title && (!onlyRated || reliable)) headlines.push({ ...article, title: headlineOf(article), reliable, seen });
    }
  }
  // Of the same headline on several websites, one with a rating is kept.
  return headlines.sort((left, right) => right.reliable - left.reliable);
}

// Headlines of each day from `first` to `last`, without repetitions: { day, headlines }, with
// the hour in which GDELT saw each.
// `raw` keeps the downloads.
export async function* readDays({ raw, first, last, language = "en", onlyRated = false }) {
  const seen = new Set();
  for (let time = Date.parse(first); time <= Date.parse(last); time += DAY_MS) {
    const day = new Date(time).toISOString().slice(0, 10);
    const folder = join(raw, day);
    if (!existsSync(folder)) await download(day, folder);
    const headlines = (await headlinesOf(folder, language, onlyRated)).filter(({ url, title }) => {
      const keys = [url, wordsOf(title).join(" ")];
      if (keys.some((key) => seen.has(key))) return false;
      keys.forEach((key) => seen.add(key));
      return true;
    });
    yield { day, headlines };
  }
}
