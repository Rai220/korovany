'use strict';
// Every herd retains its own call and cooldown during travel, trade and reload.
// The permanent tag belongs to the herd, even if the player swaps its leader.
const calls = [
  ['Попутный ветер', 'wind', '#64ffe0', 'На 7 секунд скорость выше на треть. Галоп не утомляет стадо.'],
  ['Сырный щит', 'shield', '#ffdf76', 'Три пластины на седле примут три удара за 18 секунд.'],
  ['Стужа', 'moon', '#99e8ff', 'Сковывает холодом врагов в радиусе 12 м. Щит Бурана не пропускает холод.'],
  [
    'Живая роса',
    'heart',
    '#ff8985',
    'Возвращает Риззи и ближайшим союзникам 55 здоровья, останавливает кровь.',
  ],
  [
    'Нюх на травы',
    'herb',
    '#a8ff5d',
    'Собирает до пяти зорянок в радиусе 18 м. Если трав нет, указывает дорогу к ним.',
  ],
  ['Громовой хор', 'rain', '#aeafff', 'Призывает грозу и бьёт молнией до трёх ближайших противников.'],
  ['Смоляной след', 'paw', '#c38b5b', 'На 9 секунд липкий след смолы задерживает преследователей.'],
  [
    'Ясли',
    'herd',
    '#ffceb0',
    'Сзывает до трёх потерянных телят в радиусе 26 м. Если малышей нет, отмечает ближайшего.',
  ],
  ['Рассвет', 'sun', '#ffe992', 'Рассеивает дождь и туман, будит утро и полностью восполняет звон.'],
  [
    'Восходящий поток',
    'wing',
    '#bbf5ff',
    'Взлетает с любого луга даже без солнечной капли. В небе возвращает силы.',
  ],
  [
    'Железные рога',
    'shield',
    '#e1ff8c',
    'Сразу начинает таран. На 10 секунд удваивает силу ударов и ускоряет повторный таран.',
  ],
  [
    'Печать старосты',
    'coin',
    '#ffccfa',
    'В течение 45 секунд каждый корован, проданный вместе со Сметаной, приносит ещё 50 золотых.',
  ],
].map(([name, icon, tint, tip], id) => ({ id, name, icon, tint, tip }));
function giftLive(g, id) {
  const h = g.mount;
  return h?.id === id && h.charm?.until > g.s.time;
}
function callStatus(g, h) {
  const t = g.s.time,
    call = calls[h.id],
    a = h.charm;
  const wait = Math.ceil((a?.ready || 0) - t),
    active = Math.ceil((a?.until || 0) - t);
  const desc =
    active > 0
      ? (h.id === 1 ? 'Щит × ' + a.blocks : call.name) + ' · ' + active + ' с'
      : wait > 0
        ? 'Отдых · ' + wait + ' с'
        : call.name;
  return { call, desc, ready: wait <= 0, active: active > 0 };
}
function callButton(g, h) {
  const { call, desc, ready, active } = callStatus(g, h);
  return (
    '<button data-gift title="' +
    call.tip +
    '" class="' +
    (ready ? 'charged' : active ? 'singing' : '') +
    '">' +
    hotkey('V') +
    icon(call.icon) +
    desc +
    '</button>'
  );
}
function pulseGift(g, q, tint, r = 2.2) {
  const m = ringMesh(r, 0.094, TAU, tint, 0.811);
  m.position.set(q.x, walkingSurface(q.x, q.z) + (q.lift || 0) + 0.167, q.z);
  g.trails.push({ m, power: true, time: 0 });
}
function thunderArc(g, n) {
  const base = walkingSurface(n.x, n.z) + (n.lift || 0);
  const points = [],
    r = rng(n.id * 9287);
  for (let i = 0; i <= 11; i++)
    points.push([i ? (r() - 0.63) * 1.29 : 0, i * 1.63 + 0.28, i ? (r() - 0.5) * 1.82 : 0]);
  const arc = group();
  line3(arc, '#95caff', points, 0.073, 6);
  line3(
    arc,
    '#96beff',
    [points[4], [2.34, 4.146, -1.4], [2.18, 2.815, -1.33], [3.216, 0.118, -1.222]],
    0.041,
    5
  );
  const bolt = bake(arc);
  bolt.material = new T.MeshBasicMaterial({
    color: '#daffff',
    transparent: true,
    opacity: 1,
    blending: T.AdditiveBlending,
  });
  bolt.material.userData.dispose = true;
  world.root.add(bolt);
  bolt.position.set(n.x, base, n.z);
  bolt.castShadow = false;
  g.trails.push({ m: bolt, power: true, time: 0 });
}
function useHerdCall(g) {
  const h = g.mount;
  if (!h || inside || g.p.health <= 0) return false;
  const p = g.p,
    s = g.s,
    t = s.time,
    id = h.id;
  const { call, ready, desc } = callStatus(g, h);
  const reject = (reason) => {
    ui.notify(reason);
    return false;
  };
  if (!ready) return reject(desc);
  if (h.flight && id !== 9) return reject('Сначала посадите стадо');
  const nearest = (list) => list.slice().sort((a, b) => dist(a, h) - dist(b, h));
  const enemies = (range) =>
    nearest(
      s.entities.filter((n) => n.hp > 0 && g.hostile(n) && dist(n, h) <= range && world.clear(n, h, 0.06))
    );
  const state = { at: t, ready: t + 24, until: t + 1.167 };
  let message = call.name;
  switch (id) {
    case 0:
      state.until = t + 7;
      h.pace = 100;
      h.resting = false;
      ui.audio.play('glide');
      break;
    case 1:
      state.until = t + 18;
      state.blocks = 3;
      ui.audio.play('block');
      break;
    case 2: {
      const targets = enemies(12).filter((n) => !n.ward);
      if (!targets.length) return reject('Нет врагов без щита в радиусе 12 м');
      for (const n of targets) {
        n.stun = max(n.stun || 0, n.boss ? 1.36 : 4.61);
        n.delay = n.dash = 0;
        g.spark(n, call.tint, 12);
        pulseGift(g, n, call.tint, 1.43);
      }
      state.until = t + 4.61;
      state.frozen = targets.map((n) => n.id);
      message = 'Скованы холодом · ' + targets.length;
      break;
    }
    case 3: {
      const allies = g.fighters.filter((n) => dist(n, h) < 19);
      if (p.health >= p.maxHp && !p.bleed && !allies.some((n) => n.hp < n.maxHp))
        return reject('Все здоровы');
      p.health = min(p.maxHp, p.health + 55);
      p.bleed = 0;
      for (const a of allies) {
        a.hp = min(a.maxHp, a.hp + 55);
        pulseGift(g, a, call.tint);
        g.spark(a, call.tint);
      }
      ui.audio.play('heal');
      message = 'Живая роса · исцеление отряда';
      break;
    }
    case 4: {
      const herbs = nearest(g.tales.flowers.filter((v) => (s.forage[v.id] || 0) <= t));
      const patch = herbs.filter((v) => dist(h, v) <= 18).slice(0, 5);
      if (!patch.length) {
        if (herbs.length) {
          g.focus = herbs[0];
          g.faceGoal();
        }
        return reject(herbs.length ? 'Ближайшая зорянка отмечена' : 'Трава ещё не выросла');
      }
      for (const v of patch) {
        s.herbs++;
        s.forage[v.id] = t + 110;
        g.spark(v, call.tint, 5);
        pulseGift(g, v, call.tint, 1.26);
      }
      message = 'Свежая зорянка · +' + patch.length;
      ui.audio.play('reward');
      break;
    }
    case 5: {
      const targets = enemies(14).slice(0, 3);
      s.weather.season = 3;
      s.weather.thunder = 2.71;
      s.weather.flash = 0.781;
      s.weather.left = max(36, s.bossActive ? s.weather.left : 0);
      for (const n of targets) {
        thunderArc(g, n);
        g.damage(n, 65, true, null, 'ring');
      }
      ui.audio.play('thunder');
      message = targets.length ? 'Гроза · молний ' + targets.length : 'Призвана гроза · ищите золотой круг';
      break;
    }
    case 6:
      state.until = t + 9;
      state.drops = [];
      break;
    case 7: {
      const kids = nearest(s.calves.filter((n) => !n.rescued && !n.home));
      const here = kids.filter((n) => dist(n, h) < 26).slice(0, 3);
      if (!here.length) {
        if (kids.length) {
          g.focus = kids[0];
          g.faceGoal();
        }
        return reject(kids.length ? 'Ближайший телёнок отмечен' : 'Все малыши под присмотром');
      }
      for (const v of here) {
        g.caravans.rescue(v, true);
        pulseGift(g, v, call.tint);
      }
      message = 'Телят на зов пришло · ' + here.length;
      break;
    }
    case 8:
      if (s.bossActive) return reject('Буран держит небо в своей власти');
      if (s.weather.hour >= 7.14) s.weather.day++;
      Object.assign(s.weather, { hour: 7.14, left: 91, season: 0, flash: 0.336 });
      if (g.tales.shock) {
        disposeTree(g.tales.shock.a);
        g.tales.shock = null;
      }
      p.resonance = 100;
      message = 'Ясное утро · звон восстановлен';
      break;
    case 9:
      if (s.bossActive || s.race || s.contract)
        return reject('Сначала завершите заезд, сопровождение или бой с Бураном');
      h.pace = 100;
      h.resting = false;
      if (h.flight) {
        h.flight.mode = 'glide';
        message = 'Восходящий поток · силы восстановлены';
      } else if (!beginWind(g, h, null, true)) return false;
      else message = 'Восходящий поток · Shift выше · S ниже';
      state.ready = t + 48;
      break;
    case 10:
      state.until = t + 10;
      h.pace = 100;
      h.resting = false;
      h.chargeCD = 0;
      break;
    case 11:
      if (h.looted > 0) return reject('Дождитесь нового груза');
      state.until = t + 45;
      state.ready = t + 59;
      message = 'Печать Сметаны · по 50 золота за каждый корован';
      break;
  }
  h.charm = state;
  // One reaction per journey. Don't queue an optional aside behind story
  // dialogue. Leave it available for the next use of the ability.
  if (!ui.audio.lineCode && !ui.audio.pending) g.say('call' + id, true);
  if (id === 10) g.caravans.charge(true);
  s.heardCalls = (s.heardCalls || 0) | (1 << id);
  g.spark(p, call.tint, 6);
  pulseGift(g, h, call.tint, id === 2 ? 11.9 : 3.827);
  for (const q of h.cows) pulseGift(g, q, call.tint, 1.21);
  if (ui.audio.on && ui.audio.ctx) {
    const root = [293.66, 329.63, 392, 440][id % 4];
    for (const [k, n] of [1, 1.5, id % 2 ? 2 : 1.25].entries())
      ui.audio.chime(root * n, 0.125, k * 0.105, 0.57);
  }
  ui.notify(message, 2.72);
  g.findPrompt();
  return true;
}
function cheeseGuard(g) {
  if (!giftLive(g, 1)) return false;
  const effect = g.mount.charm;
  if (effect.blocks > 0) {
    effect.blocks--;
    g.immune = 0.54;
    g.spark(g.p, '#ffe34e', 19);
    ui.audio.play('block');
    if (!effect.blocks) effect.until = g.s.time;
    ui.notify(effect.blocks ? 'Сырный щит · осталось ' + effect.blocks : 'Последний сыр пошёл в дело');
    return true;
  }
  return false;
}
function advanceHerdCall(g) {
  const h = g.mount,
    a = h?.charm,
    t = g.s.time;
  if (!a || a.until <= t) return;
  if (h.id === 6) {
    const list = a.drops;
    while (list.length && t - list[0].time > 2.51) list.shift();
    if (!list.length || (list.length < 13 && dist(list.at(-1), h) > 1.31))
      list.push({ x: h.x, z: h.z, time: t });
    for (const n of g.s.entities) {
      if (n.hp <= 0 || !g.hostile(n) || n.boss || n.ward) continue;
      if (list.some((q) => dist(n, q) < 1.64)) {
        n.stun = max(n.stun || 0, 0.54);
        n.delay = n.dash = 0;
      }
    }
  }
}

