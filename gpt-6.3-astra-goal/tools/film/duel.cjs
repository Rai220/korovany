// Render a full battle or the prologue. The clock advances once per
// encoded frame. The normal audio graph schedules every sample at that
// frame's timestamp into an offline (stereo) Web Audio context.
const fs = require('node:fs'),
  path = require('node:path');
const { pathToFileURL } = require('node:url');
const { spawn, spawnSync } = require('node:child_process');
const { once } = require('node:events');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const raid = process.env.RAID === '1',
  output = raid ? 'raid' : 'duel';
const dir = path.resolve(process.env.FILM_WORK || './raw/' + output);
const test = !!process.env.TEST;
const opponent = +(process.env.STAGE || 2);
const hz = 60;
const view = test ? { width: 1120, height: 630 } : { width: 1920, height: 1080 };
fs.mkdirSync(dir, { recursive: true });
const file = (name) => path.join(dir, name);
const flags = ['-y', '-nostdin', '-hide_banner', '-loglevel', 'error'];
async function prepareBout(p, view, opponent) {
  await p.click('#trials');
  await p.click('[data-action=bout-' + opponent + ']');
  await p.mouse.move(12, view.height - 12);
  await p.waitForFunction(
    () => game?.trial && ui.audio.tunes && ui.audio.foley?.clang && !window.timbres,
    null,
    { timeout: 30000 }
  );
  await p.evaluate(async () => {
    await ui.audio.fields.ready;
    window.tape = { moves: [], keys: [], events: [], last: '', guardEnd: 0, opening: 0, lastHit: false };
    window.captureInput = (frame, rate) => {
      window.shotClock = frame / rate;
      const n = game.trial.rival,
        d = game.duel,
        t = window.shotClock;
      const tap = (key) => {
        ui.press(key);
        delete ui.keys[key];
        tape.keys.push([frame, key]);
      };
      const near = dist(n, game.p);
      const tell = !!n.intent && n.delay > 0;
      ui.keys = {};
      if (!game.trial.done && !ui.screen) {
        // Close the gap and buffer a change of pace in the first series.
        if (t > 0.43 && t < 2.4 && !tape.opening) {
          if (near > 2.81) ui.keys.KeyW = true;
          else {
            tap('KeyJ');
            tape.opening = 1;
          }
        }
        if (tape.opening === 1 && d.move === 'dawn' && d.action && d.t > 0.522) {
          ui.keys.ShiftLeft = true;
          tap('KeyJ');
          delete ui.keys.ShiftLeft;
          tape.opening = 2;
        }
        if (!tell) tape.guarded = false;
        if (tell && n.delay < 0.149 && !tape.guarded && !d.action?.finish) {
          if (n.bypass) tap('KeyX');
          else {
            tap('KeyF');
            tape.guardEnd = t + 0.259;
          }
          tape.guarded = true;
        }
        if (t < tape.guardEnd && d.counter <= 0) ui.keys.KeyF = true;
        if (game.prompt?.kind === 'execute') tap('KeyE');
        else if (d.counter > 0.02 && !d.action && !d.buffer && game.dodge < 0.157) tap('KeyJ');
        else if (
          t > 3 &&
          !tell &&
          !d.action &&
          !d.buffer &&
          !game.dodge &&
          !game.guard &&
          n.cool > 0.806 &&
          near < 2.52 &&
          game.p.stam > 35 &&
          !n.escape
        )
          tap('KeyJ');
        if (game.p.health < 36 && game.p.potions) tap('KeyH');
      }
      clock += 1 / rate;
      game.tick(1 / rate);
      ui.audio.music();
      if (d.action && tape.moves.at(-1)?.[1] !== d.sequence) tape.moves.push([frame, d.sequence, d.move]);
      const key = [
        n.hp,
        game.p.health,
        n.intent || '-',
        d.events.parries,
        d.events.evades,
        d.events.broken,
        d.events.finish,
      ].join(' ');
      if (tape.last !== key) {
        tape.events.push([frame, key]);
        tape.last = key;
      }
      return {
        done: ui.screen === 'verdict',
        win: game.trial.victory,
        pose: d.move,
        contact: !!game.hitPause,
        hit: game.hitPause > 0 && d.action?.finish,
        hp: n.hp,
      };
    };
  });
}
async function main() {
  const browser = await chromium.launch({
    channel: 'chromium',
    headless: true,
    args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
  });
  let encoder;
  try {
    const p = await browser.newPage({ viewport: view });
    let fault = null;
    p.on('console', (q) => {
      if (q.type() === 'error') fault = Error(q.text().slice(0, 901));
    });
    p.on('pageerror', (q) => {
      fault = q;
    });
    await p.addInitScript(() => {
      let seed = 204;
      Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
      const raf = requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (fn) => (fn.name === 'frame' ? 0 : raf(fn));
      window.shotClock = 0;
      window.AudioContext = class Recording extends OfflineAudioContext {
        constructor() {
          super(2, 48000 * 58, 48000);
        }
        get currentTime() {
          return window.shotClock;
        }
        resume() {
          return Promise.resolve();
        }
      };
    });
    await p.goto(pathToFileURL(path.resolve(__dirname, '../../index.html')).href);
    await p.waitForFunction(() => $('loading').hidden);
    await p.evaluate(() => document.fonts.ready);
    if (raid) await require('./raid.cjs').prepareRaid(p);
    else await prepareBout(p, view, opponent);
    if (!test) {
      encoder = spawn(
        'ffmpeg',
        [
          ...flags,
          '-f',
          'image2pipe',
          '-framerate',
          String(hz),
          '-vcodec',
          'mjpeg',
          '-i',
          '-',
          '-an',
          '-vf',
          'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
          '-c:v',
          'libx264',
          '-colorspace',
          'bt709',
          '-color_primaries',
          'bt709',
          '-color_trc',
          'bt709',
          '-preset',
          'fast',
          '-crf',
          '17',
          '-maxrate',
          '11500k',
          '-bufsize',
          '15200k',
          '-threads',
          '3',
          '-g',
          '120',
          file(raid ? 'sky.mp4' : 'arena.mp4'),
        ],
        { stdio: ['pipe', 'ignore', 'inherit'] }
      );
    }
    let finish = raid ? 24 * hz : 0,
      count = 0,
      last = -10,
      verdict = raid;
    const began = Date.now();
    for (let j = 0; j < 55 * hz; j++) {
      const data = await p.evaluate(([frame, rate]) => captureInput(frame, rate), [j, hz]);
      if (fault) throw fault;
      if (data.done && !finish) {
        finish = Math.ceil((j + 80) / hz) * hz;
        verdict = data.win;
      }
      const use = !test || j % 49 === 0 || (data.contact && j - last > 8);
      if (use) {
        let shot;
        if (raid) {
          const data = await p.evaluate(() => {
            drawScene();
            return $('scene').toDataURL('image/jpeg', 0.963).split(',')[1];
          });
          shot = Buffer.from(data, 'base64');
        } else {
          await p.evaluate(() => drawScene());
          shot = await p.screenshot({ type: 'jpeg', quality: 96 });
        }
        if (test) fs.writeFileSync(file(String(j).padStart(4, '0') + '.jpg'), shot);
        else if (!encoder.stdin.write(shot)) await once(encoder.stdin, 'drain');
        last = j;
      }
      count++;
      if (j % 150 === 0) console.log(j, data.pose, data.hp, Math.round((Date.now() - began) / 1000) + 's');
      if (finish && count >= finish) break;
    }
    if (encoder) {
      const done = once(encoder, 'exit');
      encoder.stdin.end();
      const [code] = await done;
      if (code) throw Error('frame encode ' + code);
    }
    const audit = raid
      ? await p.evaluate(() => tape)
      : await p.evaluate(() => ({
          ...tape,
          summary: {
            ...game.duel.events,
            hero: game.p.health,
            rival: game.trial.rival.hp,
            time: game.trial.elapsed,
          },
        }));
    fs.writeFileSync(
      file('actions.json'),
      JSON.stringify({ ...(raid ? {} : { opponent }), count, hz, ...audit }, null, 2)
    );
    console.log('Replay', count, count / hz, JSON.stringify(audit.summary));
    if (!finish || !verdict) throw Error('The recorded run did not finish with a victory');
    const audio = await p.evaluate(async (duration) => {
      const ctx = ui.audio.ctx;
      const out = await ctx.startRendering();
      const left = out.getChannelData(0),
        right = out.getChannelData(1);
      const raw = new Float32Array(2 * Math.round(out.sampleRate * duration));
      for (let i = 0; i < raw.length / 2; i++) {
        raw[2 * i] = left[i];
        raw[2 * i + 1] = right[i];
      }
      const reader = new FileReader();
      return new Promise((ok) => {
        reader.onload = () => ok(reader.result.split(',').at(-1));
        reader.readAsDataURL(new Blob([raw.buffer]));
      });
    }, count / hz);
    fs.writeFileSync(file('mix.f32'), Buffer.from(audio, 'base64'));
    if (!test) {
      const result = spawnSync(
        'ffmpeg',
        [
          ...flags,
          '-i',
          file(raid ? 'sky.mp4' : 'arena.mp4'),
          '-ar',
          '48000',
          '-ac',
          '2',
          '-f',
          'f32le',
          '-i',
          file('mix.f32'),
          '-c:v',
          'copy',
          '-c:a',
          'aac',
          '-b:a',
          '224k',
          '-af',
          'volume=1.193,alimiter=limit=0.902:level=0:latency=1,afade=t=out:st=' +
            (count / hz - 0.58) +
            ':d=0.57',
          '-movflags',
          '+faststart',
          '-metadata',
          raid ? 'title=Корованы · Налёт Углекрыла и каскады Ивы' : 'title=Корованы · Поединок на рубеже',
          file(output + '.mp4'),
        ],
        { stdio: 'inherit' }
      );
      if (result.status) throw Error('audio encode ' + result.status);
    }
    if (fault) throw fault;
  } finally {
    if (encoder && !encoder.stdin.writableEnded) encoder.stdin.end();
    await browser.close();
  }
}
main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
