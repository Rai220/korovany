// Turn the live camera around Rizzi at the spot where the first herd stops.
// Rays use the actual rigged meshes and tack. Do not hide the animals to pass.
const { testPage } = require('./browser.cjs');
testPage(async ({ page: p, assert, start }) => {
  await start(3);
  await p.keyboard.press('t');
  const data = await p.evaluate(() => {
    const g = game;
    if (ui.audio.on) ui.audio.toggle();
    const tick = (n) => {
      for (let i = 0; i < n; i++) g.tick(1 / 60);
    };
    g.interact();
    tick(33);
    ui.keys.KeyW = true;
    for (let i = 0; i < 550 && g.prompt?.kind !== 'cash'; i++) tick(1);
    ui.keys = {};
    tick(4);
    g.interact();
    tick(30);
    if (g.s.sold !== 1) throw Error('Did not arrive at the yard');
    const start = g.s.yaw;
    let prev = g.clearance,
      highest = 0,
      step = 0;
    const blocked = [];
    ui.keys = { ArrowLeft: true };
    for (let i = 0; i < 150; i++) {
      tick(1);
      scene.updateMatrixWorld(true);
      const roots = [...g.caravans.paint.stand.values()]
        .filter((q) => q.used && q.root.visible)
        .map((q) => q.root);
      if (roots.length < 3 || !rizzi.root.visible) throw Error('Unloaded herd or player');
      const base = walkingSurface(g.p.x, g.p.z);
      for (const h of [1.376, 1.077]) {
        const focus = vec(g.p.x, base + h, g.p.z);
        const ray = new T.Raycaster(
          camera.position,
          focus.clone().sub(camera.position).normalize(),
          0.01,
          camera.position.distanceTo(focus) - 0.113
        );
        if (ray.intersectObjects(roots, true).length) blocked.push([i, h]);
      }
      highest = max(highest, g.clearance);
      step = max(step, abs(g.clearance - prev));
      prev = g.clearance;
    }
    const yaw = g.s.yaw - start;
    ui.keys = { ArrowRight: true };
    tick(19);
    ui.keys = {};
    tick(90);
    return { yaw, step, highest, blocked, rest: g.clearance };
  });
  console.log('Sightline after sale, 150 frames', data);
  assert.deepEqual(data.blocked, []);
  assert.ok(data.yaw >= 2 * Math.PI && data.step < 0.42 && data.highest > 0.39 && data.rest < 0.021);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
