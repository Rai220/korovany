'use strict';

const assert = require('node:assert/strict');
const { mkdirSync, writeFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

module.exports = async function checkNorthTravelers(
  browser,
  url = process.env.GAME_URL || pathToFileURL(resolve(__dirname, '../index.html')).href,
) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    hasTouch: true,
    isMobile: true,
  });
  const errors = [],
    openings = [],
    shots = process.env.NORTH_SHOTS || process.env.SHOTS_DIR;
  page.setDefaultTimeout(120000);
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (msg) => {
    if (/WebGLProgram: Shader Error|GL_INVALID/.test(msg.text())) errors.push(msg.text());
  });
  await page.addInitScript(() => {
    localStorage.setItem(
      'korovany.goal.preferences',
      JSON.stringify({ quality: 'light', sound: true, music: 0, voice: 1 }),
    );
    const play = HTMLMediaElement.prototype.play;
    window.northHeard = {};
    const watched = new WeakSet();
    HTMLMediaElement.prototype.play = function (...args) {
      if (!watched.has(this)) {
        watched.add(this);
        this.addEventListener('timeupdate', () => {
          const key = /\/assets\/north\/([a-z-]+)\.mp3/.exec(this.currentSrc);
          if (
            key &&
            !this.muted &&
            this.volume > 0 &&
            this.currentTime > 0.1 &&
            !this.paused &&
            this.readyState >= 2
          )
            window.northHeard[key[1]] = this.currentTime;
        });
      }
      return play.apply(this, args);
    };
  });
  // The simulation can be paused between samples. Hit testing and actual touch input
  // still have to reach the intended element, including controls below a scrolling sheet.
  async function tap(selector) {
    const el = page.locator(selector);
    await el.waitFor({ state: 'attached' });
    const point = await el.evaluate((node) => {
      node.scrollIntoView({ block: 'center', behavior: 'instant' });
      const r = node.getBoundingClientRect();
      const x = r.left + r.width / 2,
        y = r.top + r.height / 2;
      if (!r.width || !r.height || node.disabled || !node.contains(document.elementFromPoint(x, y)))
        throw Error('Touch target is obscured: ' + node.outerHTML.slice(0, 160) + ' at ' + [x, y]);
      return { x, y };
    });
    await page.touchscreen.tap(point.x, point.y);
  }
  const choice = (key) => tap('[data-north-choice="' + key + '"]');
  const hear = (key) =>
    page.waitForFunction((k) => window.northHeard[k] > 0.1, key, { polling: 70, timeout: 30000 });
  async function layout(selector) {
    return page.locator(selector).evaluate((node) => {
      const r = node.getBoundingClientRect(),
        v = window.visualViewport;
      return {
        left: r.left,
        right: r.right,
        viewport: v.width,
        page: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
        height: r.height,
        contained: node.scrollWidth <= node.clientWidth + 2,
      };
    });
  }
  async function leave(save) {
    await page.keyboard.press('Escape');
    await tap('#leave');
    await tap(save ? '#save-exit' : '#no-save');
    await page.waitForFunction(() => !active, undefined, { polling: 40 });
  }
  async function approach(id) {
    return page.evaluate((id) => {
      const p = northernHandPosition(id, game.northHands[id]), candidates=[];
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
        const x = p.x + Math.sin(a) * 1.7,
          z = p.z + Math.cos(a) * 1.7;
        if (!marchLocalFree(x, z, 0.34)) continue;
        Object.assign(game.march, { x, z });
        game.yaw = Math.atan2(x - p.x, z - p.z);
        game.pitch = 0;
        candidates.push(marchAction()?.id || 'none');
        if (marchAction()?.passer !== id) continue;
        drawHud();
        return { id: marchAction().passer, label: marchAction().label };
      }
      throw Error('No usable normal conversation approach for ' + id + ' at '+[p.x,p.z]+'; targets: '+candidates.join(','));
    }, id);
  }
  try {
    await page.goto(url);
    for (let side = 0; side < 3; side++) {
      await page.waitForSelector('#north-entry:enabled');
      await tap('#factions button:nth-child(' + (side + 1) + ')');
      assert.equal(await page.locator('#factions button[aria-pressed=true]').count(), 1);
      await tap('#north-entry');
      await page.waitForFunction(
        () => active && game.march && $('dialog').open && $('entry-loading').hidden,
        undefined,
        { polling: 70 },
      );
      const key = ['watch-elf', 'watch-guard', 'watch-lord'][side];
      await hear(key);
      const intro = await page.evaluate(
        (key) => ({
          side: game.side,
          quote: document.querySelector('.field-quote').textContent,
          expected: northernSpeech[key][1],
          heard: window.northHeard[key],
          speaker: document.querySelector('.speaker-line strong').textContent,
        }),
        key,
      );
      assert.equal(intro.side, side);
      assert.equal(intro.quote, intro.expected);
      assert.equal(intro.speaker, 'Заставщик Нестор');
      const box = await layout('#dialog');
      assert(
        box.left >= -0.5 && box.right <= box.viewport + 0.5 && box.page <= box.client + 1 && box.contained,
        JSON.stringify(box),
      );
      openings.push({ side, key, quotation: intro.quote, heard: intro.heard });
      await choice('back');
      if (side !== 2) await leave(false);
    }
    assert.equal(new Set(openings.map((a) => a.quotation)).size, 3);
    await page.evaluate(() => {
      cancelAnimationFrame(frame);
      window.requestAnimationFrame = () => 0;
    });
    const start = await page.evaluate(() => {
      const ids = Object.keys(northHands),
        before = Object.fromEntries(ids.map((id) => [id, game.northHands[id].along]));
      for (let i = 0; i < 14; i++) {
        gameTime += 0.04;
        step(0.04);
      }
      return Object.fromEntries(ids.map((id) => [id, Math.abs(game.northHands[id].along - before[id])]));
    });
    assert(
      Object.values(start).every((x) => x > 0.1),
      'Normal March tick must advance all three workers: ' + JSON.stringify(start),
    );

    // Only the campaign clock advances. The people decide when to seek cover, walk the
    // measured roads, step sideways off the verge and leave again. Their state is never set here.
    const arrived = await page.evaluate(() => {
      const id = 'wickman',
        road = northernWorkRoad(id),
        h = game.northHands[id],
        paths = {};
      let rainCalled = false,
        startGap = 0,
        maxLane = 0,
        inLane = 0;
      const ticks = () => {
        gameTime += 0.1;
        advanceCountryClock(game, 0.1);
        frontierQuestTick(0.1);
        for (const key of Object.keys(northHands)) {
          const pos = northernHandPosition(key, game.northHands[key]),
            old = paths[key];
          const travelled = (old?.travelled || 0) + (old ? Math.hypot(pos.x - old.x, pos.z - old.z) : 0);
          paths[key] = { ...pos, travelled };
          if (game.northHands[key].cover === 0) {
            maxLane = Math.max(maxLane, farlandPath(pos.x, pos.z).d);
            inLane++;
          }
        }
      };
      while (gameTime < 2000) {
        ticks();
        const p = northernHandPosition(id, h),
          w = countryFront(game, undefined, p.x, p.z),
          hour = countryAlmanac(game).hour;
        if (
          !rainCalled &&
          h.sheltering &&
          h.cover === 0 &&
          Math.abs(h.along - road.pause) > 5 &&
          hour > 4.6 &&
          hour < 22.2 &&
          w.rain > 0.54
        ) {
          rainCalled = true;
          startGap = Math.abs(h.along - road.pause);
        }
        if (rainCalled && h.cover === 1 && h.speed === 0 && w.rain > 0.4 && hour > 4.6 && hour < 22.2) break;
      }
      if (!rainCalled || h.cover !== 1) throw Error('No daylight storm sent the keeper to his roof');
      const [bx, bz] = road.bench;
      const rot = road.angle + Math.PI * 0.5;
      Object.assign(game.march, {
        x: bx + Math.sin(rot) * 4.1 + Math.cos(rot) * 0.65,
        z: bz + Math.cos(rot) * 4.1 - Math.sin(rot) * 0.65,
      });
      game.yaw = Math.atan2(game.march.x - bx, game.march.z - bz);
      const eye = marchFloor(game.march.x, game.march.z) + 1.71;
      game.pitch = Math.atan2(
        marchFloor(bx, bz) + 1.15 - eye,
        Math.hypot(game.march.x - bx, game.march.z - bz),
      );
      world.display(game, gameTime, 0, 0, null);
      const layer = world.marchView.northWorkers,
        actor = layer.actors[id],
        shelter = layer.shelters[id];
      shelter.updateWorldMatrix(true, true);
      const casting = new THREE.Raycaster(
        new THREE.Vector3(actor.position.x, actor.position.y + 6, actor.position.z),
        new THREE.Vector3(0, -1, 0),
      );
      const roof = casting
        .intersectObject(shelter, true)
        .some((hit) => hit.point.y - actor.position.y > 1.4 && hit.point.y - actor.position.y < 2.9);
      return {
        rainCalled,
        startGap,
        inLane,
        maxLane,
        distances: Object.values(paths).map((p) => p.travelled),
        cover: h.cover,
        roof,
        visible: actor.visible && shelter.visible,
        pose: actor.userData.state,
        gap: Math.hypot(actor.position.x - bx, actor.position.z - bz),
        rain: countryFront(game, undefined, bx, bz).rain,
        clock: countrySeconds(game),
        hand: JSON.stringify(h),
      };
    });
    assert(arrived.startGap > 5 && arrived.inLane > 90 && arrived.maxLane < 1.2);
    assert(
      arrived.distances.every((x) => x > 12) &&
        arrived.pose === 'sit' &&
        arrived.roof &&
        arrived.visible &&
        arrived.gap < 0.1,
      JSON.stringify(arrived),
    );
    if (shots) {
      mkdirSync(shots, { recursive: true });
      const jpeg = await page.evaluate(() => {
        const v = world.marchView;
        world.renderer.render(v.scene, world.camera);
        return world.renderer.domElement.toDataURL('image/jpeg', 0.9).split(',')[1];
      });
      writeFileSync(resolve(shots, 'north-keeper-shelter.jpg'), Buffer.from(jpeg, 'base64'));
    }
    // Save and resume using the campaign controls, then check every serialized road state.
    const beforeSave = await page.evaluate(() => JSON.stringify(game.northHands));
    await leave(true);
    await tap('#resume');
    await page.waitForFunction(() => active && game.march && !$('dialog').open, undefined, { polling: 70 });
    const restored = await page.evaluate(() => ({
      states: JSON.stringify(game.northHands),
      valid: valid(readSlot()),
      clock: countrySeconds(game),
    }));
    assert.equal(restored.states, beforeSave);
    assert(restored.valid);
    assert.equal(restored.clock, arrived.clock);
    const released = await page.evaluate(() => {
      const h = game.northHands.wickman,
        r = northernWorkRoad('wickman');
      const first = countrySeconds(game);
      let shelteredTime = 0;
      while (countrySeconds(game) - first < 600) {
        advanceCountryClock(game, 0.1);
        gameTime += 0.1;
        frontierQuestTick(0.1);
        if (h.cover === 1 && h.speed === 0) shelteredTime += 0.1;
        const p = northernHandPosition('wickman', h);
        if (!h.sheltering && h.cover === 0 && Math.abs(h.along - r.pause) > 4 && h.speed > 1) {
          return {
            shelteredTime,
            wait: countrySeconds(game) - first,
            rain: countryFront(game, undefined, p.x, p.z).rain,
            speed: h.speed,
          };
        }
      }
      throw Error('Keeper never stepped back onto his route');
    });
    assert(released.rain < 0.4 && released.shelteredTime > 1);

    const runner = await approach('runner');
    await page.keyboard.press('e');
    assert.equal(await page.locator('#dialog-title').textContent(), 'Гонец Яна');
    const runnerClip = await page.evaluate(() => realmVoice.clipKey.replace(/^north\/|\.mp3$/g, ''));
    await hear(runnerClip);
    assert.match(runnerClip, /^runner-(fair|wet)$/);
    await choice('pin');
    assert(
      await page.evaluate(
        () =>
          game.march.mark === 'stud' && navigationGoal().target === farlandSites.stud && !$('dialog').open,
      ),
    );
    await approach('angler');
    // Use the ordinary movement controller to tire the player; a full stamina bar
    // would correctly leave the food offer out of the conversation.
    const price = await page.evaluate(() => {
      game.yaw = northernHandPosition('angler', game.northHands.angler).yaw + Math.PI;
      keys.add('KeyW');
      keys.add('ShiftLeft');
      try {
        for (let i = 0; i < 150 && game.stamina > 58; i++) {
          gameTime += 0.05;
          step(0.05);
        }
      } finally {
        keys.clear();
      }
      return { coins: game.coins, stamina: game.stamina };
    });
    assert(price.coins >= 2 && price.stamina <= 60);
    const angler = await approach('angler');
    await tap('.touch-actions [data-key=KeyE]');
    assert.equal(await page.locator('#dialog-title').textContent(), 'Рыбак Матвей');
    const anglerClip = await page.evaluate(() => realmVoice.clipKey.replace(/^north\/|\.mp3$/g, ''));
    await hear(anglerClip);
    assert.match(anglerClip, /^angler-(fair|wet)$/);
    const tradeBox = await layout('.north-sheet');
    assert(tradeBox.right <= tradeBox.viewport + 1 && tradeBox.contained, JSON.stringify(tradeBox));
    await choice('fish');
    const after = await page.evaluate(() => ({
      coins: game.coins,
      stamina: game.stamina,
      closed: !$('dialog').open,
      checkpoint: !!readSlot(),
    }));
    assert(after.closed && after.checkpoint);
    assert.equal(after.coins, price.coins - 2);
    assert.equal(after.stamina, Math.min(100, price.stamina + 38));
    assert.deepEqual(errors, []);
    console.log(
      'Northern road travelers',
      JSON.stringify({ openings, arrived, released, runner, angler, trade: after }),
    );
  } finally {
    await page.close();
  }
};
