// Headless benchmark of ordinary requestAnimationFrame intervals at 1440×900.
// Use actual frame timing. No simulation fast-forward during measurements.
const { testPage } = require('./browser.cjs');
testPage(
  async ({ page: p, start, assert, shot }) => {
    const startAt = performance.now();
    await start(3);
    const ready = Math.round(performance.now() - startAt);
    console.log('Start to first tick (ms)', ready);
    const details = await p.evaluate(() => {
      const gl = renderer.getContext(),
        ext = gl.getExtension('WEBGL_debug_renderer_info');
      return {
        gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown',
        size: renderer.getDrawingBufferSize(vec()).toArray(),
        lowDetail,
      };
    });
    console.log(details);
    const sample = async (label, count, setup) => {
      if (setup) await p.evaluate(setup);
      await p.waitForTimeout(460);
      const report = await p.evaluate(async (n) => {
        let times = [],
          last = performance.now();
        const memory = { ...renderer.info.memory };
        for (let i = 0; i < n; i++) {
          await new Promise((resolve) => requestAnimationFrame(resolve));
          const now = performance.now();
          times.push(now - last);
          last = now;
        }
        const sort = times.slice().sort((a, b) => a - b),
          q = (p) => +sort[Math.floor(p * (n - 1))].toFixed(1);
        const median = q(0.5),
          p95 = q(0.95);
        const draw = lowDetail ? renderer.info.render : cinema.stats;
        return {
          n,
          fps: Math.round((n * 1000) / times.reduce((a, b) => a + b)),
          median,
          p95,
          p99: q(0.99),
          draws: draw.calls,
          triangles: draw.triangles,
          memory,
          time: game.s.time,
          screen: ui.screen,
          combat: game.nearbyEnemy(12),
          player: game.p.health,
        };
      }, count);
      console.log(label, JSON.stringify(report));
      assert.ok(!report.screen);
      await shot('benchmark-' + label);
      return report;
    };
    const N = process.env.SOFTWARE ? 24 : 180;
    await sample('farm', N);
    await p.keyboard.press('e');
    await p.keyboard.down('w');
    await sample('gallop', N, () => {
      ui.keys.ShiftLeft = true;
    });
    await p.keyboard.up('w');
    await sample('crossing', N, () => {
      game.caravans.leave(true);
      Object.assign(game.p, { x: -39, z: -2.41, yaw: PI * 0.5 });
      game.s.yaw = PI * 0.5;
      Object.assign(game.s.weather, { season: 3, rain: 0.96, wind: 1, cloud: 0.94, left: 32 });
      ui.keys = {};
    });
    await sample('attack', N, () => {
      ui.start(0);
      game.s.raid = 0.261;
      game.p.range = true;
      ui.keys.KeyJ = true;
    });
    const usage = await p.evaluate(async () => {
      const log = [];
      for (let i = 0; i < 7; i++) {
        ui.start(3);
        if (ui.audio.on) ui.audio.toggle();
        const q = world.doors.find((v) => v.id === '3-0');
        game.p.x = q.x;
        game.p.z = q.z;
        game.interact();
        await new Promise((r) => requestAnimationFrame(r));
        leaveRoom(game);
        await new Promise((r) => requestAnimationFrame(r));
        game.save(false);
        log.push([
          renderer.info.memory.geometries,
          renderer.info.memory.textures,
          renderer.info.programs.length,
          localStorage.getItem(SAVE_KEY).length,
        ]);
      }
      return log;
    });
    console.log('7 rebuilds [geometries,textures,programs,save characters]', JSON.stringify(usage));
    assert.ok(usage.at(-1)[1] <= usage[1][1] + 3, 'unbounded texture growth');
    assert.ok(usage.at(-1)[0] <= usage[1][0] + 2, 'unbounded geometry growth');
  },
  { viewport: { width: 1440, height: 900 } }
).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
