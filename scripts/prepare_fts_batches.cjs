const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const dbPath = path.resolve('d:/My Projects/heaLTUBE/data/healtube.db');
const outDir = path.resolve('d:/My Projects/heaLTUBE/batches_fts');

if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true });
}

console.log('Loading videos from local database:', dbPath);
const db = new DatabaseSync(dbPath);
const rows = db.prepare('SELECT id, title, channel FROM videos ORDER BY quality DESC').all();
console.log(`Found ${rows.length} total videos.`);

function escapeSql(val) {
  if (val === null || val === undefined) return "''";
  return "'" + String(val).replace(/'/g, "''") + "'";
}

function writeBatchFile(batchRows, filePath) {
  const CHUNK_SIZE = 250;
  let sql = "";
  for (let i = 0; i < batchRows.length; i += CHUNK_SIZE) {
    const chunk = batchRows.slice(i, i + CHUNK_SIZE);
    const values = chunk.map(r => `(${escapeSql(r.id)}, ${escapeSql(r.title)}, ${escapeSql(r.channel)})`).join(',\n');
    sql += `INSERT INTO videos_fts(id, title, channel) VALUES\n${values};\n`;
  }
  fs.writeFileSync(filePath, sql, 'utf8');
}

// Day 1: Rows 0 to 90,000 (90,000 writes, staying under the 100k daily write limit)
// Day 2: Rows 90,000 to 184,803 (94,803 writes)
const day1Rows = rows.slice(0, 90000);
const day2Rows = rows.slice(90000);

const PART_SIZE = 5000; // ~420 KB per file, well within Cloudflare 1MB D1 payload limit

console.log(`\nGenerating Day 1 batches (Total: ${day1Rows.length} rows, 5,000/part)...`);
const day1Parts = Math.ceil(day1Rows.length / PART_SIZE);
for (let p = 0; p < day1Parts; p++) {
  const partNum = String(p + 1).padStart(2, '0');
  const partRows = day1Rows.slice(p * PART_SIZE, (p + 1) * PART_SIZE);
  const file = path.join(outDir, `day1_part_${partNum}.sql`);
  writeBatchFile(partRows, file);
}
console.log(`✓ Generated ${day1Parts} Day 1 part files.`);

console.log(`\nGenerating Day 2 batches (Total: ${day2Rows.length} rows, 5,000/part)...`);
const day2Parts = Math.ceil(day2Rows.length / PART_SIZE);
for (let p = 0; p < day2Parts; p++) {
  const partNum = String(p + 1).padStart(2, '0');
  const partRows = day2Rows.slice(p * PART_SIZE, (p + 1) * PART_SIZE);
  const file = path.join(outDir, `day2_part_${partNum}.sql`);
  writeBatchFile(partRows, file);
}
console.log(`✓ Generated ${day2Parts} Day 2 part files.`);
console.log('\nAll FTS batch files ready in:', outDir);
