// Builds a searchable list of headlines from the GDELT Article List, and prints its size.
// Usage: node tools/headline-index/build.mjs headlines.db raw-dir rated|all 2026-12-17 2026-12-30
//   rated: only websites in the extension's site ratings. raw-dir keeps the downloads.
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { brotliCompressSync, constants, gunzipSync } from "node:zlib";
import { shorten } from "../../apps/infoverify-chrome-extension/src/headlines/address.js";
import { wordsOf } from "./words.mjs";

// The same files as data.gdeltproject.org, one for each minute with news, in UTC.
const SOURCE = "https://storage.googleapis.com/data.gdeltproject.org/gdeltv3/gal";
const DAY_MS = 24 * 60 * 60 * 1000;
const AT_ONCE = 24;

const [file, raw, sites, first, last = first] = process.argv.slice(2);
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

async function headlinesOf(folder) {
  const headlines = [];
  for (const name of (await readdir(folder)).sort()) {
    for (const line of gunzipSync(await readFile(join(folder, name))).toString().split("\n")) {
      if (!line.includes("\"lang\": \"en\"")) continue;
      const article = JSON.parse(line);
      const reliable = isRated(article.domain);
      if (article.title && (sites === "all" || reliable)) headlines.push({ ...article, title: headlineOf(article), reliable });
    }
  }
  // Of the same headline on several websites, one with a rating is kept.
  return headlines.sort((left, right) => right.reliable - left.reliable);
}

// The file a user would download: headlines, then addresses, in the order of the addresses.
function sizeOf(headlines) {
  const sorted = headlines.toSorted((left, right) => (left.url < right.url ? -1 : 1));
  const text = [...sorted.map(({ title }) => title), ...sorted.map(({ url, title }) => shorten(url, title))].join("\n");
  return brotliCompressSync(text, { params: { [constants.BROTLI_PARAM_QUALITY]: 9, [constants.BROTLI_PARAM_LGWIN]: 24 } }).length;
}

const database = new DatabaseSync(file);
database.exec("PRAGMA journal_mode = OFF; CREATE VIRTUAL TABLE headlines USING fts5(words, title UNINDEXED, url UNINDEXED, domain UNINDEXED, publisher UNINDEXED, date UNINDEXED, tokenize = 'porter unicode61')");
const insert = database.prepare("INSERT INTO headlines VALUES (?, ?, ?, ?, ?, ?)");
const seen = new Set();
const sizes = [];
for (let time = Date.parse(first); time <= Date.parse(last); time += DAY_MS) {
  const day = new Date(time).toISOString().slice(0, 10);
  const folder = join(raw, day);
  if (!existsSync(folder)) await download(day, folder);
  const headlines = (await headlinesOf(folder)).filter(({ url, title }) => {
    const keys = [url, wordsOf(title).join(" ")];
    if (keys.some((key) => seen.has(key))) return false;
    keys.forEach((key) => seen.add(key));
    return true;
  });
  database.exec("BEGIN");
  for (const { title, url, domain, outletName, date } of headlines) insert.run(wordsOf(title).join(" "), title, url, domain, outletName || domain, date);
  database.exec("COMMIT");
  sizes.push(sizeOf(headlines));
  console.log(`${day}: ${headlines.length} headlines, ${(sizes.at(-1) / 1e6).toFixed(2)} MB`);
}
console.log(`mean ${(sizes.reduce((total, size) => total + size, 0) / sizes.length / 1e6).toFixed(2)} MB a day`);
