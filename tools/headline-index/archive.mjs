// Makes the files that src/headlines/archive.js reads.
// Usage: node tools/headline-index/archive.mjs headlines.db folder 2026-12-17
//   Takes the headlines in the list (see build.mjs) from before that day.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { shorten } from "../../apps/infoverify-chrome-extension/src/headlines/address.js";
import { BLOCK, WORD_FILES, termsOf, wordFileOf } from "../../apps/infoverify-chrome-extension/src/headlines/archive.js";

// GitHub takes files up to 100 MB.
const BLOCKS_IN_A_PART = 3000;

// `rows`: { title, url, day }, by day. `write` gets each file: its name and content.
export function makeArchive(rows, write) {
  const days = [], parts = [], words = new Map();
  let count = 0, block = [], part = [], starts = [0];

  function endPart() {
    if (part.length === 0) return;
    write(`titles-${parts.length}`, Buffer.concat(part));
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

  for (const { title, url, day } of rows) {
    if (days.at(-1)?.[0] !== Date.parse(day)) days.push([Date.parse(day), count]);
    for (const word of termsOf(title)) add(word, count);
    block.push({ title, url });
    count += 1;
    if (block.length === BLOCK) endBlock();
  }
  endBlock();
  endPart();
  write("about.json", JSON.stringify({ days, count, parts }));

  const files = Array.from({ length: WORD_FILES }, () => []);
  for (const entry of words) files[wordFileOf(entry[0])].push(entry);
  files.forEach((entries, index) => {
    const places = {};
    let size = 0;
    for (const [word, entry] of entries) places[word] = [size, size += entry.size];
    write(`words-${index}`, gzipSync(Buffer.concat([Buffer.from(`${JSON.stringify(places)}\n`), ...entries.map(([, entry]) => entry.bytes.subarray(0, entry.size))])));
  });
  console.log(`${count} headlines, ${words.size} words, ${parts.length} parts`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [list, folder, before] = process.argv.slice(2);
  mkdirSync(folder, { recursive: true });
  const rows = new DatabaseSync(list, { readOnly: true }).prepare("SELECT title, url, substr(date, 1, 10) AS day FROM headlines WHERE date < ? ORDER BY date").iterate(before);
  makeArchive(rows, (name, content) => writeFileSync(join(folder, name), content));
}
