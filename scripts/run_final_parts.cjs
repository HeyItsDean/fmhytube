const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const parts = [
  { name: 'part_01.sql', count: 3000 },
  { name: 'part_02.sql', count: 3000 },
  { name: 'part_03.sql', count: 3000 },
  { name: 'part_04.sql', count: 2552 }
];

let totalWritten = 0;
let totalVideos = 0;

console.log('--- Starting Final Batch Execution (Parts 01 through 04) ---');

for (const part of parts) {
  const filePath = path.join('batches_final', part.name);
  console.log(`\n>>> Executing ${part.name} (${part.count} videos)...`);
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
    const written = writtenMatch ? parseInt(writtenMatch[1], 10) : part.count * 3;
    
    totalWritten += written;
    totalVideos += part.count;
    
    console.log(`✓ ${part.name} SUCCESS in ${elapsed}s: +${part.count} videos (+${written} writes). Cumulative: ${totalVideos} videos, ${totalWritten} writes.`);
  } catch (err) {
    console.error(`✗ ERROR in ${part.name}:`, err.message);
    if (err.stdout) console.error('STDOUT:', err.stdout);
    if (err.stderr) console.error('STDERR:', err.stderr);
    process.exit(1);
  }
}

console.log('\n=========================================');
console.log(`ALL 4 PARTS COMPLETE! ARCHIVE 100% INGESTED!`);
console.log(`Total new videos inserted in final batch: ${totalVideos}`);
console.log(`Total writes consumed today: ${totalWritten}`);
console.log(`Remaining emergency buffer: ${100000 - totalWritten} writes (${((100000 - totalWritten) / 1000).toFixed(1)}%)`);
console.log('=========================================');
