import { getDb } from '../server/db.mjs';

const TIER1_CREATORS = new Set([
  // Academic institutions & OpenCourseWare
  'mit opencourseware', 'harvard cs50', 'stanford', 'yale', 'oxford', 'cambridge',
  'royal institution', 'smithsonian', 'nasa', 'max planck', 'khan academy',
  'pbs space time', 'pbs origins', 'pbs', 'bbc', 'dw documentary', 'timeline - world history documentaries',
  
  // Magnum Opus & Monographic Essayists
  'fall of civilizations', '3blue1brown', 'stand-up maths', 'computerphile', 'numberphile',
  'historia civilis', 'dan carlin', 'kings and generals', 'epic history tv', 'history time',
  'drachinifel', 'tasting history with max miller', 'welch labs', 'ben eater', 'statquest with josh starmer',
  'medlife crisis', 'branch education', 'animagraffs', 'quanta magazine', 'lex fridman',
  'huberman lab', 'healthyramergg', 'philosophy tube', 'exurb1a', 'caspianreport', 'perun',
  'sabine hossenfelder', 'curious archive', 'lemmino', 'ahoy', 'defunctland', 'bobby broccoli',
  'summoning salt', 'jon bois', 'polyphonic', 'wendover productions', 'real engineering',
  'technology connections', 'veritasium', 'smarter everyday', 'kurzgesagt', 'nilered'
]);

// Tier 3: Casual / Broad Infotainment / Gaming / Skits
const TIER3_CREATORS = new Set([
  'crash course', 'crashcourse', 'scishow', 'ted-ed', 'life noggin', 'today i found out',
  'watchmojo', 'rtgame', 'wirtual', 'wirtualtv', 'alpharad', 'darkviperau', 'killtony',
  'almostfridaytv', 'caddicarus', 'videogamedunkey', 'penguinz0', 'moistcr1tikal',
  'daily dose of internet', 'mrballen', 'chad chad', 'drew gooden', 'danny gonzalez',
  'kurtis conner', 'jarvis johnson', 'the act man', 'asmongold tv', 'ludwig'
]);

function getTierMultiplier(channelName, channelHandle, category) {
  const normName = (channelName || '').toLowerCase().trim();
  const normHandle = (channelHandle || '').toLowerCase().trim().replace(/^@/, '');
  const normCat = (category || '').toLowerCase();

  // Tier 1 checks
  for (const t1 of TIER1_CREATORS) {
    if (normName.includes(t1) || normHandle.includes(t1.replace(/\s+/g, ''))) {
      return 1.35;
    }
  }

  if (/university|college|institute|academy|symposium|laboratory|\bmit\b|\boxford\b|\bcambridge\b/i.test(normName)) {
    return 1.35;
  }

  // Tier 3 checks
  for (const t3 of TIER3_CREATORS) {
    if (normName.includes(t3) || normHandle.includes(t3.replace(/\s+/g, ''))) {
      return 0.70;
    }
  }

  if (normCat.includes('gaming') || normCat.includes('comedy') || normCat.includes('challenges')) {
    return 0.70;
  }

  // Tier 2: High-Craft Independent Research (Default for verified educational creators)
  return 1.00;
}

function calculateDurationScore(durationSec) {
  const D = (durationSec || 0) / 60; // minutes

  if (D < 8) {
    return Math.max(0.05, 0.15 * (D / 8));
  }
  if (D < 25) {
    return 0.50 + 0.45 * ((D - 8) / 17);
  }
  if (D <= 75) {
    return 1.00; // The Sweet Spot
  }
  if (D <= 180) {
    return 0.90 - 0.20 * ((D - 75) / 105);
  }
  // Above 3 hours: gentle taper for raw unedited livestreams
  return 0.50;
}

