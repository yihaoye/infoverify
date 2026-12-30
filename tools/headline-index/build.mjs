// Collects headlines from the GDELT Article List into a database, for archive.mjs.
// Usage: node tools/headline-index/build.mjs headlines.db raw-dir rated|all 2026-12-17 2026-12-30
//   rated: only websites in the extension's site ratings. raw-dir keeps the downloads.
import { DatabaseSync } from "node:sqlite";
import { readDays } from "./gal.mjs";

const [file, raw, sites, first, last = first] = process.argv.slice(2);
const database = new DatabaseSync(file);
database.exec("PRAGMA journal_mode = OFF; CREATE TABLE headlines (title, url, date)");
const insert = database.prepare("INSERT INTO headlines VALUES (?, ?, ?)");
for await (const { day, headlines } of readDays({ raw, first, last, onlyRated: sites === "rated" })) {
  database.exec("BEGIN");
  for (const { title, url, date } of headlines) insert.run(title, url, date);
  database.exec("COMMIT");
  console.log(`${day}: ${headlines.length} headlines`);
}
