// Whether a headline gives a number that the text does not.
import test from "node:test";
import assert from "node:assert/strict";
import { addsFigure } from "../apps/infoverify-chrome-extension/src/modules/figures.js";

const same = [
  ["Floods kill 115 in Kinshasa, 12 missing", "The toll rises to 115 people killed and 12 others are missing."],
  ["Five killed in crash", "At least 5 people are killed after a truck hits a tree."],
  ["Twenty-one die in fire", "21 people died in the fire."],
  ["Firm sold for $1.7bn", "The firm was sold for $1.66 billion."],
  ["Boy, 12, wins", "A 12-year-old boy wins."],
  ["70,000 gallons seized", "The navy seized 70000 gallons of diesel."],
  ["World Cup 2026: city wins bid", "The city wins its bid."],
  ["G20 leaders meet as COVID-19 returns", "Leaders meet again."]
];
const other = [
  ["Landslides kill at least 17", "Landslides kill at least 170 people."],
  ["Two killed in Tel Aviv", "At least 12 people are killed in Tel Aviv."],
  ["Firm sold for $1.7 million", "The firm was sold for $1.7 billion."],
  ["Ex-officer gets 18-month sentence", "A former officer is sentenced to 18 years in prison."],
  ["台风致3万人撤离", "台风致30万人撤离"]
];

for (const [headline, text] of same) test(`nothing new: ${headline}`, () => assert.equal(addsFigure(headline, text), false));
for (const [headline, text] of other) test(`another number: ${headline}`, () => assert.equal(addsFigure(headline, text), true));
