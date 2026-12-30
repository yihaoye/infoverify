// Makes the website with the older headlines that src/headlines/archive.js reads.
// Usage: node tools/headline-index/archive.mjs folder
//   Takes what is on the website and adds the days since then, or all days if it is empty.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import { restore, shorten } from "../../apps/infoverify-chrome-extension/src/headlines/address.js";
import { ARCHIVE_URL, BLOCK, WORD_FILES, termsOf, wordFileOf } from "../../apps/infoverify-chrome-extension/src/headlines/archive.js";
import { DAY_MS, isRated, readHeadlines, readPublished, remember } from "./gal.mjs";

// A website on GitHub may have 1 GB. A day takes about 6.4 MB with all websites, and 1.3 MB with
// only those that have a rating, so the others stay for the last days only. Without them, news of
// some weeks ago often had fewer than 5 publishers (tools/headline-index/README.md).
const DAYS = 440;
const DAYS_WITH_ALL_WEBSITES = 60;
// GitHub takes files up to 100 MB.
const BLOCKS_IN_A_PART = 3000;

// `rows`: { title, url, day }, by day. `write` gets each file: its name and content. All but
// about.json are in `folder`, a new one each time, so that no search mixes two versions.
export async function makeArchive(rows, folder, write) {
  const days = [], parts = [], words = new Map();
  let count = 0, block = [], part = [], starts = [0];

  function endPart() {
    if (part.length === 0) return;
    write(`${folder}/titles-${parts.length}`, Buffer.concat(part));
    parts.push(starts);
    [part, starts] = [[], [0]];
  }
  function endBlock() {
    if (block.length === 0) return;
    part.push(gzipSync([...block.map(({ title }) => title), ...block.map(({ url, title }) => shorten(url, title))].join("\n"), { level: 9 }));
    starts.push(starts.at(-1) + part.at(-1).length);
    block = [];
    if (part.length === BLOCKS_IN_A_PART) endPart();
  }
  // The numbers of the headlines with a word, stored as readNumbers in archive.js reads them.
  function add(word, number) {
    const entry = words.get(word) ?? { bytes: new Uint8Array(4), size: 0, last: -1 };
    words.set(word, entry);
    if (entry.size + 5 > entry.bytes.length) {
      const larger = new Uint8Array(entry.bytes.length * 2 + 5);
      larger.set(entry.bytes);
      entry.bytes = larger;
    }
    let rest = number - entry.last;
    entry.last = number;
    for (; rest > 127; rest = Math.floor(rest / 128)) entry.bytes[entry.size++] = (rest & 127) | 128;
    entry.bytes[entry.size++] = rest;
  }

  for await (const { title, url, day } of rows) {
    if (days.at(-1)?.[0] !== day) days.push([day, count]);
    for (const word of termsOf(title)) add(word, count);
    block.push({ title, url });
    count += 1;
    if (block.length === BLOCK) endBlock();
  }
  endBlock();
  endPart();
  write("about.json", JSON.stringify({ folder, days, count, parts }));

  const files = Array.from({ length: WORD_FILES }, () => []);
  for (const entry of words) files[wordFileOf(entry[0])].push(entry);
  files.forEach((entries, index) => {
    const places = {};
    let size = 0;
    for (const [word, entry] of entries) places[word] = [size, size += entry.size];
    write(`${folder}/words-${index}`, gzipSync(Buffer.concat([Buffer.from(`${JSON.stringify(places)}\n`), ...entries.map(([, entry]) => entry.bytes.subarray(0, entry.size))])));
  });
  console.log(`${count} headlines, ${words.size} words, ${parts.length} parts`);
}

// The headlines on the website: { title, url, day }, by day.
async function* published(about) {
  let number = 0, place = 0;
  for (const [part, starts] of about.parts.entries()) {
    const bytes = await readPublished(ARCHIVE_URL, `${about.folder}/titles-${part}`);
    for (let block = 0; block < starts.length - 1; block += 1) {
      const lines = gunzipSync(bytes.subarray(starts[block], starts[block + 1])).toString().split("\n");
      for (let line = 0; line < lines.length / 2; line += 1, number += 1) {
        while (about.days[place + 1]?.[1] <= number) place += 1;
        const day = about.days[place][0];
        yield { title: lines[line], url: restore(lines[lines.length / 2 + line], lines[line]), day };
      }
    }
  }
}

// What the website has, and the days after that up to yesterday.
export async function* rowsUntil(today) {
  const first = today - DAYS * DAY_MS;
  const withAll = today - DAYS_WITH_ALL_WEBSITES * DAY_MS;
  const about = await readPublished(ARCHIVE_URL, "about.json").then((bytes) => bytes && JSON.parse(bytes));
  if (about) for await (const row of published(about)) if (row.day >= withAll || (row.day >= first && isRated(new URL(row.url).hostname))) yield row;
  let isNew = remember();
  const start = about ? about.days.at(-1)[0] + DAY_MS : first;
  for (let day = start; day < today; day += DAY_MS) {
    // For a month: a Set does not hold the headlines of all days.
    if (new Date(day).getUTCDate() === 1) isNew = remember();
    const headlines = (await readHeadlines(day, day + DAY_MS, ["en"], { onlyRated: day < withAll })).get("en").filter(isNew);
    console.log(`${new Date(day).toISOString().slice(0, 10)}: ${headlines.length} headlines`);
    yield* headlines.map(({ title, url }) => ({ title, url, day }));
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const folder = process.argv[2];
  const today = Math.floor(Date.now() / DAY_MS) * DAY_MS;
  await makeArchive(rowsUntil(today), `${new Date(today).toISOString().slice(0, 10)}`, (name, content) => {
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    writeFileSync(join(folder, name), content);
  });
}
