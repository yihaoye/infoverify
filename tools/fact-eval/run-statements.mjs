// Usage: node run-statements.mjs [start|middle|end|far] [set]   (PROFILE=dir keeps the model)
// Runs the shipped extension on the passages in context.json, or on the posts in
// long-posts.json with their point at the given place, with live Google News searches.
// Prints which sentence was checked and how many of the articles shown match `claim`
// according to the relevance model. Needs Playwright.
import { cp, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const read = async (name) => JSON.parse(await readFile(new URL(name, import.meta.url)));
const [place, set] = process.argv.slice(2);
const short = await read("context.json");
const passages = place ? await longPosts() : short;

async function longPosts() {
  const { filler, posts } = await read("long-posts.json");
  return posts.filter((post) => !set || post.set === Number(set)).map((post) => {
    const { id, background, point } = post;
    const { claim, need } = post.claim ? post : short.find((passage) => passage.id === id);
    const at = { start: 0, middle: 2 }[place] ?? background.length;
    const paragraphs = background.toSpliced(at, 0, point);
    return { id, claim, need, text: [...(place === "far" ? filler : []), ...paragraphs].join("\n\n") };
  });
}

// A copy that may read Google News without the permission prompt.
const extension = await mkdtemp(join(tmpdir(), "infoverify-extension-"));
await cp(fileURLToPath(new URL("../../apps/infoverify-chrome-extension", import.meta.url)), extension, { recursive: true });
const manifest = JSON.parse(await readFile(join(extension, "manifest.json")));
await writeFile(join(extension, "manifest.json"), JSON.stringify({ ...manifest, host_permissions: ["https://news.google.com/*"], optional_host_permissions: [] }));

const context = await chromium.launchPersistentContext(process.env.PROFILE || await mkdtemp(join(tmpdir(), "infoverify-")), {
  channel: "chromium",
  args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`]
});
const worker = context.serviceWorkers()[0] || await context.waitForEvent("serviceworker");
const page = await context.newPage();
await page.goto(`chrome-extension://${new URL(worker.url()).host}/src/options/options.html`);
const rows = await page.evaluate(async (passages) => {
  const { downloadModels, scorePairs } = await import("../modules/local_models.js");
  const { runLocalAnalysis } = await import("../modules/analysis.js");
  const { RELEVANCE_THRESHOLD } = await import("../modules/judgement.js");
  await downloadModels(["relevance"]);
  await scorePairs("relevance", [["a", "b"]]);
  const settings = { outputLanguage: "en", stanceLabels: false, googleNewsAllowed: true };
  const results = [];
  for (const { text, claim } of passages) {
    const from = performance.now();
    const { checked, evidence } = await runLocalAnalysis({ selectionText: text, title: "", url: "" }, settings, new AbortController().signal, () => {});
    const ms = Math.round(performance.now() - from);
    const shown = evidence.filter(({ stance }) => stance !== "irrelevant");
    const scores = await scorePairs("relevance", shown.map(({ title }) => [claim, title]));
    results.push({ checked, ms, shown: shown.length, matching: scores.filter(([score]) => score >= RELEVANCE_THRESHOLD).length });
  }
  return results;
}, passages);
await context.close();

let hits = 0;
passages.forEach(({ id, need }, index) => {
  const { checked, ms, shown, matching } = rows[index];
  const hit = need.every((pattern) => new RegExp(pattern, "i").test(checked));
  hits += hit;
  console.log(`${hit ? "+" : "-"} ${id} (${ms} ms), ${matching} of ${shown} articles match: ${checked.replace(/\n/g, " / ")}`);
});
const sum = (pick) => rows.reduce((total, row) => total + pick(row), 0);
const times = rows.map(({ ms }) => ms).sort((left, right) => left - right);
console.log(`\n${hits} of ${passages.length} check the main point; articles: ${sum((row) => row.matching)} match, ${sum((row) => row.shown - row.matching)} do not;`
  + ` ${rows.filter(({ matching }) => matching === 0).length} texts without a match; median ${times[times.length >> 1]} ms, slowest ${times.at(-1)} ms`);
