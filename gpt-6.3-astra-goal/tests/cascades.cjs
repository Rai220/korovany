// Exercise high/low indices, the ballistic profile and actual rendered
// movement against a frame rendered with the same cascade switched off.
const { testPage } = require('./browser.cjs');
testPage(
  async ({ page, shot, assert }) => {
    const result = await page.evaluate(() => {
      ui.audio.on = false;
      ui.start(3);
      ui.screen = 'inspect';
      const g = game;
      const original = lowDetail,
        stream = world.river.cascades;
      const probe = canvas(166, 96),
        ctx = probe.getContext('2d', { willReadFrequently: true });
      const render = () => {
        drawScene();
        ctx.drawImage($('scene'), 0, 0, 166, 96);
        return ctx.getImageData(0, 0, 166, 96).data;
      };
      const diff = (a, b) => {
        let change = 0;
        for (let i = 0; i < a.length; i += 4) if (abs(a[i + 1] - b[i + 1]) > 7) change++;
        return change;
      };
      const check = (q, msg) => {
        if (!q) throw Error(msg);
      };
      const near = vec();
      const rows = [];
      for (const [id, w] of stream.entries()) {
        const geo = w.falling.geometry,
          b = geo.attributes;
        const { origin: o, H, life, jets } = w;
        const ax = b.chute.getX(0),
          az = b.chute.getY(0);
        check(jets.length >= 4 && abs(4.905 * life * life - H - 0.16) < 1e-5, 'fall time');
        const widths = jets.map((q) => q.reach);
        check(max(...widths) - min(...widths) > 0.41, 'no variation ' + id);
        let start = 0;
        for (const q of jets) {
          const top = start + 19;
          const height = b.position.getY(top);
          for (let j = 0; j <= 28; j++) {
            const k = top + j * 13;
            check(
              abs(b.position.getY(k) - height + (H + 0.273) * (j / 28) ** 2) < 0.0001,
              'ballistics ' + id
            );
            check(abs(b.current.getZ(k) - (life * j) / 28) < 0.0001, 'flow ' + id);
          }
          const end = top + 28 * 13;
          const forward =
            (b.position.getX(end) - b.position.getX(top)) * ax +
            (b.position.getZ(end) - b.position.getZ(top)) * az;
          check(forward > 0.76 && b.position.getY(end) < o.y - 0.11, 'missed the pool ' + [id, forward]);
          start += 30 * 13 + (q.width > 2 ? 3 : 2) * 22 * 5;
        }
        check(start === b.position.count, 'separate jets');
        check(w.fog.geometry.attributes.position.count === jets.length * 379, 'spray');
        // The spray is permeable. The stone lip behind it must physically
        // stop an approaching actor near the centre and on both sides.
        let blocked = 0,
          clear = 0;
        const lanes = [-0.72, -0.33, 0, 0.34, 0.71];
        for (const offset of lanes) {
          const c = offset * w.half;
          const probe = { x: o.x + ax * 7.61 - az * c, z: o.z + az * 7.61 + ax * c, lift: 0 };
          if (world.near(probe.x, probe.z, 0.19)) continue;
          clear++;
          for (let k = 0; k < 162; k++) {
            const before = { x: probe.x, z: probe.z };
            world.move(probe, -ax * 0.063, -az * 0.063, 0.312);
            if (dist(before, probe) < 0.01) {
              blocked++;
              break;
            }
          }
        }
        check(clear > 0 && blocked === clear, 'through rock ' + [id, clear, blocked]);
        const count = world.blocks.filter((b) => b.kind === 'bank' && dist(b, o) < w.half + 11.2).length;
        check(count > 0, 'missing sill ' + id);
        w.update(o.clone().addScalar(312));
        const far = w.falling.geometry.index.count;
        check(!w.pool.visible && !w.fog.visible, 'distant work');
        const pixels = [];
        for (const tier of [false, true]) {
          lowDetail = tier;
          resize();
          const aim = vec(o.x + 1.36 * ax, o.y + H * 0.419, o.z + 1.36 * az);
          const range = min(18, 6 + H * 0.676);
          near.set(o.x + ax * range, o.y + H * 0.349 + 0.443, o.z + az * range);
          const p = g.p;
          Object.assign(p, { x: near.x, z: near.z, lift: max(0, near.y - surface(near.x, near.z)) });
          camera.position.copy(near);
          camera.lookAt(aim);
          camera.fov = 68;
          camera.updateProjectionMatrix();
          camera.updateMatrixWorld();
          g.s.weather.hour = 11.27;
          clock = g.s.time = 2;
          world.update(p, clock);
          rizzi.root.visible = g.actors.get(p).contact.visible = false;
          check(w.pool.visible && geo.index.count > far * 6 && far > 210, 'nearby foam ' + id);
          check(!geo.index.array.some((k) => k >= b.position.count), 'indices');
          w.stage.visible = false;
          const bank = render();
          w.stage.visible = true;
          const before = render();
          clock = g.s.time = 2.193;
          world.update(p, clock);
          const after = render();
          const covered = diff(bank, before),
            motion = diff(before, after);
          pixels.push([covered, motion]);
          check(covered > 65 && motion > 42, 'water absent ' + JSON.stringify({ id, tier, covered, motion }));
        }
        rows.push({
          id,
          H,
          clear,
          blocked,
          count,
          jets: jets.length,
          far,
          near: geo.index.count,
          drops: w.fog.geometry.attributes.position.count,
          pixels,
        });
      }
      lowDetail = original;
      resize();
      world.update(g.p,clock);
      g.findPrompt();
      ui.draw();
      return rows;
    });
    assert.equal(result.length, 13);
    const total = (k) => result.reduce((a, v) => a + v[k], 0);
    console.log(
      'Watercourses',
      result.length,
      'reported rock stops',
      total('blocked'),
      'volume spans',
      total('count'),
      'jets',
      total('jets'),
      'spray',
      total('drops'),
      'near/far triangles',
      total('near') / 3,
      total('far') / 3,
      'visible and moving pixels',
      JSON.stringify(result.map((q) => q.pixels))
    );
    await shot('splash');
  },
  { viewport: { width: 830, height: 480 } }
).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
