// Stands in for Google News. `answer` gets a search and returns articles
// ({ title, publisher, date }) or an HTTP status. Returns the list of searches made:
// { query, language }.
const TAGS = { title: "title", pubDate: "date", link: "url" };

// As much of an XML document as google_news.js reads.
class FakeParser {
  parseFromString(text) {
    const items = JSON.parse(text).map(({ publisher, ...article }, index) => {
      const url = article.url || `https://news.google.com/articles/${publisher}-${index}`;
      const values = { ...article, url, title: `${article.title} - ${publisher}` };
      const source = { textContent: publisher, getAttribute: () => `https://www.${publisher}` };
      return { querySelector: (tag) => (tag === "source" ? source : { textContent: values[TAGS[tag]] || "" }) };
    });
    return { querySelector: () => null, querySelectorAll: () => items };
  }
}

export function fakeNews(answer) {
  const searches = [];
  globalThis.DOMParser = FakeParser;
  globalThis.fetch = async (address) => {
    const { searchParams } = new URL(address);
    const search = { query: searchParams.get("q"), language: searchParams.get("hl") };
    searches.push(search);
    const found = answer(search);
    return typeof found === "number" ? new Response("", { status: found }) : new Response(JSON.stringify(found));
  };
  return searches;
}
