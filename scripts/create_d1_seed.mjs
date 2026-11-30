import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

const db = new DatabaseSync("d:/My Projects/heaLTUBE/data/healtube.db");

// We select top 12,000 videos by quality and recency, balanced across channels
const limit = 12000;
console.log(`Selecting top ${limit} videos from healtube.db...`);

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
  WHERE ch_rank <= 25
  ORDER BY quality DESC
  LIMIT ?
`).all(limit);

console.log(`Fetched ${rows.length} videos.`);

function escapeSql(val) {
  if (val === null || val === undefined) return "NULL";
  if (typeof val === "number") return String(val);
  return "'" + String(val).replace(/'/g, "''") + "'";
}

const outPath = "d:/My Projects/heaLTUBE/d1_seed.sql";
const stream = fs.createWriteStream(outPath, { encoding: "utf8" });

const BATCH_SIZE = 100;
for (let i = 0; i < rows.length; i += BATCH_SIZE) {
  const batch = rows.slice(i, i + BATCH_SIZE);
  const values = batch.map((r) => {
    return `(${escapeSql(r.id)}, ${escapeSql(r.title)}, ${escapeSql(r.channel)}, ${escapeSql(r.channel_id)}, ${escapeSql(r.channel_handle)}, ${escapeSql(r.channel_avatar)}, ${escapeSql(r.published)}, ${Number(r.views) || 0}, ${Number(r.duration) || 0}, ${escapeSql(r.description)}, ${escapeSql(r.category)}, ${escapeSql(r.category_slug)}, ${escapeSql(r.category_icon)}, ${Number(r.quality) || 0}, ${escapeSql(r.thumb)})`;
  }).join(",\n");

  stream.write(`INSERT OR IGNORE INTO videos (id, title, channel, channel_id, channel_handle, channel_avatar, published, views, duration, description, category, category_slug, category_icon, quality, thumb) VALUES\n${values};\n`);
}

stream.end();

console.log(`Wrote SQL seed to ${outPath}`);
