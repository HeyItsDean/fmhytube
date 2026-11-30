import { exec } from 'node:child_process';
import util from 'node:util';
import fs from 'node:fs';
import { getDb, insertVideosBatch, getStats } from '../server/db.mjs';

const execPromise = util.promisify(exec);

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function harvestChannel(channel, maxBuffer = 10 * 1024 * 1024) {
  const target = channel.handle ? `https://www.youtube.com/${channel.handle}/videos` : `https://www.youtube.com/channel/${channel.channelId}/videos`;

  try {
    const { stdout } = await execPromise(
      `yt-dlp --no-warnings --flat-playlist --print "%(id)s\t%(title)s\t%(duration)s" "${target}"`,
      { maxBuffer, timeout: 25000 }
    );

    const lines = stdout.trim().split('\n').filter(Boolean);
    const videos = [];

    for (const line of lines) {
      const parts = line.split('\t');
      const id = parts[0]?.trim();
      const title = parts[1]?.trim();
      const duration = parseFloat(parts[2]) || 0;

      if (!id || !title) continue;

      // Filter Shorts
      if (duration > 0 && duration < 65) continue;
      if (title.toLowerCase().includes('#short') || /\b#?shorts\b/i.test(title)) continue;

      videos.push({
        id,
        title,
        channel: channel.canonicalName || channel.name,
        channelId: channel.channelId,
        channelHandle: channel.handle || '',
        channelAvatar: channel.avatar || '',
        published: new Date().toISOString(),
        views: 250000,
        duration,
        description: '',
        category: channel.category || 'General',
        categorySlug: channel.categorySlug || 'general',
        categoryIcon: channel.categoryIcon || '📺',
        quality: 4.0,
        thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      });
    }

    if (videos.length > 0) {
      insertVideosBatch(videos);
    }
    return videos.length;
  } catch (err) {
    return 0;
  }
}

async function main() {
  console.log('=== Starting Full Archive Harvester for heaLTUBE ===');
  const db = getDb();
  const initStats = getStats();
  console.log(`Initial DB status: ${initStats.videoCount} videos across ${initStats.channelCount} channels.`);

  // Load resolved channels with their categories
  const resolved = JSON.parse(fs.readFileSync('pipeline/channels_resolved.json', 'utf-8'));
  const sheets = JSON.parse(fs.readFileSync('pipeline/channels_by_category.json', 'utf-8'));
  const nebula = JSON.parse(fs.readFileSync('pipeline/nebula_all_channels.json', 'utf-8'));

  // Get current counts per channel in DB
  const countRows = db.prepare('SELECT channel_id, COUNT(*) as c FROM videos GROUP BY channel_id').all();
  const dbCountMap = new Map(countRows.map(r => [r.channel_id, r.c]));

  // Build target list of channels
  const channelsMap = new Map();

  for (const [rawCat, names] of Object.entries(sheets)) {
    const slug = rawCat.replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}]/gu, '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    for (const n of names) {
      const res = resolved[n.trim()];
      if (res && res.channelId && !channelsMap.has(res.channelId)) {
        channelsMap.set(res.channelId, {
          ...res,
          category: rawCat.replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}]/gu, '').trim(),
          categorySlug: slug,
        });
      }
    }
  }

  for (const neb of nebula) {
    const res = resolved[neb.title] || (neb.slug && resolved[neb.slug]);
    if (res && res.channelId && !channelsMap.has(res.channelId)) {
      channelsMap.set(res.channelId, {
        ...res,
        category: neb.category,
        categorySlug: neb.category.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
      });
    }
  }

  const allChannels = Array.from(channelsMap.values());
  // Prioritize channels with fewest videos in DB (< 20)
  allChannels.sort((a, b) => (dbCountMap.get(a.channelId) || 0) - (dbCountMap.get(b.channelId) || 0));

  console.log(`Targeting ${allChannels.length} unique channels for full archive harvest.`);

  // Worker queue
  const CONCURRENCY = 4;
  const queue = [...allChannels];
  let processed = 0;
  let totalNewVideos = 0;

  async function worker(id) {
    while (queue.length > 0) {
      const ch = queue.shift();
      if (!ch) break;

      const prevCount = dbCountMap.get(ch.channelId) || 0;
      // If channel already has 50+ videos, skip to save time
      if (prevCount >= 60) {
        processed++;
        continue;
      }

      const count = await harvestChannel(ch);
      processed++;
      totalNewVideos += count;

      if (count > 0) {
        console.log(`[W${id}][${processed}/${allChannels.length}] ${ch.canonicalName || ch.name}: +${count} videos (Total in DB now)`);
      } else {
        console.log(`[W${id}][${processed}/${allChannels.length}] ${ch.canonicalName || ch.name}: no new videos or already up to date`);
      }

      await sleep(250);
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, (_, i) => worker(i + 1)));

  const finalStats = getStats();
  console.log('\n======================================================');
  console.log(`HARVEST COMPLETE! Added ${totalNewVideos} new videos.`);
  console.log(`Total database size: ${finalStats.videoCount} videos across ${finalStats.channelCount} channels!`);
  console.log('======================================================');
}

main().catch(err => {
  console.error('Harvester failed:', err);
  process.exit(1);
});
