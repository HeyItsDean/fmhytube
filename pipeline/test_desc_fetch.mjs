async function test() {
  const id = 'wP14-UMT3dk';
  const res = await fetch(`https://www.youtube.com/watch?v=${id}`, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept-Language': 'en-US,en;q=0.9'
    }
  });
  const html = await res.text();
  
  const idx = html.indexOf('var ytInitialPlayerResponse =');
  if (idx !== -1) {
    const endIdx = html.indexOf('};', idx);
    const jsonStr = html.slice(idx + 'var ytInitialPlayerResponse ='.length, endIdx + 1);
    try {
      const data = JSON.parse(jsonStr);
      console.log('Title:', data.videoDetails?.title);
      console.log('Author:', data.videoDetails?.author);
      console.log('Views:', data.videoDetails?.viewCount);
      console.log('Desc length:', data.videoDetails?.shortDescription?.length);
      console.log('Desc preview:\n', data.videoDetails?.shortDescription?.slice(0, 500));
    } catch (e) {
      console.error('Parse error:', e.message);
    }
  }
}

test();
