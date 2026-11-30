import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { execSync } from 'node:child_process';
import { computeQuality } from '../pipeline/rescore_quality.mjs';

const ROOT = 'd:/My Projects/heaLTUBE';
const DB_PATH = path.join(ROOT, 'data', 'healtube.db');
const AVATAR_URL = 'https://yt3.googleusercontent.com/t_CsLM9JY6o3OgsLTWIjwSL3gqEhlrf6JhMFGetSVqIhlv8uB34bjCMJ0Ux2DzDj-xLpPIcToO0=s88-c-k-c0x00ffffff-no-rj';

console.log('1. Updating channel avatars...');
const avatarsPath = path.join(ROOT, 'data', 'channel_avatars.json');
const avatars = JSON.parse(fs.readFileSync(avatarsPath, 'utf8'));
avatars['UCyeWuyC3eSJgmOEyDCpZbPw'] = AVATAR_URL;
avatars['colsto'] = AVATAR_URL;
avatars['@colsto'] = AVATAR_URL;
fs.writeFileSync(avatarsPath, JSON.stringify(avatars, null, 2), 'utf8');

// Run avatar generator
execSync('node pipeline/generate_avatar_module.mjs', { cwd: ROOT, stdio: 'inherit' });

console.log('2. Preparing colsto videos...');
const rawVideos = [
  {
    id: "UytYrhYLOKI",
    title: "I discovered a sound that leaks your exact location (and it's everywhere)",
    duration: 1752,
    published: "2026-11-02T13:45:43+00:00",
    views: 5181092,
    description: "This video examines the amount of location information carried by inaudible background sounds, using the Doppler effect to locate a reference recording within ~100m, and only needing (in some cases) less 1-min of audio. Aircraft position, altitude, and velocity data were sourced from ADS-B data and filtered in Python using ICAO type-code classification for propeller vs jet engines."
  },
  {
    id: "6a7Z0I3LAnE",
    title: "I located a fan's video using thunder sounds",
    duration: 671,
    published: "2026-09-30T21:55:50+00:00",
    views: 202609,
    description: "I used my acoustic signal processing pipeline and data from the Norwegian weather API to localize a storm recording sent in by a subscriber. Lightning strike timing and position data was pulled from the Norwegian Meteorological Institute's public API to achieve ~200m spatial precision."
  },
  {
    id: "SnbkIm56TfI",
    title: "Can you geolocate a video using background thunder sounds?",
    duration: 888,
    published: "2026-08-09T14:47:21+00:00",
    views: 447532,
    description: "This video demonstrates a forensic audio geolocation methodology using background thunder sounds from a video. Lightning strike timing/position data was sourced by logging the Blitzortung socket feed. Slant distance and inverse-square attenuation modeled an acoustic curve in Python, compared against the observed audio RMS envelope."
  },
  {
    id: "nzytWZPyuEw",
    title: "I geolocated an animal abuse video using OSINT",
    duration: 1156,
    published: "2026-07-12T13:57:47+00:00",
    views: 2971479,
    description: "This video walks through a text-based semantic search methodology for narrowing a large geolocation search space in London using OS Open Roads dataset (~80k junctions), OpenStreetMap filtering, Google Street View panos, and CLIP / SigLIP visual-language models."
  },
  {
    id: "eY-W9gmwxhg",
    title: "I used OSINT to find the real One Piece ocean drop location",
    duration: 1279,
    published: "2026-06-13T21:45:24+00:00",
    views: 763287,
    description: "An OSINT case study demonstrating the methodology used to locate the One Piece ocean drop. Combines bathymetric filtering, ROV operator logistics, JAMSTEC dive history, Copernicus wind and wave data, Himawari satellite imagery, ship traffic constraints, and SAR imagery."
  },
  {
    id: "PJQWjZffJnA",
    title: "Andrew Tate challenged me to find him...",
    duration: 302,
    published: "2026-05-27T14:23:23+00:00",
    views: 916927,
    description: "A structured geolocation methodology examining how OSINT techniques can be applied to visual media through solar geometry, shadow direction, road orientation, topographic structure, mountain-profile correspondence, and satellite imagery."
  },
  {
    id: "z0pJIuynAGA",
    title: "How to locate (almost) any photo",
    duration: 655,
    published: "2026-04-17T22:01:13+00:00",
    views: 96096,
    description: "Walkthrough of a terrain fingerprinting GIS workflow used to narrow down a large search space spanning the Atlantic rainforest (~100,000+ sq mi) combining Google's Open Buildings dataset, 30m resolution elevation models, and spatial filtering."
  },
  {
    id: "BumQicEt3Tw",
    title: "No one could find where this album cover was taken...",
    duration: 256,
    published: "2025-12-31T01:54:53+00:00",
    views: 25792,
    description: "Full OSINT and geolocation breakdown finding the exact location where the album cover for We Don't Trust You by Future & Metro Boomin was photographed."
  },
  {
    id: "rkmXs_7hELg",
    title: "How I found the Primitive Technology location",
    duration: 868,
    published: "2025-12-19T14:51:42+00:00",
    views: 107050,
    description: "Step-by-step geolocation process analyzing terrain, vegetation, shadows, waterways, elevation data, and satellite imagery to pinpoint the iconic Primitive Technology filming site."
  },
  {
    id: "Pl18dVGnojk",
    title: "The internet couldn't find this house. How I did it with just 4 photos",
    duration: 264,
    published: "2025-08-16T00:00:00Z",
    views: 38805,
    description: "Walkthrough of combining public geospatial datasets, satellite imagery, solar-angle analysis, parcel geometry, and visual pattern recognition to study spatial investigations with responsible privacy boundaries."
  }
];

