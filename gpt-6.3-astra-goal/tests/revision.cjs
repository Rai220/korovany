// Reproduce the same take and key timing across two standalone directories.
// Motion is sampled at a fixed simulation rate. For real wall-clock times and
// other applications' CPU load, use paired.cjs instead.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

async function scene(pagePath, browser) {
  const faults = [];
  const page = await browser.newPage({ viewport: { width: 940, height: 640 } });
  page.on('pageerror', (e) => faults.push(String(e)));
  page.on('console', (v) => {
    if (v.type() === 'error') faults.push(v.text().slice(0, 400));
  });
  await page.addInitScript(() => {
    let seed = 445071;
    Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (fn) => (fn.name === 'frame' ? 0 : raf(fn));
  });
  await page.goto(pathToFileURL(path.resolve(pagePath, 'index.html')).href);
  await page.waitForFunction(() => $('loading').hidden, null, { timeout: 32000 });
  const res = await page.evaluate(async () => {
    ui.audio.on = false;
    const sps = 60,
      dt = 1 / sps;
    const round = (v) => +v.toFixed(6);
    const diff = (list) => list.slice(1).map((x, j) => abs(x - list[j]));
    const stats = (list) => {
      const sorted = list.slice().sort((a, b) => a - b);
      return { max: round(sorted.at(-1)), p95: round(sorted[Math.round(0.95 * (sorted.length - 1))]) };
    };
    const src = Uint8Array.from(atob(window.lines.iva[3]), (x) => x.charCodeAt(0));
    const sha = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', src)), (q) =>
      q.toString(16).padStart(2, '0')
    ).join('');
    const dry = new OfflineAudioContext(1, 48000, 48000);
    const buffer = await dry.decodeAudioData(src.buffer);
    const voice = Object.assign(Object.create(ui.audio), {
      ctx: { currentTime: 0 },
      playing: { buffer },
      started: 0,
      lineCode: 'iva',
      levelBuffer: new Float32Array(1024),
      voiceMeter: {
        getFloatTimeDomainData(target) {
          const samples = buffer.getChannelData(0);
          const k = Math.round(voice.ctx.currentTime * buffer.sampleRate) - target.length;
          for (let j = 0; j < target.length; j++) target[j] = samples[j + k] || 0;
        },
      },
    });
    ui.start(3);
    const iva = game.people.local(0);
    Object.assign(game.p, { x: iva.x + 0.264, z: iva.z + 2.093, yaw: PI + 0.077 });
    game.place();
    game.updateCamera(0);
    world.update(game.p, game.s.time);
    clock = 10.27;
    game.people.meet(iva);
    const actual = ui.audio,
      a = ui.conversation.actor,
      take = [];
    ui.audio = voice;
    for (let i = 0; i < Math.round(buffer.duration * sps); i++) {
      clock += dt;
      voice.ctx.currentTime = i * dt;
      ui.conversation.update(dt);
      const hand = a.rig.bones['wrist-1'].getWorldPosition(vec());
      take.push([
        i,
        round(a.viseme.value.y),
        round(a.avatar.face.morphTargetInfluences[0]),
        round((a.skull.rotation.x * 180) / PI),
        ...[...hand].map(round),
      ]);
    }
    ui.audio = actual;
    ui.close();
    const delivery = {
      sha,
      frames: take.length,
      jaw: stats(diff(take.map((x) => x[2]))),
      headDeg: stats(diff(take.map((x) => x[3]))),
      wristMM: stats(
        take.slice(1).map((x, j) => 1000 * Math.hypot(...x.slice(4).map((u, k) => u - take[j][k + 4])))
      ),
    };
    const march = () => {
      ui.start(2);
      const g = game,
        p = g.p,
        s = g.s;
      s.order = { mode: 'follow', x: 48, z: 27, target: 1 };
      s.raid = s.nextEvent = g.tales.nestTimer = 99999;
      Object.assign(p, { x: 48, z: 26.28, yaw: PI, lift: 0, vy: 0 });
      Object.assign(s.weather, { hour: 10.75, season: 0, left: 142, rain: 0, wind: 0.31, thunder: 44 });
      s.yaw = PI;
      g.place();
      g.updateCamera(0);
      world.update(g.p, s.time);
      const actors = g.fighters.map((n) => {
        Object.assign(n, { x: p.x + sin(n.id * 2.4) * 2.41, z: p.z + cos(n.id * 2.4) * 2.41, yaw: PI });
        const a = g.actors.get(n);
        a.retry = 0;
        a.path = [];
        return { a, n, trace: [] };
      });
      ui.keys = { KeyW: true };
      for (let j = 0; j < 316; j++) {
        if (j === 240) ui.keys = {};
        clock += dt;
        g.tick(dt);
        for (const { a, n, trace } of actors) {
          const b = a.rig.bones;
          trace.push([
            j,
            ...[a.speed, (b.calf1.rotation.x * 180) / PI, (b.thigh1.rotation.x * 180) / PI, n.x, n.z].map(
              round
            ),
          ]);
        }
      }
      return actors.map(({ n, trace }) => {
        const walking = trace.slice(67, 215);
        return {
          id: n.id,
          stillFrames: walking.filter((t) => t[1] < 0.01).length,
          kneeDeg: stats(diff(walking.map((t) => t[2]))),
          hipDeg: stats(diff(walking.map((t) => t[3]))),
          trace,
        };
      });
    };
    const guards = march();
    function ride(rain, turning) {
      ui.start(3);
      const g = game,
        s = g.s,
        C = g.caravans,
        h = C.live[0];
      C.hijack(h, h);
      ui.audio.stopSpeech();
      s.weather.rain = rain;
      const trace = [],
        notes = [],
        play = ui.audio.play;
      ui.audio.play = (s, k = 1) => {
        if (s === 'hoof') notes.push(round(k));
      };
      for (let j = 0; j < 165; j++) {
        const t = j * dt;
        ui.keys = { KeyW: t < 1.5 || turning, KeyA: turning && t >= 0.8 && t < 1.5 };
        s.time += dt;
        C.tick(dt);
        trace.push([j, ...[h.speed, h.yaw, h.drive, h.seatY - walkingSurface(h.x, h.z)].map(round)]);
      }
      ui.audio.play = play;
      return {
        rain,
        turning,
        trace,
        hoofEvents: notes.length,
        afterTurnDeg: round((abs(trace.at(-1)[2] - trace[89][2]) * 180) / PI),
        afterRelease: round(trace.at(-1)[3] - trace[89][3]),
      };
    }
    const rides = [];
    for (const rain of [0, 0.9]) for (const turning of [false, true]) rides.push(ride(rain, turning));
    return { sps, delivery, take, guards, rides };
  });
  assert.deepEqual(faults, []);
  await page.close();
  return res;
}
(async () => {
  if (!process.argv[2]) throw Error('Supply a previous release directory.');
  const browser = await chromium.launch({
    channel: 'chromium',
    headless: true,
    args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
  });
  const baseline = path.resolve(process.argv[2]);
  const report = {
    browser: browser.version(),
    columns: {
      take: ['frame', 'jawInput', 'jawWeight', 'headPitchDeg', 'wristX', 'wristY', 'wristZ'],
      guards: ['frame', 'speed', 'kneeDeg', 'hipDeg', 'x', 'z'],
      rides: ['frame', 'speed', 'yaw', 'meters', 'saddleHeight'],
    },
    walkFrames: [67, 214],
  };
  try {
    for (const [name, root] of [
      ['old', baseline],
      ['current', path.resolve(__dirname, '..')],
    ]) {
      const log = await scene(root, browser);
      report[name] = log;
      log.game = crypto
        .createHash('sha256')
        .update(fs.readFileSync(path.join(root, 'src/game.js')))
        .digest('hex');
      console.log(
        name,
        JSON.stringify([
          log.delivery,
          log.guards.map((q) => [q.stillFrames, q.kneeDeg.max]),
          log.rides.map(({ trace, ...v }) => v),
        ])
      );
    }
  } finally {
    await browser.close();
  }
  const { old, current } = report;
  assert.equal(old.delivery.sha, current.delivery.sha);
  assert.ok(current.delivery.jaw.max < 0.11 && current.delivery.headDeg.max < 0.34);
  assert.ok(current.guards.every((q) => q.stillFrames === 0 && q.kneeDeg.max < 5));
  assert.ok(current.rides.every((q) => (q.turning ? q.afterTurnDeg < 3 : q.afterRelease < 0.5)));
  if (process.env.PROFILE) fs.writeFileSync(process.env.PROFILE, JSON.stringify(report) + '\n');
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
