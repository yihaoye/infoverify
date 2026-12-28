// What is looked up in Wikipedia, and what is quoted. No network.
import test from "node:test";
import assert from "node:assert/strict";
import { claimToLookUp, findInWikipedia } from "../apps/infoverify-chrome-extension/src/modules/wikipedia.js";
import { fakeModel, sharedWords } from "./helpers/fake_model.mjs";
import { fakeWikipedia } from "./helpers/fake_wikipedia.mjs";

const POINT = "The Berlin Wall fell on 9 November 1989 after weeks of protest.";
const OTHER = ["It was painted by many artists.", "Parts of it are in museums today.", "Tourists buy small pieces."];

const quietly = async (work) => {
  const { error } = console;
  console.error = () => {};
  try {
    return await work();
  } finally {
    console.error = error;
  }
};

test("the closest sentence is quoted, wherever it is in the article", async () => {
  fakeModel(sharedWords);
  for (const place of [0, 1, 3]) {
    fakeWikipedia({ "Berlin Wall": ["== Fall of the Berlin Wall November 1989 weeks protest ==", ...OTHER.toSpliced(place, 0, POINT)].join("\n") });
    const { title, sentence } = await findInWikipedia("The Berlin Wall fell in November 1989 after weeks of protest.");
    assert.deepEqual([title, sentence], ["Berlin Wall", POINT]);
  }
});

test("the link opens the article at the sentence", async () => {
  fakeModel(sharedWords);
  fakeWikipedia({ "Ever Given": "The well-known ship Ever Given blocked the Suez Canal in March 2021." });
  const { url } = await findInWikipedia("The ship Ever Given blocked the Suez Canal in March 2021.");
  assert.equal(url, "https://en.wikipedia.org/wiki/Ever_Given#:~:text=The%20well%2Dknown%20ship%20Ever%20Given");
});

test("the date is left out of the search", async () => {
  fakeModel(sharedWords);
  const searches = fakeWikipedia({});
  await findInWikipedia("The Berlin Wall fell on 9 November 1989.");
  assert.deepEqual(searches, ["Berlin Wall fell"]);
});

test("nothing is quoted when no sentence is close, or Wikipedia does not answer", async () => {
  fakeModel(sharedWords);
  fakeWikipedia({ "Berlin Wall": OTHER.join(" ") });
  assert.equal(await findInWikipedia("The Berlin Wall fell in November 1989."), null);
  fakeWikipedia(429);
  assert.equal(await quietly(() => findInWikipedia("The Berlin Wall fell in November 1989.")), null);
});

test("a stopped check stops here too", async () => {
  fakeModel(sharedWords);
  fakeWikipedia({ "Berlin Wall": POINT });
  await assert.rejects(findInWikipedia(POINT, AbortSignal.abort()));
});

test("one sentence of a long text is looked up, and only in English", () => {
  const long = `${OTHER.join(" ")} ${POINT} ${OTHER.join(" ")}`;
  assert.equal(claimToLookUp(POINT, []), POINT);
  assert.equal(claimToLookUp(long, [{ text: "fact" }]), "fact");
  assert.equal(claimToLookUp(long, [{ text: "fact" }], "chosen"), "chosen");
  assert.equal(claimToLookUp(long, []), POINT);
  assert.equal(claimToLookUp("柏林墙在1989年倒塌。", []), "");
});
