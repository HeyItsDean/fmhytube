/**
 * heaLTUBE / Kept - Uncapped Channel Ingestion Pipeline
 * Ingests 100% of channels from the Google Sheet (570 channels across 24 categories)
 * Fetches their public RSS feeds, filters Shorts, and generates data/videos.js.
 */

import fs from "node:fs/promises";
import path from "node:path";

const ROOT = process.cwd();
const CHANNELS_CAT_FILE = path.join(ROOT, "pipeline", "channels_by_category.json");
const RESOLVED_FILE = path.join(ROOT, "pipeline", "channels_resolved.json");
const OUT_FILE = path.join(ROOT, "data", "videos.js");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function loadResolved() {
  try {
    const raw = await fs.readFile(RESOLVED_FILE, "utf8");
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

async function saveResolved(data) {
  await fs.writeFile(RESOLVED_FILE, JSON.stringify(data, null, 2));
}

// Scrape YouTube search to find channelId, handle, and avatar with retries
async function resolveChannel(name, tries = 3) {
  for (let attempt = 0; attempt < tries; attempt++) {
    try {
      const url = "https://www.youtube.com/results?search_query=" + encodeURIComponent(name);
      const res = await fetch(url, {
        signal: AbortSignal.timeout(7000),
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          "Accept-Language": "en-US,en;q=0.9",
        },
      });
      if (!res.ok) {
        await sleep(800 * (attempt + 1));
        continue;
      }
      const html = await res.text();

      const idMatch =
        html.match(/"channelRenderer":\{"channelId":"([^"]+)"/) ||
        html.match(/"browseId":"(UC[a-zA-Z0-9_-]{22})"/);
      const handleMatch = html.match(/"canonicalBaseUrl":"\/(@[^"]+)"/);
      const titleMatch = html.match(/"channelRenderer":\{[^}]*"title":\{"simpleText":"([^"]+)"\}/);
      const avatarMatch = html.match(/"channelRenderer":\{[^}]*"thumbnails":\[\{"url":"([^"]+)"/);

      if (idMatch && idMatch[1]) {
        return {
          name,
          channelId: idMatch[1],
          handle: handleMatch ? handleMatch[1] : "",
          canonicalName: titleMatch ? titleMatch[1] : name,
          avatar: avatarMatch
            ? avatarMatch[1].replace(/=s\d+.*$/, "=s88-c-k-c0x00ffffff-no-rj")
            : "",
        };
      }
    } catch {
      await sleep(1000 * (attempt + 1));
    }
  }
  return null;
}

// Fetch and parse channel RSS feed with retries & shorts filtering
async function fetchChannelVideos(channel, tries = 2) {
  const url = `https://www.youtube.com/feeds/videos.xml?channel_id=${channel.channelId}`;
  for (let attempt = 0; attempt < tries; attempt++) {
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(8000),
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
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
        const author = entry.match(/<author>\s*<name>(.*?)<\/name>/)?.[1] || channel.canonicalName;
        const views = parseInt(entry.match(/<media:statistics views="(\d+)"/)?.[1] || "0", 10);
        const desc = entry.match(/<media:description>([\s\S]*?)<\/media:description>/)?.[1] || "";
        const link = entry.match(/<link rel="alternate" href="([^"]+)"/)?.[1] || "";

        if (videoId && title) {
          const titleText = decodeEntities(title);
          const descText = decodeEntities(desc);

          // Exclude YouTube Shorts (allow genuine short films/stories)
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
      await sleep(800);
    }
  }
  return [];
}

function decodeEntities(str) {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(dec));
}

function cleanCategory(raw) {
  const emojiMatch = raw.match(/[\p{Emoji_Presentation}\p{Extended_Pictographic}]/u);
  const icon = emojiMatch ? emojiMatch[0] : "📺";
  const name = raw.replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}]/gu, "").trim();
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return { name, slug, icon };
}

