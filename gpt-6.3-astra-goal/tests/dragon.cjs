// Pressure, retreat, checkpoint and the previous save format. Cycle the
// same encounter for both defence inputs with an identical starting pose.
const { testPage } = require('./browser.cjs');
testPage(async ({ page, start, assert, shot }) => {
  await start(3);
  await page.keyboard.press('e');
  const old = await page.evaluate(() => {
    const s = JSON.parse(JSON.stringify(game.s));
    if (ui.audio.on) ui.audio.toggle();
    delete s.hunt;
    delete s.byre;
    s.won = s.finished = true;
    s.sold = 1;
    s.fragments = 7;
    const gold = s.hero.gold;
    ui.start(3, s);
    ui.screen = 'staging';
    return [
      stateValid(game.s),
      game.s.hunt.bull,
      game.s.hunt.slain,
      game.s.won,
      game.p.gold === gold,
      !!world.barn,
      game.objective().name,
    ];
  });
  assert.deepEqual(old, [true, true, false, true, true, true, 'Бубенец Искры']);
  const gate = await page.evaluate(() => {
    const testScene = () => {
      ui.start(3);
      const g = game,
        h = g.caravans.live[0],
        s = g.s,
        p = g.p;
      ui.screen = '';
      s.raid = g.tales.nestTimer = s.nextEvent = 9999;
      g.caravans.hijack(h, h);
      p.health = p.maxHp = 146;
      Object.assign(h, { x: 0, z: 65.51, lift: 0, vy: 0, yaw: PI, speed: 0 });
      Object.assign(p, { x: h.x, z: h.z, lift: 0, vy: 0, yaw: PI });
      lineUp(h, true);
      s.yaw = PI;
      s.sold = 1;
      s.fragments = 7;
      g.place(1 / 60);
      g.placeHerds();
      g.updateCamera(0);
      world.update(g.p, s.time);
      return g;
    };
    window.staged = testScene;
    const g = testScene(),
      s = g.s;
    const check = () => {
      g.findPrompt();
      return g.prompt?.kind;
    };
    const before = check();
    s.byre.bell = true;
    const afterBell = check();
    s.hunt.oath = true;
    const full = check();
    g.interact();
    ui.screen = 'inspect';
    window.heroStep = (n = 1) => {
      ui.screen = '';
      for (let k = 0; k < n && !ui.screen; k++) {
        clock += 1 / 60;
        game.tick(1 / 60);
      }
      const name = ui.screen;
      ui.screen = 'inspect';
      return name;
    };
    return [before, afterBell, full, game.s.bossActive, game.hunt?.n.dragon];
  });
  assert.deepEqual(gate, ['leave', 'leave', 'wake', true, true]);
  const positions = await page.evaluate(() => {
    const n = game.hunt.n,
      a = game.hunt.view;
    const table = {};
    let minHp = game.p.health,
      maxAngle = 0,
      old = camera.quaternion.clone();
    const frames = Math.ceil(60 * (chimeStage.arrive + chimeStage.inhale + chimeStage.breath + 0.654));
    for (let i = 0; i < frames; i++) {
      heroStep();
      const face = a.wing.mouth.clone().project(camera);
      const change = camera.quaternion.angleTo(old);
      if (i > 4) maxAngle = max(maxAngle, change);
      old.copy(camera.quaternion);
      if (i % 5 === 0) {
        const list = (table[n.mode] ??= []);
        list.push([face.x, face.y, abs(face.x) < 0.96 && abs(face.y) < 0.929 && face.z < 1]);
      }
      minHp = min(minHp, game.p.health);
    }
    return {
      stages: Object.fromEntries(
        Object.entries(table).map(([k, list]) => [k, list.filter((v) => v[2]).length / list.length])
      ),
      maxAngle,
      minHp,
      scars: n.scars.length,
      heat: game.hot,
      alive: n.hp,
      visible: a.wing.root.visible,
    };
  });
  console.log('Approach, sightline, dragon breath', positions);
  assert.ok(positions.visible && positions.scars === 7 && positions.minHp < 142 && positions.alive === 819);
  for (const rate of Object.values(positions.stages)) assert.ok(rate > 0.72, 'Lost target');
  assert.ok(positions.maxAngle < 0.092);
  await shot('dragon-trail');
  const retreat = await page.evaluate(() => {
    const h = game.mount;
    Object.assign(h, { x: 18, z: 98 });
    Object.assign(game.p, { x: h.x, z: h.z });
    heroStep(26);
    const n = game.hunt.n;
    const safe = n.waiting && n.scars.length === 0 && !n.delay;
    Object.assign(h, { x: 0, z: 65.5 });
    Object.assign(game.p, { x: h.x, z: h.z });
    heroStep(3);
    const returned = !n.waiting && n.mode === 'circle';
    clearBurn(game);
    game.p.health = 6;
    let screen;
    for (let i = 0; i < 600 && !screen; i++) screen = heroStep(1);
    const lethal = screen === 'death';
    if (lethal) {
      ui.screen = 'death';
      ui.perform('revive');
      heroStep();
    }
    return [
      safe,
      returned,
      lethal,
      game.s.bossActive,
      game.s.hunt.slain,
      game.p.health,
      game.p.burning,
      n.waiting,
    ];
  });
  console.log('Disengagement, death, respawn', retreat);
  assert.deepEqual(retreat, [true, true, true, true, false, 146, 0, true]);
  const response = await page.evaluate(() => {
    const table = [];
    for (const dodge of [false, true]) {
      const g = staged(),
        s = g.s;
      s.hunt.oath = s.byre.bell = true;
      g.tales.startBattle();
      g.caravans.leave(true);
      g.immune = 0;
      const n = g.hunt.n;
      n.fury = true;
      n.lift = 3.51;
      n.x = 1;
      n.z = 59;
      g.hunt.start('shower');
      const seconds = n.delay;
      heroStep(111);
      const warned = !$('guardCue').hidden;
      if (dodge) {
        ui.keys.KeyD = true;
        g.roll();
        ui.keys = {};
      }
      heroStep(27);
      table.push({ seconds, warned, health: g.p.health, scars: n.scars.length, roll: g.dodge });
    }
    return table;
  });
  console.log('Without dodge, with dodge', response);
  assert.ok(response.every((q) => q.seconds >= 1.6 && q.warned && q.scars === 5));
  assert.ok(response[0].health < 116 && response[1].health > 141);
  const legacy = await page.evaluate(() => {
    const g = staged(),
      s = g.s,
      p = g.p;
    s.finished = s.hunt.slain = s.hunt.oath = s.byre.bell = s.won = true;
    const first = bellChallenge(g);
    g.findPrompt();
    g.interact();
    const n = s.entities.find((n) => n.final);
    if (!n || n.dragon || n.species !== 3) throw Error('Wrong encore');
    const seen = new Set();
    const route = [];
    const fire = (k) => {
      ui.press(k);
      delete ui.keys[k];
    };
    for (let i = 0; i < 2100 && !s.hunt.bull; i++) {
      const h = g.mount;
      if (!h) throw Error('Lost mount');
      ui.keys = {};
      if (p.potions && (p.bleed || p.health < p.maxHp * 0.67)) fire('KeyH');
      if (n.fury) seen.add('rage');
      if (n.ward || dist(p, n) > 19) {
        g.faceGoal();
        if (
          n.ward &&
          !h.rush &&
          h.chargeCD <= 0 &&
          h.pace > 20 &&
          cos(angle(h, n) - h.yaw) > 0.991 &&
          dist(h, n) < 12.4
        ) {
          fire('KeyX');
          route.push('ram');
        } else if (dist(p, n) > 10.4 && cos(angle(h, n) - h.yaw) > 0.934) ui.keys.KeyW = true;
      } else {
        if (!p.range) fire('Digit2');
        s.yaw = angle(p, n);
        ui.keys.KeyJ = true;
        if (p.resonance >= 50 && dist(p, n) < 6.3) fire('KeyZ');
      }
      g.tick(0.05);
      if (ui.screen) throw Error('Buran opened ' + ui.screen);
    }
    ui.keys = {};
    ui.screen = 'inspect';
    return [
      first,
      s.won,
      s.hunt.slain,
      s.hunt.bull,
      !s.bossActive,
      seen.has('rage'),
      route.length,
      !!loadSave()?.hunt?.bull,
      bellChallenge(g),
    ];
  });
  console.log('Optional Buran', legacy);
  assert.deepEqual(legacy.slice(0, 6), ['bull', true, true, true, true, true]);
  assert.ok(legacy[6] > 0 && legacy[7] && !legacy[8]);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
