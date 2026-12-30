// Collecting headlines from GDELT's files (tools/headline-index). No network.
import test from "node:test";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { ARCHIVE_URL } from "../apps/infoverify-chrome-extension/src/headlines/archive.js";
import { HEADLINES_URL } from "../apps/infoverify-chrome-extension/src/headlines/website.js";
import { makeArchive, rowsUntil } from "../tools/headline-index/archive.mjs";
import { withoutRepeatedEnds } from "../tools/headline-index/gal.mjs";
import { makeRecent } from "../tools/headline-index/recent.mjs";

const HOUR = 60 * 60 * 1000;
const NOON = Date.UTC(2026, 11, 29, 12);
const LAST_LIST = Date.UTC(2026, 11, 29, 9);

// GDELT with `articles`: { "202612291000": [article] }, and a website with `files`. Returns the
// addresses asked for.
function internet(articles, files = new Map(), website = HEADLINES_URL) {
  const asked = [];
  globalThis.fetch = async (url) => {
    asked.push(url);
    if (url.startsWith(website)) return files.has(url.slice(website.length)) ? new Response(files.get(url.slice(website.length))) : new Response("", { status: 404 });
    const list = articles[url.match(/(\d{12})00\.gal\.json\.gz$/)?.[1]];
    return list ? new Response(gzipSync(list.map((article) => JSON.stringify({ lang: "en", domain: new URL(article.url).hostname, ...article })).join("\n"))) : new Response("", { status: 404 });
  };
  return asked;
}
const collected = async (now) => {
  const files = new Map();
  await makeRecent((name, content) => files.set(name, content), now);
  return files;
};
const listsOf = (files, language) => JSON.parse(files.get("index.json")).languages[language];

test("recent headlines are collected by language, without repetitions, and only once", async () => {
  const articles = {
    202612290905: [{ title: "Ice on Mars", url: "https://paper.com/ice" }, { title: "火星有冰", lang: "zh-Hant", url: "https://paper.tw/1" }],
    202612291010: [{ title: "Ice on Mars", url: "https://other.com/ice" }, { title: "Rain", lang: "sw", url: "https://paper.ke/1" }],
    202612281010: [{ title: "Older news", url: "https://paper.com/older" }],
    202612291205: [{ title: "Too new", url: "https://paper.com/new" }]
  };
  internet(articles);
  const first = await collected(NOON + HOUR / 2);
  assert.deepEqual(listsOf(first, "en").map(({ from }) => from), [LAST_LIST - 24 * HOUR, LAST_LIST]);
  assert.deepEqual(listsOf(first, "zh"), [{ file: `zh-${LAST_LIST}`, from: LAST_LIST, to: LAST_LIST + 3 * HOUR }]);
  assert.equal(first.size, 4);

  const asked = internet(articles, first);
  const second = await collected(NOON + 4 * HOUR);
  assert.equal(listsOf(second, "en").length, 3);
  assert.deepEqual(second.get(`en-${LAST_LIST}`), first.get(`en-${LAST_LIST}`));
  assert.ok(asked.includes(`${HEADLINES_URL}en-${LAST_LIST}`));
});

test("a day is added to the archive, and what it has stays", async () => {
  const today = Date.UTC(2026, 11, 29);
  const url = "https://www.bbc.co.uk/news/ice";
  const unrated = "https://unrated.example/1";
  const add = async (articles, now, before) => {
    internet(articles, before, ARCHIVE_URL);
    const files = new Map(), rows = [];
    for await (const row of rowsUntil(now)) rows.push(row);
    await makeArchive(rows, String(now), (name, content) => files.set(name, content));
    return { files, rows };
  };
  const { console: { log } } = globalThis;
  console.log = () => {};
  try {
    const first = await add({ 202612271000: [{ title: "Ice on Mars", url }, { title: "Unrated", url: unrated }], 202610011000: [{ title: "Unrated and old", url: unrated }] }, today - 24 * HOUR);
    assert.deepEqual(first.rows, [{ title: "Ice on Mars", url, day: today - 48 * HOUR }, { title: "Unrated", url: unrated, day: today - 48 * HOUR }]);
    const second = await add({ 202612281000: [{ title: "Rain on Mars", url: `${url}-2` }] }, today, first.files);
    assert.deepEqual(second.rows, [...first.rows, { title: "Rain on Mars", url: `${url}-2`, day: today - 24 * HOUR }]);
    // Websites without a rating leave first, then the day.
    const later = await add({}, today + 59 * 24 * HOUR, second.files);
    assert.deepEqual(later.rows, [second.rows[0], second.rows[2]]);
    assert.deepEqual((await add({}, today + 439 * 24 * HOUR, later.files)).rows, [second.rows[2]]);
  } finally {
    console.log = log;
  }
});

test("what a website adds to its headlines is left out, in any language", () => {
  const headlines = (website, titles) => titles.map((title, index) => ({ title, url: `https://${website}/${index}` }));
  const cleaned = (website, titles) => withoutRepeatedEnds(headlines(website, titles)).map(({ title }) => title);
  assert.deepEqual(cleaned("people.com.cn", ["李强会见洪玛奈--时政--人民网", "寒潮来袭--社会--人民网", "股市上涨--时政--人民网", "高考改革--时政--人民网"]), ["李强会见洪玛奈", "寒潮来袭--社会", "股市上涨", "高考改革"]);
  assert.deepEqual(cleaned("paper.com", ["Ice on Mars | Paper", "Rain - again | Paper", "COVID-19 | Paper", "Snow"]), ["Ice on Mars", "Rain - again", "COVID-19", "Snow"]);
  // Two are no habit, nor are a few of very many.
  assert.deepEqual(cleaned("paper.com", ["Ice | Mars", "Rain | Mars"]), ["Ice | Mars", "Rain | Mars"]);
  const few = [...Array.from({ length: 20 }, (_, index) => `News ${index}`), "Ice - live", "Rain - live", "Snow - live"];
  assert.deepEqual(cleaned("paper.com", few), few);
});
