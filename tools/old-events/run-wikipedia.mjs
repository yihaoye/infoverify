// What the extension quotes from Wikipedia for each claim in a file, with live requests.
// Usage (repo root): node tools/old-events/run-wikipedia.mjs results.json [events.json]
//   Default: wikipedia-claims.json. Results that are there already are only printed again.
//   PROFILE=dir keeps the browser. Needs Playwright.
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { openExtension } from "../auto-check/open-extension.mjs";
import { insistOnWikipedia } from "./insist.mjs";

const PAUSE_MS = 1000;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const [file, data = "wikipedia-claims.json"] = process.argv.slice(2);
const { claims } = JSON.parse(await readFile(new URL(data, import.meta.url)));

async function check() {
  const { page, close } = await openExtension();
  await insistOnWikipedia(page);
  await page.evaluate(async () => (await import("../modules/local_models.js")).downloadModel("news"));
  const results = [];
  for (const { point } of claims) {
    results.push(await page.evaluate(async (claim) => (await import("../modules/wikipedia.js")).findInWikipedia(claim), point));
    await wait(PAUSE_MS);
  }
  await close();
  return results;
}

if (!existsSync(file)) await writeFile(file, JSON.stringify(await check()));
const results = JSON.parse(await readFile(file));
claims.forEach(({ kind, point }, index) => {
  const quote = results[index];
  console.log(`${kind.padEnd(9)}${point}\n${" ".repeat(11)}${quote ? quote.title : "-"}`);
});
console.log();
for (const kind of new Set(claims.map((claim) => claim.kind))) {
  const group = claims.map((claim, index) => ({ ...claim, quote: results[index] })).filter((claim) => claim.kind === kind);
  console.log(`${kind} (${group.length}): quoted ${group.filter(({ quote }) => quote).length}`);
}
