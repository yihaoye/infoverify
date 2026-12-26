// Usage (repo root): node tools/site-ratings/build.mjs [saved-response.json]
// Bundles the current website ratings as src/data/site_ratings.json. Run it before
// a release; websites added later are found online by the extension itself.
import { readFile, writeFile } from "node:fs/promises";
import { LISTS_URL, parseLists } from "../../apps/infoverify-chrome-extension/src/modules/site_lists.js";

const TARGET = new URL("../../apps/infoverify-chrome-extension/src/data/site_ratings.json", import.meta.url);

async function download() {
  const response = await fetch(LISTS_URL);
  // Wikimedia limits requests per address; Retry-After says when to try again.
  if (!response.ok) throw new Error(`HTTP ${response.status}, retry after ${response.headers.get("retry-after") ?? "?"} s`);
  return response.json();
}

const [file] = process.argv.slice(2);
const response = file ? JSON.parse(await readFile(file, "utf8")) : await download();
const { ratings, platforms } = parseLists(response);
const lines = (entries) => `[\n${entries.map((entry) => JSON.stringify(entry)).join(",\n")}\n]`;
const revisions = Object.fromEntries(response.query.pages.map(({ title, revisions: [{ revid }] }) => [title, revid]));
await writeFile(TARGET, `{
"source": "Website ratings by Wikipedia editors, from https://meta.wikimedia.org/wiki/Cite_Unseen/sources",
"license": "CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/. Changed: reduced to the website, the rating and its conditions.",
"revisions": ${JSON.stringify(revisions)},
"ratings": ${lines(ratings)},
"platforms": ${lines(platforms)}
}
`);
console.log(`${ratings.length} ratings, ${platforms.length} platforms`);
