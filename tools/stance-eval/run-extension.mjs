// Usage: node run-extension.mjs
// Scores the shipped extension's own local models (not a test copy) on both
// datasets: relevance threshold fitted on dataset.json, checked on
// dataset-news.json, then the optional support/contradict labels. Both are
// repeated with the longer claims in long-claims.json, compared by their facts as in
// a real check.
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { fitRelevance } from "./fit.js";

const { chromium } = createRequire(import.meta.url)("playwright");
const extension = fileURLToPath(new URL("../../apps/infoverify-chrome-extension", import.meta.url));
// The models read English only, as in a real check.
const read = async (name) => JSON.parse(await readFile(new URL(name, import.meta.url))).cases
  .map((entry) => ({ ...entry, claim: entry.claim_en, items: entry.items.map((item) => ({ ...item, title: item.title_en })) }));

const context = await chromium.launchPersistentContext(process.env.PROFILE || await mkdtemp(`${tmpdir()}/infoverify-`), {
  channel: "chromium",
  args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`]
});
const worker = context.serviceWorkers()[0] || await context.waitForEvent("serviceworker");
const page = await context.newPage();
await page.goto(`chrome-extension://${new URL(worker.url()).host}/src/options/options.html`);

const evaluate = (cases) => page.evaluate(async (cases) => {
  const models = await import("../modules/local_models.js");
  const judgement = await import("../modules/judgement.js");
  const { findFacts, focusOnFacts, isLongText } = await import("../modules/facts.js");
  await models.downloadModel("relevance");
  await models.downloadModel("stance");
  await models.scorePairs("relevance", [["a", "b"]]);
  await models.scorePairs("stance", [["a", "b"]]);
  const rows = [];
  const ms = { relevance: [], stance: [] };
  for (const { id, claim: text, items } of cases) {
    const claim = { text: focusOnFacts(text, findFacts(text).facts), isLong: isLongText(text), isList: isLongText(text) };
    let from = performance.now();
    const matches = await judgement.matchParts(claim, items);
    const direct = matches.map(({ score }) => score);
    const relevance = await judgement.addSameStory(claim, items, direct);
    ms.relevance.push(performance.now() - from);
    from = performance.now();
    const labeled = await judgement.labelStances(claim, items.map((item, i) => ({ ...item, statement: matches[i].statement })));
    ms.stance.push(performance.now() - from);
    items.forEach((item, i) => rows.push({ id, title: item.title, gold: item.label, same_name: item.same_name, direct: direct[i], relevance: relevance[i], stance: labeled[i].stance }));
  }
  const mean = (values) => Math.round(values.reduce((a, b) => a + b, 0) / values.length);
  return { rows, msPerClaim: { relevance: mean(ms.relevance), stance: mean(ms.stance) }, threads: crossOriginIsolated ? Math.min(4, Math.ceil(navigator.hardwareConcurrency / 2)) : 1, shipped: judgement.RELEVANCE_THRESHOLD };
}, cases);

const dev = await evaluate(await read("dataset.json"));
const news = await evaluate(await read("dataset-news.json"));
// The same headlines against longer wordings of the claims.
const long = JSON.parse(await readFile(new URL("long-claims.json", import.meta.url)));
const withLongClaims = async (name, claims) => (await read(name))
  .filter(({ id }) => claims[id]).map((entry) => ({ ...entry, claim: claims[entry.id] }));
const devLong = await evaluate(await withLongClaims("dataset.json", { ...long.dev, ...long.dev_en }));
const newsLong = await evaluate(await withLongClaims("dataset-news.json", { ...long.test, ...long.test_en }));
await context.close();

const threshold = fitRelevance(dev.rows.map((row) => ({ ...row, relevance: row.direct })));
function summarize({ rows, msPerClaim }) {
  const relevant = rows.filter((row) => row.gold !== "irrelevant");
  const other = rows.filter((row) => row.gold === "irrelevant");
  const shown = rows.filter((row) => row.relevance >= dev.shipped);
  const labeled = shown.filter((row) => row.stance !== "related");
  return {
    relevantKept: `${relevant.filter((row) => shown.includes(row)).length}/${relevant.length}`,
    irrelevantDropped: `${other.filter((row) => !shown.includes(row)).length}/${other.length}`,
    sameNameDropped: `${other.filter((row) => row.same_name && !shown.includes(row)).length}/${other.filter((row) => row.same_name).length}`,
    labeled: labeled.length,
    labelsCorrect: labeled.filter((row) => row.stance === row.gold).length,
    flips: labeled.filter((row) => row.gold !== "irrelevant" && row.stance !== row.gold).length,
    msPerClaim
  };
}
const output = { fittedThreshold: threshold, shippedThreshold: dev.shipped, threads: dev.threads, dev: summarize(dev), news: summarize(news), devLong: summarize(devLong), newsLong: summarize(newsLong), rows: { dev: dev.rows, news: news.rows, devLong: devLong.rows, newsLong: newsLong.rows } };
await writeFile(new URL("results-extension.json", import.meta.url), `${JSON.stringify(output, null, 1)}\n`);
console.log(JSON.stringify({ ...output, rows: undefined }, null, 1));
