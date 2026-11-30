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

const missing = allSorted.filter(v => !originalExisting.has(v.id));

console.log('Total local in healtube.db:', allSorted.length);
console.log('Original remote count in existing_ids.json:', originalExisting.size);
console.log('Total missing relative to original:', missing.length);

// Day 1 added: 12,055
// Day 2 added: 28,000
// Total previously added = 40,055
const previouslyAdded = missing.slice(0, 40055);
const previouslyAddedSet = new Set(previouslyAdded.map(v => v.id));

console.log('Previously added in Days 1 & 2:', previouslyAdded.length);

const BATCH_SIZE = 28000;
const targetToday = missing.slice(40055, 40055 + BATCH_SIZE);

console.log('Target today count:', targetToday.length);
console.log('First video quality:', targetToday[0].quality, 'title:', targetToday[0].title);
console.log('Last video quality:', targetToday[targetToday.length - 1].quality, 'title:', targetToday[targetToday.length - 1].title);

// Integrity checks
for (const v of targetToday) {
  if (originalExisting.has(v.id)) throw new Error('DUPLICATE IN ORIGINAL: ' + v.id);
  if (previouslyAddedSet.has(v.id)) throw new Error('DUPLICATE IN PREVIOUS RUNS: ' + v.id);
}
console.log('Integrity check PASSED: 0 duplicates against original or previous runs!');

function escapeSql(val) {
  if (val === null || val === undefined) return "NULL";
  if (typeof val === "number") return String(val);
  return "'" + String(val).replace(/'/g, "''") + "'";
}

// Split into 8 sub-batches of 3,500 videos
const SUB_BATCH_SIZE = 3500;
const CHUNK_SIZE = 250;
const outDir = path.resolve('d:/My Projects/heaLTUBE/batches_today_28k');
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

const files = [];
for (let b = 0; b < targetToday.length; b += SUB_BATCH_SIZE) {
  const subBatch = targetToday.slice(b, b + SUB_BATCH_SIZE);
  let sql = "";
  for (let i = 0; i < subBatch.length; i += CHUNK_SIZE) {
    const chunk = subBatch.slice(i, i + CHUNK_SIZE);
    const rows = chunk.map(r => {
      return `(${escapeSql(r.id)}, ${escapeSql(r.title)}, ${escapeSql(r.channel)}, ${escapeSql(r.channel_id)}, ${escapeSql(r.channel_handle)}, ${escapeSql(r.channel_avatar)}, ${escapeSql(r.published)}, ${Number(r.views) || 0}, ${Number(r.duration) || 0}, ${escapeSql(r.description)}, ${escapeSql(r.category)}, ${escapeSql(r.category_slug)}, ${escapeSql(r.category_icon)}, ${Number(r.quality) || 0}, ${escapeSql(r.thumb)})`;
    }).join(",\n");
    sql += `INSERT OR IGNORE INTO videos (id, title, channel, channel_id, channel_handle, channel_avatar, published, views, duration, description, category, category_slug, category_icon, quality, thumb) VALUES\n${rows};\n`;
  }
  const partNum = String(Math.floor(b / SUB_BATCH_SIZE) + 1).padStart(2, '0');
  const outFile = path.join(outDir, `part_${partNum}.sql`);
  fs.writeFileSync(outFile, sql, "utf8");
  files.push({ file: outFile, count: subBatch.length, sizeKb: Math.round(sql.length / 1024) });
}

console.log(`Generated ${files.length} SQL parts in ${outDir}:`);
files.forEach(f => console.log(`  ${path.basename(f.file)}: ${f.count} videos (${f.sizeKb} KB)`));
