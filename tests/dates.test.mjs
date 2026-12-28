// Which dates are read, and when a text is about the past.
import test from "node:test";
import assert from "node:assert/strict";
import { findDates, hasNews, pastPeriod, recentDay, searchLimit, withoutDates } from "../apps/infoverify-chrome-extension/src/modules/dates.js";

const NOW = Date.UTC(2026, 11, 27);
const limitOf = (text) => {
  const period = pastPeriod(text, NOW);
  return period && searchLimit(period);
};

test("a date is read in its usual forms", () => {
  for (const text of ["on 15 April 2019", "on Monday, April 15, 2019", "on the 15th of April 2019", "on 2019-04-15", "on 4/15/2019", "2019年4月15日"]) {
    assert.deepEqual(findDates(text).map(({ start, exactness }) => [start, exactness]), [[Date.UTC(2019, 3, 15), 2]], text);
  }
  assert.equal(findDates("in Sept. 2008")[0].exactness, 1);
  assert.equal(findDates("the 2008 crisis")[0].exactness, 0);
});

test("a number that is no date is none", () => {
  for (const text of ["2000 workers", "the 1990s", "2019-13-45", "in 2,010 cities"]) assert.deepEqual(findDates(text), [], text);
});

test("a year that something is compared with is not when it happened", () => {
  for (const text of ["the worst since 2009", "more than in 2019", "自2009年以来最高"]) assert.equal(limitOf(text), null, text);
});

test("the search covers the time and the days after it", () => {
  assert.equal(limitOf("It burned on 15 April 2019."), "after:2019-04-13 before:2019-04-23");
  assert.equal(limitOf("It failed in September 2008."), "after:2008-08-30 before:2008-10-08");
  assert.equal(limitOf("They won in 2016."), "after:2015-12-30 before:2017-01-08");
});

test("the most exact date counts, wherever it is", () => {
  const [year, day] = ["It opened in 1967.", "It collapsed on 14 August 2018."];
  assert.equal(limitOf(`${year} ${day}`), limitOf(`${day} ${year}`));
  assert.equal(limitOf(`${year} ${day}`), "after:2018-08-12 before:2018-08-22");
});

test("news is not about the past", () => {
  for (const text of ["It closed on Monday. It opened in 2011.", "It opened in 2011 and will close.", "It opened in 2011 and closed on 20 December 2026.", "工厂昨天关闭，它建于2011年。"]) {
    assert.equal(limitOf(text), null, text);
  }
});

test("there is no news online from long ago", () => {
  assert.equal(hasNews(pastPeriod("It erupted in August 1883.")), false);
  assert.equal(hasNews(pastPeriod("It exploded on 26 April 1986.")), true);
  assert.equal(hasNews(null), false);
});

test("a recent day is only taken when it is the only one", () => {
  assert.equal(recentDay("on 20 December 2026", NOW), Date.UTC(2026, 11, 20));
  assert.equal(recentDay("on 20 December and 2026-12-01, 2026-12-20", NOW), null);
  assert.equal(recentDay("on 20 December 2016", NOW), null);
});

test("dates are taken out of a search", () => {
  assert.equal(withoutDates("A fire in Paris on 15 April 2019 destroyed the spire."), "A fire in Paris on destroyed the spire.");
});
