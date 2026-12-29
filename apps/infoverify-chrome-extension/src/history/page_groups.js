// ---------- Checks by website, and there by page ----------
import { withoutHash } from "../modules/saved_checks.js";
import { normalizeHostname } from "../modules/utils.js";

// [{ site, pages: [{ url, title, checks }] }], in the order of the checks. Those that were not
// made on a page have an empty `site`, `url` and `title`. Subdomains other than "www" are
// websites of their own, since many belong to different people.
export function groupBySite(checks) {
  const bySite = Map.groupBy(checks, ({ input }) => normalizeHostname(input.url));
  return [...bySite].map(([site, onSite]) => ({ site, pages: groupByPage(onSite) }));
}

function groupByPage(checks) {
  const byPage = Map.groupBy(checks, ({ input }) => withoutHash(input.url));
  return [...byPage].map(([url, onPage]) => ({ url, title: titleOf(url, onPage), checks: onPage }));
}

// Automatic checks of version 0.3.0 did not keep the title.
function titleOf(url, checks) {
  const named = checks.map(({ input, pageTitle }) => pageTitle || input.title).find(Boolean);
  return named || url.replace(/^https?:\/\/(www\.)?/, "");
}
