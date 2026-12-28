// ---------- Checks by page ----------
import { withoutHash } from "../modules/saved_checks.js";

// [{ url, title, checks }], in the order of the checks. Those that were not made on a page
// have an empty `url` and `title`.
export function groupByPage(checks) {
  const byPage = Map.groupBy(checks, ({ input }) => withoutHash(input.url));
  return [...byPage].map(([url, onPage]) => ({ url, title: titleOf(url, onPage), checks: onPage }));
}

// Automatic checks of version 0.3.0 did not keep the title.
function titleOf(url, checks) {
  const named = checks.map(({ input, pageTitle }) => pageTitle || input.title).find(Boolean);
  return named || url.replace(/^https?:\/\/(www\.)?/, "");
}
