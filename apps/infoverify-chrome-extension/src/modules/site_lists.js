// ---------- Community ratings of websites, from Wikimedia ----------
// Wikipedia's editors discuss which websites are reliable. The outcomes are kept
// as lists for the Cite Unseen tool, which this reads. tools/site-ratings bundles
// them as site_ratings.json; a check downloads them for a website not in there.
const LIST_PREFIX = "Cite Unseen/sources/";

// The general lists of the two largest discussions come first; the others cover
// more websites with less discussion, or one country.
export const LISTS = {
  enRSP: { tier: 1, page: "https://en.wikipedia.org/wiki/Wikipedia:Reliable_sources/Perennial_sources" },
  zhRSP: { tier: 1, page: "https://zh.wikipedia.org/wiki/Wikipedia:來源評級/列表" },
  "enNPPSG/1": { tier: 2, page: "https://en.wikipedia.org/wiki/Wikipedia:New_page_patrol_source_guide" },
  "enNPPSG/2": { tier: 2, page: "https://en.wikipedia.org/wiki/Wikipedia:New_page_patrol_source_guide" },
  enJAPANS: { tier: 2, page: "https://en.wikipedia.org/wiki/Wikipedia:WikiProject_Japan/Reliable_sources" },
  enKOREAS: { tier: 2, page: "https://en.wikipedia.org/wiki/Wikipedia:WikiProject_Korea/Reliable_sources" },
  enTAMBAYS: { tier: 2, page: "https://en.wikipedia.org/wiki/Wikipedia:Tambayan_Philippines/Sources" },
  frODS: { tier: 2, page: "https://fr.wikipedia.org/wiki/Wikipédia:Observatoire_des_sources" },
  viDSNDTC: { tier: 2, page: "https://vi.wikipedia.org/wiki/Wikipedia:Danh_sách_nguồn_đáng_tin_cậy" }
};
const PLATFORM_LISTS = ["social", "editable", "blogs"];

export const LISTS_URL = "https://meta.wikimedia.org/w/api.php?" + new URLSearchParams({
  action: "query",
  prop: "revisions",
  rvprop: "content|ids",
  rvslots: "main",
  titles: [...Object.keys(LISTS), ...PLATFORM_LISTS].map((name) => LIST_PREFIX + name).join("|"),
  format: "json",
  formatversion: "2",
  // Lets any website or extension read the answer, without cookies.
  origin: "*",
  // The same answer for everyone, so Wikimedia can serve it from its cache.
  maxage: "86400",
  smaxage: "86400"
});

// Section names end in the rating, e.g. "zhRspGenerallyReliable".
const LEVELS = [
  [/GenerallyReliable$/, "reliable"],
  [/(MarginallyReliable|Multi)$/, "mixed"],
  [/GenerallyUnreliable$/, "unreliable"],
  [/(Deprecated|Blacklisted)$/, "deprecated"]
];
// Below "semi-reliable" on the Chinese list: use something better if there is any.
const REPLACEABLE = "Seek alternatives";
const INDIVIDUAL_BLOGS = "Individual blog sites";

// "https://www.Example.com:443/a/" -> "example.com/a"
export function siteKey(url) {
  try {
    const { hostname, pathname } = new URL(/^\w+:\/\//.test(url) ? url : `https://${url}`);
    let path = pathname;
    try {
      path = decodeURI(pathname);
    } catch {
      // Not valid UTF-8; compared as it is.
    }
    return hostname.replace(/^www\./, "") + path.replace(/\/+$/, "");
  } catch {
    return "";
  }
}

// One entry: "|url= example.com |exclude= example.com/blog |date= >=2020-10".
// Entries for one author, publication or address fragment say nothing about the
// website, and are left out.
function parseEntry(text) {
  const fields = Object.fromEntries(
    text.split("|").map((field) => field.match(/^\s*(\w+)\s*=\s*(.*?)\s*$/)?.slice(1)).filter(Boolean)
  );
  const site = fields.url && siteKey(fields.url);
  if (!site || fields.pub || fields.author) return null;
  const entry = { site };
  if (fields.exclude) entry.exclude = fields.exclude.split(/\s+/).map(siteKey);
  if (fields.date) entry.date = fields.date.replace(/\s+/g, "");
  return entry;
}

function* entriesBySection(wikitext) {
  let section = "";
  let subsection = "";
  for (const line of wikitext.split("\n")) {
    const heading = line.match(/^(=+)\s*(.*?)\s*=+\s*$/);
    if (heading?.[1].length === 3) [section, subsection] = [heading[2], ""];
    else if (heading?.[1].length === 4) subsection = heading[2];
    for (const [, text] of line.matchAll(/\{\{\s*CULink\s*(\|.*?)\}\}/g)) {
      const entry = parseEntry(text);
      if (entry) yield { section, subsection, entry };
    }
  }
}

// { ratings: [{ site, level, list, exclude?, date? }], platforms: [{ site, exclude? }] }
export function parseLists(response) {
  const ratings = [];
  const platforms = [];
  for (const { title, revisions } of response?.query?.pages || []) {
    const list = title.replace(LIST_PREFIX, "");
    const wikitext = revisions?.[0]?.slots?.main?.content || "";
    for (const { section, subsection, entry } of entriesBySection(wikitext)) {
      if (PLATFORM_LISTS.includes(list)) {
        if (subsection !== INDIVIDUAL_BLOGS) platforms.push(entry);
        continue;
      }
      const level = subsection === REPLACEABLE ? "replaceable" : LEVELS.find(([pattern]) => pattern.test(section))?.[1];
      if (level) ratings.push({ ...entry, level, list });
    }
  }
  return { ratings, platforms };
}
