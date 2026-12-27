// Would the optional support / contradict labels keep altered news from turning green?
// Usage (repo root): node tools/auto-check/label-posts.mjs results.json
// Labels the articles saved by run-posts.mjs, so nothing is searched. Downloads the model
// (355 MB) unless PROFILE=dir has it.
import { readFile } from "node:fs/promises";
import { outcomeOf } from "../../apps/infoverify-chrome-extension/src/modules/outcome.js";
import { openExtension } from "./open-extension.mjs";

const { posts } = JSON.parse(await readFile(new URL("posts.json", import.meta.url)));
const results = JSON.parse(await readFile(process.argv[2]));

const { page, close } = await openExtension();
await page.evaluate(async () => (await import("../modules/local_models.js")).downloadModel("stance"));
const rows = [];
for (const [index, { kind, point }] of posts.entries()) {
  const { checked, excerpts, evidence } = results[index];
  const related = evidence.filter(({ stance }) => stance === "related");
  // A short text is checked as a whole, and `checked` is empty then.
  const original = checked || excerpts.join(" ");
  const labels = related.length === 0 ? [] : await page.evaluate(async ([original, related]) => {
    const { labelStances } = await import("../modules/judgement.js");
    return (await labelStances({ original, english: "", isLong: false }, related)).map(({ stance }) => stance);
  }, [original, related]);
  const count = (label) => labels.filter((stance) => stance === label).length;
  const row = { kind, isGreen: outcomeOf(results[index]) === "covered", support: count("support"), contradict: count("contradict") };
  rows.push(row);
  console.log(`${kind.padEnd(8)}${row.isGreen ? "green" : "     "}  support ${row.support}, contradict ${row.contradict} of ${labels.length}: ${point}`);
}
await close();

console.log();
for (const kind of ["true", "altered", "rumor"]) {
  const green = rows.filter((row) => row.kind === kind && row.isGreen);
  const kept = (min) => green.filter(({ support, contradict }) => support >= min && contradict === 0).length;
  console.log(`${kind}: green now ${green.length}; if at least 1 headline must support it and none contradict it ${kept(1)}; at least 2 ${kept(2)}`);
}
