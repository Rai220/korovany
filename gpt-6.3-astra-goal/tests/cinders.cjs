// Exercise world-space contacts independently of the hard-coded camera
// in the preview film. Test both surviving and shattered beacon columns.
const { testPage } = require('./browser.cjs');
const fs = require('node:fs');
testPage(async ({ page: p, start, shot, assert }) => {
  await start(3);
  const report = await p.evaluate(() => {
    ui.audio.on = false;
    ui.start(3, practiceState());
    ui.screen = 'inspect';
    const g = game,
      h = g.hunt,
      n = h.n,
      w = h.view.wing,
      mesh = w.rig.mesh;
    let samples = 0,
      minY = Infinity,
      maxY = -Infinity,
      under = 0,
      worstTip = Infinity;
    const ids = Array.from(new Set(mesh.geometry.index.array)),
      v = vec(),
      rows = [];
    const tags = mesh.geometry.attributes.skinIndex,
      bones = mesh.skeleton.bones;
    for (const turn of [-1.8, -0.92, 0, 0.58, 1.29, 2.33]) {
      const x = 6.4 * sin(turn),
        z = 69 + 6.4 * cos(turn);
      h.view.remains = null;
      delete n.lastPose;
      for (const mode of ['down', 'lunge', 'claw', 'fallen']) {
        if (mode === 'fallen') n.lastPose = rememberWyrm(w);
        for (const age of [0, 0.367, 0.776, 1.15, 1.82, 2.63, 3.53, 6.42, 8.4, 10.4, 12.1]) {
          if (mode !== 'fallen' && age > chimeStage[mode]) continue;
          Object.assign(n, {
            x,
            z,
            age: 25 + age,
            lift: 0,
            hp: mode === 'fallen' ? 0 : 416,
            clock: age,
            mode,
            dead: mode === 'fallen' ? age : 0,
            yaw: turn + Math.PI,
            reaction: 0,
          });
          clock = 51 + age;
          g.s.time = 180 + age;
          g.place(1 / 60);
          w.root.updateMatrixWorld(true);
          let low = Infinity;
          for (const j of ids) {
            mesh.getVertexPosition(j, v).applyMatrix4(mesh.matrixWorld);
            const gap = v.y - surface(v.x, v.z);
            if (!Number.isFinite(gap)) throw Error('Invalid scale position');
            low = min(low, gap);
            samples++;
            if (gap < -0.001) under++;
            if (/^tip/.test(bones[tags.getX(j)].name)) worstTip = min(worstTip, gap);
          }
          minY = min(minY, low);
          maxY = max(maxY, low);
          rows.push([turn, mode, age, +low.toFixed(5), +w.body.position.y.toFixed(5)]);
        }
      }
    }
    return { samples, minY, maxY, under, worstTip, rows };
  });
  if (process.env.CINDER_REPORT)
    fs.writeFileSync(process.env.CINDER_REPORT, JSON.stringify(report, null, 2) + '\n');
  const { rows, ...counts } = report;
  console.log('Drake ground contacts', rows.length, counts);
  assert.equal(rows.length, 144);
  assert.ok(counts.minY > -0.001 && counts.under === 0 && counts.worstTip > -0.001);
  for (const angle of new Set(rows.map((r) => r[0]))) {
    const rest = rows.filter((v) => v[0] === angle && v[1] === 'fallen' && v[2] >= 2.62).map((r) => r[4]);
    assert.ok(Math.max(...rest) - Math.min(...rest) < 0.0001);
  }
  const impact = await p.evaluate(() => {
    const setup = practiceState();
    delete setup.practice;
    ui.start(3, setup);
    const g = game;
    startPractice(g);
    ui.screen = '';
    const h = g.hunt,
      n = h.n,
      w = world.fireRing;
    const torch = w.items[0];
    const a = torch.yaw;
    n.x = 10.31 * sin(a);
    n.z = 69 + 10.31 * cos(a);
    n.yaw = a + PI;
    n.fury = true;
    n.ward = 0;
    n.hp = 93;
    n.age = 36;
    n.clock = 1.263;
    n.mode = 'down';
    n.lift = 0;
    n.stun = 4;
    g.place(1 / 60);
    world.update(g.p, g.s.time);
    const num = w.items.filter((q) => q.broken).length;
    if (!num) throw Error('Physical contact did not break any beacons');
    let work = 0,
      underground = 0,
      deepest = Infinity,
      maximum = 0;
    const M = new T.Matrix4(),
      v = vec();
    const record = new Map();
    for (let j = 0; j < 156; j++) {
      g.s.time += 1 / 60;
      w.update(g.s);
      for (const q of w.items)
        if (q.broken) {
          if (q.flame.item.visible || !q.flame.out || q.block.top > w.shelf + 0.51)
            throw Error('Stale flame collider');
          for (const part of q.pieces) {
            const m = w.batches[part.k];
            m.getMatrixAt(q.id, M);
            const label = q.id + '/' + part.k;
            if (!record.has(label)) record.set(label, vec().setFromMatrixPosition(M));
            maximum = max(maximum, record.get(label).distanceTo(v.setFromMatrixPosition(M)));
            const points = m.geometry.attributes.position;
            for (let k = 0; k < points.count; k++) {
              v.fromBufferAttribute(points, k).applyMatrix4(M);
              const y = v.y - surface(v.x, v.z);
              if (y < -0.002) underground++;
              deepest = min(deepest, y);
              work++;
            }
          }
        }
    }
    const verify = () => {
      const ring = world.fireRing;
      return ring.items
        .filter((q) => q.broken)
        .map((q) => {
          const m = new T.Matrix4();
          const moves = ring.batches.map((b) => {
            b.getMatrixAt(q.id, m);
            return m.toArray().map((k) => +k.toFixed(5));
          });
          return [q.id, q.flame.item.visible, q.flame.out, q.block.kind, moves];
        });
    };
    window.verifyPosts = verify;
    const after = verify();
    if (!g.save()) throw Error('No checkpoint');
    const data = roleSave(3);
    ui.start(3, data);
    game.place(0);
    world.update(game.p, game.s.time);
    const again = verify();
    if (JSON.stringify(after) !== JSON.stringify(again)) throw Error('Pillars changed on reload');
    const gone = world.fireRing.items.find((q) => q.broken);
    const hot = world.fireRing.items.find((q) => !q.broken);
    const heat = (q) => exposure(game, { x: q.x, z: q.z, lift: 2.266 });
    const temperatures = [heat(gone), heat(hot)];
    ui.screen = 'hold';
    return { num, work, underground, deepest, maximum, temperatures, reloaded: again.length };
  });
  console.log('Brazier fragments and heat after reload', impact);
  assert.ok(
    impact.num > 0 && impact.num === impact.reloaded && impact.underground === 0 && impact.maximum > 1.3
  );
  assert.ok(impact.temperatures[0] === 0 && impact.temperatures[1] > 0);
  const outcome = await p.evaluate(() => {
    ui.screen = '';
    const g = game,
      n = g.hunt.n;
    n.hp = 1;
    n.ward = 0;
    n.fury = true;
    g.damage(n, 50, true, null, 'cut');
    if (n.mode !== 'fallen') throw Error('Failed to finish');
    const frames = [];
    let highestAngle = 0,
      peakFrame = 0,
      held = false,
      moves = false;
    for (let i = 0; i < 437 && !ui.screen; i++) {
      const q = camera.quaternion.clone();
      if (i === 201) ui.keys.KeyA = true;
      if (i === 208) ui.keys = {};
      clock += 1 / 60;
      g.tick(1 / 60);
      const a = (q.angleTo(camera.quaternion) * 180) / PI;
      if (i > 9 && a > highestAngle) {
        peakFrame = i;
        highestAngle = a;
      }
      if (i === 178) {
        held = $('hud').classList.contains('dyingLight');
        drawScene();
      }
      if (i === 222) moves = g.hunt.wide?.free && !$('hud').classList.contains('dyingLight');
      if (i % 12 === 0) {
        const v = g.hunt.view;
        frames.push([
          n.dead,
          v.pyre.bind.ashFront.value,
          v.pyre.sparks?.visible || false,
          v.wing.body.position.y,
        ]);
      }
      if (i === 278) drawScene();
    }
    const s = roleSave(3);
    const cooled = pressed.scar.value.clone();
    const result = {
      screen: ui.screen,
      won: s?.won,
      embers: frames.filter((q) => q[1] > 0.26 && q[2]).length,
      highestAngle,
      peakFrame,
      moves,
      held,
      radius: s?.hunt?.scar?.radius,
      mark: cooled.z,
      front: g.hunt.view.pyre.bind.ashFront.value,
    };
    if (!s) throw Error('No post-victory save');
    ui.start(3, s);
    ui.screen = '';
    for (let j = 0; j < 422 && !ui.screen; j++) {
      clock += 1 / 60;
      game.tick(1 / 60);
    }
    world.update(game.p, game.s.time);
    drawScene();
    result.faded = !game.hunt && pressed.scar.value.z === cooled.z;
    result.pillars = verifyPosts().length;
    result.gl = renderer.getContext().getError();
    return result;
  });
  console.log('Dissolution, camera release and persistent ground', outcome);
  assert.ok(
    outcome.screen === 'victory' && outcome.won && outcome.embers > 5 && outcome.faded && outcome.gl === 0
  );
  assert.ok(outcome.moves && outcome.held && outcome.radius > 3 && outcome.pillars >= impact.num);
  assert.ok(outcome.highestAngle < 3.1);
  await shot('after-embers');
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
