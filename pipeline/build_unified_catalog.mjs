import fs from 'node:fs/promises';

const SHEETS_FILE = 'pipeline/channels_by_category.json';
const NEBULA_FILE = 'pipeline/nebula_all_channels.json';
const RESOLVED_FILE = 'pipeline/channels_resolved.json';
const OUT_FILE = 'data/videos.js';

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function decodeEntities(str) {
  if (!str) return '';
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(dec));
}

// Canonical categories based on Google Sheets
const CANONICAL_CATEGORIES = {
  'gaming-challenges': { name: 'Gaming / Challenges', icon: '🎮', slug: 'gaming-challenges' },
  'game-design-essays': { name: 'Game Design / Essays', icon: '♟️', slug: 'game-design-essays' },
  'anime-movies-books': { name: 'Anime / Movies / Books', icon: '🎥📚', slug: 'anime-movies-books' },
  'tech-news-hardware': { name: 'Tech News / Hardware', icon: '🖥️', slug: 'tech-news-hardware' },
  'coding-software-ai': { name: 'Coding / Software / AI', icon: '👨‍💻', slug: 'coding-software-ai' },
  'video-essays': { name: 'Video Essays', icon: '✍️', slug: 'video-essays' },
  'comedy': { name: 'Comedy', icon: '😂', slug: 'comedy' },
  'creepy-horror-weird': { name: 'Creepy / Horror / Weird', icon: '👁️', slug: 'creepy-horror-weird' },
  'edutainment': { name: 'Edutainment', icon: '🧠', slug: 'edutainment' },
  'physics-chemistry-space': { name: 'Physics / Chemistry / Space', icon: '🧪', slug: 'physics-chemistry-space' },
  'biology-medicine': { name: 'Biology / Medicine', icon: '⚕️', slug: 'biology-medicine' },
  'maths-engineering': { name: 'Maths / Engineering', icon: '🧩', slug: 'maths-engineering' },
  'art-music-design': { name: 'Art / Music / Design', icon: '🎨🎵', slug: 'art-music-design' },
  'business-law': { name: 'Business / Law', icon: '👔', slug: 'business-law' },
  'philosophy-psychology': { name: 'Philosophy / Psychology', icon: '🧠', slug: 'philosophy-psychology' },
  'history-mythology': { name: 'History / Mythology', icon: '🏛️', slug: 'history-mythology' },
  'world-news-geopolitics': { name: 'World News / Geopolitics', icon: '📰', slug: 'world-news-geopolitics' },
  'travel-socioculture': { name: 'Travel / Socioculture', icon: '🌍', slug: 'travel-socioculture' },
  'food-and-drink': { name: 'Food and Drink', icon: '🍽️', slug: 'food-and-drink' },
  'sports': { name: 'Sports', icon: '🏅', slug: 'sports' },
  'automobiles-aviation': { name: 'Automobiles / Aviation', icon: '🚗', slug: 'automobiles-aviation' },
  'craft-restore': { name: 'Craft / Restore', icon: '🛠️', slug: 'craft-restore' },
  'stand-up-performance': { name: 'Stand Up / Performance', icon: '💃', slug: 'stand-up-performance' },
  'misc': { name: 'Misc', icon: '📌', slug: 'misc' },
};

