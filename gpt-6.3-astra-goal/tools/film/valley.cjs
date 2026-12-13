// A matched pass for the road, cast and seasonal update. Re-use the
// original 48 kHz buffers in both versions, including the original meter.
const clips = [
  ['Ива', 'Травница Серебролесья', 5.2, 'iva'],
  ['Ратмир', 'Командир Дворца Солнца', 4.9, 'ratmir'],
  ['Брон', 'Кузнец Чёрного форта', 4.9, 'bron'],
  ['Лавр', 'Сыровар Вольного торга', 5, 'lavr'],
  ['Отряд', 'Спуск из Чёрного форта', 4.2],
  ['Чёрный форт', 'Восточная стена', 3.6],
  ['Мельница', 'Вид с дороги', 3.4],
  ['За поводья', 'Поворот на мокрой дороге', 4.1],
  ['Переправа', 'Центральный мост', 3.6],
  ['Костёр', 'Выйти из огня и перекатиться', 3.6],
  ['В воде', 'Два нажатия пробела', 3.5],
];
async function setup(page, isNew) {
  await page.evaluate(
    async ([list, after]) => {
      const dry = new OfflineAudioContext(1, 48000, 48000),
        files = {};
      for (const [, , , name] of list) {
        if (!name) continue;
        const bytes = Uint8Array.from(atob(window.lines[name][3]), (v) => v.charCodeAt(0));
        files[name] = await dry.decodeAudioData(bytes.buffer);
      }
      await document.fonts.ready;
      await document.fonts.load('700 46px Royal', 'Серебролесье');
      await document.fonts.load('500 25px Golos', 'Отряд');
      const film = canvas(960, 1080),
        ctx = film.getContext('2d');
      ui.audio.on = false;
      budget.automatic = false;
      let rec, voice, unit;
      const sight = (eye, mark, fov) => {
        camera.clearViewOffset();
        camera.position.set(...eye);
        camera.lookAt(...mark);
        camera.fov = fov;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        world.dome.position.copy(camera.position);
        world.grove.update(camera.position, game.p);
        world.stones.update();
        detailStreets(world);
      };
      const dt = 1 / 60;
      const tick = () => {
        clock += dt;
        game.tick(dt);
      };
      const place = (x, z, yaw, hour = 13.61, rain = 0) => {
        const g = game,
          s = g.s,
          p = g.p;
        Object.assign(p, { x, z, yaw, lift: 0, vy: 0 });
        Object.assign(s.weather, {
          hour,
          rain,
          wind: 0.43,
          cloud: rain ? 0.81 : 0.1,
          left: 394,
          thunder: 70,
          season: rain ? 2 : 0,
          wet: rain,
        });
        s.yaw = yaw;
        s.pitch = 0.091;
        g.place(0);
        g.updateCamera(0);
        g.placeHerds();
        world.update(g.p, s.time);
        g.findPrompt();
      };
      function empty() {
        rizzi.root.visible = false;
        game.actors.get(game.p).contact.visible = false;
      }
      window.pickLane = (i) => {
        clock = 10.27;
        ui.start(i === 4 ? 2 : 3);
        ui.audio.stopSpeech();
        ui.keys = {};
        const g = game,
          p = g.p,
          s = g.s;
        s.time = 20.746;
        s.raid = s.nextEvent = g.tales.nestTimer = 99999;
        for (const n of s.entities)
          if (g.hostile(n)) {
            n.hp = 0;
            n.dead = 96;
          }
        if (i < 4) {
          const q = g.people.local(i);
          place(q.x + 0.264, q.z + 2.093, Math.PI + 0.077, 10.764);
          g.people.meet(q);
          ui.audio.stopSpeech();
          const a = ui.conversation.actor;
          const id = list[i][3],
            buffer = files[id];
          const signal = buffer.getChannelData(0);
          const ctx = { currentTime: 0 };
          voice = Object.assign(Object.create(ui.audio), {
            lineCode: id,
            playing: { buffer },
            started: 0.171,
            ctx,
            levelBuffer: new Float32Array(1024),
            voiceMeter: {
              getFloatTimeDomainData(v) {
                const start = floor((ctx.currentTime - voice.started) * buffer.sampleRate) - v.length;
                for (let k = 0; k < v.length; k++) v[k] = signal[start + k] || 0;
              },
            },
          });
          rec = { a, q };
        } else if (i === 4) {
          place(48, 26.28, PI, 10.737);
          const squad = g.fighters;
          // Start each companion at its assigned place in the formation.
          // The measured knight and Rizzi start facing the same way.
          for (const n of squad) {
            Object.assign(n, { x: p.x + sin(n.id * 2.4) * 2.41, z: p.z + cos(n.id * 2.4) * 2.41, yaw: PI });
            const a = g.actors.get(n);
            a.path = [];
            a.retry = 0;
          }
          unit = squad[0];
          s.order = { mode: 'follow', x: p.x, z: p.z, target: 1 };
          ui.keys = { KeyW: true };
          for (let k = 0; k < 87; k++) tick();
        } else if (i === 5 || i === 6) {
          place(78, 57, -1.617, 14.71);
        } else if (i === 7) {
          const h = g.caravans.live[0];
          g.caravans.hijack(h, h);
          Object.assign(h, { x: 18, z: 26.617, yaw: 0.5 * PI, speed: 0, lift: 0 });
          lineUp(h, true);
          g.seatChange = null;
          g.s.time = 21;
          place(h.x, h.z, h.yaw, 14.718, 0.91);
          ui.keys = { KeyW: true };
        } else if (i === 8) {
          place(-0.062, 8.885, PI, 10.341);
          ui.keys = { KeyW: true };
        } else if (i === 9) {
          const q = g.tales.fires[0];
          place(q.x, q.z + 0.267, 0, 17.978);
          ui.keys = {};
        } else {
          place(18, riverZ(18), -0.12, 11.937);
          for (let j = 0; j < 39; j++) tick();
        }
      };
      window.compareFrame = (i, j, total, take) => {
        const g = game,
          s = g.s,
          p = g.p;
        const t = j / 60,
          u = smooth(0, 1, j / total);
        let detail = list[i][1];
        if (i < 4) {
          clock += dt;
          const real = ui.audio;
          voice.ctx.currentTime = t;
          ui.audio = voice;
          ui.conversation.update(dt);
          ui.audio = real;
          const { a } = rec;
          const pos = a.root.position,
            angle = a.root.rotation.y - 0.216 + 0.184 * u;
          const y = pos.y + a.root.scale.y * (castRig[a.rig.asset.key][2] + 0.037);
          const d = 1.527 - u * 0.111;
          sight(
            [pos.x + d * sin(angle), y + 0.077, pos.z + d * cos(angle)],
            [pos.x, y, pos.z],
            i >= 2 ? 31.7 : 29.8
          );
        } else {
          if (i === 7) {
            if (j === 64) ui.keys.KeyA = true;
            if (j === 96) {
              rec = { released: g.mount.yaw };
              delete ui.keys.KeyA;
            }
            if (j === 159) ui.keys = {};
          }
          if (i === 9) {
            if (j === 86) ui.keys.KeyW = true;
            if (j === 104) {
              ui.keys = {};
              g.roll();
            }
            detail = 'Здоровье   ' + Math.ceil(p.health) + ' / ' + p.maxHp;
          }
          if (i === 10 && (j === 47 || j === 54)) g.jump();
          tick();
          if (!take) return;
          const y = surface(p.x, p.z);
          if (i === 4) {
            const n = unit,
              h = surface(n.x, n.z);
            const a = 1.859 + 0.117 * u;
            sight([n.x + 3.848 * sin(a), h + 1.398, n.z + 3.848 * cos(a)], [n.x, h + 0.923, n.z], 36.21);
          }
          if (i === 5) {
            empty();
            sight([85.679, 21.638 + u * 4.638, 64.3 + 1.288 * u], [68.587, 18.195, 60.6], 41);
          }
          if (i === 6) {
            empty();
            sight([76.323 - u * 3.576, 18.483, 28.41 - u * 3.74], [66.738, 21.923, 51.714], 52);
          }
          if (i === 7) {
            sight([p.x + 5.11, y + 8.237, p.z + 2.441], [p.x - 0.92, y + 1.16, p.z - 0.284], 46.7);
            detail =
              (j < 96
                ? j < 64
                  ? 'Разгон'
                  : 'Поворот — удерживаем A'
                : 'После отпускания A  +' + Math.round((abs(g.mount.yaw - rec.released) * 180) / PI) + '°') +
              '   ·   ' +
              Math.round(abs(g.mount.speed) * 3.6) +
              ' км/ч';
          }
          if (i === 8)
            sight([p.x + 3.26 - u * 5.41, y + 2.472, p.z + 4.049], [p.x, y + 1.078, p.z - 0.613], 49);
          if (i === 9) {
            const a = g.tales.fires[0];
            const w = smooth(1.23, 2.57, t);
            sight(
              [a.x - 4.748 - w * 0.8, a.y + 2.156, a.z + 3.141 + w * 1.41],
              [a.x, a.y + 0.942, a.z + 0.46 + 2.03 * w],
              46.5
            );
          }
          if (i === 10) sight([p.x + 4.317, y + 2.875, p.z - 3.296], [p.x, y + 1.931, p.z], 39.4);
        }
        if (!take) return;
        drawScene();
        ctx.fillStyle = '#131719';
        ctx.fillRect(0, 0, 960, 1080);
        ctx.drawImage($('scene'), 0, 0, 960, 960);
        const mist = ctx.createLinearGradient(0, 0, 0, 171);
        mist.addColorStop(0, 'rgba(8,14,15,.83)');
        mist.addColorStop(1, 'rgba(8,14,15,0)');
        ctx.fillStyle = mist;
        ctx.fillRect(0, 0, 960, 172);
        ctx.textBaseline = 'middle';
        ctx.fillStyle = after ? '#ffdf9f' : '#e0d8c7';
        ctx.textAlign = 'left';
        ctx.font = '700 29px Golos';
        ctx.letterSpacing = '4px';
        ctx.fillText(after ? 'СЕЙЧАС' : 'ДО ПРАВОК', 45, 54);
        ctx.letterSpacing = '0px';
        ctx.fillStyle = '#ffe6b7';
        ctx.font = '700 48px Royal';
        ctx.fillText(list[i][0], 46, 1013);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#d0cbbd';
        ctx.font = '500 24px Golos';
        ctx.fillText(detail, 921, 1017);
        ctx.fillStyle = '#ba8d4e';
        ctx.fillRect(after ? 0 : 958, 0, 2, 1080);
        ctx.fillRect(0, 958, (960 * j) / total, 3);
        return film.toDataURL('image/jpeg', 0.964).split(',')[1];
      };
    },
    [clips, isNew]
  );
}
module.exports = { clips, setup };
