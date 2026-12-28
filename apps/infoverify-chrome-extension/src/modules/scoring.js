// ---------- Rule scores ----------
import { clamp, normalizeHostname } from "./utils.js";
import {
  DETAIL_WEIGHTS as DW,
  CROSS_VALIDATION_WEIGHTS as CW,
  SITE_RATING_SCORES,
  OWN_WEBSITE_SHARE,
  OVERALL_WEIGHTS,
  capped,
  part
} from "./weights.js";
import { confirmedDetails } from "./confirmation.js";
import { stanceStats, distinctDates } from "./stance.js";
import { isWikipedia } from "./wikipedia.js";

// Each rule score with the reasons it is made of: { scores, details, reputation,
// overall }. A score is null for sources without a rating and for details that could
// not be judged. `found` comes from findFacts in facts.js; `page` and the `site` of
// each article from site_rating.js.
export function scoreByRules(found, items, page) {
  const reputation = judgeSources(page, items);
  const richness = explainDetail(found);
  const details = {
    cross_validation: explainCrossValidation(items, found.details, page?.url, richness && scoreOf(richness)),
    detail_richness: richness
  };
  const scores = Object.fromEntries(Object.entries(details).map(([rule, parts]) => [rule, parts && scoreOf(parts)]));
  scores.source_reputation = reputation.score;
  return { scores, details, reputation, overall: combine(scores, reputation) };
}

function scoreOf(parts) {
  return clamp(parts.reduce((sum, { points }) => sum + points, 0) / 100, 0, 1);
}

function overallScore(scores) {
  const scored = Object.entries(OVERALL_WEIGHTS).filter(([rule]) => scores[rule] != null);
  const total = scored.reduce((sum, [, weight]) => sum + weight, 0);
  return scored.reduce((sum, [rule, weight]) => sum + scores[rule] * weight, 0) / total;
}

// How much the text commits itself to: the more exact it is, the more there is to catch
// it out by.
function explainDetail({ facts, details, opinion }) {
  if (!details) return null;
  const says = (key) => (facts || []).some((fact) => fact[key]);
  const explain = (found) => {
    const steps = (id) => part(id, DW[id].slice(0, found[id].length).reduce((sum, points) => sum + points, 0), found[id].length, found[id]);
    const once = (id) => part(id, found[id].length > 0 ? DW[id] : 0, found[id].length, found[id]);
    const parts = [
      steps("amounts"),
      steps("names"),
      found.exactTime.length > 0 ? once("exactTime") : once("roughTime"),
      ...["where", "why", "how", "evidence", "meaning"].map(once),
      part("who", says("who") || found.named.length > 0 ? DW.who : 0),
      part("what", says("what") ? DW.what : 0)
    ];
    const given = parts.filter(({ points }) => points > 0);
    const missing = parts.filter(({ points }) => points === 0).map(({ id }) => id);
    return [
      ...given,
      part("vague", -capped(found.vague.length, DW.vagueStep, DW.vagueCap), found.vague.length, found.vague),
      part("opinion", opinion ? -DW.opinion : 0),
      part("missing", 0, missing.length, missing)
    ].filter(({ points, count }) => points !== 0 || count > 0);
  };
  return details.map(explain).reduce((best, next) => (scoreOf(next) > scoreOf(best) ? next : best));
}

