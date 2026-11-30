async function inspectChannel() {
  const res = await fetch('https://content.api.nebula.app/video_channels/?page_size=2');
  const data = await res.json();
  console.log('Total count or next:', data.next);
  console.log('Sample channel keys:', Object.keys(data.results[0]));
  console.log('Sample channel 0:', JSON.stringify(data.results[0], null, 2));
}

inspectChannel();
