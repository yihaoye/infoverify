// Whether English Wikipedia has a sentence on each claim in events.json. A test of the
// idea: the extension does not use Wikipedia.
// Usage (repo root): node tools/old-events/run-wikipedia.mjs results.json [how many claims]
//   Results that are there already are only printed again. PROFILE=dir keeps the browser.
// Searches for the key words, takes the first three articles and lets the relevance model
// find the closest sentence. Slowly, because Wikipedia limits requests. Needs Playwright.
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { withoutDates } from "../../apps/infoverify-chrome-extension/src/modules/dates.js";
import { keyWords, splitSentences } from "../../apps/infoverify-chrome-extension/src/modules/keywords.js";
import { openExtension } from "../auto-check/open-extension.mjs";

const PAUSE_MS = 1000;
const MAX_TRIES = 8;
const ARTICLES = 3;
// The model is slow, so only the sentences that share the most words with the claim.
const SENTENCES = 15;
// Set on the same claims: 1.558, as for headlines, let 3 of 16 invented events through.
const THRESHOLD = 4;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const [file, limit = Infinity] = process.argv.slice(2);
const { claims } = JSON.parse(await readFile(new URL("events.json", import.meta.url)));

async function ask(path, params) {
  for (let attempt = 1; attempt <= MAX_TRIES; attempt += 1) {
    await wait(PAUSE_MS);
    // Clients that do not name themselves are refused.
    const response = await fetch(`https://en.wikipedia.org/w/${path}?${new URLSearchParams(params)}`, { headers: { "User-Agent": "old-events-test/1.0" } });
    if (response.ok) return response.json();
    await wait(2000 * attempt);
  }
  throw new Error("Wikipedia refuses the requests");
}

const texts = new Map();
async function readArticle(title) {
  if (!texts.has(title)) {
    const { query } = await ask("api.php", { action: "query", prop: "extracts", explaintext: 1, redirects: 1, format: "json", formatversion: 2, titles: title });
    texts.set(title, query.pages[0].extract || "");
  }
  return texts.get(title);
}

const wordsOf = (text) => new Set(text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []);

async function candidates(point) {
  const known = wordsOf(point);
  const { pages } = await ask("rest.php/v1/search/page", { q: keyWords(withoutDates(point)), limit: ARTICLES });
  const sentences = [];
  for (const { title } of pages) {
    for (const sentence of splitSentences(await readArticle(title))) sentences.push({ title, sentence, shared: [...wordsOf(sentence)].filter((word) => known.has(word)).length });
  }
  return { articles: pages.map(({ title }) => title), sentences: sentences.sort((left, right) => right.shared - left.shared).slice(0, SENTENCES) };
}

async function check() {
  const { page, close } = await openExtension();
  await page.evaluate(async () => (await import("../modules/local_models.js")).downloadModel("news"));
  const results = [];
  for (const { point } of claims.slice(0, limit)) {
    const { articles, sentences } = await candidates(point);
    const scores = await page.evaluate(async (pairs) => pairs.length ? (await import("../modules/local_models.js")).scorePairs("relevance", pairs) : [], sentences.map(({ sentence }) => [point, sentence]));
    const [best] = sentences.map((sentence, index) => ({ ...sentence, score: scores[index][0] })).sort((left, right) => right.score - left.score);
    results.push({ articles, best });
  }
  await close();
  return results;
}

if (!existsSync(file)) await writeFile(file, JSON.stringify(await check()));
const results = JSON.parse(await readFile(file));
const rows = results.map((result, index) => ({ ...claims[index], ...result }));
for (const { kind, point, best } of rows) console.log(`${kind.padEnd(9)}${best?.score >= THRESHOLD ? "+" : "-"} ${point}\n${" ".repeat(11)}${best ? `${best.score.toFixed(1)} [${best.title}] ${best.sentence}` : "no article"}`);
console.log();
for (const kind of new Set(rows.map((row) => row.kind))) {
  const group = rows.filter((row) => row.kind === kind);
  console.log(`${kind} (${group.length}): right article among the first ${ARTICLES} ${group.filter(({ article, articles }) => articles.includes(article)).length}, sentence found ${group.filter(({ best }) => best?.score >= THRESHOLD).length}`);
}
