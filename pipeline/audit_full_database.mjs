import fs from 'node:fs';
import { getDb } from '../server/db.mjs';

const channels = JSON.parse(fs.readFileSync('pipeline/all_db_channels.json', 'utf-8'));
const sheets = JSON.parse(fs.readFileSync('pipeline/channels_by_category.json', 'utf-8'));
const nebulaVerified = JSON.parse(fs.readFileSync('pipeline/nebula_verified.json', 'utf-8'));
const nebulaAll = JSON.parse(fs.readFileSync('pipeline/nebula_all_channels.json', 'utf-8'));

// Build list of valid creator names
const validNames = new Set();
for (const [cat, names] of Object.entries(sheets)) {
  names.forEach(n => validNames.add(n.toLowerCase().trim()));
}
nebulaVerified.forEach(n => {
  const name = n.title || n.name || '';
  if (name) validNames.add(name.toLowerCase().trim());
});

// In nebulaAll, filter out entries that are obviously show titles rather than creator channels
const nebulaShowsBlacklist = new Set([
  'apple talk', 'apple-talk',
  'that time when', 'thattimewhen',
  'fighting for the vote', 'fightingforthevote',
  'the prince', 'theprince',
  'the editorial', 'theeditorial',
  'the big rissue', 'trussissues',
  'foam party', 'foamparty',
  'better elevation', 'betterelevation',
  'the wonder of it all',
  'working titles', 'workingtitles',
  'e.d.i.t.h. — the framing of tony stark', 'edith',
  'submerged', 'submerge',
  'creators interrogate', 'creatorsinterrogate',
  'philip simon damico',
  'the vandalist', 'thomas percy kim', 'thomaspercykim',
  'ghost towns', 'ghosttowns',
  'it’s not rocket science', 'katiestewart',
  'slashr', 'amirmoini',
  'dex', 'dracula\'s ex-girlfriend',
  'day pass', 'daypass',
  'dinner plan', 'dinnerplan',
  'abolish everything!', 'abolish',
  '1 minute body', 'minutebody',
  'a hill to die on', 'ahilltodieon',
  '#proofofsweat',
  'what to follow: usa', 'wtf',
  'wendover — alaska’s silent summer', 'alaskassilentsummer',
  'the layover', 'thelayover',
  'the friday chillout',
  'sole collector'
]);

// Find all channels to remove
const toRemove = [];

for (const ch of channels) {
  const normTitle = (ch.channel || '').toLowerCase().trim();
  const normHandle = (ch.channel_handle || '').toLowerCase().trim();

  let isBlacklisted = false;
  for (const b of nebulaShowsBlacklist) {
    if (normTitle.includes(b) || normHandle.includes(b)) {
      isBlacklisted = true;
      break;
    }
  }

  // Suspicious handles
  if (
    normHandle === '@bobthetrain' ||
    normHandle === '@toppraiseandworshipsongs7' ||
    normHandle === '@thecitydiscotheque' ||
    normHandle === '@lucasfilm' ||
    normHandle === '@channel1tvgh' ||
    normHandle === '@bankingtestbook' ||
    normHandle === '@jojotv-o8s' ||
    normHandle === '@msmojo' ||
    normHandle === '@simplelivingalaska' ||
    normHandle === '@cforconcept' ||
    normHandle === '@jawed' ||
    normHandle === '@philipscomedy' ||
    normHandle === '@latinhype.' ||
    normHandle === '@interrogationcore1' ||
    normHandle === '@magnoliclothiersltd' ||
    normHandle === '@screamfestla' ||
    normHandle === '@ilcorvojo4' ||
    normHandle === '@songsandeverlastingjoy' ||
    normHandle === '@vertical_official' ||
    normHandle === '@timemusicchill' ||
    normHandle === '@thevandalistshow' ||
    normHandle === '@stevenseagaldojo1277' ||
    normHandle === '@medistatemind' ||
    normHandle === '@archaeologystudio' ||
    normHandle === '@ted'
  ) {
    isBlacklisted = true;
  }

  if (isBlacklisted) {
    toRemove.push(ch);
  }
}

console.log(`Found ${toRemove.length} invalid/mismatched channels to remove:`);
for (const r of toRemove) {
  console.log(` - ${r.channel} (${r.channel_handle}): ${r.video_count} videos`);
}

const db = getDb();
let totalDeletedVideos = 0;

for (const r of toRemove) {
  const res = db.prepare('DELETE FROM videos WHERE channel_id = ?').run(r.channel_id);
  totalDeletedVideos += res.changes;
}

console.log(`\nSuccessfully deleted ${totalDeletedVideos} spurious videos across ${toRemove.length} channels from DB!`);

const countRow = db.prepare('SELECT COUNT(*) as total FROM videos').get();
const chRow = db.prepare('SELECT COUNT(DISTINCT channel_id) as total FROM videos').get();
console.log(`Clean DB state: ${countRow.total} verified videos across ${chRow.total} verified channels.`);
