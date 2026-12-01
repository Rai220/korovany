'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
async function floodTouch(browser) {
  const p = await browser.newPage({
    viewport: { width: 740, height: 390 },
    deviceScaleFactor: 1,
    hasTouch: true,
    isMobile: true,
  });
  p.setDefaultTimeout(120000);
  const errors = [],
    network = [];
  p.on('pageerror', (e) => errors.push(e.message));
  try {
    await p.addInitScript(() =>
      localStorage.setItem('korovany.goal.preferences', JSON.stringify({ quality: 'light', sound: false })),
    );
    await p.route(/^https?:\/\//, (route) => {
      network.push(route.request().url());
      return route.abort();
    });
    await p.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
    await p.locator('#flood-entry:enabled').tap();
    await p.locator('#flood-castoff').tap();
    await p.waitForFunction(() => active && floodRun?.briefed && $('entry-loading').hidden);
    await p.evaluate(() => cancelAnimationFrame(frame));
    const device = await p.context().newCDPSession(p);
    const paddle = p.locator('[data-flood-key="KeyW"]'),
      box = await paddle.boundingBox();
    assert((await paddle.isVisible()) && box.width >= 44 && box.height >= 44);
    const start = await p.evaluate(() => [floodRun.boat.x, floodRun.boat.z]);
    await device.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2, id: 0 }],
    });
    const move = await p.evaluate(() => {
      const pressed = keys.has('KeyW');
      for (let i = 0; i < 140; i++) tickFlood(1 / 60);
      return { pressed, x: floodRun.boat.x, z: floodRun.boat.z };
    });
    await device.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    assert(move.pressed && Math.hypot(move.x - start[0], move.z - start[1]) > 2, JSON.stringify(move));
    assert(!(await p.evaluate(() => keys.has('KeyW'))));
    await p.locator('#flood-map').tap();
    await p.locator('[data-flood-destination="loft"]').tap();
    assert.equal(await p.evaluate(() => floodRun.target), 'loft');
    await p.locator('#flood-back').tap();
    await p.locator('#flood-pause').tap();
    await p.locator('#flood-save').tap();
    assert.match(await p.locator('#flood-save').textContent(), /сохранён/);
    assert.deepEqual(network, []);
    assert.deepEqual(errors, []);
    console.log(
      'PASS offline file URL, physical touch row/release, chart, saving and zero network requests',
      move,
    );
  } finally {
    await p.close();
  }
}
module.exports = floodTouch;
if (require.main === module)
  (async () => {
    const { chromium } = require('playwright'),
      b = await chromium.launch({
        executablePath: process.env.BROWSER_EXECUTABLE,
        args: ['--enable-unsafe-swiftshader'],
      });
    try {
      await floodTouch(b);
    } finally {
      await b.close();
    }
  })().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
