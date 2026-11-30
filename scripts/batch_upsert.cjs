const fs = require('fs');
const path = require('path');
const Database = require('C:/Users/samurai/Documents/Codex/Sundown/node_modules/better-sqlite3');
const db = new Database('d:/My Projects/heaLTUBE/data/healtube.db');

// 1. Load initial remote IDs
const raw = fs.readFileSync('d:/My Projects/heaLTUBE/existing_ids.json', 'utf8');
const existingIds = new Set(JSON.parse(raw)[0].results.map(r => r.id));

// 2. Fetch all missing from healtube ordered by quality desc
const allSorted = db.prepare(`
  SELECT id, title, channel, channel_id, channel_handle, channel_avatar,
         published, views, duration, description, category, category_slug,
         category_icon, quality, thumb
  FROM videos
  ORDER BY quality DESC
`).all();

// Filter strictly against existingIds
const missing = allSorted.filter(v => !existingIds.has(v.id));

// The first 55 are already inserted in our test run
const test55 = missing.slice(0, 55);
test55.forEach(v => existingIds.add(v.id));

const unadded = missing.slice(55);
console.log('Unadded remaining videos count:', unadded.length);

function escapeSql(val) {
  if (val === null || val === undefined) return "NULL";
  if (typeof val === "number") return String(val);
  return "'" + String(val).replace(/'/g, "''") + "'";
}

// Generate batch of count N
function generateBatchSql(count, outFile) {
  const batch = unadded.slice(0, count);
  console.log(`Generating SQL for ${batch.length} videos...`);
  const CHUNK_SIZE = 250;
  let sql = "";
  for (let i = 0; i < batch.length; i += CHUNK_SIZE) {
    const chunk = batch.slice(i, i + CHUNK_SIZE);
    const rows = chunk.map(r => {
      return `(${escapeSql(r.id)}, ${escapeSql(r.title)}, ${escapeSql(r.channel)}, ${escapeSql(r.channel_id)}, ${escapeSql(r.channel_handle)}, ${escapeSql(r.channel_avatar)}, ${escapeSql(r.published)}, ${Number(r.views) || 0}, ${Number(r.duration) || 0}, ${escapeSql(r.description)}, ${escapeSql(r.category)}, ${escapeSql(r.category_slug)}, ${escapeSql(r.category_icon)}, ${Number(r.quality) || 0}, ${escapeSql(r.thumb)})`;
    }).join(",\n");
    sql += `INSERT OR IGNORE INTO videos (id, title, channel, channel_id, channel_handle, channel_avatar, published, views, duration, description, category, category_slug, category_icon, quality, thumb) VALUES\n${rows};\n`;
  }
  fs.writeFileSync(outFile, sql, "utf8");
  console.log(`Wrote ${outFile} (${Math.round(sql.length / 1024)} KB)`);
  return batch.map(r => r.id);
}

const targetCount = parseInt(process.argv[2] || "1000", 10);
const outSqlPath = path.resolve('d:/My Projects/heaLTUBE/batch_insert.sql');
generateBatchSql(targetCount, outSqlPath);
