// Walk the same five scenes with real-time rAF scheduling and a Retina
// viewport. Set GAME_URL to benchmark an earlier local version. PROFILE
// can point to a separate file for every individual frame interval.
const fs = require('node:fs');
const { testPage } = require('./browser.cjs');
const viewport = { width: +process.env.W || 1728, height: +process.env.H || 1117 };
const output = process.env.PROFILE;
testPage(
  async ({ page: p, start, assert }) => {
    const t = performance.now();
    await start(3);
    const report = { start: Math.round(performance.now() - t), viewport, scenes: [] };
    const platform = await p.evaluate(() => {
      const gl = renderer.getContext(),
        ext = gl.getExtension('WEBGL_debug_renderer_info');
      return {
        gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown',
        lowDetail,
        dpr: devicePixelRatio,
      };
    });
    console.log(p.context().browser().version(), platform, 'viewport', viewport, 'ms to play', report.start);
    console.log(
      'scene [fps, ms (min, median, p95, p99, worst), >40ms, >100ms, draw calls, [geometries,textures,programs], width,height]'
    );
    Object.assign(report, platform);
    const record = async (name, setup, frames = 228) => {
      if (setup) await p.evaluate(setup);
      const log = await p.evaluate(async (count) => {
        const times = [],
          draw = [],
          list = [],
          mem = [];
        let last = performance.now();
        for (let i = 0; i < count; i++) {
          await new Promise((ok) => requestAnimationFrame(ok));
          const now = performance.now();
          times.push(now - last);
          last = now;
          const desc = lowDetail ? renderer.info.render : cinema.stats;
          const target = lowDetail ? renderer.domElement : cinema.main;
          draw.push(desc?.calls ?? 0);
          if (i % 20 === 0) list.push([target.width, target.height, game.s.time.toFixed(1)]);
          mem.push([
            renderer.info.memory.geometries,
            renderer.info.memory.textures,
            renderer.info.programs.length,
          ]);
        }
        const stat = (v) => {
          const a = v.slice().sort((x, y) => x - y);
          return [0, 0.5, 0.95, 0.99, 1].map((q) => +a[Math.round((count - 1) * q)].toFixed(2));
        };
        return {
          ms: stat(times),
          above40: times.filter((t) => t > 40).length,
          above100: times.filter((t) => t > 100).length,
          fps: +((count * 1000) / times.reduce((a, b) => a + b)).toFixed(1),
          calls: stat(draw),
          res: list,
          mem: mem.at(-1),
          end: [game.p.x, game.p.z, game.p.health, ui.screen],
          times,
        };
      }, frames);
      console.log(
        name,
        JSON.stringify([
          log.fps,
          log.ms,
          log.above40,
          log.above100,
          log.calls,
          log.mem,
          ...log.res.at(-1).slice(0, 2),
        ])
      );
      assert.equal(log.end[3], '', name + ' interrupted');
      if (name === 'ride') assert.ok(await p.evaluate(() => !!game.mount), 'expected to be riding');
      report.scenes.push({ name, ...log });
    };
    await record('intro', null, 186);
    await record('ride', () => {
      ui.press('KeyE');
      ui.keys = { KeyW: true, ShiftLeft: true };
    });
    await record('village', () => {
      game.caravans.leave(true);
      ui.keys = { ArrowLeft: true };
      Object.assign(game.p, { x: -46, z: 41, yaw: 0 });
      game.s.yaw = 0;
    });
    await record('weather', () => {
      const g = game;
      ui.keys = { ArrowRight: true };
      Object.assign(g.p, { x: -40, z: -4, yaw: 1.47 });
      Object.assign(g.s.weather, { season: 3, rain: 1, wind: 1.1, cloud: 0.9, left: 50 });
    });
    await record('battle', () => {
      ui.start(0);
      ui.keys = { KeyJ: true };
      game.s.raid = 0.17;
    });
    const stats = await p.evaluate(() => {
      ui.start(3);
      ui.audio.stopSpeech();
      ui.keys = {};
      const g = game,
        s = g.s;
      const all = () => s.herds.filter((h) => h.active !== false && h.away !== true);
      const heat = [],
        pair = [],
        cluster = [];
      for (let i = 0; i < 14400; i++) {
        s.time += 1 / 30;
        g.caravans.tick(1 / 30);
        if (i % 15) continue;
        const a = all();
        let near = 0,
          closest = Infinity,
          tight = 0;
        for (const h of a) {
          near = max(near, a.filter((v) => dist(h, v) < 28).length);
          if (dist(h, s.hero) < 30) tight++;
          for (const v of a) if (v !== h) closest = min(closest, dist(h, v));
        }
        heat.push(near);
        pair.push(closest);
        cluster.push(tight);
      }
      return {
        real: all().length,
        cows: all().reduce((n, h) => n + h.cows.length + 1, 0),
        peakIn28: max(...heat),
        peakSpawn: max(...cluster),
        over3: heat.filter((v) => v > 3).length,
        closest: min(...pair),
        closer12: pair.filter((v) => v < 12).length,
        samples: heat.length,
      };
    });
    report.traffic = stats;
    console.log('density', stats);
    if (output) fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
  },
  { viewport, deviceScaleFactor: 2 }
).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
