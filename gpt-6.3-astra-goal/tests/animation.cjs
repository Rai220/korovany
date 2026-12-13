const { testPage } = require('./browser.cjs');
testPage(async ({ page, start, assert, shot }) => {
  await start(3);
  const gait = await page.evaluate(() => {
    if (ui.audio.on) ui.audio.toggle();
    const A = rizzi.avatar,
      c = rizzi.motion,
      p = game.p;
    // Long, flat centre aisle, before the palace steps. No scripted motion.
    const palace = world.doors.find((v) => v.id === '1-0');
    Object.assign(p, { x: palace.x, z: palace.z });
    game.interact();
    const row = [];
    const xyz = (n) => A.vrm.humanoid.getRawBoneNode(n).getWorldPosition(vec());
    for (const hz of [60, 30, 120])
      for (const kind of ['walk', 'jog', 'sprint', 'crouch']) {
        const samples = Math.round(3.2 * hz);
        const keys = kind === 'walk' ? { KeyV: true } : kind === 'sprint' ? { ShiftLeft: true } : {};
        Object.assign(p, { x: 0, z: 12.18, yaw: PI, lift: 0, vy: 0, stealth: false, stam: 100 });
        game.s.yaw = PI;
        if (kind === 'crouch') ui.press('Digit3');
        rizzi.ready = false;
        ui.keys = {};
        for (let i = 0; i < 23; i++) game.tick(1 / 60);
        ui.keys = { ...keys, KeyW: true };
        const hips = [],
          head = [],
          legs = [],
          contact = [];
        let count = 0,
          lastSide = '',
          swap = 0,
          bad = 0,
          maxY = -100,
          below = 10;
        const original = A.update;
        const simulate = original.bind(A);
        // One rendered frame can contain two IK/contact evaluations. A landing
        // on the first substep still counts at 30 Hz.
        let collecting = false;
        A.update = (dt) => {
          simulate(dt);
          if (!collecting) return;
          for (const f of ['left', 'right'])
            if (c.feet[f].landed) {
              count++;
              if (lastSide !== f) {
                lastSide = f;
                swap++;
              }
            }
        };
        for (let i = 0; i < samples; i++) {
          collecting = i >= Math.round(0.7 * hz);
          game.tick(1 / hz);
          if (!collecting) continue;
          // Actual posed bones including retarget and spring motion.
          for (const b of Object.keys(A.vrm.humanoid.humanBones)) {
            const v = xyz(b);
            if (!Number.isFinite(v.x + v.y + v.z)) bad++;
          }
          const h = xyz('hips'),
            l = xyz('leftFoot'),
            r = xyz('rightFoot');
          const t = xyz('leftToes'),
            u = xyz('rightToes');
          head.push(xyz('head').y);
          hips.push(h.y);
          legs.push(abs(l.z - r.z));
          maxY = max(maxY, l.y, r.y);
          for (const [f, a, toe] of [
            ['left', l, t],
            ['right', r, u],
          ]) {
            if (c.feet[f].planted) contact.push(Math.min(abs(a.y - c.ankleH), abs(toe.y - 0.035)));
            below = min(below, a.y - c.ankleH, toe.y - 0.035);
          }
        }
        A.update = original;
        contact.sort((a, b) => a - b);
        row.push({
          kind,
          hz,
          speed: +(((12.18 - p.z) * hz) / samples).toFixed(2),
          pose: c.state,
          stride: +max(...legs).toFixed(3),
          pelvis: +(max(...hips) - min(...hips)).toFixed(3),
          contacts: count,
          alternate: swap,
          minFoot: +below.toFixed(3),
          footMax: +maxY.toFixed(3),
          supportMedian: contact.length ? +contact[floor(contact.length * 0.5)].toFixed(3) : null,
          headRange: +(max(...head) - min(...head)).toFixed(3),
          bad,
        });
      }
    return row;
  });
  console.log('VRM samples', JSON.stringify(gait));
  assert.equal(gait.length, 12);
  for (const v of gait) {
    const expected = { walk: 1.22, jog: 3.12, sprint: 4.6, crouch: 0.76 };
    assert.ok(Math.abs(v.speed - expected[v.kind]) < 0.026, 'wrong gait speed ' + JSON.stringify(v));
    assert.equal(v.bad, 0);
    assert.equal(v.pose, 'ground');
    assert.ok(v.stride > 0.21);
    assert.ok(v.alternate >= 2 && v.contacts >= 2, v.kind + ' has real steps');
    assert.ok(v.supportMedian != null && v.supportMedian < 0.04, v.kind + ' stance');
    assert.ok(v.minFoot > -0.04, v.kind + ' sole below floor');
    assert.ok(v.headRange < 0.18, v.kind + ' stable head');
  }
  const result = await page.evaluate(() => {
    ui.start(3);
    const g = game,
      p = g.p,
      c = rizzi.motion;
    const tap = (k) => {
      ui.press(k);
      delete ui.keys[k];
    };
    const step = (n) => {
      for (let i = 0; i < n; i++) g.tick(1 / 60);
    };
    const list = [];
    tap('Space');
    step(16);
    list.push([c.state, p.lift]);
    tap('Space');
    step(12);
    list.push([!!p.gliding, rizzi.glideRig.visible]);
    tap('Digit2');
    ui.keys.KeyJ = true;
    const shotStart = g.s.time;
    for (let i = 0; i < 60 && g.s.time - shotStart < 0.42 && !g.shots.length && p.gliding; i++) step(1);
    list.push([g.shots.length, !!p.gliding, g.s.time - shotStart]);
    ui.keys = {};
    step(180);
    tap('KeyX');
    step(17);
    list.push([c.state, c.weights.roll]);
    step(53);
    ui.keys = { KeyW: true, ShiftLeft: true };
    step(5);
    tap('KeyX');
    step(15);
    list.push([c.state, c.weights.slide_loop]);
    ui.keys = {};
    step(81);
    const v = g.tales.flight.springs[0];
    Object.assign(p, { x: v.x, z: v.z, lift: 0, vy: 0 });
    g.place();
    g.jump();
    step(199);
    tap('Digit1');
    ui.keys.KeyJ = true;
    step(3);
    ui.keys = {};
    list.push([p.dive, p.vy]);
    step(172);
    list.push([p.lift, !!p.dive]);
    Object.assign(p, { x: -39, z: riverZ(-39), lift: 0, vy: 0 });
    step(29);
    list.push([c.state, c.weights.swim_idle]);
    ui.keys = { KeyW: true };
    step(18);
    list.push([c.state, c.weights.swim_fwd]);
    ui.keys = {};
    return list;
  });
  console.log('Jump, glide, shot, roll, slide, dive, landing, swim', result);
  assert.ok(result[0][0] === 'air' && result[0][1] > 0.75);
  assert.deepEqual(result[1], [true, true]);
  assert.ok(result[2][0] > 0 && result[2][1]);
  assert.ok(result[3][0] === 'roll' && result[3][1] > 0.8);
  assert.ok(result[4][0] === 'slide' && result[4][1] > 0.8);
  assert.ok(result[5][0] > 8 && result[5][1] < -8);
  assert.ok(result[6][0] < 0.1 && !result[6][1]);
  assert.ok(result[7][0] === 'swim' && result[7][1] > 0.8 && result[8][1] > 0.5);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
