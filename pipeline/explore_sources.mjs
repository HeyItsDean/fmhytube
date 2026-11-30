import fs from 'node:fs';

async function explore() {
  const robots = await (await fetch('https://nebula.tv/robots.txt')).text();
  console.log('--- robots.txt ---');
  console.log(robots);

  const home = await (await fetch('https://nebula.tv', { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' } })).text();
  console.log('--- home length ---', home.length);
  const scripts = [...home.matchAll(/src="([^"]+)"/g)].map(m => m[1]);
  console.log('Scripts:', scripts);
}

explore();
