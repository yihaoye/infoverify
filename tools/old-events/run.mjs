// What the extension finds about old events, with live Google News searches.
// Usage (repo root): node tools/old-events/run.mjs results.json [events.json] [extension folder]
//   Another file with claims is wikipedia-claims.json or altered-claims.json. The folder is
//   for comparing with another version. Results that are there already are
//   only printed again, with TITLES=1 also the articles. PROFILE=dir keeps the browser.
// Slowly, because Google News refuses many searches at once. Needs Playwright.
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { outcomeOf } from "../../apps/infoverify-chrome-extension/src/modules/outcome.js";
import { openExtension } from "../auto-check/open-extension.mjs";
import { insistOnWikipedia } from "./insist.mjs";

const PAUSE_MS = 2500;
const [file, data = "events.json", extension] = process.argv.slice(2);
const { claims, posts = [] } = JSON.parse(await readFile(new URL(data, import.meta.url)));
const rows = [
  ...claims.map((claim) => ({ ...claim, text: claim.point })),
  ...posts.flatMap((post) => [0, 2, post.background.length].map((place) => ({ ...post, kind: "post", text: post.background.toSpliced(place, 0, post.point).join(" ") })))
];

async function check() {
  const { page, close } = await openExtension(extension);
  await insistOnWikipedia(page);
  await page.evaluate(async () => (await import("../modules/local_models.js")).downloadModel("news"));
  const results = [];
  for (const { text } of rows) {
    results.push(await page.evaluate(async (selectionText) => {
      const { runAnalysis } = await import("../modules/analysis.js");
      return runAnalysis({ selectionText, title: "", url: "" }, { googleNewsAllowed: true, useWikipedia: true }, new AbortController().signal, () => {});
    }, text));
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
  }
  await close();
  return results;
}

if (!existsSync(file)) await writeFile(file, JSON.stringify(await check()));
const results = JSON.parse(await readFile(file));

const median = (values) => values.toSorted((left, right) => left - right)[values.length >> 1];
rows.forEach((row, index) => {
  const { coverage, evidence, checked } = results[index];
  Object.assign(row, { outcome: outcomeOf(results[index]), publishers: coverage.publishers });
  console.log(`${row.kind.padEnd(9)}${(row.set ?? "").padEnd(5)}${row.outcome.padEnd(12)}${String(row.publishers).padEnd(3)}${row.point}${row.kind === "post" ? ` [${checked}]` : ""}`);
  if (!process.env.TITLES) return;
  for (const { title, byline } of evidence.filter(({ stance }) => stance !== "irrelevant")) console.log(`      ${title} (${byline})`);
});
console.log();
for (const kind of new Set(rows.map((row) => row.kind))) {
  const group = rows.filter((row) => row.kind === kind);
  const count = (test) => group.filter(test).length;
  console.log(`${kind} (${group.length}): publishers ${group.reduce((sum, { publishers }) => sum + publishers, 0)}, median ${median(group.map(({ publishers }) => publishers))}; `
    + `none ${count(({ publishers }) => publishers === 0)}, at least 2 ${count(({ publishers }) => publishers >= 2)}, at least 5 ${count(({ publishers }) => publishers >= 5)}; `
    + `green ${count(({ outcome }) => outcome === "covered")}, red ${count(({ outcome }) => outcome === "disputed")}, search failed ${count(({ outcome }) => outcome === "failed")}`);
}
