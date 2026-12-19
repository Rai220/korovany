// The public controls must work before a world exists, indoors and mid-game.
// Read back real GPU pixels, check the terrain intersection and a wet road.
const { testPage } = require('./browser.cjs');
testPage(async ({ page: p, shot, assert, start }) => {
  const pick = (id) => p.click('[data-action="' + id + '"]');
  const key = (k) => p.keyboard.press(k);
  await p.click('#graphics');
  await p.waitForSelector('[data-action=render-auto]');
  await shot('settings');
  for (const [width, height] of [
    [320, 568],
    [844, 390],
    [390, 844],
    [1280, 800],
  ]) {
    await p.setViewportSize({ width, height });
    const box = await p.evaluate(() => {
      const panel = $('panel');
      return [
        panel.scrollWidth - panel.clientWidth,
        document.documentElement.scrollWidth - innerWidth,
        ...[...panel.querySelectorAll('button')].map((b) => b.scrollWidth - b.clientWidth),
      ];
    });
    assert.ok(Math.max(...box) < 2, JSON.stringify(box));
    if (width === 390) await shot('settings-touch');
  }
  await pick('render-eco');
  await pick('monitor');
  await pick('back');
  await p.reload();
  await p.waitForFunction(() => $('loading').hidden);
  assert.deepEqual(await p.evaluate(() => [budget.preset, budget.limit, lowDetail, budget.counter]), [
    'eco',
    30,
    true,
    true,
  ]);
  await start(3);
  await key('t');
  await p.waitForFunction(() => budget.samples.length >= 6 && materialBudget.tier === 0);
  const sample = await p.evaluate(async () => {
    const f = cinema.metrics.frames,
      start = performance.now(),
      stamp = game.s.time;
    await new Promise((res) => setTimeout(res, 1350));
    return {
      fps: ((cinema.metrics.frames - f) * 1000) / (performance.now() - start),
      seconds: game.s.time - stamp,
      size: [renderer.domElement.width, renderer.domElement.height],
      passes: cinema.metrics.passes,
      atlas: pigments.value.image.data.length + reliefMap.value.image.data.length,
      extra: cinema.metrics.targets,
      shadow: renderer.shadowMap.enabled,
      ray: cinema.metrics.traced,
    };
  });
  console.log('Eco', sample);
  assert.ok(
    sample.fps > 0 &&
      sample.fps < 32 &&
      sample.seconds > 0.3 &&
      sample.passes === 1 &&
      !sample.ray &&
      !sample.shadow &&
      !sample.extra &&
      sample.atlas < 7000000
  );
  await shot('eco');
  await key('Escape');
  const paused = await p.evaluate(async () => {
    const a = [game.s.time, cinema.metrics.frames];
    await new Promise((res) => setTimeout(res, 765));
    return [a, [game.s.time, cinema.metrics.frames]];
  });
  assert.deepEqual(paused[0], paused[1]);
  await pick('graphics');
  await pick('render-full');
  await pick('limit-60');
  await p.waitForFunction(() => materialBudget.tier === 2);
  if (await p.evaluate(() => budget.rays)) {
    await pick('rays');
    assert.ok(!(await p.evaluate(() => budget.rays)));
    await pick('rays');
  }
  await pick('back');
  await pick('back');
  await p.waitForFunction(() => !ui.screen && !!cinema.main && cinema.metrics.traced === budget.rays);
  const temporal = await p.evaluate(() => {
    const pose = camera.projectionMatrix.clone();
    const read = () => {
      game.s.time += 1 / 60;
      drawScene();
      if (!camera.projectionMatrix.equals(pose)) throw Error('Jitter leaked into player camera');
      return [cinema.metrics.temporal, cinema.metrics.historyWeight];
    };
    read();
    const stable = read(),
      save = camera.position.clone();
    camera.position.x += 10;
    camera.updateMatrixWorld();
    const cut = read();
    camera.position.copy(save);
    camera.updateMatrixWorld();
    const back = read();
    return [stable, cut, back];
  });
  if (!(await p.evaluate(() => softwareGraphics)))
    assert.deepEqual(temporal, [
      [true, 0.5],
      [true, 0],
      [true, 0],
    ]);
  console.log('History blending, cut, return', temporal);
  const trace = await p.evaluate(() => {
    ui.open('pause');
    const graph = cinema,
      gl = renderer.getContext();
    const info = { hdr: graph.hdr, ray: budget.rays, targets: graph.metrics.targets };
    if (!budget.rays) return info;
    const lamp = graph.sunlight.pass,
      restore = lamp.uniforms.terrain.value;
    const sun = lamp.uniforms.sunlight.value.clone();
    const data = new Uint8Array(SIDE * SIDE * 4);
    for (let j = 0; j < SIDE * SIDE; j++) {
      const h = j % SIDE === 185 ? 21 : 16;
      data[4 * j] = data[4 * j + 3] = h;
    }
    const source = new T.DataTexture(data, SIDE, SIDE);
    source.needsUpdate = true;
    const scratch = graph.buffer('test', 'byte');
    const pixel = new Uint8Array(4);
    const sample = (x) => {
      gl.readPixels(x, 166, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      return pixel[0];
    };
    lamp.uniforms.terrain.value = source;
    lamp.uniforms.sunlight.value.set(1, 0.69, 0).normalize();
    graph.blit(lamp, scratch, SIDE, SIDE);
    // The wall intercepts light to its left, no camera or shadow map involved.
    info.wall = [sample(181), sample(170), sample(190)];
    lamp.uniforms.sunlight.value.set(-1, 0.69, 0).normalize();
    graph.blit(lamp, scratch, SIDE, SIDE);
    info.reverse = [sample(181), sample(190)];
    renderer.setRenderTarget(null);
    source.dispose();
    scratch.dispose();
    graph.storage.delete('test');
    lamp.uniforms.terrain.value = restore;
    lamp.uniforms.sunlight.value.copy(sun);
    const g = game;
    Object.assign(g.p, { x: -48, z: 28, yaw: Math.PI, lift: 0 });
    Object.assign(g.s, { yaw: Math.PI, pitch: 0.181 });
    Object.assign(g.s.weather, { hour: 16.7, rain: 0.47, wet: 1, cloud: 0.31 });
    g.updateCamera(0);
    g.place(0);
    world.update(g.p, g.s.time);
    g.placeHerds();
    const read = () => {
      drawScene();
      const target = new Uint8Array(384 * 256 * 4);
      gl.readPixels((gl.drawingBufferWidth - 384) >> 1, 32, 384, 256, gl.RGBA, gl.UNSIGNED_BYTE, target);
      return target;
    };
    const prev = graph.sunlight.generation;
    const a = read(),
      b = read();
    info.builds = graph.sunlight.generation - prev;
    const scan = graph.light;
    const out = new Float32Array(scan.width * scan.height * 4);
    renderer.setRenderTarget(scan);
    gl.readPixels(0, 0, scan.width, scan.height, gl.RGBA, gl.FLOAT, out);
    renderer.setRenderTarget(null);
    let pixels = 0;
    for (let i = 0; i < out.length; i += 4)
      if (Math.abs(out[i]) + Math.abs(out[i + 1]) + Math.abs(out[i + 2]) > 0.002) pixels++;
    info.litPixels = pixels;
    budget.trace = false;
    const c = read();
    budget.trace = true;
    const diff = (x, y) => x.reduce((s, v, i) => s + Math.abs(v - y[i]), 0) / x.length;
    info.static = diff(a, b);
    info.change = diff(a, c);
    info.error = gl.getError();
    return info;
  });
  console.log('World and image rays', trace);
  if (trace.ray) {
    assert.ok(
      trace.wall[0] < 4 &&
        trace.wall[1] > 250 &&
        trace.wall[2] > 250 &&
        trace.reverse[0] > 250 &&
        trace.reverse[1] < 4
    );
    assert.ok(
      trace.builds <= 1 &&
        trace.litPixels > 300 &&
        trace.change > 0.035 &&
        trace.static < 0.025 &&
        trace.error === 0
    );
  }
  await p.evaluate(() => {
    ui.close();
  });
  await key('F2');
  await pick('render-lite');
  await p.waitForFunction(() => cinema.metrics.targets === 0 && materialBudget.tier === 1);
  assert.equal(await p.evaluate(() => world.river.mirrorBytes), 0);
  assert.equal(await p.evaluate(() => world.sun.shadow.map), null);
  assert.ok(await p.evaluate(() => Object.keys(ui.audio.tunes || {}).length <= 1));
  await pick('back');
  await pick('back');
  await key('F2');
  await pick('render-auto');
  await pick('back');
  await pick('back');
  await p.waitForFunction(() => !ui.screen && cinema.metrics.traced === budget.rays);
  assert.equal(await p.evaluate(() => renderer.getContext().getError()), 0);
  const recovery = await p.evaluate(() => {
    const data = [];
    for (const hz of [30, 60]) {
      budget.cap = hz;
      budget.choose(5);
      for (let i = 0; i < 85; i++) budget.measure(74, 20);
      budget.adapt();
      const direct = lowDetail;
      for (let i = 0; i < 2600; i++) budget.measure(1000 / hz, 4);
      budget.adapt();
      data.push([direct, lowDetail]);
    }
    budget.choose(0);
    resize();
    game.tick(1 / 60);
    drawScene();
    return data;
  });
  assert.deepEqual(recovery, [
    [true, false],
    [true, false],
  ]);
  const warnings = await p.evaluate(() => {
    const n = {
      targets: Array.from({ length: 7 }, (_, i) => ({ x: game.p.x + i, z: game.p.z, radius: 1.2 })),
      final: true,
    };
    const a = foretell(n),
      b = foretell(n);
    a.material.uniforms.advance.value = 0.6;
    const separate = a.material !== b.material && b.material.uniforms.advance.value === 0;
    const x = a.geometry.attributes.position.getX(0);
    recycleWarning(a);
    n.targets[0].x += 3;
    const c = foretell(n);
    const moved = c.geometry.attributes.position.getX(0) - x;
    const reset = !c.material.uniforms.advance.value;
    const all = Array.from({ length: 6 }, () => foretell(n));
    drawScene();
    for (const obj of [b, c, ...all]) recycleWarning(obj);
    return {
      separate,
      reused: c === a,
      reset,
      moved,
      pooled: world.warningShapes.get(7).length,
      gl: renderer.getContext().getError(),
    };
  });
  console.log('Simultaneous warnings and pool size', warnings);
  assert.deepEqual(warnings, { separate: true, reused: true, reset: true, moved: 3, pooled: 3, gl: 0 });
  console.log('Saved options, 30 FPS cap, idle pause, target retirement and return passed.');
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
