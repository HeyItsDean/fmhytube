import fs from 'node:fs';

const RESOLVED_FILE = 'pipeline/channels_resolved.json';
const NEBULA_FILE = 'pipeline/nebula_all_channels.json';

const resolved = JSON.parse(fs.readFileSync(RESOLVED_FILE, 'utf-8'));
const nebulaChannels = JSON.parse(fs.readFileSync(NEBULA_FILE, 'utf-8'));

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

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
    } catch (e) {
      await sleep(1000 * (attempt + 1));
    }
  }
  return null;
}

async function main() {
  console.log(`Starting Nebula channel resolution...`);
  console.log(`Total Nebula channels: ${nebulaChannels.length}`);

  const toResolve = [];
  for (const ch of nebulaChannels) {
    if (!resolved[ch.title] && !resolved[ch.slug]) {
      toResolve.push(ch);
    }
  }

  console.log(`Unresolved Nebula channels: ${toResolve.length}`);

  const CONCURRENCY = 4;
  let completed = 0;
  let successCount = 0;
  let saveCounter = 0;

  async function worker(id) {
    while (toResolve.length > 0) {
      const ch = toResolve.shift();
      if (!ch) break;
      const res = await resolveChannel(ch.title);
      completed++;
      if (res) {
        resolved[ch.title] = res;
        if (ch.slug && !resolved[ch.slug]) {
          resolved[ch.slug] = res;
        }
        successCount++;
        saveCounter++;
        console.log(`[W${id}][${completed}] SUCCESS: "${ch.title}" -> ${res.handle || res.channelId} (${res.canonicalName})`);
      } else {
        // Try fallback with title + " youtube"
        const fallbackRes = await resolveChannel(ch.title + ' youtube');
        if (fallbackRes) {
          resolved[ch.title] = fallbackRes;
          if (ch.slug && !resolved[ch.slug]) {
            resolved[ch.slug] = fallbackRes;
          }
          successCount++;
          saveCounter++;
          console.log(`[W${id}][${completed}] SUCCESS (FB): "${ch.title}" -> ${fallbackRes.handle || fallbackRes.channelId}`);
        } else {
          console.log(`[W${id}][${completed}] FAILED: "${ch.title}"`);
        }
      }

      if (saveCounter >= 10) {
        fs.writeFileSync(RESOLVED_FILE, JSON.stringify(resolved, null, 2), 'utf-8');
        saveCounter = 0;
      }
      await sleep(350);
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, (_, i) => worker(i + 1)));

  fs.writeFileSync(RESOLVED_FILE, JSON.stringify(resolved, null, 2), 'utf-8');
  console.log(`\nFinished! Successfully resolved ${successCount} new channels. Total resolved cache: ${Object.keys(resolved).length}`);
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
