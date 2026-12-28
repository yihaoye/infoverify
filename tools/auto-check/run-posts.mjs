// How often the colours of automatic checks are right.
// Usage (repo root): node tools/auto-check/run-posts.mjs results.json [batch]
//   PROFILE=dir keeps the models. Results that are there already are only printed again.
// Runs the shipped extension on posts.json with live Google News searches, as for posts on
// X. Slowly, because Google News refuses many searches at once. Needs Playwright.
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { choose } from "../../apps/infoverify-chrome-extension/src/auto/choose.js";
import { buildMark } from "../../apps/infoverify-chrome-extension/src/card/card_view.js";
import { openExtension } from "./open-extension.mjs";

const PAUSE_MS = 4000;
const COLORS = { covered: "green", disputed: "red", unclear: "grey" };
const [file, batch = "1"] = process.argv.slice(2);

const { talk, posts } = JSON.parse(await readFile(new URL("posts.json", import.meta.url)));
const PLACES = ["start", "middle", "end"];

function toPost({ kind, point }, index) {
  const place = PLACES[index % PLACES.length];
  const small = [0, 1].map((offset) => talk[(index + offset) % talk.length]);
  return { kind, point, place, text: small.toSpliced(PLACES.indexOf(place), 0, point).join(" ") };
}

async function check(texts) {
  const { page, close } = await openExtension();
  await page.evaluate(async () => (await import("../modules/local_models.js")).downloadModel("news"));
  const results = [];
  for (const text of texts) {
    results.push(await page.evaluate(async (selectionText) => {
      const { runAnalysis } = await import("../modules/analysis.js");
      return runAnalysis({ selectionText, title: "", url: "https://x.com/someone/status/1" }, { googleNewsAllowed: true }, new AbortController().signal, () => {});
    }, text));
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
  }
  await close();
  return results;
}

const rows = posts.filter((post) => (post.batch ?? 1) === Number(batch)).map(toPost);
if (!existsSync(file)) await writeFile(file, JSON.stringify(await check(rows.map(({ text }) => text))));
const results = JSON.parse(await readFile(file));

rows.forEach((row, index) => {
  const { coverage, excerpts, evidence, overall_score: overall } = results[index];
  const check = { isAuto: true, state: "done", startedAt: Date.now(), input: { selectionText: row.text }, result: results[index] };
  row.color = coverage.reason ? "failed" : COLORS[buildMark(check, "en").state];
  row.isChosen = choose([{ text: row.text }]).best === 0;
  row.isRightPart = Boolean(excerpts?.some((excerpt) => row.point.includes(excerpt.replace(/[.\s]+$/, ""))));
  const score = overall == null ? "-" : Math.round(overall * 100);
  console.log(`${row.kind.padEnd(8)}${row.color.padEnd(7)}${row.place.padEnd(7)}${coverage.publishers} publishers, ${coverage.supportingPublishers ?? "?"} support, ${coverage.denyingPublishers} deny, score ${score}${row.isChosen ? "" : " (skipped: does not look like news)"}: ${row.point}`);
  for (const { title } of evidence.filter(({ stance }) => row.color !== "grey" && stance !== "irrelevant").slice(0, 3)) console.log(`          ${title}`);
});
console.log();
for (const kind of ["true", "altered", "rumor"]) {
  const group = rows.filter((row) => row.kind === kind);
  const count = (color) => group.filter((row) => row.color === color).length;
  console.log(`${kind} (${group.length}): green ${count("green")}, red ${count("red")}, grey ${count("grey")}, search failed ${count("failed")}; `
    + `right part shown ${group.filter(({ isRightPart }) => isRightPart).length}; checked at all while reading ${group.filter(({ isChosen }) => isChosen).length}`);
}
