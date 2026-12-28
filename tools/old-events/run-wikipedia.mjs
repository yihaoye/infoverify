// What the extension quotes from Wikipedia for each claim in a file, with live requests.
// Usage (repo root): node tools/old-events/run-wikipedia.mjs results.json [events.json]
//   Default: wikipedia-claims.json. Results that are there already are only printed again.
//   PROFILE=dir keeps the browser. Needs Playwright.
// Wikipedia refuses most requests from shared addresses, so here a refused one is repeated.
// The extension does not do that.
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { openExtension } from "../auto-check/open-extension.mjs";

const PAUSE_MS = 1000;
const MAX_TRIES = 8;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const [file, data = "wikipedia-claims.json"] = process.argv.slice(2);
const { claims } = JSON.parse(await readFile(new URL(data, import.meta.url)));

async function answer(route) {
  for (let attempt = 1; ; attempt += 1) {
    const response = await fetch(route.request().url(), { headers: { "User-Agent": "wikipedia-quote-test/1.0" } });
    if (response.ok || attempt === MAX_TRIES) {
      await route.fulfill({ status: response.status, headers: { "access-control-allow-origin": "*", "content-type": "application/json" }, body: await response.text() });
      return;
    }
    await wait(1000 * attempt);
  }
}

async function check() {
  const { page, close } = await openExtension();
  await page.route("https://en.wikipedia.org/**", answer);
  await page.evaluate(async () => {
    await (await import("../modules/local_models.js")).downloadModel("news");
    // The repeated requests take longer than a check would wait.
    AbortSignal.timeout = () => new AbortController().signal;
  });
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
  console.log(`${kind.padEnd(9)}${point}\n${" ".repeat(11)}${quote ? `[${quote.title}] ${quote.sentence}` : "-"}`);
});
console.log();
for (const kind of new Set(claims.map((claim) => claim.kind))) {
  const group = claims.map((claim, index) => ({ ...claim, quote: results[index] })).filter((claim) => claim.kind === kind);
  console.log(`${kind} (${group.length}): quoted ${group.filter(({ quote }) => quote).length}`);
}
