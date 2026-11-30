import fs from 'node:fs';

async function checkBundle() {
  const js = await (await fetch('https://nebula.tv/static/index-DY6HnEGf.js')).text();
  console.log('Bundle length:', js.length);
  
  // Look for api base URLs or endpoints
  const apiMatches = js.match(/https?:\/\/[a-zA-Z0-9.\-_]+\/[^"'\s]*/g) || [];
  const uniqueUrls = [...new Set(apiMatches)].filter(u => u.includes('nebula') || u.includes('api') || u.includes('algolia'));
  console.log('URLs:', uniqueUrls.slice(0, 30));

  // Also check for sitemap or channel listing
  const channelEndpoints = [...js.matchAll(/["'](\/[a-zA-Z0-9\-_/]*channels[a-zA-Z0-9\-_/]*)["']/g)].map(m => m[1]);
  console.log('Channel endpoints:', [...new Set(channelEndpoints)]);
}

checkBundle();
