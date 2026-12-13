// Two isolated playbacks of the same impacts and camera tracks. The
// simulation places and skins every figure. No forced root after contact.
const clips = [
  ['На подъёме', 'Дворцовая стража', 3.5],
  ['На спуске', 'Чёрный форт', 3.5],
  ['При свете дня', 'Сталь и лён', 2.5],
  ['Матёрый варг', 'Передние и задние лапы', 3],
  ['Рогатый изгнанник', 'Перекат через плечо', 3.5],
  ['Пепельный змей', 'Сложенные крылья', 3.5],
  ['Каменные чаши', 'Посадка Углекрыла', 4],
  ['Звон в пепле', 'Углекрыл повержен', 11.5],
];
async function setup(page, after) {
  await page.evaluate(
    async ([chapters, current]) => {
      await document.fonts.ready;
      await document.fonts.load('700 46px Royal', 'Чёрный форт');
      await document.fonts.load('500 25px Golos', 'Дворцовая стража');
      const screen = canvas(960, 1080),
        c = screen.getContext('2d');
      let q;
      const dt = 1 / 60;
      const frame = (eye, target, fov) => {
        camera.clearViewOffset();
        camera.position.set(...eye);
        camera.lookAt(...target);
        camera.fov = fov;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        world.dome.position.copy(camera.position);
        world.grove.update(camera.position, game.p);
        world.stones.update();
        detailStreets(world);
      };
      ui.audio.on = false;
      budget.automatic = false;
      window.pickLane = (i) => {
        clock = 31.31;
        if (i >= 6) ui.start(3, practiceState());
        else ui.start(2);
        ui.audio.stopSpeech();
        ui.keys = {};
        ui.screen = '';
        const g = game,
          p = g.p,
          s = g.s;
        s.raid = s.nextEvent = g.tales.nestTimer = 1e6;
        Object.assign(s.weather, {
          wind: 0.512,
          cloud: 0.13,
          hour: i >= 6 ? 15.866 : 11.82,
          season: 0,
          rain: 0,
          wet: 0.073,
          thunder: 58,
          left: 900,
        });
        let x = 48,
          z = i === 2 ? 28.56 : 20.29;
        let yaw = [0, PI, PI, -0.33, 0.39, 0.46][i] || 0;
        let n;
        if (i >= 6) {
          const turn = i === 6 ? 0.262 : -0.32;
          x = 10.158 * sin(turn);
          z = 69 + 10.158 * cos(turn);
          n = g.hunt.n;
          Object.assign(n, {
            x,
            z,
            yaw: turn + PI,
            hp: i === 6 ? 739 : 1,
            ward: 0,
            fury: i === 7,
            age: 25,
            mode: 'down',
            lift: 0,
            clock: 0.764,
            grounds: 2,
          });
          if (i === 6) {
            Object.assign(n, {
              x: 15.55 * sin(turn),
              z: 69 + 15.55 * cos(turn),
              targetX: x,
              targetZ: z,
              lift: 6.47,
            });
            g.hunt.start('fall');
          }
          q = { x, z, turn, n, p, g, y: surface(x, z) };
        } else {
          Object.assign(p, { x: x + 2.263, z: z + 0.862, yaw });
          s.yaw = yaw;
          s.pitch = 0.093;
          if (i < 3) {
            if (i !== 1 && s.next % 3 === 2) s.next++;
            n = g.spawn({ x, z }, i === 1 ? 2 : 1, 'garrison');
          } else n = g.spawnBeast({ x, z }, [1, 3, 2][i - 3]);
          n.id = i === 3 ? 36 : 31 + i;
          Object.assign(n, { x, z, yaw, hp: 100, ward: 0, lift: 0, delay: 0 });
          q = { x, z, yaw, n, p, g, y: surface(x, z) };
        }
        g.place(0);
        g.placeHerds();
        g.updateCamera(0);
        world.update(p, s.time);
      };
      window.compareFrame = (i, j, frames, draw) => {
        const { x, z, y, yaw, n, p, g, turn } = q;
        const t = j * dt,
          s = g.s,
          u = smooth(0, 1, j / frames);
        clock += dt;
        s.time += dt;
        if (i === 6 || i === 7) {
          if (i === 7 && j === 34) g.damage(n, 137, true, p, 'hit');
          g.hunt.tick(dt);
          if (ui.screen === 'victory') ui.close();
        } else if (i !== 2) {
          if (j === 39) g.damage(n, 905, false, { x: x - 1.7 * sin(yaw), z: z - 1.7 * cos(yaw) }, 'hit');
          if (n.dead) n.dead += dt;
        }
        const a = g.actors.get(n);
        a.hurt = max(0, a.hurt - dt);
        g.particles(dt);
        g.place(dt);
        for (const [v, other] of g.actors) if (v !== n) other.root.visible = other.contact.visible = false;
        for (const A of g.people.actors) A.root.visible = A.contact.visible = false;
        if (!draw) return;
        world.update(p, s.time);
        if (i < 6) {
          const scale = [1, 1.16, 1, 1.11, 1.546, 1.267][i];
          const phi = i === 2 ? 2.468 + 0.891 * u : (i === 1 ? 1.753 : i === 5 ? 0.944 : 1.397) + 0.313 * u;
          const span = scale * (i === 2 ? 2.276 - 0.793 * u : i === 5 ? 4.574 : 3.886 - 0.257 * u);
          const collapse = i === 2 ? 0 : smooth(0.767, 1.695, t);
          let level = i === 2 ? 1.023 + 0.164 * u : mix(i === 3 ? 0.694 : 0.919, 0.416, collapse) * scale;
          if (i === 5) level += 0.128;
          if (i === 1) level -= 0.387 * collapse;
          if (i === 4) level -= 0.21 * collapse;
          const lift = i === 2 ? 0.167 : (0.343 + 0.706 * collapse) * scale;
          frame(
            [x + span * sin(phi), y + level + lift, z + span * cos(phi)],
            [x, y + level, z + (i === 1 ? -1.073 : i === 3 ? -0.052 : i === 4 ? -0.776 : 0.31) * collapse],
            i === 2 ? 39.4 : 41.7
          );
        } else if (i === 6) {
          frame(
            [x + 10.19 - u * 0.628, y + 3.471 - u * 0.566, z + 5.831],
            [x, y + 1.752 + 0.924 * (1 - smooth(0, 1.13, t)), z + 2.961],
            52.8
          );
        } else {
          const a = turn + PI + 1.094 - 0.443 * u;
          frame(
            [x + 10.883 * sin(a), y + 3.29 + 1.47 * u, z + 10.883 * cos(a)],
            [x + sin(turn) * 1.644, y + 2.13, z + cos(turn) * 1.644],
            51
          );
        }
        drawScene();
        c.fillStyle = '#101513';
        c.fillRect(0, 0, 960, 1080);
        c.drawImage($('scene'), 0, 0, 960, 960);
        const mist = c.createLinearGradient(0, 0, 0, 181);
        mist.addColorStop(0, 'rgba(4,9,12,.83)');
        mist.addColorStop(1, 'rgba(4,9,12,0)');
        c.fillStyle = mist;
        c.fillRect(0, 0, 960, 181);
        c.textBaseline = 'middle';
        c.textAlign = 'left';
        c.fillStyle = current ? '#ffe1a2' : '#e2ded1';
        c.font = '700 29px Golos';
        c.letterSpacing = '4px';
        c.fillText(current ? 'СЕЙЧАС' : 'ДО ПРАВОК', 43, 55);
        c.letterSpacing = '0px';
        c.fillStyle = '#ffebba';
        c.font = '700 46px Royal';
        c.fillText(chapters[i][0], 43, 1015);
        c.fillStyle = '#d0cec1';
        c.textAlign = 'right';
        c.font = '500 24px Golos';
        c.fillText(chapters[i][1], 916, 1018);
        c.fillStyle = '#c79d62';
        c.fillRect(current ? 0 : 958, 0, 2, 1080);
        c.fillRect(0, 958, (960 * j) / frames, 3);
        return screen.toDataURL('image/jpeg', 0.968).split(',')[1];
      };
    },
    [clips, after]
  );
}
module.exports = { clips, setup };
