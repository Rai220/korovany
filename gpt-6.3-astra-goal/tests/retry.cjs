// Standalone HTTP test. Exercise the shipped loader in one tab. Only the
// server injects failures; browser storage, timers and game scripts stay real.
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { readFile } = require('node:fs/promises');
const { createServer } = require('node:http');
const { extname, resolve, sep } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const { launchOptions } = require('./browser.cjs');

const root = resolve(__dirname, '..');
const interrupted = '/src/depths.js';
const breakOn = new Set([1, 3, 4]);
const served = [];
const failed = [];
const errors = [];
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};
let documents = 0;
const server = createServer(async (req, res) => {
  try {
    const name = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    const file = resolve(root, '.' + name);
    if (
      !file.startsWith(root + sep) ||
      name.includes('..') ||
      !/^\/(index\.html|[^/]+\.css|(?:assets|src)\/.+)$/.test(name)
    )
      throw Error('Unexpected request ' + name);
    if (name === '/index.html') {
      if (++documents > 5) throw Error('Loader kept reloading');
    }
    res.setHeader(
      'Cache-Control',
      name === interrupted || name === '/index.html' ? 'no-store' : 'private, max-age=300, immutable'
    );
    res.setHeader('Content-Type', types[extname(file)] || 'application/octet-stream');
    const bytes = await readFile(file);
    if (name === interrupted) {
      served.push(documents);
      if (breakOn.has(documents)) {
        // A clean header followed by a truncated body is observable as
        // a network error. Closing before headers could trigger a browser retry.
        res.setHeader('Content-Length', bytes.length);
        res.setHeader('Connection', 'close');
        res.end(bytes.subarray(0, 24));
        return;
      }
    }
    res.end(bytes);
  } catch (err) {
    errors.push(err.message);
    res.writeHead(404);
    res.end();
  }
});

async function ready(page, expected) {
  await page.waitForFunction(
    () =>
      window.valleyLoader &&
      !window.valleyLoader.failed() &&
      document.querySelector('#loading')?.hidden &&
      document.querySelector('#start')?.textContent.trim()
  );
  assert.equal(documents, expected);
  assert.equal(await page.evaluate(() => sessionStorage.getItem('korovany.boot-retry')), null);
  assert.equal(await page.locator('#loading button').count(), 0);
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.evaluate(() => menuView.id), 0, 'Recovered menu responds to navigation');
  await page.keyboard.press('ArrowUp');
  assert.equal(await page.evaluate(() => menuView.id), 3);
  // Leave room for a mistakenly scheduled second retry to fire.
  await page.waitForTimeout(1175);
  assert.equal(documents, expected, 'Extra reload after successful startup');
}

(async () => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const origin = 'http://127.0.0.1:' + server.address().port;
    const browser = await chromium.launch({ ...launchOptions(), headless: true, timeout: 30000 });
    try {
      const page = await browser.newPage({ viewport: { width: 960, height: 620 }, locale: 'ru-RU' });
      page.setDefaultTimeout(25000);
      page.on('pageerror', (err) => errors.push(err.message));
      page.on('requestfailed', (q) => {
        if (new URL(q.url()).pathname === interrupted) failed.push(documents);
        else errors.push('Failed request ' + q.url().slice(0, 120));
      });
      page.on('request', (q) => {
        if (/^https?:/.test(q.url()) && new URL(q.url()).origin !== origin)
          errors.push('Unexpected network origin ' + new URL(q.url()).origin);
      });
      await page.goto(origin + '/index.html', { waitUntil: 'commit' });
      await ready(page, 2);
      assert.deepEqual(failed, [1]);
      assert.deepEqual(served, [1, 2]);
      console.log('One truncated script, one automatic reload, interactive menu and retry flag reset.');

      // A second outage in the same tab. The first failure should retry,
      // and the next should wait for a user action.
      await page.reload({ waitUntil: 'commit' });
      const retry = page.locator('#loading').getByRole('button', { name: 'Повторить загрузку' });
      await retry.waitFor({ state: 'visible' });
      assert.equal(documents, 4);
      assert.equal(await page.evaluate(() => window.valleyLoader.failed()), true);
      assert.equal(await page.evaluate(() => sessionStorage.getItem('korovany.boot-retry')), '1');
      assert.match(await page.locator('#loading').innerText(), /Часть игры не загрузилась/);
      // Wait past the loader's 900 ms auto-reload interval, then ensure
      // there has been no third request and that the retry is clickable.
      await page.waitForTimeout(1450);
      assert.equal(documents, 4, 'Unexpected extra automatic reload');
      assert.deepEqual(failed, [1, 3, 4]);
      assert.deepEqual(served, [1, 2, 3, 4]);
      assert.ok(await retry.isVisible());
      await retry.click();
      await ready(page, 5);
      assert.deepEqual(served, [1, 2, 3, 4, 5]);
      assert.deepEqual(failed, [1, 3, 4]);
      assert.deepEqual(errors, []);
      console.log('Two truncated scripts, no reload loop. Manual retry restored menu.', {
        documents,
        failed,
      });
    } finally {
      await browser.close();
    }
  } finally {
    server.close();
    server.closeAllConnections?.();
  }
})().catch((err) => {
  console.error({ documents, served, failed, errors: errors.slice(0, 5) }, err);
  process.exitCode = 1;
});
