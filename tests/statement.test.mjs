// Which sentences of a long English text are searched, and which one is checked. The
// model is replaced by one that finds every sentence equally likely to be the news.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { canFindPoint, choosePoints, findCandidates } from "../apps/infoverify-chrome-extension/src/modules/statement.js";
import { longPosts } from "./helpers/data.mjs";
import { fakeModel, sharedWords } from "./helpers/fake_model.mjs";

beforeEach(() => fakeModel(() => [0]));

const LONG = "Tyson Foods announced on Monday that it is closing a beef plant in Nebraska, and the town says that more than three thousand people will lose their jobs.";

test("only long texts have a point to look for", async () => {
  assert.equal(await canFindPoint(LONG), true);
  assert.equal(await canFindPoint("Tyson closes a plant."), false);
});

for (const [place, least] of [["start", 28], ["middle", 27], ["end", 26], ["far", 26]]) {
  test(`the point of a long post is among the sentences that are searched: ${place}`, async () => {
    const posts = longPosts(place);
    let found = 0;
    for (const { text, need } of posts) {
      const candidates = await findCandidates(text, false);
      assert.ok(candidates.length <= 6);
      found += need.every((pattern) => pattern.test(candidates.map((candidate) => candidate.text).join("\n")));
    }
    assert.ok(found >= least, `${found} of ${posts.length}`);
  });
}

test("fewer sentences are searched when the page has a fitting headline", async () => {
  const [{ text }] = longPosts("start");
  assert.equal((await findCandidates(text, true)).length, 3);
});

test("a sentence that does not say who is meant gets the name", async () => {
  const candidates = await findCandidates("Most tickets are sold by Ticketmaster. It has confirmed that hackers got into its systems.", false);
  assert.ok(candidates.some(({ text }) => text === "Ticketmaster: It has confirmed that hackers got into its systems."));
});

const day = (count) => new Date(Date.UTC(2026, 11, count)).toUTCString();
const articles = (domains, dateOf = () => day(1)) => domains.map((domain, index) => ({ domain, url: `https://${domain}/`, retrieved_at: dateOf(index) }));

test("the sentence that the news covers wins, wherever it was", () => {
  const covered = { text: "covered", score: 2, articles: articles(["a.com", "b.com", "c.com", "d.com"]) };
  const alone = { text: "alone", score: 3, articles: [] };
  for (const candidates of [[covered, alone], [alone, covered]]) assert.deepEqual(choosePoints(candidates).map(({ text }) => text), ["covered"]);
  assert.deepEqual(choosePoints([]), []);
});

test("articles from different years are no event", () => {
  const event = { text: "event", score: 2, articles: articles(["a.com", "b.com", "c.com"]) };
  const background = { text: "background", score: 2, articles: articles(["a.com", "b.com", "c.com", "d.com"], (index) => day(1 - 300 * index)) };
  assert.equal(choosePoints([background, event])[0].text, "event");
});

test("a second sentence stays when it led to the same articles", () => {
  const one = { text: "one", score: 3, articles: articles(["a.com", "b.com"]) };
  const same = { text: "same", score: 2, articles: articles(["b.com", "c.com"]) };
  const other = { text: "other", score: 2, articles: articles(["x.com", "y.com"]) };
  assert.deepEqual(choosePoints([other, one, same]).map(({ text }) => text), ["one", "same"]);
  assert.deepEqual(choosePoints([other, one]).map(({ text }) => text), ["one"]);
});

test("old dates count against a sentence in news, not in a text about the past", async () => {
  const point = "The Rana Plaza building near Dhaka collapsed on 24 April 2013, and more than 1,100 people were killed.";
  const about = ["Cheap clothes have a price that is not on the label.", "Cracks had been seen in the walls the day before."];
  for (const place of [0, 1, 2]) {
    const [best] = await findCandidates(about.toSpliced(place, 0, point).join(" "), false);
    assert.equal(best.sentence, point);
    assert.ok(best.period);
  }
  const inNews = await findCandidates([point, LONG].join(" "), false);
  assert.equal(inNews[0].sentence, LONG);
  assert.ok(inNews.every(({ period }) => period === null));
});

test("searches in the past take the place of other sentences", async () => {
  const sentences = Array.from({ length: 8 }, (_, index) => `Boeing fired ${index + 2},000 workers in Seattle in March 201${index}.`);
  assert.equal((await findCandidates(sentences.join(" "), false)).length, 3);
});

test("the searches stay within the limit of the privacy policy, also in two languages and for the past", async () => {
  fakeModel(sharedWords);
  const old = Array.from({ length: 8 }, (_, index) => `Boeing fired ${index + 2},000 workers in Seattle in March 2015.`).join(" ");
  // The searches for the whole text, and the limit.
  for (const [editions, whole, limit] of [[1, 3, 10], [2, 4, 16]]) {
    for (const hasHeadline of [false, true]) {
      const candidates = await findCandidates(old, hasHeadline, undefined, editions);
      const searches = candidates.reduce((sum, { period }) => sum + (period ? 2 : 1) * editions, whole + (hasHeadline ? editions : 0));
      assert.ok(candidates.length > 1 && candidates.every(({ period }) => period) && searches <= limit, `${searches} searches`);
    }
  }
});
