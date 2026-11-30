const { chromium } = require('C:/Users/samurai/Documents/Codex/Sundown/node_modules/playwright');

(async () => {
  console.log('--- Starting Production Verification ---');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  
  const consoleErrors = [];
  page.on('console', msg => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  // 1. Home Page Verification
  await page.goto('https://tube.suntown.town/#/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);

  // Check Wordmark and Icon
  const wordmarkHtml = await page.$eval('.suntown-wordmark', el => el.outerHTML);
  console.log('✓ Wordmark present');

  // Check Favicon status
  const faviconResponse = await page.goto('https://tube.suntown.town/favicon.ico');
  console.log('✓ Favicon status:', faviconResponse.status(), 'Content-Type:', faviconResponse.headers()['content-type']);

  // Return to home
  await page.goto('https://tube.suntown.town/#/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);

  // Check Serendipity button
  const serendipityBtn = await page.$('#btn-serendipity');
  console.log('✓ Serendipity button exists:', Boolean(serendipityBtn));

  // Check Runtime filter
  const runtimeFilter = await page.$('#runtime-filter');
  console.log('✓ Runtime filter exists:', Boolean(runtimeFilter));

  // 2. Open a video directly (Deep Link with timestamp)
  console.log('\n--- Testing Watch Page & Deep Link ---');
  await page.goto('https://tube.suntown.town/#/v/lADBHDg-JtA?t=140', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);

  const iframeSrc = await page.$eval('#player-iframe', el => el.src);
  console.log('✓ Iframe SRC contains &start=140:', iframeSrc.includes('start=140'));

  // Switch to Scratchpad tab
  await page.click('#tab-btn-scratchpad');
  await page.waitForTimeout(500);

  // Test Obsidian Markdown Live Preview
  console.log('\n--- Testing Obsidian Live Preview ---');
  
  // Switch to Source/Edit mode
  const modeText = await page.$eval('#sp-mode-label', el => el.textContent.trim());
  console.log('Current mode button label:', modeText);
  if (modeText.includes('Edit')) {
    await page.click('#btn-sp-toggle-mode');
    await page.waitForTimeout(300);
  }

  // Type test markdown into source area
  const testMd = `# Live Heading

- First bullet
**Bold text here**

## Sub Section

*Italic emphasis*
- [ ] Research the archive
[02:15] Crucial timestamp
`;

  await page.fill('#scratchpad-source-area', testMd);
  await page.waitForTimeout(600);

  // Toggle to Live Preview
  await page.click('#btn-sp-toggle-mode');
  await page.waitForTimeout(600);

  // Verify Live Preview DOM
  const renderedText = await page.$eval('#scratchpad-live-canvas', el => el.innerText);
  const renderedHtml = await page.$eval('#scratchpad-live-canvas', el => el.innerHTML);

  console.log('Rendered Heading text:', await page.$eval('#scratchpad-live-canvas .obs-h1', el => el.textContent.trim()));
  console.log('Rendered H1 has NO "#":', !await page.$eval('#scratchpad-live-canvas .obs-h1', el => el.textContent.includes('#')));
  console.log('Rendered Bullet has NO "-":', !await page.$eval('#scratchpad-live-canvas .obs-bullet-text', el => el.textContent.includes('-')));
  console.log('Rendered Bold has NO "**":', !await page.$eval('#scratchpad-live-canvas .obs-bold', el => el.textContent.includes('*')));
  console.log('Rendered Italic has NO "*":', !await page.$eval('#scratchpad-live-canvas .obs-italic', el => el.textContent.includes('*')));

  // Check interactive checkbox
  const checkbox = await page.$('#scratchpad-live-canvas .obs-checkbox-widget');
  console.log('✓ Interactive checkbox exists:', Boolean(checkbox));

  // Check timestamp badge
  const tsBadge = await page.$('#scratchpad-live-canvas .obs-ts-badge');
  console.log('✓ Clickable timestamp badge exists:', Boolean(tsBadge));

  // Take screenshot of scratchpad
  await page.locator('#tab-content-scratchpad').screenshot({ path: 'd:/My Projects/heaLTUBE/scripts/verify_scratchpad_live.png' });
  console.log('✓ Saved verify_scratchpad_live.png');

  // 3. Mobile Viewport Test
  console.log('\n--- Testing Mobile Viewport ---');
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('https://tube.suntown.town/#/v/lADBHDg-JtA', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);

  const isWatchingMode = await page.evaluate(() => document.body.classList.contains('watching-mode'));
  const chipsHidden = await page.$eval('#chips-wrapper', el => window.getComputedStyle(el).display === 'none');
  const mastheadHidden = await page.$eval('.masthead', el => window.getComputedStyle(el).display === 'none');
  console.log('✓ Mobile body has watching-mode:', isWatchingMode);
  console.log('✓ Mobile chips hidden in watch mode:', chipsHidden);
  console.log('✓ Mobile masthead hidden in watch mode:', mastheadHidden);

  await page.screenshot({ path: 'd:/My Projects/heaLTUBE/scripts/verify_mobile_watch.png' });
  console.log('✓ Saved verify_mobile_watch.png');

  console.log('\nConsole Errors:', consoleErrors.length ? consoleErrors : 'None');
  await browser.close();
  console.log('--- All verifications complete! ---');
})();
