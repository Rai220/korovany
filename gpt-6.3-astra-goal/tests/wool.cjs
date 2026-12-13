// Measure the dressed character under input, including transfers into a
// saddle and onto the log. One uninterrupted sample at each refresh rate.
const { testPage } = require('./browser.cjs');
testPage(async ({ page, assert, start, shot }) => {
  await start(3);
  await page.keyboard.press('t');
  const result = await page.evaluate(() => {
    if (ui.audio.on) ui.audio.toggle();
    const rows = [];
    const verify = (ok, msg) => {
      if (!ok) throw Error(msg);
    };
    for (const hz of [30, 60, 120]) {
      ui.start(3);
      const g = game,
        p = g.p,
        h = rizzi,
        A = h.avatar,
        d = h.drape;
      Object.assign(p, { x: -68, z: 46, yaw: PI / 2, vy: 0, lift: 0 });
      g.s.yaw = PI / 2;
      h.ready = false;
      const dt = 1 / hz;
      const point = (k) => h.root.worldToLocal(A.vrm.humanoid.getRawBoneNode(k).getWorldPosition(vec()));
      const measure = (name, duration, keys, wait = 0.36) => {
        ui.keys = keys;
        let n = 0,
          span = 0,
          tail = 0,
          speed = 0,
          lo = 1e5,
          hi = -1e5,
          top = 0,
          side = 1,
          elbows = 1,
          width = 1,
          wrist = 1;
        let minY = 10,
          last;
        const yc = d.nodes.at(-5).pt,
          left = d.nodes.at(-1).pt,
          right = d.nodes.at(-9).pt;
        for (let j = 0; j < hz * duration; j++) {
          clock += dt;
          g.tick(dt);
          const pos = d.cloth.geometry.attributes.position.array;
          verify(pos.every(Number.isFinite), name + ' NaN');
          for (let k = 0; k < seam; k++) verify(d.pins[k].distanceTo(d.nodes[k].pt) < 1e-5, 'lost seam');
          if (j < wait * hz) continue;
          const a = point('leftHand'),
            b = point('rightHand');
          const u = point('leftLowerArm'),
            v = point('rightLowerArm');
          width = min(width, a.x - b.x);
          elbows = min(elbows, u.x - v.x);
          const hip = point('hips');
          wrist = min(wrist, a.x - hip.x, hip.x - b.x);
          minY = min(minY, ...d.nodes.map((q) => q.pt.y));
          if (last) speed = max(speed, last.distanceTo(yc) / dt);
          last = yc.clone();
          span += left.distanceTo(right);
          tail += -yc.z;
          hi = max(hi, yc.z);
          lo = min(lo, yc.z);
          side = min(side, left.x - right.x);
          top = max(top, yc.y - h.scarf.position.y);
          n++;
        }
        const r = (q) => +q.toFixed(4);
        rows.push({
          name,
          hz,
          width: r(width),
          elbows: r(elbows),
          wrist: r(wrist),
          height: r(minY),
          rise: r(top),
          rear: r(tail / n),
          amplitude: r(hi - lo),
          velocity: r(speed),
          spread: r(span / n),
          side: r(side),
        });
      };
      measure('idle', 2.7, {});
      measure('run', 1.729, { KeyW: true, ShiftLeft: true });
      measure('turn', 0.913, { KeyW: true, ArrowRight: true }, 0.081);
      measure('stop', 1.41, {}, 0.71);
      const herd = g.s.herds[0];
      Object.assign(p, { x: herd.x - 1.314, z: herd.z, yaw: herd.yaw, vy: 0, lift: 0 });
      g.place(0);
      g.interact();
      verify(g.mount === herd, 'mount');
      measure('ride', 1.94, { KeyW: true }, 0.66);
      ui.keys = {};
      g.caravans.leave();
      for (let i = 0; i < hz * 0.6; i++) g.tick(dt);
      verify(!g.mount, 'leave');
      const fire = g.tales.fires[0];
      Object.assign(p, { x: fire.x, z: fire.z + 1.85, yaw: PI, lift: 0, vy: 0 });
      g.s.yaw = PI;
      g.s.pitch = 0.121;
      g.place(dt);
      g.updateCamera(0);
      g.interact();
      ui.perform('sit');
      measure('camp', 4.76, {}, 2.31);
      verify(g.travelMove?.param.phase === 'idle', 'seat');
    }
    ui.screen = 'inspect';
    return rows;
  });
  console.log('Cloak and relaxed arm positions', JSON.stringify(result));
  for (const q of result) {
    const msg = JSON.stringify(q);
    assert.ok(q.side > 0.121 && q.height > -0.017 && q.rise < 0.008, msg);
    assert.ok(q.velocity < 5.4, msg);
    if (q.name === 'idle' || q.name === 'stop')
      assert.ok(q.elbows > 0.315 && q.width > 0.39 && q.wrist > 0.176 && q.rear < 0.29, msg);
    if (q.name === 'run') assert.ok(q.rear > 0.315 && q.amplitude > 0.045, msg);
    if (q.name === 'ride' || q.name === 'camp') assert.ok(q.rear > 0.411, msg);
    if (q.name === 'camp') assert.ok(q.elbows > 0.306 && q.width > 0.233, msg);
  }
  for (const n of ['run', 'stop', 'idle', 'camp']) {
    const group = result.filter((r) => r.name === n).map((v) => v.rear);
    assert.ok(Math.max(...group) - Math.min(...group) < 0.094, JSON.stringify([n, group]));
  }
  await shot('camp-armour');
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
