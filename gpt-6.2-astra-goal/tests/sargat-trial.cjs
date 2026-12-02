'use strict';
const assert = require('node:assert/strict');
const { join } = require('node:path');

module.exports = async function checkSargatTrial(browser, url = process.env.GAME_URL) {
  const page = await browser.newPage({ viewport: { width: 1120, height: 730 } });
  const failures = [];
  page.on('pageerror', (error) => failures.push(error.message));
  page.setDefaultTimeout(180000);
  const waitForGame = () => page.waitForFunction(() => active && world?.renderer.info.render.frame > 0);
  try {
    await page.goto(url);
    await page.locator('#begin:enabled').click();
    await waitForGame();
    const ordinary = await page.evaluate(() => {
      closeModal();
      save();
      return { key: saveKey(), data: localStorage.getItem(saveKey()), side: game.side };
    });
    assert.ok(ordinary.data);
    await page.evaluate(() => menu());
    await page.locator('.sargat-entry').click();
    await page.locator('#role-begin:enabled').waitFor();
    assert.match(await page.locator('#start-label').textContent(), /Выйти на перевал/);
    assert.equal(await page.locator('#resume').isVisible(), false);
    const portraitWidth = await page.evaluate(async () => {
      const portrait = new Image();
      portrait.src = './assets/sargat-close.webp?v=ash1';
      await portrait.decode();
      return portrait.naturalWidth;
    });
    assert.ok(portraitWidth >= 1000);
    if (process.env.SHOTS)
      await page.screenshot({ path: join(process.env.SHOTS, 'duel-menu.jpg'), quality: 88 });
    await page.locator('#role-begin').click();
    await waitForGame();
    const opening = await page.evaluate(() => {
      cancelAnimationFrame(frame);
      const d = game.dragon;
      const dx = d.x - game.x,
        dz = d.z - game.z;
      return {
        level: heroLevel(),
        hp: game.health,
        arrows: game.arrows,
        bow: game.weapon,
        armor: game.training.learned,
        distance: Math.hypot(dx, dz),
        dot: -Math.sin(game.yaw) * dx - Math.cos(game.yaw) * dz,
        watcher: game.horseRange.witnessed,
        wet: countryFront(game).rain,
        key: saveKey(),
      };
    });
    assert.match(await page.evaluate(() => navigationGoal().text), /Саргата/);
    assert.equal(opening.level, 5);
    assert.equal(opening.bow, 'bow');
    assert.equal(opening.arrows, 40);
    assert.ok(opening.watcher && opening.dot > 0.98 * opening.distance && opening.distance < 18);
    assert.notEqual(opening.key, ordinary.key);
    const duel = await page.evaluate(() => {
      let struckByFire = null;
      const byMode = new Set();
      const dt = 1 / 60;
      for (let i = 0; i < 60 * 50 && game.health > 0; i++) {
        gameTime += dt;
        const before = game.health;
        step(dt);
        const d = game.dragon;
        byMode.add(d.mode);
        if (game.health < before && d.mode === 'flame' && !$('burn-call').hidden) {
          struckByFire = { before, after: game.health, feedback: $('burn-call').textContent };
          break;
        }
      }
      drawHud();
      return { modes: [...byMode], struckByFire, saved: save(), hp: game.health };
    });
    assert.ok(duel.struckByFire && duel.saved, JSON.stringify(duel));
    assert.match(duel.struckByFire.feedback, /ожог/);
    assert.ok(parseInt(await page.locator('#hp').textContent(), 10) < opening.hp);
    if (process.env.SHOTS) {
      await page.evaluate(() => world.display(game, gameTime, 0, 0, null));
      await page.screenshot({ path: join(process.env.SHOTS, 'duel-burn.jpg'), quality: 88 });
    }
    await page.evaluate(() => {
      menu();
    });
    await page.locator('#resume').click();
    await waitForGame();
    const restored = await page.evaluate(
      ({ key }) => ({
        hp: game.health,
        side: game.side,
        d: game.dragon.engaged,
        previous: localStorage.getItem(key),
      }),
      ordinary,
    );
    assert.ok(Math.abs(restored.hp - duel.hp) < 5 && restored.d);
    assert.equal(restored.previous, ordinary.data);
    await page.evaluate(() => {
      death();
    });
    await page.locator('#restart').click();
    const retry = await page.evaluate(() => ({
      hp: game.health,
      level: heroLevel(),
      arrows: game.arrows,
      key: saveKey(),
    }));
    assert.deepEqual(retry, { hp: opening.hp, level: 5, arrows: 40, key: opening.key });
    assert.deepEqual(failures, []);
    console.log('Playable duel from main menu', JSON.stringify({ opening, duel, retry }));
  } finally {
    await page.close();
  }
};
