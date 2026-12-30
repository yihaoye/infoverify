// Builds a searchable list of headlines from the GDELT Article List, and prints its size.
// Usage: node tools/headline-index/build.mjs headlines.db raw-dir rated|all 2026-12-17 2026-12-30
//   rated: only websites in the extension's site ratings. raw-dir keeps the downloads.
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { gunzipSync, gzipSync } from "node:zlib";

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

const database = new DatabaseSync(file);
database.exec("PRAGMA journal_mode = OFF; CREATE VIRTUAL TABLE headlines USING fts5(title, url UNINDEXED, domain UNINDEXED, publisher UNINDEXED, date UNINDEXED, tokenize = 'porter unicode61')");
const insert = database.prepare("INSERT INTO headlines VALUES (?, ?, ?, ?, ?)");
const seen = new Set();
for (let time = Date.parse(first); time <= Date.parse(last); time += DAY_MS) {
  const day = new Date(time).toISOString().slice(0, 10);
  const folder = join(raw, day);
  if (!existsSync(folder)) await download(day, folder);
  const lines = [];
  database.exec("BEGIN");
  for (const name of (await readdir(folder)).sort()) {
    for (const line of gunzipSync(await readFile(join(folder, name))).toString().split("\n")) {
      if (!line.includes("\"lang\": \"en\"")) continue;
      const article = JSON.parse(line);
      if (!article.title || (sites === "rated" && !isRated(article.domain))) continue;
      const title = headlineOf(article);
      const keys = [article.url, `${article.domain}|${title}`];
      if (keys.some((key) => seen.has(key))) continue;
      keys.forEach((key) => seen.add(key));
      insert.run(title, article.url, article.domain, article.outletName || article.domain, article.date);
      lines.push(`${article.url}\t${title}`);
    }
  }
  database.exec("COMMIT");
  console.log(`${day}: ${lines.length} headlines, ${(gzipSync(lines.join("\n")).length / 1e6).toFixed(2)} MB`);
}
