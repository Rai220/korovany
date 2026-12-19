'use strict';
// The two itineraries of each raid live on the same passable road network
// as the trade caravans. Arc lengths drive encounters, never the frame rate.
// A single rail is optional: take the reins with A/D, resume with W.
const waylays = [
  {
    name: 'Хлебная дань',
    cargo: 'посевное зерно',
    voice: 'tellGrain',
    reward: 'village',
    lead: 'Волчатники забрали последние мешки у фермеров. Перехвати вьючных коров, пока зерно не перемололи для гарнизона.',
    gift: 'Вернуть посевное зерно',
    effect: 'У каждого двора Ива пополняет твои настои до трёх. Сразу получишь два.',
    epilogue:
      'На чёрных полях показались первые всходы. Ива сдержала слово и оставила тебе настой у каждого двора.',
    pen: 0,
    paths: [
      [
        'Каменный мост',
        [
          [-48, 25],
          [-48, -24],
          [-45, -28],
        ],
      ],
      [
        'Старый тракт',
        [
          [-48, 28],
          [-69, 28],
          [-81, 15],
          [-81, -15],
          [-69, -28],
          [-45, -28],
        ],
      ],
    ],
  },
  {
    name: 'Клеймо Брона',
    cargo: 'закалённая сталь',
    voice: 'tellCoal',
    reward: 'tempered',
    lead: 'Кузнеца заставили ковать оружие для Чёрного форта. Его клеймо на каждом клинке. Довези металл до людей Брона.',
    gift: 'Вернуть сталь кузнецу',
    effect: 'Брон перекуёт клинок. Сила вырастет на 5, крюк будет готов на 35% быстрее.',
    epilogue:
      'Брон перековал клинки в сошники. Один он отложил для тебя. Смотрит на свет, всё ещё правит кромку.',
    pen: 1,
    paths: [
      [
        'Рынок у реки',
        [
          [-69, -28],
          [-28, -28],
          [0, 0],
          [28, -28],
          [45, -28],
        ],
      ],
      [
        'Северное седло',
        [
          [-69, -28],
          [-28, -28],
          [-21, -38],
          [-21, -48],
          [21, -48],
          [21, -38],
          [28, -28],
          [45, -28],
        ],
      ],
    ],
  },
  {
    name: 'Чёрный перегон',
    cargo: 'горючее масло',
    voice: 'tellFire',
    reward: 'signalOil',
    lead: 'Пока Углекрыл кружит над долиной, волчатники везут масло к последним уцелевшим домам. Уведи весь корован.',
    gift: 'Зажечь сигнальные огни',
    effect: 'Наездница получит огненные тараны. В бою с драконом они пробивают на 40% сильнее.',
    epilogue:
      'По ночам на всех трёх перевалах горят огни. Дозорные Марты проводят путника через долину даже во тьме.',
    pen: 3,
    paths: [
      [
        'Сломанный крест',
        [
          [69, -28],
          [28, -28],
          [0, 0],
          [-28, 28],
          [-45, 28],
        ],
      ],
      [
        'Южный обрыв',
        [
          [69, -28],
          [48, -28],
          [48, 28],
          [28, 28],
          [21, 38],
          [21, 48],
          [-21, 48],
          [-21, 38],
          [-28, 28],
          [-45, 28],
        ],
      ],
    ],
  },
];
function passage(index, road) {
  const spec = waylays[index],
    points = spec.paths[road][1].map(([x, z]) => ({ x, z }));
  let length = 0;
  points.forEach((p, i) => {
    if (i) length += dist(p, points[i - 1]);
    p.d = length;
  });
  function at(d) {
    let k = 1;
    while (k < points.length - 1 && points[k].d < d) k++;
    const a = points[k - 1],
      b = points[k],
      u = (d - a.d) / (b.d - a.d);
    return { x: mix(a.x, b.x, u), z: mix(a.z, b.z, u), yaw: angle(a, b), d };
  }
  const hazards = [];
  // Keep the inside of a bend and the escape route clear of barricades.
  const add = (d, kind) => {
    if (points.some((p) => abs(p.d - d) < 5) || hazards.some((h) => abs(h.d - d) < 15)) return;
    hazards.push({ ...at(d), kind });
  };
  for (let d = 15; d < length - 7; d += road ? 33 : 23) {
    const kind = index > 0 && hazards.length % 2 === 1 ? 'fire' : 'chain';
    for (const dx of [0, 3, 6, -4]) {
      const n = hazards.length;
      if (d + dx < length - 6) add(d + dx, kind);
      if (hazards.length > n) break;
    }
  }
  return { points, length, at, hazards, limit: Math.ceil(length / (4.5 + index * 0.48) + 7) };
}
const firstToll = { x: -36.45, z: 27.86, yaw: -PI / 2, kind: 'chain' };
function chaseState(index, road) {
  const s = newCampaign(3);
  Object.assign(s, { sprintTrial: { index, road }, sold: 1, nextEvent: 1e6 });
  dateFire(s, 83);
  Object.assign(s.weather, { hour: [16.9, 7.4, 17.68][index], left: 600, season: index === 1 ? 1 : 0 });
  return s;
}
class Pursuit {
  constructor(g) {
    this.g = g;
    const book = (this.book = g.s.saga ??= { choices: [], records: [], chains: 0 });
    this.run = book.run;
    if (this.run) this.path = passage(this.run.index, this.run.road);
    this.view = new RaidScene(this);
    this.cool = max(0, (this.book.readyAt || 0) - g.s.time);
    if (this.run) this.view.prime();
  }
  available() {
    const g = this.g,
      s = g.s;
    return (
      !inside &&
      !g.mount &&
      !g.travelMove &&
      !g.opening &&
      !s.race &&
      !s.bossActive &&
      !s.contract &&
      !s.nightRide &&
      !s.convoy &&
      !g.p.gliding &&
      !g.p.swimming &&
      g.p.health > 0 &&
      !g.inspection &&
      !g.p.launch &&
      !g.p.dive &&
      g.p.lift - world.support(g.p) < 0.14 &&
      !g.nearbyEnemy(10) &&
      s.sold
    );
  }
  start(index, road) {
    const g = this.g,
      s = g.s,
      p = g.p;
    if (this.book.result?.win && !this.book.result.settled && !s.sprintTrial) return ui.open('plunder');
    if (!s.sprintTrial && !this.available())
      return ui.notify('Начните операцию пешком, вдали от боя и других заданий');
    if (!waylays[index]?.paths[road] || this.run) return;
    const path = (this.path = passage(index, road)),
      q = path.at(0);
    const h = g.caravans.live.filter((h) => !h.owned && !h.flight).sort((a, b) => dist(b, p) - dist(a, p))[0];
    if (!h) return ui.notify('Сначала сдайте один корован');
    this.book.run = this.run = {
      index,
      road,
      herd: h.id,
      former: s.lastHerd,
      age: 0,
      d: 0,
      point: 1,
      load: 100,
      gates: [],
      kills: 0,
      next: 0,
      phase: 'steal',
      start: s.time,
    };
    ui.close();
    g.focus = g.lockedEnemy = null;
    g.seatChange = null;
    g.p.skyTarget = null;
    g.dodge = g.attackTime = g.sliding = 0;
    g.duel.cancel();
    g.duel.resetGuard();
    Object.assign(h, {
      x: q.x,
      z: q.z,
      yaw: q.yaw,
      lift: 0,
      vy: 0,
      wait: 0,
      parked: false,
      looted: 0,
      recall: false,
      speed: 0,
      heading: 0,
      rush: 0,
      pace: 100,
      chargeCD: 0,
    });
    lineUp(h, true);
    const side =
      [1, -1].find(
        (sign) => !world.near(q.x + 1.94 * sign * cos(q.yaw), q.z - 1.94 * sign * sin(q.yaw), 0.42)
      ) || 1;
    Object.assign(p, {
      x: q.x + 1.94 * side * cos(q.yaw),
      z: q.z - 1.94 * side * sin(q.yaw),
      lift: 0,
      vy: 0,
      yaw: angle({ x: q.x + side * cos(q.yaw), z: q.z - side * sin(q.yaw) }, q),
      range: false,
    });
    s.yaw = angle(p, path.at(1.9));
    s.pitch = 0.142;
    g.immune = 2;
    g.caravans.routes.delete(h);
    this.resetView();
    ui.audio.stopSpeech();
    g.say(waylays[index].voice);
    ui.notify('Засада  ·  ' + waylays[index].name, 2.5);
    this.refresh();
    if (!s.sprintTrial) g.save(false);
  }
  refresh() {
    const g = this.g;
    g.place();
    g.placeHerds();
    g.updateCamera(0);
    world.update(g.p, g.s.time);
    g.findPrompt();
    ui.draw();
  }
  resetView() {
    this.throw = null;
    this.cool = 0;
    this.view.clear();
    this.view = new RaidScene(this);
    this.book.readyAt = 0;
    if (this.run) this.view.prime();
    this.view.frame();
  }
  marked(h) {
    return !!(this.run && h?.id === this.run.herd);
  }
  first() {
    const g = this.g;
    return (
      g.mount?.id === 0 &&
      !g.s.sold &&
      !this.book.toll &&
      !g.mount.flight &&
      !g.s.race &&
      !g.s.bossActive &&
      dist(g.mount, firstToll) < 15 &&
      g.mount.x > firstToll.x - 1
    );
  }
  hijack(h, fresh) {
    if (this.first() && fresh) return false;
    if (!this.marked(h)) return false;
    const r = this.run,
      g = this.g;
    if (r.phase === 'steal') {
      r.phase = 'chase';
      h.delivery = waylays[r.index].pen;
      h.yaw = g.s.yaw = g.p.yaw = this.path.at(r.d).yaw;
      r.start = g.s.time;
      ui.audio.play('order');
      g.say('intercept');
      ui.notify('W  ·  Держать дорогу     A / D  ·  Взять поводья', 3);
    }
    return true;
  }
  sale(h) {
    if (h.id === 0 && !this.book.delivered && this.book.toll) {
      this.book.delivered = true;
      if (this.book.toll !== 'hit') {
        this.g.p.gold += 20;
        ui.number(this.g.p, 'Целый груз  +20 ◈', true);
      }
      ui.notify('Открыты перегоны  ·  6  или  Журнал', 4);
    }
    if (this.book.choices[0] === 'gift') this.g.p.potions = max(3, this.g.p.potions);
  }
  objective() {
    const r = this.run,
      g = this.g;
    if (!r) {
      if (!this.first()) return;
      return {
        tag: 'Налёт Углекрыла',
        name: 'Цепь на дороге',
        text: 'W — вперёд. Сорви цепь крюком J или пробей её тараном X.',
        where: pens[3],
      };
    }
    const a = waylays[r.index],
      h = g.s.herds[r.herd];
    const tag = a.name + '  ·  ' + a.paths[r.road][0];
    if (r.phase === 'steal')
      return {
        tag,
        name: 'Перехвати корован',
        text: 'Нажми E рядом с любой вьючной коровой. Вези груз под арку.',
        where: h,
      };
    if (g.mount !== h)
      return {
        tag,
        name: 'Вернись в седло',
        text: 'Найди свой корован до того, как волчатники отнимут груз.',
        where: h,
      };
    const q = this.path.points[r.point] || pens[a.pen];
    return {
      tag,
      name: pens[a.pen].title,
      text: 'W — по дороге. J — крюк, X — таран. Через огонь прыгай пробелом.',
      where: q,
    };
  }
  prompt() {
    const r = this.run;
    if (!r) return;
    const g = this.g,
      h = g.s.herds[r.herd],
      pen = pens[waylays[r.index].pen];
    if (!g.mount) {
      const q = [h, ...h.cows].find((v) => dist(v, g.p) < 4.42);
      return q
        ? {
            kind: 'takeRaid',
            label: r.phase === 'steal' ? 'Угнать корован · ' + waylays[r.index].cargo : 'Вернуться в седло',
            q,
          }
        : null;
    }
    if (this.canDeliver(r, h, pen)) return { kind: 'deliverRaid', q: pen, label: 'Разгрузить корован' };
    return { kind: 'leave', q: h, label: 'Спешиться' };
  }
  moveTarget(h, dt) {
    const r = this.run;
    if (!this.marked(h) || r.phase !== 'steal') return false;
    h.speed = r.d < 8 ? 1.33 : 0;
    const p = this.path.at((r.d = min(8, r.d + h.speed * dt)));
    h.x = p.x;
    h.z = p.z;
    h.yaw = p.yaw;
    return true;
  }
  guide(h, dt) {
    const r = this.run;
    if (!this.marked(h) || r.phase !== 'chase') return;
    const g = this.g,
      { points, at, length } = this.path;
    const b = points[r.point],
      a = points[r.point - 1];
    if (!b) return;
    const along = ((h.x - a.x) * (b.x - a.x) + (h.z - a.z) * (b.z - a.z)) / (b.d - a.d);
    r.d = clamp(a.d + along, a.d, b.d);
    if (r.point < points.length - 1 && dist(b, h) < 3.08) r.point++;
    if (ui.keys.KeyA || ui.keys.KeyD || abs(ui.axis.x) > 0.12 || g.caravans.lookUntil > g.s.time) {
      this.manual = g.s.time + 0.49;
      if (g.caravans.lookUntil <= g.s.time) h.face = null;
    } else if ((ui.keys.KeyW || ui.axis.y < -0.12) && !(this.manual > g.s.time)) {
      const to = at(min(length + 0.25, r.d + clamp(abs(h.speed) * 0.52, 2.38, 5.12)));
      h.face = angle(h, to);
      if (dist(h, points.at(-1)) < 3.15 && r.point >= points.length - 1) {
        h.speed = 0;
        h.rush = 0;
        return true;
      }
    }
  }
  gates() {
    if (!this.run) return this.first() ? [firstToll] : [];
    return this.path.hazards;
  }
  done(i) {
    return this.run ? this.run.gates[i] : this.book.toll;
  }
  breakGate(a, i, how) {
    if (this.done(i)) return;
    const r = this.run,
      g = this.g;
    if (r) r.gates[i] = how;
    else this.book.toll = how;
    if (how === 'hit') {
      if (r) r.load = max(0, r.load - 31);
      if (a.kind === 'fire') {
        g.damage(g.p, 9, false, null, 'heat');
        g.spark(a, '#ff7934', 8);
      }
      g.mount.speed *= 0.28;
      g.shake = 0.087;
      ui.audio.play('bump');
      ui.number(g.p, r ? 'Груз −31' : 'Тюк сорван');
    } else {
      if (how === 'hook') {
        this.book.chains++;
        if (!r) g.say('snapIron', true);
      }
      ui.audio.play(how === 'jump' ? 'glide' : 'resonance');
      g.p.resonance = min(100, g.p.resonance + 14);
      ui.number(
        g.p,
        { hook: 'Цепь сорвана', jump: 'Чистый прыжок', ram: 'Пролом', evade: 'Обход' }[how],
        true
      );
    }
    if (how !== 'evade' && how !== 'jump') {
      ui.audio.rustle(262, 0.318, 0.231);
      ui.audio.note(172, 43, 0.38, 0.204, 'triangle', 0, 0.009);
      g.spark(a, '#ffd793', 16);
      g.hitPause = 0.043;
      this.view.smash(i, how);
    } else {
      // Do not make the obstacle vanish when the front hooves clear it.
      const frame = this.view.frames[i];
      if (frame) {
        frame.cleared = a;
        if (frame.ring) frame.ring.visible = false;
      }
    }
  }
  gateAhead() {
    if (!this.g.mount) return null;
    let i = 0;
    for (const a of this.gates()) {
      const h = this.g.mount,
        delta = (a.x - h.x) * sin(a.yaw) + (a.z - h.z) * cos(a.yaw);
      if (!this.done(i) && delta >= -0.6 && dist(a, h) < 13.55 && (!this.run || abs(this.run.d - a.d) < 16))
        return { a, i, delta };
      ++i;
    }
    return null;
  }
  target() {
    const g = this.g;
    if (!g.mount || g.mount.flight || g.s.bossActive || g.s.race || g.p.range) return;
    const gate = this.gateAhead();
    if (gate?.a.kind === 'chain') return gate;
    if (this.run) {
      let best;
      for (const n of g.s.entities) {
        if (n.raider && !n.dead && dist(n, g.p) < 12.5 && (!best || n.bolt < best.bolt)) best = n;
      }
      if (best) return { n: best };
    }
    if (!this.first()) {
      let best,
        range = 9.15;
      for (const n of g.s.entities) {
        if (n.dead || n.boss || n.dragon || n.elite || n.ward || !g.hostile(n) || n.species != null) continue;
        const d = dist(n, g.p);
        if (d > 2.28 && d < range && cos(angle(g.p, n) - g.p.yaw) > 0.42 && world.clear(g.p, n, 0.09)) {
          range = d;
          best = n;
        }
      }
      if (best) return { n: best };
    }
  }
  cast(explicit) {
    if (!this.g.mount || this.g.p.range) return false;
    if (this.throw) return true;
    const t = this.target();
    if (!t) return false;
    if (this.cool > 0 || !explicit) return true;
    this.throw = { ...t, age: 0 };
    this.cool = this.book.choices[1] === 'gift' ? 1.3 : 2;
    this.book.readyAt = this.g.s.time + this.cool;
    ui.audio.rustle(2238, 0.23, 0.087);
    for (let j = 0; j < 5; j++)
      ui.audio.note(
        1286 + j * 227,
        1099 + j * 126,
        0.112,
        0.037,
        'triangle',
        j * 0.03,
        0.004,
        0.54 - j * 0.094
      );
    return true;
  }
  reel(dt) {
    const g = this.g,
      t = this.throw;
    if (!t) return;
    if (!g.mount) {
      this.throw = null;
      return;
    }
    t.age += dt;
    if (t.age > 0.166 && !t.hit) {
      t.hit = true;
      if (t.a) this.breakGate(t.a, t.i, 'hook');
      else if (!t.n.dead) {
        const n = t.n;
        if (n.raider) {
          this.run.kills++;
          this.book.chains++;
          g.damage(n, 880, true, null, 'cable');
          if (this.run.kills === 1) g.say('shear');
        } else {
          g.damage(n, 32 + g.p.power, true, null, 'cable');
          n.stun = 1.2;
          n.delay = 0;
          n.intent = n.line = null;
          n.open = 1.2;
        }
        g.spark(n, '#fbcf80', 9);
        ui.audio.play('hit');
        g.hitPause = 0.038;
      }
    }
    if (t.hit && t.n && !t.n.dead && t.age < 0.5 && dist(t.n, g.p) > 1.86) {
      const yaw = angle(t.n, g.p);
      world.move(t.n, dt * 8 * sin(yaw), dt * 8 * cos(yaw), 0.34);
    }
    if (t.age > 0.61) this.throw = null;
  }
  tick(dt) {
    const g = this.g,
      h = g.mount,
      r = this.run;
    this.cool = max(0, this.cool - dt);
    if (this.first() && h.drive > 1.5 && !this.book.called && !ui.audio.lineCode) {
      this.book.called = true;
      g.say('cable', true);
    }
    this.reel(dt);
    if (r) {
      r.age = g.s.time - r.start;
      if (r.phase === 'steal') {
        if (r.age > 25) this.end(false, 'Корован ушёл');
        return;
      }
      if (!r.load || r.age > this.path.limit) {
        this.end(false, r.load ? 'Время вышло' : 'Груз потерян');
        return;
      }
      const waves = (r.road ? 1 : 2) + r.index;
      if (h && r.next < waves && r.d > this.path.length * (0.08 + (0.67 * r.next) / waves)) {
        this.spawn(++r.next % 2 ? 1 : -1);
      }
      if (!r.firstWarning && r.age > 1.18 && this.gateAhead()?.a.kind === 'chain') {
        r.firstWarning = true;
        if (!ui.audio.lineCode) g.say('cable', true);
      }
      if (!r.warned && r.age > 6) {
        r.warned = true;
        g.say(r.index === 0 ? 'rideRush' : r.index === 1 ? 'fordCall' : 'killWolf');
      }
      if (
        !r.safe &&
        r.next === waves &&
        r.d > this.path.length * 0.8 &&
        !g.s.entities.some((n) => n.raider && !n.dead)
      ) {
        r.safe = true;
        g.say('wolvesQuiet');
      }
    }
    if (!r && this.book.choices[0] === 'gift') {
      const pen = pens.findIndex((q) => dist(g.p, q) < 4.3);
      if (pen >= 0 && pen !== this.book.camp && g.p.potions < 3) {
        g.p.potions = 3;
        ui.number(g.p, 'Запас Ивы', true);
        ui.audio.play('heal');
      }
      this.book.camp = pen;
    }
    if (!h) return;
    const gate = this.gateAhead();
    if (gate && gate.delta < 1.04) {
      const { a, i } = gate;
      const gap = abs((h.x - a.x) * cos(a.yaw) - (h.z - a.z) * sin(a.yaw));
      const how =
        gap > 3.31
          ? 'evade'
          : this.throw?.a === a
            ? 'hook'
            : h.lift - world.support(h) > 0.41
              ? 'jump'
              : h.rush > 0 && a.kind === 'chain'
                ? 'ram'
                : 'hit';
      this.breakGate(a, i, how);
    }
    if (this.book.choices[2] === 'gift' && h.rush > 0 && g.s.time > (this.fireAt || 0)) {
      this.fireAt = g.s.time + 0.091;
      g.spark(h, '#ff802b', 4);
    }
  }

