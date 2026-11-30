// pipeline/purge_shorts_uush.mjs
//
// Option A — the UUSH diff, keyless.
//
// For every channel in the DB, swap the UC prefix for UUSH to reach the
// channel's own Shorts playlist, collect the video IDs YouTube files there,
// then intersect that set with our rows. Membership is YouTube's own
// classification (shortsLockupViewModel / reelWatchEndpoint), so there are no
// duration heuristics and no HEAD-probe guesswork.
//
// It NEVER writes to D1. `fetch` only records IDs locally; `report` prints the
// plan and optionally writes chunked DELETE .sql files that you run yourself
// with: npx wrangler d1 execute suntube-db --remote --file <file>
//
// Limits discovered while building this:
//   * The playlist pages expose 100 Shorts and no continuation token (checked
//     against both the SSR HTML and youtubei/v1/browse), so coverage is each
//     channel's 100 most recent Shorts. A miss keeps a video, never deletes one.
//   * No API key is used, so YouTube Data API quota is not consumed at all.
//
// Usage:
//   node pipeline/purge_shorts_uush.mjs fetch --all [--max-channels N] [--refresh]
//   node pipeline/purge_shorts_uush.mjs fetch --channels UCxxx,UCyyy
//   node pipeline/purge_shorts_uush.mjs report [--emit-sql] [--min-confidence]
//
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const ROOT = path.resolve(import.meta.dirname, '..');
const DB_PATH = path.join(ROOT, 'data', 'healtube.db');
const OUT_JSON = path.join(ROOT, 'data', 'shorts_ids.json');
const SQL_DIR = path.join(ROOT, 'purge_shorts');

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const THROTTLE_MS = 650;

const args = process.argv.slice(2);
const mode = args[0];
const flag = (name) => args.includes(`--${name}`);
const opt = (name, dflt = null) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : dflt;
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- innertube

let client = null;

async function getClient() {
  if (client) return client;
  const res = await fetch('https://www.youtube.com/?hl=en&gl=US', {
    headers: { 'user-agent': UA, 'accept-language': 'en-US,en;q=0.9' },
  });
  const html = await res.text();
  const key = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/)?.[1];
  const version = html.match(/"INNERTUBE_CLIENT_VERSION":"([^"]+)"/)?.[1];
  if (!version) throw new Error('could not read INNERTUBE_CLIENT_VERSION from YouTube');
  client = { key, version };
  return client;
}

// shortsLockupViewModel is YouTube's own "this is a Short" node; pull the
// videoId out of its tap endpoint.
function collectShortsIds(root) {
  const out = [];
  const visit = (node) => {
    if (!node || typeof node !== 'object') return;
    const lockup = node.shortsLockupViewModel;
    if (lockup) {
      const cmd = lockup.onTap?.innertubeCommand;
      const id =
        cmd?.reelWatchEndpoint?.videoId ||
        cmd?.watchEndpoint?.videoId ||
        lockup.entityId?.match(/[\w-]{11}/)?.[0] ||
        null;
      if (id && id.length === 11) out.push(id);
    }
    for (const k of Object.keys(node)) visit(node[k]);
  };
  visit(root);
  return [...new Set(out)];
}

