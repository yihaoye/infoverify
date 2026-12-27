// How concrete a text is, and which details other publishers confirm.
import test from "node:test";
import assert from "node:assert/strict";
import { findDetails } from "../apps/infoverify-chrome-extension/src/modules/details.js";
import { confirmedDetails } from "../apps/infoverify-chrome-extension/src/modules/confirmation.js";

const EXACT = "On January 15, 2025 researchers at the University of Tartu gave 412 patients 50 mg of metformin, because sugar rose 12% compared with 2023, according to Reuters.";

test("each kind of detail is recognised", () => {
  assert.deepEqual(findDetails(EXACT), {
    named: ["University", "Tartu", "Reuters"],
    exactTime: ["January 15, 2025"],
    roughTime: ["2023"],
    where: ["University of Tartu"],
    why: ["because"],
    how: [],
    evidence: ["according to Reuters"],
    meaning: ["compared with"],
    amounts: ["412 patients", "50 mg", "12%"],
    names: ["metformin"],
    vague: []
  });
});

test("empty phrases are no details", () => {
  const { vague, ...details } = findDetails("Experts say a lot of people recently got sick. Share this before it is deleted.");
  assert.deepEqual(vague, ["Experts say", "a lot of", "recently", "Share this before"]);
  assert.deepEqual(Object.values(details).flat(), []);
});

test("a detail counts once, wherever it is and however often it is repeated", () => {
  const talk = "The morning was quiet and nobody hurried.";
  for (const text of [`${EXACT} ${talk}`, `${talk} ${EXACT}`, `${EXACT} ${EXACT}`]) assert.deepEqual(findDetails(text).amounts, findDetails(EXACT).amounts);
});

test("the numbers of a list are no amounts", () => assert.deepEqual(findDetails("1. Wash your hands\n2. Dry them").amounts, []));

test("Chinese details", () => {
  const { exactTime, amounts } = findDetails("2026年3月5日，该公司裁员3000人，营收下降12%。");
  assert.deepEqual([exactTime, amounts], [["2026年3月5日"], ["3000人", "12%"]]);
});

const confirm = (text, titles, pageUrl = "") => confirmedDetails([findDetails(text)], titles.map((title, index) => ({ title, domain: `paper${index}.com` })), pageUrl);

test("a figure is confirmed by other publishers, also when they round it", () => {
  assert.deepEqual(confirm("Boeing pays $1.66 billion.", ["Boeing to pay $1.7 billion", "Boeing agrees to $1.66bn deal", "Boeing in talks"]), [{ detail: "$1.66 billion", publishers: 2 }]);
});

test("another figure, another unit, or the page itself confirms nothing", () => {
  assert.deepEqual(confirm("Boeing pays $1.66 billion.", ["Boeing to pay $2.4 billion"]), []);
  assert.deepEqual(confirm("The storm killed 12 people.", ["Storm lasts 12 hours"]), []);
  assert.deepEqual(confirm("Boeing pays $1.66 billion.", ["Boeing to pay $1.66 billion"], "https://www.paper0.com/a"), []);
});
