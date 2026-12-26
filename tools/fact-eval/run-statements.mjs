// Usage: node run-statements.mjs [start|middle|end|far]   (PROFILE=dir keeps the models)
// Lets the shipped extension's own models write what the passages in context.json are
// about, or the posts in long-posts.json with their point at the given place, and
// prints how long that took. Needs Playwright.
import { mkdtemp, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const extension = fileURLToPath(new URL("../../apps/infoverify-chrome-extension", import.meta.url));
const read = async (name) => JSON.parse(await readFile(new URL(name, import.meta.url)));
const short = await read("context.json");
const passages = process.argv[2] ? await longPosts(process.argv[2]) : short;

async function longPosts(place) {
  const { filler, posts } = await read("long-posts.json");
  return posts.map(({ id, background, point }) => {
    const at = { start: 0, middle: 2 }[place] ?? background.length;
    const paragraphs = background.toSpliced(at, 0, point);
    return { id, need: short.find((passage) => passage.id === id).need, text: [...(place === "far" ? filler : []), ...paragraphs].join("\n\n") };
  });
}

const context = await chromium.launchPersistentContext(process.env.PROFILE || await mkdtemp(`${tmpdir()}/infoverify-`), {
  channel: "chromium",
  args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`]
});
const worker = context.serviceWorkers()[0] || await context.waitForEvent("serviceworker");
const page = await context.newPage();
await page.goto(`chrome-extension://${new URL(worker.url()).host}/src/options/options.html`);
const rows = await page.evaluate(async (texts) => {
  const { downloadModels, scorePairs, summarizeText } = await import("../modules/local_models.js");
  const { writeStatement } = await import("../modules/statement.js");
  await downloadModels(["relevance", "summary"]);
  await summarizeText("Loads the model.", 1);
  await scorePairs("relevance", [["a", "b"]]);
  const written = [];
  for (const text of texts) {
    const from = performance.now();
    const sentences = await writeStatement(text);
    written.push({ sentences, ms: Math.round(performance.now() - from) });
  }
  return written;
}, passages.map(({ text }) => text));
await context.close();

let hits = 0;
passages.forEach(({ id, need }, index) => {
  const text = (rows[index].sentences || []).join(" ");
  const hit = need.every((pattern) => new RegExp(pattern, "i").test(text));
  hits += hit;
  console.log(`${hit ? "+" : "-"} ${id} (${rows[index].ms} ms): ${text || "nothing usable, the rules decide"}`);
});
const times = rows.map(({ ms }) => ms).sort((left, right) => left - right);
console.log(`\n${hits} of ${passages.length} name the main point; median ${times[times.length >> 1]} ms, slowest ${times.at(-1)} ms`);
