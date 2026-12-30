// Checks the claims in cases.json with the shipped extension and live Google News searches.
// Usage (repo root): node tools/claims-eval/run.mjs results.json [short|long] [part/parts] [set]
//   short: each claim as a post with small talk, as in tools/auto-check.
//   long: only the events and their altered versions, inside about 220 words of filler.
//   set: only the cases of this set: tune, held, check, final, model or headlines.
//   SINCE=2026-12-19: only claims from that day on.
//   SOURCES=events,altered: only claims from these sources.
//   HEADLINES=folder: search these headlines instead (tools/headline-index).
//   PROFILE=dir keeps the models. Every result is saved at once, and a run that was
//   stopped goes on where it was. Then: node tools/claims-eval/report.mjs results.json
// Needs Playwright.
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { openExtension } from "../auto-check/open-extension.mjs";
import { serveHeadlines } from "../headline-index/serve.mjs";

const PAUSE_MS = process.env.HEADLINES ? 0 : 2000;
// Google News refuses for a while when it was asked too often.
const REFUSED_PAUSE_MS = 90_000;
const MAX_TRIES = 4;
const DATA_SET = "https://huggingface.co/datasets/TrustworthyComp/ClaimReview2025Q4/resolve/main/claim_review_2025q4.json";
const { HEADLINES, SOURCES, SINCE = "" } = process.env;
const PLACES = ["start", "middle", "end"];

const [file, form = "short", share = "1/1", set] = process.argv.slice(2);
const [part, parts] = share.split("/").map(Number);
const read = async (name) => JSON.parse(await readFile(new URL(name, import.meta.url)));
const { cases } = await read("cases.json");
const { talk } = await read("../auto-check/posts.json");
const { filler } = await read("../fact-eval/long-posts.json");

const decode = (text) => text.replace(/&quot;/g, "\"").replace(/&#0?39;/g, "'").replace(/&amp;/g, "&");

async function withTexts(rows) {
  const response = await fetch(DATA_SET);
  if (!response.ok) throw new Error(`Data set: HTTP ${response.status}`);
  const original = await response.json();
  return rows.map((row) => row.row === undefined ? row : { ...row, text: decode(original[row.row].claim), url: original[row.row].review_url, day: original[row.row].date_published });
}

// The claim at the start, in the middle or at the end, in turn.
function toText({ text }, index) {
  const place = PLACES[index % PLACES.length];
  const around = form === "long" ? filler : [0, 1].map((offset) => talk[(index + offset) % talk.length]);
  const at = { start: 0, middle: around.length / 2, end: around.length }[place];
  return { place, text: around.toSpliced(at, 0, text).join(form === "long" ? "\n\n" : " ") };
}

const check = (page, text) => page.evaluate(async ([selectionText, useGoogleNews]) => {
  const { runAnalysis } = await import("../modules/analysis.js");
  const { outcomeOf } = await import("../modules/outcome.js");
  const started = performance.now();
  const result = await runAnalysis({ selectionText, title: "", url: "https://x.com/someone/status/1" }, { useGoogleNews }, new AbortController().signal, () => {});
  return { outcome: outcomeOf(result), ms: Math.round(performance.now() - started), ...result };
}, [text, !HEADLINES]);

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const results = existsSync(file) ? JSON.parse(await readFile(file)) : [];
const done = new Set(results.map(({ id }) => id));
const rows = (await withTexts(cases))
  .filter((row) => (!set || row.set === set) && (row.day ?? "") >= SINCE && (!SOURCES || SOURCES.split(",").includes(row.source)) && (form === "short" || ["events", "altered"].includes(row.source)))
  .map((row, index) => ({ row, ...toText(row, index) }))
  .filter(({ row }, index) => index % parts === part - 1 && !done.has(row.id));

const { page, close } = await openExtension();
const fetched = HEADLINES ? await serveHeadlines(page, HEADLINES) : { files: 0, bytes: 0 };
await page.evaluate(async () => (await import("../modules/local_models.js")).downloadModel("news"));
await page.evaluate((variant) => { globalThis.VARIANT = variant; }, process.env.VARIANT);
for (const { row, place, text } of rows) {
  const before = { ...fetched };
  let result;
  for (let tries = 1; ; tries += 1) {
    result = await check(page, text);
    if (result.coverage.reason !== "newsFailed" || tries === MAX_TRIES) break;
    console.log(`${row.id}: search refused, waiting`);
    await wait(REFUSED_PAUSE_MS);
  }
  const { outcome, ms, coverage, evidence, overall_score: overall, rule_scores: scores, reputation: { own, confirmed }, excerpts } = result;
  results.push({ id: row.id, set: row.set, truth: row.truth, source: row.source, form, place, claim: row.text, outcome, ms, files: fetched.files - before.files, bytes: fetched.bytes - before.bytes, coverage, overall, scores, own, confirmed, excerpts, evidence: evidence.map(({ title, source, stance, publishedAt }) => ({ title, source, stance, publishedAt })) });
  await writeFile(file, JSON.stringify(results, null, 1));
  console.log(`${row.id} ${outcome} ${coverage.publishers}/${coverage.supportingPublishers}/${coverage.denyingPublishers}`);
  await wait(PAUSE_MS);
}
await close();