  spawn(side) {
    const g = this.g,
      r = this.run,
      h = g.mount;
    const n = g.spawn(
      {
        x: h.x + side * 4 * cos(h.yaw) - sin(h.yaw) * 6,
        z: h.z - side * 4 * sin(h.yaw) - cos(h.yaw) * 6,
        raider: true,
        side,
        bolt: 3.18 - r.index * 0.206,
      },
      4,
      'bandit'
    );
    n.yaw = h.yaw;
    n.hp = n.maxHp = 68;
    n.gallop = 0;
  }
  ride(n, a, dt) {
    const g = this.g,
      r = this.run;
    if (!r) return;
    const h = g.s.herds[r.herd],
      p = g.p;
    const lead = clamp(h.speed * 0.285, -0.7, 3.51) + (n.bolt < 1.4 ? 1.74 : 0),
      flank = n.side * (2.98 + 0.72 * cos(r.age * 2.3));
    const goal = {
      x: h.x + cos(h.yaw) * flank + sin(h.yaw) * lead,
      z: h.z - sin(h.yaw) * flank + cos(h.yaw) * lead,
    };
    const yaw = angle(n, goal),
      speed = min(dist(n, goal) * 4, 10.9 + r.index),
      d = dist(n, p);
    n.yaw = turn(n.yaw, yaw, 1 - Math.exp(-dt * min(speed * 2, 9.4)));
    const x = n.x,
      z = n.z;
    world.move(n, sin(yaw) * speed * dt, cos(yaw) * speed * dt, 0.32);
    a.speed = Math.hypot(n.x - x, n.z - z) / dt;
    n.gallop += dt * min(16, a.speed * 1.84);
    n.fight = 2;
    if (d > 11.3 || !world.clear(n, h, 0.18)) {
      n.loosed = n.marked = false;
      n.bolt = max(1.59, n.bolt);
      return;
    }
    n.bolt -= dt;
    if (n.bolt < 1.58 && !n.marked) {
      n.marked = true;
      if (!r.warnedShot) {
        r.warnedShot = true;
        g.say(n.side > 0 ? 'sideShot' : 'sideBolt');
      }
      ui.audio.play('order');
    }
    if (n.bolt <= 0.29 && !n.loosed) {
      n.loosed = true;
      const pan = -0.85 * sin(angle(p, n) - g.s.yaw);
      ui.audio.note(1043, 384, 0.26, 0.043, 'triangle', 0, 0.02, pan);
      ui.audio.rustle(2184, 0.23, 0.052);
    }
    if (n.bolt <= 0) {
      n.loosed = false;
      n.marked = false;
      n.bolt = 3.65 - 0.32 * r.index;
      if (h.rush > 0 || h.lift - world.support(h) > 0.47 || d > 8.9) {
        ui.number(p, 'Мимо', true);
        return;
      }
      r.load = max(0, r.load - 24);
      g.damage(p, 9 + r.index * 3, false, n, 'bolt');
      ui.number(p, 'Груз −24');
      g.spark(h, '#eb9047', 6);
    }
  }
  canDeliver(r, h, pen) {
    return (
      r.phase === 'chase' &&
      r.load > 0 &&
      r.age <= this.path.limit &&
      h === this.g.mount &&
      dist(h, pen) < 3.62 &&
      r.point >= this.path.points.length - 1
    );
  }
  end(win, reason = '') {
    const g = this.g,
      r = this.run;
    if (!r) return;
    const s = g.s,
      h = s.herds[r.herd],
      i = r.index;
    if (win && !this.canDeliver(r, h, pens[waylays[i].pen])) return;
    if (g.mount === h) g.caravans.leave(true);
    for (const n of s.entities.filter((n) => n.raider)) {
      const a = g.actors.get(n);
      if (g.lockedEnemy === n) g.lockedEnemy = null;
      if (g.duel.focus === n) g.duel.focus = null;
      clearMarks(a);
      releaseGlows(a.root);
      disposeTree(a.root);
      disposeTree(a.contact);
      g.actors.delete(n);
      s.entities.splice(s.entities.indexOf(n), 1);
    }
    s.lastHerd = r.former;
    h.owned = h.parked = h.recall = false;
    h.next = closestRoadNode(h);
    h.looted = win ? 42 : 0;
    h.wait = 3;
    h.delivery = -1;
    h.face = null;
    h.speed = 0;
    h.rush = 0;
    this.book.result = {
      ...r,
      win,
      reason,
      value: 50 + Math.round(r.load * 0.68) + i * 30 + (!r.road ? 20 : 0),
      repeat: !!this.book.choices[i],
      settled: !!this.book.choices[i],
    };
    if (win) {
      const key = i * 2 + r.road,
        best = this.book.records[key];
      if (!best || r.age < best) this.book.records[key] = r.age;
      s.sold++;
      s.yards |= 1 << waylays[i].pen;
      if (this.book.choices[i]) g.p.gold += 32;
    } else if (reason !== 'Отступление') g.say('lostCarga');
    this.book.run = this.run = null;
    this.path = null;
    this.resetView();
    g.findPrompt();
    if (!s.sprintTrial) g.save(false);
    ui.audio.play(win ? 'reward' : 'bump');
    ui.open('plunder');
  }
  settle(gift) {
    const g = this.g,
      b = this.book,
      r = b.result;
    if (!r?.win || r.settled || b.choices[r.index] || g.s.sprintTrial) return;
    r.settled = true;
    b.choices[r.index] = gift ? 'gift' : 'gold';
    if (gift) {
      if (r.index === 0) g.p.potions += 2;
      if (r.index === 1) g.p.power += 5;
      g.say(waylays[r.index].reward);
    } else {
      g.p.gold += r.value;
      g.say('bloodMoney');
    }
    ui.audio.play('reward');
    g.save(false);
    ui.open('plunder');
  }
  rescue() {
    const g = this.g,
      n = g.hunt?.n,
      p = g.p;
    if (!n || !g.s.bossActive || n.dead || n.tide || !g.s.halls.echo?.depth?.won || p.health > p.maxHp * 0.23)
      return;
    n.tide = true;
    p.health = min(p.maxHp, p.health + 30);
    g.immune = max(g.immune, 1.25);
    clearBurn(g);
    g.spark(p, '#8cffff', 18);
    ui.number(p, 'Прилив +30', true);
    g.say('floodSeal');
  }
  ending() {
    const choices = this.book.choices;
    return choices.filter((x) => x === 'gift').length >= 2
      ? 'sagaMercy'
      : choices.filter((x) => x === 'gold').length >= 2
        ? 'sagaGold'
        : 'sagaHome';
  }
}
