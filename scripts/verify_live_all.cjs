const { chromium } = require('C:/Users/samurai/Documents/Codex/Sundown/node_modules/playwright');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  console.log('--- Step 1: Verify Logo & Header ---');
  await page.goto('https://tube.suntown.town/#/', { waitUntil: 'networkidle' });
  await page.waitForSelector('.suntown-wordmark', { timeout: 10000 });

  const sunBox = await page.locator('.suntown-wordmark-sun').boundingBox();
  const textBox = await page.locator('.suntown-wordmark-text').boundingBox();
  console.log('Sun icon box:', sunBox);
  console.log('Text box:', textBox);

  const wordmark = page.locator('.suntown-wordmark');
  await wordmark.screenshot({ path: 'D:/My Projects/heaLTUBE/scripts/verified_logo.png' });
  console.log('Captured verified_logo.png');

  console.log('--- Step 2: Verify Duration Filter ---');
  await page.waitForSelector('#runtime-filter', { timeout: 10000 });
  await page.selectOption('#runtime-filter', 'quick');
  await page.waitForTimeout(2000);

  const quickCards = await page.locator('.video-card').count();
  console.log('Quick (<20m) cards count:', quickCards);

  // Check durations on quick cards
  const durations = await page.locator('.card-duration').allInnerTexts();
  console.log('Sample quick durations:', durations.slice(0, 5));

  await page.selectOption('#runtime-filter', 'epic');
  await page.waitForTimeout(2000);
  const epicCards = await page.locator('.video-card').count();
  const epicDurations = await page.locator('.card-duration').allInnerTexts();
  console.log('Epic (90m+) cards count:', epicCards);
  console.log('Sample epic durations:', epicDurations.slice(0, 5));

  console.log('--- Step 3: Verify Study Scratchpad & Live Markdown ---');
  await page.goto('https://tube.suntown.town/#/v/1xI_lsZ4sxI', { waitUntil: 'networkidle' });
  await page.waitForSelector('#tab-btn-scratchpad', { timeout: 10000 });
  await page.click('#tab-btn-scratchpad');
  await page.waitForTimeout(1000);

  // Verify view modes exist
  const liveTab = page.locator('#sp-tab-live');
  const sourceTab = page.locator('#sp-tab-source');
  const liveCanvas = page.locator('#scratchpad-live-canvas');
  const sourceArea = page.locator('#scratchpad-source-area');

  console.log('Live tab visible:', await liveTab.isVisible());
  console.log('Source tab visible:', await sourceTab.isVisible());
  console.log('Live canvas visible:', await liveCanvas.isVisible());

  // Click into source to insert test markdown
  await sourceTab.click();
  await page.waitForTimeout(500);
  console.log('Source area visible after click:', await sourceArea.isVisible());

  await sourceArea.fill('# Quantum Mechanics\n\n- [x] Wave-particle duality\n- [ ] Schrodinger equation\n\n**Key Finding**: Entanglement is instantaneous.\n*Field*: Theoretical Physics\n\n[05:20] Wave function collapse');
  await page.waitForTimeout(600);

  // Switch to Live Preview
  await liveTab.click();
  await page.waitForTimeout(600);
  console.log('Switched to Live Preview');

  // Verify elements in Live Preview
  const h1 = await liveCanvas.locator('.obs-h1').innerText();
  const boldText = await liveCanvas.locator('.obs-bold').innerText();
  const checkedBox = await liveCanvas.locator('.obs-checkbox-widget[checked]').count();
  const tsBadge = await liveCanvas.locator('.obs-ts-badge').innerText();

  console.log('Rendered H1:', h1);
  console.log('Rendered Bold:', boldText);
  console.log('Checked box count:', checkedBox);
  console.log('Rendered Timestamp Badge:', tsBadge);

  // Take screenshot of scratchpad
  const scratchpadPanel = page.locator('.watch-studio-panel');
  await scratchpadPanel.screenshot({ path: 'D:/My Projects/heaLTUBE/scripts/verified_scratchpad.png' });
  console.log('Captured verified_scratchpad.png');

  console.log('Total console/page errors:', errors.length);
  if (errors.length > 0) {
    console.log('Errors:', errors);
  }

  await browser.close();
  console.log('--- ALL VERIFICATIONS COMPLETE ---');
})();
