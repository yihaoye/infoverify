// ---------- One search in the recent headlines, answered like Google News ----------
import { normalizeHostname } from "../modules/utils.js";
import { restore } from "./address.js";
import { searchArchive } from "./archive.js";
import { openHeadlines } from "./store.js";

const MAX_RESULTS = 20;
const DAY_MS = 24 * 60 * 60 * 1000;

// "after:" and "before:" limit the days, as on Google News (see dates.js).
function readQuery(query) {
  const day = (name, otherwise) => Date.parse(query.match(new RegExp(`\\b${name}:(\\S+)`))?.[1]) || otherwise;
  return { words: query.replace(/\b(?:after|before):\S+/g, ""), after: day("after", 0), before: day("before", Infinity) };
}

function toItem({ title, url, time }) {
  const domain = normalizeHostname(url);
  return { title, url, retrieved_at: new Date(time).toISOString(), source: domain, domain };
}

// Both return { items, errorMessage }, as `fetchGoogleNews` does. `until`: no news after that.
export async function fetchHeadlines(query, signal, language) {
  const { find, until } = await openHeadlines(language);
  signal?.throwIfAborted();
  const { words, after, before } = readQuery(query);
  const found = find(words, MAX_RESULTS, ({ from, to }) => to > after && from < before);
  return { items: found.map(({ title, address, list }) => toItem({ title, url: restore(address, title), time: list.from })), errorMessage: "", until };
}

// Those from before the lists on this device. In English only.
export async function fetchOlderHeadlines(query, signal) {
  const { words, after, before } = readQuery(query);
  const { since } = await openHeadlines("en");
  return { items: (await searchArchive(words, MAX_RESULTS, signal, { after, before: Math.min(before, since + DAY_MS) })).map(toItem), errorMessage: "" };
}
