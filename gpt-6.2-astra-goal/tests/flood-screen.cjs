'use strict';

const assert = require('node:assert/strict');
const path = require('node:path'),
  fs = require('node:fs/promises');
const { pathToFileURL } = require('node:url');

async function floodScreen(
  browser,
  url = process.env.GAME_URL || pathToFileURL(path.resolve(__dirname, '../index.html')).href,
) {
  const out = process.env.FLOOD_SHOTS;
  if (out) await fs.mkdir(out, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1184, height: 690 }, deviceScaleFactor: 1 });
  const errors = [];
  page.setDefaultTimeout(130000);
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.error('Page error', e.message);
  });
  page.on('console', (m) => {
    if (m.type() === 'error' && /shader|webgl|three\.webgl/i.test(m.text())) {
      errors.push(m.text());
      console.error(m.text().slice(0, 1600));
    }
  });
  try {
    await page.addInitScript(() => {
      localStorage.setItem(
        'korovany.goal.preferences',
        JSON.stringify({ quality: 'high', sound: true, subtitles: true }),
      );
      const NativeAudio = window.Audio;
      window.floodMedia = [];
      window.Audio = new Proxy(NativeAudio, {
        construct(ctor, args) {
          const media = Reflect.construct(ctor, args);
          floodMedia.push(media);
          return media;
        },
      });
    });
    await page.goto(url);
    await page.locator('#flood-entry:enabled').click();
    await page.waitForFunction(
      () => active && floodRun?.view?.renderer?.info.render.frame > 0 && $('entry-loading').hidden,
      null,
      { timeout: 150000 },
    );
    assert(await page.locator('#flood-route-chart').isVisible());
    const plate = async (name) => {
      if (out)
        await page.screenshot({
          path: path.join(out, name + '.jpg'),
          type: 'jpeg',
          quality: 91,
          timeout: 120000,
        });
    };
    await plate('brief');
    await page.getByRole('button', { name: 'К · Красильня', exact: true }).click();
    await page.locator('#flood-castoff').click();
    await page.waitForFunction(
      () =>
        floodMedia.some((m) => m.src.includes('/flood/sound/intro-elf.mp3') && m.currentTime > 0.04) &&
        floodMedia.some(
          (m) => m.src.includes('/flood/sound/against-the-current.mp3') && m.currentTime > 0.05,
        ),
      null,
      { polling: 110, timeout: 80000 },
    );
    const start = await page.evaluate(() => {
      cancelAnimationFrame(frame);
      window.requestAnimationFrame = () => 0;
      const r = floodRun;
      window.paintBoat = () => {
        r.view.draw(r.boat, 1 / 30);
        floodHud();
      };
      window.advanceBoat = (t, keysToHold = []) => {
        for (const code of keysToHold)
          document.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
        for (let i = 0; i < t; i++) tickFlood(1 / 30);
        for (const code of keysToHold)
          document.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
        paintBoat();
      };
      window.steerBoatShot = (points, lookAt) => {
        const b = r.boat;
        const computeAngle = (x, z) => Math.atan2(x - b.x, b.z - z);
        function relative(yaw) {
          return Math.atan2(Math.sin(yaw - b.yaw), Math.cos(yaw - b.yaw));
        }
        for (const [x, z] of points) {
          for (let i = 0; i < 570 && Math.hypot(x - b.x, z - b.z) > 2.2; i++) {
            const gap = Math.hypot(x - b.x, z - b.z),
              lead = Math.min(0.67, gap / 6);
            const delta = relative(computeAngle(x - b.vx * lead, z - b.vz * lead));
            keys.clear();
            keys.add(Math.abs(delta) > 0.72 ? 'Space' : 'KeyW');
            if (Math.abs(delta - b.turn * 0.17) > 0.035)
              keys.add(delta - b.turn * 0.17 > 0 ? 'KeyD' : 'KeyA');
            tickFlood(1 / 30);
          }
        }
        if (lookAt)
          for (let i = 0; i < 75; i++) {
            const delta = relative(computeAngle(...lookAt));
            keys.clear();
            keys.add('Space');
            if (Math.abs(delta) > 0.04) keys.add(delta > 0 ? 'KeyD' : 'KeyA');
            tickFlood(1 / 30);
          }
        keys.clear();
        for (let i = 0; i < 16; i++) r.view.draw(b, 1 / 30);
        floodHud();
      };
      paintBoat();
      return {
        x: r.boat.x,
        z: r.boat.z,
        tri: r.view.renderer.info.render.triangles,
        meshes: r.view.scene.getObjectsByProperty('isMesh', true).length,
        gl: r.view.renderer.getContext() === world.renderer.getContext(),
        line: $('flood-words').textContent,
        selected: r.target,
      };
    });
    assert(start.gl && start.meshes > 15 && start.tri > 1500, JSON.stringify(start));
    assert.equal(start.selected, 'roof');
    assert(start.line.length > 12);
    await plate('launch-hud');
    const clean = async (name) => {
      const css = await page.addStyleTag({ content: '#flood-ui{visibility:hidden!important}' });
      await plate(name);
      await css.evaluate((el) => el.remove());
    };
    await clean('launch');
    const b1 = await page.evaluate(() => {
      advanceBoat(72, ['KeyW']);
      return [floodRun.boat.x, floodRun.boat.z];
    });
    assert(Math.hypot(b1[0] - start.x, b1[1] - start.z) > 2);
    await page.evaluate(() =>
      steerBoatShot(
        [
          [10, 49],
          [20, 37],
          [21.5, 24],
          [20, 17],
        ],
        [28.4, 7],
      ),
    );
    await clean('dyehouse');
    await plate('dyehouse-hud');
    await page.keyboard.press('v');
    await page.evaluate(() => {
      floodRun.view.draw(floodRun.boat, 0);
    });
    assert.equal(await page.evaluate(() => floodRun.view.cameraMode), 'bow');
    await clean('dyehouse-bow');
    await page.keyboard.press('v');
    await page.keyboard.press('m');
    assert(await page.locator('#flood-route-chart').isVisible());
    await page.locator('[data-flood-destination="mill"]').click();
    assert.equal(await page.evaluate(() => floodRun.target), 'mill');
    await plate('route');
    await page.locator('#flood-back').click();
    await page.evaluate(() =>
      steerBoatShot(
        [
          [22, 8],
          [21, -10],
          [18, -26],
          [12, -39],
          [0, -46],
          [-14, -43],
          [-21, -31],
          [-19, -27],
        ],
        [-29.5, -18],
      ),
    );
    await clean('mill');
    await page.setViewportSize({ width: 390, height: 720 });
    await page.evaluate(() => {
      world.resize();
      paintBoat();
    });
    const fit = await page.evaluate(() =>
      ['flood-target', 'flood-map', 'flood-cargo', 'flood-pause'].map((id) => {
        const r = document.getElementById(id).getBoundingClientRect();
        return r.left >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
      }),
    );
    assert(fit.every(Boolean));
    await plate('narrow');
    assert.deepEqual(errors, []);
    console.log(
      'PASSED river WebGL, live speech and score, route planning, physical rowing, two landscapes and narrow-screen HUD',
      start,
    );
  } finally {
    await page.close();
  }
}
module.exports = floodScreen;
if (require.main === module)
  (async () => {
    const { chromium } = require('playwright'),
      b = await chromium.launch({
        executablePath: process.env.BROWSER_EXECUTABLE,
        args: ['--enable-unsafe-swiftshader'],
      });
    try {
      await floodScreen(b);
    } finally {
      await b.close();
    }
  })().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
