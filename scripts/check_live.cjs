const { chromium } = require('C:/Users/samurai/Documents/Codex/Sundown/node_modules/playwright');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const logs = [];
  page.on('console', msg => logs.push(msg.text()));
  page.on('pageerror', err => logs.push('ERROR: ' + err.message));
  
  await page.goto('https://tube.suntown.town/#/v/DBHdg-JIA', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);
  
  console.log('URL:', page.url());
  console.log('LOGS:', logs);
  const watchHidden = await page.$eval('#watch-view', el => el.hidden);
  const chipsDisplay = await page.$eval('#chips-wrapper', el => el.style.display);
  const appHidden = await page.$eval('#app', el => el.hidden);
  console.log('watchHidden:', watchHidden);
  console.log('chipsDisplay:', chipsDisplay);
  console.log('appHidden:', appHidden);
  
  await page.screenshot({ path: 'd:/My Projects/heaLTUBE/scripts/test_screen.png' });
  await browser.close();
})();
