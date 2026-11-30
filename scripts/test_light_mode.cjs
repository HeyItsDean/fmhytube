const { chromium } = require('C:/Users/samurai/Documents/Codex/Sundown/node_modules/playwright');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

  await page.goto('https://tube.suntown.town/#/v/1xI_lsZ4sxI', { waitUntil: 'networkidle' });
  await page.waitForSelector('#tab-btn-scratchpad', { timeout: 10000 });
  await page.click('#tab-btn-scratchpad');
  await page.waitForTimeout(500);

  // Switch to light mode
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-theme', 'light');
  });
  await page.waitForTimeout(300);

  // Fill in test markdown
  await page.click('#sp-tab-source');
  await page.waitForTimeout(200);
  await page.locator('#scratchpad-source-area').fill('# Quantum Mechanics\n\n- [x] Wave-particle duality\n- [ ] Schrodinger equation\n\n**Key Finding**: Entanglement is instantaneous.\n*Field*: Theoretical Physics\n\n`const h = 6.626e-34;`\n\n[05:20] Wave function collapse');
  await page.waitForTimeout(300);

  // Switch to Live Preview
  await page.click('#sp-tab-live');
  await page.waitForTimeout(500);

  const panel = page.locator('.watch-studio-panel');
  await panel.screenshot({ path: 'D:/My Projects/heaLTUBE/scripts/scratchpad_light_before.png' });
  console.log('Saved scratchpad_light_before.png');

  await browser.close();
})();
