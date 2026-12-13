'use strict';
const beastHomes = [
  [-22, -14, 0],
  [-9, 19, 1],
  [-61, 12, 2],
  [17, -6, 0],
  [24, 18, 2],
  [63, -21, 1],
  [67, 15, 3],
  [-72, -49, 1],
  [-47, -82, 1],
  [6, -68, 0],
  [0, 47, 2],
  [33, 81, 3],
  [67, 85, 2],
  [-29, 65, 1],
  [-81, 52, 3],
  [114, 48, 0],
  [108, -58, 2],
  [-109, -33, 0],
  [55, -112, 3],
  [-66, 104, 1],
  [-21, -95, 0],
];
const trails = [
  {
    name: 'Сырный круг',
    limit: 49,
    path: [
      [-38, 28],
      [-48, 21],
      [-48, 0],
      [-48, -22],
      [-35, -28],
      [-24, -24],
      [-9, -9],
      [0, 0],
      [-12, 12],
      [-27, 27],
    ],
  },
  {
    name: 'Утренний дозор',
    limit: 48,
    path: [
      [38, -28],
      [48, -18],
      [48, 0],
      [48, 18],
      [36, 28],
      [24, 24],
      [9, 9],
      [0, 0],
      [12, -12],
      [28, -28],
    ],
  },
  {
    name: 'Крутые сливки',
    limit: 52,
    path: [
      [48, 28],
      [67, 28],
      [80, 41],
      [80, 62],
      [66, 77],
      [38, 77],
      [21, 64],
      [21, 40],
      [28, 28],
    ],
  },
].map((v) => ({ ...v, path: v.path.map(([x, z]) => ({ x, z })) }));
const restSites = [
  { x: -37, z: 21, name: 'Костёр погонщиков' },
  { x: -64, z: -32, name: 'Сосновая стоянка' },
  { x: 25, z: -41, name: 'Ночной дозор' },
  { x: 64, z: 72, name: 'Караул перевала' },
  { x: 94, z: -20, name: 'Восточный огонь' },
  { x: -111, z: 67, name: 'Приют скалолазов' },
];
const campItems = [
  { x: 2, z: 102 },
  { x: 73, z: -106 },
  { x: -81, z: 91 },
  { x: 153, z: 118 },
  { x: -131, z: -92 },
  { x: -41, z: -133 },
  { x: 26, z: 17 },
  { x: -19, z: 7 },
  { x: -71, z: 3 },
  { x: 39, z: 7 },
  { x: 15, z: -74 },
  { x: 119, z: 21 },
];
function openStory() {
  return {
    visited: [],
    skyKeys: 0,
    beacons: 0,
    forage: {},
    secrets: 0,
    cups: 0,
    best: [],
    wards: 0,
    nests: {},
    windAngle: 0,
    bossActive: false,
    finished: false,
    beastBook: 0,
    race: null,
    companion: null,
  };
}
function goodGround(x, z, avoidWet = true) {
  for (let j = 0; j < 79; j++) {
    const u = x + j * 0.068 * cos(2.4 * j),
      v = z + j * 0.068 * sin(2.4 * j);
    if (
      !world.near(u, v, 0.83) &&
      (!avoidWet || waterInfo(u, v).d > 0.31) &&
      abs(altitude(u + 0.8, v) - altitude(u - 0.8, v)) < 0.91
    )
      return { x: u, z: v };
  }
  return { x, z };
}
function between(g, q) {
  return abs(walkingSurface(g.p.x, g.p.z) + g.p.lift - surface(q.x, q.z)) > 2.6;
}
class Tales {
  constructor(g) {
    this.g = g;
    this.s = g.s;
    this.stones = [];
    this.flowers = [];
    this.fires = [];
    this.flight = world.marks;
    this.portals = world.doors.filter((d) => d.kind === 'dungeon');
    this.crossings = group(world.root);
    this.shock = null;
    this.nestTimer = 0;
    this.stationary();
    this.raceArch();
    this.nextScan = 0;
    this.mapPins = [];
    this.braziers = [];
    this.signals = nightRoad(world.root, this.braziers);
    this.mapPins.push(...this.portals, ...this.fires, ...this.flight.springs);
  }
  stationary() {
    const t = world.root,
      r = rng(12621);
    for (const [i, v] of restSites.entries()) {
      const { x, z } = v,
        h = surface(x, z);
      const flame = kindle(t, x, h + 0.219, z, 1.436, 1.881, 'camp', i);
      const bed = fireLogs(t, x, h, z);
      scorch(bed);
      const rim = new T.InstancedMesh(relics.get('moss').meshes[0], relics.get('moss').mat, 13);
      const stone = new T.Object3D();
      const [sw, sh, sd] = relics.get('moss').size;
      for (let j = 0; j < 13; j++) {
        const a = (j * TAU) / 13,
          scale = 0.872 + 0.35 * r(),
          u = (0.747 + 0.07 * r()) * sin(a),
          v = (0.748 + 0.055 * r()) * cos(a);
        stone.scale.set((0.484 * scale) / sw, (0.199 + r() * 0.15) / sh, (0.368 * scale) / sd);
        stone.position.set(x + u, surface(x + u, z + v) - 0.131, z + v);
        stone.rotation.set(0.09 * r(), a + 0.39 * r(), (r() - 0.5) * 0.37);
        stone.updateMatrix();
        rim.setMatrixAt(j, stone.matrix);
      }
      rim.castShadow = rim.receiveShadow = true;
      t.add(rim);
      const benches = [];
      for (const d of [-1, 1]) {
        const timber = fitShell(
          t,
          'trunk',
          x,
          h + 0.062,
          z + d * 1.96,
          2.67,
          0.54,
          0.526,
          d > 0 ? 0.06 : PI - 0.041
        );
        timber.rotation.x = 0.145 * d;
        benches.push(timber);
      }
      this.fires.push({ x, y: h, z, id: i, name: v.name, flame, bed, rim, benches });
    }
    for (const [i, q] of campItems.entries()) {
      const { x, z } = goodGround(q.x, q.z),
        y = surface(x, z),
        p = group(t, x, y + 0.411, z);
      p.position.y = y;
      const crate = fitShell(p, 'crate', 0, 0.023, 0, 0.831, 0.668, 0.654, 0.52 * i);
      const marker = group(p, 0, 0.764, 0);
      clad(cyl(marker, '#835432', 0, -0.016, 0, 0.192, 0.217, 0.156, 15), dye.gilt);
      clad(cyl(marker, '#b2843f', 0, 0.056, 0, 0.179, 0.191, 0.037, 15), dye.gilt);
      const ring = mesh(
        marker,
        geo('cacheSeal', () => new T.TorusGeometry(0.108, 0.019, 7, 13)),
        '#9c7039',
        0,
        0.184,
        0
      );
      ring.rotation.y = 0.619 * i;
      tailored(marker);
      shine(p, 0, 0.884, 0, '#f1b75d', 1.183, 0.355);
      this.stones.push({ x, z, id: i, p, crate });
    }
    const leaves = new T.MeshLambertMaterial({
      side: T.DoubleSide,
      vertexColors: true,
      emissive: '#623408',
      emissiveIntensity: 0.14,
    });
    leaves.userData.dispose = true;
    this.flowersDraw = instances(t, geo('sprig', makeSprig), leaves, 146, false);
    for (let i = 0; i < 140; i++) {
      const choice = lanes[i % lanes.length],
        j = floor(r() * choice.length),
        u = r(),
        at = choice[j],
        to = choice[(j + 1) % choice.length];
      const q =
        i < 94
          ? goodGround(mix(at.x, to.x, u) + (r() - 0.5) * 9, mix(at.z, to.z, u) + (r() - 0.5) * 9)
          : goodGround(r() * 255 - 127, r() * 257 - 127);
      if (
        this.flowers.some((b) => dist(b, q) < 3) ||
        chimeHill.z === q.z ||
        world.near(q.x, q.z, 0.46) ||
        waterDepth(q.x, q.z) > 0.3
      )
        continue;
      const target = { ...q, y: altitude(q.x, q.z), id: i };
      target.spark = shine(t, q.x, target.y + 0.591, q.z, '#ffb63d', 0.692, 0.343);
      this.flowers.push(target);
    }
    this.tmp = new T.Object3D();
  }
  spawnWild() {
    const g = this.g,
      s = this.s,
      p = g.p;
    for (const [i, [x, z, k]] of beastHomes.entries()) {
      if ((s.nests[i] || 0) > s.time || Math.hypot(x - p.x, z - p.z) > 42) continue;
      if (!s.entities.some((n) => n.nest === i && n.hp > 0)) {
        const n = g.spawnBeast(goodGround(x, z), k);
        n.nest = i;
      }
    }
  }
  raceArch() {
    const t = this.crossings;
    const arch = group(t);
    for (let s of [-1, 1]) {
      cyl(arch, '#8b623d', s * 3.23, 2.6, 0, 0.092, 0.158, 7.36, 8);
      for (let i = 0; i < 5; i++)
        box(arch, i % 2 ? '#e0c59e' : '#883723', s * 3.23, 4.857 - i * 0.315, 0, 0.19, 0.306, 0.196);
      faces(arch, '#882722', [
        [s * 3.23, 6.245, 0.09],
        [s * 1.161, 5.54, 0.02],
        [s * 3.23, 4.816, 0],
      ]);
      rock(arch, '#fff8d2', s * 3.233, 6.321, 0, 0.144);
    }
    bakeCraft(arch, 'town');
    const ring = mesh(
      t,
      geo('archRing', () => new T.TorusGeometry(3.091, 0.028, 6, 48)),
      radiant('#ffcd49', 1.38),
      0,
      2.971,
      0
    );
    ring.castShadow = false;
    t.visible = false;
  }
  course() {
    const s = this.s;
    if (!s.race) return null;
    const r = trails[s.race.route],
      j = (s.race.start + s.race.count) % r.path.length;
    return { race: r, point: r.path[j], to: r.path[(j + 1) % r.path.length] };
  }
  beginRace(index) {
    const s = this.s,
      g = this.g;
    if (!g.mount || g.mount.flight || s.bossActive || s.contract) return ui.notify('Сейчас гонка недоступна');
    let chosen = null;
    for (const [i, route] of trails.entries())
      if (index === undefined || i === index)
        route.path.forEach((q, j) => {
          const d = dist(q, g.p);
          if (!chosen || d < chosen.d) chosen = { route: i, start: j, d };
        });
    if (chosen.d > 27) {
      g.focus = trails[chosen.route].path[chosen.start];
      ui.notify('Подъедьте к отмеченным воротам и нажмите Y');
      return;
    }
    s.race = { route: chosen.route, start: chosen.start, count: 0, elapsed: 0, approach: true };
    g.focus = null;
    g.faceGoal();
    g.say('race');
    ui.notify('Пройдите первые ворота. Время пойдёт после старта.');
  }
  endRace(won) {
    const s = this.s,
      g = this.g,
      a = s.race;
    if (!a) return;
    s.race = null;
    this.crossings.visible = false;
    if (!won) {
      ui.notify('Заезд прерван');
      return;
    }
    const time = a.elapsed,
      best = s.best[a.route] || Infinity,
      record = time < best;
    s.best[a.route] = min(time, best);
    s.cups |= 1 << a.route;
    const pay = record ? 102 : 47;
    g.p.gold += pay;
    ui.audio.play('victory');
    g.say('raceWin');
    ui.notify((record ? 'Рекорд! ' : 'Финиш! ') + time.toFixed(1) + ' с · +' + pay + ' золота', 4);
    g.save(false);
  }
  raceTick(dt) {
    const s = this.s,
      a = s.race,
      g = this.g;
    const { race: r, point: q, to } = this.course();
    if (!a.approach) a.elapsed += dt;
    const arch = this.crossings;
    arch.visible = true;
    arch.position.set(q.x, surface(q.x, q.z), q.z);
    arch.rotation.y = angle(q, to);
    if (a.elapsed > r.limit) return this.endRace(false);
    if (dist(g.p, q) < 3.41) {
      if (a.approach) {
        a.approach = false;
        a.count = 1;
      } else if (++a.count > r.path.length) return this.endRace(true);
      g.mount.pace = min(100, g.mount.pace + 19);
      ui.audio.play('bell');
      g.spark(q, '#ffce56', 9);
    }
  }

