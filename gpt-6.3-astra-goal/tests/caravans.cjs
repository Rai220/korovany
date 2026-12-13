const { testPage } = require('./browser.cjs');
testPage(async ({ page, start, assert, shot }) => {
  await start(3);
  // Finish the interruptible escape before choosing a particular pack
  // animal. E during the prologue instead mounts the lead cow at the road.
  await page.keyboard.press('t');
  const driven = await page.evaluate(() => {
    ui.audio.toggle();
    const rows = [];
    for (let i = 0; i < lanes.length; i++) {
      const g = game,
        s = g.s,
        h = s.herds[i],
        p = g.p;
      if (!h.active) {
        // Move the fixture away from the previous pack before requesting a
        // dispatch. The in-game mechanics forbid despawning a visible herd.
        Object.assign(g.p, { x: -112, z: 84, lift: 0, vy: 0 });
        ui.perform('markHerd-' + h.id);
        if (!h.active || !g.caravans.live.includes(h) || g.caravans.live.length !== 4)
          throw Error('dispatch ' + h.id);
        ui.close();
      }
      // Each fixture places Rizzi beside an actual pack cow. E chooses the
      // closest animal and that individual must lead the same herd.
      const q = h.cows[1],
        tag = q.tag,
        breed = livestockKind(h, q);
      const offsets = [1, -1, 0];
      for (const side of offsets) {
        const x = q.x + side * 0.95 * cos(q.yaw),
          z = q.z - side * 0.95 * sin(q.yaw);
        if (!world.near(x, z, 0.4)) {
          Object.assign(p, { x, z, lift: 0, vy: 0 });
          break;
        }
      }
      const before = h.cows.length;
      g.findPrompt();
      ui.press('KeyE');
      if (!g.mount || g.mount !== h || h.tag !== tag || livestockKind(h) !== breed)
        throw Error(JSON.stringify([i, g.prompt?.label, g.mount?.id, tag, h.tag, p.x, p.z]));
      const initial = h.yaw;
      ui.keys = { KeyW: true, KeyD: true };
      for (let j = 0; j < 10; j++) g.tick(0.05);
      const dist1 = h.drive,
        angleTurn = abs(h.yaw - initial);
      ui.keys = {};
      ui.press('KeyQ');
      ui.press('Space');
      g.tick(0.05);
      const jumped = h.lift > 0.01,
        fan = h.wedge;
      if (i === 0) {
        ui.press('KeyK');
        ui.press('KeyL');
        if (game.mount?.tag !== tag || !game.mount.wedge || abs(game.p.x - p.x) > 0.01)
          throw Error('save mounted');
      }
      rows.push([
        i,
        dist1,
        angleTurn,
        jumped,
        fan,
        before === g.mount.cows.length,
        new Set([h, ...h.cows].map((c) => c.tag)).size === before + 1,
      ]);
      ui.keys = {};
      for (let j = 0; j < 20; j++) game.tick(0.05);
      game.caravans.leave();
      if (game.mount)
        throw Error(
          'could not dismount herd ' +
            JSON.stringify([
              i,
              h.lift,
              world.support(h),
              h.x,
              h.z,
              world.around(h.x, h.z),
              ui.screen,
              p.health,
              p.bleed,
              h.vy,
            ])
        );
      if (game.p.bleed || game.p.health < 75) game.medicine();
    }
    return rows;
  });
  console.log('Herd ID / metres / rotation / jump / formation / size / unique individuals', driven);
  for (const [i, d, a, ...features] of driven)
    assert.ok(d > 0.5 && a > 0.2 && features.every(Boolean), 'herd ' + i);
  for (const n of [0, 1, 2]) {
    const r = await page.evaluate((idx) => {
      ui.start(3);
      const g = game,
        p = g.p,
        s = g.s,
        h = s.herds[[0, 1, 3][idx]];
      if (idx) Object.assign(p, { x: h.x, z: h.z });
      ui.press('KeyE');
      ui.keys = {};
      if (g.mount !== h) throw Error('wrong start');
      ui.open('journal');
      ui.perform('page-3');
      ui.perform('course-' + idx);
      const log = [];
      let old = -1;
      for (let i = 0; i < 1640 && s.race; i++) {
        const turnTo = g.tales.course().point;
        const a = angle(h, turnTo) - h.yaw,
          error = Math.atan2(Math.sin(a), Math.cos(a));
        if (old !== s.race.count) {
          old = s.race.count;
          log.push([old, Math.round(s.race.elapsed * 10) / 10]);
        }
        ui.keys = {
          KeyA: error > 0.103,
          KeyD: error < -0.103,
          KeyW: abs(error) < 0.71,
          ShiftLeft: abs(error) < 0.279 && dist(h, turnTo) > 5 && h.pace > 12,
        };
        g.tick(0.05);
      }
      ui.keys = {};
      return {
        idx,
        log,
        best: s.best[idx],
        cups: s.cups,
        position: [h.x, h.z],
        saved: loadSave()?.best[idx],
      };
    }, n);
    console.log('Course', JSON.stringify(r));
    assert.ok(r.best > 0 && r.best === r.saved, 'time trial ' + n);
    await shot('course-' + n);
  }
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