// Independent publishers that support the claim raise the score; publishers that
// contradict it lower it. Irrelevant hits (keyword overlap only) count for
// nothing. Unlabeled ones count for less, since they may turn out to disagree.
//
// Exact details that other publishers give too raise it further. They add nothing once
// a publisher denies the text, since articles about a hoax repeat its figures. A detail
// that no headline mentions costs nothing: headlines leave most of them out.
//
// `richness` is the detail score, null when it could not be judged. Many publishers agreeing
// with a text that hardly says anything is no strong confirmation. Wikipedia saying the same is
// enough for green (see outcome.js), so it gives all the points for support, whatever the detail.
function explainCrossValidation(items, details, pageUrl, richness) {
  const stats = stanceStats(items);
  if (stats.support + stats.contradict + stats.unknown === 0) return [part("noEvidence", CW.noEvidence)];

  const support = capped(stats.supportDomains, CW.supportStep, CW.supportCap);
  const inWikipedia = stats.contradict === 0 && items.some((item) => isWikipedia(item) && item.stance === "support");
  const wikipedia = inWikipedia ? CW.supportCap - support : 0;
  const unknown = Math.min(capped(stats.unknownDomains, CW.unknownStep, CW.unknownCap), CW.supportCap - support - wikipedia);
  const days = distinctDates(stats.corroborating);
  const confirmed = stats.contradict > 0 ? [] : confirmedDetails(details, stats.corroborating, pageUrl);
  const agreement = confirmed.reduce((sum, { publishers }) => sum + (publishers > 1 ? 1 : 0.5), 0);
  const share = richness == null || inWikipedia ? 1 : CW.sparseShare + (1 - CW.sparseShare) * Math.min(1, richness / CW.enoughDetail);
  return [
    part("base", CW.base),
    part("support", support, stats.supportDomains),
    part("wikipedia", wikipedia),
    part("related", unknown, stats.unknownDomains),
    part("sparse", -(support + unknown) * (1 - share)),
    part("days", capped(Math.max(0, days - 1), CW.dateStep, CW.dateCap), days),
    part("details", capped(agreement, CW.detailStep, CW.detailCap), confirmed.length, confirmed.map(({ detail }) => detail)),
    part("contradict", -capped(stats.contradictDomains, CW.contradictStep, CW.contradictCap), stats.contradictDomains)
  ];
}

const average = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

// The average when several communities rated a website, null when nobody did.
function siteScore(site) {
  return site?.ratings?.length ? average(site.ratings.map(({ level }) => SITE_RATING_SCORES[level])) : null;
}

const isSameSite = (left, right) => left === right || left.endsWith(`.${right}`) || right.endsWith(`.${left}`);

// How reputable the page's own website and the publishers found are, whatever this
// text says. How many publishers there are only matters for cross-validation.
//
// Publishers that deny the claim are left out: it must not gain from a good
// publisher debunking it. For the same reason good publishers raise nothing while it
// is unknown whether they agree (`confirmed` is false); poor ones still lower it.
function judgeSources(page, items) {
  const { corroborating, supportDomains } = stanceStats(items);
  const confirmed = supportDomains > 0;
  const counted = confirmed ? corroborating.filter((item) => item.stance === "support") : corroborating;
  const pageHost = normalizeHostname(page?.url);
  const publishers = new Map();
  for (const { domain, source, site } of counted) {
    // Its editors rate it as a source for its own articles, which is something else.
    if (isWikipedia({ domain })) continue;
    // The page's own publisher is already counted, and two articles are one publisher.
    if (!domain || publishers.has(domain) || (pageHost && isSameSite(domain, pageHost))) continue;
    publishers.set(domain, { name: source || domain, ratings: site?.ratings || [], score: siteScore(site) });
  }
  const found = [...publishers.values()];
  const rated = found.filter(({ score }) => score != null);
  const own = siteScore(page);
  const others = rated.length ? average(rated.map(({ score }) => score)) : null;
  let score = own ?? others;
  if (own != null && others != null) {
    score = own * OWN_WEBSITE_SHARE + others * (1 - OWN_WEBSITE_SHARE);
    if (!confirmed) score = Math.min(score, own);
  }
  return { score, own, others, confirmed, page, found };
}

// Without a rated website of its own, the page is only as good as before the
// publishers were looked at, unless they are known to agree.
function combine(scores, { own, confirmed }) {
  const overall = overallScore(scores);
  return own == null && !confirmed ? Math.min(overall, overallScore({ ...scores, source_reputation: null })) : overall;
}
