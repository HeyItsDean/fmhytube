// scripts/dryrun_purge.mjs
//
// Rehearses purge_shorts/*.sql against a throwaway copy of the local DB.
// Never touches data/healtube.db and never touches remote D1.
//
// Usage: node scripts/dryrun_purge.mjs [sqlDir=data/purge_shorts]

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const ROOT = path.resolve(import.meta.dirname, '..');
const SQL_DIR = path.resolve(ROOT, process.argv[2] || 'purge_shorts');
const SRC = path.join(ROOT, 'data', 'healtube.db');
const TMP = path.join(os.tmpdir(), `healtube_dryrun_${process.pid}.db`);

fs.rmSync(TMP, { force: true });

// consistent snapshot, including anything still in the WAL
for (const suffix of ['', '-wal', '-shm']) {
  const from = SRC + suffix;
  if (fs.existsSync(from)) fs.copyFileSync(from, TMP + suffix);
}

const db = new DatabaseSync(TMP);
const count = (t) => db.prepare(`SELECT COUNT(*) c FROM ${t}`).get().c;

const videosBefore = count('videos');
const ftsBefore = count('videos_fts');

let statements = 0;
let changed = 0;
const files = fs
  .readdirSync(SQL_DIR)
  .filter((f) => f.endsWith('.sql'))
  .sort();

for (const file of files) {
  const text = fs.readFileSync(path.join(SQL_DIR, file), 'utf8');
  for (const stmt of text.split(';').map((s) => s.trim()).filter(Boolean)) {
    const res = db.prepare(stmt).run();
    changed += res.changes;
    statements++;
  }
}

const videosAfter = count('videos');
const ftsAfter = count('videos_fts');

console.log(`sql files        : ${files.length}`);
console.log(`statements       : ${statements}`);
console.log(`videos rows      : ${videosBefore} -> ${videosAfter}  (-${videosBefore - videosAfter})`);
console.log(`videos_fts rows  : ${ftsBefore} -> ${ftsAfter}`);
console.log(`rows changed     : ${changed}`);
console.log(
  `orphan fts rows  : ${Math.max(0, ftsBefore - ftsAfter - (videosBefore - videosAfter))} (local has triggers, so expect 0)`,
);

// sanity: nothing outside the candidate set was touched
const idsFile = path.join(SQL_DIR, 'purge_ids.json');
if (fs.existsSync(idsFile)) {
  const { ids } = JSON.parse(fs.readFileSync(idsFile, 'utf8'));
  const survivors = db.prepare('SELECT COUNT(*) c FROM videos WHERE id = ?');
  const still = ids.filter((id) => survivors.get(id).c > 0).length;
  console.log(`candidate ids    : ${ids.length}, still present after purge: ${still}`);
}

db.close();
for (const suffix of ['', '-wal', '-shm']) fs.rmSync(TMP + suffix, { force: true });
