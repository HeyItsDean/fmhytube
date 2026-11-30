const { chromium } = require('C:/Users/samurai/Documents/Codex/Sundown/node_modules/playwright');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const logs = [];
  page.on('console', msg => logs.push(msg.text()));
  page.on('pageerror', err => logs.push('ERROR: ' + err.message));

  await page.goto('https://tube.suntown.town/#/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);

  const appHtml = await page.$eval('#app', el => el.innerHTML);
  const cardsCount = await page.$$eval('.video-card', els => els.length);
  const appHidden = await page.$eval('#app', el => el.hidden);
  const appComputedStyle = await page.$eval('#app', el => window.getComputedStyle(el).display);
  const preloadWatching = await page.evaluate(() => document.documentElement.classList.contains('preload-watching'));
  const watchingMode = await page.evaluate(() => document.body.classList.contains('watching-mode'));

  console.log('Cards count:', cardsCount);
  console.log('appHidden attribute:', appHidden);
  console.log('app display computed style:', appComputedStyle);
  console.log('preloadWatching:', preloadWatching);
  console.log('watchingMode:', watchingMode);
  console.log('appHtml snippet:', appHtml.slice(0, 500));
  console.log('Logs:', logs);

  await page.screenshot({ path: 'd:/My Projects/heaLTUBE/scripts/home_debug.png' });
  await browser.close();
})();
