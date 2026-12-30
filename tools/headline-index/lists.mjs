// Makes the lists of recent headlines that src/headlines/store.js downloads.
// Usage: node tools/headline-index/lists.mjs folder raw-dir en,zh,es,ja 2026-12-17 2026-12-30
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { shorten } from "../../apps/infoverify-chrome-extension/src/headlines/address.js";
import { readDays } from "./gal.mjs";

// A new list this often; the extension downloads only those it does not have.
const LIST_MS = 3 * 60 * 60 * 1000;

const [folder, raw, names, first, last] = process.argv.slice(2);
mkdirSync(folder, { recursive: true });
const languages = {};
for (const language of names.split(",")) {
  let size = 0;
  languages[language] = [];
  for await (const { headlines } of readDays({ raw, first, last, language })) {
    const lists = Map.groupBy(headlines, ({ seen }) => Math.floor(seen / LIST_MS) * LIST_MS);
    for (const [from, list] of [...lists].sort(([left], [right]) => left - right)) {
      // Next to each other, similar addresses take less room.
      const sorted = list.toSorted((left, right) => (left.url < right.url ? -1 : 1));
      const file = `${language}-${from}`;
      const bytes = gzipSync([...sorted.map(({ title }) => title), ...sorted.map(({ url, title }) => shorten(url, title))].join("\n"), { level: 9 });
      writeFileSync(join(folder, file), bytes);
      languages[language].push({ file, from, to: from + LIST_MS });
      size += bytes.length;
    }
  }
  console.log(`${language}: ${languages[language].length} lists, ${(size / 1e6).toFixed(1)} MB`);
}
writeFileSync(join(folder, "index.json"), JSON.stringify({ languages }));
