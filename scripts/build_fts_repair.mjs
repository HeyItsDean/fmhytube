import fs from "node:fs";

const OUT = "purge_shorts/fts_repair";

// Remote schema is: fts5(id UNINDEXED, title, channel)  -- NO description column.
const FTS_COLS = ["id", "title", "channel"];

const readResults = (file) => {
  const raw = JSON.parse(fs.readFileSync(`${OUT}/${file}`, "utf8"));
  return raw.flatMap((page) => page.results ?? []);
};

const q = (s) => `'${String(s ?? "").replace(/'/g, "''")}'`;

// ---- orphans -> 3 sequential rowid chunks -------------------------------
const rowids = readResults("orphans_raw.json").map((r) => r.rowid);
const per = Math.ceil(rowids.length / 3);
rowids.forEach((_, i) => {
  if (i % per !== 0) return;
  const chunk = rowids.slice(i, i + per);
  const n = i / per + 1;
  fs.writeFileSync(
    `${OUT}/chunk_0${n}.sql`,
    `DELETE FROM videos_fts WHERE rowid IN (${chunk.join(",")});\n`
  );
});

// ---- missing videos -> INSERT into videos_fts (remote columns only) -----
const missing = readResults("missing_raw.json");
const values = missing
  .map((v) => `  (${FTS_COLS.map((c) => q(v[c])).join(", ")})`)
  .join(",\n");
fs.writeFileSync(
  `${OUT}/insert_10.sql`,
  `INSERT INTO videos_fts(${FTS_COLS.join(", ")}) VALUES\n${values};\n`
);
console.log(`insert_10.sql: ${missing.length} rows, columns [${FTS_COLS.join(", ")}]`);

// ---- triggers matching the remote column set ----------------------------
const cols = FTS_COLS.join(", ");
const newCols = FTS_COLS.map((c) => `new.${c}`).join(", ");
const updatedCols = FTS_COLS.filter((c) => c !== "id").join(", ");

fs.writeFileSync(
  `${OUT}/triggers.sql`,
  `CREATE TRIGGER IF NOT EXISTS trg_videos_ai AFTER INSERT ON videos BEGIN
  INSERT INTO videos_fts(${cols}) VALUES (${newCols});
END;

CREATE TRIGGER IF NOT EXISTS trg_videos_ad AFTER DELETE ON videos BEGIN
  DELETE FROM videos_fts WHERE id = old.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_videos_au AFTER UPDATE OF ${updatedCols} ON videos BEGIN
  DELETE FROM videos_fts WHERE id = old.id;
  INSERT INTO videos_fts(${cols}) VALUES (${newCols});
END;
`
);
console.log(`triggers.sql: 3 triggers, UPDATE OF ${updatedCols}`);