  task() {
    const g = this.g,
      s = this.s,
      p = g.p;
    const task = (name, text, where, tag = 'Небесный звон') => ({ name, text, where, tag });
    if (s.race) {
      const { race, point } = this.course(),
        a = s.race;
      return task(
        race.name,
        a.approach
          ? 'Пройдите створ на старте'
          : 'Ворота ' +
              (a.count - 1) +
              ' / ' +
              race.path.length +
              ' · ' +
              max(0, race.limit - a.elapsed).toFixed(1) +
              ' с',
        point,
        'Гонка · Y отменить'
      );
    }
    const hunt = hunterTask(g);
    if (hunt) return hunt;
    if (s.bossActive) {
      const boss = s.entities.find((n) => n.final && n.hp > 0);
      return task(
        'Грозовой бык',
        boss?.ward
          ? g.mount
            ? 'Направьте стадо на Бурана и нажмите X, чтобы сбить щит.'
            : 'Разбейте щит звоном Z, парированием F или заманите Бурана в колонну.'
          : 'Щит разбит. Атакуйте! Перепрыгивайте круги и уклоняйтесь от разбега.',
        boss || chimeHill,
        'Последний звон'
      );
    }
    if (s.contract || (s.finished && (!riderQuest(g) || s.hunt?.slain)) || (g.role !== 3 && !s.legend))
      return null;
    if (p.skyTarget != null) {
      const i = world.marks.isles[p.skyTarget];
      return task(
        i.title,
        'Удерживайте W, чтобы долететь до сада. Пробел закроет планер.',
        i,
        'На крыльях ветра'
      );
    }
    if (riderQuest(g) || !s.sold) return null;
    const n = popcount(s.fragments);
    if (n < 3) {
      const place = this.portals.find((v, i) => !(s.fragments & (1 << i)));
      return task(
        place.name,
        (g.mount ? 'Оставьте корован у входа. ' : '') +
          [
            'Найдите первый осколок за аркой у водопада.',
            'Отправляйтесь к каменным цветам на западе.',
            'Поднимитесь на южный перевал к старой кузне.',
          ][place.theme],
        place,
        'Осколки звона · ' + n + ' / 3'
      );
    }
    if (!g.mount)
      return task(
        'Созовите стадо',
        'Для последнего звона нужен корован. Угоните его или нажмите Q, чтобы позвать свой.',
        g.caravans.nearest((h) => h.owned) || g.caravans.nearest()
      );
    return task(
      'Разбудите Бурана',
      'Ведите корован под большой колокол на южном холме.',
      chimeHill,
      'Небесный звон · 3 / 3'
    );
  }
  onSale(h) {
    // Keep the saddle after handing over goods. Q recalls the nearest owned herd.
    const g = this.g,
      s = this.s;
    h.owned = h.parked = true;
    h.delivery = (zoneAt(h.x, h.z) + 1) % 4;
    h.ownedAt = s.time;
    s.milk += 2;
    s.lastHerd = h.id;
    if (s.sold === 1) {
      s.hintAt = s.time + 9;
      s.milk++;
      s.courierHint = true;
    }
    this.limitHeld(h);
  }
  limitHeld(h) {
    h.ownedAt = this.s.time;
    const a = this.s.herds.filter((q) => q.owned && q !== h).sort((l, r) => r.ownedAt - l.ownedAt);
    for (const v of a.slice(2)) {
      v.owned = v.parked = v.recall = v.wedge = false;
      v.speed = 0;
      v.drive = 0;
      v.next = this.g.caravans.nearestNode(v);
    }
  }
  launch(site) {
    if (waterBound(this.g)) return;
    const g = this.g,
      p = g.p,
      v = world.marks.isles[site.isle];
    p.vy = 0;
    p.lift = max(0.264, p.lift);
    p.dance = p.gliding = false;
    p.stam = 100;
    p.launch = { top: v.y + 7, start: this.s.time };
    p.skyTarget = site.isle;
    g.s.yaw = p.yaw = angle(p, v);
    g.s.pitch = 0.04;
    g.dodge = 0;
    ui.audio.play('glide');
    g.spark(p, '#73ffdc', 22);
    ui.notify('Восходящий поток · W к острову');
  }
  collectKey(v) {
    const g = this.g,
      s = this.s,
      p = g.p;
    s.skyKeys |= 1 << v.id;
    p.skyTarget = null;
    p.gold += 45;
    p.power += 4;
    p.resonance = 100;
    g.spark(p, '#ffd856', 21);
    ui.notify(
      popcount(s.skyKeys) === 1
        ? 'Крылья для всего стада · дважды нажмите пробел верхом'
        : 'Солнечная капля · +4 к урону · +45 золота',
      4.65
    );
    g.say('bell', true);
    ui.audio.play('reward');
    g.save(false);
  }
  harvest(v) {
    const s = this.s;
    s.herbs++;
    s.forage[v.id] = s.time + 110;
    this.g.p.stam = min(100, this.g.p.stam + 14);
    this.g.spark(v, '#a5fb75', 5);
    ui.notify('Зорянка · трав в сумке ' + s.herbs);
    ui.audio.play('click');
  }
  loot(v) {
    const s = this.s,
      g = this.g;
    s.secrets |= 1 << v.id;
    s.herbs += 2;
    g.p.gold += 27;
    g.p.potions++;
    g.p.resonance = 100;
    g.spark(v, '#51ffde', 17);
    ui.notify('Тайник · 27 золота, настой, две травы и полный звон', 3);
    ui.audio.play('reward');
  }
  milk() {
    const h = this.g.mount || this.g.caravans.find(this.g.p, 3.62)?.h;
    if (!h) return ui.notify('Подойдите к корове');
    if ((h.milkAt || 0) > this.s.time)
      return ui.notify('Пусть корова отдохнёт · ' + Math.ceil(h.milkAt - this.s.time) + ' с');
    if (abs(h.speed) > 2.2) return ui.notify('Сначала остановите корован');
    h.milkAt = this.s.time + 49;
    this.s.milk++;
    this.g.p.health = min(this.g.p.maxHp, this.g.p.health + 8);
    ui.notify('Свежее молоко · в сумке ' + this.s.milk + ' · +8 здоровья');
    ui.audio.play('moo');
    this.g.say('milk', true);
  }
  offer(add) {
    const g = this.g,
      s = this.s,
      p = g.p;
    if (g.mount?.flight) return;
    const challenge = g.mount && bellChallenge(g);
    if (challenge)
      add(
        chimeHill,
        4.21,
        challenge === 'dragon' ? 'Звонница · вызвать Углекрыла' : 'Испытание · разбудить Бурана',
        'wake',
        12
      );
    if (g.mount || p.gliding || p.launch) return;
    for (const v of this.flight.isles)
      if (!(s.skyKeys & (1 << v.id)) && abs(v.y - walkingSurface(p.x, p.z) - p.lift) < 1.42)
        add(v, 2.957, 'Забрать солнечную каплю', 'jewel', 6);
    if (p.lift > 1.2) return;
    for (const v of this.flight.springs) add(v, 2.66, 'Взлететь на потоке', 'launch', 3);
    for (const v of this.fires) add(v, 2.41, 'Привал · ' + v.name, 'camp', 1.9);
    for (const v of this.flowers)
      if ((s.forage[v.id] || 0) <= s.time) add(v, 1.69, 'Собрать зорянку', 'plant', 0.12);
    for (const v of this.stones) if (!(s.secrets & (1 << v.id))) add(v, 2.23, 'Открыть тайник', 'secret', 3);
  }
  startBattle() {
    const g = this.g,
      s = this.s;
    const duel = bellChallenge(g);
    if (!duel || !g.mount) return;
    if (duel === 'dragon') return lureDragon(g);
    s.bossActive = true;
    const n = g.spawnBeast({ x: 0, z: 78.62 }, 3, true);
    n.final = true;
    n.awake = true;
    n.ward = 2;
    n.fury = false;
    s.weather.season = 3;
    s.weather.left = 72;
    s.weather.thunder = 6;
    g.focus = null;
    g.s.yaw = angle(g.p, n);
    g.mount.face = g.s.yaw;
    g.immune = 2.26;
    g.say('boss');
    ui.audio.play('thunder');
    g.save(false);
  }
  endBattle() {
    const s = this.s,
      g = this.g;
    if (!s.bossActive) return;
    s.bossActive = false;
    s.finished = true;
    s.weather.season = 4;
    s.weather.left = 127;
    s.weather.flash = 0.87;
    g.p.health = g.p.maxHp;
    g.p.bleed = 0;
    clearBurn(g);
    g.p.wounds = { arm: 0, eye: 0, leg: 0 };
    g.say('win');
    if (riderQuest(g)) s.hunt.bull = true;
    g.p.gold += 100;
    ui.notify('Буран повержен · +100 золота');
    g.save(false);
  }
  lightning() {
    const g = this.g,
      p = g.p;
    if (this.shock || g.s.bossActive || p.lift > 2) return;
    const x = p.x + 1.45 * sin(p.yaw),
      z = p.z + 1.45 * cos(p.yaw);
    const a = ringMesh(2.48, 0.133, TAU, '#ffe581', 0.96);
    a.position.set(x, surface(x, z) + 0.09, z);
    this.shock = { x, z, a, left: 1.941 };
    g.say('storm', true);
  }
  shockStep(dt) {
    let v = this.shock;
    if (!v) return;
    const g = this.g;
    v.left -= dt;
    v.a.scale.setScalar(0.86 + 0.131 * sin(v.left * 13));
    if (v.left <= 0) {
      g.spark(v, '#abfcff', 22);
      if (dist(v, g.p) < 2.56 && !g.guard) g.damage(g.p, 14);
      for (let n of this.s.entities) if (n.hp > 0 && g.hostile(n) && dist(n, v) < 4.6) g.damage(n, 62);
      g.s.weather.flash = 0.88;
      ui.audio.play('thunder');
      disposeTree(v.a);
      const p = group(world.root, v.x, surface(v.x, v.z), v.z);
      line3(
        p,
        radiant('#e3faff', 3),
        [
          [0, 0, 0],
          [1.33, 6, 0],
          [0, 5.42, 0],
          [1.91, 11, 0],
          [-0.61, 19, 1],
          [3.29, 36, 0],
        ],
        [0.067, 0.226, 0.149, 0.16, 0.188, 0.24]
      );
      this.bolt = { p, end: this.s.time + 0.178 };
      this.shock = null;
    }
  }
  tick(dt) {
    const s = this.s,
      p = this.g.p;
    const here = zoneAt(p.x, p.z);
    if (!s.visited.includes(here) && dist(p, factions[here]) < 18) {
      s.visited.push(here);
      if (this.g.role === 3 && here !== 3) ui.notify('Открыт переход · ' + factions[here].home);
    }
    if (this.g.focus && dist(p, this.g.focus) < 2.2) this.g.focus = null;
    s.windAngle += dt * (0.31 + s.weather.wind * 0.806);
    if (s.hintAt && s.time > s.hintAt) {
      if (!inside && !s.fragments && !s.race && !s.contract) {
        if (!riderQuest(this.g)) this.g.say('task', true);
        else if (!s.byre?.bell) this.g.say('ashRoad', true);
      }
      s.hintAt = null;
    }
    this.shockStep(dt);
    relayStep(this.g, dt);
    if (this.bolt && s.time > this.bolt.end) {
      disposeTree(this.bolt.p);
      this.bolt = null;
    }
    if (s.race) this.raceTick(dt);
    if (s.time > this.nestTimer) {
      this.nestTimer = s.time + 0.827;
      this.spawnWild();
    }
    if (s.companion?.id != null && !s.entities.some((n) => n.id === s.companion.id && n.hp > 0))
      s.companion = null;
  }
  paint() {
    const s = this.s,
      g = this.g,
      p = g.p,
      t = s.time,
      draw = this.flowersDraw;
    this.signals(g);
    for (const v of this.fires) {
      const distance = dist(p, v);
      v.flame.visible = v.bed.visible = v.rim.visible = distance < (lowDetail ? 24 : 67);
      const lod = distance < (lowDetail ? 4.6 : 14.5) ? 0 : distance < (lowDetail ? 14.8 : 31) ? 1 : 2;
      detailOf(v.rim, relics.get('moss'), lowDetail ? min(2, lod + 1) : lod, !lowDetail);
      for (const timber of v.benches) {
        timber.visible = distance < (lowDetail ? 38 : 79);
        if (timber.visible) detailOf(timber, relics.get('trunk'), lod, !lowDetail);
      }
      if (v.flame.visible)
        for (const q of v.flame.children)
          if (q.userData.tongue) q.visible = distance < (lowDetail ? 5.7 : 13.61);
    }
    for (const v of this.stones) {
      v.p.visible = !(s.secrets & (1 << v.id)) && dist(p, v) < 52;
      if (v.p.visible) {
        const d = dist(p, v);
        detailOf(
          v.crate,
          relics.get('crate'),
          d < (lowDetail ? 3.217 : 12) ? 0 : d < (lowDetail ? 9 : 24) ? 1 : 2,
          !lowDetail
        );
      }
      v.p.rotation.y = v.id * 2.136;
    }
    draw.geometry = lowDetail ? geo('fieldSprig', fieldSprig) : geo('sprig', makeSprig);
    draw.count = 0;
    for (const v of this.flowers) {
      const d = (v.x - p.x) ** 2 + (v.z - p.z) ** 2;
      v.spark.visible = d < 22 * 22 && (s.forage[v.id] || 0) <= t;
      if (!v.spark.visible) continue;
      v.spark.position.y = v.y + 0.518 + 0.055 * sin(t * 2.131 + v.id);
      v.spark.material.opacity =
        (0.224 - 0.141 * climate.light.value + 0.056 * sin(t * 2.97 + v.id)) *
        (1 - 0.969 * (g.restView?.weight || 0));
      this.tmp.position.set(v.x, v.y, v.z);
      this.tmp.rotation.y = v.id;
      this.tmp.updateMatrix();
      draw.setMatrixAt(draw.count++, this.tmp.matrix);
    }
    draw.instanceMatrix.needsUpdate = true;
  }
}
