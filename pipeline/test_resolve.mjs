async function resolveChannel(name) {
  const url = "https://www.youtube.com/results?search_query=" + encodeURIComponent(name);
  const res = await fetch(url, {
    signal: AbortSignal.timeout(7000),
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      "Accept-Language": "en-US,en;q=0.9",
    },
  });
  if (!res.ok) return null;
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
  return null;
}

async function test() {
  const testNames = ['Abby Cox', 'Alexis Dahl', 'acollieralso', 'Alice Cappelle', 'Aimee Nolte Music', 'Austin McConnell'];
  for (const name of testNames) {
    const res = await resolveChannel(name);
    console.log(name, '->', res?.channelId, res?.canonicalName, res?.handle);
  }
}

test();
