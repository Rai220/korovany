'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

// Set RELAY_SHOTS to collect the wide and close views of the playable scene.
module.exports = async function checkRelay(
  browser,
  url = process.env.GAME_URL || pathToFileURL(path.resolve(__dirname, '../index.html')).href,
) {
  const p = await browser.newPage({ viewport: { width: 1100, height: 660 } });
  p.setDefaultTimeout(80000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const shot = async (name) => {
    if (process.env.RELAY_SHOTS) {
      require('node:fs').mkdirSync(process.env.RELAY_SHOTS, { recursive: true });
      await p.screenshot({ path: path.join(process.env.RELAY_SHOTS, name + '.jpg'), quality: 88 });
    }
  };
  const approach = async (id) => {
    // Use a free standing position on the near side of the actual NPC/worktop. E resolves the real prompt.
    const action = await p.evaluate((id) => {
      const dest = id === 'seal' ? relayDesk : relayPerson(id);
      if (!dest) return null;
      for (const radius of [1.27, 1.5, 1.82, 2.12])
        for (let j = 0; j < 16; j++) {
          const a = (j * Math.PI) / 8,
            x = dest.x + Math.sin(a) * radius,
            z = dest.z + Math.cos(a) * radius;
          if (!livingFree(x, z, bodyRadius(game), game)) continue;
          game.x = x;
          game.z = z;
          game.yaw = Math.atan2(game.x - dest.x, game.z - dest.z);
          game.pitch = -0.02;
          if (interactable()?.relay === id) {
            drawHud();
            return interactable().label;
          }
        }
      return { at: [dest.x, dest.z], actual: interactable()?.label };
    }, id);
    assert.equal(typeof action, 'string', JSON.stringify(action));
    await p.keyboard.press('e');
    await p.locator('#dialog[open]').waitFor();
  };
  const reply = async (text) => p.getByRole('button', { name: text, exact: true }).click();
  const dismiss = async () => p.locator('#close').click();
  const begin = async (side) => {
    if (await p.evaluate(() => active)) await p.evaluate(() => menu());
    await p.locator('#factions button').nth(side).click();
    await p.click('#relay-entry');
    await p.waitForFunction(
      () =>
        active && game.relay?.staffed && world.renderer.info.render.frame > 0 && $('entry-loading').hidden,
    );
    await p.evaluate(() => {
      cancelAnimationFrame(frame);
      closeModal();
      keys.clear();
    });
    // Let one native browser frame paint the loading screen removal before input.
    await p.evaluate(() => new Promise((r) => requestAnimationFrame(r)));
  };
  try {
    await p.addInitScript(() => {
      localStorage.setItem('korovany.goal.preferences', JSON.stringify({ quality: 'light' }));
      HTMLCanvasElement.prototype.requestPointerLock = () => Promise.resolve();
    });
    await p.goto(url);
    await p.locator('#relay-entry:enabled').waitFor();
    await begin(0);
    const initial = await p.evaluate(() => [
      game.side,
      game.actors.filter((a) => a.relayId).length,
      world.relayYard.name,
      relayGoal().text,
    ]);
    assert.equal(initial[0], 0);
    assert.equal(initial[1], 4);
    assert.equal(initial[2], 'Соляной двор');
    assert.match(initial[3], /Веста|Вестой/);
    const walked = await p.evaluate(() => {
      const v = relayPerson('weigher');
      const at = distance(game, v);
      for (let i = 0; i < 90 && distance(game, v) > 1.86; i++) {
        game.yaw = Math.atan2(game.x - v.x, game.z - v.z);
        keys.add('KeyW');
        gameTime += 0.033;
        step(0.033);
      }
      keys.clear();
      drawHud();
      return [at, distance(game, v), interactable()?.relay];
    });
    assert(walked[1] < walked[0] - 0.5);
    assert.equal(walked[2], 'weigher');
    assert.deepEqual(await p.evaluate(() => [game.frontierStart, game.story.started]), [true, false]);
    assert.match(await p.locator('#chapter-toast').textContent(), /Второй оттиск/);
    if (process.env.RELAY_SHOTS) {
      await p.evaluate(() => {
        Object.assign(game, { x: -16.6, z: -46.1, yaw: -0.34, pitch: 0.0 });
        waitForCountryHour(game, 9.8);
        world.lod(game.x, game.z);
        drawHud();
        world.display(game, gameTime, 0, 0, relayPerson('weigher'));
      });
      await shot('relay-yard');
      const cover = await p.addStyleTag({ content: '#play > :not(#view){visibility:hidden!important}' });
      await p.evaluate(() => {
        world.hideHands();
        const marked = world.marker.visible;
        world.marker.visible = false;
        drawCountryFrame(world, world.camera);
        world.marker.visible = marked;
      });
      await shot('relay-cover');
      await cover.evaluate((el) => el.remove());
      await approach('weigher');
    } else {
      await p.keyboard.press('e');
      await p.locator('#dialog[open]').waitFor();
    }
    assert.match(await p.locator('.story-text').innerText(), /Двадцать четыре килограмма/);
    await p.waitForFunction(
      () => realmVoice.playhead > 0.03 && realmVoice.speaker === 'Веста, весовщица',
      null,
      { timeout: 20000 },
    );
    await shot('relay-vesta');
    await reply('Где искать второй оттиск?');
    await reply('Осмотреть двор');
    await approach('seal');
    assert.match(await p.locator('.story-text').innerText(), /скол/);
    await dismiss();
    await approach('runner');
    assert.match(await p.locator('.story-text').innerText(), /осколок/);
    await dismiss();
    await p.keyboard.press('k');
    await p.reload();
    await p.click('#resume');
    await p.waitForFunction(
      () => active && game.relay?.proof && game.relay?.witness && $('entry-loading').hidden,
    );
    await p.evaluate(() => cancelAnimationFrame(frame));
    await approach('bailiff');
    await reply('Положить улику на стол и потребовать подпись');
    await dismiss();
    await approach('weigher');
    await dismiss();
    const wallet = await p.evaluate(() => game.coins);
    await approach('weigher');
    await dismiss();
    assert.deepEqual(await p.evaluate(() => [game.relay.outcome, game.relay.claimed, game.coins]), [
      'ledger',
      true,
      wallet,
    ]);
    await begin(1);
    await approach('bailiff');
    await reply('Для кого собираешь деньги?');
    await reply('Внести шесть монет в книгу');
    await dismiss();
    assert.equal(await p.evaluate(() => game.coins), 18);
    await approach('weigher');
    await dismiss();
    assert.deepEqual(await p.evaluate(() => [game.relay.outcome, game.bandages]), ['share', 6]);
    const daily = await p.evaluate(() => {
      const runner = relayPerson('runner');
      Object.assign(game, clearSpot(-24, -49, game));
      const start = { x: runner.x, z: runner.z };
      waitForCountryHour(game, 12);
      for (let i = 0; i < 400; i++) {
        gameTime += 0.04;
        stepActors(0.04);
      }
      const day = [runner.duty, distance(runner, start)];
      waitForCountryHour(game, 23);
      for (let i = 0; i < 260; i++) {
        gameTime += 0.04;
        stepActors(0.04);
      }
      return [day, runner.duty];
    });
    assert(['errand', 'deliver'].includes(daily[0][0]));
    assert(daily[0][1] > 0.6);
    assert.equal(daily[1], 'rest');
    const arrival = await p.evaluate(() => {
      const runner = relayPerson('runner');
      waitForCountryHour(game, 9.4);
      for (let i = 0; i < 3500 && !game.relay.delivered; i++) {
        gameTime += 0.04;
        stepActors(0.04);
      }
      return [game.relay.delivered, runner.fordLeg, runner.x, runner.z, game.story.entries.at(-1)[0]];
    });
    assert.equal(arrival[0], true, JSON.stringify(arrival));
    assert.match(arrival[4], /Соль у брода/);
    await begin(2);
    await approach('bailiff');
    await reply('Приказать дозору сложить оружие');
    await reply('Встать между дозором и весами');
    const behavior = await p.evaluate(() => {
      game.actors = game.actors.filter((a) => a.relayId);
      const guard = relayPerson('bailiff'),
        wing = relayPerson('watch'),
        clerk = relayPerson('weigher');
      const base = { x: clerk.x, z: clerk.z };
      const watchPost = { x: wing.x, z: wing.z };
      Object.assign(game, clearSpot(-20, -51, game));
      guard.angle = faceField(guard, game);
      wing.angle = faceField(wing, game);
      for (let i = 0; i < 18; i++) {
        gameTime += 0.035;
        stepActors(0.035);
      }
      const last = { x: guard.pursuit.x, z: guard.pursuit.z };
      const noticed = guard.pursuit.state;
      // Out of hearing and behind a closed sightline. Nobody should learn the new position.
      Object.assign(game, clearSpot(-45, -72, game));
      for (let i = 0; i < 90; i++) {
        gameTime += 0.033;
        stepActors(0.033);
      }
      const lost = [
        guard.pursuit.state,
        guard.duty,
        distance(guard.pursuit, last),
        distance(guard.pursuit, game),
        clerk.duty,
        distance(clerk, base),
        distance(wing, watchPost),
      ];
      return [noticed, lost];
    });
    assert.equal(behavior[0], 'seen');
    assert(['search', 'reported'].includes(behavior[1][0]));
    assert.equal(behavior[1][1], 'search');
    assert(behavior[1][2] < 0.5 && behavior[1][3] > 15);
    assert.equal(behavior[1][4], 'shelter');
    assert(behavior[1][5] > 0.5 && behavior[1][6] > 0.2);
    await p.evaluate(() => {
      const target = relayPerson('watch');
      Object.assign(game, clearSpot(target.x, target.z + 1.4, game));
      game.yaw = Math.atan2(game.x - target.x, game.z - target.z);
      game.stamina = 100;
      game.weapon = 'sword';
      swing = 0;
      game.blockTime = 0;
    });
    await p.keyboard.press('g');
    await p.evaluate(() => {
      for (let i = 0; i < 17; i++) {
        gameTime += 0.04;
        step(0.04);
      }
    });
    if (await p.evaluate(() => game.relay.phase === 'alarm')) {
      await p.evaluate(() => {
        const a = relayPerson('watch');
        Object.assign(game, clearSpot(a.x, a.z + 1.3, game));
        game.yaw = Math.atan2(game.x - a.x, game.z - a.z);
        game.stamina = 100;
        swing = 0;
      });
      await p.keyboard.press('g');
      await p.evaluate(() => {
        for (let i = 0; i < 17; i++) { gameTime += .04; step(.04); }
      });
    }
    assert.equal(await p.evaluate(() => game.relay.phase), 'parley');
    await approach('bailiff');
    await dismiss();
    assert.equal(await p.evaluate(() => game.relay.outcome), 'fight');
    assert.deepEqual(errors, []);
    console.log(
      'PASS salt yard — three factions, 20 takes, walking to Vesta, ledger/aid/surrender, saved evidence, NPC routines, pursuit and cover.',
      JSON.stringify({ walked, daily, behavior }),
    );
  } finally {
    await p.close();
  }
};
if (require.main === module) {
  (async () => {
    const browser = await require('playwright').chromium.launch({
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
}
