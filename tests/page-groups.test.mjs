// The history page shows checks by the page they were made on.
import test from "node:test";
import assert from "node:assert/strict";
import { groupByPage } from "../apps/infoverify-chrome-extension/src/history/page_groups.js";

const check = (runId, url, more = {}) => ({ runId, input: { selectionText: runId, url, title: "" }, ...more });
const idsOf = (groups) => groups.map(({ checks }) => checks.map(({ runId }) => runId));

test("checks of one page are together, in the order they came in", () => {
  const groups = groupByPage([check("a", "https://a.example/1"), check("b", "https://b.example/"), check("c", "https://a.example/1#part"), check("d", "https://a.example/2")]);
  assert.deepEqual(idsOf(groups), [["a", "c"], ["b"], ["d"]]);
});

test("a page is named by the newest title that is known", () => {
  const url = "https://a.example/1";
  const [{ title }] = groupByPage([check("a", url), check("b", url, { pageTitle: "New" }), check("c", url, { input: { url, title: "Old" } })]);
  assert.equal(title, "New");
});

test("without a title, a page is named by its address", () => {
  assert.equal(groupByPage([check("a", "https://www.a.example/1?id=2")])[0].title, "a.example/1?id=2");
});

test("checks without a page are together and have no title", () => {
  const groups = groupByPage([check("a", ""), check("b", "https://a.example/"), check("c", undefined)]);
  assert.deepEqual(idsOf(groups), [["a", "c"], ["b"]]);
  assert.equal(groups[0].title, "");
});
