const { chromium } = require('C:/Users/samurai/Documents/Codex/Sundown/node_modules/playwright');

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 375, height: 812 },
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.5 Mobile/15E148 Safari/604.1'
  });
  const page = await context.newPage();
  await page.goto('https://tube.suntown.town/#/v/lADBHDg-JtA', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: 'd:/My Projects/heaLTUBE/scripts/mobile_watch_live.png', fullPage: true });
  await browser.close();
  console.log('Saved mobile_watch_live.png');
})();
