const fs = require('fs');
const Database = require('C:/Users/samurai/Documents/Codex/Sundown/node_modules/better-sqlite3');
const db = new Database('d:/My Projects/heaLTUBE/data/healtube.db');

const raw = fs.readFileSync('d:/My Projects/heaLTUBE/existing_ids.json', 'utf8');
const existingIds = new Set(JSON.parse(raw)[0].results.map(r => r.id));

// Fetch top quality missing videos that are 100% NOT in existingIds
const allMissing = db.prepare(`
  SELECT id, title, channel, channel_id, channel_handle, channel_avatar,
         published, views, duration, description, category, category_slug,
         category_icon, quality, thumb
  FROM videos
  ORDER BY quality DESC
`).all().filter(v => !existingIds.has(v.id));

console.log('Total verified missing videos available:', allMissing.length);

function escapeSql(val) {
  if (val === null || val === undefined) return "NULL";
  if (typeof val === "number") return String(val);
  return "'" + String(val).replace(/'/g, "''") + "'";
}

// Generate test batch of 55 videos
const test55 = allMissing.slice(0, 55);
const outPath = "d:/My Projects/heaLTUBE/seed_test_55.sql";

const values = test55.map((r) => {
  return `(${escapeSql(r.id)}, ${escapeSql(r.title)}, ${escapeSql(r.channel)}, ${escapeSql(r.channel_id)}, ${escapeSql(r.channel_handle)}, ${escapeSql(r.channel_avatar)}, ${escapeSql(r.published)}, ${Number(r.views) || 0}, ${Number(r.duration) || 0}, ${escapeSql(r.description)}, ${escapeSql(r.category)}, ${escapeSql(r.category_slug)}, ${escapeSql(r.category_icon)}, ${Number(r.quality) || 0}, ${escapeSql(r.thumb)})`;
}).join(",\n");

const sql = `INSERT OR IGNORE INTO videos (id, title, channel, channel_id, channel_handle, channel_avatar, published, views, duration, description, category, category_slug, category_icon, quality, thumb) VALUES\n${values};\n`;

fs.writeFileSync(outPath, sql, "utf8");
console.log('Wrote 55 brand new videos to', outPath);
console.log('Sample channels in this 55 batch:', Array.from(new Set(test55.map(v => v.channel))).slice(0, 5));
