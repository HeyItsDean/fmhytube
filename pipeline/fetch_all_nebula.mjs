import fs from 'node:fs';

async function fetchAllNebulaChannels() {
  let url = 'https://content.api.nebula.app/video_channels/?page_size=100';
  const channels = [];

  while (url) {
    console.log('Fetching:', url);
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!res.ok) {
      console.error('Failed:', res.status, res.statusText);
      break;
    }
    const data = await res.json();
    for (const ch of data.results) {
      channels.push({
        title: ch.title,
        slug: ch.slug,
        category: ch.genre_category_title || (ch.categories && ch.categories[0]?.title) || 'General',
        share_url: ch.share_url,
        description: ch.description,
      });
    }
    url = data.next;
  }

  console.log(`Fetched ${channels.length} verified Nebula channels!`);
  fs.writeFileSync('pipeline/nebula_all_channels.json', JSON.stringify(channels, null, 2), 'utf-8');
}

fetchAllNebulaChannels();