async function main() {
  console.log("=== heaLTUBE Uncapped Channel Ingestion Pipeline ===");

  const catData = JSON.parse(await fs.readFile(CHANNELS_CAT_FILE, "utf8"));
  const resolved = await loadResolved();

  const toResolve = [];
  const categoriesMeta = [];

  // Ingest ALL channels across ALL categories (uncapped)
  for (const [rawCat, channelNames] of Object.entries(catData)) {
    const { name, slug, icon } = cleanCategory(rawCat);
    categoriesMeta.push({ id: slug, label: name, icon, count: 0 });

    for (const chName of channelNames) {
      if (!chName.trim()) continue;
      toResolve.push({
        rawName: chName.trim(),
        category: name,
        categorySlug: slug,
        categoryIcon: icon,
      });
    }
  }

  console.log(`Targeting all ${toResolve.length} channels across ${categoriesMeta.length} categories.`);
  console.log(`Already resolved channels in cache: ${Object.keys(resolved).length}`);

  // Resolve remaining channels using concurrent workers
  const unresolvedItems = toResolve.filter((item) => !resolved[item.rawName]);
  console.log(`Remaining channels to resolve: ${unresolvedItems.length}`);

  if (unresolvedItems.length > 0) {
    const CONCURRENCY = 3;
    let completed = 0;
    let newSaves = 0;

    const worker = async (id) => {
      while (unresolvedItems.length > 0) {
        const item = unresolvedItems.shift();
        if (!item) break;
        const res = await resolveChannel(item.rawName);
        completed++;
        if (res) {
          resolved[item.rawName] = res;
          newSaves++;
          console.log(`[W${id}][${completed}/${completed + unresolvedItems.length}] ${item.rawName} -> OK (${res.handle || res.channelId})`);
        } else {
          console.log(`[W${id}][${completed}/${completed + unresolvedItems.length}] ${item.rawName} -> FAILED`);
        }
        if (newSaves % 10 === 0) await saveResolved(resolved);
        await sleep(400);
      }
    };

    await Promise.all(Array.from({ length: CONCURRENCY }, (_, i) => worker(i + 1)));
    await saveResolved(resolved);
  }

  console.log(`\nAll channel resolutions complete. Total resolved: ${Object.keys(resolved).length}`);

  // Fetch RSS feeds for ALL resolved channels with 6 concurrent workers
  console.log("\nFetching RSS feeds for all channels...");
  const allVideos = [];
  const seenVideoIds = new Set();
  const catCount = {};

  const channelsToFetch = toResolve.filter((item) => resolved[item.rawName]?.channelId);
  console.log(`Fetching from ${channelsToFetch.length} active channel feeds...`);

  const FEED_CONCURRENCY = 6;
  const feedQueue = [...channelsToFetch];
  let fetchedFeeds = 0;

  const feedWorker = async () => {
    while (feedQueue.length > 0) {
      const item = feedQueue.shift();
      if (!item) break;
      const res = resolved[item.rawName];
      if (!res || !res.channelId) continue;

      const channelWithCat = {
        ...res,
        category: item.category,
        categorySlug: item.categorySlug,
        categoryIcon: item.categoryIcon,
      };

      const vids = await fetchChannelVideos(channelWithCat);
      fetchedFeeds++;
      if (fetchedFeeds % 40 === 0) {
        console.log(`  Fetched ${fetchedFeeds}/${channelsToFetch.length} channel feeds... (Videos so far: ${allVideos.length})`);
      }

      for (const v of vids) {
        if (!seenVideoIds.has(v.id)) {
          seenVideoIds.add(v.id);
          allVideos.push(v);
          catCount[v.categorySlug] = (catCount[v.categorySlug] || 0) + 1;
        }
      }
      await sleep(100);
    }
  };

  await Promise.all(Array.from({ length: FEED_CONCURRENCY }, () => feedWorker()));

  console.log(`\nHarvested ${allVideos.length} total long-form videos.`);

  // Calculate quality & relevance scoring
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

  // Sort by quality descending
  allVideos.sort((a, b) => b.quality - a.quality);

  for (const cat of categoriesMeta) {
    cat.count = catCount[cat.id] || 0;
  }

  const payload = {
    generated: new Date().toISOString(),
    source: "Complete Uncapped Curated Channel Roster (Google Sheets, 570 channels) via YouTube RSS",
    categories: categoriesMeta,
    areas: categoriesMeta,
    videos: allVideos,
  };

  await fs.mkdir(path.dirname(OUT_FILE), { recursive: true });
  await fs.writeFile(
    OUT_FILE,
    `// Generated by pipeline/ingest.mjs — do not edit by hand\nwindow.KEPT_DATA = ${JSON.stringify(
      payload
    )};\n`
  );

  console.log(`\n======================================================`);
  console.log(`SUCCESS: Ingested uncapped catalog: ${allVideos.length} videos into data/videos.js`);
  console.log(`======================================================`);
  for (const cat of categoriesMeta) {
    console.log(`  ${cat.icon} ${cat.label}: ${cat.count} videos`);
  }
}

main().catch((err) => {
  console.error("Pipeline failed:", err);
  process.exit(1);
});
