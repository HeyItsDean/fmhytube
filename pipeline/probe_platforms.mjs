import fs from 'node:fs';

async function probePlatforms() {
  // 1. Floatplane creators API
  const fpEndpoints = [
    'https://www.floatplane.com/api/v2/creator/list',
    'https://www.floatplane.com/api/v3/creator/list',
    'https://www.floatplane.com/api/creator/list',
    'https://www.floatplane.com/api/v2/edges/creator/list'
  ];
  for (const ep of fpEndpoints) {
    try {
      const res = await fetch(ep, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      console.log('Floatplane', ep, res.status);
      if (res.ok) {
        const d = await res.json();
        console.log('Floatplane data length:', Array.isArray(d) ? d.length : Object.keys(d));
        fs.writeFileSync('pipeline/floatplane_raw.json', JSON.stringify(d, null, 2));
        break;
      }
    } catch (e) {
      console.log('FP err:', e.message);
    }
  }

  // 2. Complexly shows
  try {
    const res = await fetch('https://complexly.com/shows', { headers: { 'User-Agent': 'Mozilla/5.0' } });
    console.log('Complexly /shows:', res.status);
    if (res.ok) {
      const html = await res.text();
      fs.writeFileSync('pipeline/complexly_shows.html', html);
      console.log('Complexly html length:', html.length);
    }
  } catch (e) {
    console.log('Complexly err:', e.message);
  }

  // 3. Multitude shows
  try {
    const res = await fetch('https://multitude.productions/shows', { headers: { 'User-Agent': 'Mozilla/5.0' } });
    console.log('Multitude /shows:', res.status);
    if (res.ok) {
      const html = await res.text();
      fs.writeFileSync('pipeline/multitude_shows.html', html);
    }
  } catch (e) {
    console.log('Multitude err:', e.message);
  }

  // 4. Relay FM shows
  try {
    const res = await fetch('https://www.relay.fm/shows', { headers: { 'User-Agent': 'Mozilla/5.0' } });
    console.log('Relay FM /shows:', res.status);
    if (res.ok) {
      const html = await res.text();
      fs.writeFileSync('pipeline/relayfm_shows.html', html);
    }
  } catch (e) {
    console.log('Relay err:', e.message);
  }
}

probePlatforms();
