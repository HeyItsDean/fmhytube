async function test() {
  const res = await fetch('https://www.youtube.com/@CuriousArchive/videos', {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept-Language': 'en-US,en;q=0.9'
    }
  });
  const html = await res.text();
  const m = html.match(/var ytInitialData = ({.*?});<\/script>/s);
  if (m) {
    const data = JSON.parse(m[1]);
    const str = JSON.stringify(data);
    const videoIds = [...new Set([...str.matchAll(/"videoId":"([a-zA-Z0-9_-]{11})"/g)].map(x => x[1]))];
    console.log('Unique video IDs found on channel /videos page:', videoIds.length);
  } else {
    console.log('No ytInitialData match');
  }
}
test();
