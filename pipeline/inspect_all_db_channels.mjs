import { getDb } from '../server/db.mjs';
import fs from 'node:fs';

const db = getDb();
const channels = db.prepare(`
  SELECT channel_id, channel, channel_handle, category, COUNT(*) as video_count, MAX(views) as max_views
  FROM videos
  GROUP BY channel_id
  ORDER BY video_count DESC
`).all();

console.log(`Total channels in DB: ${channels.length}`);

// We can flag any channel where the handle or channel name looks like commercial junk, kid songs, or irrelevant spam
const knownJunkHandles = [
  '@BobTheTrain',
  '@TopPraiseAndWorshipSongs7',
  '@TheCityDiscotheque',
  '@Lucasfilm',
  '@Channel1TVGH',
  '@BankingTestbook',
  '@Jojotv-o8s',
  '@MsMojo',
  '@SimpleLivingAlaska',
  '@cforconcept',
  '@jawed',
  '@PhilipsComedy',
  '@LatinHype.',
  '@InterrogationCore1',
  '@MagnoliClothiersLtd',
  '@TED',
  '@screamfestla',
  '@ilcorvojo4',
  '@SongsandEverlastingJoy',
  '@Vertical_Official',
  '@TimeMusicChill',
  '@TheVandalistShow',
  '@stevenseagaldojo1277',
  '@ProofOfSweat',
  '@MedistateMind',
  '@ArchaeologyStudio'
];

const flagged = [];

for (const ch of channels) {
  const isJunkHandle = knownJunkHandles.some(h => ch.channel_handle && ch.channel_handle.toLowerCase() === h.toLowerCase());
  if (isJunkHandle) {
    flagged.push({ reason: 'Known bogus handle', ...ch });
    continue;
  }
}

console.log(`Flagged ${flagged.length} obviously bogus channels.`);
for (const f of flagged) {
  console.log(`[FLAGGED] ${f.channel} (${f.channel_handle}) -> ${f.video_count} videos [${f.category}]`);
}
