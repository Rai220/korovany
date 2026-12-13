// The two pipelines share simulation and weather uniforms. Switch in and
// out of a building, including while a low-detail world is inactive.
const { testPage } = require('./browser.cjs');
testPage(async ({ page: p, start, assert, shot }) => {
  await start(3);
  await p.keyboard.press('t');
  const variants = await p.evaluate(() => {
    const before = rizzi.root.visible;
    const snapshots = [];
    for (const visible of [true, false, true, false, true]) {
      rizzi.root.visible = visible;
      drawScene();
      let sources = 0;
      scene.traverseVisible((o) => {
        if (o.isPointLight) sources++;
      });
      const floor = world.sheets[0].sheet.material;
      snapshots.push([
        sources,
        renderer.properties.get(floor).currentProgram?.id,
        renderer.info.programs.length,
      ]);
    }
    rizzi.root.visible = before;
    return snapshots;
  });
  console.log('Visible and hidden actor, light count, terrain program, loaded programs', variants);
  assert.ok(variants[0][0] > 0 && Number.isInteger(variants[0][1]));
  assert.ok(variants.every((v) => v[0] === variants[0][0] && v[1] === variants[0][1]));
  const streaks = await p.evaluate(() => {
    const g = game,
      surfaces = new Set(),
      arcs = new Set(),
      shaders = new Set();
    // Release all visible arcs in between strikes to catch shader churn.
    for (let j = 0; j < 12; j++) {
      g.slash(g.p);
      const mesh = g.trails.at(-1).m;
      if (!mesh.visible || mesh.scale.x !== 1 || mesh.material.opacity !== 0.81 || mesh.parent !== world.root)
        throw Error('stale arc');
      surfaces.add(mesh.material);
      arcs.add(mesh.geometry);
      drawScene();
      if (!renderer.properties.get(mesh.material).currentProgram) throw Error('arc was not rendered');
      g.particles(0.29);
      if (mesh.parent) throw Error('expired arc still present');
      shaders.add(renderer.properties.get(mesh.material).currentProgram);
    }
    g.slash(g.p);
    g.slash(g.p, true);
    const [first, next] = g.trails.slice(-2);
    if (first.m.material === next.m.material || first.m === next.m) throw Error('active arcs share opacity');
    g.particles(0.421);
    const count = geometries.size;
    for (let i = 0; i < 340; i++) {
      const radius = 2.68 + 0.726 * Math.sin(i * 0.171);
      const wave = ringMesh(radius, 0.14, TAU, '#bf7124', 0.82);
      const edge = vec().fromBufferAttribute(wave.geometry.attributes.position, 0);
      if (abs(edge.length() - radius) > 0.001) throw Error('old radius reused');
      returnTrail(wave);
    }
    if (geometries.size !== count || idleTrails.length > 32) throw Error('unbounded cache');
    return { materials: surfaces.size, shapes: arcs.size, stable: shaders.size === 1 };
  });
  assert.deepEqual(streaks, { materials: 1, shapes: 1, stable: true });
  console.log('12 completed swings without recompilation, independent overlapping trails', streaks);
  // Draw the inn AND the square from the same camera in both modes first.
  // Shop signs, the merchant, cart, crates and normal maps are lazy uploads.
  // Measuring between their first low and first full render counted those
  // shared resources as leaked textures on every subsequent low pass.
  const warm = await p.evaluate(() => {
    const g = game;
    const d = world.doors.find((q) => q.id === '3-0');
    const samples = [];
    for (let i = 0; i < 2; i++) {
      Object.assign(g.p, { x: d.x, z: d.z });
      g.interact();
      if (!inside) throw Error('missing inn');
      ui.open('pause');
      ui.perform('quality');
      ui.close();
      drawScene();
      leaveRoom(g);
      drawScene();
      samples.push([lowDetail, renderer.info.memory.geometries, renderer.info.memory.textures]);
    }
    return samples;
  });
  console.log('First visit, inside and outside [lite, geometries, textures]', warm);
  const log = [];
  for (let j = 0; j < 12; j++) {
    const state = await p.evaluate(async (i) => {
      const g = game;
      if ([2, 3, 6, 7, 10, 11].includes(i)) {
        const d = world.doors.find((q) => q.id === '3-0');
        Object.assign(g.p, { x: d.x, z: d.z });
        g.interact();
        if (!inside) throw Error('did not enter inn');
      }
      const when = g.s.time;
      ui.open('pause');
      ui.perform('quality');
      const frozen = when === g.s.time;
      ui.close();
      if (inside) {
        drawScene();
        leaveRoom(g);
      }
      await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
      const sceneMaterials = world.qualityObjects || [];
      const stable = sceneMaterials.every(([mesh, full, low]) => mesh.material === (lowDetail ? low : full));
      return {
        low: lowDetail,
        stable,
        frozen,
        pass: !!world.lowPass,
        active: sceneMaterials.length,
        ctx: renderer.getContext().getError(),
        sky: world.dome.material.uniforms.art.value.image.complete,
        shadows: renderer.shadowMap.enabled,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        programs: renderer.info.programs.length,
      };
    }, j);
    assert.ok(state.stable && state.frozen && state.sky && state.ctx === 0, JSON.stringify(state));
    assert.equal(state.pass, state.low);
    assert.equal(state.shadows, !state.low);
    if (j > 0) assert.notEqual(state.low, log.at(-1).low);
    if (state.low) assert.ok(state.active > 12);
    if (j < 2) await shot(state.low ? 'reduced-detail' : 'full-detail');
    log.push(state);
  }
  console.log(
    'Twelve renderer changes [lite, objects, geometries, textures, programs]',
    log.map((s) => [s.low, s.active, s.geometries, s.textures, s.programs])
  );
  assert.ok(log[4].textures <= log[2].textures + 4 && log[5].textures <= log[3].textures + 4);
  for (const i of [6, 7, 8, 9, 10, 11]) {
    const base = log[4 + (i % 2)];
    assert.ok(
      log[i].textures <= base.textures + 3 && log[i].geometries <= base.geometries + 4,
      JSON.stringify([base, log[i]])
    );
  }
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
