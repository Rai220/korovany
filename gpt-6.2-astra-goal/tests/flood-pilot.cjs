'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { helm, east, west, site } = require('./flood-sim.cjs');

module.exports = async function checkFloodPilot(
  browser,
  url = process.env.GAME_URL || pathToFileURL(path.resolve(__dirname, '../index.html')).href,
) {
  const page = await browser.newPage({ viewport: { width: 920, height: 630 } });
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const click = async (id) => page.locator('#' + id + ':enabled').click();

  // Hold the game's own render loop once the genuine first world frame is on screen.
  // Playwright and the browser still have their native animation clock and input handling.
  async function manualClock() {
    await page.waitForFunction(
      () => active && floodRun && world.renderer.info.render.frame > 0 && $('entry-loading').hidden,
    );
    await page.evaluate(() => {
      cancelAnimationFrame(frame);
      window.qaHoldFrames = true;
    });
  }

  async function sail(points) {
    const report = await page.evaluate((list) => {
      const r = floodRun,
        b = r.boat,
        channels = new Set();
      if ($('dialog').open || b.phase !== 'active')
        throw Error('Cannot row now · ' + $('dialog-title').textContent);
      for (let i = 0; i < list.length; i++) {
        const w = list[i],
          stop = i === list.length - 1;
        const arrived = () =>
          Math.hypot(w.x - b.x, w.z - b.z) <= (stop ? 2.95 : 2.65) && (!stop || FloodSim.speed(b) < 2.5);
        for (let j = 0; j < 1600 && !arrived() && b.phase === 'active'; j++) {
          const controls = window.qaFloodHelm(b, w, stop);
          const wanted = [];
          if (controls.throttle > 0) wanted.push('KeyW');
          if (controls.steer) wanted.push(controls.steer > 0 ? 'KeyD' : 'KeyA');
          if (controls.brake) wanted.push('Space');
          window.qaPressed(wanted);
          tickFlood(1 / 60);
          tickFlood(1 / 60);
          if (j % 12 === 0) channels.add(FloodSim.channel(b.x, b.z));
        }
        if (!arrived())
          throw Error(
            'Missed route ' +
              JSON.stringify({ w, x: b.x, z: b.z, phase: b.phase, hull: b.hull, time: b.time }),
          );
      }
      window.qaPressed([]);
      return { pos: [b.x, b.z], channels: [...channels], time: b.time, hull: b.hull };
    }, points);
    return report;
  }

  async function useBerth(id, kind) {
    const before = await page.evaluate(() => {
      const a = FloodSim.action(floodRun.boat);
      return { a, root: $('flood-ui').hidden };
    });
    assert.equal(before.root, false);
    assert.deepEqual([before.a?.id, before.a?.kind, before.a?.enabled], [id, kind, true]);
    await page.keyboard.press('e');
  }
  const manifest = () =>
    page.evaluate(() => ({ cargo: [...floodRun.boat.cargo], delivered: [...floodRun.boat.delivered] }));
  const account = () =>
    page.evaluate(() => ({
      xp: game.training.xp,
      bandages: game.bandages,
      delivered: game.floodRecord?.delivered || [],
      voyages: game.floodRecord?.voyages || 0,
      last: game.floodRecord?.last || null,
    }));
  const title = () => page.locator('#dialog-title').innerText();

  async function walkToPerson(id) {
    const trip = await page.evaluate((id) => {
      const actor = game.actors.find((a) => a.tag === 'flood-' + id);
      if (!actor) throw Error('Missing on foot ' + id);
      const start = { x: game.x, z: game.z };
      let stuck = 0,
        route = [];
      for (let i = 0; i < 750; i++) {
        if (interactable()?.floodPerson === id) break;
        if (route.length && distance(game, route[0]) < 0.5) route.shift();
        const point = route[0] || actor;
        const dx = wrapped(point.x - game.x),
          dz = wrapped(point.z - game.z);
        const right = dx * Math.cos(game.yaw) - dz * Math.sin(game.yaw);
        const front = -dx * Math.sin(game.yaw) - dz * Math.cos(game.yaw);
        const wanted = [];
        if (Math.abs(right) > 0.37 * Math.abs(front)) wanted.push(right > 0 ? 'KeyD' : 'KeyA');
        if (Math.abs(front) > 0.37 * Math.abs(right)) wanted.push(front > 0 ? 'KeyW' : 'KeyS');
        if (Math.hypot(dx, dz) < 1.8) wanted.push('KeyX');
        window.qaPressed(wanted);
        const p = { x: game.x, z: game.z };
        gameTime += 1 / 30;
        step(1 / 30);
        if (distance(game, p) < 0.015) stuck++;
        else stuck = 0;
        if (stuck > 16) {
          route = detour(game, actor);
          stuck = 0;
        }
      }
      window.qaPressed([]);
      const opt = interactable();
      return {
        target: id,
        actual: opt?.floodPerson,
        text: opt?.label,
        position: [game.x, game.z],
        start,
        actor: [actor.x, actor.z],
      };
    }, id);
    assert.equal(trip.actual, id, JSON.stringify(trip));
    await page.keyboard.press('e');
    await page.waitForSelector('#flood-shore-end');
    const copy = await page.locator('#dialog-body .story-text').textContent();
    assert(copy.trim().length > 20);
    return copy;
  }

  try {
    await page.addInitScript({ content: 'window.qaFloodHelm = ' + helm.toString() + ';' });
    await page.addInitScript(() => {
      localStorage.setItem(
        'korovany.goal.preferences',
        JSON.stringify({ quality: 'light', music: false, motion: false, subtitles: true }),
      );
      HTMLCanvasElement.prototype.requestPointerLock = () => Promise.resolve();
      const native = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (fn) =>
        window.qaHoldFrames && window.loop === fn && document.getElementById('entry-loading')?.hidden
          ? 0
          : native(fn);
      const down = new Set();
      const key = (code, type) =>
        document.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true }));
      window.qaPressed = (codes) => {
        for (const c of down)
          if (!codes.includes(c)) {
            key(c, 'keyup');
            down.delete(c);
          }
        for (const c of codes)
          if (!down.has(c)) {
            key(c, 'keydown');
            down.add(c);
          }
      };
    });
    await page.goto(url);
    await click('flood-entry');
    await manualClock();
    assert.equal(await title(), 'Большая вода');
    await click('flood-castoff');
    const base = await account();

    const outbound = await sail(east.slice(0, 4));
    assert(outbound.channels.includes('east'));
    await useBerth('roof', 'board');
    await page.keyboard.press('k');
    const bookmark = await page.evaluate(() => {
      const save = JSON.parse(localStorage.getItem(saveKey()));
      return {
        boat: save.floodVoyage.boat,
        target: save.floodVoyage.target,
        name: saveKey(),
        message: $('flood-warning').textContent,
      };
    });
    assert.deepEqual(bookmark.boat.cargo, ['roof']);
    assert.match(bookmark.message, /сохранён/i);

    await click('flood-pause');
    await click('flood-menu');
    assert.equal(await page.locator('#menu').isVisible(), true);
    await page.reload();
    await click('resume');
    await manualClock();
    const resumed = await page.evaluate(() => ({
      b: FloodSim.pack(floodRun.boat),
      target: floodRun.target,
      dialog: $('dialog').open,
    }));
    assert.equal(resumed.dialog, false);
    assert.equal(resumed.target, bookmark.target);
    assert.deepEqual(resumed.b.cargo, bookmark.boat.cargo);
    assert.deepEqual(resumed.b.delivered, bookmark.boat.delivered);
    assert(Math.abs(resumed.b.time - bookmark.boat.time) < 0.8);
    assert(Math.hypot(resumed.b.x - bookmark.boat.x, resumed.b.z - bookmark.boat.z) < 0.001);
    assert.equal(resumed.b.hull, bookmark.boat.hull);

    await sail(east.slice(4));
    await useBerth('loft', 'board');
    await sail(west.slice(5, -1).reverse());
    const fullHold = await page.evaluate(() => FloodSim.action(floodRun.boat));
    assert.equal(fullHold.id, 'mill');
    assert.equal(fullHold.reason, 'full');
    await page.keyboard.press('e');
    assert.deepEqual((await manifest()).cargo, ['roof', 'loft']);
    await sail([...west.slice(0, 5).reverse(), site('home')]);
    await useBerth('home', 'unload');
    assert.deepEqual(await manifest(), { cargo: [], delivered: ['roof', 'loft'] });
    const crossing = await sail(west.slice(0, 6));
    assert(crossing.channels.includes('west'));
    await useBerth('mill', 'board');
    const arriving = await sail([...west.slice(0, 5).reverse(), site('home')]);
    await useBerth('home', 'unload');
    assert.equal(await title(), 'Все на берегу');
    assert(arriving.time > 50 && arriving.time < 200 && arriving.hull > 0);
    const credited = await account();
    assert.deepEqual(
      [
        credited.delivered,
        credited.xp - base.xp,
        credited.bandages - base.bandages,
        credited.voyages,
        credited.last,
      ],
      [['roof', 'loft', 'mill'], 45, 2, 1, 'full'],
    );
    assert.equal(await page.locator('.f-report').getByText('На берегу', { exact: true }).count(), 2);
    assert.equal(await page.locator('.f-report').getByText('В лазарете', { exact: true }).count(), 1);

    await click('flood-return');
    assert.equal(await page.locator('#flood-ui').isVisible(), false);
    const remembrances = {};
    for (const id of ['roof', 'loft', 'home']) {
      remembrances[id] = await walkToPerson(id);
      if (id !== 'home') await click('flood-shore-end');
    }
    assert.equal(new Set(Object.values(remembrances)).size, 3);
    const recorded = await page.evaluate(() => ({
      roof: FloodSound.line('roof-thanks').text,
      loft: FloodSound.line('loft-thanks').text,
      home: FloodSound.line('medicine-thanks').text,
    }));
    assert.deepEqual(remembrances, recorded);
    await click('flood-launch-shore');
    await click('flood-castoff');

    // Return for another trip. A person already rescued remains in the regional record
    // and does not issue the original reward a second time.
    const again = await account();
    await sail(east.slice(0, 4));
    await useBerth('roof', 'board');
    await sail([...east.slice(0, 3).reverse(), site('home')]);
    await useBerth('home', 'unload');
    await useBerth('home', 'finish');
    await click('flood-continue');
    assert.equal(await page.evaluate(() => floodRun.boat.phase), 'active');
    await useBerth('home', 'finish');
    await click('flood-finish');
    assert.equal(await title(), 'Успели до гребня');
    const partial = await account();
    assert.deepEqual(
      [partial.delivered, partial.xp, partial.bandages, partial.voyages, partial.last],
      [again.delivered, again.xp, again.bandages, 2, 'partial'],
    );

    await click('flood-retry');
    await click('flood-castoff');
    const lost = await page.evaluate(() => {
      const b = floodRun.boat;
      for (let i = 0; i < (FloodSim.limit + 1) * 60 && b.phase === 'active'; i++) tickFlood(1 / 60);
      return {
        phase: b.phase,
        outcome: b.outcome,
        reason: b.reason,
        time: b.time,
        limit: FloodSim.limit,
        alive: game.health > 0,
      };
    });
    assert.deepEqual(
      [lost.phase, lost.outcome, lost.reason, lost.time, lost.alive],
      ['ended', 'failed', 'crest', lost.limit, true],
    );
    assert.equal(await title(), 'Рейс прерван');
    await click('flood-return');
    const final = await account();
    assert.deepEqual(
      [final.delivered, final.xp, final.bandages, final.voyages, final.last],
      [again.delivered, again.xp, again.bandages, 3, 'failed'],
    );
    assert.deepEqual(errors, []);
    console.log(
      'PASS actual keyboard helm and berth, load a passenger after reload, both arms, full rescue, three shore conversations, partial return, no repeated reward, timed failure and return',
      JSON.stringify({
        savedAt: bookmark.boat.time,
        arriving,
        credited,
        partial: partial.last,
        last: final.last,
      }),
    );
  } finally {
    await page.close();
  }
};

if (require.main === module)
  (async () => {
    const { chromium } = require('playwright');
    const browser = await chromium.launch({
      headless: true,
      executablePath: process.env.BROWSER_EXECUTABLE || undefined,
      args: ['--enable-unsafe-swiftshader'],
    });
    try {
      await module.exports(browser);
    } finally {
      await browser.close();
    }
  })().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
