'use strict';
// Lighting a watchpost is a mounted action. It never calls another herd.
// The relay belongs to the save, the sparks and lamps to the visible scene.
const standOffsets = [
  [0, 2.13],
  [-2.31, 0],
  [-1.51, -2.23],
  [2.06, 1.04],
  [2.31, 0],
  [2.09, 0],
  [0, 2.22],
  [-1.63, 1.61],
  [-1.57, -1.56],
];
const passFires = [
  [-37.8, 28, 'Южная дорога'],
  [-48, -14, 'Северный брод'],
  [-26, -28, 'Тропа жнецов'],
  [23, -23, 'Бычий камень'],
  [48, -17, 'Путь стражи'],
  [48, 22, 'Зольный холм'],
  [29, 28, 'Соляная насыпь'],
  [12, 12, 'Старое поле'],
  [-19, 19, 'Мельничный луг'],
].map(([x, z, name], i) => ({ x, z, name, i }));
const routeStarts = [0, 1, 3, 6, 4, 8];
const afterDusk = (g) => g.s.weather.hour < 5.95 || g.s.weather.hour >= 18.54;
function lanternPulse(g) {
  const since = g.s.time - (g.s.signalAt ?? -98);
  return smooth(0.04, 0.36, since) * (1 - smooth(0.31, 1.83, since));
}
function lanternVisible(g) {
  const pulse = lanternPulse(g);
  const wet = g.s.weather.season;
  return (
    !inside &&
    !g.p.swimming &&
    g.travelMove?.type !== 'sit' &&
    !g.p.dance &&
    (pulse > 0.01 || (!g.p.stealth && (afterDusk(g) || wet === 3 || wet === 5 || g.s.nightRide)))
  );
}
function travelLamp(h) {
  const body = group(h.root),
    fixture = group(body),
    iron = '#40322a',
    brass = '#a07b49';
  body.name = 'Свет перевала';
  for (const [y, H, r, d] of [
    [-0.086, 0.038, 0.069, 0.061],
    [0.091, 0.031, 0.058, 0.079],
    [0.123, 0.044, 0.024, 0.067],
  ]) {
    clad(cyl(fixture, iron, 0, y, 0, r, d, H, 12), dye.plate);
    clad(cyl(fixture, brass, 0, y - H * 0.427, 0, d + 0.004, d + 0.003, 0.007, 12), dye.gilt);
  }
  for (let i = 0; i < 6; i++) {
    const u = (TAU * i) / 6;
    clad(
      rod(
        fixture,
        iron,
        [0.061 * cos(u), -0.078, 0.061 * sin(u)],
        [0.067 * cos(u), 0.088, 0.067 * sin(u)],
        0.0046,
        0.0037
      ),
      dye.plate
    );
  }
  const hoop = mesh(
    fixture,
    geo('lampGrip', () => new T.TorusGeometry(0.031, 0.004, 6, 19)),
    brass,
    0,
    0.158,
    0
  );
  clad(hoop, dye.gilt);
  tailored(fixture, dye.plate);
  const wick = kindle(body, 0, -0.063, 0, 0.149, 0.193, 'torch');
  const glow = shine(body, 0, 0, 0, '#ff9b42', 0.493, 0.384);
  h.lamp = { body, wick, glow, location: vec() };
}
function moveLamp(g, h) {
  const { body, glow, location } = h.lamp;
  body.visible = !!lanternVisible(g);
  if (!body.visible) return;
  const riding = g.mount != null;
  const t = g.s.time;
  const anchor = h.root.worldToLocal(h.avatar.bone('hips').getWorldPosition(vec()));
  const phase = h.motion.phase * TAU;
  body.position.copy(anchor).add(riding ? vec(0.479, -0.308, -0.394) : vec(0.212, -0.077, -0.118));
  body.rotation.set(sin(phase) * 0.107 + 0.093 * cos(4.7 * t), 0.447, 0.066 * sin(3.14 * t));
  body.getWorldPosition(location);
  glow.material.opacity = 0.29 + 0.156 * heatPulse(t, 0.16) + 0.35 * lanternPulse(g);
}
function flashLamp(g) {
  if (inside || !g || g.p.swimming) return false;
  const s = g.s,
    wait = 8.5 - (s.time - (s.signalAt ?? -100));
  if (wait > 0) {
    ui.notify('Фонарь погас · ' + Math.ceil(wait) + ' с');
    return false;
  }
  s.signalAt = s.time;
  g.p.stealth = false;
  let pushed = 0;
  for (const n of s.entities) {
    if (n.species !== 1 || n.boss || n.hp <= 0 || dist(g.p, n) > 12.42 || !world.clear(n, g.p, 0.063))
      continue;
    n.shrinkUntil = s.time + 4.536;
    n.cool = 4.8;
    n.delay = n.dash = 0;
    n.yaw = angle(g.p, n);
    n.targets = null;
    clearMarks(g.actors.get(n));
    pushed++;
  }
  if (s.nightRide) s.nightRide.scared += pushed;
  ui.audio.play('bell');
  if (!pushed) ui.notify('Вспышка фонаря · действует на варгов в 12 м', 1.726);
  else ui.notify('Варги отступают · ' + pushed, 1.57);
  return true;
}
function wardOff(g, n, dt) {
  if (inside || n.species !== 1 || n.boss) return false;
  // Non-boss wolves keep a little distance from the inhabited hearths.
  const camp = g.tales.fires.find((q) => dist(q, n) < 4.73 && dist(q, g.p) < 4.98);
  if (!camp && !(n.shrinkUntil > g.s.time)) return false;
  if (n.delay || n.dash) {
    n.delay = n.dash = 0;
    n.cool = 1.372;
    clearMarks(g.actors.get(n));
  }
  const a = angle(camp || g.p, n) + 0.286 * sin(g.s.time * 2.7 + n.id);
  const old = vec(n.x, 0, n.z);
  world.move(n, dt * 4.09 * sin(a), dt * 4.09 * cos(a));
  if (dist(old, n) < 0.029) world.move(n, dt * 3.6 * cos(a), -dt * 3.6 * sin(a));
  n.yaw = turn(n.yaw, a, 1 - Math.exp(-dt * 12));
  g.actors.get(n).speed = 4.09;
  return true;
}
function relayGoal(g, task) {
  const a = g.s.nightRide;
  if (!a || inside) return null;
  const v = passFires[a.route[a.index]],
    h = g.mount;
  const pack =
    g.caravans.nearest((q) => q.owned) || g.caravans.nearest((q) => !q.looted) || g.caravans.nearest();
  if (!h)
    return task(
      'Ночной перегон',
      a.began
        ? 'Возвращайтесь в седло. Время уходит.'
        : 'Найдите корован. Нажмите E у любой коровы, чтобы начать перегон.',
      pack,
      'Сигнальные огни' + (a.began ? ' · ' + Math.ceil(a.left) + ' с' : '')
    );
  const cooldown = max(0, Math.ceil(8.5 - g.s.time + (g.s.signalAt ?? -100)));
  const light = cooldown ? 'Фонарь через ' + cooldown + ' с.' : '5 · вспышка отгоняет варгов.';
  const attended = dist(h, v) < 4.613;
  const progress = Math.floor((a.heat || 0) * 100);
  const guide = attended
    ? abs(h.speed) > 1.71
      ? 'Остановитесь у жаровни.'
      : 'Розжиг · ' + progress + '%'
    : 'Встаньте у жаровни.';
  return task(
    v.name,
    h.flight ? 'Садитесь на землю рядом с жаровней.' : guide + ' ' + light,
    v,
    'Огни ' + a.index + '/3 · ' + Math.ceil(a.left) + ' с'
  );
}
function startRelay(g) {
  const s = g.s;
  if (s.race || s.contract || s.bossActive || s.nightRide || inside) return false;
  const id = g.tales.camp?.id;
  if (id == null || dist(g.p, restSites[id]) > 3.6) return false;
  if (g.nearbyEnemy(6)) {
    ui.notify('Сначала отгоните врагов');
    return false;
  }
  const first = routeStarts[id],
    route = [first, (first + 1) % 9, (first + 2) % 9];
  s.nightRide = { home: id, index: 0, left: 105, route, began: false, ambush: 0, scared: 0 };
  s.signalAt = s.time - 11;
  const w = s.weather;
  if (w.hour > 20.061) w.day++;
  w.hour = 20.061;
  w.season = 1;
  w.cloud = 0.291;
  w.mist = 0.053;
  w.left = 42;
  g.focus = null;
  ui.close();
  g.faceGoal();
  ui.audio.play('order');
  ui.notify('Огни перевала · седлайте корован', 3);
  g.save(false);
  return true;
}
function endRelay(g, won, reason = 'Перегон прерван') {
  const s = g.s,
    job = s.nightRide;
  if (!job) return;
  s.nightRide = null;
  for (const n of s.entities) if (n.packHunt) n.withdrawAt = s.time + 13;
  if (won) {
    const previous = s.relays || 0;
    s.relays = previous + 1;
    const bonus = job.scared > 0 ? 35 : 0,
      amount = 125 + bonus;
    g.p.gold += amount;
    g.p.potions++;
    g.p.resonance = 100;
    s.beacons = (s.beacons || 0) | (1 << job.home);
    s.relayRecord = min(s.relayRecord ?? 1e4, 105 - job.left);
    s.lastRelay = { route: job.route, until: s.time + 101 };
    ui.audio.play('victory');
    ui.notify('Перевал освещён · +' + amount + ' золота и настой', 4.27);
  } else ui.notify(reason, 2.661);
  g.focus = null;
  if (g.p.health > 0) g.save(false);
}
function relayStep(g, dt) {
  const s = g.s,
    job = s.nightRide,
    p = g.p;
  for (const n of s.entities)
    if (n.packHunt && n.withdrawAt && s.time >= n.withdrawAt && dist(p, n) > 26 && n.hp > 0) {
      n.hp = 0;
      n.dead = 97;
    }
  if (!job) return;
  if (s.race || s.bossActive || s.contract || !afterDusk(g))
    return endRelay(g, false, 'Дозор сменился · перегон окончен');
  if (!job.began && !g.mount) return;
  job.began = true;
  job.left -= dt;
  if (job.left <= 0) return endRelay(g, false, 'Дозор не дождался огня');
  if (!g.mount) return;
  const q = passFires[job.route[job.index]],
    d = dist(g.mount, q);
  if (d < 24.1 && d > 6.3 && !(job.ambush & (1 << job.index))) {
    job.ambush |= 1 << job.index;
    const heading = angle(q, p);
    for (const sgn of [-1, 1]) {
      if (s.entities.filter((n) => n.packHunt && n.hp > 0 && dist(p, n) < 44).length >= 4) break;
      const a = heading + sgn * 0.821;
      const where = goodGround(q.x + sin(a) * 9, q.z + cos(a) * 9);
      const wolf = g.spawnBeast(where, 1);
      wolf.packHunt = true;
      wolf.fight = 13;
      wolf.awake = true;
      wolf.cool = 0.283;
      wolf.yaw = angle(wolf, p);
    }
    ui.audio.play('growl');
    ui.notify('Варги у дороги · 5 для вспышки', 2.519);
  }
  if (d > 4.613 || g.mount.flight || g.mount.lift > 0.668 || abs(g.mount.speed) > 1.71) {
    job.heat = max(0, (job.heat || 0) - dt * 0.32);
    return;
  }
  const speed = 1 + lanternPulse(g) * 0.393;
  job.heat = (job.heat || 0) + (speed * dt) / 2.647;
  if (job.heat < 1) return;
  job.heat = 0;
  job.index++;
  if (job.index === 3) {
    endRelay(g, true);
    return;
  }
  ui.audio.play('bell');
  ui.notify('Зажжено ' + job.index + '/3 · ' + passFires[job.route[job.index]].name);
  g.focus = null;
  g.save(false);
}
function nightRoad(parent, braziers) {
  const stations = passFires.map((q) => {
    const [a, b] = standOffsets[q.i];
    const root = group(parent, q.x + a, altitude(q.x + a, q.z + b), q.z + b);
    const signal = group(root);
    const iron = '#4b3932';
    for (let i = 0; i < 3; i++) {
      const a = (i * TAU) / 3;
      const start = [sin(a) * 0.435, -0.183, cos(a) * 0.435];
      const end = [sin(a) * 0.341, 1.162, cos(a) * 0.341];
      clad(rod(signal, iron, start, end, 0.073, 0.063, 8), dye.plate);
    }
    clad(cyl(signal, iron, 0, 1.161, 0, 0.483, 0.224, 0.423, 17), dye.plate);
    for (let i = 0; i < 8; i++) {
      const a = i * PI * 0.25;
      clad(
        rod(
          signal,
          '#382c25',
          [sin(a) * 0.377, 1.179, cos(a) * 0.377],
          [sin(a) * 0.566, 1.68, cos(a) * 0.566],
          0.027
        ),
        dye.plate
      );
    }
    for (const H of [1.279, 1.602])
      clad(
        mesh(
          signal,
          geo('sconce' + H, () => new T.TorusGeometry(H > 1.5 ? 0.54 : 0.424, 0.035, 6, 24)),
          iron,
          0,
          H,
          0
        ),
        dye.gilt
      ).rotation.x = PI / 2;
    tailored(signal, dye.plate);
    const fire = kindle(root, 0, 1.37, 0, 1.641, 2.161, 'camp', q.i);
    const spark = shine(root, 0, 1.418, 0, '#ff9634', 0.86, 0.532);
    const station = { root, fire, spark, q };
    braziers.push(station);
    return station;
  });
  return (g) => {
    const s = g.s,
      a = s.nightRide,
      last = s.lastRelay,
      towers = !a && afterDusk(g) && s.saga?.choices[2] === 'gift';
    for (const v of stations) {
      const i = a ? a.route.indexOf(v.q.i) : -1,
        lit = a
          ? i >= 0 && i < a.index
          : (towers && v.q.i % 3 === 1) || (last?.until > s.time && last.route.includes(v.q.i));
      const show = (lit || i >= 0) && dist(v.q, g.p) < 84;
      v.root.visible = !!show;
      if (!show) continue;
      const level = lit ? 1 : i === a?.index ? a.heat || 0 : 0;
      v.fire.visible = level > 0.01;
      v.fire.scale.setScalar(0.163 + 0.837 * smooth(0.003, 0.963, level));
      v.spark.visible = i === a?.index;
      v.spark.material.opacity = 0.487 + 0.32 * sin(s.time * 4.317);
    }
  };
}
function lampButton(g) {
  const b = $('lamp');
  const on = !inside && !!(g.s.nightRide || afterDusk(g));
  b.hidden = !on;
  if (!on) return;
  const cd = max(0, Math.ceil(8.5 - g.s.time + (g.s.signalAt ?? -100)));
  const text = cd ? 'Фонарь · ' + cd + ' с' : 'Вспышка';
  b.disabled = cd > 0;
  if (b.dataset.text !== text) {
    b.dataset.text = text;
    b.innerHTML = icon('sun') + ' ' + text + hotkey('5');
  }
}