// Map Nebula & external tags to canonical keys
const TAG_MAP = {
  // Nebula categories
  'Music': 'art-music-design',
  'Originals': 'edutainment',
  'Fashion': 'art-music-design',
  'Culture': 'travel-socioculture',
  'Fiction': 'anime-movies-books',
  'True Crime': 'creepy-horror-weird',
  'Storytelling': 'video-essays',
  'Science': 'physics-chemistry-space',
  'Animation': 'anime-movies-books',
  'Film & TV': 'anime-movies-books',
  'Tech': 'tech-news-hardware',
  'History': 'history-mythology',
  'Engineering': 'maths-engineering',
  'Making Things': 'craft-restore',
  'Money': 'business-law',
  'Entertainment': 'edutainment',
  'Travel': 'travel-socioculture',
  'Sports': 'sports',
  'Health': 'biology-medicine',
  'Urbanism': 'edutainment',
  'Coding': 'coding-software-ai',
  'Gaming': 'gaming-challenges',
  'News': 'world-news-geopolitics',
  'Design': 'art-music-design',
  'Creator Tools': 'tech-news-hardware',
  'Comedy': 'comedy',
  'Productivity': 'edutainment',
  'Food': 'food-and-drink',
  'Arts': 'art-music-design',

  // Raw Google sheet names cleaned
  'gaming-challenges': 'gaming-challenges',
  'game-design-essays': 'game-design-essays',
  'anime-movies-books': 'anime-movies-books',
  'tech-news-hardware': 'tech-news-hardware',
  'coding-software-ai': 'coding-software-ai',
  'video-essays': 'video-essays',
  'comedy': 'comedy',
  'creepy-horror-weird': 'creepy-horror-weird',
  'edutainment': 'edutainment',
  'physics-chemistry-space': 'physics-chemistry-space',
  'biology-medicine': 'biology-medicine',
  'maths-engineering': 'maths-engineering',
  'art-music-design': 'art-music-design',
  'business-law': 'business-law',
  'philosophy-psychology': 'philosophy-psychology',
  'history-mythology': 'history-mythology',
  'world-news-geopolitics': 'world-news-geopolitics',
  'travel-socioculture': 'travel-socioculture',
  'food-and-drink': 'food-and-drink',
  'sports': 'sports',
  'automobiles-aviation': 'automobiles-aviation',
  'craft-restore': 'craft-restore',
  'stand-up-performance': 'stand-up-performance',
  'misc': 'misc',
};

