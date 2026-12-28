// ---------- Which exact details of a text other publishers report too ----------
// Only headlines are at hand. One that gives another figure proves nothing: it may be
// rounded, older, or about something else (in 91 real headlines all 8 differences were
// of that kind). So details are confirmed or not mentioned, never refuted.
import { findDetails } from "./details.js";
import { readNumber, sameValue } from "./figures.js";
import { normalizeHostname } from "./utils.js";

const SCALE_WORDS = /trillion|billion|million|thousand|bn\b|[万萬亿億兆]/giu;
const PERCENT = /%|percent|per cent/i;
const CURRENCY = /[$€£¥₹]|dollar|euro|pound|美元|欧元|日元|元|円/i;

function readAmount(text) {
  const number = readNumber(text);
  // Numbers in words come without what they count.
  if (!number) return null;
  const kind = PERCENT.test(text) ? "%" : CURRENCY.test(text) ? "money" : "";
  const unit = kind || text.replace(SCALE_WORDS, "").replace(/[\d.,\s-]/g, "").toLowerCase().replace(/s$/, "");
  return { ...number, kind, unit };
}

// Small numbers turn up everywhere, so they must also count the same thing.
const SMALL = 100;
function sameAmount(left, right) {
  if (!left || !right || left.kind !== right.kind || !sameValue(left, right)) return false;
  return Boolean(left.kind) || left.value >= SMALL || left.unit !== "" && left.unit === right.unit;
}

const plain = (text) => text.toLowerCase().replace(/[\s,.]/g, "");

function mentions(headline, kind, detail) {
  if (kind === "amounts") return headline.amounts.some((amount) => sameAmount(readAmount(amount), readAmount(detail)));
  // "January 15, 2025" is confirmed by "January 15".
  if (kind === "exactTime") return headline.exactTime.some((time) => plain(time).length > 4 && plain(detail).startsWith(plain(time)));
  return headline.names.some((name) => plain(name) === plain(detail));
}

const isSameSite = (left, right) => left === right || left.endsWith(`.${right}`) || right.endsWith(`.${left}`);

// Each detail that a publisher other than the page itself gives as well, with the
// number of such publishers. `items` are the articles that may agree with the text.
export function confirmedDetails(details, items, pageUrl) {
  const pageHost = normalizeHostname(pageUrl);
  const headlines = items
    .filter(({ domain }) => domain && !(pageHost && isSameSite(domain, pageHost)))
    .map(({ domain, title }) => ({ domain, ...findDetails(title) }));
  const confirmed = new Map();
  for (const found of details || []) {
    for (const kind of ["amounts", "names", "exactTime"]) {
      for (const detail of found[kind]) {
        const publishers = new Set(headlines.filter((headline) => mentions(headline, kind, detail)).map(({ domain }) => domain)).size;
        // A translation repeats the details of the original.
        const same = [...confirmed.keys()].find((other) => plain(other) === plain(detail) || sameAmount(readAmount(other), readAmount(detail)));
        if (publishers > 0 && !same) confirmed.set(detail, publishers);
      }
    }
  }
  return [...confirmed].map(([detail, publishers]) => ({ detail, publishers }));
}
