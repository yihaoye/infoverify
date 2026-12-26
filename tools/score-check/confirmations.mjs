// Usage (repo root): node tools/score-check/confirmations.mjs
// Which exact details of the claims in claims.json the headlines found also give. The
// second column is the same claim with every amount changed, which should lose them.
import { readFile } from "node:fs/promises";
import { confirmedDetails } from "../../apps/infoverify-chrome-extension/src/modules/confirmation.js";
import { findDetails } from "../../apps/infoverify-chrome-extension/src/modules/details.js";
import { markDenials } from "../../apps/infoverify-chrome-extension/src/modules/judgement.js";
import { stanceStats } from "../../apps/infoverify-chrome-extension/src/modules/stance.js";

// "$5 trillion" becomes "$8.5 trillion"; years stay.
const alter = (text) => findDetails(text).amounts.reduce((altered, amount) =>
  altered.replace(amount, amount.replace(/\d[\d,]*(?:\.\d+)?/, (number) => String(Math.round(Number(number.replace(/,/g, "")) * 17) / 10))), text);
const list = (confirmed) => confirmed.map(({ detail, publishers }) => `${detail} ×${publishers}`).join(", ") || "-";

const rows = [];
for (const { set, claim, items } of JSON.parse(await readFile(new URL(process.argv[2] || "claims.json", import.meta.url)))) {
  const marked = markDenials({ original: claim, english: "" }, items.map((item) => ({ ...item, stance: "related" })));
  const { corroborating, contradict } = stanceStats(marked);
  const confirm = (text) => list(confirmedDetails([findDetails(text)], corroborating, ""));
  const [confirmed, altered] = [confirm(claim), confirm(alter(claim))];
  if (confirmed !== "-" || altered !== "-") rows.push({ set, claim: claim.slice(0, 40), confirmed, altered, counted: contradict ? "no, denied" : "yes" });
}
console.table(rows);
