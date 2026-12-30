// Which lines about a text are skipped by automatic checks, and which posts are lost.
// Usage (repo root): node tools/auto-check/run-bylines.mjs
//   PROFILE=dir keeps the models. About a minute, no searches. Needs Playwright.
import { readFile } from "node:fs/promises";
import { choose } from "../../apps/infoverify-chrome-extension/src/auto/choose.js";
import { openExtension } from "./open-extension.mjs";

const load = async (file) => JSON.parse(await readFile(new URL(file, import.meta.url)));
const { lines } = await load("bylines.json");
const { posts } = await load("posts.json");
const isChosen = (text) => choose([{ text }]).best === 0;
const groups = { bylines: lines.filter(isChosen), posts: posts.map(({ point }) => point).filter(isChosen) };

const { page, close } = await openExtension();
await page.evaluate(async () => (await import("../modules/local_models.js")).downloadModel("news"));
for (const [name, texts] of Object.entries(groups)) {
  const skipped = await page.evaluate(async (all) => {
    const { isByline } = await import("../auto/byline.js");
    const found = [];
    for (const text of all) if (await isByline(text)) found.push(text);
    return found;
  }, texts);
  console.log(`${name}: ${skipped.length} of ${texts.length} skipped`);
  for (const text of texts.filter((text) => skipped.includes(text) !== (name === "bylines"))) console.log(`  wrong: ${text}`);
}
await close();
