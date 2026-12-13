// Compare the exact storm geometry sent by an accelerated browser and the
// batched fallback. The two passes share the same shader, clock and wind.
const { testPage } = require('./browser.cjs');
testPage(async ({ page, start, assert }) => {
  await start(3);
  const result = await page.evaluate(() => {
    const view = camera.clone(),
      target = new T.WebGLRenderTarget(640, 400);
    view.position.set(2, 2.71, 9);
    view.lookAt(-1, 1, -1);
    view.aspect = 1.6;
    view.fov = 55;
    view.updateProjectionMatrix();
    const passes = [false, true].map((packed) => {
      const scene = new T.Scene();
      scene.background = new T.Color(0x121521);
      const step = shower(scene, packed);
      const [drops, rings] = scene.children;
      return { scene, drops, rings, step };
    });
    const count = passes[0].drops.geometry.attributes.drop.count;
    const a = passes[0].drops.geometry.attributes.drop.array;
    const b = passes[1].drops.geometry.attributes.drop.array;
    if (b.length !== 4 * a.length || !b.every((v, i) => v === a[4 * (i >> 4) + (i % 4)]))
      throw Error('seed changed');
    const prev = renderer.getRenderTarget();
    const states = [];
    const old = [climate.time.value, climate.wind.value, climate.rain.value];
    try {
      renderer.setRenderTarget(target);
      for (const [time, wind, rain] of [
        [4.4, 0.22, 0.591],
        [5.22, 1.23, 1],
        [6.63, 0.021, 0.81],
      ]) {
        climate.time.value = time;
        climate.wind.value = wind;
        climate.rain.value = rain;
        const images = passes.map((v) => {
          v.step(time, { rain });
          v.rings.visible = false;
          renderer.render(v.scene, view);
          const pixels = new Uint8Array(640 * 400 * 4);
          renderer.readRenderTargetPixels(target, 0, 0, 640, 400, pixels);
          return pixels;
        });
        const delta = images[0].reduce((worst, v, i) => max(worst, abs(v - images[1][i])), 0);
        let lit = 0;
        for (let i = 0; i < images[0].length; i += 4) if (images[0][i] > 12) lit++;
        const n = passes[0].drops.geometry.instanceCount,
          flat = passes[1].drops.geometry.drawRange.count;
        states.push([n, flat, lit, delta]);
      }
    } finally {
      [climate.time.value, climate.wind.value, climate.rain.value] = old;
      renderer.setRenderTarget(prev);
      target.dispose();
      for (const q of passes) disposeTree(q.scene);
    }
    return { count, states };
  });
  console.log('Rain, instances, packed indices, bright pixels, maximum channel delta', result);
  assert.equal(result.count, 7214);
  for (const [n, flat, lit, diff] of result.states) {
    assert.equal(flat, n * 6);
    assert.ok(lit > 35);
    assert.equal(diff, 0);
  }
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
