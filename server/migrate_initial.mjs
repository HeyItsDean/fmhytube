import fs from 'node:fs';
import { insertVideosBatch, getStats, getCategories } from './db.mjs';

function migrate() {
  console.log('Migrating data/videos.js into SQLite database data/healtube.db...');
  const text = fs.readFileSync('data/videos.js', 'utf-8');
  const jsonStr = text.replace(/^\/\/[^\n]*\n/, '').replace('window.KEPT_DATA = ', '').replace(/;\s*$/, '');
  const data = JSON.parse(jsonStr);

  console.log(`Loaded ${data.videos.length} videos from data/videos.js`);
  insertVideosBatch(data.videos);

  const stats = getStats();
  console.log('Migration complete!');
  console.log(`Total videos in DB: ${stats.videoCount}`);
  console.log(`Total channels in DB: ${stats.channelCount}`);

  const categories = getCategories();
  console.log(`Total categories in DB: ${categories.length}`);
}

migrate();
