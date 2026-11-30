const fs = require('fs');
const Database = require('C:/Users/samurai/Documents/Codex/Sundown/node_modules/better-sqlite3');
const db = new Database('d:/My Projects/heaLTUBE/data/healtube.db');

const raw = fs.readFileSync('d:/My Projects/heaLTUBE/existing_ids.json', 'utf8');
const existingIds = new Set(JSON.parse(raw)[0].results.map(r => r.id));
console.log('Existing IDs in remote D1:', existingIds.size);

const localVideos = db.prepare('SELECT id, channel FROM videos').all();
console.log('Total local videos:', localVideos.length);

const missingVideos = localVideos.filter(v => !existingIds.has(v.id));
console.log('Missing videos that need to be added:', missingVideos.length);

const missingChannels = new Set(missingVideos.map(v => v.channel));
console.log('New channels in missing videos:', missingChannels.size);
