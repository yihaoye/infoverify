// Makes the website with the lists of recent headlines that src/headlines/store.js downloads.
// Usage: node tools/headline-index/recent.mjs folder
//   Lists that are on the website already are taken from there, the others are collected.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import { restore, shorten } from "../../apps/infoverify-chrome-extension/src/headlines/address.js";
import { HEADLINES_URL } from "../../apps/infoverify-chrome-extension/src/headlines/website.js";
import { EDITIONS } from "../../apps/infoverify-chrome-extension/src/modules/google_news.js";
import { DAY_MS, readHeadlines, readPublished, remember } from "./gal.mjs";

// A new list this often; the extension downloads only those it does not have.
const LIST_MS = 3 * 60 * 60 * 1000;
const DAYS = 14;
// GDELT's files appear about 2 minutes after the time in their name.
const DELAY_MS = 10 * 60 * 1000;

const headlinesIn = (bytes) => {
  const lines = gunzipSync(bytes).toString().split("\n");
  return lines.slice(0, lines.length / 2).map((title, index) => ({ title, url: restore(lines[lines.length / 2 + index], title) }));
};
const listOf = (headlines) => {
  // Next to each other, similar addresses take less room.
  const sorted = headlines.toSorted((left, right) => (left.url < right.url ? -1 : 1));
  return gzipSync([...sorted.map(({ title }) => title), ...sorted.map(({ url, title }) => shorten(url, title))].join("\n"), { level: 9 });
};

// `write` gets each file: its name and content.
export async function makeRecent(write, now = Date.now()) {
  const names = Object.keys(EDITIONS);
  const published = await readPublished(HEADLINES_URL, "index.json").then((bytes) => bytes ? JSON.parse(bytes).languages : {});
  const languages = Object.fromEntries(names.map((language) => [language, []]));
  const isNew = new Map(names.map((language) => [language, remember()]));
  const last = Math.floor((now - DELAY_MS) / LIST_MS) * LIST_MS;
  for (let from = last - DAYS * DAY_MS; from < last; from += LIST_MS) {
    const known = names.map((language) => published[language]?.find((list) => list.from === from));
    const missing = names.filter((_, index) => !known[index]);
    const collected = missing.length > 0 ? await readHeadlines(from, from + LIST_MS, missing) : new Map();
    for (const [index, language] of names.entries()) {
      const bytes = known[index] && await readPublished(HEADLINES_URL, known[index].file);
      const headlines = bytes ? headlinesIn(bytes) : collected.get(language) ?? [];
      const fresh = headlines.filter(isNew.get(language));
      // Without any, GDELT had no files: asked again at the next run.
      if (fresh.length === 0) continue;
      const file = `${language}-${from}`;
      write(file, bytes ?? listOf(fresh));
      languages[language].push({ file, from, to: from + LIST_MS });
    }
  }
  write("index.json", JSON.stringify({ languages }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const folder = process.argv[2];
  mkdirSync(folder, { recursive: true });
  await makeRecent((name, content) => writeFileSync(join(folder, name), content));
}
