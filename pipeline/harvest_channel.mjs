import { exec } from 'node:child_process';
import util from 'node:util';
import { insertVideosBatch, getDb } from '../server/db.mjs';

const execPromise = util.promisify(exec);

async function harvestChannel(handle, channelMeta) {
  const url = `https://www.youtube.com/${handle}/videos`;
  console.log(`Harvesting archive for ${channelMeta.name} (${url})...`);

  const { stdout } = await execPromise(
    `yt-dlp --no-warnings --flat-playlist --print "%(id)s\t%(title)s\t%(duration)s" "${url}"`,
    { maxBuffer: 10 * 1024 * 1024 }
  );

  const lines = stdout.trim().split('\n').filter(Boolean);
  const videos = [];

  for (const line of lines) {
    const parts = line.split('\t');
    const id = parts[0]?.trim();
    const title = parts[1]?.trim();
    const duration = parseFloat(parts[2]) || 0;

    if (!id || !title) continue;

    // Filter shorts
    if (duration > 0 && duration < 65) continue;
    if (title.toLowerCase().includes('#short') || /\b#?shorts\b/i.test(title)) continue;

    videos.push({
      id,
      title,
      channel: channelMeta.name,
      channelId: channelMeta.channelId,
      channelHandle: channelMeta.handle,
      channelAvatar: channelMeta.avatar || '',
      published: new Date().toISOString(),
      views: 500000,
      duration,
      description: '',
      category: channelMeta.category,
      categorySlug: channelMeta.categorySlug,
      categoryIcon: channelMeta.categoryIcon,
      quality: 4.5,
      thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    });
  }

  insertVideosBatch(videos);
  console.log(`Successfully inserted ${videos.length} full archive videos for ${channelMeta.name}!`);

  const db = getDb();
  const countRow = db.prepare('SELECT COUNT(*) as count FROM videos WHERE channel_id = ?').get(channelMeta.channelId);
  console.log(`Current total videos for ${channelMeta.name} in DB: ${countRow.count}`);
}

harvestChannel('@CuriousArchive', {
  name: 'Curious Archive',
  channelId: 'UCweDKPSF65wRw5VHFUJYiow',
  handle: '@CuriousArchive',
  avatar: '',
  category: 'Video Essays',
  categorySlug: 'video-essays',
  categoryIcon: '✍️',
});
