// Stands in for the website with the headlines, and for Cache Storage. `recent` and `older`:
// [{ title, url, day }]. Returns the names of the files asked for.
import { gzipSync } from "node:zlib";
import { shorten } from "../../apps/infoverify-chrome-extension/src/headlines/address.js";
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
  makeArchive(older, (name, content) => files.set(`archive/${name}`, Buffer.from(content)));
  const asked = [];
  const otherwise = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    if (!String(url).startsWith(HEADLINES_URL)) return otherwise(url, options);
    const name = url.slice(HEADLINES_URL.length);
    asked.push(name);
    if (!files.has(name)) return new Response("", { status: 404 });
    const [from, to] = options?.headers?.Range?.match(/\d+/g).map(Number) ?? [0, Infinity];
    return new Response(files.get(name).subarray(from, to + 1));
  };
  return asked;
}
