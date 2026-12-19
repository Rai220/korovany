// Compare two local builds on a busy Mac. Use a single headless browser
// and a single live page. Process identifiers and names are never logged.
// CPU time is expressed in busy logical cores, not as OS load average.
// Device Utilization from AGX covers ALL clients. It is not game GPU time.
const { execFile } = require('node:child_process');
const run = require('node:util').promisify(execFile);
const os = require('node:os');
const fs = require('node:fs');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const brief = process.env.PAIRED_QUICK === '1',
  software = process.env.SOFTWARE === '1';
const opening = process.env.PAIR_OPENING === '1';
const hunt = process.env.PAIR_HUNT === '1';
const { playHunt } = require('./hunt-motion.cjs');
const live = process.env.PAIR_LIVE === '1' || opening || hunt;
const warm = process.env.PAIR_WARM === '1';
const adaptive = process.env.PAIR_ADAPTIVE === '1' || live;
const order = live ? 'B' : process.env.PAIR_ORDER || 'ABBA';
const now = () => performance.now();
const round = (x) => (Number.isFinite(x) ? +x.toFixed(2) : null);
const mean = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
const median = (arr, q = 0.5) => arr.slice().sort((a, b) => a - b)[Math.round((arr.length - 1) * q)];
const nap = (ms) => new Promise((ok) => setTimeout(ok, ms));
const sampleGPU = async () => {
  try {
    if (process.platform !== 'darwin') return null;
    const data = (
      await run('/usr/sbin/ioreg', ['-r', '-l', '-w', '0', '-c', 'AGXAccelerator'], {
        maxBuffer: 8e6,
        timeout: 1800,
      })
    ).stdout;
    const hit = data.match(/"Device Utilization %"=(\d+)/);
    return hit ? Number(hit[1]) : null;
  } catch {
    return null;
  }
};
async function cpu() {
  const t = now(),
    rows = new Map();
  const data = (await run('ps', ['-axo', 'pid=,ppid=,time='])).stdout;
  for (const line of data.split('\n')) {
    const [pid, ppid, duration] = line.trim().split(/\s+/);
    if (!duration) continue;
    const parts = duration.split(':').map(Number);
    const elapsed = parts.reduce((s, n) => s * 60 + n, 0);
    if (Number.isFinite(elapsed)) rows.set(Number(pid), { parent: Number(ppid), elapsed });
  }
  const own = (id) => {
    const seen = new Set();
    while (id > 1 && !seen.has(id)) {
      if (id === process.pid) return true;
      seen.add(id);
      id = rows.get(id)?.parent;
    }
    return false;
  };
  for (const [key, v] of rows) v.ours = own(key);
  return { at: (t + now()) / 2000, rows };
}
function used(a, b) {
  let test = 0,
    other = 0;
  for (const [pid, end] of b.rows) {
    const start = a.rows.get(pid);
    if (!start) continue;
    const seconds = Math.max(0, end.elapsed - start.elapsed);
    if (start.ours || end.ours) test += seconds;
    else other += seconds;
  }
  return {
    testCores: round(test / (b.at - a.at)),
    otherCores: round(other / (b.at - a.at)),
    load1: round(os.loadavg()[0]),
  };
}
async function observe(work) {
  const gpu = [];
  let done = false;
  const watch = async () => {
    while (!done) {
      const value = await sampleGPU();
      if (value != null) gpu.push(value);
      await nap(421);
    }
  };
  const c0 = await cpu(),
    list = watch();
  let result;
  try {
    result = await work();
  } finally {
    done = true;
  }
  const c1 = await cpu();
  await list;
  return { ...used(c0, c1), gpu, gpuMean: round(mean(gpu)), ...result };
}
// Control a normal running page through keyboard events. The browser owns
// frame timing and audio. No skips, forced ticks, camera or position edits.
async function playToVerdict() {
  let last,
    guarded = false,
    hold = false;
  const g = game,
    d = g.duel,
    n = g.trial.rival;
  const stamps = [],
    calls = [],
    counts = [],
    sizes = new Set(),
    moves = new Set();
  const start = performance.now();
  const button = (code, down) =>
    window.dispatchEvent(
      new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true, cancelable: true })
    );
  const tap = (code) => {
    button(code, true);
    button(code, false);
  };
  while (!ui.screen && performance.now() - start < 64000) {
    await new Promise(window.requestAnimationFrame.bind(window));
    const t = performance.now();
    if (last) stamps.push(+(t - last).toFixed(3));
    last = t;
    const target = lowDetail ? renderer.domElement : cinema.main;
    sizes.add(target.width + 'x' + target.height);
    const info = lowDetail ? renderer.info.render : cinema.stats;
    calls.push(info.calls);
    counts.push(info.triangles);
    if (g.trial.done) continue;
    const tell = n.delay > 0 && n.intent;
    if (tell) moves.add(n.intent);
    if (!tell) {
      guarded = false;
      if (hold) {
        button('KeyF', false);
        hold = false;
      }
    }
    if (tell && n.delay <= 0.162 && !guarded && !d.action?.finish) {
      guarded = true;
      if (n.bypass) tap('KeyX');
      else {
        button('KeyF', true);
        hold = true;
      }
    }
    if (g.prompt?.kind === 'execute') tap('KeyE');
    else if (d.counter > 0.04 && !d.action && !d.buffer && g.dodge < 0.16) tap('KeyJ');
    if (g.p.health < 38 && g.p.potions) tap('KeyH');
  }
  return {
    stamps,
    calls,
    counts,
    res: [...sizes],
    events: ui.screen === 'verdict' ? [] : [ui.screen || 'timeout'],
    bout: {
      time: g.trial.elapsed,
      hp: g.p.health,
      won: g.trial.victory,
      ...d.events,
      moves: [...moves],
      sound: ui.audio.ctx?.state,
      best: d.bestStreak,
    },
  };
}
// Run the fresh campaign straight through the handoff. Retain cut times
// and shader program counts so the longest intervals can be attributed.
async function playPrologue() {
  const stamps = [],
    calls = [],
    counts = [],
    marks = [],
    events = [];
  const sizes = new Set();
  let last,
    shot,
    programs,
    active = false,
    handoff;
  const start = performance.now();
  while (performance.now() - start < 52000) {
    await new Promise(window.requestAnimationFrame.bind(window));
    const t = performance.now(),
      intro = game.opening;
    if (last) stamps.push(+(t - last).toFixed(3));
    last = t;
    const stage = intro
      ? intro.time < 2.77
        ? 'portrait'
        : intro.time < 4.516
          ? 'approach'
          : intro.time < 6.784
            ? 'flame'
            : intro.time < 9.146
              ? 'breakout'
              : 'road'
      : 'control';
    const n = renderer.info.programs.length;
    if (shot !== stage || programs !== n) {
      marks.push({ stage, frame: stamps.length, t: +game.s.time.toFixed(4), presentation: intro?.time, n });
      shot = stage;
      programs = n;
    }
    if (intro?.raid.dragon.jet.visible && world.barn.heat > 0.1) active = true;
    const info = lowDetail ? renderer.info.render : cinema.stats,
      pixels = lowDetail ? renderer.domElement : cinema.main;
    calls.push(info.calls);
    counts.push(info.triangles || 0);
    sizes.add(pixels.width + 'x' + pixels.height);
    if (ui.screen) {
      events.push(ui.screen);
      break;
    }
    if (!intro) {
      handoff ??= t;
      if (t - handoff > 596) break;
    }
  }
  if (!active || !handoff || game.prompt?.kind !== 'ride' || !world.barn.heat)
    events.push('missing attack or herd');
  return {
    stamps,
    calls,
    counts,
    events,
    marks,
    sizes: [...sizes],
    res: [...sizes],
    sound: ui.audio.ctx?.state,
  };
}
async function main() {
  if (!process.argv[2]) throw Error('Pass the directory of the earlier game as the first argument.');
  const builds = { A: resolve(process.argv[2], 'index.html'), B: resolve(__dirname, '../index.html') };
  for (const f of Object.values(builds)) fs.accessSync(f);
  const report = {
    started: new Date().toISOString(),
    cores: os.cpus().length,
    order,
    software,
    live,
    opening,
    hunt,
    warm,
    adaptive,
    width: +process.env.W || 1728,
    height: +process.env.H || 1117,
    dpr: 2,
    records: [],
  };
  const browser = await chromium.launch(
    software
      ? { headless: true, args: ['--enable-unsafe-swiftshader'] }
      : {
          channel: 'chromium',
          headless: true,
          args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
        }
  );
  const save = () => {
    if (process.env.PROFILE) fs.writeFileSync(process.env.PROFILE, JSON.stringify(report, null, 2) + '\n');
  };
  report.browser = browser.version();
  try {
    for (const which of order) {
      const idle = await observe(async () => {
        await nap(1120);
        return {};
      });
      const p = await browser.newPage({
        viewport: { width: report.width, height: report.height },
        deviceScaleFactor: report.dpr,
      });
      const errors = [];
      p.on('pageerror', (e) => errors.push(String(e.stack)));
      p.on('console', (e) => {
        if (e.type() === 'error') errors.push(e.text().slice(0, 520));
      });
      await p.addInitScript(() => {
        let state = 8130;
        Math.random = () => ((state = (state * 16807) % 2147483647) - 1) / 2147483646;
      });
      const boot = now();
      await p.goto(pathToFileURL(builds[which]).href);
      await p.waitForFunction(() => $('loading').hidden, null, { timeout: 60000 });
      const launch = now();
      if (opening || hunt) {
        await p.click('#start');
        if (hunt) {
          await p.waitForFunction(() => game?.opening && ui.audio.foley?.clang);
          await p.keyboard.press('e');
          await p.waitForFunction(() => !!game.mount);
        }
      } else if (live) {
        await p.click('#trials');
        await p.click('[data-action=bout-2]');
      } else {
        await p.evaluate((auto) => {
          ui.audio.on = false;
          budget.automatic = auto;
          budget.choose(0);
          ui.start(3);
        }, adaptive);
      }
      await p.waitForFunction(() => game?.s.time > 0.033, null, { timeout: 60000 });
      const gpu = await p.evaluate(() => {
        const gl = renderer.getContext(),
          ext = gl.getExtension('WEBGL_debug_renderer_info');
        return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
      });
      const record = {
        build: which,
        when: new Date().toISOString(),
        gpu,
        idle,
        menuMS: Math.round(launch - boot),
        startMS: Math.round(now() - launch),
        scenes: [],
      };
      console.log(
        which,
        'before',
        idle.otherCores,
        'cores, total GPU',
        idle.gpuMean,
        '%, load',
        idle.load1,
        'MS',
        record.startMS
      );
      const scenes = live
        ? [opening ? 'prologue' : hunt ? 'hunt' : 'match']
        : process.env.PAIR_SCENES?.split(',') || ['road', 'pass', 'rain', 'raid'];
      for (const key of scenes) {
        if (key === 'duel' && which === 'A') continue;
        if (!live)
          await p.evaluate((name) => {
            if (name === 'followers') ui.start(2);
            else if (name === 'rider' || name === 'span') ui.start(3);
            else if (name === 'duel') ui.start(3, trialState(2));
            else if (name === 'raid') ui.start(0);
            const g = game;
            const configure = (x, z, yaw, season, hour, keys) => {
              ui.keys = keys;
              Object.assign(g.p, { x, z, yaw, lift: 0, vy: 0 });
              Object.assign(g.s, { yaw, pitch: 0.129 });
              Object.assign(g.s.weather, {
                season,
                wind: skies[season].wind,
                cloud: skies[season].cloud,
                rain: skies[season].rain,
                wet: skies[season].rain,
                hour,
                left: 1000,
                thunder: 77,
              });
              g.place();
              g.updateCamera();
              world.update(g.p, g.s.time);
            };
            if (name === 'road') configure(-45, 39, 2.987, 0, 10.7, { ArrowLeft: true });
            if (name === 'pass') configure(48, -16, PI, 0, 10.7, { KeyW: true, ShiftLeft: true });
            if (name === 'rain') configure(-39, -4, 1.47, 3, 14.9, { ArrowRight: true });
            if (name === 'raid') {
              g.s.raid = 0.248;
              ui.keys = { KeyJ: true };
            }
            if (name === 'followers') {
              configure(48, 26.28, PI, 0, 10.75, { KeyW: true });
              g.s.order = { mode: 'follow', x: 48, z: 27, target: 1 };
              for (const n of g.fighters)
                Object.assign(n, {
                  x: g.p.x + sin(n.id * 2.4) * 2.41,
                  z: g.p.z + cos(n.id * 2.4) * 2.41,
                  yaw: PI,
                });
            }
            if (name === 'span') configure(-2.38, 8.5, PI, 1, 11.026, { KeyW: true });
            if (name === 'rider') {
              const h = g.caravans.live[0];
              g.caravans.hijack(h, h);
              Object.assign(h, { x: -48, z: 13.497, yaw: PI, speed: 0 });
              lineUp(h, true);
              g.seatChange = null;
              configure(h.x, h.z, h.yaw, 0, 12.621, { KeyW: true });
            }
            if (name === 'duel') ui.keys = { KeyJ: true };
          }, key);
        if (warm && key === 'road') {
          // Some rasterizers compile the merchant and the plaza on their
          // first appearance, seconds after the journey has loaded. Retain
          // those intervals explicitly rather than dropping cold frames.
          record.warmup = await p.evaluate(async () => {
            const samples = [],
              controls = ui.keys;
            ui.keys = {};
            let last = performance.now();
            for (let j = 0; j < 32; j++) {
              await new Promise(requestAnimationFrame.bind(window));
              const next = performance.now();
              samples.push(+(next - last).toFixed(3));
              last = next;
            }
            ui.keys = controls;
            return samples;
          });
        }
        if (!live) await p.waitForTimeout(416);
        const duration = brief ? 1770 : 3280;
        const data = await observe(() =>
          live
            ? p.evaluate(opening ? playPrologue : hunt ? playHunt : playToVerdict)
            : p.evaluate(async (ms) => {
                const stamps = [],
                  calls = [],
                  counts = [],
                  events = [];
                const start = performance.now();
                const sizes = new Set();
                let before;
                while (performance.now() - start < ms || stamps.length < 4) {
                  await new Promise(window.requestAnimationFrame.bind(window));
                  const time = performance.now();
                  if (before) stamps.push(+(time - before).toFixed(3));
                  before = time;
                  const info = lowDetail ? renderer.info.render : cinema.stats;
                  calls.push(info.calls);
                  counts.push(info.triangles || 0);
                  const pixels = lowDetail ? renderer.domElement : cinema.main;
                  sizes.add(pixels.width + 'x' + pixels.height);
                  if (ui.screen) events.push(ui.screen);
                }
                const pixels = lowDetail ? renderer.domElement : cinema.main;
                return {
                  stamps,
                  calls,
                  counts,
                  res: [pixels.width, pixels.height],
                  sizes: [...sizes],
                  events: [...new Set(events)],
                };
              }, duration)
        );
        if (live && !opening && !hunt && (!data.bout?.won || data.bout.parries < 1 || data.bout.evades < 1))
          throw Error('live ' + JSON.stringify(data.bout));
        if (data.events.length) throw Error('interrupted ' + key + ' ' + data.events);
        const { stamps, calls, counts, ...raw } = data;
        const compact = {
          name: key,
          fps: round(1000 / mean(stamps)),
          p50: round(median(stamps)),
          p95: round(median(stamps, 0.95)),
          p99: round(median(stamps, 0.99)),
          over40: stamps.filter((q) => q > 40).length,
          frames: stamps.length,
          calls: median(calls),
          triangles: median(counts),
          ...raw,
        };
        record.scenes.push({ ...compact, stamps });
        if (live) console.log('Played through', JSON.stringify(opening ? data.marks : data.bout));
        console.log(
          which,
          key,
          ...[
            'fps',
            'p95',
            'frames',
            'over40',
            'calls',
            'triangles',
            'testCores',
            'otherCores',
            'gpuMean',
            'res',
          ].map((k) => compact[k])
        );
      }
      await p.close();
      if (errors.length) throw Error(errors.join('\n'));
      report.records.push(record);
      save();
    }
  } finally {
    await browser.close();
  }
}
module.exports = { observe };
if (require.main === module)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
