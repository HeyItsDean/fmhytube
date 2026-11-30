import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHANNELS_PATH = path.join(ROOT, 'pipeline', 'channels_resolved.json');
const AVATARS_OUTPUT_PATH = path.join(ROOT, 'data', 'channel_avatars.json');

const channels = JSON.parse(fs.readFileSync(CHANNELS_PATH, 'utf8'));
const channelList = Object.entries(channels);
console.log(`Starting avatar fetch for ${channelList.length} channels...`);

const avatarMap = {};
if (fs.existsSync(AVATARS_OUTPUT_PATH)) {
  try {
    Object.assign(avatarMap, JSON.parse(fs.readFileSync(AVATARS_OUTPUT_PATH, 'utf8')));
  } catch {}
}

const CONCURRENCY = 25;
let completed = 0;
let updated = 0;

async function fetchAvatar(key, c) {
  // If already fetched and valid, skip
  if (c.avatar && c.avatar.startsWith('http')) {
    if (c.channelId) avatarMap[c.channelId] = c.avatar;
    if (c.name) avatarMap[c.name] = c.avatar;
    return;
  }
  if (c.channelId && avatarMap[c.channelId]) {
    c.avatar = avatarMap[c.channelId];
    return;
  }
  if (c.name && avatarMap[c.name]) {
    c.avatar = avatarMap[c.name];
    return;
  }

  const target = c.handle ? `https://www.youtube.com/${c.handle}` : (c.channelId ? `https://www.youtube.com/channel/${c.channelId}` : null);
  if (!target) return;

  try {
    const res = await fetch(target, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return;
    const html = await res.text();
    const match = html.match(/property="og:image"\s+content="([^"]+)"/);
    if (match && match[1] && !match[1].includes('favicon') && !match[1].includes('default_avatar')) {
      const avatarUrl = match[1];
      c.avatar = avatarUrl;
      if (c.channelId) avatarMap[c.channelId] = avatarUrl;
      if (c.name) avatarMap[c.name] = avatarUrl;
      updated++;
    }
  } catch {}
}

async function runWorker(iterator) {
  for (const [key, c] of iterator) {
    await fetchAvatar(key, c);
    completed++;
    if (completed % 100 === 0 || completed === channelList.length) {
      process.stdout.write(`\rProgress: ${completed}/${channelList.length} (New avatars: ${updated})`);
    }
  }
}

function* channelIterator() {
  for (const item of channelList) {
    yield item;
  }
}

const iterator = channelIterator();
const workers = Array.from({ length: CONCURRENCY }, () => runWorker(iterator));
await Promise.all(workers);

console.log(`\nFinished! Fetched ${updated} avatars. Saving...`);
fs.writeFileSync(CHANNELS_PATH, JSON.stringify(channels, null, 2), 'utf8');
fs.writeFileSync(AVATARS_OUTPUT_PATH, JSON.stringify(avatarMap, null, 2), 'utf8');
console.log(`Saved channel_avatars.json (${Object.keys(avatarMap).length} entries).`);
