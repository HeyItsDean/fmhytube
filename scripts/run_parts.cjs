const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const parts = [
  'part_02.sql',
  'part_03.sql',
  'part_04.sql',
  'part_05.sql',
  'part_06.sql',
  'part_07.sql',
  'part_08.sql'
];

let totalWritten = 10500; // from part_01
let totalVideos = 3500;  // from part_01

console.log('--- Resuming Batch Execution (Parts 02 through 08) ---');
console.log('Part 01 already finished: 3,500 videos, 10,500 writes.');

for (const part of parts) {
  const filePath = path.join('batches_28k', part);
  console.log(`\n>>> Executing ${part}...`);
  const startTime = Date.now();
  
  try {
    const output = execSync(`npx wrangler d1 execute suntube-db --remote --file "${filePath}"`, {
      cwd: 'D:/My Projects/heaLTUBE',
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe']
    });
    
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    
    // Parse rows_written
    const writtenMatch = output.match(/"rows_written":\s*(\d+)/i) || output.match(/(\d+)\s+rows written/i);
    const written = writtenMatch ? parseInt(writtenMatch[1], 10) : 10500;
    
    totalWritten += written;
    totalVideos += 3500;
    
    console.log(`✓ ${part} SUCCESS in ${elapsed}s: +3,500 videos (+${written} writes). Cumulative: ${totalVideos} videos, ${totalWritten} writes.`);
  } catch (err) {
    console.error(`✗ ERROR in ${part}:`, err.message);
    if (err.stdout) console.error('STDOUT:', err.stdout);
    if (err.stderr) console.error('STDERR:', err.stderr);
    process.exit(1);
  }
}

console.log('\n=========================================');
console.log(`ALL 8 PARTS COMPLETE!`);
console.log(`Total new videos inserted: ${totalVideos}`);
console.log(`Total writes consumed today: ${totalWritten}`);
console.log(`Remaining emergency buffer: ${100000 - totalWritten} writes (${((100000 - totalWritten) / 1000).toFixed(1)}%)`);
console.log('=========================================');
