import { getDb } from '../server/db.mjs';
import fs from 'node:fs';

const db = getDb();
const channels = db.prepare(`
  SELECT channel_id, channel, channel_handle, category, COUNT(*) as video_count, MAX(views) as max_views
  FROM videos
  GROUP BY channel_id
  ORDER BY video_count DESC
`).all();

fs.writeFileSync('pipeline/all_db_channels.json', JSON.stringify(channels, null, 2));
console.log(`Exported ${channels.length} channels to pipeline/all_db_channels.json`);
