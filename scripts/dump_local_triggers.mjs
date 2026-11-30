import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";

const db = new DatabaseSync("data/healtube.db", { readOnly: true });
const rows = db.prepare("SELECT name, sql FROM sqlite_master WHERE type='trigger' ORDER BY name").all();
fs.writeFileSync("purge_shorts/fts_repair/local_triggers.json", JSON.stringify(rows, null, 2) + "\n");
console.log(`${rows.length} triggers: ${rows.map((r) => r.name).join(", ")}`);
