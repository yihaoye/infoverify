// Usage (repo root): node tools/fact-eval/run.mjs [--news]
// Checks how well facts.js tells facts from opinions. With --news it also searches
// Google News for the texts in passages.json and lists what comes back, by the
// facts and by the opening words. README.md has the comparison with models.
import { readFile } from "node:fs/promises";
import { extractFacts, findFacts } from "../../apps/infoverify-chrome-extension/src/modules/facts.js";
import { buildEnglishQueries, englishQueries } from "../../apps/infoverify-chrome-extension/src/modules/keywords.js";

const read = async (name) => JSON.parse(await readFile(new URL(name, import.meta.url)));

function check(set, sentences) {
  const wrong = sentences.filter(({ text, fact }) => (extractFacts(text).length > 0) !== Boolean(fact));
  const missed = wrong.filter(({ fact }) => fact).length;
  return { row: { set, correct: `${sentences.length - wrong.length}/${sentences.length}`, "facts missed": missed, "opinions taken for facts": wrong.length - missed }, wrong };
}

const sentences = await read("sentences.json");
const posts = await read("posts.json");
const results = [
  ...["dev", "test"].map((split) => check(`sentences, ${split}`, sentences.filter((sentence) => sentence.split === split))),
  check("posts", posts)
];
console.table(results.map(({ row }) => row));
for (const { fact, text } of results.flatMap(({ wrong }) => wrong)) console.log(fact ? "missed: " : "wrong:  ", text.slice(0, 110));

const passages = await read("passages.json");
const EDITIONS = { en: "hl=en-US&gl=US&ceid=US:en", zh: "hl=zh-CN&gl=CN&ceid=CN:zh-Hans" };

async function headlines(query, lang) {
  const response = await fetch(`https://news.google.com/rss/search?q=${encodeURIComponent(query)}&${EDITIONS[lang]}`);
  if (!response.ok) throw new Error(`Google News HTTP ${response.status}`);
  return [...(await response.text()).matchAll(/<item><title>(.*?)<\/title>/g)].map((match) => match[1]).slice(0, 3);
}

for (const { id, lang, text } of passages) {
  const found = findFacts({ original: text });
  console.log(`\n${id}${found.opinion ? " (mostly opinion)" : ""}`);
  for (const { text: fact } of found.facts) console.log("  fact:", fact);
  if (!process.argv.includes("--news") || found.facts.length === 0) continue;
  const byFacts = lang === "en" ? englishQueries(text, found.facts)[0] : found.facts[0].text;
  const byOpening = lang === "en" ? buildEnglishQueries(text).opening : text.slice(0, 40);
  for (const [name, query] of [["facts", byFacts], ["opening", byOpening]]) {
    console.log(`  by ${name}: ${query}`);
    for (const title of await headlines(query, lang)) console.log("    ", title);
  }
}
