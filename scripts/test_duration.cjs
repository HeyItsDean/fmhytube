const { chromium } = require('C:/Users/samurai/Documents/Codex/Sundown/node_modules/playwright');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

  const networkRequests = [];
  page.on('request', req => {
    if (req.url().includes('/api/feed')) {
      networkRequests.push(req.url());
    }
  });

  const logs = [];
  page.on('console', msg => logs.push(msg.text()));
  page.on('pageerror', err => logs.push('ERROR: ' + err.message));

  await page.goto('https://tube.suntown.town/#/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);

  console.log('Initial requests:', networkRequests);

  // Select < 20m (quick)
  networkRequests.length = 0;
  await page.selectOption('#runtime-filter', 'quick');
  await page.waitForTimeout(1500);

  console.log('After selecting quick:', networkRequests);
  const quickCards = await page.$$eval('.video-card', els => els.length);
  console.log('Quick cards count:', quickCards);

  // Inspect durations of first 5 cards
  const durations = await page.$$eval('.card-duration-badge', els => els.slice(0, 5).map(e => e.textContent));
  console.log('Quick card durations:', durations);

  console.log('Logs:', logs);
  await browser.close();
})();
