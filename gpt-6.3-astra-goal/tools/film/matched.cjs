// Capture the same coordinates, camera moves, weather and input in two
// local builds. Only the versions being compared know their own animation.
// No edits to either game's files. The two captures are run one at a time.
const fs = require('node:fs'),
  path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { once } = require('node:events');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const dir = path.resolve(process.env.FILM_WORK || './raw/match');
const preview = !!process.env.TEST;
const file = (name) => path.join(dir, name);
const ground = process.env.GROUND === '1';
const valley = ground ? require('./ground.cjs') : process.env.VALLEY === '1' ? require('./valley.cjs') : null;
const clips = valley
  ? valley.clips
  : [
      ['Постановка стоп', 'Мост через реку', 3],
      ['Подъём', 'Склон около 28°', 2.7],
      ['Спуск', 'Склон около 28°', 2.3],
      ['Крутой уступ', 'Попытка подняться по прямой', 2.8],
      ['Меч', 'Один удар и возврат в ножны', 3.5],
      ['Ближний лес', 'Камера у ствола', 3.1],
      ['Высокий сад', 'Взгляд с берега', 3.1],
      ['Дальний план', 'Режим «Скорость»', 3.5],
      ['В покое', 'Положение рук', 2.5],
      ['Плащ', 'Разгон и остановка', 3.5],
      ['Переправа', 'Настил и берег', 2.5],
      ['Каскад', 'Восточный водопад', 3.5],
      ['Минотавр', 'Бег по плато', 3],
    ];
