import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";

const db = new DatabaseSync("d:/My Projects/heaLTUBE/data/healtube.db");

// We want to export 75,000 videos starting from offset 12000
const TOTAL_TO_EXPORT = 75000;
const START_OFFSET = 12000;
const CHUNK_SIZE = 25000;

console.log(`Querying ${TOTAL_TO_EXPORT} videos starting at offset ${START_OFFSET}...`);

const rows = db.prepare(`
  WITH ranked AS (
    SELECT *,
           ROW_NUMBER() OVER (PARTITION BY channel_id ORDER BY quality DESC, published DESC) as ch_rank
    FROM videos
  )
  SELECT id, title, channel, channel_id, channel_handle, channel_avatar,
         published, views, duration, description, category, category_slug,
         category_icon, quality, thumb
  FROM ranked
  ORDER BY quality DESC
  LIMIT ? OFFSET ?
`).all(TOTAL_TO_EXPORT, START_OFFSET);

console.log(`Fetched ${rows.length} videos.`);

function escapeSql(val) {
  if (val === null || val === undefined) return "NULL";
  if (typeof val === "number") return String(val);
  return "'" + String(val).replace(/'/g, "''") + "'";
}

const BATCH_SIZE = 100;

for (let chunkIdx = 0; chunkIdx < Math.ceil(rows.length / CHUNK_SIZE); chunkIdx++) {
  const chunkRows = rows.slice(chunkIdx * CHUNK_SIZE, (chunkIdx + 1) * CHUNK_SIZE);
  const outPath = `d:/My Projects/heaLTUBE/d1_seed_part${chunkIdx + 1}.sql`;
  const stream = fs.createWriteStream(outPath, { encoding: "utf8" });

  for (let i = 0; i < chunkRows.length; i += BATCH_SIZE) {
    const batch = chunkRows.slice(i, i + BATCH_SIZE);
    const values = batch.map((r) => {
      return `(${escapeSql(r.id)}, ${escapeSql(r.title)}, ${escapeSql(r.channel)}, ${escapeSql(r.channel_id)}, ${escapeSql(r.channel_handle)}, ${escapeSql(r.channel_avatar)}, ${escapeSql(r.published)}, ${Number(r.views) || 0}, ${Number(r.duration) || 0}, ${escapeSql(r.description)}, ${escapeSql(r.category)}, ${escapeSql(r.category_slug)}, ${escapeSql(r.category_icon)}, ${Number(r.quality) || 0}, ${escapeSql(r.thumb)})`;
    }).join(",\n");

    stream.write(`INSERT OR IGNORE INTO videos (id, title, channel, channel_id, channel_handle, channel_avatar, published, views, duration, description, category, category_slug, category_icon, quality, thumb) VALUES\n${values};\n`);
  }

  stream.end();
  console.log(`Saved part ${chunkIdx + 1} with ${chunkRows.length} videos to ${outPath}`);
}
