// ---------- How reliable the website of the page is ----------
import { reportError } from "./logging.js";
import { LISTS, LISTS_URL, parseLists, siteKey } from "./site_lists.js";
import { SITE_RATING_SCORES } from "./weights.js";

const CACHE_NAME = "infoverify-site-lists";
const REFRESH_MS = 7 * 24 * 60 * 60 * 1000;
// Runs next to the news search, which usually takes about as long.
const DOWNLOAD_TIMEOUT_MS = 6000;
// Fewer entries than this means that the lists were moved or changed their format.
const MIN_ENTRIES = 1000;

// Places where anyone can post and the lists above miss.
const MORE_PLATFORMS = ["mp.weixin.qq.com", "xiaohongshu.com", "douyin.com", "weixin.qq.com"].map((site) => ({ site }));

// ---------- Matching ----------
const isWithin = (page, site) => {
  const [host, siteHost] = [page, site].map((key) => key.split("/", 1)[0]);
  if (host !== siteHost && !host.endsWith(`.${siteHost}`)) return false;
  const [path, sitePath] = [page.slice(host.length), site.slice(siteHost.length)];
  return !sitePath || path === sitePath || path.startsWith(`${sitePath}/`);
};

// "<2020-10", or ">=2012,<=2018". A page does not say when it was written, so the
// rating of today is used.
function appliesToday(date) {
  const today = new Date().toISOString();
  return date.split(",").every((condition) => {
    const [, operator, limit] = condition.match(/^([<>]=?)(.+)$/) || [];
    const now = today.slice(0, limit?.length);
    return { "<": now < limit, "<=": now <= limit, ">": now > limit, ">=": now >= limit }[operator] ?? false;
  });
}

const matches = (page, { site, exclude, date }) =>
  isWithin(page, site) && !exclude?.some((part) => isWithin(page, part)) && (!date || appliesToday(date));

// More labels in the name, then a longer path: "blog.sina.com" before "sina.com".
const specificity = ({ site }) => site.split("/", 1)[0].split(".").length * 1000 + site.length;
const mostSpecific = (entries) => entries.reduce((best, entry) => Math.max(best, specificity(entry)), 0);

// At most one rating per list: the most specific, and the lower one of two.
function ratingsFrom(page, ratings) {
  const byList = new Map();
  for (const rating of ratings.filter((entry) => matches(page, entry))) {
    // The two halves of one guide.
    const key = LISTS[rating.list].page;
    const known = byList.get(key);
    const order = known ? specificity(rating) - specificity(known) : 1;
    if (order > 0 || (order === 0 && SITE_RATING_SCORES[rating.level] < SITE_RATING_SCORES[known.level])) byList.set(key, rating);
  }
  const found = [...byList.values()];
  const tier = Math.min(...found.map(({ list }) => LISTS[list].tier));
  return found.filter(({ list }) => LISTS[list].tier === tier);
}

// { ratings: [{ level, list }] }, { platform: true }, or null when it is not listed.
export function findSite(page, { ratings, platforms }) {
  const found = ratingsFrom(page, ratings);
  const platform = mostSpecific([...platforms, ...MORE_PLATFORMS].filter((entry) => matches(page, entry)));
  // A rating of a platform is about its posts in general. A rating of one part of
  // it, such as a newspaper's own page, still counts.
  if (platform && platform >= mostSpecific(found)) return { platform: true };
  return found.length ? { ratings: found.map(({ level, list }) => ({ level, list })) } : null;
}

function findMbfc(page, { domains }) {
  const domain = Object.keys(domains).filter((site) => isWithin(page, site)).sort((a, b) => b.length - a.length)[0];
  const level = String(domains[domain]?.factual || "").toLowerCase().replace(/[^a-z]/g, "");
  return level in SITE_RATING_SCORES ? { ratings: [{ level, list: "mbfc" }] } : null;
}

// ---------- Lists ----------
const bundled = {};

function loadBundled(name) {
  bundled[name] ??= fetch(chrome.runtime.getURL(`src/data/${name}.json`)).then((response) => response.json());
  return bundled[name];
}

// The whole lists are downloaded rather than asking about one website, so nobody
// learns which page is being checked.
async function loadOnline(signal) {
  const cache = await caches.open(CACHE_NAME);
  const stored = await cache.match(LISTS_URL).then((response) => response?.json());
  if (stored && Date.now() - stored.savedAt < REFRESH_MS) return stored;
  try {
    const response = await fetch(LISTS_URL, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.any([AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS), ...(signal ? [signal] : [])])
    });
    if (!response.ok) throw new Error(`Wikimedia HTTP ${response.status}`);
    const lists = { ...parseLists(await response.json()), savedAt: Date.now() };
    if (lists.ratings.length < MIN_ENTRIES) throw new Error("Unexpected format of the website lists");
    await cache.put(LISTS_URL, new Response(JSON.stringify(lists)));
    return lists;
  } catch (err) {
    signal?.throwIfAborted();
    // Last month's lists are better than none.
    if (stored) return stored;
    throw err;
  }
}

// { ratings }, { platform }, or { ratings: [], failed? } for a website that nobody
// rated; `failed` means that the online lists could not be read.
export async function rateSite(url, signal) {
  const unrated = { ratings: [] };
  if (!/^https?:/i.test(url || "")) return unrated;
  const page = siteKey(url);
  try {
    const known = findSite(page, await loadBundled("site_ratings")) || findMbfc(page, await loadBundled("mbfc"));
    return known || findSite(page, await loadOnline(signal)) || unrated;
  } catch (err) {
    signal?.throwIfAborted();
    reportError("website rating", err);
    return { ...unrated, failed: true };
  }
}
