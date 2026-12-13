// A complete rotation of the five skinned sails, against rendered
// structures at all three detail levels. Follow with a downhill march.
const { testPage } = require('./browser.cjs');
testPage(async ({ page, start, assert, shot }) => {
  await start(2);
  const readings = await page.evaluate(() => {
    ui.audio.on = false;
    ui.screen = 'inspection';
    const list = [];
    for (const [index, site] of windmills.entries()) {
      const joint = world.marks.mills[index];
      const v = world.views.find((o) => o.asset.key === 'wheelhouse' && dist(site, o) < 0.15);
      const obj = v.obj,
        slot = obj.skeleton.bones.indexOf(joint);
      const original = obj.geometry,
        turn = joint.rotation.z;
      const neighbors = world.views
        .filter((o) => o !== v && dist(site, o) < 32)
        .map((o) => [o.asset.key, new T.Box3().setFromObject(o.obj)]);
      const totals = [];
      for (const geo of v.asset.meshes) {
        const box = new T.Box3(),
          point = vec(),
          moving = [];
        for (const i of new Set(geo.index.array)) {
          if (geo.attributes.skinIndex.getX(i) === slot) moving.push(i);
        }
        if (!moving.length) throw Error('Static sails ' + index);
        let gap = 1e3;
        obj.geometry = geo;
        for (let i = 0; i < 48; i++) {
          joint.rotation.z = (TAU * i) / 48;
          obj.updateWorldMatrix(true, true);
          obj.updateMatrixWorld(true);
          for (const j of moving) {
            obj.getVertexPosition(j, point);
            point.applyMatrix4(obj.matrixWorld);
            box.expandByPoint(point);
            gap = min(gap, point.y - outdoorSurface(point.x, point.z));
          }
        }
        // Probe the actual ends of the two stationary rails uncut by the
        // rotating sail mask. Each one must seat on a landing board.
        v.base.updateWorldMatrix(true, true);
        const ray = new T.Raycaster();
        const seats = [];
        for (const side of [-1, 1]) {
          let bottom = Infinity;
          const foot = vec();
          for (const j of new Set(geo.index.array)) {
            obj.getVertexPosition(j, point);
            if (point.x * side <= 0 || point.z < 0.401 * v.asset.size[2]) continue;
            point.applyMatrix4(obj.matrixWorld);
            if (point.y < bottom) {
              bottom = point.y;
              foot.copy(point);
            }
          }
          ray.set(foot.clone().add(vec(0, 0.15, 0)), vec(0, -1, 0));
          const deck = ray.intersectObject(v.base, true).find((hit) => hit.point.y < bottom + 0.12);
          if (!deck || abs(deck.point.y - bottom) > 0.103)
            throw Error(
              'Unsupported ladder ' +
                index +
                ' ' +
                side +
                ' ' +
                (deck?.point.y - bottom) +
                ' at ' +
                foot.toArray().join(',') +
                ' ' +
                bottom +
                ' ' +
                geo.index.count
            );
          seats.push(+(deck.point.y - bottom).toFixed(3));
        }
        const hits = neighbors.filter(([, b]) => box.intersectsBox(b)).map((q) => q[0]);
        const approach = neighbors
          .map(([key, b]) => {
            let d2 = 0;
            for (const axis of ['x', 'y', 'z']) {
              const span = max(0, box.min[axis] - b.max[axis], b.min[axis] - box.max[axis]);
              d2 += span * span;
            }
            return [key, +sqrt(d2).toFixed(3)];
          })
          .sort((a, b) => a[1] - b[1]);
        totals.push({
          hits,
          seats,
          tower: index === 3 ? (approach.find(([key]) => key === 'tower')?.[1] ?? 0) : undefined,
          gap: +gap.toFixed(3),
          moving: moving.length,
        });
      }
      joint.rotation.z = turn;
      obj.geometry = original;
      list.push(totals);
    }
    for (const m of world.views.filter((o) => o.asset.key === 'wheelhouse')) {
      if (!m.base || !m.obj.geometry) throw Error('missing plinth');
      const struts = m.base.children[0].geometry.attributes.position;
      for (const sign of [-1, 1])
        for (const corner of [-1, 1]) {
          let minHeight = Infinity;
          for (let j = 0; j < struts.count; j++) {
            const at = vec().fromBufferAttribute(struts, j);
            if (abs(at.x - sign * 0.721) > 0.241 || abs(at.z - 5.887 - corner * 0.511) > 0.241) continue;
            m.base.localToWorld(at);
            minHeight = min(minHeight, at.y - altitude(at.x, at.z));
          }
          if (!(minHeight < -0.061)) throw Error('Floating foundation ' + m.x);
        }
    }
    const q = windmills[3];
    camera.position.set(q.x - 12, altitude(q.x, q.z) + 7.66, q.z - 22.49);
    camera.lookAt(vec(q.x - 2, altitude(q.x, q.z) + 6.966, q.z));
    camera.fov = 43;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    world.dome.position.copy(camera.position);
    detailStreets(world, camera);
    drawScene();
    return list;
  });
  console.log('Five mills, three detail levels', JSON.stringify(readings));
  for (const variants of readings)
    for (const { hits, gap, tower } of variants) {
      if (tower != null) assert.ok(tower > 7.4, 'Eastern watchtower clearance ' + tower);
      assert.deepEqual(hits, [], 'Windmill intersects a building');
      assert.ok(gap > 2.75, 'Insufficient clearance ' + gap);
    }
  await shot('mill-keep');
  const runs = await page.evaluate(() => {
    ui.screen = '';
    const results = [];
    for (const hz of [30, 60, 120]) {
      const g = game,
        p = g.p,
        s = g.s;
      s.raid = s.nextEvent = g.tales.nestTimer = 1e6;
      s.order = { mode: 'follow', x: 48, z: 27, target: 1 };
      Object.assign(p, { x: 48, z: 26.28, lift: 0, vy: 0, yaw: PI, swimming: false });
      s.yaw = PI;
      g.formation = null;
      const companions = g.fighters;
      const list = companions.map((n, i) => {
        const a = g.actors.get(n);
        Object.assign(n, { x: p.x + sin(n.id * 2.4) * 2.41, z: p.z + cos(n.id * 2.4) * 2.41, yaw: PI });
        a.path = [];
        a.retry = 0;
        a.walk = null;
        a.step = 0;
        return { n, a, still: 0, knee: 0, foot: 10, head: 0, top: 0, low: 10, dx: 0, dz: 0 };
      });
      const dt = 1 / hz;
      const step = () => {
        clock += dt;
        s.time += dt;
        g.updatePlayer(dt);
        g.updateUnits(dt);
        for (const v of list) gaitFromMotion(v.a, v.n, dt);
        g.place(dt);
      };
      ui.keys = { KeyW: true };
      for (let i = 0; i < 4 * hz; i++) {
        step();
        if (i < hz * 1.32) continue;
        for (const v of list) {
          const { n, a } = v,
            b = a.rig.bones;
          const y = b.skull.getWorldPosition(vec()).y;
          const k = b.calf1.rotation.x;
          if (a.speed < 0.026) v.still++;
          if (v.oldK !== undefined) {
            v.knee = max(v.knee, abs(k - v.oldK));
            v.head = max(v.head, abs(y - v.oldY));
          }
          v.top = max(v.top, k);
          v.low = min(v.low, k);
          v.oldK = k;
          v.oldY = y;
          for (const side of [-1, 1]) {
            const q = b['foot' + side].localToWorld(vec(0, -0.121, 0.038));
            v.foot = min(v.foot, q.y - surface(q.x, q.z));
          }
        }
      }
      ui.keys = {};
      for (let i = 0; i < hz * 2; i++) step();
      const park = list.map((v) => v.a.speed);
      ui.keys = { KeyW: true, ShiftLeft: true };
      let lag = 0;
      for (let i = 0; i < hz * 25 && p.z > -11.1; i++) {
        step();
        for (const v of list) lag = max(lag, dist(v.n, p));
      }
      const bridge = p.z;
      ui.keys = { KeyW: true };
      for (let i = 0; i < 3 * hz; i++) {
        s.yaw += 0.52 * dt;
        step();
      }
      ui.keys = {};
      for (let i = 0; i < 2 * hz; i++) step();
      results.push({
        hz,
        lag,
        bridge,
        park,
        final: list.map((v) => dist(v.n, p)),
        joints: list.map((v) => [v.still, v.knee, v.foot, v.head, v.top - v.low].map((y) => +y.toFixed(4))),
      });
    }
    return results;
  });
  console.log('Four allies at 30, 60 and 120 Hz', JSON.stringify(runs));
  for (const { hz, lag, bridge, park, final, joints } of runs) {
    assert.ok(bridge < -10 && lag < 10 && final.every((d) => d < 5.7), 'Bridge or turn ' + hz);
    assert.ok(
      park.every((v) => v < 0.046),
      'Stopped party still walking'
    );
    for (const [idle, delta, foot, head, span] of joints) {
      assert.ok(idle === 0 && span > 0.4, 'Interrupted walk');
      assert.ok(delta * hz < 6 && foot > -0.012 && head * hz < 4.7, 'Abrupt pose or foot slip ' + hz);
    }
  }
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
