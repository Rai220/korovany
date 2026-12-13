const { testPage } = require('./browser.cjs');
testPage(async ({ page, start, assert, shot }) => {
  await start(3);
  const res = await page.evaluate(() => {
    if (ui.audio.on) ui.audio.toggle();
    const g = game,
      s = g.s,
      p = g.p;
    const key = (code) => {
      ui.press(code);
      delete ui.keys[code];
    };
    const tick = (n) => {
      for (let i = 0; i < n; i++) {
        if (p.health < 70 || p.bleed) key('KeyH');
        if (g.nearbyEnemy(5) && p.resonance >= 50) key('KeyZ');
        g.tick(0.05);
      }
    };
    for (const id of [2, 10, 0]) {
      const q = s.herds[id];
      if (!q.active) {
        // Move the fixture away from the previous pack before requesting a
        // dispatch. The in-game mechanics forbid despawning a visible herd.
        Object.assign(g.p, { x: -112, z: 84, lift: 0, vy: 0 });
        ui.perform('markHerd-' + q.id);
        if (!q.active || !g.caravans.live.includes(q) || g.caravans.live.length !== 4)
          throw Error('dispatch ' + q.id);
        ui.close();
      }
      Object.assign(p, { x: q.x, z: q.z });
      key('KeyE');
      if (g.mount?.id !== id) throw Error('unable to take ' + id);
      if (id !== 0) key('KeyE');
    }
    key('KeyC');
    ui.perform('convoy');
    if (!s.convoy) throw Error('no convoy');
    // Follow the lead cow along the home stretch. Wait for the others.
    ui.keys = { KeyW: true };
    for (let i = 0; i < 100 && dist(p, pens[3]) > 1.8; i++) tick(1);
    ui.keys = { KeyJ: true };
    key('Digit2');
    for (let i = 0; i < 520; i++) {
      const enemy = g.acquire(true);
      if (enemy) s.yaw = angle(p, enemy);
      const owned = s.herds.filter((h) => h.owned && h !== g.mount).sort((a, b) => b.ownedAt - a.ownedAt);
      if (
        owned.length === 2 &&
        owned.every((v, i) => dist(v, (i ? owned[0] : g.mount).cows.at(-1)) < 4.1 && v.drive > 9) &&
        g.prompt?.label.includes('3 из 3')
      )
        break;
      tick(1);
    }
    ui.keys = {};
    const status = s.herds.filter((h) => h.owned).map((h) => [h.id, h.drive, dist(h, pens[3]), h.x, h.z]);
    const time = s.time,
      mode = g.prompt?.kind;
    key('KeyE');
    tick(2);
    const sold = s.sold,
      cash = p.gold;
    return { status, time, mode, sold, cash, saved: loadSave()?.sold, hp: p.health, screen: ui.screen };
  });
  console.log(res);
  await shot('convoy');
  assert.equal(res.sold, 3);
  assert.equal(res.saved, 3);
  const found = await page.evaluate(() => {
    ui.start(3);
    const g = game,
      s = g.s,
      p = g.p;
    const log = [];
    for (const v of s.calves) {
      Object.assign(p, { x: v.x, z: v.z, lift: 0, vy: 0 });
      game.findPrompt();
      ui.press('KeyE');
      if (!v.rescued) throw Error('missing interaction ' + v.name + ' ' + game.prompt?.kind);
      const q = nearestPen(p);
      // Isolate walking behaviour from the other tests.
      const target = world.path(p, q);
      for (const w of target) {
        const d = dist(p, w);
        g.s.yaw = angle(p, w);
        ui.keys = { KeyW: true };
        for (let i = 0; i < Math.ceil(d / 0.26) && dist(p, w) > 0.25; i++) {
          game.tick(0.08);
          if (p.bleed || p.health < 70) game.medicine();
        }
      }
      ui.keys = {};
      if (!v.home && !ui.screen && dist(v, p) > 2.62)
        for (let i = 0; i < 80 && dist(v, p) > 2.62; i++) game.tick(0.05);
      if (!ui.screen && dist(p, q) < 3.57) {
        g.findPrompt();
        if (g.prompt?.kind === 'reunion') ui.press('KeyE');
      }
      log.push([v.name, dist(v, q), v.home, dist(p, q), ui.screen]);
      if (!v.home) break;
    }
    return { log, reunited: s.reunited, crown: s.perks.crown };
  });
  console.log(found);
  assert.equal(found.reunited, 255);
  assert.equal(found.crown, true);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
