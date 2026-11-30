const { chromium } = require('C:/Users/samurai/Documents/Codex/Sundown/node_modules/playwright');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto('https://tube.suntown.town/#/');
  const icon = await page.locator('.suntown-wordmark');
  await icon.screenshot({ path: 'd:/My Projects/heaLTUBE/scripts/wordmark_live.png' });
  await browser.close();
  console.log('Saved wordmark_live.png');
})();
