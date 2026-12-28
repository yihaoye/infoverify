// What green would be if a headline also supported a text that says the same and more.
// Usage (repo root): node tools/claims-eval/try-both-ways.mjs results.json...   (PROFILE=dir)
// Today a headline supports a text only when the text follows from the headline. A headline
// is short, so a text with more details never does. This also asks the other way round:
// does the headline follow from the text? No searches: it uses the headlines saved by
// run.mjs, and changes nothing in the extension. Needs Playwright.
import { readFile } from "node:fs/promises";
import { COVERED } from "../../apps/infoverify-chrome-extension/src/modules/weights.js";
import { openExtension } from "../auto-check/open-extension.mjs";

const results = (await Promise.all(process.argv.slice(2).map(async (file) => JSON.parse(await readFile(file))))).flat();

// Everything that green needs, except support.
const couldBeGreen = ({ coverage, overall }) => coverage.denyingPublishers === 0
  && coverage.publishers >= COVERED.minPublishers && overall >= COVERED.minOverall;

const { page, close } = await openExtension();
await page.evaluate(async () => (await import("../modules/local_models.js")).downloadModel("news"));
for (const row of results.filter(couldBeGreen)) {
  const titles = row.evidence.filter(({ stance }) => stance !== "irrelevant").map(({ title }) => title);
  row.following = await page.evaluate(async ({ titles, claim }) => {
    const { scorePairs } = await import("../modules/local_models.js");
    const logits = await scorePairs("stance", titles.map((title) => [claim, title]));
    return titles.map((title, index) => {
      const [entailment, neutral, contradiction] = logits[index];
      return { title, isLikeliest: entailment > Math.max(neutral, contradiction), chance: 1 / (1 + Math.exp(neutral - entailment) + Math.exp(contradiction - entailment)) };
    }).filter(({ isLikeliest }) => isLikeliest);
  }, { titles, claim: row.claim });
}
await close();

const RULES = {
  today: ({ coverage }) => coverage.supportingPublishers >= COVERED.minSupporting,
  "or 1 headline follows": (row) => RULES.today(row) || row.following.length >= 1,
  "or 1, over 50% sure": (row) => RULES.today(row) || row.following.some(({ chance }) => chance > 0.5),
  "or 2 headlines follow": (row) => RULES.today(row) || row.following.length >= 2
};
for (const form of ["short", "long"]) {
  for (const set of ["tune", "held"]) {
    for (const [name, isGreen] of Object.entries(RULES)) {
      const counts = ["true", "false", "uncertain"].map((truth) => {
        const group = results.filter((row) => row.form === form && row.set === set && row.truth === truth);
        return `${truth} ${group.filter((row) => couldBeGreen(row) && isGreen(row)).length}/${group.length}`;
      });
      console.log(`${form} ${set} ${name.padEnd(24)} green: ${counts.join(", ")}`);
    }
  }
}
for (const row of results.filter((row) => row.truth !== "true" && couldBeGreen(row) && row.following.length > 0)) {
  console.log(`wrong: ${row.id} (${row.form}): ${row.claim}\n    ${row.following.map(({ title, chance }) => `${Math.round(chance * 100)}% ${title}`).join("\n    ")}`);
}
