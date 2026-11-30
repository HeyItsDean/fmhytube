import fs from 'node:fs';

async function testApi() {
  const bundle = await (await fetch('https://nebula.tv/static/index-DY6HnEGf.js')).text();
  // Find strings around content.api.nebula.app
  const idx = bundle.indexOf('content.api.nebula.app');
  if (idx !== -1) {
    console.log('Context around content.api.nebula.app:');
    console.log(bundle.slice(Math.max(0, idx - 100), idx + 200));
  }

  // Let's test endpoints
  const endpoints = [
    'https://content.api.nebula.app/video_channels/',
    'https://content.api.nebula.app/video_channels/?page=1',
    'https://content.api.nebula.app/video_channels/?page_size=100',
    'https://content.api.nebula.app/video/channels/',
    'https://content.api.nebula.app/channels/',
    'https://content.api.nebula.app/metadata/',
    'https://nebula.tv/explore/channels'
  ];

  for (const ep of endpoints) {
    try {
      const res = await fetch(ep, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      console.log(ep, res.status, res.headers.get('content-type'));
      if (res.ok) {
        const text = await res.text();
        console.log('Sample body:', text.slice(0, 300));
      }
    } catch (e) {
      console.log(ep, 'Error:', e.message);
    }
  }
}

testApi();