// Verified platforms
const VERIFIED_PLATFORMS = [
  // Complexly
  { name: 'Crash Course', catKey: 'edutainment', channelId: 'UCX6b17PVsYBQ0ip5gyeme-Q' },
  { name: 'SciShow', catKey: 'physics-chemistry-space', channelId: 'UCZYTClx2T1of7BRZ86-8fow' },
  { name: 'SciShow Space', catKey: 'physics-chemistry-space', channelId: 'UCrMePiHCWG4Vwqv3t7W9EFg' },
  { name: 'SciShow Psych', catKey: 'philosophy-psychology', channelId: 'UCUdettijNYvLAm4AixZv4RA' },
  { name: 'SciShow Kids', catKey: 'edutainment', channelId: 'UCkxERuF_d-e6b7R9iFspqLg' },
  { name: 'PBS Eons', catKey: 'biology-medicine', channelId: 'UCzR-rom72PHN9Zg7RML9EbA' },
  { name: 'Journey to the Microcosmos', catKey: 'biology-medicine', channelId: 'UCBbnbBWJt17AZaiqm4RnpKA' },
  { name: 'Bizarre Beasts', catKey: 'biology-medicine', channelId: 'UC7_gcs09iThXybpVgjHZ_7g' },
  { name: 'The Art Assignment', catKey: 'art-music-design', channelId: 'UCaQunxyMmSbhvdX_6bC8ZgA' },
  { name: 'Healthcare Triage', catKey: 'biology-medicine', channelId: 'UCabaQPYxxKepWUsEVQMT4Kw' },
  { name: 'Study Hall', catKey: 'edutainment', channelId: 'UC_mKq9z_cI4iL2vN7sA8h1w' },
  { name: 'Vlogbrothers', catKey: 'edutainment', channelId: 'UCGaVdbSav8xWuFWTadK6loA' },

  // Floatplane
  { name: 'Linus Tech Tips', catKey: 'tech-news-hardware', channelId: 'UCXuqSBlHAE6Xw-yeJA0Tunw' },
  { name: 'ShortCircuit', catKey: 'tech-news-hardware', channelId: 'UCdBK94H6oTrwl82GhSITCXQ' },
  { name: 'Techquickie', catKey: 'tech-news-hardware', channelId: 'UC0vBXGSyV14uvJ4hECDOl0Q' },
  { name: 'TechLinked', catKey: 'tech-news-hardware', channelId: 'UCeeFfhMcJa1cxkoaf44fqMQ' },
  { name: 'GameLinked', catKey: 'gaming-challenges', channelId: 'UCE_Sgbv4eZfI8h6l9qRmgfA' },
  { name: 'Mac Address', catKey: 'tech-news-hardware', channelId: 'UCdH_8m1q_WzB_0XhQJt3jsw' },
  { name: 'Channel Super Fun', catKey: 'comedy', channelId: 'UCfkXDY74pdOo9gkdaEE9aCA' },
  { name: 'Jeff Geerling', catKey: 'coding-software-ai', channelId: 'UCR-DXc1voovS8nhAvccRZhg' },
  { name: 'Bitwit', catKey: 'tech-news-hardware', channelId: 'UCftcLVz-hubPbLmqvcuqVDA' },
  { name: 'Paul\'s Hardware', catKey: 'tech-news-hardware', channelId: 'UCvWWf-LYjaujE5gF5DeiiQg' },
  { name: 'Level1Techs', catKey: 'tech-news-hardware', channelId: 'UC4w1YQAJMWOz4qtxinq55LQ' },
  { name: 'Forgotten Weapons', catKey: 'history-mythology', channelId: 'UCrfKGpvbEQ88P1v48961I2A' },
  { name: 'DankPods', catKey: 'tech-news-hardware', channelId: 'UC7Jwj9fkrf1CvPX50ZVC0YQ' },

  // Dropout
  { name: 'Dropout', catKey: 'comedy', channelId: 'UCTcw8GqWQlFcc6ioeJQOMAQ' },
  { name: 'Dimension 20', catKey: 'comedy', channelId: 'UCC8zWIx8aBQme-x1nX9iZ0A' },

  // Curiosity Stream
  { name: 'Curiosity Stream', catKey: 'physics-chemistry-space', channelId: 'UCqhnX4jT0A59m89h4p3j-kg' },

  // Means TV
  { name: 'Means TV', catKey: 'video-essays', channelId: 'UCG9n7K6fD8X42E7v-8m23rA' },
  { name: '1Dime', catKey: 'philosophy-psychology', channelId: 'UCa9SFDMtuC-db88NmvFpe7A' },
  { name: 'Empire Files', catKey: 'video-essays', channelId: 'UCG29FnXZm4F5U8xpqs1cs1Q' },

  // Aeon & Short of the Week
  { name: 'Aeon Video', catKey: 'video-essays', channelId: 'UCF_b_pXpXGgT1tK8nQ6-kTw' },
  { name: 'Short of the Week', catKey: 'anime-movies-books', channelId: 'UCp6_r-Vd9tY7k2nC_p-m6Aw' },
];

function resolveCat(raw) {
  const cleaned = raw
    .replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}]/gu, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const key = TAG_MAP[raw] || TAG_MAP[cleaned] || 'misc';
  return CANONICAL_CATEGORIES[key] || CANONICAL_CATEGORIES['misc'];
}

