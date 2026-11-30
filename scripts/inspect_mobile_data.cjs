const { chromium } = require('C:/Users/samurai/Documents/Codex/Sundown/node_modules/playwright');

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 375, height: 812 },
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.5 Mobile/15E148 Safari/604.1'
  });
  const page = await context.newPage();
  await page.goto('https://tube.suntown.town/#/v/lADBHDg-JtA', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);

  const data = await page.evaluate(() => {
    const nav = document.querySelector('.watch-page-nav');
    const player = document.querySelector('.player-responsive');
    const meta = document.querySelector('.watch-meta');
    const studio = document.querySelector('.watch-studio-panel');
    const bottomNav = document.querySelector('.mobile-bottom-nav');
    
    return {
      navRect: nav ? nav.getBoundingClientRect() : null,
      playerRect: player ? player.getBoundingClientRect() : null,
      metaRect: meta ? meta.getBoundingClientRect() : null,
      studioRect: studio ? studio.getBoundingClientRect() : null,
      bottomNavVisible: bottomNav ? !bottomNav.hidden && window.getComputedStyle(bottomNav).display !== 'none' : false,
      bodyClasses: document.body.className
    };
  });
  console.log('Mobile Watch Data:', data);
  await browser.close();
})();
