const { testPage } = require('./browser.cjs');
testPage(async ({ page: p, assert, start, shot }) => {
  await start(3);
  await p.keyboard.press('t');
  const data = await p.evaluate(() => {
    const g = game,
      site = g.tales.fires[0],
      s = g.s;
    const check = (ok, reason) => {
      if (!ok) throw Error(reason);
    };
    Object.assign(g.p, { x: site.x + 1.4, z: site.z, lift: 0, vy: 0 });
    Object.assign(s.weather, { season: 0, hour: 20.78, wind: 0.24, rain: 0 });
    g.updateCamera();
    world.update(g.p, s.time);
    g.placeHerds();
    ui.screen = 'capture';
    rizzi.root.visible = false;
    const flames = [];
    site.flame.traverse((q) => {
      if (q.material?.uniforms?.fuel) flames.push(q);
    });
    const a = flameField.image;
    check(
      flameField.isData3DTexture && a.width === 448 && a.height === 736 && a.depth === 56,
      'missing temperature grid'
    );
    check(
      flames.length === 5 && flames.every((q) => q.material.uniforms.fuel.value === flameField),
      'unshared volumes'
    );
    check(new Set(window.fireData.energy).size > 15, 'static illumination');
    const gl = renderer.getContext();
    const edge = 302;
    function frame(phase, t, wind) {
      s.time = t;
      s.weather.wind = wind;
      world.update(g.p, t);
      camera.position.set(site.x + 2.6 * sin(phase), site.y + 1.036, site.z + 2.6 * cos(phase));
      camera.lookAt(site.x, site.y + 0.896, site.z);
      camera.fov = 34;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      world.dome.position.copy(camera.position);
      world.grove.update(camera.position, g.p);
      drawScene();
      const buffer = new Uint8Array(edge * edge * 4);
      gl.readPixels(
        (gl.drawingBufferWidth - edge) >> 1,
        (gl.drawingBufferHeight - edge) >> 1,
        edge,
        edge,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        buffer
      );
      let lit = 0,
        hot = 0,
        energy = 0,
        xc = 0;
      for (let i = 0; i < buffer.length; i += 4) {
        let r = buffer[i],
          b = buffer[i + 2],
          q = buffer[i + 1];
        if (r > 160 && r - b > 51 && r > q * 1.046) {
          lit++;
          xc += (i / 4) % edge;
        }
        if (r > 226 && q > 106 && b < 149) hot++;
        energy += r - b;
      }
      check(!gl.getError(), 'rendering error');
      return { buffer, lit, hot, energy, xc: Math.round(xc / max(1, lit)) };
    }
    const distance = (l, r) => l.buffer.reduce((d, x, i) => d + abs(x - r.buffer[i]), 0) / l.buffer.length;
    const first = frame(1.16, 1.82, 0.22);
    const paused = frame(1.16, 1.82, 0.22),
      next = frame(1.16, 2.226, 0.22);
    const gust = frame(1.16, 2.226, 1.6),
      other = frame(3.647, 1.82, 0.22);
    const stats = [first, next, gust, other].map(({ lit, hot, xc }) => ({ lit, hot, xc }));
    return {
      samples: a.data.length,
      stats,
      still: distance(first, paused),
      change: distance(first, next),
      wind: distance(next, gust),
      angle: distance(first, other),
    };
  });
  console.log('Temperature volume, pixel tests', data);
  assert.equal(data.samples, 64 * 56 * 92 * 56);
  assert.ok(
    data.stats.every((s) => s.lit > 500 && s.hot > 130),
    JSON.stringify(data)
  );
  assert.ok(data.change > 1.35 && data.wind > 1.04 && data.angle > 4.1 && data.still < 0.2);
  await shot('blaze-test');
  const lamps = await p.evaluate(() => {
    ui.screen = '';
    rizzi.root.visible = true;
    const report = [];
    for (const id of ['3-0', '1-0', 'echo', 'roots', 'forge']) {
      const gate = world.doors.find((d) => d.id === id);
      Object.assign(game.p, { x: gate.x, z: gate.z, lift: 0, vy: 0 });
      enterRoom(game, gate);
      game.s.time = 4.92;
      game.tick(0.016);
      drawScene();
      const tags = {};
      inside.root.traverse((q) => {
        if (q.name.startsWith('embers-')) tags[q.name] = (tags[q.name] || 0) + 1;
      });
      report.push([id, tags, renderer.getContext().getError()]);
      leaveRoom(game);
    }
    return report;
  });
  console.log('Interior fire sources', lamps);
  assert.ok(lamps.every(([id, q, err]) => err === 0 && q['embers-torch'] > 0));
  assert.equal(lamps[0][1]['embers-hearth'], 1);
  assert.ok(lamps.at(-1)[1]['embers-vent'] >= 4);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
