// Runs the NLI models inside the test extension in Playwright's Chromium.
// Gemini Nano is not in Chromium: run it from the extension in real Chrome.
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
await page.goto(`chrome-extension://${new URL(worker.url()).host}/eval.html`);
await page.waitForFunction(() => globalThis.stanceEval);

const output = await page.evaluate(async () => {
  await globalThis.stanceEval.runAllNli();
  return globalThis.stanceEval.results();
});
await context.close();

const file = fileURLToPath(new URL("results-nli.json", import.meta.url));
await writeFile(file, `${JSON.stringify(output, null, 1)}\n`);
console.table(output.results.map(({ model, input, score, msPerCase, loadMs }) => ({
  model: model.split("/")[1],
  input,
  accuracy: `${(score.accuracy * 100).toFixed(1)}%`,
  macroF1: score.macroF1.toFixed(2),
  flips: score.flips,
  falseEvidence: score.falseEvidence,
  msPerClaim: Math.round(msPerCase),
  loadSec: (loadMs / 1000).toFixed(1)
})));
console.log(output.environment);
