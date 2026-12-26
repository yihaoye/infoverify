// Long texts in which the rules find no fact, with the point at the start, in the
// middle and at the end of small talk. Counts how often the point is searched for and
// compared with headlines, next to simply taking the start of the text.
//   node tools/fact-eval/run-no-facts.mjs [searches.json]
// With a file name it also writes the searches, to try them on Google News.
import { readFileSync, writeFileSync } from "node:fs";
import { findFacts, focusOnFacts, tellingParts } from "../../apps/infoverify-chrome-extension/src/modules/facts.js";
import { englishQueries } from "../../apps/infoverify-chrome-extension/src/modules/keywords.js";

const { filler, cases } = JSON.parse(readFileSync(new URL("no-facts.json", import.meta.url), "utf8"));
const place = (position, point, small) => ({
  start: [point, ...small, ...small],
  middle: [...small, point, ...small],
  end: [...small, ...small, point]
})[position];

const totals = new Map();
const searches = [];
for (const { set, lang, claim, key, point } of cases) {
  const [space, stop] = lang === "zh" ? ["", "。"] : [" ", "."];
  for (const position of ["start", "middle", "end"]) {
    const text = place(position, point + stop, filler[set][lang]).join(space);
    // Without a translator, as when Chrome has not downloaded the language.
    const { facts } = findFacts({ original: text, language: lang });
    if (facts?.length > 0) continue;
    // Long enough for the limit of 600 characters to matter.
    const small = filler[set][lang];
    const long = place(position, point + stop, Array(5).fill(small).flat()).join(space);
    const queries = lang === "en"
      ? { before: englishQueries(text, []), after: englishQueries(text, [{ text: tellingParts(text, Infinity, 1)[0] }]) }
      : { before: [text.slice(0, 40)], after: tellingParts(text, 40, 2, { brief: true }) };
    const row = totals.get(`${set} ${position}`) || { texts: 0, "first search, before": 0, "first search, after": 0, "compared, before": 0, "compared, after": 0 };
    row.texts += 1;
    row["first search, before"] += queries.before[0].includes(key);
    row["first search, after"] += queries.after[0].includes(key);
    row["compared, before"] += long.slice(0, 600).includes(key);
    row["compared, after"] += focusOnFacts(long, facts).includes(key);
    totals.set(`${set} ${position}`, row);
    if (!queries.after[0].includes(key)) console.log("missed:", position, claim, queries.after);
    searches.push({ id: `${set}-${lang}-${claim.slice(0, 14)}-${position}`, lang, facts: [claim], q: queries });
  }
}
console.table(Object.fromEntries(totals));
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(searches));
