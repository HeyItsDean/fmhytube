async function checkAeon() {
  try {
    const res = await fetch('https://aeon.co/videos', { headers: { 'User-Agent': 'Mozilla/5.0' } });
    console.log('Aeon status:', res.status);
    const html = await res.text();
    console.log('Aeon html length:', html.length);
    // Look for links or video data
    const ytMatches = [...html.matchAll(/youtube\.com\/[^\s"']+/g)].map(m => m[0]);
    console.log('YouTube links on Aeon:', ytMatches.slice(0, 10));
  } catch (e) {
    console.log('Aeon err:', e.message);
  }
}
checkAeon();