async function fetchChannelVideos(channel, tries = 2) {
  const url = `https://www.youtube.com/feeds/videos.xml?channel_id=${channel.channelId}`;
  for (let attempt = 0; attempt < tries; attempt++) {
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(8000),
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        },
      });
      if (!res.ok) return [];
      const text = await res.text();

      const entries = [...text.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(m => m[1]);
      const videos = [];

      for (const entry of entries) {
        const videoId = entry.match(/<yt:videoId>(.*?)<\/yt:videoId>/)?.[1];
        const title = entry.match(/<title>(.*?)<\/title>/)?.[1];
        const published = entry.match(/<published>(.*?)<\/published>/)?.[1];
        const author = entry.match(/<author>\s*<name>(.*?)<\/name>/)?.[1] || channel.canonicalName || channel.name;
        const views = parseInt(entry.match(/<media:statistics views="(\d+)"/)?.[1] || '0', 10);
        const desc = entry.match(/<media:description>([\s\S]*?)<\/media:description>/)?.[1] || '';
        const link = entry.match(/<link rel="alternate" href="([^"]+)"/)?.[1] || '';

        if (videoId && title) {
          const titleText = decodeEntities(title);
          const descText = decodeEntities(desc);

          // Filter out YouTube Shorts
          // RSS carries no duration, so keyword matching alone let Shorts through.
          // The feed links Shorts at /shorts/ID and long videos at /watch?v=ID.
          const isShort =
            /\/shorts\//.test(link) ||
            (!titleText.toLowerCase().includes('short film') &&
              !titleText.toLowerCase().includes('short story') &&
              (/\b#?shorts\b/i.test(titleText) || titleText.toLowerCase().includes('#short'))) ||
            descText.toLowerCase().includes('#shorts') ||
            descText.toLowerCase().includes('#short');

          if (isShort) continue;

          videos.push({
            id: videoId,
            title: titleText,
            channel: decodeEntities(author),
            channelId: channel.channelId,
            channelHandle: channel.handle || '',
            channelAvatar: channel.avatar || '',
            thumb: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            published: published || new Date().toISOString(),
            views,
            description: descText.slice(0, 300),
            category: channel.category,
            categorySlug: channel.categorySlug,
            categoryIcon: channel.categoryIcon,
            area: channel.categorySlug,
          });
        }
      }
      return videos;
    } catch {
      await sleep(400);
    }
  }
  return [];
}