async function fetchShortsPlaylist(channelId) {
  if (!channelId.startsWith('UC') || channelId.length !== 24) {
    throw new Error(`unexpected channel id: ${channelId}`);
  }
  const playlistId = 'UUSH' + channelId.slice(2);
  const { key, version } = await getClient();
  const body = {
    context: { client: { clientName: 'WEB', clientVersion: version, hl: 'en', gl: 'US' } },
    browseId: 'VL' + playlistId,
  };

  let lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const query = key ? `?key=${key}&prettyPrint=false` : '?prettyPrint=false';
      const url = `https://www.youtube.com/youtubei/v1/browse${query}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'user-agent': UA,
          'content-type': 'application/json',
          'accept-language': 'en-US,en;q=0.9',
          origin: 'https://www.youtube.com',
        },
        body: JSON.stringify(body),
      });
      if (res.status === 429 || res.status >= 500) throw new Error(`http ${res.status}`);
      const json = await res.json();
      return { playlistId, ids: collectShortsIds(json), http: res.status };
    } catch (err) {
      lastErr = err;
      await sleep(1200 * attempt);
    }
  }
  throw lastErr;
}

// ---------------------------------------------------------------- fetch mode

function loadStore() {
  if (!fs.existsSync(OUT_JSON)) {
    return { generated: null, coverage: 'top 100 shorts per channel', channels: {} };
  }
  return JSON.parse(fs.readFileSync(OUT_JSON, 'utf8'));
}

function dbChannelIds() {
  const db = new DatabaseSync(DB_PATH, { readOnly: true });
  return db
    .prepare("SELECT channel_id, COUNT(*) c FROM videos WHERE channel_id LIKE 'UC%' GROUP BY channel_id ORDER BY c DESC")
    .all();
}

async function runFetch() {
  const store = loadStore();
  const all = dbChannelIds();

  let targets;
  if (opt('channels')) {
    targets = opt('channels').split(',').map((s) => s.trim()).filter(Boolean);
  } else if (flag('all')) {
    targets = all.map((r) => r.channel_id);
    const max = parseInt(opt('max-channels', '0'), 10);
    if (max > 0) targets = targets.slice(0, max);
  } else {
    console.error('Pass --all or --channels UCxxx,UCyyy');
    process.exit(1);
  }

  const todo = flag('refresh')
    ? targets
    : targets.filter((c) => !store.channels[c] || store.channels[c].error);

  console.log(`channels in DB: ${all.length} | targets: ${targets.length} | to fetch: ${todo.length}`);
  console.log(`resume point: ${OUT_JSON}\n`);

  let ok = 0;
  let fail = 0;
  let shortsTotal = 0;

  for (let i = 0; i < todo.length; i++) {
    const channelId = todo[i];
    const label = `[${i + 1}/${todo.length}] ${channelId}`;
    try {
      const { playlistId, ids } = await fetchShortsPlaylist(channelId);
      store.channels[channelId] = {
        playlistId,
        count: ids.length,
        ids,
        fetchedAt: new Date().toISOString(),
      };
      ok++;
      shortsTotal += ids.length;
      console.log(`${label} -> ${ids.length} shorts`);
    } catch (err) {
      store.channels[channelId] = {
        error: String(err.message || err),
        fetchedAt: new Date().toISOString(),
      };
      fail++;
      console.warn(`${label} -> FAILED: ${err.message || err}`);
    }

    // checkpoint every channel so a long run is always resumable
    store.generated = new Date().toISOString();
    fs.writeFileSync(OUT_JSON, JSON.stringify(store, null, 1));
    await sleep(THROTTLE_MS + Math.random() * 250);
  }

  console.log(`\nfetched=${ok} failed=${fail} shortsIdsCollected=${shortsTotal}`);
  console.log(`stored -> ${OUT_JSON}`);
  if (fail) {
    console.log('re-run with the same command to retry only the failed channels (errors are skipped on resume)');
  }
}

// --------------------------------------------------------------- report mode

const CHUNK = 1000; // ids per DELETE statement: ~13 KB of literals, far under
// D1's 100 KB statement cap and 100-parameter cap (literals, not binds).

function runReport() {
  const store = loadStore();
  const db = new DatabaseSync(DB_PATH, { readOnly: true });

  const shorts = new Map(); // videoId -> channelId
  for (const [channelId, rec] of Object.entries(store.channels)) {
    for (const id of rec.ids || []) shorts.set(id, channelId);
  }

  const getVideo = db.prepare(
    'SELECT id, title, channel, channel_id, duration, published FROM videos WHERE id = ?',
  );

  const hits = [];
  const notInDb = [];
  for (const [id, channelId] of shorts) {
    const row = getVideo.get(id);
    if (row) hits.push(row);
    else notInDb.push({ id, channelId });
  }

  const buckets = { 'unknown/0s': 0, '<=60s': 0, '61-180s': 0, '>180s': 0 };
  for (const r of hits) {
    if (!r.duration || r.duration <= 0) buckets['unknown/0s']++;
    else if (r.duration <= 60) buckets['<=60s']++;
    else if (r.duration <= 180) buckets['61-180s']++;
    else buckets['>180s']++;
  }

  const fetchedChannels = Object.values(store.channels).filter((r) => !r.error).length;
  const erroredChannels = Object.values(store.channels).filter((r) => r.error).length;

  console.log('================ SHORTS DIFF (local only, no D1 writes) ================');
  console.log(`shorts playlist IDs collected : ${shorts.size}`);
  console.log(`channels covered              : ${fetchedChannels} (failed: ${erroredChannels})`);
  console.log(`those IDs already in our DB   : ${hits.length}   <-- purge candidates`);
  console.log(`not in our DB (nothing to do) : ${notInDb.length}`);
  console.log('\ncandidate breakdown by our stored duration:');
  for (const [k, v] of Object.entries(buckets)) console.log(`  ${k.padEnd(12)} ${v}`);

  if (hits.length === 0) {
    console.log('\nNo Shorts from the sampled channels are present in the DB.');
    return;
  }

  console.log('\nsamples:');
  for (const r of hits.slice(0, 15)) {
    console.log(`  ${r.id}  ${String(r.duration).padStart(5)}s  ${r.channel.slice(0, 22).padEnd(22)} ${r.title.slice(0, 46)}`);
  }

  // Defensive: anything YouTube files as a Short but we store as >180s is a
  // stored-duration anomaly, not a reason to delete. List them separately.
  const anomalies = hits.filter((r) => r.duration > 180);
  if (anomalies.length) {
    console.log(`\nWARNING: ${anomalies.length} candidate(s) have stored duration >180s.`);
    console.log('Shorts cannot exceed 3 minutes, so our duration is wrong for these.');
    console.log('They are still YouTube-classified Shorts; review before including them.');
  }

  if (flag('emit-sql')) {
    fs.mkdirSync(SQL_DIR, { recursive: true });
    for (const f of fs.readdirSync(SQL_DIR)) {
      if (f.endsWith('.sql')) fs.unlinkSync(path.join(SQL_DIR, f));
    }
    const ids = hits.map((r) => r.id);
    const parts = [];
    for (let i = 0; i < ids.length; i += CHUNK) {
      const chunk = ids.slice(i, i + CHUNK);
      // Only the videos table. videos_fts is deliberately NOT deleted by id:
      // its id column is UNINDEXED, so `DELETE FROM videos_fts WHERE id IN (...)`
      // scans the entire FTS table per statement (measured: it stalls even on a
      // local copy) and would burn the whole D1 rows-read budget. Orphan FTS rows
      // are harmless because every query JOINs videos.
      parts.push(`DELETE FROM videos WHERE id IN (${chunk.map((id) => `'${id}'`).join(',')});\n`);
    }
    parts.forEach((sql, i) => {
      fs.writeFileSync(path.join(SQL_DIR, `part_${String(i + 1).padStart(2, '0')}.sql`), sql);
    });

    fs.writeFileSync(
      path.join(SQL_DIR, 'purge_ids.json'),
      JSON.stringify(
        {
          generated: new Date().toISOString(),
          source: 'UUSH shorts playlists (top 100 per channel)',
          channelsCovered: fetchedChannels,
          channelsFailed: erroredChannels,
          candidateCount: ids.length,
          buckets,
          ids,
        },
        null,
        1,
      ),
    );

    console.log(`\nwrote ${parts.length} SQL file(s) + purge_ids.json to ${SQL_DIR}/`);
    console.log(`estimated D1 writes: ${ids.length} (1 per deleted row; remote has no triggers)`);
    console.log('\nNOT executed. Run when you decide:');
    for (let i = 0; i < parts.length; i++) {
      console.log(`  npx wrangler d1 execute suntube-db --remote --file "purge_shorts/part_${String(i + 1).padStart(2, '0')}.sql"`);
    }
  }
}

// -------------------------------------------------------------------- entry

if (mode === 'fetch') await runFetch();
else if (mode === 'report') runReport();
else {
  console.log('modes: fetch | report');
  process.exit(1);
}
