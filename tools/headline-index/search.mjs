// Answers the extension's Google News searches from a list of headlines (see build.mjs),
// so that the shipped code runs unchanged.
import { DatabaseSync } from "node:sqlite";
import { wordsOf } from "./words.mjs";

const MAX_RESULTS = 20;
const escape = (text) => text.replace(/[&<>"]/g, (character) => `&#${character.charCodeAt(0)};`);

// The articles with the most, and the rarest, words of `query` (BM25). "after:" and
// "before:" limit the day, as on Google News.
export function openHeadlines(file) {
  const database = new DatabaseSync(file, { readOnly: true });
  const find = database.prepare("SELECT title, url, domain, publisher, date FROM headlines WHERE headlines MATCH ? AND date >= ? AND date < ? ORDER BY rank LIMIT ?");
  return (query) => {
    const limit = (name, otherwise) => query.match(new RegExp(`\\b${name}:(\\S+)`))?.[1] ?? otherwise;
    const words = wordsOf(query.replace(/\b(?:after|before):\S+/g, ""));
    return words.length === 0 ? [] : find.all(words.map((word) => `"${word}"`).join(" OR "), limit("after", "0"), limit("before", "9"), MAX_RESULTS);
  };
}

const toRss = (articles) => `<?xml version="1.0" encoding="UTF-8"?><rss><channel>${articles.map(({ title, url, domain, publisher, date }) =>
  `<item><title>${escape(`${title} - ${publisher}`)}</title><link>${escape(url)}</link><pubDate>${new Date(date).toUTCString()}</pubDate><source url="https://${escape(domain)}">${escape(publisher)}</source></item>`).join("")}</channel></rss>`;

// `about`: the whole sentence, where the extension gives it (see whole-sentence.patch).
const queryOf = (parameters) => [parameters.get("about"), parameters.get("q")].filter(Boolean).join(" ");

// `page`: a page of the extension (tools/auto-check/open-extension.mjs).
export async function answerFromHeadlines(page, file) {
  const search = openHeadlines(file);
  await page.route("https://news.google.com/**", (route) => route.fulfill({
    contentType: "application/xml",
    headers: { "access-control-allow-origin": "*" },
    body: toRss(search(queryOf(new URL(route.request().url()).searchParams)))
  }));
}
