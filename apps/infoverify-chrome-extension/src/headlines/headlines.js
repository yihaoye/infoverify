// ---------- One search in the recent headlines, answered like Google News ----------
import { normalizeHostname } from "../modules/utils.js";
import { restore } from "./address.js";
import { openHeadlines } from "./store.js";

const MAX_RESULTS = 20;

// "after:" and "before:" limit the days, as on Google News (see dates.js).
function readQuery(query) {
  const day = (name, otherwise) => Date.parse(query.match(new RegExp(`\\b${name}:(\\S+)`))?.[1]) || otherwise;
  return { words: query.replace(/\b(?:after|before):\S+/g, ""), after: day("after", 0), before: day("before", Infinity) };
}

// Returns { items, errorMessage }, as `fetchGoogleNews` does.
export async function fetchHeadlines(query, signal, language) {
  const { find } = await openHeadlines(language);
  signal?.throwIfAborted();
  const { words, after, before } = readQuery(query);
  const items = find(words, MAX_RESULTS, ({ from, to }) => to > after && from < before).map(({ title, address, list }) => {
    const url = restore(address, title);
    const domain = normalizeHostname(url);
    return { title, url, retrieved_at: new Date(list.from).toISOString(), source: domain, domain };
  });
  return { items, errorMessage: "" };
}
