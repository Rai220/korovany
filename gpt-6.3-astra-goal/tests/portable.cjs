// Optional second browser. Run from a copy of just the runtime in a path
// containing spaces and Cyrillic, over file:// and nested, local-only HTTP.
const { mkdtemp, cp, rm, mkdir, readFile } = require('node:fs/promises');
const { join, resolve, extname, sep } = require('node:path');
const { pathToFileURL } = require('node:url');
const { tmpdir } = require('node:os');
const { createServer } = require('node:http');
const { once } = require('node:events');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const { webkit } = require(process.env.WEBKIT_PATH || process.env.PLAYWRIGHT_PATH || 'playwright');
async function check(engine, browser, url) {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } }),
    errors = [];
  const root = new URL('.', url).href;
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text().slice(0, 195));
  });
  p.on('requestfailed', (r) => errors.push(r.url().slice(0, 154)));
  const requests = [];
  p.on('request', (r) => {
    const u = r.url();
    if (u.startsWith('data:') || u.startsWith('blob:')) return;
    if (!u.startsWith(root)) errors.push('outside runtime ' + u.slice(0, 166));
    requests.push(u);
  });
  try {
    await p.goto(url);
    await p.waitForFunction(() => document.querySelector('#loading').hidden, null, { timeout: 30000 });
    // Passive timing of the first action. Count every rAF interval from
    // the actual W keydown to keyup, including any shader/upload stalls.
    await p.evaluate(() => {
      const times = (window.firstDrive = { frames: [] });
      let previous;
      document.addEventListener(
        'keydown',
        (e) => {
          if (e.code === 'KeyE') {
            const start = performance.now();
            requestAnimationFrame(() => {
              times.seat = Math.round(performance.now() - start);
            });
          }
          if (e.code !== 'KeyW' || e.repeat) return;
          previous = times.start = performance.now();
          const note = () => {
            if (times.end != null) return;
            const t = performance.now();
            if (!times.move && game?.p?.rideMeters > 0.001) times.move = Math.round(t - times.start);
            times.frames.push(t - previous);
            previous = t;
            requestAnimationFrame(note);
          };
          requestAnimationFrame(note);
        },
        true
      );
      document.addEventListener(
        'keyup',
        (e) => {
          if (e.code === 'KeyW') {
            const t = (times.end = performance.now());
            times.frames.push(t - previous);
          }
        },
        true
      );
    });
    const web = url.startsWith('http:');
    assert.equal(
      requests.some((s) => s.endsWith('assets/voices.js')),
      !web,
      'on-demand voice bank'
    );
    await p.click('#start');
    await p.waitForFunction(() => game?.s.time > 0.08 && ui.audio.playing && rizzi.avatar.talking, null, {
      timeout: 28000,
    });
    await p.keyboard.press('e');
    await p.waitForFunction(() => game.mount?.id === 0);
    await p.keyboard.down('w');
    await p.waitForTimeout(990);
    await p.keyboard.up('w');
    await p.keyboard.press('v');
    await p.keyboard.press('k');
    await p.evaluate(() => ui.audio.fields.ready);
    const state = await p.evaluate(() => {
      const ctx = renderer.getContext();
      const { frames, move, start, end, seat } = window.firstDrive;
      const elapsed = end - start;
      const series = frames.slice(1, -1).sort((a, b) => a - b);
      return {
        name: rizzi.avatar.vrm.meta.name || rizzi.avatar.vrm.meta.title,
        gl: ctx.getError(),
        tracks: Object.keys(ui.audio.fields.tracks).length,
        distance: game.p.rideMeters,
        initial: {
          ms: Math.round(elapsed),
          callbacks: frames.length - 1,
          eToFrameMs: seat,
          wToMotionMs: move,
          p95: Math.round(series[Math.floor(0.95 * (series.length - 1))]),
          maxGap: Math.round(Math.max(...frames)),
        },
        saved: loadSave()?.mounted,
        ability: giftLive(game, 0),
        cast: voiceCast().length,
        lines: Object.keys(window.lines).length,
        clips: Object.keys(rizzi.motion.clips).length,
        dialogue: ui.audio.dialogue.channelCount,
        rate: ui.audio.playing?.playbackRate.value,
      };
    });
    assert.equal(state.name, 'Rizzi');
    assert.equal(state.gl, 0);
    assert.equal(state.saved, 0);
    assert.ok(state.distance > 2.6 && state.ability, JSON.stringify(state));
    assert.ok(state.initial.ms > 870 && state.initial.callbacks > 3 && state.initial.wToMotionMs >= 0);
    assert.equal(state.clips, 13);
    assert.equal(state.lines, Object.keys(require('../tools/dubbing.json').lines).length);
    assert.equal(state.cast, 21);
    assert.equal(state.dialogue, 1);
    assert.equal(state.rate, 1);
    assert.equal(state.tracks, 6);
    state.voices = await p.evaluate(async () => {
      const data = await voiceLibrary.bytes('iva');
      const duration = (await ui.audio.ctx.decodeAudioData(data.slice().buffer)).duration;
      return { size: data.length, full: !!window.lines.iva[3], duration };
    });
    const source = (await readFile(join(__dirname, '../assets/voices.js'), 'utf8'))
      .split('window.lines=')[1]
      .trim()
      .slice(0, -1);
    const iva = JSON.parse(source).iva;
    assert.equal(state.voices.size, Buffer.from(iva[3], 'base64').length);
    assert.ok(Math.abs(state.voices.duration - iva[2]) < 0.15);
    assert.equal(
      state.voices.full,
      !web || engine === 'webkit',
      'Chromium receives 206, WebKit exercises a server ignoring Range'
    );
    await p.reload();
    await p.waitForFunction(() => document.querySelector('#loading').hidden);
    await p.click('#resume');
    await p.waitForFunction(() => game?.mount?.id === 0 && game.s.time > 0.1);
    assert.ok(await p.evaluate(() => game.s.heardCalls === 1 && !game.opening));
    await p.keyboard.press('Escape');
    await p.click('[data-action=menu]');
    await p.click('#trials');
    await p.evaluate(() =>
      Promise.all([...document.querySelectorAll('.opponent img')].map((img) => img.decode()))
    );
    await p.click('[data-action=bout-0]');
    await p.waitForFunction(() => game?.trial?.index === 0 && game.duel.draw === 1);
    await p.keyboard.down('Shift');
    await p.keyboard.press('j');
    await p.keyboard.up('Shift');
    await p.waitForFunction(() => game.duel.fx.batch.quads > 3);
    state.trial = await p.evaluate(() => ({
      heavy: game.duel.events.heavy,
      opponent: game.trial.stage.model,
      stored: loadSave()?.mounted,
      gl: renderer.getContext().getError(),
    }));
    assert.deepEqual(state.trial, { heavy: 1, opponent: 'ash', stored: 0, gl: 0 });
    assert.ok(!requests.some((s) => s.includes('.mp4') || s.includes('/tools/')));
    console.log(
      engine,
      browser.version(),
      new URL(url).protocol,
      JSON.stringify(state),
      'requests',
      requests.length
    );
  } finally {
    if (errors.length) console.error(errors.slice(0, 5));
    await p.close();
  }
  assert.deepEqual(errors, []);
}
(async () => {
  const temp = await mkdtemp(join(tmpdir(), 'korovany-portable-'));
  const runtime = join(temp, 'Корованы и Риззи');
  const base = resolve(__dirname, '..');
  const types = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.woff2': 'font/woff2',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
  };
  let ranges = false;
  const server = createServer(async (req, res) => {
    try {
      const p = resolve(temp, '.' + decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname));
      if (!p.startsWith(runtime + sep)) throw Error('bad path');
      const data = await readFile(p);
      const m = /^bytes=(\d+)-(\d+)$/.exec(req.headers.range || '');
      if (ranges && m && p.endsWith('voices.js')) {
        const start = Number(m[1]),
          end = Number(m[2]);
        if (start < 0 || end < start || end >= data.length) throw Error('invalid range');
        res.writeHead(206, {
          'Content-Type': types['.js'],
          'Content-Range': 'bytes ' + start + '-' + end + '/' + data.length,
          'Accept-Ranges': 'bytes',
        });
        res.end(data.subarray(start, end + 1));
        return;
      }
      res.writeHead(200, { 'Content-Type': types[extname(p)] || 'application/octet-stream' });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  try {
    await mkdir(runtime);
    for (const name of [
      'index.html',
      'assets',
      'media',
      'src',
      'style.css',
      'valley.css',
      'pass.css',
      'steel.css',
      'arts.css',
      'depths.css',
      'stockade.css',
      'saga.css',
    ])
      await cp(join(base, name), join(runtime, name), { recursive: true });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const files = [
      pathToFileURL(join(runtime, 'index.html')).href,
      'http://127.0.0.1:' +
        server.address().port +
        '/' +
        encodeURIComponent('Корованы и Риззи') +
        '/index.html',
    ];
    for (const engine of [chromium, webkit]) {
      ranges = engine === chromium;
      const metal = engine === chromium && process.platform === 'darwin';
      const b = await engine.launch(
        metal
          ? {
              headless: true,
              channel: 'chromium',
              args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
            }
          : { headless: true }
      );
      try {
        for (const u of files) await check(engine.name(), b, u);
      } finally {
        await b.close();
      }
    }
  } finally {
    server.close();
    await rm(temp, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
