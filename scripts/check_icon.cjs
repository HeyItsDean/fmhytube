const { chromium } = require('C:/Users/samurai/Documents/Codex/Sundown/node_modules/playwright');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto('https://tube.suntown.town/#/', { waitUntil: 'networkidle' });
  
  const iconBox = await page.$eval('.suntown-wordmark-sun', el => {
    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    return {
      width: rect.width,
      height: rect.height,
      cssWidth: style.width,
      cssHeight: style.height,
      src: el.src,
      naturalWidth: el.naturalWidth,
      naturalHeight: el.naturalHeight
    };
  });
  console.log('Icon Box:', iconBox);
  
  const wordmarkBox = await page.$eval('.suntown-wordmark-text', el => {
    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    return {
      width: rect.width,
      height: rect.height,
      fontSize: style.fontSize
    };
  });
  console.log('Wordmark Box:', wordmarkBox);
  
  await browser.close();
})();
