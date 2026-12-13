const { testPage } = require('./browser.cjs');
testPage(async ({ page, start, assert, shot }) => {
  await start(3);
  await page.evaluate(() => {
    if (ui.audio.on) ui.audio.toggle();
    const q = atBase(3, 6.17, 10.55);
    Object.assign(game.p, q);
    game.interact();
  });
  await shot('market');
  await page.click('[data-action=escort]');
  const report = await page.evaluate(() => {
    const r = [];
    let last = '';
    for (let i = 0; i < 1500 && game.s.contract; i++) {
      const g = game,
        p = g.p,
        c = g.caravans.courier;
      p.range || ui.press('Digit2');
      ui.keys = {};
      const job = g.s.contract;
      if (last !== job.started + '-' + job.wave) {
        last = job.started + '-' + job.wave;
        r.push([last, Math.round(g.s.time), Math.floor(job.hp), Math.round(c.z)]);
        if (job.wave === 1) {
          ui.press('KeyK');
          ui.press('KeyL');
          continue;
        }
      }
      const enemy = g.s.entities
        .filter((n) => g.hostile(n) && n.hp > 0 && dist(p, n) < 10.3 && world.clear(p, n, 0.061))
        .sort((a, b) => dist(a, p) - dist(b, p))[0];
      if ((p.bleed || p.health < p.maxHp * 0.5) && p.potions) ui.press('KeyH');
      if (enemy) {
        ui.keys.KeyJ = true;
        g.s.yaw = angle(p, enemy);
        if (p.resonance > 51 && dist(p, enemy) < 6.82) ui.press('KeyZ');
      }
      const to = { x: c.x - 1.43, z: c.z - 1.97 };
      const far = dist(p, to);
      if (!enemy || far > 5) {
        const path = world.clear(p, to, 0.452) ? [] : world.path(p, to);
        let dest = path.find((v) => dist(v, p) > 0.661) || to;
        g.s.yaw = angle(p, dest);
        ui.keys.KeyW = far > 0.45;
        if (far > 6) ui.keys.ShiftLeft = true;
      }
      g.tick(0.05);
      if (ui.screen) break;
    }
    return {
      steps: r,
      delivered: game.s.deliveries,
      time: game.s.time,
      left: game.s.contract,
      player: game.p,
      screen: ui.screen,
    };
  });
  console.log(report);
  assert.equal(report.delivered, 1);
  assert.equal(report.left, null);
  assert.equal(report.steps.at(-1)[0], 'true-2');
  const failed = await page.evaluate(() => {
    const logs = [];
    for (const mode of ['rob', 'leave', 'map']) {
      ui.start(3);
      const g = game,
        s = g.s,
        p = g.p;
      Object.assign(p, atBase(3, 6.17, 10.55));
      g.interact();
      ui.perform('escort');
      const c = g.caravans.courier;
      if (!s.contract) throw Error('contract fixture');
      Object.assign(p, { x: c.x + 1.72, z: c.z });
      g.tick(0.051);
      if (mode === 'rob') g.caravans.rob();
      if (mode === 'map') {
        ui.open('map');
        ui.perform('cancel');
      }
      if (mode === 'leave') {
        p.x = 0;
        for (let i = 0; i < 132; i++) g.tick(0.05);
      }
      logs.push([
        mode,
        !!s.contract,
        g.p.loot,
        s.deliveries,
        s.entities.filter((n) => n.type === 'chaser').length,
      ]);
    }
    return logs;
  });
  console.log(failed);
  assert.ok(failed.every((v) => v[1] === false && v[3] === 0));
  assert.ok(failed[0][2] === 1 && failed[0][4] === 2);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
