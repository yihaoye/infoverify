// Tables for the results of run.mjs. Usage: node tools/claims-eval/report.mjs results.json...
// "today" is what a right-click shows; "2 deny" counts as red only what two publishers
// deny, as automatic checks already do.
import { readFile } from "node:fs/promises";

const COLORS = { covered: "green", disputed: "red", failed: "failed" };
const RULES = {
  today: ({ outcome }) => COLORS[outcome] ?? "grey",
  "2 deny": ({ outcome, coverage }) => outcome === "disputed" && coverage.denyingPublishers < 2 ? "grey" : COLORS[outcome] ?? "grey"
};

// 95% range of a share (Wilson).
function range(count, total) {
  const z = 1.96, share = count / total, below = 1 + z * z / total;
  const middle = (share + z * z / (2 * total)) / below;
  const half = z * Math.sqrt(share * (1 - share) / total + z * z / (4 * total * total)) / below;
  return `${Math.round(100 * Math.max(0, middle - half))}-${Math.round(100 * (middle + half))}%`;
}

const results = (await Promise.all(process.argv.slice(2).map(async (file) => JSON.parse(await readFile(file))))).flat();
const unique = (key) => [...new Set(results.map((row) => row[key]))];

for (const [name, colorOf] of Object.entries(RULES)) {
  console.log(`\n## ${name}`);
  const show = (label, rows) => {
    const searched = rows.filter((row) => colorOf(row) !== "failed");
    if (searched.length === 0) return;
    const [green, red] = ["green", "red"].map((color) => searched.filter((row) => colorOf(row) === color).length);
    const failed = rows.length - searched.length;
    console.log(`${label.padEnd(34)} n=${String(searched.length).padEnd(4)} green ${green} (${range(green, searched.length)}), red ${red} (${range(red, searched.length)}), grey ${searched.length - green - red}${failed ? `, failed ${failed}` : ""}`);
  };
  for (const form of unique("form")) {
    const rows = results.filter((row) => row.form === form);
    for (const truth of unique("truth")) {
      const group = rows.filter((row) => row.truth === truth);
      show(`${form} ${truth}`, group);
      for (const set of ["tune", "held", "check"]) show(`  set ${set}`, group.filter((row) => row.set === set));
      for (const source of unique("source")) show(`  ${source}`, group.filter((row) => row.source === source));
    }
  }
}

console.log("\n## Not as hoped");
for (const row of results) {
  const color = RULES.today(row);
  if (color === "green" ? row.truth === "true" : color !== "red" || row.truth === "false") continue;
  const wanted = color === "green" ? "support" : "contradict";
  console.log(`${color} ${row.id} (${row.form}, ${row.coverage.publishers} publishers, ${row.coverage.supportingPublishers} support, ${row.coverage.denyingPublishers} deny): ${row.claim}`);
  for (const { title } of row.evidence.filter(({ stance }) => stance === wanted).slice(0, 4)) console.log(`    ${title}`);
}
