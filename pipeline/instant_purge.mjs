import { getDb } from '../server/db.mjs';
import fs from 'node:fs';

const channels = JSON.parse(fs.readFileSync('pipeline/all_db_channels.json', 'utf-8'));

// Bogus handles identified from the audit
const bogusHandles = new Set([
  '@bobthetrain',
  '@toppraiseandworshipsongs7',
  '@thecitydiscotheque',
  '@lucasfilm',
  '@channel1tvgh',
  '@bankingtestbook',
  '@jojotv-o8s',
  '@msmojo',
  '@simplelivingalaska',
  '@cforconcept',
  '@jawed',
  '@philipscomedy',
  '@latinhype.',
  '@interrogationcore1',
  '@magnoliclothiersltd',
  '@screamfestla',
  '@ilcorvojo4',
  '@songsandeverlastingjoy',
  '@vertical_official',
  '@timemusicchill',
  '@thevandalistshow',
  '@stevenseagaldojo1277',
  '@medistatemind',
  '@archaeologystudio',
  '@ted'
]);

const toDelete = [];
for (const ch of channels) {
  if (ch.channel_handle && bogusHandles.has(ch.channel_handle.toLowerCase().trim())) {
    toDelete.push(ch);
  }
}

console.log(`Identified ${toDelete.length} bogus channels to purge.`);
toDelete.forEach(c => console.log(`  - [${c.channel}] (${c.channel_handle}) -> ${c.video_count} videos`));

const db = getDb();
console.log('\nExecuting instant purge...');
const t0 = Date.now();

// 1. Temporarily drop the delete trigger
db.exec('DROP TRIGGER IF EXISTS trg_videos_ad;');

// 2. Delete all rows in one swift statement
db.exec('BEGIN TRANSACTION;');
const placeholders = toDelete.map(() => '?').join(',');
const stmt = db.prepare(`DELETE FROM videos WHERE channel_id IN (${placeholders})`);
const info = stmt.run(...toDelete.map(c => c.channel_id));
db.exec('COMMIT;');

console.log(`Deleted ${info.changes} spurious videos from main table in ${((Date.now() - t0)/1000).toFixed(2)}s!`);

// 3. Rebuild FTS5 table
console.log('Rebuilding FTS5 search index...');
const t1 = Date.now();
db.exec(`
  DELETE FROM videos_fts;
  INSERT INTO videos_fts(id, title, channel, description)
  SELECT id, title, channel, description FROM videos;
`);
console.log(`FTS5 index rebuilt in ${((Date.now() - t1)/1000).toFixed(2)}s!`);

// 4. Re-create the trigger using content_rowid
db.exec(`
  CREATE TRIGGER IF NOT EXISTS trg_videos_ad AFTER DELETE ON videos BEGIN
    DELETE FROM videos_fts WHERE id = old.id;
  END;
`);

const countRow = db.prepare('SELECT COUNT(*) as total FROM videos').get();
const chRow = db.prepare('SELECT COUNT(DISTINCT channel_id) as total FROM videos').get();
console.log(`\n======================================================`);
console.log(`PURGE COMPLETE! Total database: ${countRow.total.toLocaleString()} verified videos across ${chRow.total} genuine creators.`);
console.log(`======================================================`);
