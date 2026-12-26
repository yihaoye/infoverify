// Usage (repo root): node tools/score-check/denials.mjs
// Checks which headlines count as denying a text. News about a denial must not be marked
// down by headlines that report the same denial; a hoax must be. Written by Claude.
// Known gap, not listed: a hoax that itself says "hoax" or "假的" is taken for a denial.
import { markDenials } from "../../apps/infoverify-chrome-extension/src/modules/judgement.js";

const cases = [
  // Reports of a denial.
  ["related", "A seller offered what he called the records of 40 million Northbank customers on a dark web forum for $900. Northbank said on Tuesday that it had checked the sample and that the data was fake. No customer accounts were affected, a spokesperson added.", "Northbank denies leak of 40 million customer records"],
  ["related", "A video of the mayor announcing her resignation spread on social media this weekend. Her office told reporters that the clip was fabricated with AI and that she remains in office until the election next spring.", "No, the mayor did not resign: claim is false"],
  ["related", "一名卖家在暗网出售某银行 2.3 亿条客户数据，标价 780 美元。银行首席科技官告诉记者，已核实，全部是假数据。银行同日发布声明称，网传信息与真实客户信息不符。", "银行否认客户信息泄露"],
  ["related", "The company denied that it plans to close the plant.", "Company denies plant closure"],
  // Claims that such headlines contradict.
  ["contradict", "Northbank leaked the records of 40 million customers.", "Northbank denies leak of 40 million customer records"],
  ["contradict", "The Moon landing was fake.", "Moon landing conspiracy theories, debunked"],
  ["contradict", "I have looked at the photos for years and I am sure of it now: the Moon landing was fake. The shadows are wrong, the flag moves, and nobody has gone back since. Wake up and share this before it gets deleted.", "Fact check: Moon landing conspiracy theories, debunked"],
  ["contradict", "Vaccines cause autism.", "There is no link between vaccines and autism, studies show"],
  // A digest that denies something else.
  ["related", "Google agreed to pay $1 billion to settle a complaint over AI search in schools.", "Google settles with FTC over AI search in schools for $1 billion; Musk denies SpaceX chip plan"],
  ["contradict", "SpaceX plans its own AI chip with Broadcom.", "Google settles with FTC over AI search in schools for $1 billion; Musk denies SpaceX chip plan with Broadcom"]
];

let wrong = 0;
for (const [expected, original, title] of cases) {
  const [{ stance }] = markDenials({ original, english: "" }, [{ title, stance: "related" }]);
  if (stance !== expected) wrong += 1;
  console.log(stance === expected ? "ok   " : "WRONG", stance.padEnd(10), title);
}
console.log(`${cases.length - wrong}/${cases.length} as expected`);
process.exitCode = wrong > 0 ? 1 : 0;
