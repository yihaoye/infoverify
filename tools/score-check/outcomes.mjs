// How often each colour is right, for the limits in COVERED (weights.js).
//   node tools/score-check/outcomes.mjs
// outcomes.json holds 30 false and 24 true claims with what a live check found for them
// on 2026-12-27, with the headlines compared. The claims and their labels are by
// Claude and were not reviewed. Coverage changes, so a new run gives other numbers.
import { readFileSync } from "node:fs";
import { outcomeOf } from "../../apps/infoverify-chrome-extension/src/modules/outcome.js";
import { COVERED } from "../../apps/infoverify-chrome-extension/src/modules/weights.js";

const claims = JSON.parse(readFileSync(new URL("outcomes.json", import.meta.url), "utf8"));
const COLORS = { covered: "green", disputed: "red", unclear: "grey", unconfirmed: "grey", mixed: "grey" };

function colorOf({ overall, publishers, supports, denials }) {
  return COLORS[outcomeOf({ coverage: { filtered: true, publishers, supportingPublishers: supports, denyingPublishers: denials }, overall_score: overall })];
}

for (const isTrue of [true, false]) {
  const group = claims.filter((claim) => claim.true === isTrue);
  const count = (color) => group.filter((claim) => colorOf(claim) === color).length;
  console.log(`${isTrue ? "true " : "false"} (${group.length}): green ${count("green")}, red ${count("red")}, grey ${count("grey")}`);
}
console.log("\nfalse but green:", claims.filter((claim) => !claim.true && colorOf(claim) === "green").map(({ text }) => text));
console.log("true but red:", claims.filter((claim) => claim.true && colorOf(claim) === "red").map(({ text }) => text));

console.log("\nOther limits (claims with support and without a denial): green of the true / of the false");
for (const minPublishers of [2, 3, 4, 5, 6, 7]) {
  const cells = [0, 0.45, 0.5, 0.55].map((minOverall) => {
    const green = claims.filter(({ denials, supports, publishers, overall }) => denials === 0 && supports >= COVERED.minSupporting && publishers >= minPublishers && overall >= minOverall);
    const isUsed = minPublishers === COVERED.minPublishers && minOverall === COVERED.minOverall;
    return `score ${minOverall}: ${green.filter((claim) => claim.true).length} / ${green.filter((claim) => !claim.true).length}${isUsed ? " (used)" : ""}`;
  });
  console.log(`${minPublishers} publishers  ${cells.join("   ")}`);
}
