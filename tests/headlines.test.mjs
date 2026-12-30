// The recent headlines on this device: download, storage and search. No network.
import test from "node:test";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { restore, shorten } from "../apps/infoverify-chrome-extension/src/headlines/address.js";
import { fetchHeadlines } from "../apps/infoverify-chrome-extension/src/headlines/headlines.js";
import { prepareList, searcherOf } from "../apps/infoverify-chrome-extension/src/headlines/search.js";
import { HEADLINES_URL } from "../apps/infoverify-chrome-extension/src/headlines/website.js";

const DAY = 24 * 60 * 60 * 1000;
const NOON = Date.UTC(2026, 11, 29, 12);
const addressOf = (title) => `https://www.paper.com/${title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-")}`;
const fileOf = (titles) => [...titles, ...titles.map((title) => shorten(addressOf(title), title))].join("\n");
const searcher = (...titles) => searcherOf([prepareList(new TextEncoder().encode(fileOf(titles)), {})]);
const found = (query, ...titles) => searcher(...titles)(query, 9).map(({ title }) => title);

test("a word is found in its other forms, and not inside another word", () => {
  assert.deepEqual(found("attacks", "Rebels attacked a village", "Heart attack kills actor", "Attacker flees"), ["Heart attack kills actor", "Rebels attacked a village"]);
  assert.deepEqual(found("ten", "Often late", "10 killed", "Ten killed"), ["10 killed", "Ten killed"]);
  assert.deepEqual(found("7000", "Firm cuts 7,000 jobs", "Firm cuts 17,000 jobs"), ["Firm cuts 7,000 jobs"]);
});

test("scripts without spaces are searched as well", () => {
  assert.deepEqual(found("地震", "台湾发生6级地震", "股市上涨"), ["台湾发生6级地震"]);
});

test("more words, and rarer ones, come first, wherever the headline is in the list", () => {
  const best = "Boeing fires workers in Seattle";
  const others = ["Workers strike in Rome", "Workers strike in Paris", "Boeing shares rise"];
  for (const place of [0, 1, 2, 3]) assert.equal(found("Boeing fired workers Seattle", ...others.toSpliced(place, 0, best))[0], best);
});

test("headlines that share only common words are left out, after the first few", () => {
  const others = Array.from({ length: 60 }, (_, index) => `Workers meet in town ${index + 100}`);
  const titles = found("Boeing workers strike", ...others, "Boeing hit by strike", "Boeing strike ends", "Boeing strike talks", "Strike at Boeing plant");
  assert.equal(titles.length, 4);
  assert.ok(titles.every((title) => title.includes("Boeing")));
  assert.equal(found("workers", ...others).length, 3);
});

test("addresses come back unchanged", () => {
  for (const [title, url] of [["8 dead in Delhi bus crash", "https://www.paper.com/news/8-dead-in-delhi-bus-crash.html"], ["Crash", "http://paper.com/a-b?id=1"], ["İstanbul’da kar", "https://paper.com/ā/istanbulda-kar"]]) {
    assert.equal(restore(shorten(url, title), title), url);
  }
});

// Cache Storage and the website with the lists. `files`: [{ file, from, to, titles }].
// Returns the addresses asked for.
const caches = new Map();
globalThis.caches = {
  open: async (name) => {
    if (!caches.has(name)) caches.set(name, new Map());
    const stored = caches.get(name);
    return {
      match: async (url) => stored.get(url)?.clone(),
      put: async (url, response) => void stored.set(url, response),
      delete: async (url) => stored.delete(url),
      keys: async () => [...stored.keys()].map((url) => ({ url }))
    };
  }
};
function publish(files) {
  const asked = [];
  globalThis.fetch = async (url) => {
    const name = url.slice(HEADLINES_URL.length);
    asked.push(name);
    if (!files) return new Response("", { status: 503 });
    if (name === "index.json") return Response.json({ languages: { en: files.map(({ titles, ...list }) => list) } });
    return new Response(gzipSync(fileOf(files.find(({ file }) => file === name).titles)));
  };
  return asked;
}
const list = (file, daysAgo, ...titles) => ({ file, from: NOON - daysAgo * DAY, to: NOON - daysAgo * DAY + DAY / 8, titles });
const titlesOf = async (query) => (await fetchHeadlines(query, undefined, "en")).items.map(({ title }) => title);
// Until the lists are no longer in memory, or longer.
const wait = (t, ms) => t.mock.timers.tick(ms);
const HOUR = DAY / 24;