const enrichedVideos = rawVideos.map(v => {
  const videoObj = {
    id: v.id,
    title: v.title,
    channel: "colsto",
    channel_id: "UCyeWuyC3eSJgmOEyDCpZbPw",
    channel_handle: "@colsto",
    channel_avatar: AVATAR_URL,
    published: v.published,
    views: v.views,
    duration: v.duration,
    description: v.description,
    category: "Edutainment",
    category_slug: "edutainment",
    category_icon: "",
    thumb: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`
  };
  const quality = computeQuality(videoObj);
  videoObj.quality = quality;
  return videoObj;
});

console.log(`Computed quality scores for ${enrichedVideos.length} videos:`);
enrichedVideos.forEach(v => console.log(`  - [${v.id}] Q=${v.quality} | ${v.title}`));

console.log('3. Inserting into local healtube.db...');
const db = new DatabaseSync(DB_PATH);

const insertStmt = db.prepare(`
  INSERT OR REPLACE INTO videos (
    id, title, channel, channel_id, channel_handle, channel_avatar,
    published, views, duration, description, category, category_slug,
    category_icon, quality, thumb
  ) VALUES (
    ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
  )
`);

db.exec('BEGIN TRANSACTION;');
for (const v of enrichedVideos) {
  insertStmt.run(
    v.id, v.title, v.channel, v.channel_id, v.channel_handle, v.channel_avatar,
    v.published, v.views, v.duration, v.description, v.category, v.category_slug,
    v.category_icon, v.quality, v.thumb
  );
}
db.exec('COMMIT;');

const localCount = db.prepare('SELECT count(*) as c FROM videos WHERE channel_id = ?').get('UCyeWuyC3eSJgmOEyDCpZbPw');
console.log(`Local DB videos for colsto: ${localCount.c}`);

console.log('4. Generating SQL migration for Cloudflare D1...');
function sqlEscape(str) {
  if (str === null || str === undefined) return "''";
  return "'" + String(str).replace(/'/g, "''") + "'";
}

const sqlLines = [];
sqlLines.push('-- Ingestion of @colsto submitted by Anonymous Learner');
for (const v of enrichedVideos) {
  sqlLines.push(`INSERT OR REPLACE INTO videos (id, title, channel, channel_id, channel_handle, channel_avatar, published, views, duration, description, category, category_slug, category_icon, quality, thumb) VALUES (${sqlEscape(v.id)}, ${sqlEscape(v.title)}, ${sqlEscape(v.channel)}, ${sqlEscape(v.channel_id)}, ${sqlEscape(v.channel_handle)}, ${sqlEscape(v.channel_avatar)}, ${sqlEscape(v.published)}, ${v.views}, ${v.duration}, ${sqlEscape(v.description)}, ${sqlEscape(v.category)}, ${sqlEscape(v.category_slug)}, ${sqlEscape(v.category_icon)}, ${v.quality}, ${sqlEscape(v.thumb)});`);
}

const sqlFile = path.join(ROOT, 'batches_final', 'colsto_insert.sql');
fs.writeFileSync(sqlFile, sqlLines.join('\n'), 'utf8');
console.log(`Wrote ${sqlFile} (${sqlLines.length - 1} statements)`);

console.log('5. Rebuilding data/channels.json and data/channels.js...');
execSync('node scripts/build_channels_data.mjs', { cwd: ROOT, stdio: 'inherit' });

console.log('Done with local preparation! Ready to execute D1 SQL.');
