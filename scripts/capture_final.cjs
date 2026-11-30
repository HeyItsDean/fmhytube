const { chromium } = require('C:/Users/samurai/Documents/Codex/Sundown/node_modules/playwright');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

  // 1. Logo
  await page.goto('https://tube.suntown.town/#/', { waitUntil: 'networkidle' });
  await page.waitForSelector('.suntown-wordmark', { timeout: 10000 });
  const wordmark = page.locator('.suntown-wordmark');
  await wordmark.screenshot({ path: 'D:/My Projects/heaLTUBE/scripts/logo_final.png' });
  console.log('Saved logo_final.png');

  // 2. Scratchpad with User's Exact Content
  await page.goto('https://tube.suntown.town/#/v/1xI_lsZ4sxI', { waitUntil: 'networkidle' });
  await page.waitForSelector('#tab-btn-scratchpad', { timeout: 10000 });
  await page.click('#tab-btn-scratchpad');
  await page.waitForTimeout(500);

  // Switch to markdown to enter the text
  await page.click('#sp-tab-source');
  await page.waitForTimeout(300);
  const sourceArea = page.locator('#scratchpad-source-area');
  await sourceArea.fill('# test\n\n- test\n**test**\n\n## test\n\n*italic*');
  await page.waitForTimeout(500);

  // Switch to Live Preview
  await page.click('#sp-tab-live');
  await page.waitForTimeout(500);

  const scratchpad = page.locator('.watch-studio-panel');
  await scratchpad.screenshot({ path: 'D:/My Projects/heaLTUBE/scripts/scratchpad_final.png' });
  console.log('Saved scratchpad_final.png');

  await browser.close();
})();