test("a failed download is reported, and tried again at the next check", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: NOON });
  publish(null);
  await assert.rejects(titlesOf("ice"), /503/);
  publish([list("a", 0, "Ice on Mars")]);
  assert.deepEqual(await titlesOf("ice"), ["Ice on Mars"]);
  // The next test starts with nothing.
  wait(t, HOUR);
  caches.clear();
});

test("lists are downloaded once, kept while the index names them, and searched by day", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: NOON });
  const [old, recent, next] = [list("a", 14, "Ice on Mars"), list("b", 1, "Ice on the Moon"), list("c", 0, "Ice on Venus")];
  let asked = publish([old, recent]);
  assert.deepEqual(await Promise.all([titlesOf("ice Moon"), titlesOf("ice Mars")]).then((all) => all.map(([first]) => first)), ["Ice on the Moon", "Ice on Mars"]);
  assert.deepEqual(asked.sort(), ["a", "b", "index.json"]);

  assert.deepEqual(await titlesOf("ice after:2026-12-14 before:2026-12-17"), ["Ice on Mars"]);
  const { items: [item] } = await fetchHeadlines("ice Moon", undefined, "en");
  assert.deepEqual(item, { title: "Ice on the Moon", url: "https://www.paper.com/ice-on-the-moon", retrieved_at: "2026-12-28T12:00:00.000Z", source: "paper.com", domain: "paper.com" });

  asked = publish([recent, next]);
  wait(t, HOUR);
  assert.equal((await titlesOf("ice")).length, 2);
  assert.deepEqual(asked, []);

  wait(t, 3 * HOUR);
  assert.deepEqual((await titlesOf("ice")).sort(), ["Ice on Venus", "Ice on the Moon"]);
  assert.deepEqual(asked, ["index.json", "c"]);
  assert.deepEqual([...caches.get("infoverify-headlines").keys()].length, 3);

  // Without the website, what is on the device is used.
  publish(null);
  wait(t, 4 * HOUR);
  t.mock.method(console, "error", () => {});
  assert.equal((await titlesOf("ice")).length, 2);
});

test("an archive answers with the headlines of the days asked for, and fetches only parts of it", async () => {
  const { execFileSync } = await import("node:child_process");
  const { mkdtempSync, readFileSync, statSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { DatabaseSync } = await import("node:sqlite");
  const { searchArchive } = await import("../apps/infoverify-chrome-extension/src/headlines/archive.js");
  const folder = mkdtempSync(`${tmpdir()}/archive-`);
  const database = new DatabaseSync(`${folder}/list.db`);
  database.exec("CREATE TABLE headlines (title, url, date)");
  const insert = database.prepare("INSERT INTO headlines VALUES (?, ?, ?)");
  // More than a block of others before, between and after.
  const old = ["Bridge collapses in Genoa", "Genoa bridge collapse kills 43", "Moon landing succeeds"];
  database.exec("BEGIN");
  old.forEach((title, place) => {
    const day = `2026-0${place + 1}-10T00:00:00Z`;
    for (let index = 0; index < 700; index += 1) insert.run(`Town ${place * 700 + index} elects a mayor`, `https://www.paper.com/${place}/${index}`, day);
    insert.run(title, addressOf(title), day);
  });
  database.exec("COMMIT");
  database.close();
  execFileSync(process.execPath, ["--no-warnings", "tools/headline-index/archive.mjs", `${folder}/list.db`, `${folder}/site`, "2027-01-01"]);
  const asked = [];
  globalThis.fetch = async (url, { headers: { Range: range } }) => {
    const name = url.slice(`${HEADLINES_URL}archive/`.length);
    asked.push(range ? name : `${name} whole`);
    const [from, to] = range?.match(/\d+/g).map(Number) ?? [0, statSync(`${folder}/site/${name}`).size - 1];
    return new Response(readFileSync(`${folder}/site/${name}`).subarray(from, to + 1));
  };
  assert.deepEqual((await searchArchive("Genoa bridge collapsed", 8)).map(({ title }) => title), ["Genoa bridge collapse kills 43", "Bridge collapses in Genoa"]);
  assert.deepEqual(asked.filter((name) => name.startsWith("titles")), ["titles-0", "titles-0"]);
  const [first, ...others] = await searchArchive("Genoa bridge collapsed", 8, undefined, { after: Date.UTC(2026, 0, 1), before: Date.UTC(2026, 0, 31) });
  assert.deepEqual([first, others], [{ title: old[0], url: addressOf(old[0]), time: Date.UTC(2026, 0, 10) }, []]);
  assert.deepEqual(await searchArchive("mayor", 8), []);
});
