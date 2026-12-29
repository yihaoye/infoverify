// Which sentences of a long text are searched, and which one is checked. The
// model is replaced by one that finds every sentence equally likely to be the news.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { canFindPoint, choosePoints, findCandidates } from "../apps/infoverify-chrome-extension/src/modules/statement.js";
import { longPosts } from "./helpers/data.mjs";
import { fakeModel } from "./helpers/fake_model.mjs";

beforeEach(() => fakeModel(() => [0]));

const LONG = "Tyson Foods announced on Monday that it is closing a beef plant in Nebraska, and the town says that more than three thousand people will lose their jobs.";

const FREENET = ["诞生于 1999 年的 Freenet 是世界第一个去中心化的网络。", "少数公司控制着绝大部分的互联网服务和基础设施。", "Freenet 本周发布了 1.0 版本。", "这些公司拥有巨大的权力，但基本上不需要承担任何责任。", "它们能审查内容，将用户驱逐出服务之外。", "二十年前的硬盘只有几百兆。"];

test("only long English and Chinese texts have a point to look for", async () => {
  assert.equal(await canFindPoint(LONG, "en"), true);
  assert.equal(await canFindPoint(LONG, "unknown"), true);
  assert.equal(await canFindPoint(LONG, "de"), false);
  assert.equal(await canFindPoint(FREENET.join(""), "zh"), true);
  assert.equal(await canFindPoint(FREENET[2], "zh"), false);
  assert.equal(await canFindPoint("Tyson closes a plant.", "en"), false);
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

test("what a Chinese text keeps coming back to is searched, wherever it is, in at most four searches", async () => {
  const [origin, , release, ...others] = FREENET;
  for (const place of [0, 2, 4]) {
    const candidates = await findCandidates([origin, ...others].toSpliced(place, 0, release).join(""), false);
    assert.ok(candidates.length <= 4);
    assert.ok(candidates.slice(0, 2).some(({ text }) => text === release), candidates.map(({ text }) => text).join("\n"));
  }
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
