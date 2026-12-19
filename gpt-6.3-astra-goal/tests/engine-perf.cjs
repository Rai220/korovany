// Instrument both builds in exactly the same way. A sync point once per
// batch bounds GPU queueing. This is a throughput test, not display FPS.
const path = require('node:path'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const { launchOptions, root } = require('./browser.cjs');
const { PROFILE, SHOTS, SOFTWARE } = process.env;
const { observe } = require('./paired.cjs');
async function benchmark(b, dir, id, mode) {
  const errors = [];
  const p = await b.newPage({
    viewport: { width: +(process.env.W || 1280), height: +(process.env.H || 800) },
    deviceScaleFactor: +(process.env.DPR || 1),
  });
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text().slice(0, 1300));
  });
  await p.addInitScript((mode) => {
    localStorage.setItem(
      'korovany-optics',
      JSON.stringify({
        mode: mode === 'off' ? 'full' : mode,
        lite: mode === 'eco' || mode === 'lite',
        auto: mode === 'auto',
      })
    );
    let seed = 79141;
    Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const raf = requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (fn) => (fn.name === 'frame' ? 0 : raf(fn));
  }, mode);
  const t0 = Date.now();
  await p.goto(pathToFileURL(path.resolve(dir, 'index.html')).href);
  await p.waitForFunction(() => $('loading').hidden, null, { timeout: 60000 });
  const ready = Date.now();
  const report = await p.evaluate((mode) => {
    ui.audio.on = false;
    lowDetail = ['eco', 'lite'].includes(mode) || softwareGraphics;
    if (budget.setPreset) budget.setPreset(mode === 'off' ? 'full' : mode, false);
    if (mode === 'off') budget.trace = false;
    budget.automatic = mode === 'auto';
    budget.choose(0);
    ui.start(3);
    clock = 37.2;
    game.s.time = 37.2;
    const gl = renderer.getContext(),
      ext = gl.getExtension('WEBGL_debug_renderer_info');
    const adapter = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
    window.statsByPass = {};
    const base = renderer.renderBufferDirect;
    renderer.renderBufferDirect = function (cam, sc, g, m, o, group) {
      const key = m.isMeshDepthMaterial
        ? 'shadow'
        : cam === camera
          ? 'primary'
          : cam.isOrthographicCamera
            ? 'post'
            : 'other';
      const q = (window.statsByPass[key] ??= { calls: 0, triangles: 0, models: {} });
      const counters = this.info.render;
      const calls = counters.calls,
        triangles = counters.triangles;
      const result = base.apply(this, arguments);
      const count = counters.triangles - triangles;
      q.calls += counters.calls - calls;
      q.triangles += count;
      const label = o.name || m.name || m.type;
      q.models[label] = (q.models[label] || 0) + count;
      return result;
    };
    return {
      adapter,
      mode,
      viewport: [innerWidth, innerHeight, devicePixelRatio],
      size: [gl.drawingBufferWidth, gl.drawingBufferHeight],
      scenes: [],
    };
  }, mode);
  if (id[0] === 'B')
    await p.waitForFunction(() => materialBudget.tier === materialBudget.desired(), null, { timeout: 14000 });
  report.atlas = await p.evaluate(() => pigments.value.image.data.length + reliefMap.value.image.data.length);
  report.launch = Date.now() - ready;
  report.menu = ready - t0;
  report.build = id;
  console.log('Ready', id, mode, report.size, 'ms', report.menu, report.launch, report.adapter);
  for (const name of (process.env.SCENES || 'farm,bridge,storm,fort').split(',')) {
    const r = await observe(() =>
      p.evaluate(
        ([name, n, photo]) => {
          const g = game,
            p = g.p;
          const [x, z, yaw, hour, rain, pitch = 0.169] = {
            farm: [-27.4, 27.5, -1.45, 9.2, 0],
            bridge: [-2, 11.6, Math.PI, 16.87, 0],
            storm: [-43, -5, 1.46, 12, 0.96],
            fort: [48, 20.29, 0, 16.5, 0],
            road: [-48, 23, Math.PI, 8.5, 0],
            town: [-48, 40, 0, 15, 0],
            morning: [22, 18, 3.89, 7.36, 0],
            noon: [-48, 24, 3.15, 12.26, 0],
            sunset: [6, 29, -2.12, 17.4, 0],
            forest: [-83, -65, 1.51, 10, 0],
            ford: [-8, -11, -1.46, 8.56, 0, 0.08],
            wet: [-48, 31, 3.11, 9.1, 0.94, 0.134],
            lane: [-52, 39, -0.579, 7.46, 0, -0.082],
            watch: [48, 23, 0.09, 21.2, 0, -0.14],
            sun: [-27, 27, 2.03, 16.6, 0, -0.19],
            light: [-49, 33, 3.65, 10.6, 0, -0.085],
          }[name];
          g.s.raid = g.s.nextEvent = g.tales.nestTimer = 1e6;
          Object.assign(p, { x, z, yaw, lift: 0, vy: 0 });
          Object.assign(g.s, { yaw, pitch });
          Object.assign(g.s.weather, {
            rain,
            hour,
            wind: 0.47,
            left: 300,
            season: 0,
            wet: rain,
            cloud: rain || 0.088,
            flash: 0,
            mist: 0.012,
            thunder: 999,
          });
          ui.keys = {};
          g.updateCamera(0);
          const gl = renderer.getContext(),
            px = new Uint8Array(4);
          const sync = () => gl.readPixels(1, 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          const samples = [],
            warm = softwareGraphics ? 4 : 12;
          const step = () => {
            clock += 1 / 60;
            g.tick(1 / 60);
            drawScene();
          };
          for (let i = 0; i < warm; i++) step();
          sync();
          const frame = photo ? $('scene').toDataURL('image/jpeg', 0.94).split(',')[1] : null;
          window.statsByPass = {};
          for (let j = 0; j < 3; j++) {
            const t0 = performance.now();
            let cpu = 0;
            for (let i = 0; i < n; i++) {
              const t = performance.now();
              clock += 1 / 60;
              g.tick(1 / 60);
              cpu += performance.now() - t;
              drawScene();
            }
            const t1 = performance.now();
            sync();
            samples.push({ cpu: cpu / n, submit: (t1 - t0) / n, total: (performance.now() - t0) / n });
          }
          const passes = window.statsByPass;
          for (const v of Object.values(passes)) {
            v.calls = +(v.calls / (3 * n)).toFixed(1);
            v.triangles = Math.round(v.triangles / (3 * n));
            v.models = Object.entries(v.models)
              .sort((a, b) => b[1] - a[1])
              .slice(0, 11)
              .map(([k, q]) => [k, Math.round(q / (3 * n))]);
          }
          const buf = lowDetail ? renderer.domElement : cinema.main;
          const metric = (k) =>
            +samples
              .map((q) => q[k])
              .sort((a, b) => a - b)[1]
              .toFixed(3);
          return {
            name,
            frame,
            passes,
            samples,
            ms: metric('total'),
            sim: metric('cpu'),
            submitted: metric('submit'),
            triangles: Object.values(passes).reduce((s, q) => s + q.triangles, 0),
            calls: Object.values(passes).reduce((s, q) => s + q.calls, 0),
            gl: gl.getError(),
            pos: [p.x, p.z],
            size: [buf.width, buf.height],
            time: g.s.time,
            details: cinema?.metrics,
          };
        },
        [name, +(process.env.BATCH || (SOFTWARE ? 4 : 16)), !!SHOTS]
      )
    );
    if (SHOTS) {
      fs.mkdirSync(SHOTS, { recursive: true });
      fs.writeFileSync(
        path.join(SHOTS, id + '-' + mode + '-' + name + '.jpg'),
        Buffer.from(r.frame, 'base64')
      );
    }
    delete r.frame;
    console.log(
      id,
      mode,
      name,
      r.size,
      'ms',
      r.ms,
      'sim',
      r.sim,
      'draws',
      r.calls,
      'tris',
      r.triangles,
      'errors',
      errors.length
    );
    if (errors.length) throw Error(errors[0]);
    assert.equal(r.gl, 0);
    if (!r.triangles || !r.calls) throw Error('Missing WebGL draws');
    report.scenes.push(r);
  }
  await p.close();
  return report;
}
(async () => {
  const b = await chromium.launch(launchOptions());
  try {
    const output = {
      browser: b.version(),
      created: new Date(),
      cores: require('node:os').cpus().length,
      framesPerBatch: +(process.env.BATCH || (SOFTWARE ? 4 : 16)),
      records: [],
    };
    for (const [i, c] of [...(process.env.ORDER || 'AB')].entries()) {
      const dir = c === 'A' ? process.argv[2] : root;
      if (!dir) throw Error('Pass baseline directory or specify ORDER=B');
      for (const mode of (process.env.MODES || (SOFTWARE ? 'lite' : 'full,lite')).split(',')) {
        if (c === 'A' && ['eco', 'off'].includes(mode)) continue;
        output.records.push(await benchmark(b, dir, c + i, mode));
        if (PROFILE) fs.writeFileSync(PROFILE, JSON.stringify(output, null, 2) + '\n');
      }
    }
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