async function main() {
  console.log('=== Building Harmonized Unified Catalog (Sheet + Nebula + All Platforms) ===');

  const sheetsData = JSON.parse(await fs.readFile(SHEETS_FILE, 'utf-8'));
  const nebulaData = JSON.parse(await fs.readFile(NEBULA_FILE, 'utf-8'));
  const resolved = JSON.parse(await fs.readFile(RESOLVED_FILE, 'utf-8'));

  const masterChannelsMap = new Map(); // channelId -> channelInfo

  // 1. Google Sheets channels
  for (const [rawCategory, channelNames] of Object.entries(sheetsData)) {
    const cat = resolveCat(rawCategory);
    for (const chName of channelNames) {
      const trimmed = chName.trim();
      const res = resolved[trimmed];
      if (res && res.channelId) {
        if (!masterChannelsMap.has(res.channelId)) {
          masterChannelsMap.set(res.channelId, {
            name: trimmed,
            canonicalName: res.canonicalName || trimmed,
            channelId: res.channelId,
            handle: res.handle || '',
            avatar: res.avatar || '',
            category: cat.name,
            categorySlug: cat.slug,
            categoryIcon: cat.icon,
            source: 'GoogleSheet',
          });
        }
      }
    }
  }

  // 2. Nebula channels
  for (const neb of nebulaData) {
    const res = resolved[neb.title] || (neb.slug && resolved[neb.slug]);
    if (res && res.channelId) {
      if (!masterChannelsMap.has(res.channelId)) {
        const cat = resolveCat(neb.category);
        masterChannelsMap.set(res.channelId, {
          name: neb.title,
          canonicalName: res.canonicalName || neb.title,
          channelId: res.channelId,
          handle: res.handle || '',
          avatar: res.avatar || '',
          category: cat.name,
          categorySlug: cat.slug,
          categoryIcon: cat.icon,
          source: 'Nebula',
        });
      }
    }
  }

  // 3. Verified Platforms
  for (const plat of VERIFIED_PLATFORMS) {
    const res = resolved[plat.name] || { channelId: plat.channelId, canonicalName: plat.name };
    const cid = plat.channelId || res.channelId;
    if (cid && !masterChannelsMap.has(cid)) {
      const cat = CANONICAL_CATEGORIES[plat.catKey] || CANONICAL_CATEGORIES['misc'];
      masterChannelsMap.set(cid, {
        name: plat.name,
        canonicalName: res.canonicalName || plat.name,
        channelId: cid,
        handle: res.handle || '',
        avatar: res.avatar || '',
        category: cat.name,
        categorySlug: cat.slug,
        categoryIcon: cat.icon,
        source: 'Platform',
      });
    }
  }

  const allChannels = Array.from(masterChannelsMap.values());
  console.log(`Compiled ${allChannels.length} total verified creators!`);

  // Fetch feeds
  const allVideos = [];
  const seenVideoIds = new Set();
  const catCount = {};

  const FEED_CONCURRENCY = 10;
  const feedQueue = [...allChannels];
  let fetchedCount = 0;

  const feedWorker = async () => {
    while (feedQueue.length > 0) {
      const ch = feedQueue.shift();
      if (!ch) break;
      const vids = await fetchChannelVideos(ch);
      fetchedCount++;
      if (fetchedCount % 75 === 0 || feedQueue.length === 0) {
        console.log(`  Harvested ${fetchedCount}/${allChannels.length} feeds (${allVideos.length} videos so far)...`);
      }
      for (const v of vids) {
        if (!seenVideoIds.has(v.id)) {
          seenVideoIds.add(v.id);
          allVideos.push(v);
          catCount[v.categorySlug] = (catCount[v.categorySlug] || 0) + 1;
        }
      }
      await sleep(60);
    }
  };

  await Promise.all(Array.from({ length: FEED_CONCURRENCY }, () => feedWorker()));

  // Score videos
  const now = Date.now();
  for (const v of allVideos) {
    const pubTime = new Date(v.published).getTime() || now;
    const ageDays = Math.max(1, (now - pubTime) / (1000 * 60 * 60 * 24));
    const views = v.views || 1000;
    const viewScore = Math.log10(Math.max(10, views));
    const recencyBonus = Math.max(0, 1 - ageDays / 365);
    v.quality = Math.round((viewScore * 0.7 + recencyBonus * 0.3) * 100) / 100;
    v.cites = Math.max(1, Math.round(viewScore));
    v.academic = 1;
    v.extlinks = 1;
    v.topics = [v.category];
    v.areas = [v.categorySlug];
  }

  allVideos.sort((a, b) => b.quality - a.quality);

  const categoriesMeta = Object.values(CANONICAL_CATEGORIES).map(cat => ({
    id: cat.slug,
    slug: cat.slug,
    label: cat.name,
    icon: cat.icon,
    count: catCount[cat.slug] || 0,
  })).filter(c => c.count > 0);

  categoriesMeta.sort((a, b) => b.count - a.count);

  const payload = {
    generated: new Date().toISOString(),
    source: `Complete Verified Ingestion: Google Sheets + Nebula (${allChannels.length} verified creators)`,
    channelCount: allChannels.length,
    videoCount: allVideos.length,
    categories: categoriesMeta,
    areas: categoriesMeta,
    videos: allVideos,
  };

  await fs.writeFile(
    OUT_FILE,
    `// Generated by pipeline/build_unified_catalog.mjs — do not edit by hand\nwindow.KEPT_DATA = ${JSON.stringify(
      payload
    )};\n`
  );

  console.log(`\n======================================================`);
  console.log(`SUCCESS: Unified catalog built with ${allVideos.length} videos from ${allChannels.length} creators across ${categoriesMeta.length} canonical categories!`);
  console.log(`======================================================`);
}

main().catch(err => {
  console.error('Fatal:', err);
  process.exit(1);
});
