// Which words of a text are shown darker, as those that the result stands for.
import test from "node:test";
import assert from "node:assert/strict";
import { findExcerpts } from "../apps/infoverify-chrome-extension/src/modules/excerpts.js";
import { buildMark } from "../apps/infoverify-chrome-extension/src/card/card_view.js";

const ORIGINAL = "It rained.\nHackers got into\n its systems. Boeing fired 2,000 workers.";
const HACKERS = { text: "Ticketmaster: Hackers got into its systems.", sentence: "Hackers got into its systems." };
const BOEING = { text: "Boeing fired 2,000 workers", sentence: "Boeing fired 2,000 workers" };

test("only the parts that articles match, in the words of the text", () => {
  assert.deepEqual(findExcerpts(ORIGINAL, [HACKERS, BOEING], [{ part: "Hackers got into its systems." }]), [HACKERS.sentence]);
  // Articles are compared with single clauses of a part too.
  assert.deepEqual(findExcerpts(ORIGINAL, [HACKERS, BOEING], [{ part: "2,000 workers" }, { part: "" }]), [BOEING.sentence]);
});

test("all parts when nothing was found", () => assert.deepEqual(findExcerpts(ORIGINAL, [HACKERS, BOEING], []), [HACKERS.sentence, BOEING.sentence]));

test("a headline of the page is not in the text", () => {
  const headline = { text: "Ticketmaster Hacked", sentence: "Ticketmaster Hacked" };
  assert.deepEqual(findExcerpts(ORIGINAL, [headline, HACKERS], [{ part: "Ticketmaster Hacked" }]), []);
});

const markOf = (result, input = { selectionText: ORIGINAL }) =>
  buildMark({ state: "done", input, result: { evidence: [], coverage: { filtered: true, publishers: 8, related: 8, supportingPublishers: 1, denyingPublishers: 0 }, overall_score: 0.6, ...result } }, "en");

test("the mark says when only a part was checked, and which", () => {
  const mark = markOf({ checked: "Boeing fired 2,000 workers.", excerpts: [BOEING.sentence] });
  assert.deepEqual([mark.excerpts, mark.text], [[BOEING.sentence], "8 publishers for part of this"]);
  assert.match(mark.label, /^Only this part was checked: “Boeing fired 2,000 workers\.”\nReported by 8 publishers/);
});

test("a text that was checked as a whole is one colour", () => {
  const mark = markOf({ checked: "", excerpts: null });
  assert.deepEqual([mark.excerpts, mark.text], [null, "8 publishers"]);
});

test("no part is shown as checked when it is not known", () => {
  // Saved before the excerpts were.
  assert.deepEqual(markOf({ checked: "Boeing fired 2,000 workers." }).excerpts, []);
  // The user typed something else in its place.
  const input = { selectionText: "Boeing fires staff", original: ORIGINAL, edited: true };
  assert.deepEqual(markOf({ checked: "", excerpts: null }, input).excerpts, ["Boeing fires staff"]);
});
