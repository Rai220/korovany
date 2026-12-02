'use strict';
const assert = require('node:assert/strict');
const { mkdirSync, writeFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

module.exports = async function northCampaign(
  browser,
  url = process.env.GAME_URL || pathToFileURL(resolve(__dirname, '../index.html')).href,
) {
  const page = await browser.newPage({ viewport: { width: 1000, height: 680 } });
  const errors = [],
    shots = process.env.NORTH_SHOTS,
    played = [];
  page.setDefaultTimeout(100000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (/WebGLProgram: Shader Error|GL_INVALID/.test(m.text())) errors.push(m.text());
  });
  await page.addInitScript(() => {
    localStorage.setItem(
      'korovany.goal.preferences',
      JSON.stringify({ quality: 'light', sound: true, voice: 1 }),
    );
    window.heardNorth = new Set();
    const play = HTMLMediaElement.prototype.play;
    const watched = new WeakSet();
    HTMLMediaElement.prototype.play = function (...args) {
      if (!watched.has(this)) {
        watched.add(this);
        this.addEventListener('timeupdate', () => {
          const key = /\/assets\/north\/([a-z-]+)\.mp3/.exec(this.currentSrc);
          if (key && !this.paused && !this.muted && this.volume > 0 && this.currentTime > .04)
            window.heardNorth.add(key[1]);
        });
      }
      return play.apply(this, args);
    };
    HTMLCanvasElement.prototype.requestPointerLock = () => Promise.resolve();
  });
  const choice = async (key) => {
    const b = page.locator('[data-north-choice="' + key + '"]');
    assert.ok(
      await b.isVisible(),
      'Missing choice ' + key + ' in ' + (await page.locator('#dialog-title').textContent()),
    );
    await b.evaluate((el) => el.click());
  };
  const hear = async (expect) => {
    await page.waitForFunction(
      (expected) => window.heardNorth.has(expected),
      expect,
      { polling: 90 },
    );
    played.push(expect);
  };
  const approach = async (id) => {
    await page.keyboard.press('e');
    assert.equal(await page.locator('#dialog').isVisible(), true, 'E at ' + id);
  };
  const walk = async (index, reverse = false) => {
    return await page.evaluate(
      ([index, reverse]) => {
        const coordinates = reverse ? [...farlandRoads[index]].reverse() : farlandRoads[index];
        const player = game.march;
        if (Math.hypot(player.x - coordinates[0][0], player.z - coordinates[0][1]) > 8)
          throw Error('Walk must start on the same road ' + index);
        let meters = 0,
          guideGap = 0,
          steps = 0;
        for (const [x, z] of coordinates) {
          let misses = 0;
          while (Math.hypot(player.x - x, player.z - z) > 0.18) {
            if (++steps > 7000) throw Error('Route did not finish');
            const dx = x - player.x,
              dz = z - player.z,
              d = Math.hypot(dx, dz);
            const dt = 0.045;
            game.yaw = Math.atan2(-dx, -dz);
            gameTime += dt;
            advanceCountryClock(game, dt);
            if (horseRangeTick(game, dt)) continue;
            const displacement = Math.min(d, dt * 4.35);
            const moved = marchMove(player, (dx / d) * displacement, (dz / d) * displacement);
            if (moved < 0.00001) {
              if (++misses > 20) throw Error('Impassable route ' + index + ' at ' + [player.x, player.z]);
            } else misses = 0;
            meters += moved;
            frontierQuestTick(dt);
            if (game.northernRoad.guide)
              guideGap = Math.max(
                guideGap,
                Math.hypot(player.x - game.northernRoad.guide.x, player.z - game.northernRoad.guide.z),
              );
          }
        }
        keys.clear();
        drawHud();
        world.display(game, gameTime, 0, 0, navigationGoal().target);
        return { meters, guideGap, action: marchAction()?.id };
      },
      [index, reverse],
    );
  };
  const saved = () =>
    page.evaluate(() => {
      save();
      return localStorage.getItem(saveKey());
    });
  const restore = async (state) => {
    await page.evaluate((raw) => {
      menu();
      localStorage.setItem(saveKey(), raw);
      localStorage.removeItem(saveKey() + '.checkpoint');
    }, state);
    await page.locator('#resume').evaluate((el) => el.click());
    await page.waitForFunction(() => active && game.march, {}, { polling: 100 });
    await page.evaluate(() => {
      cancelAnimationFrame(frame);
      window.requestAnimationFrame = () => 0;
      closeModal();
    });
  };
  const frameShot = async (name) => {
    if (!shots) return;
    mkdirSync(shots, { recursive: true });
    const png = await page.screenshot({ type: 'jpeg', quality: 84, animations: 'allow' });
    writeFileSync(resolve(shots, name + '.jpg'), png);
  };
  const lastStep = () =>
    page.evaluate(() => ({ n: game.northernRoad, valid: valid(game), coins: game.coins }));
  try {
    await page.goto(url, { timeout: 120000 });
    await page.locator('#north-entry:enabled').click();
    await page.waitForFunction(
      () => active && game.march && world.marchView && $('dialog').open && $('entry-loading').hidden,
    );
    await hear('watch-elf');
    assert.equal(
      await page.evaluate(() =>
        Object.keys(northernSpeech).every((k) => {
          const row = northernSpeech[k];
          return realmVoice.duration(row[0], row[1]) > 0 && speechCues[row[2].slice(9)].length > 50;
        }),
      ),
      true,
    );
    await frameShot('north-post');
    await page.evaluate(() => {
      cancelAnimationFrame(frame);
      window.requestAnimationFrame = () => 0;
    });
    await choice('resin');
    await approach('post');
    await choice('missing');
    await hear('watch-rider');
    await choice('take');
    assert.equal((await walk(2)).action, 'stud');
    await page.evaluate(() => {
      for (let i = 0; i < 650 && !game.horseRange.witnessed; i++) {
        gameTime += 0.04;
        step(0.04);
      }
    });
    assert.equal(
      await page.evaluate(() => game.horseRange.witnessed && game.horseRange.kills >= 1),
      true,
      'Walk to the live herd should reveal dragon encounter',
    );
    await approach('stud');
    await choice('hooves');
    await choice('return');
    await choice('boot');
    assert.equal((await walk(4)).action, 'ford');
    await approach('ford');
    await choice('wick');
    await choice('found');
    await hear('rider-found');
    const beforeDeparture = await saved();
    await choice('haven');
    await hear('rider-guide');
    await choice('back');
    const escortSave = await saved();
    await restore(escortSave);
    assert.equal((await lastStep()).n.guide.to, 'haven');
    const ferryWalk = await walk(5);
    assert.ok(ferryWalk.meters > 190 && ferryWalk.guideGap < 10, JSON.stringify(ferryWalk));
    await approach('haven');
    await hear('rider-haven');
    await choice('back');
    assert.equal((await lastStep()).n.riderEnd, 'haven');
    await approach('haven');
    await choice('hull');
    await hear('ship-patch');
    await choice('back');
    assert.equal((await walk(8, true)).action, 'kiln');
    await approach('kiln');
    await hear('tar-kiln');
    await choice('tap');
    assert.match(await page.locator('.field-copy').textContent(), /мутная вода/);
    await choice('more');
    await choice('more');
    await choice('tap');
    await hear('tar-cask');
    await choice('haven');
    const cask = await saved();
    assert.equal((await lastStep()).n.pitch, 2);
    assert.equal((await walk(8)).action, 'haven');
    await approach('haven');
    await choice('half');
    await choice('back');
    const half = await saved();
    await restore(half);
    assert.equal((await lastStep()).n.pitch, 1);
    assert.equal((await walk(7)).action, 'beacon');
    await page.evaluate(() => {
      const here = game.march;
      let t = countrySeconds(game);
      for (let i = 0; i < 2200; i++, t += 2)
        if (countryFront(game, t, here.x, here.z).lightningRisk > 0.5) {
          game.worldSeconds = t;
          return;
        }
      throw Error('Failed to find thunder front');
    });
    await approach('beacon');
    await choice('wait');
    assert.ok(await page.evaluate(() => countryFront(game).lightningRisk < 0.4));
    await choice('half');
    await choice('back');
    const finish = await lastStep();
    assert.ok(finish.valid && finish.n.lit && finish.n.sealed && finish.n.resinEnd === 'both');
    await page.keyboard.press('j');
    await page.locator('[data-journal-tab=north]').evaluate((el) => el.click());
    assert.match(await page.locator('#dialog-body').textContent(), /Барка на плаву/);
    await frameShot('north-finished-journal');
    await page.evaluate(() => {
      closeModal();
      world.display(game, gameTime, 0, 0, null);
    });
    const once = (await lastStep()).coins;
    await approach('beacon');
    assert.equal(await page.locator('[data-north-choice=all]').count(), 0);
    assert.equal((await lastStep()).coins, once);
    await choice('back');
    await walk(7, true);
    await approach('haven');
    await choice('passage');
    await choice('sail');
    const upriver = await page.evaluate(() => ({
      site: marchAction().id,
      mooring: game.northernRoad.mooring,
      time: countrySeconds(game),
    }));
    assert.deepEqual([upriver.site, upriver.mooring], ['ford', 'ford']);
    await approach('ford');
    await choice('passage');
    await choice('sail');
    const downriver = await page.evaluate(() => {
      world.display(game, gameTime, 0, 0, null);
      return {
        site: marchAction().id,
        mooring: game.northernRoad.mooring,
        time: countrySeconds(game),
        boat: world.marchView.northStory.boat.position.x,
      };
    });
    assert.ok(
      downriver.site === 'haven' &&
        downriver.mooring === 'haven' &&
        downriver.time - upriver.time > 27 &&
        downriver.boat < -150,
    );
    for (const [idx, dest] of [
      [8, 'haven'],
      [3, 'beacon'],
    ]) {
      await restore(cask);
      await walk(idx);
      if (dest === 'beacon') await walk(6);
      await approach(dest);
      if (await page.locator('[data-north-choice=wait]').count()) await choice('wait');
      await choice('all');
      await choice('back');
      const result = await lastStep();
      assert.ok(result.valid && result.n.resinEnd === dest && result.n.sealed !== result.n.lit);
    }
    // Replay the fork through the same dialogue and physically guide her along the other road.
    await restore(beforeDeparture);
    await approach('ford');
    await choice('found');
    await choice('post');
    await choice('back');
    const toStud = await walk(4, true),
      toPost = await walk(2, true);
    assert.ok(Math.max(toStud.guideGap, toPost.guideGap) < 10);
    await approach('post');
    await choice('back');
    assert.ok((await lastStep()).valid && (await lastStep()).n.riderEnd === 'post');
    await page.evaluate(() => world.display(game, gameTime, 0, 0, null));
    assert.ok(
      await page.evaluate(() => world.marchView.northStory.cloth.visible),
      'The signal keeper raises the flag',
    );
    assert.deepEqual(errors, []);
    console.log(
      'North',
      JSON.stringify({
        clips: played,
        escortMeters: Math.round(ferryWalk.meters),
        guideMaxGap: ferryWalk.guideGap,
        endings: ['both', 'haven', 'beacon', 'rider-haven', 'rider-post'],
      }),
    );
  } finally {
    await page.close();
  }
};
