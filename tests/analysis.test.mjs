// A whole check, with Google News and the model replaced.
import test from "node:test";
import assert from "node:assert/strict";
import { runAnalysis } from "../apps/infoverify-chrome-extension/src/modules/analysis.js";
import { fakeModel, sharedWords } from "./helpers/fake_model.mjs";
import { fakeNews } from "./helpers/fake_news.mjs";

const POINT = "Boeing announced on Monday that it fired 2,000 workers in Seattle.";
const TALK = ["The morning was quiet and the coffee tasted better than usual.", "Nobody in our street hurried, and the dog slept until ten.", "Later we painted the old fence, which took the whole afternoon."];
const NEWS = ["one.com", "two.com", "three.com", "four.com", "five.com"].map((publisher) => ({ title: "Boeing fired workers in Seattle", publisher, date: "Tue, 01 Dec 2026 08:00:00 GMT" }));

const analyse = (text) => runAnalysis({ selectionText: text, title: "", url: "" }, { stanceLabels: false, googleNewsAllowed: true }, undefined, () => {});

function start(answer) {
  fakeModel(sharedWords);
  const lists = { json: async () => ({ savedAt: Date.now(), ratings: [], platforms: [] }) };
  caches.open = async () => ({ match: async () => lists });
  globalThis.chrome = { runtime: { getURL: () => "https://extension.example/ratings.json" } };
  const searches = fakeNews(answer);
  const search = globalThis.fetch;
  globalThis.fetch = async (address) => (String(address).startsWith("https://extension.example/") ? Response.json({ ratings: [], platforms: [] }) : search(address));
  return searches;
}

for (const [place, at] of [["start", 0], ["middle", 1], ["end", 3]]) {
  test(`the point is found, counted and shown, wherever it is: ${place}`, async () => {
    start(({ query }) => (query.includes("Boeing") ? NEWS : []));
    const { coverage, checked, excerpts, overall_score: overall } = await analyse(TALK.toSpliced(at, 0, POINT).join(" "));
    assert.deepEqual([coverage.publishers, coverage.filtered, coverage.denyingPublishers], [5, true, 0]);
    assert.equal(checked, POINT);
    assert.deepEqual(excerpts, [POINT]);
    assert.ok(overall > 0);
  });
}

test("a short text is checked as a whole", async () => {
  start(() => NEWS);
  const { checked, excerpts } = await analyse("Boeing fired 2,000 workers in Seattle.");
  assert.deepEqual([checked, excerpts], ["", null]);
});

test("articles about something else do not count", async () => {
  start(() => NEWS.map((article) => ({ ...article, title: "Rain expected at the weekend" })));
  const { coverage, evidence, overall_score: overall } = await analyse("Boeing hired 3,000 workers in Renton.");
  assert.deepEqual([coverage.related, overall], [0, null]);
  assert.ok(evidence.every(({ stance }) => stance === "irrelevant"));
});

test("a publisher that calls it false is counted as denying it", async () => {
  start(() => [...NEWS, { title: "Fact check: Boeing fired no workers in Seattle", publisher: "check.org", date: NEWS[0].date }]);
  const { coverage } = await analyse("Boeing fired 2,000 workers in Seattle yesterday.");
  assert.deepEqual([coverage.publishers, coverage.denyingPublishers], [6, 1]);
});