function calculateRigorScore(description, tierMult) {
  if (!description || description.trim().length < 15) {
    // For videos where full description wasn't fetched in flat harvest:
    // Credited proportionally to their creator tier
    if (tierMult >= 1.35) return 0.75;
    if (tierMult >= 1.00) return 0.50;
    return 0.15;
  }

  const desc = description.toLowerCase();
  let score = 0.10; // Base score

  // 1. Primary Academic Sources (+0.45)
  if (/doi\.org|arxiv\.org|jstor\.org|nature\.com|ncbi\.nlm\.nih\.gov|\.edu\/|\.gov\/|biorxiv\.org|science\.org|cell\.com|thelancet\.com/i.test(desc)) {
    score += 0.45;
  }

  // 2. Bibliography / Sources Cited (+0.30)
  if (/sources:|bibliography:|references:|further reading:|citations:|papers cited:|books cited:/i.test(desc)) {
    score += 0.30;
  }

  // 3. Structured Chapter Timestamps (+0.25)
  if (/\b\d{1,2}:\d{2}\b/i.test(desc)) {
    score += 0.25;
  }

  return Math.min(1.0, score);
}

export function computeQuality(video) {
  const tier = getTierMultiplier(video.channel, video.channel_handle, video.category);
  const sDuration = calculateDurationScore(video.duration);
  const sRigor = calculateRigorScore(video.description, tier);

  // Quality = Tier * (0.60 * Rigor + 0.40 * Duration) * 10
  const quality = tier * (0.60 * sRigor + 0.40 * sDuration) * 10;
  return Math.round(quality * 100) / 100;
}

async function run() {
  console.log('=== Rescoring all videos with updated Research Quality Formula ===');
  const db = getDb();

  // 1. Temporarily drop triggers so update is instantaneous
  db.exec('DROP TRIGGER IF EXISTS trg_videos_au;');

  const total = db.prepare('SELECT COUNT(*) as count FROM videos').get().count;
  console.log(`Total videos to score: ${total}`);

  const updateStmt = db.prepare('UPDATE videos SET quality = ? WHERE id = ?');
  const selectStmt = db.prepare('SELECT id, channel, channel_handle, category, duration, description FROM videos');

  let processed = 0;
  const t0 = Date.now();

  db.exec('BEGIN TRANSACTION');
  for (const row of selectStmt.iterate()) {
    const q = computeQuality(row);
    updateStmt.run(q, row.id);
    processed++;
    if (processed % 25000 === 0) {
      console.log(`Scored ${processed} / ${total} (${Math.round((processed / total) * 100)}%)...`);
    }
  }
  db.exec('COMMIT');

  // Re-create the update trigger strictly for title/channel/description changes
  db.exec(`
    CREATE TRIGGER IF NOT EXISTS trg_videos_au AFTER UPDATE OF title, channel, description ON videos BEGIN
      DELETE FROM videos_fts WHERE id = old.id;
      INSERT INTO videos_fts(id, title, channel, description)
      VALUES (new.id, new.title, new.channel, new.description);
    END;
  `);

  const elapsed = ((Date.now() - t0) / 1000).toFixed(2);
  console.log(`\nSuccessfully rescored all ${processed} videos in ${elapsed}s!`);

  // Verify distribution
  const stats = db.prepare(`
    SELECT 
      MIN(quality) as min_q,
      MAX(quality) as max_q,
      AVG(quality) as avg_q,
      COUNT(DISTINCT quality) as distinct_q
    FROM videos
  `).get();
  console.log('Quality statistics:', stats);

  const samples = db.prepare(`
    SELECT channel, title, duration, quality 
    FROM videos 
    ORDER BY quality DESC 
    LIMIT 10
  `).all();
  console.log('\nTop 10 Ranked Videos:');
  samples.forEach((s, i) => {
    const mins = Math.round(s.duration / 60);
    console.log(`${i + 1}. [${s.quality}] ${s.channel} - "${s.title}" (${mins}m)`);
  });
}

if (process.argv[1] && process.argv[1].endsWith('rescore_quality.mjs')) {
  run().catch(console.error);
}
