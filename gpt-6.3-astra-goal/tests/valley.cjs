// Test doors at the actual walkable threshold, persistence, workbenches,
// every patron, every wind pad, the portrait mode and physical traversal.
const { testPage } = require('./browser.cjs');
testPage(async ({ page, start, assert, shot }) => {
  await start();
  // Freeze the road book only after the live prologue hands it back.
  await page.keyboard.press('t');
  const doors = await page.evaluate(() => {
    const s = game.s,
      p = game.p;
    const check = (v, caption) => {
      if (!v) throw Error(caption);
    };
    const result = [];
    for (const d of world.doors) {
      check(!world.near(d.x, d.z, 0.38), 'door blocked ' + d.id);
      const trail = world.path({ x: -23, z: 29 }, d);
      check(dist(trail.at(-1), d) < 2, 'no outdoor path ' + d.id);
      Object.assign(p, { x: d.x, z: d.z, yaw: d.turn + PI });
      const herds = s.herds.map((v) => [v.x, v.z, v.cows.length]);
      game.findPrompt();
      check(game.prompt?.kind === 'enter', d.id + ' ' + game.prompt?.label);
      game.interact();
      check(inside?.door.id === d.id, 'failed to enter ' + d.id);
      for (const point of inside.objects)
        if (inside.available(point)) {
          const path = world.path(p, point);
          check(dist(path.at(-1) || p, point) < point.r, d.id + ' ' + point.kind + ' unreachable');
        }
      Object.assign(p, { x: inside.exit.x, z: inside.exit.z });
      game.interact();
      check(!inside, 'failed to exit ' + d.id);
      check(!world.near(p.x, p.z, 0.38), 'exit collision ' + d.id);
      check(
        JSON.stringify(herds) === JSON.stringify(s.herds.map((v) => [v.x, v.z, v.cows.length])),
        'lost exterior'
      );
      result.push(d.id);
    }
    return result;
  });
  console.log('Reachable and enterable', doors);
  assert.equal(doors.length, 19);
  // Visit common room; initiate the interaction from a walkable point.
  const report = await page.evaluate(() => {
    const ok = (v, message) => {
      if (!v) throw Error(message);
    };
    const walkToItem = (kind) => {
      const q = inside.objects.find((v) => v.kind === kind);
      const path = world.path(game.p, q);
      const point = path.at(-1) || game.p;
      game.p.x = point.x;
      game.p.z = point.z;
      game.findPrompt();
      ok(game.prompt?.q === q, 'bad prompt for ' + kind + ' ' + game.prompt?.label);
      game.interact();
    };
    const enter = (id) => {
      let d = world.doors.find((v) => v.id === id);
      game.p.x = d.x;
      game.p.z = d.z;
      game.interact();
      ok(inside?.door.id === id, 'room ' + id);
    };
    enter('3-0');
    walkToItem('host');
    ui.perform('gift');
    walkToItem('host');
    ui.perform('hire');
    walkToItem('stove');
    ui.perform('brew');
    ui.close();
    walkToItem('book');
    ui.close();
    walkToItem('bed');
    ui.perform('evening');
    walkToItem('chest');
    ok(inside.progress.chest, 'chest');
    const balance = game.p.gold;
    ui.press('KeyK');
    ui.press('KeyL');
    ok(inside?.progress.chest && game.p.gold === balance, 'chest persistence');
    walkToItem('out');
    ok(
      game.fighters.some((n) => n.id === game.s.companion.id),
      'ally absent'
    );
    for (const id of ['1-0', '2-0']) {
      enter(id);
      walkToItem('rune');
      ok(inside.progress.sigil, 'seal missing');
      walkToItem('chest');
      ok(inside.progress.chest, 'locked treasure');
      walkToItem('out');
    }
    return [game.p.maxHp, game.s.weather.hour, game.s.herbs, game.s.companion.name, game.p.gold];
  });
  console.log('Inn, hire, crafting, reading, time, treasure', report);
  assert.equal(report[0], 130);
  assert.equal(report[2], 0);
  const sky = await page.evaluate(() => {
    ui.start(3);
    const log = [];
    for (let i = 0; i < 4; i++) {
      const link = world.marks.springs[i],
        p = game.p;
      Object.assign(p, { x: link.x, z: link.z, lift: 0, vy: 0 });
      game.place();
      if (world.near(link.x, link.z, 0.361)) throw Error('blocked spring ' + i);
      ui.keys = {};
      game.jump();
      for (let step = 0; step < 120 && p.launch; step++) game.tick(0.043);
      if (!p.gliding) throw Error('no launch ' + i);
      const isle = world.marks.isles[i];
      ui.keys.KeyW = true;
      for (let step = 0; step < 141 && dist(p, isle) > 0.37; step++) game.tick(0.044);
      ui.keys = {};
      for (let step = 0; step < 150 && p.gliding; step++) game.tick(0.05);
      game.findPrompt();
      const height = walkingSurface(p.x, p.z) + p.lift;
      log.push([i, game.prompt?.kind, dist(p, isle), height, isle.y]);
      if (game.prompt?.kind === 'jewel') game.interact();
    }
    return [log, game.s.skyKeys];
  });
  console.log('Wind pads and glider', sky);
  assert.equal(sky[1], 15);
  assert.ok(sky[0].every((v) => Math.abs(v[3] - v[4]) < 0.02));
  const locomotion = await page.evaluate(() => {
    ui.start(3);
    const c = game.tales.fires[0],
      log = [];
    for (let [type, x, z, yaw] of [
      ['vault', -60, -36.19, PI],
      ['climb', -54, -39.48, PI],
      ['sit', c.x, c.z + 1.14, PI],
    ]) {
      Object.assign(game.p, { x, z, yaw, lift: 0, vy: 0 });
      game.s.yaw = yaw;
      game.moveAngle = null;
      ui.keys = {};
      game.place();
      if (type !== 'sit') game.jump();
      else {
        game.interact();
        ui.perform('sit');
      }
      for (let i = 0; i < 9; i++) game.tick(0.04);
      const mode = rizzi.motion.state;
      for (let i = 0; i < 59; i++) game.tick(0.04);
      if (type === 'sit') {
        if (rizzi.motion.moves.sit?.phase !== 'idle') throw Error('not seated');
        game.interact();
        for (let j = 0; j < 20; j++) game.tick(0.04);
      }
      log.push([type, mode, game.p.z, game.p.lift, !!game.travelMove]);
    }
    return log;
  });
  console.log('Contextual movement', locomotion);
  assert.ok(locomotion.every((v) => v[0] === v[1] && !v[4]));
  assert.ok(locomotion[0][2] < -37.3 && locomotion[1][3] > 1 && Math.abs(locomotion[2][3]) < 0.02);
  const assignments = [];
  for (let i = 0; i < 4; i++) {
    let entry = await page.evaluate((i) => {
      const g = game,
        p = g.p,
        v = g.people.local(i);
      p.x = v.x;
      p.z = v.z;
      p.yaw = v.yaw;
      ui.keys = {};
      g.findPrompt();
      if (g.prompt?.kind !== 'resident') throw Error('wrong speaker ' + g.prompt?.kind + ' ' + i);
      g.interact();
      return [ui.screen, g.people.id];
    }, i);
    assert.deepEqual(entry, ['resident', i]);
    await page.waitForTimeout(337);
    const frame = await page.evaluate(() => {
      const a = ui.conversation.actor;
      const point = a.skull.getWorldPosition(vec()).project(camera);
      return [a.root.visible, a.identity.id, point.x, point.y];
    });
    assert.ok(
      frame[0] && frame[1] === 16 + i && frame[2] < -0.15 && frame[2] > -0.75 && Math.abs(frame[3]) < 0.79,
      frame.join()
    );
    await shot('resident-' + i);
    await page.click('[data-action="request"]');
    assignments.push(await page.evaluate(() => game.s.tracking));
  }
  assert.deepEqual(assignments, [0, 1, 2, 3]);
  const storm = await page.evaluate(() => {
    const g = game,
      p = g.p;
    g.s.weather.season = 3;
    g.s.weather.thunder = 0.04;
    g.s.weather.left = 30;
    g.tick(0.09);
    if (!g.tales.shock) throw Error('storm has no target');
    ui.press('KeyZ');
    g.interact();
    if (ui.screen !== 'resident') throw Error('no blacksmith');
    ui.close();
    const v = g.people.local(2);
    p.x = v.x;
    p.z = v.z;
    g.interact();
    const glass = g.s.thunderGlass;
    ui.perform('favor');
    return [glass, g.s.thunderGlass, g.s.errands[2], !!g.tales.shock];
  });
  console.log('Lightning and reward', storm);
  assert.deepEqual(storm, [1, 0, 3, false]);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
