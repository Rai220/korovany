// The shipped application has no test mode, web hooks or runtime packages.
// These tests drive the same classic scripts as index.html in a fresh profile.
const { resolve, join } = require('node:path');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const root = resolve(__dirname, '..');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
function launchOptions() {
  const hardware = process.platform === 'darwin' && !process.env.SOFTWARE;
  return hardware
    ? {
        headless: true,
        channel: 'chromium',
        args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
      }
    : { headless: true, args: ['--enable-unsafe-swiftshader'] };
}
async function testPage(body, opts = {}) {
  // The optional local runner reuses one isolated browser process. Each
  // client still creates a private context and closes it when done.
  const broker = process.env.KOROVANY_TEST_CLIENT;
  if (broker) {
    const url = new URL(broker);
    assert.ok(url.protocol === 'ws:' && url.hostname === '127.0.0.1' && url.port);
  }
  const browser = broker ? await chromium.connect(broker) : await chromium.launch(launchOptions());
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, ...opts });
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.stack));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text().slice(0, 2048));
    });
    page.on('requestfailed', (q) => errors.push('Request failed ' + q.url().slice(0, 144)));
    page.on('request', (q) => {
      if (/^https?:/.test(q.url()) && new URL(q.url()).origin !== new URL(url).origin)
        errors.push('Network ' + q.url().slice(0, 144));
    });
    const url = process.env.GAME_URL || pathToFileURL(join(root, 'index.html')).href;
    await page.goto(url);
    await page.waitForFunction(() => document.getElementById('loading').hidden, null, { timeout: 25000 });
    await page.evaluate(() => document.fonts.ready);
    async function shot(name) {
      if (!process.env.SHOTS) return;
      fs.mkdirSync(process.env.SHOTS, { recursive: true });
      await page.screenshot({ path: join(process.env.SHOTS, name + '.jpg'), quality: 93 });
    }
    const start = async (role) => {
      if (role != null) await page.evaluate((i) => selectRole(i), role);
      // At low scheduling priority even the first software compilation
      // can take over 30 seconds. Allow for boot, then use the usual
      // timeouts for interaction, animation and sound checks.
      const software = !!process.env.SOFTWARE;
      const t = performance.now();
      await page.click('#start', { timeout: software ? 60000 : 30000 });
      if (await page.locator('[data-action=restart]').isVisible()) await page.click('[data-action=restart]');
      await page.waitForFunction(() => game && game.s.time > 0.061, null, {
        timeout: software ? 60000 : 20000,
      });
      if (software) console.log('Software start to first tick (ms)', Math.round(performance.now() - t));
    };
    try {
      await body({ page, shot, start, assert, errors });
    } catch (err) {
      if (errors.length) console.error(errors.slice(0, 4));
      throw err;
    }
    assert.deepEqual(errors, [], 'No exceptions or WebGL errors');
  } finally {
    await browser.close();
  }
}
module.exports = { testPage, root, launchOptions };
