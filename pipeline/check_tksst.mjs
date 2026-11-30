async function checkTKSST() {
  try {
    const res = await fetch('https://thekidshouldseethis.com/feed', { headers: { 'User-Agent': 'Mozilla/5.0' } });
    console.log('TKSST feed status:', res.status);
    const text = await res.text();
    console.log('TKSST feed length:', text.length);
    const ytMatches = [...text.matchAll(/youtube\.com\/(?:watch\?v=|embed\/)([a-zA-Z0-9_-]{11})/g)].map(m => m[1]);
    console.log('YouTube video IDs on TKSST feed:', [...new Set(ytMatches)]);
  } catch (e) {
    console.log('TKSST err:', e.message);
  }
}
checkTKSST();
