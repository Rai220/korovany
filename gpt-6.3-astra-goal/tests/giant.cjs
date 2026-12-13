// Measure the animated hoof vertices of both forms of the minotaur.
// The distance is authoritative, including when a dash hits a wall.
const { testPage } = require('./browser.cjs');
testPage(async ({ page, start, assert }) => {
  await start(3);
  await page.keyboard.press('t');
  const rows = await page.evaluate(() => {
    const g = game;
    ui.screen = 'inspect';
    if (ui.audio.on) ui.audio.toggle();
    const result = [];
    for (const boss of [false, true]) {
      const n = g.spawnBeast({ x: 0, z: 61 }, 3, boss),
        a = g.actors.get(n),
        m = a.rig.mesh;
      const src = a.rig.asset.meshes[0].attributes.position;
      const sets = [-1, 1].map((sign) => {
        const ids = [];
        for (let i = 0; i < src.count; i++) if (src.getX(i) * sign > 0.15 && src.getY(i) < 0.027) ids.push(i);
        return ids;
      });
      const read = () => {
        m.updateWorldMatrix(true, true);
        m.updateMatrixWorld(true);
        m.skeleton.update();
        return sets.map((ids, k) => {
          const point = vec();
          let floorY = 1e5;
          for (const i of ids) {
            const v = m.applyBoneTransform(i, vec().fromBufferAttribute(src, i)).applyMatrix4(m.matrixWorld);
            point.add(v);
            floorY = min(floorY, v.y - surface(v.x, v.z));
          }
          point.multiplyScalar(1 / ids.length);
          const f = a.gait.feet[k];
          return { point, locked: f.locked, floorY };
        });
      };
      for (const hz of [30, 60, 120])
        for (const [kind, speed, spin, sec] of [
          ['walk', 1.58, 0, 2.43],
          ['run', 4.44, 0, 2.14],
          ['dash', 12.4, 0, 0.941],
          ['bend', 2.72, 1.117, 2.32],
          ['loaded', 0, 0, 0.84],
          ['blocked', 0, 0, 0.924],
        ]) {
          n.x = 0.72;
          n.z = 61;
          n.yaw = 0;
          n.dash = kind === 'dash' || kind === 'blocked' ? 0.79 : 0;
          a.gait.reset();
          let maxSlide = 0,
            height = 0,
            low = 0,
            locked = 0,
            sequence = '',
            fast = 0,
            old = null;
          for (let j = 0; j < hz * sec; j++) {
            const dt = 1 / hz;
            n.yaw += spin * dt;
            n.x += speed * sin(n.yaw) * dt;
            n.z += speed * cos(n.yaw) * dt;
            n.windup = 1;
            n.delay = kind === 'loaded' ? max(0, 1 - j * dt) : 0;
            camera.position.set(n.x, surface(n.x, n.z) + 2, n.z + 4);
            a.root.position.set(n.x, surface(n.x, n.z), n.z);
            a.root.rotation.y = n.yaw;
            a.pose(j * dt * 9, 1, 0, false, false, {}, 0, 0, dt);
            const now = read();
            if (old)
              for (let k = 0; k < 2; k++) {
                const q = now[k],
                  prev = old[k];
                const v = q.point.distanceTo(prev.point) * hz;
                fast = max(fast, v);
                low = min(low, q.floorY);
                if (q.locked) {
                  height = max(height, q.floorY);
                  if (!prev.locked) sequence += k;
                  else {
                    locked++;
                    maxSlide = max(maxSlide, v);
                  }
                }
              }
            old = now;
          }
          const fix = (q) => +q.toFixed(5);
          result.push({
            boss,
            kind,
            hz,
            sequence,
            locked,
            maxSlide: fix(maxSlide),
            height: fix(height),
            low: fix(low),
            fast: fix(fast),
          });
        }
    }
    return result;
  });
  console.log('Weighted hooves, locked drift in m/s', JSON.stringify(rows));
  assert.equal(rows.length, 36);
  for (const q of rows) {
    const why = JSON.stringify(q);
    assert.ok(q.locked >= 2 && q.height < 0.033 && q.low > -0.032, why);
    assert.ok(q.maxSlide < 0.065, why);
    if (q.kind === 'blocked' || q.kind === 'loaded') assert.ok(q.sequence === '' && q.fast < 0.04, why);
    else assert.ok(q.sequence.length >= 2 && !q.sequence.includes('11') && !q.sequence.includes('00'), why);
  }
}).catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
