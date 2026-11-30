import { getDb } from '../server/db.mjs';
import fs from 'node:fs';

const channels = JSON.parse(fs.readFileSync('pipeline/all_db_channels.json', 'utf-8'));

// Exact list of spurious channels from false title matches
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

const toDeleteChannelIds = [];
for (const ch of channels) {
  if (ch.channel_handle && bogusHandles.has(ch.channel_handle.toLowerCase().trim())) {
    toDeleteChannelIds.push({ id: ch.channel_id, name: ch.channel, handle: ch.channel_handle });
  }
}

console.log(`Found ${toDeleteChannelIds.length} bogus channels to purge.`);
toDeleteChannelIds.forEach(c => console.log(`  - ${c.name} (${c.handle})`));

const db = getDb();
console.log('\nPurging within transaction...');
const t0 = Date.now();

db.exec('BEGIN TRANSACTION;');
let deleted = 0;
const delStmt = db.prepare('DELETE FROM videos WHERE channel_id = ?');

for (const ch of toDeleteChannelIds) {
  const res = delStmt.run(ch.id);
  deleted += res.changes;
}

db.exec('COMMIT;');
console.log(`Successfully purged ${deleted} videos across ${toDeleteChannelIds.length} bogus channels in ${((Date.now() - t0)/1000).toFixed(2)}s!`);

const countRow = db.prepare('SELECT COUNT(*) as total FROM videos').get();
const chRow = db.prepare('SELECT COUNT(DISTINCT channel_id) as total FROM videos').get();
console.log(`Clean DB State: ${countRow.total} videos across ${chRow.total} verified channels.`);
