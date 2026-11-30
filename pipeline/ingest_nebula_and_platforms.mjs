/**
 * Ingest verified creators from Nebula/Standard + Complexly + Floatplane + Dropout + Means TV
 */
import fs from "node:fs/promises";
import path from "node:path";

const ROOT = process.cwd();
const OUT_FILE = path.join(ROOT, "data", "videos.js");
const RESOLVED_FILE = path.join(ROOT, "pipeline", "channels_resolved.json");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function decodeEntities(str) {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(dec));
}

// Fetch channel RSS feed with retries & shorts filter
async function fetchChannelVideos(channel, tries = 3) {
  const url = `https://www.youtube.com/feeds/videos.xml?channel_id=${channel.channelId}`;
  for (let attempt = 0; attempt < tries; attempt++) {
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(8000),
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        },
      });
      if (!res.ok) return [];
      const text = await res.text();

      const entries = [...text.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map((m) => m[1]);
      const videos = [];

      for (const entry of entries) {
        const videoId = entry.match(/<yt:videoId>(.*?)<\/yt:videoId>/)?.[1];
        const title = entry.match(/<title>(.*?)<\/title>/)?.[1];
        const published = entry.match(/<published>(.*?)<\/published>/)?.[1];
        const author = entry.match(/<author>\s*<name>(.*?)<\/name>/)?.[1] || channel.name;
        const views = parseInt(entry.match(/<media:statistics views="(\d+)"/)?.[1] || "0", 10);
        const desc = entry.match(/<media:description>([\s\S]*?)<\/media:description>/)?.[1] || "";
        const link = entry.match(/<link rel="alternate" href="([^"]+)"/)?.[1] || "";

        if (videoId && title) {
          const titleText = decodeEntities(title);
          const descText = decodeEntities(desc);

          // Exclude YouTube Shorts
          // RSS carries no duration, so keyword matching alone let Shorts through.
          // The feed links Shorts at /shorts/ID and long videos at /watch?v=ID.
          const isShort =
            /\/shorts\//.test(link) ||
            (!titleText.toLowerCase().includes("short film") &&
              !titleText.toLowerCase().includes("short story") &&
              (/\b#?shorts\b/i.test(titleText) || titleText.toLowerCase().includes("#short"))) ||
            descText.toLowerCase().includes("#shorts") ||
            descText.toLowerCase().includes("#short");

          if (isShort) continue;

          videos.push({
            id: videoId,
            title: titleText,
            channel: decodeEntities(author),
            channelId: channel.channelId,
            channelHandle: channel.handle || "",
            channelAvatar: channel.avatar || "",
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
      await sleep(1000 * (attempt + 1));
    }
  }
  return [];
}

const CATEGORY_MAP = {
  // Maths & Engineering
  "Real Engineering": { cat: "Maths / Engineering", slug: "maths-engineering", icon: "🧩" },
  "The Efficient Engineer": { cat: "Maths / Engineering", slug: "maths-engineering", icon: "🧩" },
  "Breaking Taps": { cat: "Maths / Engineering", slug: "maths-engineering", icon: "🧩" },

  // Physics, Chemistry, Space
  "Atomic Frontier": { cat: "Physics / Chemistry / Space", slug: "physics-chemistry-space", icon: "🧪" },
  "The Science Asylum": { cat: "Physics / Chemistry / Space", slug: "physics-chemistry-space", icon: "🧪" },
  "Isaac Arthur": { cat: "Physics / Chemistry / Space", slug: "physics-chemistry-space", icon: "🧪" },
  "Up & Atom": { cat: "Physics / Chemistry / Space", slug: "physics-chemistry-space", icon: "🧪" },
  "Up &#038; Atom": { cat: "Physics / Chemistry / Space", slug: "physics-chemistry-space", icon: "🧪" },
  "Simon Clark": { cat: "Physics / Chemistry / Space", slug: "physics-chemistry-space", icon: "🧪" },
  "Trace Dominguez": { cat: "Physics / Chemistry / Space", slug: "physics-chemistry-space", icon: "🧪" },
  "Astro Pro": { cat: "Physics / Chemistry / Space", slug: "physics-chemistry-space", icon: "🧪" },

  // Biology & Medicine
  "The Thought Emporium": { cat: "Biology / Medicine", slug: "biology-medicine", icon: "⚕️" },
  "The Octopus Lady": { cat: "Biology / Medicine", slug: "biology-medicine", icon: "⚕️" },
  "NotesByNiba": { cat: "Biology / Medicine", slug: "biology-medicine", icon: "⚕️" },
  "Neuro Transmissions": { cat: "Biology / Medicine", slug: "biology-medicine", icon: "⚕️" },
  "Science with Katie": { cat: "Biology / Medicine", slug: "biology-medicine", icon: "⚕️" },
  "Draw Curiosity": { cat: "Biology / Medicine", slug: "biology-medicine", icon: "⚕️" },
  "Ms Beautyphile": { cat: "Biology / Medicine", slug: "biology-medicine", icon: "⚕️" },

  // Anime, Movies, Books
  "Lindsay Ellis": { cat: "Anime / Movies / Books", slug: "anime-movies-books", icon: "🎥" },
  "Patrick (H) Willems": { cat: "Anime / Movies / Books", slug: "anime-movies-books", icon: "🎥" },
  "Lessons from the Screenplay": { cat: "Anime / Movies / Books", slug: "anime-movies-books", icon: "🎥" },
  "FilmJoy": { cat: "Anime / Movies / Books", slug: "anime-movies-books", icon: "🎥" },
  "The Royal Ocean Film Society": { cat: "Anime / Movies / Books", slug: "anime-movies-books", icon: "🎥" },
  "Captain Midnight": { cat: "Anime / Movies / Books", slug: "anime-movies-books", icon: "🎥" },
  "Nando v Movies": { cat: "Anime / Movies / Books", slug: "anime-movies-books", icon: "🎥" },
  "Just Write": { cat: "Anime / Movies / Books", slug: "anime-movies-books", icon: "🎥" },
  "Like Stories of Old": { cat: "Anime / Movies / Books", slug: "anime-movies-books", icon: "🎥" },
  "Hello Future Me": { cat: "Anime / Movies / Books", slug: "anime-movies-books", icon: "🎥" },
  "Terrible Writing Advice": { cat: "Anime / Movies / Books", slug: "anime-movies-books", icon: "🎥" },
  "Dominic Noble": { cat: "Anime / Movies / Books", slug: "anime-movies-books", icon: "🎥" },

  // Art, Music, Design
  "Adam Neely": { cat: "Art / Music / Design", slug: "art-music-design", icon: "🎨" },
  "12tone": { cat: "Art / Music / Design", slug: "art-music-design", icon: "🎨" },
  "Polyphonic": { cat: "Art / Music / Design", slug: "art-music-design", icon: "🎨" },
  "Middle 8": { cat: "Art / Music / Design", slug: "art-music-design", icon: "🎨" },
  "Tantacrul": { cat: "Art / Music / Design", slug: "art-music-design", icon: "🎨" },
  "Charles Cornell": { cat: "Art / Music / Design", slug: "art-music-design", icon: "🎨" },
  "Mary Spender": { cat: "Art / Music / Design", slug: "art-music-design", icon: "🎨" },
  "Todd in the Shadows": { cat: "Art / Music / Design", slug: "art-music-design", icon: "🎨" },
  "Linus Boman": { cat: "Art / Music / Design", slug: "art-music-design", icon: "🎨" },
  "Mobox Graphics": { cat: "Art / Music / Design", slug: "art-music-design", icon: "🎨" },
  "Stewart Hicks": { cat: "Art / Music / Design", slug: "art-music-design", icon: "🎨" },
  "Sarah Renae Clark": { cat: "Art / Music / Design", slug: "art-music-design", icon: "🎨" },
  "kaptainkristian": { cat: "Art / Music / Design", slug: "art-music-design", icon: "🎨" },
  "Sounds Good": { cat: "Art / Music / Design", slug: "art-music-design", icon: "🎨" },
  "Aimee Nolte": { cat: "Art / Music / Design", slug: "art-music-design", icon: "🎨" },

  // Travel / Socioculture
  "Jet Lag: The Game": { cat: "Travel / Socioculture", slug: "travel-socioculture", icon: "🌍" },
  "CityNerd": { cat: "Travel / Socioculture", slug: "travel-socioculture", icon: "🌍" },
  "City Beautiful": { cat: "Travel / Socioculture", slug: "travel-socioculture", icon: "🌍" },
  "Not Just Bikes": { cat: "Travel / Socioculture", slug: "travel-socioculture", icon: "🌍" },
  "DownieLive": { cat: "Travel / Socioculture", slug: "travel-socioculture", icon: "🌍" },
  "Rare Earth": { cat: "Travel / Socioculture", slug: "travel-socioculture", icon: "🌍" },
  "Foreign Man in a Foreign Land": { cat: "Travel / Socioculture", slug: "travel-socioculture", icon: "🌍" },

  // Automobiles / Aviation
  "Paper Skies": { cat: "Automobiles / Aviation", slug: "automobiles-aviation", icon: "🚗" },
  "Mustard": { cat: "Automobiles / Aviation", slug: "automobiles-aviation", icon: "🚗" },
  "Airplane Mode": { cat: "Automobiles / Aviation", slug: "automobiles-aviation", icon: "🚗" },

  // Sports
  "Chain Bear": { cat: "Sports", slug: "sports", icon: "🏅" },

  // Video Essays
  "F.D Signifier": { cat: "Video Essays", slug: "video-essays", icon: "✍️" },
  "Tom Nicholas": { cat: "Video Essays", slug: "video-essays", icon: "✍️" },
  "Big Joel": { cat: "Video Essays", slug: "video-essays", icon: "✍️" },
  "Little Joel": { cat: "Video Essays", slug: "video-essays", icon: "✍️" },
  "Tara Mooknee": { cat: "Video Essays", slug: "video-essays", icon: "✍️" },
  "münecat": { cat: "Video Essays", slug: "video-essays", icon: "✍️" },
  "Lady Emily": { cat: "Video Essays", slug: "video-essays", icon: "✍️" },
  "Lola Sebastian": { cat: "Video Essays", slug: "video-essays", icon: "✍️" },
  "Princess Weekes": { cat: "Video Essays", slug: "video-essays", icon: "✍️" },
  "Maggie Mae Fish": { cat: "Video Essays", slug: "video-essays", icon: "✍️" },
  "The Closer Look": { cat: "Video Essays", slug: "video-essays", icon: "✍️" },
  "Mia Mulder": { cat: "Video Essays", slug: "video-essays", icon: "✍️" },
  "Ladyknightthebrave": { cat: "Video Essays", slug: "video-essays", icon: "✍️" },
  "Kat Blaque": { cat: "Video Essays", slug: "video-essays", icon: "✍️" },
  "T1J": { cat: "Video Essays", slug: "video-essays", icon: "✍️" },
  "Skip Intro": { cat: "Video Essays", slug: "video-essays", icon: "✍️" },
  "Laura Crone": { cat: "Video Essays", slug: "video-essays", icon: "✍️" },

  // World News & Geopolitics
  "PolyMatter": { cat: "World News / Geopolitics", slug: "world-news-geopolitics", icon: "📰" },
  "TLDR News": { cat: "World News / Geopolitics", slug: "world-news-geopolitics", icon: "📰" },
  "Kento Bento": { cat: "World News / Geopolitics", slug: "world-news-geopolitics", icon: "📰" },
  "Our Changing Climate": { cat: "World News / Geopolitics", slug: "world-news-geopolitics", icon: "📰" },

  // History & Mythology
  "Step Back": { cat: "History / Mythology", slug: "history-mythology", icon: "🏛️" },
  "Feature History": { cat: "History / Mythology", slug: "history-mythology", icon: "🏛️" },
  "Suibhne": { cat: "History / Mythology", slug: "history-mythology", icon: "🏛️" },
  "Cogito": { cat: "History / Mythology", slug: "history-mythology", icon: "🏛️" },
  "Knowing Better": { cat: "History / Mythology", slug: "history-mythology", icon: "🏛️" },
  "WonderWhy": { cat: "History / Mythology", slug: "history-mythology", icon: "🏛️" },

  // Game Design & Essays
  "Alt Shift X": { cat: "Game Design / Essays", slug: "game-design-essays", icon: "♟️" },
  "People Make Games": { cat: "Game Design / Essays", slug: "game-design-essays", icon: "♟️" },
  "Super Bunnyhop": { cat: "Game Design / Essays", slug: "game-design-essays", icon: "♟️" },
  "LowSpecGamer": { cat: "Game Design / Essays", slug: "game-design-essays", icon: "♟️" },
  "KingK": { cat: "Game Design / Essays", slug: "game-design-essays", icon: "♟️" },
  "Glidus": { cat: "Game Design / Essays", slug: "game-design-essays", icon: "♟️" },
  "Liam Triforce": { cat: "Game Design / Essays", slug: "game-design-essays", icon: "♟️" },
  "Extra Credits": { cat: "Game Design / Essays", slug: "game-design-essays", icon: "♟️" },
  "NerdSync": { cat: "Game Design / Essays", slug: "game-design-essays", icon: "♟️" },

  // Gaming
  "MarcButEvil": { cat: "Gaming / Challenges", slug: "gaming-challenges", icon: "🎮" },

  // Comedy
  "Sam O&#8217;Nella": { cat: "Comedy", slug: "comedy", icon: "😂" },
  "Leo Vader": { cat: "Comedy", slug: "comedy", icon: "😂" },

  // Philosophy & Psychology
  "Jared Henderson": { cat: "Philosophy / Psychology", slug: "philosophy-psychology", icon: "🧠" },
  "Georgia Dow": { cat: "Philosophy / Psychology", slug: "philosophy-psychology", icon: "🧠" },
  "ReligionForBreakfast": { cat: "Philosophy / Psychology", slug: "philosophy-psychology", icon: "🧠" },

  // Creepy / Horror / Weird
  "Curious Archive": { cat: "Creepy / Horror / Weird", slug: "creepy-horror-weird", icon: "👁️" },

  // Tech News & Hardware
  "TechAltar": { cat: "Tech News / Hardware", slug: "tech-news-hardware", icon: "🖥️" },
  "Rene Ritchie": { cat: "Tech News / Hardware", slug: "tech-news-hardware", icon: "🖥️" },
  "Taran Van Hemert": { cat: "Tech News / Hardware", slug: "tech-news-hardware", icon: "🖥️" },

  // Edutainment
  "Thomas Frank": { cat: "Edutainment", slug: "edutainment", icon: "🧠" },
  "Zach Highley": { cat: "Edutainment", slug: "edutainment", icon: "🧠" },
};

async function main() {
  console.log("=== Ingesting Verified Creators from Nebula + Platforms ===");

  const nebulaList = JSON.parse(await fs.readFile("pipeline/nebula_verified.json", "utf8"));
  const resolved = JSON.parse(await fs.readFile(RESOLVED_FILE, "utf8"));

  // Additional platforms (Complexly, Floatplane, Dropout, Means TV)
  const additionalPlatformCreators = [
    // Complexly
    { name: "Crash Course", channelId: "UCX6b17PVsYBQ0ip5gyeme-Q", handle: "@crashcourse", category: "Edutainment", categorySlug: "edutainment", categoryIcon: "🧠" },
    { name: "SciShow", channelId: "UCZYTClx2T1of7BRZ86-8fow", handle: "@SciShow", category: "Physics / Chemistry / Space", categorySlug: "physics-chemistry-space", categoryIcon: "🧪" },
    { name: "Journey to the Microcosmos", channelId: "UCBbnbBWJtwsf0jLGUwX5Q3g", handle: "@journeytomicro", category: "Biology / Medicine", categorySlug: "biology-medicine", categoryIcon: "⚕️" },
    { name: "SciShow Space", channelId: "UCrMePiHCWG4Vwqv3t7W9EFg", handle: "@scishowspace", category: "Physics / Chemistry / Space", categorySlug: "physics-chemistry-space", categoryIcon: "🧪" },
    { name: "SciShow Psych", channelId: "UCUdettijNYvLAm4AixZv4RA", handle: "@SciShowPsych", category: "Philosophy / Psychology", categorySlug: "philosophy-psychology", categoryIcon: "🧠" },
    { name: "Bizarre Beasts", channelId: "UC9Lp_AA5M2cMGrlvnnIns-g", handle: "@BizarreBeasts", category: "Biology / Medicine", categorySlug: "biology-medicine", categoryIcon: "⚕️" },
    { name: "Vlogbrothers", channelId: "UCGaVdbSav8xWuFWTadK6loA", handle: "@vlogbrothers", category: "Video Essays", categorySlug: "video-essays", categoryIcon: "✍️" },
    { name: "Study Hall", channelId: "UCSc8lYlSyXiKeYhlIop8Ykg", handle: "@studyhall", category: "Edutainment", categorySlug: "edutainment", categoryIcon: "🧠" },

    // Floatplane
    { name: "Techquickie", channelId: "UC0vBXGSyV14uvJ4hECDOl0Q", handle: "@techquickie", category: "Tech News / Hardware", categorySlug: "tech-news-hardware", categoryIcon: "🖥️" },
    { name: "TechLinked", channelId: "UCeeFfhMcJa1kjtfZAGskOCA", handle: "@techlinked", category: "Tech News / Hardware", categorySlug: "tech-news-hardware", categoryIcon: "🖥️" },
    { name: "ShortCircuit", channelId: "UCdBK94H6oZT2Q7l0-b0xmMg", handle: "@ShortCircuit", category: "Tech News / Hardware", categorySlug: "tech-news-hardware", categoryIcon: "🖥️" },
    { name: "Forgotten Weapons", channelId: "UCrfKGpvbEQXcbe68dzXgJuA", handle: "@ForgottenWeapons", category: "History / Mythology", categorySlug: "history-mythology", categoryIcon: "🏛️" },
    { name: "Level1Techs", channelId: "UCw_X9HgNg2J9p7wRM0FD4bA", handle: "@Level1Techs", category: "Tech News / Hardware", categorySlug: "tech-news-hardware", categoryIcon: "🖥️" },
    { name: "Jeff Geerling", channelId: "UCsd6hP-zzIkCpw8XGw7Osyw", handle: "@JeffGeerling", category: "Coding / Software / AI", categorySlug: "coding-software-ai", categoryIcon: "👨‍💻" },

    // Dropout
    { name: "Dropout", channelId: "UCTcw8GqWQlFcc6ioeJQOMAQ", handle: "@dropout", category: "Comedy", categorySlug: "comedy", categoryIcon: "😂" },
    { name: "Dimension 20", channelId: "UCC8zWIx8aBQme-x1nX9iZ0A", handle: "@dimension20show", category: "Gaming / Challenges", categorySlug: "gaming-challenges", categoryIcon: "🎮" },

    // Means TV
    { name: "1Dime", channelId: "UCa9SFDMtuC-db88NmvFpe7A", handle: "@1Dime", category: "Philosophy / Psychology", categorySlug: "philosophy-psychology", categoryIcon: "🧠" },
    { name: "Empire Files", channelId: "UCG29FnXZm4F5U8xpqs1cs1Q", handle: "@EmpireFiles", category: "World News / Geopolitics", categorySlug: "world-news-geopolitics", categoryIcon: "📰" },
  ];

  // Build full queue of new channels
  const queue = [];
  for (const n of nebulaList) {
    const meta = CATEGORY_MAP[n.name] || { cat: "Video Essays", slug: "video-essays", icon: "✍️" };
    queue.push({
      name: decodeEntities(n.name),
      channelId: n.channelId,
      handle: "",
      avatar: "",
      category: meta.cat,
      categorySlug: meta.slug,
      categoryIcon: meta.icon,
    });
    // Record into resolved cache
    resolved[n.name] = {
      name: n.name,
      channelId: n.channelId,
      handle: "",
      canonicalName: n.name,
      avatar: "",
    };
  }

  for (const p of additionalPlatformCreators) {
    queue.push(p);
    resolved[p.name] = {
      name: p.name,
      channelId: p.channelId,
      handle: p.handle,
      canonicalName: p.name,
      avatar: "",
    };
  }

  await fs.writeFile(RESOLVED_FILE, JSON.stringify(resolved, null, 2));
  console.log(`Prepared ${queue.length} verified creators to ingest.`);

  // Load existing videos from data/videos.js
  const rawData = await fs.readFile(OUT_FILE, "utf8");
  const data = JSON.parse(rawData.replace(/^\/\/.*?\nwindow\.KEPT_DATA\s*=\s*/, "").replace(/;\s*$/, ""));

  const seenIds = new Set(data.videos.map((v) => v.id));
  const newVideos = [];

  // Fetch feeds with 6 concurrent workers
  const CONCURRENCY = 6;
  let finished = 0;
  const worker = async () => {
    while (queue.length > 0) {
      const ch = queue.shift();
      if (!ch) break;
      const vids = await fetchChannelVideos(ch);
      finished++;
      for (const v of vids) {
        if (!seenIds.has(v.id)) {
          seenIds.add(v.id);
          newVideos.push(v);
        }
      }
      if (finished % 25 === 0) {
        console.log(`  Fetched ${finished} feeds... (${newVideos.length} new videos found)`);
      }
      await sleep(120);
    }
  };

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  console.log(`\nNew videos harvested from Nebula + Platforms: ${newVideos.length}`);

  // Calculate scores for new videos
  const now = Date.now();
  for (const v of newVideos) {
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

  // Merge into full catalog
  data.videos = [...data.videos, ...newVideos];
  data.videos.sort((a, b) => b.quality - a.quality);

  // Update counts
  const catCount = {};
  for (const v of data.videos) {
    catCount[v.categorySlug || v.area] = (catCount[v.categorySlug || v.area] || 0) + 1;
  }
  for (const c of data.categories) {
    c.count = catCount[c.id] || 0;
  }
  for (const a of data.areas) {
    a.count = catCount[a.id] || 0;
  }

  data.generated = new Date().toISOString();
  data.source = "heaLTUBE Full Catalog: YouTube Sheets + Nebula + Complexly + Floatplane + Dropout + Means TV";

  await fs.writeFile(
    OUT_FILE,
    `// Generated by pipeline/ingest_nebula_and_platforms.mjs — do not edit by hand\nwindow.KEPT_DATA = ${JSON.stringify(
      data
    )};\n`
  );

  console.log(`\n======================================================`);
  console.log(`SUCCESS! Combined Catalog Size: ${data.videos.length} videos`);
  console.log(`======================================================`);
  for (const cat of data.categories) {
    console.log(`  ${cat.icon} ${cat.label}: ${cat.count} videos`);
  }
}

main().catch(console.error);
