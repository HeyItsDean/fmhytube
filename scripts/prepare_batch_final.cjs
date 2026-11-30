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
console.log('Original remote in existing_ids.json:', originalExisting.size);
console.log('Total missing relative to original:', missing.length);

// Days 1-4 added = 96,055
const targetFinal = missing.slice(96055);
console.log('Target final batch count:', targetFinal.length);

function escapeSql(val) {
  if (val === null || val === undefined) return "NULL";
  if (typeof val === "number") return String(val);
  return "'" + String(val).replace(/'/g, "''") + "'";
}

// Split into 4 parts, using CHUNK_SIZE = 50 to guarantee every statement is well below D1's 100KB statement limit
const SUB_BATCH_SIZE = 3000;
const CHUNK_SIZE = 50;
const outDir = path.resolve('d:/My Projects/heaLTUBE/batches_final');
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

const files = [];
for (let b = 0; b < targetFinal.length; b += SUB_BATCH_SIZE) {
  const subBatch = targetFinal.slice(b, b + SUB_BATCH_SIZE);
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
