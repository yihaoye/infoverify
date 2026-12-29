// Stands in for Wikipedia, in front of the fetch that is there. `articles` maps titles to
// texts and is found by any search; a number is an HTTP status for every request. Returns
// the searches made.
export function fakeWikipedia(articles) {
  const searches = [];
  const others = globalThis.fetch;
  globalThis.fetch = async (address, ...rest) => {
    const { hostname, pathname, searchParams } = new URL(address);
    if (!hostname.endsWith(".wikipedia.org")) return others(address, ...rest);
    if (pathname.includes("/search/")) searches.push(searchParams.get("q"));
    if (typeof articles === "number") return new Response("", { status: articles });
    if (pathname.includes("/search/")) return Response.json({ pages: Object.keys(articles).map((title) => ({ title })) });
    return Response.json({ query: { pages: [{ extract: articles[searchParams.get("titles")] }] } });
  };
  return searches;
}
