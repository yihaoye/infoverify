// Compares two sets of results of tools/claims-eval/run.mjs for the same claims.
// Usage: node tools/headline-index/compare.mjs google.json other.json
import { readFile } from "node:fs/promises";

const [before, after] = await Promise.all(process.argv.slice(2, 4).map(async (file) => new Map(JSON.parse(await readFile(file)).map((row) => [row.id, row]))));
const pairs = [...before.values()].filter(({ id }) => after.has(id)).map((row) => [row, after.get(row.id)])
  .filter((pair) => pair.every(({ outcome }) => outcome !== "failed"));
const MEASURES = {
  green: ({ outcome }) => outcome === "covered",
  red: ({ outcome }) => outcome === "disputed",
  "1 publisher": ({ coverage }) => coverage.publishers >= 1,
  "5 publishers": ({ coverage }) => coverage.publishers >= 5
};
for (const truth of ["true", "false"]) {
  const group = pairs.filter(([{ truth: known }]) => known === truth);
  console.log(`\n${truth}, ${group.length} claims`);
  for (const [name, holds] of Object.entries(MEASURES)) {
    const count = (test) => group.filter(([left, right]) => test(holds(left), holds(right))).length;
    console.log(`${name.padEnd(13)} ${count((left) => left)} -> ${count((_, right) => right)}  (lost ${count((left, right) => left && !right)}, gained ${count((left, right) => !left && right)})`);
  }
  const publishers = (side) => group.reduce((total, pair) => total + pair[side].coverage.publishers, 0) / group.length;
  console.log(`publishers per claim ${publishers(0).toFixed(1)} -> ${publishers(1).toFixed(1)}`);
}
