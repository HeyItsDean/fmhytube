import fs from 'node:fs';

const resolved = JSON.parse(fs.readFileSync('pipeline/channels_resolved.json', 'utf-8'));

function normalize(s) {
  return (s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, ' ')
    .trim();
}

function words(s) {
  return new Set(normalize(s).split(/\s+/).filter(w => w.length > 2));
}

const suspicious = [];

for (const [targetName, val] of Object.entries(resolved)) {
  if (!val || !val.canonicalName) continue;

  const targetWords = words(targetName);
  const resolvedWords = words(val.canonicalName);
  const handleWords = words(val.handle || '');

  // Check if at least one meaningful word matches
  let hasOverlap = false;
  for (const w of targetWords) {
    if (resolvedWords.has(w) || handleWords.has(w)) {
      hasOverlap = true;
      break;
    }
  }

  // Also check substring matches
  const normTarget = normalize(targetName);
  const normResolved = normalize(val.canonicalName);
  const normHandle = normalize(val.handle || '');

  if (normTarget && (normResolved.includes(normTarget) || normTarget.includes(normResolved) || normHandle.includes(normTarget))) {
    hasOverlap = true;
  }

  if (!hasOverlap) {
    suspicious.push({
      target: targetName,
      resolvedTitle: val.canonicalName,
      handle: val.handle,
      channelId: val.channelId
    });
  }
}

console.log(`Audited ${Object.keys(resolved).length} mappings.`);
console.log(`Found ${suspicious.length} potentially mismatched resolutions:\n`);
for (const s of suspicious) {
  console.log(`Target: "${s.target}" -> Resolved: "${s.resolvedTitle}" (${s.handle}) [ID: ${s.channelId}]`);
}
