import { getDb } from '../server/db.mjs';

const db = getDb();
console.log('Sanitizing categories in DB to strip all emojis...');

// Regex covering all emoji ranges, modifiers, zero-width joiners, and variation selectors
const emojiRegex = /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{200D}\u{FE0E}\u{FE0F}]/gu;

const rows = db.prepare('SELECT DISTINCT category, category_slug FROM videos').all();

db.exec('DROP TRIGGER IF EXISTS trg_videos_au;');

db.exec('BEGIN TRANSACTION');
const updateStmt = db.prepare("UPDATE videos SET category = ?, category_icon = '' WHERE category_slug = ?");
for (const r of rows) {
  const cleanCat = (r.category || '').replace(emojiRegex, '').replace(/\s+/g, ' ').trim();
  updateStmt.run(cleanCat, r.category_slug);
}
db.exec('COMMIT');

db.exec(`
  CREATE TRIGGER IF NOT EXISTS trg_videos_au AFTER UPDATE OF title, channel, description ON videos BEGIN
    DELETE FROM videos_fts WHERE id = old.id;
    INSERT INTO videos_fts(id, title, channel, description)
    VALUES (new.id, new.title, new.channel, new.description);
  END;
`);

console.log('Categories sanitized. Testing top categories:');
const check = db.prepare('SELECT DISTINCT category, category_slug FROM videos LIMIT 15').all();
console.log(check);
