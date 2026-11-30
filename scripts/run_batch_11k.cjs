const fs = require('fs');
const path = require('path');
const Database = require('C:/Users/samurai/Documents/Codex/Sundown/node_modules/better-sqlite3');
const db = new Database('d:/My Projects/heaLTUBE/data/healtube.db');

const raw = fs.readFileSync('d:/My Projects/heaLTUBE/existing_ids.json', 'utf8');
const originalExisting = new Set(JSON.parse(raw)[0].results.map(r => r.id));

const allSorted = db.prepare(`
  SELECT id, title, channel, channel_id, channel_handle, channel_avatar,
         published, views, duration, description, category, category_slug,
         category_icon, quality, thumb
  FROM videos
  ORDER BY quality DESC
`).all();

// Filter all videos not in the original 77,196
const missing = allSorted.filter(v => !originalExisting.has(v.id));

// The first 55 and next 1,000 have been added today
const alreadyAddedToday = missing.slice(0, 1055);
const addedTodayIds = new Set(alreadyAddedToday.map(v => v.id));

// Slice the next 11,000
const BATCH_SIZE = 11000;
const targetBatch = missing.slice(1055, 1055 + BATCH_SIZE);

console.log('Original remote count: 77,196');
console.log('Added today so far: 1,055');
console.log('Target batch size:', targetBatch.length);

// Integrity checks
for (const v of targetBatch) {
  if (originalExisting.has(v.id)) throw new Error('DUPLICATE IN ORIGINAL: ' + v.id);
  if (addedTodayIds.has(v.id)) throw new Error('DUPLICATE IN TODAY RUN: ' + v.id);
}
console.log('Integrity check PASSED: 0 duplicates.');

function escapeSql(val) {
  if (val === null || val === undefined) return "NULL";
  if (typeof val === "number") return String(val);
  return "'" + String(val).replace(/'/g, "''") + "'";
}

const CHUNK_SIZE = 250;
let sql = "";
for (let i = 0; i < targetBatch.length; i += CHUNK_SIZE) {
  const chunk = targetBatch.slice(i, i + CHUNK_SIZE);
  const rows = chunk.map(r => {
    return `(${escapeSql(r.id)}, ${escapeSql(r.title)}, ${escapeSql(r.channel)}, ${escapeSql(r.channel_id)}, ${escapeSql(r.channel_handle)}, ${escapeSql(r.channel_avatar)}, ${escapeSql(r.published)}, ${Number(r.views) || 0}, ${Number(r.duration) || 0}, ${escapeSql(r.description)}, ${escapeSql(r.category)}, ${escapeSql(r.category_slug)}, ${escapeSql(r.category_icon)}, ${Number(r.quality) || 0}, ${escapeSql(r.thumb)})`;
  }).join(",\n");
  sql += `INSERT OR IGNORE INTO videos (id, title, channel, channel_id, channel_handle, channel_avatar, published, views, duration, description, category, category_slug, category_icon, quality, thumb) VALUES\n${rows};\n`;
}

const outFile = path.resolve('d:/My Projects/heaLTUBE/d1_batch_11k.sql');
fs.writeFileSync(outFile, sql, "utf8");
console.log(`Generated ${outFile} (${(sql.length / (1024 * 1024)).toFixed(2)} MB)`);
