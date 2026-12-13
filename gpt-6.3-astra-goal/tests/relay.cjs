// A real mounted run with a mid-route save. Only the two start locations
// are fixtures. After mounting, only keys, time and the player's view advance.
const { testPage } = require('./browser.cjs');
testPage(async ({ page: p, start, assert, shot }) => {
  await start(3);
  await p.keyboard.press('t');
  const checks = await p.evaluate(() => {
    const hero = game.p,
      c = game.tales.fires[0];
    const survey = passFires.map((q, i) => {
      const [x, z] = standOffsets[i];
      return (
        !world.near(q.x, q.z, 0.789) && !world.near(q.x + x, q.z + z, 0.558) && waterDepth(q.x, q.z) < 0.031
      );
    });
    Object.assign(hero, { x: c.x + 1.42, z: c.z, yaw: Math.PI });
    game.s.yaw = Math.PI;
    game.findPrompt();
    return [survey, game.prompt?.kind];
  });
  assert.equal(checks[1], 'camp');
  assert.ok(checks[0].length === 9 && checks[0].every(Boolean));
  await p.keyboard.press('e');
  await p.click('[data-action=nightDrive]');
  await shot('night-order');
  await p.click('[data-action=commenceRelay]');
  await p.waitForFunction(() => game.s.nightRide && rizzi.lamp.body.visible);
  assert.ok(
    await p.evaluate(() => world.barn.heat === 0 && !world.barn.fire.visible && !game.flyby),
    'the incident must be over by nightfall'
  );
  await shot('night-lantern');
  const ready = await p.evaluate(() => {
    const g = game,
      h = g.caravans.nearest();
    Object.assign(g.p, { x: h.x, z: h.z });
    g.findPrompt();
    const offer = g.prompt?.kind;
    ui.press('KeyE');
    ui.keys = {};
    return [offer, g.mount?.id, g.caravans.live.length, g.s.nightRide?.index, g.p.gold];
  });
  assert.deepEqual(ready.slice(0, 4), ['ride', 0, 4, 0]);
  let record = [];
  for (let i = 0; i < 3; i++) {
    const run = await p.evaluate((stage) => {
      const g = game,
        s = g.s,
        p = g.p,
        job = s.nightRide;
      const tap = (k) => {
        ui.press(k);
        delete ui.keys[k];
      };
      if (!job || job.index !== stage) throw Error('missing watch route');
      let stationary = 0,
        spells = 0,
        peak = 0,
        pressed = false;
      for (let j = 0; j < 850 && job.index === stage && s.nightRide; j++) {
        if (!g.mount || ui.screen) break;
        const h = g.mount,
          q = passFires[job.route[stage]];
        const goal =
          stage === 1 && h.z > 13 ? { x: -48, z: 12 } : stage === 1 && h.z > -8 ? { x: -48, z: -11 } : q;
        const f = angle(h, goal) - h.yaw,
          turn = Math.atan2(sin(f), cos(f));
        ui.keys = {
          KeyW: abs(turn) < 0.872 && dist(h, q) > 3.68,
          KeyD: turn < -0.081,
          KeyA: turn > 0.076,
          ShiftLeft: abs(turn) < 0.24 && dist(h, goal) > 11,
        };
        if (p.health < 70 && p.potions) tap('KeyH');
        if (
          s.time - (s.signalAt ?? -12) > 8.62 &&
          s.entities.some((n) => n.packHunt && n.hp > 0 && dist(n, p) < 9)
        ) {
          tap('Digit5');
          spells++;
          if (flashLamp(g)) throw Error('lamp cooldown bypassed');
          pressed = true;
        }
        if (abs(h.speed) < 1.71 && dist(h, q) < 4.61) stationary++;
        peak = Math.max(peak, job.heat || 0);
        g.tick(0.05);
      }
      ui.keys = {};
      if (job.index !== stage + 1) throw Error(JSON.stringify([stage, job, p.x, p.z, p.health, ui.screen]));
      return [job.index, stationary, +peak.toFixed(3), job.ambush, job.scared, spells, s.time, pressed];
    }, i);
    assert.ok(run[1] > 25 && run[2] > 0.887, 'no actual ignition ' + run);
    assert.equal(run[3], (2 << i) - 1);
    record.push(run);
    await shot('beacon-' + (i + 1));
    if (i === 0) {
      await p.keyboard.press('k');
      await p.keyboard.press('l');
      assert.equal(await p.evaluate(() => game.s.nightRide?.index), 1);
    }
  }
  const end = await p.evaluate(() => [
    game.s.relays,
    game.s.beacons,
    game.s.relayRecord,
    game.p.gold,
    game.s.nightRide,
    game.caravans.live.length,
    loadSave()?.relays,
  ]);
  assert.ok(end[2] > 10 && end[2] < 105 && record.at(-1)[4] > 0);
  assert.deepEqual([end[0], end[1], ...end.slice(3)], [1, 1, ready[4] + 160, null, 4, 1]);
  console.log('Nine fire sites. Ignition ticks, waves, lamp and gold', record, end);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