function paintHerdCall(k) {
  const g = k.g,
    t = g.s.time,
    h = g.mount,
    a = h?.charm;
  const visible = !!a && t < a.until;
  if (!visible) {
    if (k.halo) k.halo.visible = false;
    return;
  }
  const id = h.id,
    tint = calls[id].tint;
  if (!k.halo) {
    k.halo = group(world.root);
    k.chips = [];
    k.ice = [];
    k.puddles = [];
    for (let j = 0; j < 3; j++) {
      const p = group(k.halo);
      for (const side of [-1, 1]) {
        const a = group(p, side * 0.458, 0, 0);
        a.rotation.x = -0.061;
        clad(box(a, '#806646', 0, 0, 0, 0.038, 0.318, 0.232), dye.plate);
        for (const q of [-1, 1]) {
          clad(box(a, '#b28f5c', 0, 0.141 * q, 0, 0.052, 0.021, 0.246), dye.gilt);
          for (const u of [-1, 1])
            clad(rock(a, '#c89b56', side * 0.021, 0.119 * q, 0.078 * u, 0.012), dye.gilt);
        }
      }
      tailored(p, dye.plate);
      k.chips.push(p);
    }
    const seal = group(k.halo);
    const token = mesh(
      seal,
      geo('seal-fringe', () => new T.TorusGeometry(0.147, 0.017, 7, 29)),
      '#b79151',
      0,
      0,
      0
    );
    clad(token, dye.gilt);
    clad(cyl(seal, '#522716', 0, 0, 0.012, 0.141, 0.141, 0.033, 22), dye.hide).rotation.x = PI / 2;
    for (let i = 0; i < 6; i++) {
      const s = group(seal);
      s.rotation.z = (i * TAU) / 6;
      clad(rod(s, '#cca253', [0, 0.003, -0.038], [0, 0.119, -0.039], 0.031, 0.011), dye.gilt);
    }
    tailored(seal);
    k.seal = seal;
  }
  k.halo.visible = true;
  const base = walkingSurface(h.x, h.z) + h.lift;
  const item = k.paint.stand.get(h.tag);
  const height = ungulates[livestockKind(h)][2];
  for (const [j, m] of k.chips.entries()) {
    m.visible = id === 1 && j < a.blocks;
    if (!m.visible) continue;
    m.position.set(h.x, base + height - 0.213, h.z);
    m.rotation.y = h.yaw;
    m.translateZ(-0.614 + j * 0.267);
  }
  k.seal.visible = id === 11;
  if (k.seal.visible) {
    k.seal.position.set(h.x, base + height - 0.071, h.z);
    k.seal.rotation.set(0.322, h.yaw, 0, 'YXZ');
    k.seal.translateZ(-0.857);
  }
  if (item?.used && id === 0 && t >= (a.sparkAt || 0) && abs(h.speed) > 4.83) {
    if (!lowDetail) g.spark(h, '#dbc895', 1);
    a.sparkAt = t + 0.137;
  }
  for (const m of k.ice) m.visible = false;
  if (id === 2) {
    const enemies = g.s.entities.filter((n) => a.frozen.includes(n.id) && n.stun > 0 && n.hp > 0);
    enemies.forEach((q, i) => {
      const m = (k.ice[i] ??= rigid(k.halo, 'frostSpokes', (p) => {
        for (let j = 0; j < 7; j++) {
          const b = group(p);
          b.rotation.y = (TAU * j) / 7;
          const v = group(b, 0, 0, 0.681);
          v.rotation.x = 0.27;
          lathe(
            v,
            j % 2 ? '#92bdd4' : '#6198be',
            [
              [0, 0.163],
              [0.54, 0.221],
              [1.11 + 0.391 * sin(j * 21), 0.001],
            ],
            5
          );
        }
      }));
      m.visible = true;
      m.position.set(q.x, walkingSurface(q.x, q.z), q.z);
      m.scale.y = min(1, q.stun * 2);
    });
  }
  for (const m of k.puddles) m.visible = false;
  if (id === 6)
    a.drops.forEach((v, i) => {
      const m = (k.puddles[i] ??= rigid(k.halo, 'trailPitch', (p) => {
        cyl(p, '#211710', 0, 0, 0, 1.281, 1.355, 0.034, 17);
        for (let i = 0; i < 6; i++) {
          const x = 0.703 * sin(2.387 * i),
            z = 0.971 * cos(2.387 * i);
          rock(p, i % 2 ? '#412b1d' : '#322520', x, 0.021, z, 0.51, 0.036, 0.471);
        }
      }));
      m.visible = true;
      m.scale.setScalar(smooth(2.52, 1.765, t - v.time));
      m.position.set(v.x, walkingSurface(v.x, v.z) + 0.042, v.z);
      m.rotation.z = Math.atan2(walkingSurface(v.x + 0.43, v.z) - walkingSurface(v.x - 0.43, v.z), 0.86);
      m.rotation.x = -Math.atan2(walkingSurface(v.x, v.z + 0.43) - walkingSurface(v.x, v.z - 0.43), 0.86);
    });
}
