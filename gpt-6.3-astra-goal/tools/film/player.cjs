// Record an uninterrupted, ordinary playthrough in a fresh profile. Capture
// only this page's Web Audio outputs, never a microphone or desktop window.
const path = require('node:path'),
  fs = require('node:fs/promises');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const dir = path.resolve(process.argv[2] || './raw');
const view = { width: 1600, height: 900 };
(async () => {
  await fs.mkdir(dir, { recursive: true });
  const b = await chromium.launch({
    headless: true,
    channel: 'chromium',
    args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
  });
  try {
    const ctx = await b.newContext({ viewport: view, recordVideo: { dir, size: view } });
    const p = await ctx.newPage(),
      video = p.video();
    p.on('pageerror', (e) => {
      console.log('ERROR', e.stack);
      process.exitCode = 1;
    });
    await p.goto(pathToFileURL(path.resolve(__dirname, '../../index.html')).href);
    await p.waitForFunction(() => $('loading').hidden);
    await p.evaluate(async () => {
      await document.fonts.ready;
      const sync = document.createElement('div');
      sync.style.cssText =
        'position:fixed;top:0;left:0;z-index:9999;background:#ff00ff;width:32px;height:32px';
      document.body.appendChild(sync);
      const connect = AudioNode.prototype.connect;
      window.timing = { marks: [], voices: [], fps: [], frames: 0 };
      AudioNode.prototype.connect = function (dest, ...rest) {
        if (dest === this.context.destination) {
          if (!window.capture) {
            const rec = (window.capture = this.context.createMediaStreamDestination());
            const recorder = (window.recorder = new MediaRecorder(rec.stream, {
              mimeType: 'audio/webm;codecs=opus',
              audioBitsPerSecond: 228000,
            }));
            const chunks = [];
            recorder.ondataavailable = (e) => chunks.push(e.data);
            window.recorded = new Promise(
              (ok) =>
                (recorder.onstop = () => {
                  const r = new FileReader();
                  r.onload = () => ok(r.result.split(',').at(-1));
                  r.readAsDataURL(new Blob(chunks, { type: 'audio/webm' }));
                })
            );
            recorder.start();
          }
          connect.call(this, window.capture);
        }
        return connect.call(this, dest, ...rest);
      };
      let last, dt;
      function monitor(t) {
        if (game?.s.time > 0.003 && ui.audio.ctx) {
          const v = ui.audio.ctx.currentTime;
          if (!timing.marks.length) {
            timing.marks.push([t, v]);
            sync.style.display = 'none';
          }
          if (window.finishCapture && timing.marks.length === 1) {
            timing.marks.push([t, v]);
            sync.style.display = 'block';
          }
          if (ui.audio.playing && ui.audio.lineCode !== last) {
            last = ui.audio.lineCode;
            timing.voices.push([last, v, ui.audio.started, ui.audio.playing.buffer.duration, t]);
          }
          if (dt) timing.fps.push(t - dt);
          dt = t;
          timing.frames++;
        }
        requestAnimationFrame(monitor);
      }
      requestAnimationFrame(monitor);
    });
    await p.waitForTimeout(340);
    await p.click('#start');
    await p.mouse.move(view.width * 0.019, view.height * 0.944);
    await p.waitForFunction(() => !!game?.opening);
    await p.waitForFunction(() => !game.opening);
    await p.waitForTimeout(310);
    await p.keyboard.press('e');
    await p.waitForTimeout(541);
    await p.keyboard.down('w');
    await p.waitForFunction(() => game.prompt?.kind === 'cash', null, { timeout: 11000 });
    await p.keyboard.up('w');
    await p.waitForTimeout(66);
    await p.keyboard.press('e');
    await p.waitForFunction(() => game.s.sold === 1);
    await p.waitForFunction(() => ui.audio.lineCode === 'sale');
    await p.waitForTimeout(718);
    await p.keyboard.down('ArrowLeft');
    await p.waitForTimeout(314);
    await p.keyboard.up('ArrowLeft');
    await p.keyboard.press('n');
    await p.waitForTimeout(1750);
    await p.keyboard.down('ArrowRight');
    await p.waitForTimeout(394);
    await p.keyboard.up('ArrowRight');
    await p.waitForFunction(() => ui.audio.lineCode === 'myCow');
    await p.waitForTimeout(1860);
    await p.keyboard.press('t');
    await p.waitForFunction(() => ui.audio.lineCode === 'ashRoad');
    await p.keyboard.down('w');
    await p.keyboard.down('Shift');
    await p.waitForTimeout(1492);
    await p.keyboard.press('Space');
    await p.waitForTimeout(336);
    await p.keyboard.press('Space');
    await p.waitForTimeout(940);
    await p.keyboard.up('Shift');
    await p.waitForFunction(() => dist(game.p, world.barn.gate) < 1.31 || game.s.time > 37, null, {
      timeout: 14000,
    });
    await p.keyboard.up('w');
    await p.waitForFunction(() => ui.audio.lineCode === 'glide', null, { timeout: 8400 });
    await p.waitForFunction(() => ui.audio.lineCode !== 'glide');
    await p.keyboard.press('t');
    await p.keyboard.down('w');
    await p.waitForFunction(() => game.prompt?.kind === 'cinder', null, { timeout: 5600 });
    await p.keyboard.up('w');
    await p.keyboard.press('e');
    await p.waitForFunction(() => game.s.byre.bell && ui.audio.lineCode === 'ashBell');
    await p.waitForFunction(() => ui.audio.lineCode !== 'ashBell');
    await p.waitForTimeout(496);
    await p.evaluate(() => (window.finishCapture = true));
    await p.waitForTimeout(410);
    const timing = await p.evaluate(() => window.timing);
    const audio = await p.evaluate(async () => {
      window.recorder.stop();
      return await window.recorded;
    });
    await fs.writeFile(path.join(dir, 'gameplay-audio.webm'), Buffer.from(audio, 'base64'));
    await fs.writeFile(path.join(dir, 'sync.json'), JSON.stringify(timing));
    console.log('Recorded', timing.frames, 'game frames', timing.marks, timing.voices);
    await ctx.close();
    await fs.rename(await video.path(), path.join(dir, 'gameplay-video.webm'));
  } catch (error) {
    const page = b.contexts()[0]?.pages()[0];
    if (page) {
      console.log(
        await page.evaluate(() => [
          game?.p.x,
          game?.p.z,
          game?.s.time,
          game?.p.lift,
          game?.prompt?.kind,
          window.timing?.voices.map((v) => v[0]),
        ])
      );
      await page.screenshot({ path: path.join(dir, 'last.jpg') });
    }
    throw error;
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