const flags = ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y'];
fs.mkdirSync(dir, { recursive: true });
async function capture(page, name, root) {
  const faults = [];
  page.on('pageerror', (q) => faults.push(q.message));
  page.on('console', (q) => {
    if (q.type() === 'error') faults.push(q.text().slice(0, 463));
  });
  await page.addInitScript(() => {
    let seed = 45121;
    Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (fn) => (fn.name === 'frame' ? 0 : raf(fn));
  });
  await page.goto(pathToFileURL(path.resolve(root, 'index.html')).href);
  await page.waitForFunction(() => $('loading').hidden);
  if (valley) await valley.setup(page, name === 'after');
  else
    await page.evaluate(
      async ([list, isNew]) => {
        await document.fonts.ready;
        await document.fonts.load('700 48px Royal', 'Дальний план');
        await document.fonts.load('500 23px Golos', 'Риззи');
        ui.audio.on = false;
        budget.automatic = false;
        ui.start(3);
        const g = game,
          p = g.p;
        const film = canvas(960, 1080),
          c = film.getContext('2d');
        const pressed = (key) => {
          ui.press(key);
          delete ui.keys[key];
        };
        const tick = () => {
          clock += 1 / 60;
          g.tick(1 / 60);
        };
        const opaque = () => {
          rizzi.root.visible = false;
          g.actors.get(p).contact.visible = false;
        };
        window.pickLane = (i) => {
          lowDetail = i === 7;
          resize();
          clock = 11;
          ui.keys = {};
          ui.screen = '';
          g.s.time = 11;
          g.s.nextEvent = 1e6;
          for (const n of g.s.entities)
            if (g.hostile(n)) {
              n.hp = 0;
              n.dead = 96;
            }
          const season = 0,
            weather = skies[season];
          Object.assign(g.s.weather, {
            season,
            hour: i === 4 ? 10.41 : 11.216,
            wind: weather.wind,
            cloud: weather.cloud,
            rain: 0,
            wet: 0,
            left: 100,
            thunder: 40,
          });
          const [x, z, q] = [
            [-48, 5.75, 2],
            [48, -16, 2],
            [48, -23, 0],
            [-82, 72, 0],
            [0, 62.5, 2],
            [-4.3, 42.35, 0],
            [-49, 4, 0.77],
            [-77, -126, 0.48],
            [-68, 46, 1],
            [-6.72, 61.022, 1],
            [-4, 9.27, 2],
            [86, -1, 1],
            [3.13, 62, 0],
          ][i];
          const yaw = q * PI * 0.5;
          g.s.yaw = yaw;
          g.s.pitch = 0.097;
          Object.assign(p, {
            x,
            z,
            yaw,
            stam: 100,
            lift: 0,
            vy: 0,
            swimming: false,
            gliding: false,
            range: false,
            health: 110,
          });
          g.attackTime = g.cool = g.dodge = g.sliding = g.combatPose = 0;
          g.lockedEnemy = null;
          g.duel?.clear();
          rizzi.ready = false;
          for (let k = 0; k < 36; k++) tick();
          if (i === 12) {
            const n = (window.giantActor = g.spawnBeast({ x: 5, z: 60.93 }, 3, false));
            n.cool = 8;
            n.yaw = 0;
            g.place(1 / 60);
          }
        };
        window.compareFrame = (i, j, total, take) => {
          const t = j / 60,
            u = smooth(0, 1, j / total);
          if ((i === 0 && j === 49) || ([1, 2, 3].includes(i) && j === 9))
            ui.keys = { KeyW: true, ShiftLeft: true };
          if (i === 4 && j === 21) pressed('KeyJ');
          if (i === 4 && j === 145) pressed('Digit1');
          if (i === 9 && j === 18) ui.keys = { KeyW: true, ShiftLeft: true };
          if (i === 9 && j === 131) ui.keys = {};
          if (i === 10 && j === 6) ui.keys = { KeyW: true };
          if (i === 12) {
            // Each rig receives the same transform and actual world speed.
            const n = window.giantActor;
            n.z += 4.44 / 60;
            g.actors.get(n).speed = 4.44;
            clock += 1 / 60;
            g.s.time += 1 / 60;
            g.place(1 / 60);
          } else tick();
          if (!take) return;
          const x = p.x,
            z = p.z,
            y = surface(x, z);
          const view = (eye, aim, fov) => {
            camera.position.set(...eye);
            camera.lookAt(...aim);
            camera.fov = fov;
            camera.updateProjectionMatrix();
            camera.updateMatrixWorld();
          };
          const track = (a, r, bY, h, f) => view([x + r * sin(a), y + bY, z + r * cos(a)], [x, y + h, z], f);
          if (i === 0) track(p.yaw + 0.027 + u * 0.46, 2.85, 0.876, 0.839, 39);
          if (i === 1 || i === 2) track(p.yaw - (i === 1 ? 1.586 : 1.798), 3.874, 1.063, 0.863, 34.6);
          if (i === 3) track(p.yaw + 1.641, 4.87, 1.751, 0.94, 41);
          if (i === 4) track(p.yaw - 2.126 + 0.742 * u, 3.72, 1.596, 1.059, 43.6);
          if (i === 5) {
            const a = -6.779,
              b = 39.878,
              h = surface(a, b);
            view(
              [a - 2.661 + 5.17 * u, h + 1.402, b - 4.584 + 2.31 * u],
              [a + 0.384, h + 2.114, b + 0.441],
              58
            );
          }
          if (i === 6) {
            opaque();
            view([-18.31 - 3.49 * u, 8.18, 10.77 - u * 5.23], [-42, 18.11, 3], 67.4);
          }
          if (i === 7) {
            opaque();
            view([x - 4 + u * 6, y + 31 + 6 * u, z + 5], [x + 83, y + 9, z + 113], 64);
          }
          if (i === 8) track(p.yaw - 0.172 + u * 0.417, 2.671, 1.063, 0.927, 33.8);
          if (i === 9) track(p.yaw + PI - 0.27 - u * 1.02, 2.776, 1.163, 0.947, 36.4);
          if (i === 10) track(p.yaw + 2.057, 3.247, 1.539, 0.947, 41.3);
          if (i === 11) {
            opaque();
            const z0 = riverZ(102);
            view(
              [83.61 + u * 4.94, 4.64 - u * 1.611, z0 + 4.27 - u * 7.125],
              [101.32, 6.21 - u * 1.37, z0],
              57.1
            );
          }
          if (i === 12) {
            opaque();
            const n = window.giantActor,
              h = surface(n.x, n.z);
            const a = 1.067 + 0.731 * u;
            view([n.x + 4.843 * sin(a), h + 1.04, n.z + 4.843 * cos(a)], [n.x, h + 1.282, n.z], 36.3);
          }
          world.update(p, g.s.time);
          detailStreets(world);
          world.stones.update();
          if (isNew && g.duel?.fx) g.duel.fx.render();
          drawScene();
          c.fillStyle = '#141313';
          c.fillRect(0, 0, 960, 1080);
          c.drawImage($('scene'), 0, 0, 960, 960);
          c.textBaseline = 'middle';
          const halo = c.createLinearGradient(0, 0, 0, 149);
          halo.addColorStop(0, 'rgba(18,13,12,.86)');
          halo.addColorStop(1, 'rgba(15,11,9,0)');
          c.fillStyle = halo;
          c.fillRect(0, 0, 960, 152);
          c.fillStyle = isNew ? '#ffdd9e' : '#e3d9c9';
          c.font = '700 32px Golos';
          c.letterSpacing = '4px';
          c.textAlign = 'left';
          c.fillText(isNew ? 'СЕЙЧАС' : 'ДО ПРАВОК', 42, 57);
          c.letterSpacing = '0px';
          c.fillStyle = '#f7e3c3';
          c.font = '700 46px Royal';
          c.fillText(list[i][0], 41, 1016);
          c.textAlign = 'right';
          c.font = '500 25px Golos';
          c.fillStyle = '#dcceba';
          c.fillText(list[i][1], 916, 1019);
          c.fillStyle = '#b08b4f';
          c.fillRect(isNew ? 0 : 958, 0, 2, 1080);
          c.fillRect(0, 958, (960 * j) / total, 3);
          return film.toDataURL('image/jpeg', 0.966).split(',')[1];
        };
      },
      [clips, name === 'after']
    );
  let ff;
  if (!preview) {
    ff = spawn(
      'ffmpeg',
      [
        ...flags,
        '-threads',
        '1',
        '-filter_threads',
        '1',
        '-f',
        'image2pipe',
        '-framerate',
        '60',
        '-vcodec',
        'mjpeg',
        '-i',
        '-',
        '-an',
        '-vf',
        'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
        '-c:v',
        'libx264',
        '-threads',
        '2',
        '-preset',
        'fast',
        '-crf',
        '16',
        '-g',
        '120',
        '-colorspace',
        'bt709',
        '-color_primaries',
        'bt709',
        '-color_trc',
        'bt709',
        file(name + '.mp4'),
      ],
      { stdio: ['pipe', 'ignore', 'inherit'] }
    );
  }
  for (const [i, q] of clips.entries()) {
    if (preview && process.env.IDS && !process.env.IDS.split(' ').includes(String(i))) continue;
    await page.evaluate((i) => pickLane(i), i);
    const frames = Math.round(q[2] * 60);
    for (let j = 0; j < frames; j++) {
      const take =
        !preview || [2, Math.round(0.31 * frames), Math.round(0.71 * frames), frames - 2].includes(j);
      const val = await page.evaluate((args) => compareFrame(...args), [i, j, frames, take]);
      if (faults.length) throw Error(faults[0]);
      if (!take) continue;
      const data = Buffer.from(val, 'base64');
      if (preview) fs.writeFileSync(file(name + i + '-' + String(j).padStart(3, '0') + '.jpg'), data);
      else if (!ff.stdin.write(data)) await once(ff.stdin, 'drain');
    }
    console.log(name, i, q[0], frames);
  }
  if (ff) {
    const done = once(ff, 'exit');
    ff.stdin.end();
    const [status] = await done;
    if (status !== 0) throw Error('image encode ' + status);
  }
}
async function main() {
  const old = process.argv[2];
  if (!old) throw Error('Specify a directory containing the old game.');
  const current = path.resolve(__dirname, '../..');
  const browser = await chromium.launch({
    channel: 'chromium',
    headless: true,
    args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
  });
  try {
    for (const [name, where] of [
      ['before', old],
      ['after', current],
    ]) {
      // A retake can reuse the original intact reference pass.
      if (!preview && name === 'before' && process.env.REUSE_BEFORE === '1') {
        fs.accessSync(file('before.mp4'), fs.constants.R_OK);
        continue;
      }
      const page = await browser.newPage({ viewport: { width: 960, height: 960 } });
      await capture(page, name, where);
      await page.close();
    }
  } finally {
    await browser.close();
  }
  if (preview) return;
  const raw = fs.readFileSync(path.join(current, 'assets/music.js'), 'utf8');
  const bank = JSON.parse(raw.split('window.valleyMusic=')[1].trim().replace(/;$/, ''));
  fs.writeFileSync(file('travel.mp3'), Buffer.from(bank.meadow[1], 'base64'));
  const duration = clips.reduce((a, b) => a + b[2], 0).toFixed(2);
  if (valley) {
    const soundtrack = spawnSync(
      process.env.PYTHON || 'python3',
      ['-B', path.join(__dirname, ground ? 'ground_mix.py' : 'valley_mix.py'), dir, JSON.stringify(clips)],
      { stdio: 'inherit' }
    );
    if (soundtrack.status) throw Error('film mix failed');
  }
  const result = spawnSync(
    'ffmpeg',
    [
      ...flags,
      '-threads',
      '1',
      '-i',
      file('before.mp4'),
      '-threads',
      '1',
      '-i',
      file('after.mp4'),
      '-i',
      file(valley ? 'cast.wav' : 'travel.mp3'),
      '-filter_complex_threads',
      '2',
      '-filter_complex',
      '[0:v][1:v]hstack=inputs=2,format=yuv420p[v]',
      '-map',
      '[v]',
      '-map',
      '2:a',
      '-t',
      duration,
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-threads',
      '2',
      '-maxrate',
      '9190k',
      '-bufsize',
      '11200k',
      '-crf',
      '17',
      '-pix_fmt',
      'yuv420p',
      '-g',
      '120',
      '-colorspace',
      'bt709',
      '-color_trc',
      'bt709',
      '-color_primaries',
      'bt709',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-af',
      'afade=t=in:d=0.3,afade=t=out:st=' + (Number(duration) - 0.94) + ':d=0.94',
      '-metadata',
      ground
        ? 'title=Корованы · Земля под ногами'
        : valley
          ? 'title=Корованы · Жители долины'
          : 'title=Корованы · Движение и рельеф',
      '-movflags',
      '+faststart',
      file(ground ? 'ground.mp4' : valley ? 'valley.mp4' : 'comparison.mp4'),
    ],
    { stdio: 'inherit' }
  );
  if (result.status) throw Error('side by side encode ' + result.status);
}
main().catch((error) => {
  console.error(error);
  process.exit(1);
});
