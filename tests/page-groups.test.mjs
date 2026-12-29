// The history page shows checks by website, and there by page.
import test from "node:test";
import assert from "node:assert/strict";
import { groupBySite } from "../apps/infoverify-chrome-extension/src/history/page_groups.js";

const check = (runId, url, more = {}) => ({ runId, input: { selectionText: runId, url, title: "" }, ...more });
const idsOf = (sites) => sites.map(({ pages }) => pages.map(({ checks }) => checks.map(({ runId }) => runId)));

test("articles of one website are in one group, each with its checks, in the order they came in", () => {
  const sites = groupBySite([check("a", "https://a.example/1"), check("b", "https://b.example/"), check("c", "https://www.a.example/2"), check("d", "https://a.example/1#part")]);
  assert.deepEqual(sites.map(({ site }) => site), ["a.example", "b.example"]);
  assert.deepEqual(idsOf(sites), [[["a", "d"], ["c"]], [["b"]]]);
});

test("a page is named by the newest title that is known", () => {
  const url = "https://a.example/1";
  const [{ pages: [{ title }] }] = groupBySite([check("a", url), check("b", url, { pageTitle: "New" }), check("c", url, { input: { url, title: "Old" } })]);
  assert.equal(title, "New");
});

test("without a title, a page is named by its address", () => {
  assert.equal(groupBySite([check("a", "https://www.a.example/1?id=2")])[0].pages[0].title, "a.example/1?id=2");
});

test("checks without a page are together and have no title", () => {
  const sites = groupBySite([check("a", ""), check("b", "https://a.example/"), check("c", undefined)]);
  assert.deepEqual(idsOf(sites), [[["a", "c"]], [["b"]]]);
  assert.deepEqual([sites[0].site, sites[0].pages[0].title], ["", ""]);
});
