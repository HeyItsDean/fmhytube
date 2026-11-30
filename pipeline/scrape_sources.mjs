async function inspectMeansTV() {
  const res = await fetch("https://means.tv", {
    headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
  });
  const html = await res.text();
  
  // Find titles or show links
  const titles = [...html.matchAll(/class="[^"]*card-title[^"]*"[^>]*>([\s\S]*?)<\/h[2-4]>/gi)]
    .map(m => m[1].replace(/<[^>]+>/g, '').trim());
  console.log("Means TV titles:", titles.slice(0, 20));
}

inspectMeansTV();
