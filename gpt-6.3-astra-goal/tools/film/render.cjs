// A fixed-step shot list. This does not modify the game or the user's saves.
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const { spawn } = require('child_process'),
  { once } = require('events'),
  fs = require('fs');
const dir = path.resolve(process.env.FILM_WORK || './raw'),
  rate = 60;
fs.mkdirSync(dir, { recursive: true });
const shots = process.argv.length < 3 ? '*' : process.argv.slice(2).map(Number);
const hunt = process.env.HUNT === '1';
const tests = process.env.TEST === '1',
  width = tests ? 1120 : 1920,
  height = Math.round((width * 9) / 16);
(async () => {
  const b = await chromium.launch({
    channel: 'chromium',
    headless: true,
    args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
  });
  const page = await b.newPage({ viewport: { width, height } });
  page.on('pageerror', (e) => {
    console.log('ERROR', e.stack);
    process.exitCode = 1;
  });
  page.on('console', (m) => {
    if (m.type() === 'error') {
      console.error('WEBGL', m.text().slice(0, 1350));
      process.exitCode = 1;
    }
  });
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (fn) => (fn.name === 'frame' ? 0 : raf(fn));
    let seed = 204;
    Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  });
  await page.goto(pathToFileURL(path.resolve(__dirname, '../../index.html')).href);
  await page.waitForFunction(() => document.getElementById('loading').hidden, null, { timeout: 30000 });
  await page.evaluate(() => document.fonts.ready);
  await page.addScriptTag({
    content: fs.readFileSync(
      path.join(__dirname, hunt ? 'quest.js' : process.env.FIRE === '1' ? 'hearth.js' : 'film.js'),
      'utf8'
    ),
  });
  await page.evaluate(async () => {
    const ctx = new OfflineAudioContext(1, 48000, 48000);
    const input = Uint8Array.from(atob(window.lines.task[3]), (s) => s.charCodeAt(0));
    window.ivaTrack = speechCurve(await ctx.decodeAudioData(input.buffer));
    window.takes = {};
    for (const k of ['ashOath', 'ashAfter', 'ashBell']) {
      const line = Uint8Array.from(atob(window.lines[k][3]), (s) => s.charCodeAt(0));
      window.takes[k] = await ctx.decodeAudioData(line.buffer);
    }
  });
  const script = await page.evaluate(() => film);
  const cues = await page.evaluate(
    (hunt) => (hunt ? (typeof huntCues === 'undefined' ? [] : huntCues) : filmCues),
    hunt
  );
  fs.writeFileSync(path.join(dir, 'cues.json'), JSON.stringify(cues));
  fs.writeFileSync(
    path.join(dir, 'clips.txt'),
    script.map((q, i) => "file '" + String(i).padStart(2, '0') + ".mp4'").join('\n') + '\n'
  );
  fs.writeFileSync(dir + '/edit.json', JSON.stringify(script, null, 2));
  for (let i = 0; i < script.length; i++) {
    const [name, L, view] = script[i];
    if (shots !== '*' && !shots.includes(i)) continue;
    const id = String(i).padStart(2, '0');
    await page.evaluate((i) => setup(i), i);
    await page.waitForTimeout(330);
    let proc;
    const count = Math.round(rate * L);
    if (!tests) {
      proc = spawn(
        'ffmpeg',
        [
          '-nostdin',
          '-hide_banner',
          '-loglevel',
          'error',
          '-y',
          '-threads',
          '1',
          '-filter_threads',
          '1',
          '-f',
          'image2pipe',
          '-framerate',
          String(rate),
          '-vcodec',
          'mjpeg',
          '-i',
          '-',
          '-an',
          '-vf',
          'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
          '-colorspace',
          'bt709',
          '-color_primaries',
          'bt709',
          '-color_trc',
          'bt709',
          '-vcodec',
          'libx264',
          '-threads',
          '3',
          '-preset',
          'fast',
          '-crf',
          '17',
          '-pix_fmt',
          'yuv420p',
          dir + '/' + id + '.mp4',
        ],
        { stdio: ['pipe', 'ignore', 'inherit'] }
      );
    }
    const start = Date.now();
    for (let j = 0; j < count; j++) {
      const use =
        !tests || j === 2 || j === Math.floor(count * 0.5) || j === count - 2 || (hunt && j % 36 === 16);
      const data = await page.evaluate(
        ([i, j, count, step, use, view]) => frameOfFilm(i, j, count, step, use, view),
        [i, j, count, 1 / rate, use, view]
      );
      if (!use) continue;
      const jpg =
        view === 'hud' ? await page.screenshot({ type: 'jpeg', quality: 95 }) : Buffer.from(data, 'base64');
      if (tests && hunt)
        fs.writeFileSync(path.join(dir, id + '-' + String(j).padStart(4, '0') + '.jpg'), jpg);
      else if (tests)
        fs.writeFileSync(dir + '/' + id + (j === 2 ? 'a' : j === count - 2 ? 'c' : 'b') + '.jpg', jpg);
      else if (!proc.stdin.write(jpg)) await once(proc.stdin, 'drain');
    }
    if (proc) {
      const done = once(proc, 'exit');
      proc.stdin.end();
      const [code] = await done;
      if (code) throw Error('ffmpeg ' + code);
    }
    if (hunt && i === 5) {
      const meta = await page.evaluate(() => ({
        acts: book.acts,
        result: game.s.hunt.result,
        win: game.s.won,
        stills: book.stills,
      }));
      fs.writeFileSync(path.join(dir, 'battle.json'), JSON.stringify(meta, null, 2));
      console.log('Fight', JSON.stringify(meta));
      if (!tests && !meta.win) throw Error('No in-game defeat of the dragon');
    }
    console.log(
      'shot',
      id,
      name,
      Math.round(Date.now() - start) / 1000 + 's',
      await page.evaluate(() => [
        game.p.x.toFixed(1),
        game.p.z.toFixed(1),
        ui.screen,
        game.s.time.toFixed(2),
        game.mount?.id,
        game.p.health.toFixed(1),
      ])
    );
  }
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
