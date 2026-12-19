// Compare the actual colour raster against a complete submission of the
// same tiles and transforms. No gameplay or material state is advanced.
const { testPage } = require('./browser.cjs');
testPage(async ({ page, start, assert }) => {
  await start(3);
  const { samples, negative, restore } = await page.evaluate(() => {
    ui.screen = 'check';
    ui.audio.stopSpeech();
    game.opening?.stop(game);
    const g = game,
      w = world,
      p = g.p,
      map = renderer.shadowMap;
    const dst = new T.WebGLRenderTarget(392, 244),
      saved = renderer.getRenderTarget();
    const read = new Uint8Array(392 * 244 * 4),
      ref = read.slice();
    const rows = w.sheets.map((q) => q.sheet);
    const peaks = new Set(w.ranges.map((q) => q.geo));
    const strips = rows.concat(w.root.children.filter((q) => peaks.has(q.geometry)));
    const instances = [...w.stones.groups.values()].flatMap((q) => q.meshes).concat(w.grove.rings.flat());
    const initial = [map.autoUpdate, map.enabled, map.needsUpdate, lowDetail, budget.automatic, budget.step];
    const old = instances.map((q) => q.onBeforeRender);
    const view = camera.clone();
    const samples = [];
    let negative = 0,
      restore = true;
    const render = (lens, buffer) => {
      renderer.info.reset();
      renderer.render(scene, lens);
      if (buffer) renderer.readRenderTargetPixels(dst, 0, 0, 392, 244, buffer);
      return [renderer.info.render.calls, renderer.info.render.triangles];
    };
    const diff = () => {
      let changed = 0,
        worst = 0,
        total = 0;
      for (let k = 0; k < read.length; k++) {
        const d = Math.abs(read[k] - ref[k]);
        if (d > 1) changed++;
        if (d > worst) worst = d;
        total += d;
      }
      return { changed, worst, total };
    };
    const noop = () => {};
    renderer.setRenderTarget(dst);
    try {
      for (let tier = 0; tier < 3; tier++) {
        lowDetail = tier === 2;
        budget.automatic = true;
        budget.step = tier === 1 ? 2 : 0;
        map.enabled = !lowDetail;
        for (const [x, z, yaw, alt, pitch] of [
          [-31, 26, -1.1, 2.7, 0.127],
          [-55, -29, 1.93, 2.1, 0.12],
          [2, 10, PI, 3.9, 0.218],
          [48, 20, 0.11, 1.77, 0.046],
          [121, -126, -2.04, 32, 0.63],
          [-99, 68, -0.74, 5, 0.15],
        ]) {
          Object.assign(p, { x, z, yaw, lift: 0 });
          camera.position.set(x, surface(x, z) + alt, z);
          camera.lookAt(x + sin(yaw), camera.position.y - pitch, z + cos(yaw));
          camera.fov = 65;
          camera.aspect = 392 / 244;
          camera.updateProjectionMatrix();
          camera.updateMatrixWorld();
          g.place(0);
          g.placeHerds();
          w.update(p, g.s.time);
          w.river.flat();
          map.autoUpdate = map.needsUpdate = map.enabled;
          // Resolve the shadow map once. Measure only the opaque and
          // transparent primary raster of each view with fixed lighting.
          render(camera);
          map.autoUpdate = map.needsUpdate = false;
          const before = strips.map((q) => q.geometry.drawRange.count);
          const amounts = instances.map((q) => q.count);
          const clipped = render(camera, read);
          // Reuse the scene from a second camera between the two draws.
          // Its strip ranges must never carry over into the primary view.
          view.position.copy(camera.position);
          view.lookAt(x - sin(yaw), view.position.y - pitch, z - cos(yaw));
          view.updateMatrixWorld();
          render(view);
          render(camera, ref);
          const replay = diff();
          restore &&=
            strips.every((q, i) => q.geometry.drawRange.count === before[i] && !q.geometry.drawRange.start) &&
            instances.every((q, i) => q.count === amounts[i]);
          for (const q of strips) q.frustumCulled = false;
          for (const q of instances) q.onBeforeRender = noop;
          if (lowDetail) {
            // The direct renderer also drops hidden transforms on the
            // CPU. Rebuild its full candidate list for the control image.
            w.grove.update(camera.position, p, null);
            const test = w.stones.frustum.intersectsSphere;
            try {
              w.stones.frustum.intersectsSphere = () => true;
              w.stones.lastPos.set(10000, 10000, 10000);
              w.stones.update();
            } finally {
              w.stones.frustum.intersectsSphere = test;
              w.stones.lastPos.set(10000, 10000, 10000);
            }
          }
          const uncut = render(camera, ref);
          const original = diff();
          // Prove that this comparison detects genuinely missing terrain.
          if (samples.length === 0) {
            for (const q of strips) q.visible = false;
            render(camera, ref);
            negative = diff().changed;
            for (const q of strips) q.visible = true;
          }
          for (const q of strips) q.frustumCulled = true;
          instances.forEach((q, i) => (q.onBeforeRender = old[i]));
          samples.push({ tier, x, z, clipped, uncut, replay, original });
        }
      }
    } finally {
      [map.autoUpdate, map.enabled, map.needsUpdate, lowDetail, budget.automatic, budget.step] = initial;
      renderer.setRenderTarget(saved);
      dst.dispose();
    }
    return { samples, negative, restore };
  });
  console.log('Terrain and vegetation, uncut control', JSON.stringify({ samples, negative, restore }));
  assert.ok(negative > 1500 && restore && samples.length === 18);
  assert.ok(samples.every((v) => v.original.changed === 0 && v.replay.changed === 0));
  for (const tier of [0, 1, 2]) {
    const rows = samples.filter((v) => v.tier === tier);
    const sum = (pass, metric) => rows.reduce((n, q) => n + q[pass][metric], 0);
    const calls = ['uncut', 'clipped'].map((pass) => sum(pass, 0));
    const triangles = ['uncut', 'clipped'].map((pass) => sum(pass, 1));
    console.log('Terrain tier', tier, 'calls', calls, 'triangles', triangles);
    assert.ok(calls[1] < calls[0] && triangles[1] < triangles[0], 'No work saved at tier ' + tier);
  }
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
