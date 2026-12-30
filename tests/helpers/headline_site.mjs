// Stands in for the websites with the headlines, and for Cache Storage. `recent` and `older`:
// [{ title, url, day }]. Returns the names of the files asked for.
import { gzipSync } from "node:zlib";
import { shorten } from "../../apps/infoverify-chrome-extension/src/headlines/address.js";
import { ARCHIVE_URL } from "../../apps/infoverify-chrome-extension/src/headlines/archive.js";
import { HEADLINES_URL } from "../../apps/infoverify-chrome-extension/src/headlines/website.js";
import { makeArchive } from "../../tools/headline-index/archive.mjs";

const DAY_MS = 24 * 60 * 60 * 1000;

export function headlineSite({ recent = [], older = [] }) {
  const files = new Map();
  const lists = [...Map.groupBy(recent, ({ day }) => day)].map(([day, rows]) => {
    files.set(day, gzipSync([...rows.map(({ title }) => title), ...rows.map(({ title, url }) => shorten(url, title))].join("\n")));
    return { file: day, from: Date.parse(day), to: Date.parse(day) + DAY_MS };
  });
  files.set("index.json", Buffer.from(JSON.stringify({ languages: { en: lists } })));
  const archive = makeArchive(older.map((row) => ({ ...row, day: Date.parse(row.day) })), "one", (name, content) => files.set(`archive/${name}`, Buffer.from(content)));
  const asked = [];
  const otherwise = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    const name = String(url).replace(HEADLINES_URL, "").replace(ARCHIVE_URL, "archive/");
    if (name === String(url)) return otherwise(url, options);
    await archive;
    asked.push(name);
    if (!files.has(name)) return new Response("", { status: 404 });
    const [from, to] = options?.headers?.Range?.match(/\d+/g).map(Number) ?? [0, Infinity];
    return new Response(files.get(name).subarray(from, to + 1));
  };
  return asked;
}

// Returns what is stored: Map of cache name to Map of address to response.
export function fakeCaches() {
  const all = new Map();
  globalThis.caches = {
    open: async (name) => {
      if (!all.has(name)) all.set(name, new Map());
      const stored = all.get(name);
      return {
        match: async (url) => stored.get(url)?.clone(),
        put: async (url, response) => void stored.set(url, response),
        delete: async (url) => stored.delete(url),
        keys: async () => [...stored.keys()].map((url) => ({ url }))
      };
    }
  };
  return all;
}
