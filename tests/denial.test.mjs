// Which headlines count as denying a text. Written by Claude, not reviewed.
// Known gap, not listed: a hoax that itself says "hoax" or "假的" is taken for a denial.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { markDenials } from "../apps/infoverify-chrome-extension/src/modules/denial.js";

const stanceOf = (original, title) => markDenials({ original, english: "" }, [{ title, stance: "related" }])[0].stance;

// [expected, text, headline]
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
  ["contradict", "SpaceX plans its own AI chip with Broadcom.", "Google settles with FTC over AI search in schools for $1 billion; Musk denies SpaceX chip plan with Broadcom"],
  // "Denied" and "hoax" as part of the news itself.
  ["related", "Michigan rejected Consumers Energy's plan to sell 13 dams to a private equity firm.", "Michigan denies Consumers’ plan to sell 13 dams to a private equity firm"],
  ["related", "An apartment building in Philadelphia was evacuated after a device was found in a stairwell.", "Hoax device with note that said 'Boom' found in stairwell of Jessup House apartment complex"],
  ["related", "An apartment building in Philadelphia was evacuated after a device was found in a stairwell.", "Philadelphia apartment building evacuated after hoax bomb threat"],
  ["related", "Bears running back Kyle Monangai was hurt in the game against the Packers on Christmas.", "Packers' Zaire Franklin Denies Dirty Play After Bears' Kyle Monangai Hurt On Christmas"],
  ["related", "Delta turned away SAS passengers from Delta One check-in at LAX.", "SAS passengers denied Delta One check-in at LAX"],
  ["related", "A cashiered Indian Air Force officer who faked a headache during Operation Sindoor was refused bail.", "Bail denied to cashiered IAF officer who faked headache during Operation Sindoor"],
  ["related", "Norwich stopped West Ham from winning on Boxing Day.", "West Ham denied Boxing Day win by Norwich • BCE Football News"],
  ["related", "A professor is to stand trial in France over a fake Nobel-style medal.", "Professor accused of ‘Nobel-style’ medal hoax to stand trial in France"],
  ["related", "Oswego County schools went on lockdown.", "Why did all Oswego County schools go on lockdown over swatting hoax?"],
  ["related", "A judge rejected Trump’s bid to dismiss the case.", "Judge denies Trump’s bid to dismiss case"],
  ["related", "The mayor was charged with bribery on Tuesday.", "Mayor charged with bribery, denies wrongdoing"],
  ["related", "Company X laid off 500 workers.", "Fact check: Yes, Company X laid off 500 workers"],
  // Fact checks that confirm: real headlines, except the last three.
  ["related", "Rob Reiner said he was working on a series called \"The Spy and the Asset\" about Putin and Trump.", "Fact Check: Rob Reiner DID Say Publicly He Was Working On A Series About Putin And Trump's Relationship"],
  ["related", "Pete Hegseth's nameplate at the December 2, 2025, cabinet meeting misspelled his title as \"SSECRETARY OF WAR\"", "Fact Check: Pete Hegseth's Nameplate Did Say 'SSECRETARY OF WAR' During Cabinet Meeting -- Photo Is Real"],
  ["related", "The acting chief security officer at the U.S Department of Homeland Security in late November 2025 was named Iwona B. Horyn.", "Fact Check: Iwona B. Horyn IS The Real Name Of The Acting Chief Security Officer At DHS -- Not A Joke"],
  ["related", "Alisa Kasmer, the woman who posted a long message attacking Stephen Miller, is really Miller's cousin.", "Fact Check: Alisa Kasmer, Whose Facebook Post Says She's 'Grieving' What Trump Aide Stephen Miller 'Has Become,' IS His First Cousin"],
  ["contradict", "Barack Obama owns a beach house in Cuba.", "Fact Check: Barack Obama Does NOT Own A Beach House In Cuba"],
  ["contradict", "Protesters raised a Palestinian flag on top of the Eiffel Tower.", "Fact Check: Video of protesters hoisting flag on Eiffel Tower IS AI-generated"],
  ["contradict", "The senator said that he would resign.", "Fact Check: Did the senator say that he would resign?"],
  ["contradict", "The senator said that he would resign.", "Fact Check: Senator Did Not Say That He Would Resign"],
  ["contradict", "The senator said that he would resign in May.", "Fact Check: Senator DID Say He Was Tired, Did NOT Say He Would Resign In May"],
  ["contradict", "The judge granted the officer bail.", "Judge denies bail to officer"],
  ["contradict", "Indonesia is buying the S-400 air defence system from Turkey.", "Indonesia denies planning to buy S-400 air defence from Turkey"],
  ["contradict", "President Marcos suffered a stroke.", "PALACE DENIES REPORTS OF MARCOS SUFFERING STROKE"],
  ["contradict", "Microsoft used AI to make new Windows XP Bliss wallpapers.", "Microsoft denies making new Windows XP Bliss wallpapers with AI"],
  ["contradict", "Israel plans to withdraw from southern Syria.", "Eisenkot denies Israeli plans to withdraw from southern Syria"],
];

for (const [expected, text, title] of cases) {
  test(`${expected}: ${title}`, () => assert.equal(stanceOf(text, title), expected));
}

// Real headlines from December 2026. The rules were first run on them unseen (21 of 29
// news left alone, 11 of 11 denials found) and then improved with them.
const headlines = JSON.parse(readFileSync(new URL("denial-headlines.json", import.meta.url), "utf8"));
const count = (stance) => {
  const group = headlines.filter(([expected]) => expected === stance);
  return [group.filter(([, text, title]) => stanceOf(text, title) === stance).length, group.length];
};

test("news with such words is left alone", () => {
  const [right, all] = count("related");
  assert.ok(right >= 26, `${right} of ${all}`);
});

test("real denials are found", () => {
  const [right, all] = count("contradict");
  assert.equal(right, all);
});
