const { testPage } = require('./browser.cjs');
testPage(async ({ page, start, assert, shot }) => {
  await start(3);
  // Enter through the completed Echo shrine. Upper chambers are covered
  // separately in story.cjs. All underground movement here uses normal keys.
  await page.evaluate(() => {
    if (ui.audio.on) ui.audio.toggle();
    for (const d of ruins)
      game.s.halls[d.id] = {
        done: true,
        unlocked: true,
        guardianDead: true,
        notes: [0, 2, 1],
        turns: [0, 1, 0],
        stones: [4, 3],
        visits: 1,
      };
    game.s.fragments = 7;
    const entrance = game.tales.portals[0];
    Object.assign(game.p, { x: entrance.x, z: entrance.z });
    game.interact();
    if (inside?.door.id !== 'echo') throw Error('entry');
    Object.assign(game.p, { x: 6.1, z: -18.515 });
    game.interact();
    if (inside?.door.id !== 'archive') throw Error('descent');
  });
  const walk = async (x, z, mode = '') =>
    page.evaluate(
      ([x, z, mode]) => {
        const p = game.p,
          g = game,
          target = { x, z };
        let at = 0,
          stalled = 0;
        const point = { x: p.x, z: p.z };
        for (; at < 500; at++) {
          const d = dist(p, target);
          if (d < 0.218) break;
          ui.keys = { KeyW: true };
          g.s.yaw = angle(p, target);
          if (mode === 'jump' && p.lift < 0.01) {
            const dz = Math.sign(z - p.z);
            const hit = inside.beams.find(
              (v) => abs(v.z - p.z) < 1.18 && (v.z - p.z) * dz > 0 && v.a.visible
            );
            if (hit) g.jump();
          }
          const px = p.x,
            pz = p.z;
          g.tick(0.041);
          if (Math.hypot(px - p.x, pz - p.z) < 0.001) stalled++;
          else stalled = 0;
          if (stalled > 20 || ui.screen) break;
        }
        ui.keys = {};
        g.tick(0.03);
        if (dist(p, target) > 0.39)
          throw Error(JSON.stringify({ point, target, x: p.x, z: p.z, at, stalled, s: ui.screen }));
        return [p.x, p.z, p.lift, g.prompt?.label];
      },
      [x, z, mode]
    );
  const use = async (kind) =>
    page.evaluate((kind) => {
      game.findPrompt();
      if (game.prompt?.q.kind !== kind) throw Error('expected ' + kind + ' got ' + game.prompt?.label);
      game.interact();
      return inside?.progress.seals;
    }, kind);
  await walk(0, 5.6);
  await page.waitForTimeout(340);
  await shot('bureau');
  await walk(0, 1.89);
  await use('clerk');
  await page.keyboard.press('Escape');
  await walk(-10.81, 1.84);
  await walk(-12.74, -7.6);
  await walk(-17.51, -7.6);
  await walk(-17.51, 7.74);
  await walk(-22.47, 7.74);
  await walk(-22.47, -7.71);
  await walk(-28.81, -7.71);
  await use('lever');
  await walk(-28.84, 6.942);
  assert.equal(await use('imprint'), 1);
  await page.keyboard.press('k');
  await page.keyboard.press('l');
  assert.equal(await page.evaluate(() => inside.door.id), 'archive');
  await walk(-28.81, -7.71);
  await walk(-22.47, -7.71);
  await walk(-22.47, 7.74);
  await walk(-17.51, 7.74);
  await walk(-17.51, -7.6);
  await walk(-12.74, -7.6);
  await walk(-12.74, 0);
  await walk(-8, 0);
  await walk(-4.39, -6.4);
  await walk(0, -8.9);
  await page.waitForTimeout(250);
  await shot('beams');
  await walk(0, -28.03, 'jump');
  assert.equal(await use('imprint'), 3);
  await walk(0, -7.96);
  await walk(4.37, -5.07);
  await walk(7, 0);
  await walk(11.52, 0);
  await page.waitForTimeout(250);
  await shot('mosaic');
  await walk(16, 0);
  await walk(16, -3.2);
  await walk(21.33, -3.2);
  await walk(21.33, 0);
  await walk(24, 0);
  await walk(24, 3.2);
  await walk(28.4, 3.2);
  assert.equal(await use('imprint'), 7);
  await walk(12.32, 0);
  await walk(6.31, 0);
  await walk(5.21, 2.68);
  await walk(0, 2.51);
  await use('clerk');
  await page.click('[data-action=certificate]');
  await shot('licence');
  await page.keyboard.press('Escape');
  const s = await page.evaluate(() => [inside.progress.licence, loadSave().perks.licence, game.p.gold]);
  assert.deepEqual(s, [true, true, 116]);
  await walk(0, 16.62);
  await walk(-7.97, 16.64);
  await use('upper');
  assert.equal(await page.evaluate(() => inside.door.id), 'roots');
  console.log('Echo → Registry → 3 seals → МУ → Roots', s);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
