'use strict';
// The entire camp fits between the river bank and the two drove roads.
// World coordinates are shared by the blockers, set dressing, NPC paths,
// interaction points, and both relief routes.
const postSite = {
  heart: { x: 35.5, z: 18.4 },
  approach: { x: 35.5, z: 27.6 },
  gate: { x: 35.5, z: 24 },
  wicket: { x: 29.5, z: 15.5 },
  cord: { x: 31.8, z: 13.17 },
  winch: { x: 32.3, z: 22.6 },
  cage: { x: 39, z: 16.12 },
  basket: { x: 39.85, z: 20.84 },
  west: { x: 26.2, z: 14.24 },
  south: { x: 35.5, z: 26.22 },
  launcher: { x: -9.64, z: 65.46 },
  bait: { x: 21.6, z: 15.1 },
};
const postWalls = [
  [29.5, 12.5, 41.5, 12.5],
  [41.5, 12.5, 41.5, 24],
  [29.5, 12.5, 29.5, 14.42],
  [29.5, 16.58, 29.5, 24],
  [29.5, 24, 33.25, 24],
  [37.75, 24, 41.5, 24],
];
const postBeats = [
  [
    [32.76, 20.52],
    [37.89, 20.58],
    [37.87, 22.38],
    [33.36, 22.17],
  ],
  [
    [31.24, 17.84],
    [36.58, 17.84],
    [37.19, 19.19],
    [31.52, 19.19],
  ],
  [
    [37.11, 18.48],
    [39.8, 18.19],
    [38.41, 19.29],
  ],
  [
    [32.65, 17.33],
    [34.75, 21.87],
  ],
  [
    [39.97, 17.34],
    [33.65, 20.39],
  ],
];
class Stockade {
  constructor(g) {
    this.g = g;
    this.guards = [];
    this.level = 0;
    this.gates = {};
    this.mark = { ...postSite.approach, name: 'Чёрная застава' };
    this.works = g.role === 3 && !g.s.practice && !g.s.trial;
    if (this.live()) this.install();
  }
  live() {
    return this.works && !!this.g.s.hunt?.oath;
  }
  install() {
    const g = this.g;
    const s = (this.s = g.s.stockade ??= {});
    this.guards = g.s.entities.filter((n) => n.stock);
    const block = (x, z, w, d, h, key) => {
      world.block(x, z, w, d, h, 'stockade');
      const b = world.blocks.at(-1);
      if (key) this.gates[key] = b;
    };
    for (const [x, z, X, Z] of postWalls) {
      const n = Math.ceil(Math.hypot(X - x, Z - z) / 1.36);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        block(mix(x, X, t), mix(z, Z, t), abs(X - x) / (2 * n) + 0.13, abs(Z - z) / (2 * n) + 0.13, 3.11);
      }
    }
    block(35.5, 24, 2.14, 0.161, 3.1, 'gate');
    block(29.5, 15.5, 0.13, 0.98, 2.65, 'wicket');
    block(39, 16.19, 1.75, 0.19, 2.48, 'cage');
    block(37.25, 14.62, 0.12, 1.52, 2.55);
    block(40.75, 14.62, 0.12, 1.52, 2.55);
    block(39, 13.12, 1.75, 0.12, 2.4);
    block(39.85, 20.84, 1.01, 1.06, 5.98);
    block(31, 22.18, 1.03, 1.1, 4.7);
    block(31.84, 13.02, 0.43, 0.26, 1.26);
    block(34.19, 16.32, 0.94, 0.42, 1.36);
    if (s.gate) this.gates.gate.top = -Infinity;
    if (s.wicket) this.gates.wicket.top = -Infinity;
    if (s.freed) this.gates.cage.top = -Infinity;
    this.refresh(28, 43, 11, 25);
    // Pre-camp saves can have stopped right in a new stake, on horseback
    // or even in the locked cage. Keep the rider and the full train together.
    const p = g.p;
    const enclosed = (q) => q.x >= 28.5 && q.x <= 42.5 && q.z >= 11.5 && q.z <= 25;
    const stuck = (q) =>
      enclosed(q) &&
      (world
        .around(q.x, q.z)
        .some(
          (b) =>
            b.kind === 'stockade' &&
            b.top > surface(q.x, q.z) + (q.lift || 0) &&
            abs(b.x - q.x) < b.w + (g.mount ? 0.56 : 0.38) &&
            abs(b.z - q.z) < b.d + (g.mount ? 0.56 : 0.38)
        ) ||
        (!s.freed && q.x > 37.25 && q.x < 40.75 && q.z > 13.12 && q.z < 16.12));
    if (stuck(p) || (!s.arranged && enclosed(p) && !p.gliding && !g.mount?.flight)) {
      Object.assign(p, postSite.approach, { lift: 0, vy: 0, yaw: PI, gliding: false });
      g.s.yaw = PI;
      if (g.mount) {
        Object.assign(g.mount, postSite.approach, { yaw: PI, speed: 0, lift: 0, vy: 0 });
        lineUp(g.mount, true);
      }
    }
    s.arranged = true;
    if (s.rescued && !g.s.hunt.slain) this.deploy();
    this.show(0);
  }
  refresh(left, right, top, bottom) {
    for (let x = left; x <= right; ++x)
      for (let z = top; z <= bottom; ++z)
        world.access[(z + EDGE) * GRID + x + EDGE] = +!world.near(x, z, 0.52);
  }
  open(name) {
    this.gates[name].top = -Infinity;
    this.refresh(28, 43, 11, 25);
    for (const n of this.guards) {
      const a = this.g.actors.get(n);
      if (a) {
        a.path = [];
        a.retry = 0;
      }
    }
  }
  placeMen(begin, end) {
    for (let i = begin; i < end; i++) {
      const [x, z] = postBeats[i][0];
      const n = this.g.spawn({ x, z, stock: i + 1, leg: 1 }, [2, 4, 1, 4, 2][i], 'slaver');
      n.yaw = angle(n, { x: postBeats[i][1][0], z: postBeats[i][1][1] });
      if (i === 4) n.maxHp = n.hp = 184;
      n.stockHP = n.hp;
      this.guards.push(n);
    }
  }
  intruder(p) {
    return p.x > 29.45 && p.x < 41.55 && p.z > 12.4 && p.z < 24.3 && (p.lift || 0) < 3.7;
  }
  insideFight(p) {
    return p.x > 26.4 && p.x < 43.8 && p.z > 11 && p.z < 26.83 && !this.g.mount?.flight;
  }
  freeChoice() {
    const { s, mount } = this.g;
    return (
      !inside &&
      !this.g.saga?.run &&
      !s.bossActive &&
      !s.race &&
      !s.contract &&
      !s.nightRide &&
      !mount?.flight
    );
  }
  marker() {
    if (!this.live() || this.s?.rescued) return null;
    const spot = this.goal()?.where || postSite.approach;
    this.mark.x = spot.x;
    this.mark.z = spot.z;
    return this.mark;
  }
  track() {
    if (!this.live()) return false;
    if (!this.s) this.install();
    if (this.s.rescued) return false;
    this.s.tracking = !this.s.tracking;
    this.g.focus = null;
    return this.s.tracking;
  }
  summary() {
    if (!this.live()) return '';
    const s = this.s;
    if (s?.rescued)
      return s.quiet
        ? 'Мина и Аксен на свободе. Застава взята без тревоги. У звонницы стоит их гарпун.'
        : 'Мина и Аксен на свободе. Их гарпун ждёт Углекрыла у звонницы.';
    if (s?.freed) return 'Клетка открыта. Выведите обоих пленников за стены и дождитесь их у выхода.';
    if (s?.key) return 'Ключ надсмотрщика у вас. Откройте клетку у северо-восточной стены.';
    if (s?.drop) return 'Ключ выпал из рук надсмотрщика. Ищите латунное кольцо у тела.';
    if (s?.reinforced) return 'Огонь увидели в форте. Ключ от клетки у надсмотрщика.';
    if (s?.cut) return 'Запальный шнур перерезан. Найдите у северной стены клетку Мины и Аксена.';
    if (s?.alarm) return 'Работорговцы поднимают тревогу. Перережьте запальный шнур у северной стены.';
    return 'За частоколом держат мастерицу Мину и гарпунщика Аксена. Их оружие собьёт Углекрыла при первом вдохе.';
  }
  goal() {
    const g = this.g,
      p = g.p,
      s = this.s;
    if (!s || s.rescued) return;
    const task = (name, text, where, tag = 'Чёрная застава') => ({ name, text, where, tag });
    if (s.freed) {
      const point = postSite[s.exit];
      const both = s.escape.every((v) => v.safe);
      const behind = s.escape.find((v) => !v.safe && dist(p, v) > 8.5);
      if (behind)
        return task(
          'Дождитесь беглецов',
          'Вернитесь к пленникам. Слишком далеко от вас им придётся прятаться.',
          behind
        );
      return task(
        both ? 'Встретьте беглецов' : 'Выведите пленников',
        both
          ? 'Подойдите к Мине и Аксену.'
          : s.exit === 'west'
            ? 'К западному лазу. Беглецы боятся отстать.'
            : 'Через главные ворота. Не бросайте беглецов.',
        point,
        'Чёрная застава · ' + s.escape.filter((q) => q.safe).length + ' / 2'
      );
    }
    if (!this.intruder(p) && dist(p, postSite.heart) > 11.9)
      return task(
        'Чёрная застава',
        'Мина и Аксен в плену между рекой и Чёрным фортом.',
        postSite.approach,
        'Охотники на дракона'
      );
    if (this.intruder(p) || s.gate || s.wicket) {
      const leader = this.guards.find((n) => n.stock === 5 && n.hp > 0);
      if (leader)
        return task(
          'Надсмотрщик',
          'Убейте начальника второго дозора. Узнать его можно по чёрным латам.',
          leader
        );
      if (s.drop && !s.key)
        return task(
          'Ключ надсмотрщика',
          g.mount ? 'Спешьтесь рядом с телом.' : 'Поднимите ключ с латунным кольцом у тела надсмотрщика.',
          s.drop
        );
      if (!s.cut && !s.reinforced)
        return task(
          s.alarm ? 'Сорвите сигнал' : 'Обезвредьте маяк',
          g.mount
            ? 'Спешьтесь у северной стены. Ищите катушку с красным шнуром.'
            : s.alarm
              ? 'Срежьте горящий шнур у северной стены, пока не зажёгся маяк.'
              : 'Срежьте красный шнур у северной стены. Дозор отойдёт к воротам.',
          postSite.cord
        );
      return task(
        'Откройте клетку',
        g.mount ? 'Спешьтесь у железных прутьев.' : 'Подойдите к замку у северо-восточной стены и нажмите E.',
        postSite.cage
      );
    }
    if (g.mount)
      return task(
        'Проломите ворота',
        'Направьте стадо на створки со знаком быка и нажмите X. Пешком можно обойти слева.',
        postSite.gate
      );
    return p.stealth
      ? task(
          'Западный лаз',
          'Мина отвлечёт змея. Крадитесь к зелёному лоскуту снаружи западной стены. E — снять петлю.',
          postSite.wicket
        )
      : task(
          'Выберите подход',
          'Тихий шаг — 3, лаз в западной стене. Или таран на короване — X.',
          postSite.gate
        );
  }
  objective() {
    if (!this.s || !this.freeChoice() || this.s.rescued) return;
    const p = this.g.p,
      s = this.s;
    if (
      !s.tracking &&
      !this.insideFight(p) &&
      !(s.fuse > 0 && dist(p, postSite.heart) < 17) &&
      !(s.freed && dist(p, postSite[s.exit]) < 5.4)
    )
      return;
    return this.goal();
  }
  offer(add) {
    if (
      !this.live() ||
      !this.s ||
      !this.freeChoice() ||
      this.s.rescued ||
      this.g.mount ||
      this.g.p.lift > 1.09
    )
      return;
    const s = this.s,
      p = this.g.p;
    const near = (q, r, t) => add(q, r, t, 'stockade', 4.4);
    if (s.drop && !s.key && dist(p, s.drop) < 2.41 && world.clear(p, s.drop, 0.045)) {
      add(s.drop, 2.42, 'Поднять ключ надсмотрщика', 'stockade', 6.92);
      return;
    }
    if (!s.wicket) near(postSite.wicket, 1.83, p.stealth ? 'Тихо снять петлю' : 'Сломать засов лаза');
    if (!this.intruder(p)) return;
    if (!s.gate) near(postSite.winch, 1.81, 'Поднять засов ворот');
    if (!s.cut && !s.reinforced) near(postSite.cord, 1.74, 'Срезать запальный шнур');
    if (!s.freed && p.z >= 15.9 && world.clear(p, { x: 39, z: 16.49 }, 0.04))
      near(postSite.cage, 1.99, 'Сбить замок клетки');
  }
  interact(q) {
    const s = this.s,
      g = this.g;
    if (!s || s.rescued) return;
    if (q === s.drop && s.drop && !s.key) {
      s.key = true;
      ui.audio.play('bell');
      g.spark(q, '#ffc875', 8);
      ui.notify('Ключ у вас · откройте клетку');
    } else if (q === postSite.wicket && !s.wicket) {
      s.wicket = true;
      this.open('wicket');
      if (!g.p.stealth) this.alarm();
      else ui.notify('Западный лаз открыт · держитесь у северной стены');
      ui.audio.play('wood');
    } else if (q === postSite.winch && !s.gate) {
      s.gate = 'open';
      this.open('gate');
      ui.audio.play('door');
      ui.notify('Ворота открыты изнутри');
    } else if (q === postSite.cord && !s.cut && !s.reinforced) {
      s.cut = true;
      s.fuse = 0;
      s.decoy = s.alarm ? 0 : 29;
      for (const n of this.guards) if (n.hp > 0 && !n.intent) n.cool = max(n.cool, 1.7);
      ui.audio.play('swing');
      g.spark(q, '#ffda79', 6);
      ui.notify(s.alarm ? 'Маяк погас · враг остался без подмоги' : 'Шнур оборван · дозор у ворот', 2.47);
    } else if (q === postSite.cage && !s.freed) {
      if (s.reinforced && !s.key)
        return ui.notify(s.drop ? 'Подберите ключ у тела надсмотрщика' : 'Ключ у надсмотрщика · сразите его');
      if (!s.cut && !s.reinforced && this.guards.some((n) => n.hp > 0))
        return ui.notify('К замку привязан запальный шнур · срежьте его у северной стены');
      s.freed = true;
      this.open('cage');
      if (!s.gate && !s.wicket) {
        s.wicket = true;
        this.open('wicket');
      }
      s.exit = s.wicket && !s.ram ? 'west' : 'south';
      s.escape = [-0.57, 0.57].map((v, i) => ({
        x: 39 + v,
        z: 14.44,
        yaw: 0,
        leg: 0,
        step: i,
        delay: i * 0.34 + 0.33,
      }));
      ui.audio.play('block');
      ui.notify('Мина · Веди нас! Аксен прикроет на звоннице.', 2.2);
    } else return;
    this.show(0);
    g.findPrompt();
    g.save(false);
  }
  alarm() {
    const s = this.s;
    if (s.alarm || s.rescued) return;
    s.alarm = true;
    s.decoy = 0;
    s.fuse = s.cut ? 0 : 8.4;
    this.level = 1;
    ui.audio.play('order');
    ui.notify(s.cut ? 'Вас заметили · шнур оборван' : 'Фитиль горит! Срежьте шнур до вспышки.', 2.45);
  }
  ram() {
    const s = this.s,
      g = this.g,
      h = g.mount;
    s.ram = true;
    s.gate = 'broken';
    this.open('gate');
    this.alarm();
    h.rush = max(0.28, h.rush);
    g.immune = max(g.immune, 1.18);
    for (const n of this.guards)
      if (n.hp > 0 && dist(n, h) < 5.48) {
        g.damage(n, 53, true, null, 'charge');
        n.stun = 1.4;
      }
    ui.audio.play('bump');
    ui.audio.play('wood');
    g.spark(postSite.gate, '#e9af68', 17);
    g.save(false);
  }
  distract(n, dt) {
    // One bait basket by the west bank. Only the undamaged local drake
    // can be drawn away. It keeps walking, and detects a break in stealth.
    if (n.species !== 2 || n.boss || n.nest !== 4 || n.hp !== n.maxHp || n.fight > 0 || n.stun > 0)
      return false;
    const g = this.g,
      s = this.s,
      p = g.p;
    if (
      !s ||
      s.alarm ||
      s.departed ||
      !p.stealth ||
      g.mount ||
      !this.freeChoice() ||
      p.x < 24.5 ||
      p.x > 42.5 ||
      p.z < 11.3 ||
      p.z > 30.2 ||
      dist(n, postSite.bait) > 14
    )
      return false;
    if (!s.scent) {
      s.scent = true;
      ui.notify('Змей учуял приманку · крадитесь к лазу');
      g.spark(postSite.bait, '#ef9d3d', 7);
    }
    if (n.delay || n.dash) {
      n.delay = n.dash = 0;
      clearMarks(g.actors.get(n));
    }
    n.cool = max(0.52, n.cool);
    n.awake = false;
    g.steer(n, postSite.bait, 2.07, 0.79, dt);
    return true;
  }
  guide(n, a, dt) {
    const g = this.g,
      s = this.s,
      p = g.p;
    if (!s || inside) return true;
    const to = (x, z, r = 0.3, speed = 1.37) => {
      if (Math.hypot(n.x - x, n.z - z) < r) return true;
      g.steer(n, { x, z }, speed, r, dt);
      return false;
    };
    if (s.rescued) {
      if (!this.insideFight(n) || to(35.5, 26.42, 0.72, 3.22) || dist(p, n) > 24) {
        n.dead = 96;
        n.hp = 0;
      }
      return true;
    }
    if (dist(p, postSite.heart) > 26) return true;
    if (this.freeChoice() && this.insideFight(p) && s.alarm) {
      hostileMind(g, n, a, p, dist(n, p), 22, dt);
      return true;
    }
    n.delay = 0;
    n.intent = n.line = null;
    n.bypass = false;
    if (s.decoy > 0) {
      if (to(32.68 + (n.stock - 1) * 1.871, 21.41 + n.stock * 0.32, 0.43, 2.624))
        n.yaw = turn(n.yaw, 0, 1 - Math.exp(-6 * dt));
      return true;
    }
    const lane = postBeats[n.stock - 1];
    const [x, z] = lane[n.leg];
    if (to(x, z)) n.leg = (n.leg + 1) % lane.length;
    return true;
  }
  escort(dt) {
    const g = this.g,
      s = this.s,
      p = g.p;
    const west = s.exit === 'west',
      end = postSite[s.exit];
    for (const [i, q] of s.escape.entries()) {
      q.speed = 0;
      if (q.safe) continue;
      q.delay -= dt;
      if (q.delay > 0 || dist(p, q) > 8.7) continue;
      const offset = i ? 0.35 : -0.35;
      let a;
      if (!q.leg) a = { x: 39 + offset, z: 17.14 };
      else if (q.leg === 1) a = { x: (west ? 36.1 : 36.91) + offset, z: 17.7 };
      else if (west && q.leg === 2) a = { x: 35.99, z: 14.56 + offset * 0.72 };
      else if (west && q.leg === 3) a = { x: 31.45, z: 14.86 + offset };
      else if (west && q.leg === 4) a = { x: 29.53, z: 15.44 + offset };
      else if (west && q.leg === 5) a = { x: 28.42, z: 15.48 + offset };
      else a = { x: end.x + (west ? 0 : 1.4 + offset), z: end.z + (west ? offset * 1.86 : 0) };
      if (dist(q, a) < 0.19) {
        if (q.leg === (west ? 6 : 2)) q.safe = true;
        else q.leg++;
        continue;
      }
      const yaw = angle(q, a);
      q.yaw = turn(q.yaw, yaw, 1 - Math.exp(-10 * dt));
      const d = min(3.32 * dt, dist(q, a)),
        x = q.x,
        z = q.z;
      world.move(q, sin(yaw) * d, cos(yaw) * d, 0.27);
      const moved = Math.hypot(q.x - x, q.z - z);
      q.speed = moved / max(0.0001, dt);
      q.step += moved * 3.36;
    }
    if (s.escape.every((q) => q.safe) && !this.intruder(p) && dist(p, end) < 3.01) this.finish();
  }
  finish() {
    const s = this.s,
      g = this.g;
    s.quiet = !s.alarm && !s.blood;
    s.rescued = true;
    s.tracking = false;
    s.fuse = s.decoy = this.level = 0;
    if (!s.gate) {
      s.gate = 'open';
      this.open('gate');
    }
    if (!s.wicket) {
      s.wicket = true;
      this.open('wicket');
    }
    if (g.focus === this.mark) g.focus = null;
    const reward = s.quiet ? 72 : 48;
    g.p.gold += reward;
    g.p.potions += 2;
    if (!g.s.hunt.slain) this.deploy();
    ui.audio.play('heal');
    ui.notify(
      (s.quiet ? 'Без тревоги' : 'Пленники спасены') +
        ' · +' +
        reward +
        ' зол. · +2 настоя · Гарпун у звонницы',
      4
    );
    g.save(false);
  }
  deploy() {
    const a = postSite.launcher;
    world.block(a.x, a.z, 0.74, 0.77, 1.49, 'stockade');
    this.mounting = world.blocks.at(-1);
    this.refresh(-12, -8, 63, 68);
  }
  support() {
    const g = this.g,
      n = g.hunt?.n;
    if (!n || !onTheHill(g) || n.dead || n.waiting || n.stockHit) return;
    if (n.stockShot == null) {
      if (n.mode !== 'inhale' || n.clock < 0.186) return;
      n.stockShot = n.age;
      ui.audio.play('arrow');
      ui.notify('Аксен · Гарпун пошёл!');
    }
    if (n.age - n.stockShot < 0.47) return;
    n.stockHit = true;
    if (g.hunt.window()) g.hunt.ground();
    else g.p.resonance = min(100, g.p.resonance + 45);
    g.say('stockHit');
    ui.audio.play('block');
    g.spark(n, '#ffb03d', 14);
  }
  dropKey() {
    const s = this.s,
      n = this.guards.find((v) => v.stock === 5);
    if (n?.hp > 0) return;
    if (s.drop && (!n || n.dead > 1.86)) return;
    // Follow the falling guard across a slope, then keep the key on the
    // ground after the unit is looted, culled or removed from the save.
    const spot = (s.drop ??= { x: 38.13, z: 20.1 });
    if (n) {
      if (!world.near(n.x, n.z, 0.22)) {
        spot.x = n.x;
        spot.z = n.z;
      } else
        for (let j = 0; j < 24; j++) {
          const x = n.x + (0.31 + 0.066 * j) * sin(2.4 * j),
            z = n.z + (0.31 + 0.066 * j) * cos(2.4 * j);
          if (!world.near(x, z, 0.41)) {
            spot.x = x;
            spot.z = z;
            break;
          }
        }
    }
  }
  show(dt) {
    const g = this.g,
      d = dist(g.p, postSite.heart);
    if (this.mounting && g.s.hunt.slain) {
      this.mounting.top = -Infinity;
      this.mounting = null;
      this.refresh(-12, -8, 63, 68);
    }
    if (!this.art && d < 85) this.art = new StockadeArt(this);
    this.art?.update(dt, d);
    if (this.s.rescued && dist(g.p, chimeHill) < 52 && !g.s.hunt.slain) {
      (this.crew ??= new StockadeCrew(this)).update(dt);
    } else if (this.crew) this.crew.root.visible = false;
  }
  tick(dt) {
    if (!this.live()) return;
    if (!this.s) this.install();
    const g = this.g,
      s = this.s,
      p = g.p,
      h = g.mount;
    const d = dist(p, postSite.heart);
    if (s.rescued) {
      this.support();
      this.show(dt);
      return;
    }
    if (!s.manned && d < 27) {
      this.placeMen(0, 3);
      s.manned = true;
    }
    if (s.reinforced && !s.freed && !s.key) this.dropKey();
    if (d < 22 && this.freeChoice()) {
      if (
        !s.gate &&
        h &&
        h.z > 24 &&
        h.z < 31 &&
        abs(h.x - 35.5) < 2.47 &&
        cos(h.yaw) < -0.73 &&
        (s.tracking || h.z < 26.8 || h.rush > 0)
      )
        g.say('stockRam', true);
      if (
        !s.gate &&
        h?.rush > 0 &&
        abs(h.x - 35.5) < 2.1 &&
        h.z > 23.9 &&
        h.z < 25.95 &&
        cos(h.yaw) < -0.46 &&
        h.lift < 1.31
      )
        this.ram();
      s.decoy = max(0, (s.decoy || 0) - dt);
      if (!s.alarm) {
        let exposed = 0;
        for (const n of this.guards) {
          if (n.hp < n.stockHP) {
            s.blood = true;
            this.alarm();
            break;
          }
          if (!this.intruder(p) || n.hp <= 0 || n.stun > 0) continue;
          const reach = this.vision(n),
            gap = dist(p, n);
          const glare = cos(angle(n, p) - n.yaw);
          if ((gap < 1.21 || (glare > 0.614 && gap < reach)) && world.clear(n, p, 0.047))
            exposed = max(exposed, gap < 1.24 || h ? 3.82 : p.stealth ? 0.71 : 1.74);
        }
        if (!s.alarm) {
          this.level = clamp(this.level + (exposed || -0.784) * dt, 0, 1);
          if (this.level >= 1) this.alarm();
        }
      } else if (s.fuse > 0) {
        s.fuse = max(0, s.fuse - dt);
        if (!s.fuse && !s.freed) {
          s.reinforced = true;
          this.placeMen(3, 5);
          ui.audio.play('thunder');
          ui.notify('Маяк вспыхнул · подоспел второй дозор');
        }
      }
      if (s.freed) this.escort(dt);
    }
    this.show(dt);
  }
  vision(n) {
    const g = this.g;
    const dark = g.s.weather.hour > 19 || g.s.weather.hour < 6;
    return (g.p.stealth ? 4.9 : 7.91) * (dark ? 0.81 : 1) * (1 - 0.24 * g.s.weather.rain);
  }
}
