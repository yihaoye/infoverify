// Usage (repo root): node tools/score-check/details.mjs
// Prints how concrete each claim in claims.json is and why. Then puts small talk
// before, around and after it, and repeats it: none of that may move the score by more
// than the points for "who" and "what".
import { readFile } from "node:fs/promises";
import { findFacts } from "../../apps/infoverify-chrome-extension/src/modules/facts.js";
import { buildDeterministicRuleScores } from "../../apps/infoverify-chrome-extension/src/modules/scoring.js";

const read = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url)));
const { filler } = await read("../fact-eval/no-facts.json");
const explain = (text) => {
  const { scores, details } = buildDeterministicRuleScores(findFacts({ original: text }), [], null);
  return { score: Math.round(scores.detail_richness * 100), parts: details.detail_richness };
};

for (const { set, claim } of await read("claims.json")) {
  const talk = (/\p{Script=Han}/u.test(claim) ? [...filler.dev.zh, ...filler.test.zh] : [...filler.dev.en, ...filler.test.en]).join(" ");
  const { score, parts } = explain(claim);
  const variants = [`${claim} ${talk}`, `${talk} ${claim} ${talk}`, `${talk} ${claim}`, `${claim} ${claim} ${claim}`].map((text) => explain(text).score);
  const moved = variants.some((other) => Math.abs(other - score) > 6);
  console.log(`${String(score).padStart(3)}  ${set}: ${claim.slice(0, 80)}${moved ? `\n     MOVED by small talk: ${variants}` : ""}`);
  console.log(`     ${parts.filter(({ points }) => points).map(({ id, points, items }) => `${id} ${points}${items.length ? ` (${items.join(", ")})` : ""}`).join("; ")}`);
}
