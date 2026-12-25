// Usage: node run-local.mjs [pipeline]
// Runs the local relevance and stance models inside the test extension in Playwright's Chromium.
// The generators need WebGPU, so run those from the page in a real Chrome.
import { mkdtemp, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const dist = fileURLToPath(new URL("dist/", import.meta.url));
const profile = await mkdtemp(`${tmpdir()}/stance-eval-`);
const context = await chromium.launchPersistentContext(profile, {
  channel: "chromium",
  args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`]
});
const worker = context.serviceWorkers()[0] || await context.waitForEvent("serviceworker");
const page = await context.newPage();
page.on("console", (message) => { if (message.type() === "error") console.error(message.text()); });
await page.goto(`chrome-extension://${new URL(worker.url()).host}/local.html`);
await page.waitForFunction(() => globalThis.localEval);

const output = await page.evaluate(async () => {
  await globalThis.localEval.run("pipeline");
  return globalThis.localEval.results();
});
await context.close();

const file = fileURLToPath(new URL("results-local.json", import.meta.url));
await writeFile(file, `${JSON.stringify(output, null, 1)}\n`);
console.table(output.results.map((run) => ({
  name: run.name,
  device: run.device,
  accuracy: `${(run.score.accuracy * 100).toFixed(1)}%`,
  sameNameExcluded: `${run.sameNameExcluded}/${run.sameNameTotal}`,
  flips: run.score.flips,
  falseEvidence: run.score.falseEvidence,
  msPerClaim: Math.round(run.msPerCase),
  loadSec: (run.loadMs / 1000).toFixed(1)
})));
console.log(output.environment);
