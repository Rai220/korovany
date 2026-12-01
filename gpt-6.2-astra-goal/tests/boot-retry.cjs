'use strict';

const assert = require('node:assert/strict');

module.exports = async function checkLoaderRecovery(browser, url) {
  const deliveryScript = (u) => u.pathname.endsWith('/delivery.js');
  const unavailable = {
    status: 503,
    contentType: 'text/plain',
    headers: { 'Cache-Control': 'no-store' },
    body: 'Temporarily unavailable',
  };
  async function verifyMenu(page) {
    await page.locator('#flood-entry:enabled').waitFor();
    assert.equal(await page.locator('#role-begin').isEnabled(), true);
    assert.equal(await page.locator('#begin').isEnabled(), true);
    assert.equal(await page.evaluate(() => typeof postBell), 'function');
    assert.equal(await page.evaluate(() => document.querySelector('#post-bell').onclick === postBell), true);
    const faction = page.locator('#factions button').nth(1);
    await faction.click();
    assert.equal(await faction.getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('.title-scene').getAttribute('data-side'), '1');
    assert.equal(await page.locator('#menu-error').isVisible(), false);
  }
  for (const persistent of [false, true]) {
    const page = await browser.newPage();
    page.setDefaultTimeout(90000);
    const runtimeErrors = [];
    page.on('pageerror', (error) => runtimeErrors.push(error.message));
    let attempts = 0;
    await page.addInitScript(() => {
      const key = 'qaDocumentCount';
      sessionStorage.setItem(key, String(Number(sessionStorage.getItem(key)) + 1));
    });
    const intercept = async (route) => {
      attempts++;
      if (persistent || attempts === 1) await route.fulfill(unavailable);
      else await route.continue();
    };
    try {
      await page.route(deliveryScript, intercept);
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
      if (persistent) {
        const retry = page.locator('#role-begin:enabled').filter({ hasText: 'Повторить загрузку' });
        await retry.waitFor();
        assert.ok(await page.locator('#menu-error').isVisible());
        assert.ok(await page.locator('#flood-entry').isDisabled());
        assert.ok(attempts > 1, 'The loader should attempt automatic recovery before offering manual retry');
        await page.unroute(deliveryScript, intercept);
        await retry.click();
      }
      await verifyMenu(page);
      if (!persistent) {
        assert.ok(attempts >= 2, 'The failed script must be requested again');
        assert.equal(await page.evaluate(() => sessionStorage.getItem('qaDocumentCount')), '1');
      }
      assert.deepEqual(runtimeErrors, []);
      console.log('PASS', persistent ? 'manual retry after repeated 503' : 'same-page recovery from transient 503', { attempts });
    } finally {
      await page.close();
    }
  }
};

if (require.main === module)
  (async () => {
    const { chromium } = require('playwright');
    const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE });
    try {
      await module.exports(browser, process.env.GAME_URL || 'http://localhost:8000/gpt-6.2-astra-goal/');
    } finally {
      await browser.close();
    }
  })().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
