// The walking height can be correct and the ground still stick through
// a deck. Cast down onto the active *render indices* of the ground sheets.
const { testPage } = require('./browser.cjs');
testPage(async ({ page, start, assert, shot }) => {
  await start(3);
  await page.keyboard.press('t');
  const result = await page.evaluate(() => {
    ui.screen = 'check';
    const bridges = [-81, -48, 0, 48, 81]
      .map((x) => ({ x, z: 0, depth: 9.35, width: x === 0 ? 6.52 : abs(x) === 81 ? 2.23 : 2.378 }))
      .concat({ x: brookX(-48), z: -48, depth: 2.14, width: 5.91 });
    const stations = [];
    const ray = new T.Raycaster(vec(), vec(0, -1, 0), 0, 80),
      hits = [];
    const exercise = (where, low) => {
      let peak = -Infinity,
        count = 0;
      lowDetail = low;
      for (const b of bridges) {
        const at = where === 'close' ? b : { x: 147, z: 142 };
        gradeMeshes(world, at);
        const groups = world.sheets
          .map((q) => q.sheet)
          .filter((q) => {
            q.updateWorldMatrix(true, false);
            const c = q.geometry.boundingSphere;
            return dist(b, c.center) < c.radius + 14;
          });
        const line = (x, z) => {
          hits.length = 0;
          ray.ray.origin.set(x, 39, z);
          ray.intersectObjects(groups, false, hits);
          if (!hits.length) throw Error('No visible ground under deck ' + [x, z]);
          const mismatch = hits[0].point.y - walkingSurface(x, z);
          peak = max(peak, mismatch);
          if (mismatch > 0.005) throw Error('ground above deck ' + [x, z, mismatch]);
          count++;
        };
        for (let i = 0; i <= 20; i++)
          for (let j = 0; j <= 24; j++) line(b.x + b.width * (i / 10 - 1), b.z + b.depth * (j / 12 - 1));
        // Include the actual high spots from the original five crossings.
        for (const [x, z] of [
          [-80, -7],
          [-46.25, -6],
          [-4, 6],
          [49.75, -7],
          [80, 6],
        ])
          if (b.z === 0 && abs(b.x - x) < 6) line(x, z);
        if (where === 'close')
          for (let u = -12; u <= 12; u++)
            for (let v = -12; v <= 12; v++) {
              const x = b.x + u,
                z = b.z + v;
              if (altitude(x, z) > walkingSurface(x, z) + 0.02)
                throw Error('bank through approach ' + [x, z]);
            }
      }
      stations.push({ where, low, peak: +peak.toFixed(5), count });
    };
    const saved = lowDetail;
    for (const low of [false, true]) for (const view of ['close', 'across the valley']) exercise(view, low);
    lowDetail = saved;
    const g = game;
    Object.assign(g.p, { x: -4, z: 6, lift: 0, vy: 0, yaw: PI });
    g.s.yaw = PI;
    g.s.pitch = 0.08;
    for (let i = 0; i < 22; i++) {
      g.s.time += 1 / 60;
      g.place(1 / 60);
    }
    g.placeHerds();
    g.updateCamera(0);
    world.update(g.p, g.s.time);
    g.findPrompt();
    ui.draw();
    return {
      bridges: bridges.length,
      stations,
      feet: rizzi.root.position.y,
      ground: altitude(-4, 6),
      walk: walkingSurface(-4, 6),
    };
  });
  assert.equal(result.bridges, 6);
  assert.ok(result.feet > result.ground && Math.abs(result.walk - result.feet) < 0.001);
  console.log('Bridge mesh rays', JSON.stringify(result));
  await shot('bridge-banks');
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
