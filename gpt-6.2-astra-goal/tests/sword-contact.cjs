'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');

module.exports = async function swordContact(browser, url) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
  page.setDefaultTimeout(120000);
  const faults = [];
  page.on('pageerror', (e) => faults.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && /shader|webgl|uncaught/i.test(m.text())) faults.push(m.text());
  });
  try {
    await page.goto(url);
    await page.locator('#factions button').nth(1).click();
    await page.click('#begin:enabled');
    await page.waitForFunction(
      () => active && world.renderer.info.render.frame > 0 && $('entry-loading').hidden,
    );
    await page.evaluate(() => {
      cancelAnimationFrame(frame);
      window.requestAnimationFrame = () => 0;
      closeModal();
      scoreStop();
      realmVoice.stop();
      keys.clear();
      prefs.camera = 'first';
      game.story.started = game.story.shieldTip = true;
      // This drill starts on a grazing ground after the player has seen its story scene.
      game.horseRange ||= newHorseRange(game);
      Object.assign(game.horseRange, { witnessed: true, flight: null, cooldown: 999 });
      window.contactStart = (x, z, cut, hand = 'whole') => {
        swing = 0;
        activeSword = null;
        swordRhythm.set(game, cut === 'returnCut' ? 1 : 0);
        Object.assign(game, {
          x: -21,
          z: -50,
          yaw: 0,
          pitch: -0.045,
          weapon: 'sword',
          arm: hand,
          leg: 'whole',
          air: 0,
          stamina: 100,
          health: 100,
          bleed: 0,
          blockTime: 0,
          evade: 0,
          actors: [],
        });
        window.testGuard = actor('guard', 'hostile', game.x + x, game.z + z, 'patrol');
        testGuard.stagger = 1;
        world.display(game, gameTime, 0, 0, null);
        return testGuard.hp;
      };
      window.advanceContact = (phase) => {
        const s = activeSword;
        let remaining = Math.max(0, phase - (1 - swing)) * s.duration;
        while (remaining > 1e-6) {
          const dt = Math.min(1 / 120, remaining);
          gameTime += dt;
          advanceSwing(game, dt);
          remaining -= dt;
        }
        world.display(game, gameTime, swing, 0, null);
        const hit = s.impact;
        const report = {
          phase: 1 - swing,
          hp: testGuard.hp,
          kind: hit?.kind,
          hitAt: hit?.phase,
          contact: s.contact,
          projectedGap: null,
          externalGap: null,
          angle: null,
          travel: Math.hypot(game.x + 21, game.z + 50),
          duration: s.duration,
          latePhase: swordMotionPhase(s, phase),
        };
        if (hit) {
          const trace = swordEdge(game, s, swordMotionPhase(s, phase), swordTrace());
          const eye = world.camera.worldToLocal(trace.eye.clone());
          const view = (q) =>
            world.camera.worldToLocal(q.clone()).sub(eye).multiplyScalar(swordViewScale).add(eye);
          const expected = view(trace.tip),
            actual = world.weapon.localToWorld(new THREE.Vector3(0, 1.09, 0));
          world.camera.worldToLocal(actual);
          report.projectedGap = actual.distanceTo(expected);
          const third = world.fieldHero?.visible && world.fieldHero.getObjectByName('blade');
          if (third) {
            const point = (i) => {
              const v = new THREE.Vector3().fromBufferAttribute(third.geometry.attributes.position, i);
              return third.localToWorld(third.applyBoneTransform(i, v));
            };
            const tip = point(20).add(point(23)).multiplyScalar(0.5);
            const base = point(0).add(point(3)).multiplyScalar(0.5);
            report.externalGap = tip.distanceTo(trace.tip);
            report.angle = tip.sub(base).normalize().angleTo(trace.axis);
          }
        }
        return report;
      };
    });
    async function photo(name) {
      const dir = process.env.SWORD_SHOTS || process.env.SHOTS;
      if (!dir) return;
      await fs.mkdir(dir, { recursive: true });
      await page.screenshot({ path: path.join(dir, 'sword-' + name + '.png') });
    }
    const results = [];
    for (const [type, hand] of [
      ['cut', 'whole'],
      ['returnCut', 'whole'],
      ['heavy', 'whole'],
      ['cut', 'lost'],
    ]) {
      await page.evaluate(([n, h]) => contactStart(0, -2, n, h), [type, hand]);
      await page.keyboard.press(type === 'heavy' ? 'g' : 'f');
      const c = await page.evaluate(() => activeSword.contact);
      const before = await page.evaluate((p) => advanceContact(p), c - 0.04);
      await photo(type + '-' + hand + '-gather');
      const crossed = await page.evaluate((p) => advanceContact(p), c + 0.02);
      assert.equal(before.hp, 58);
      assert.equal(crossed.kind, 'actor', JSON.stringify(crossed));
      assert(crossed.hp < 58 && crossed.hitAt >= c - 0.022 && crossed.hitAt < c + 0.025);
      assert(
        crossed.projectedGap < 0.2,
        'Near-field and traced blade tips diverged ' + JSON.stringify(crossed),
      );
      assert(crossed.travel > 0.24 && crossed.travel < 0.7);
      await photo(type + '-' + hand + '-contact');
      if (hand === 'whole') {
        const outside = await page.evaluate((p) => {
          prefs.camera = 'shoulder';
          return advanceContact(p);
        }, c + 0.032);
        assert(
          outside.angle !== null && outside.angle < 0.15,
          'Shoulder camera blade direction ' + JSON.stringify(outside),
        );
        assert(outside.externalGap < 0.43, 'Shoulder camera blade tip ' + JSON.stringify(outside));
        await photo(type + '-shoulder');
        await page.evaluate(() => {
          prefs.camera = 'first';
        });
      }
      const end = await page.evaluate(() => advanceContact(0.99));
      assert.equal(end.hp, crossed.hp);
      results.push({
        type,
        hand,
        at: crossed.hitAt,
        projection: crossed.projectedGap,
        travel: crossed.travel,
      });
    }
    await page.evaluate(() => contactStart(1.33, -1.8, 'cut'));
    await page.keyboard.press('f');
    const oblique = await page.evaluate(() => advanceContact(0.99));
    assert.equal(oblique.hp, 58, 'Off-axis figure inside old selection cone should be missed');
    assert.equal(oblique.kind, undefined);
    await page.evaluate(() => contactStart(0, -3.8, 'heavy'));
    await page.keyboard.press('g');
    const far = await page.evaluate(() => advanceContact(0.99));
    assert.equal(far.hp, 58, 'Distant unchecked target must not take damage');
    await page.evaluate(() => contactStart(0, -4, 'cut'));
    await page.keyboard.press('f');
    const spent = await page.evaluate(() => {
      advanceContact(0.2);
      return game.stamina;
    });
    await page.keyboard.press('g');
    assert.equal(await page.evaluate(() => activeSword.next), undefined, 'Early tap is outside the buffer');
    await page.evaluate(() => advanceContact(0.87));
    await page.keyboard.press('g');
    await page.keyboard.press('g');
    const chained = await page.evaluate(() => {
      const old = activeSword;
      advanceSwing(game, swing * old.duration + 0.001);
      return { name: activeSword?.name, phase: 1 - swing, spent: game.stamina, old: old.name };
    });
    assert.equal(chained.name, 'heavy', JSON.stringify(chained));
    assert(chained.phase < 0.01 && spent - chained.spent === 22, 'A buffered strike is paid for once');
    await page.evaluate(() => contactStart(0, -4, 'cut'));
    await page.keyboard.press('f');
    await page.evaluate(() => advanceContact(0.87));
    await page.keyboard.press('g');
    await page.keyboard.down('r');
    const guarded = await page.evaluate(() => {
      const old = activeSword;
      tickGuard(0.015);
      advanceSwing(game, swing * old.duration + 0.001);
      return { name: activeSword?.name, stamina: game.stamina };
    });
    await page.keyboard.up('r');
    assert.equal(guarded.name, undefined, 'R cancels the queued swing');
    assert.equal(guarded.stamina, spent);
    await page.evaluate(() => contactStart(0, -2, 'cut'));
    await page.keyboard.press('f');
    const recoil = await page.evaluate(() => {
      const origin = point(testGuard.x, testGuard.z);
      advanceContact(activeSword.contact + .02);
      const atImpact = distance(origin, testGuard);
      stepActor(testGuard, 1/120);
      const firstStep = distance(origin, testGuard);
      for (let i = 0; i < 23; i++) stepActor(testGuard, 1/120);
      return { atImpact, firstStep, total: distance(origin, testGuard) };
    });
    assert(recoil.atImpact < 1e-5 && recoil.firstStep > .003 && recoil.firstStep < .025, JSON.stringify(recoil));
    assert(recoil.total > .123 && recoil.total < .137, JSON.stringify(recoil));

    // Register a narrow solid using the exact same obstacle bookkeeping as buildings.
    await page.evaluate(() => {
      contactStart(0, -2, 'cut');
      world.bound(game.x, game.z - 1.0, 2.5, 0.12);
    });
    await page.keyboard.press('f');
    const interrupted = await page.evaluate(() => advanceContact(0.6));
    assert.equal(interrupted.kind, 'solid', JSON.stringify(interrupted));
    assert.equal(interrupted.hp, 58);
    assert(interrupted.latePhase < interrupted.hitAt, 'The arm reverses on a hard surface.');
    await photo('barrier');
    assert.deepEqual(faults, []);
    console.log('Blade contact', JSON.stringify({ results, oblique, far, interrupted }));
  } finally {
    await page.close();
  }
};
