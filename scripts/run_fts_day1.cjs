const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const batchesDir = path.resolve('d:/My Projects/heaLTUBE/batches_fts');
const files = fs.readdirSync(batchesDir)
  .filter(f => f.startsWith('day1_part_') && f.endsWith('.sql') && f !== 'day1_part_01.sql')
  .sort();

console.log(`=== Cloudflare D1 FTS5 Batch Execution — Day 1 (${files.length} parts remaining, 85,000 writes) ===`);
console.log('Part 01 already finished: 5,000 videos, 5,000 writes.\n');

let totalVideos = 5000;
let totalWrites = 5000;

for (let i = 0; i < files.length; i++) {
  const file = files[i];
  const filePath = path.join(batchesDir, file);
  console.log(`[${i + 1}/${files.length}] Executing ${file}...`);
  const start = Date.now();

  try {
    const out = execSync(`npx wrangler d1 execute suntube-db --remote --file "${filePath}"`, {
      cwd: 'd:/My Projects/heaLTUBE',
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe']
    });

    const elapsed = ((Date.now() - start) / 1000).toFixed(1);
    const writtenMatch = out.match(/"rows_written":\s*(\d+)/i);
    const written = writtenMatch ? parseInt(writtenMatch[1], 10) : 5000;
    totalVideos += 5000;
    totalWrites += written;

    console.log(`  ✓ ${file} completed in ${elapsed}s (+${written} writes). Total: ${totalVideos} videos indexed, ${totalWrites} writes.`);
  } catch (err) {
    console.error(`\n❌ Error executing ${file}:`, err.message);
    if (err.stdout) console.error('STDOUT:', err.stdout);
    if (err.stderr) console.error('STDERR:', err.stderr);
    process.exit(1);
  }
}

console.log(`\n🎉 Day 1 Complete! Indexed ${totalVideos} videos into videos_fts (${totalWrites} writes).`);
console.log('Day 2 batch (run_fts_day2.cjs) is ready to run tomorrow for the remaining 94,803 videos.');
