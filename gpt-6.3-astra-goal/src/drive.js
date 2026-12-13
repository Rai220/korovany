'use strict';
// A second bell recruits a straggler. A rider can join up to three captured
// herds into one train; every group keeps its own load and follows the last
// animal in the group ahead of it. Nothing teleports to the destination.
const calves = [
  { x: -38, z: 31, name: 'Ириска', color: 1 },
  { x: -72, z: -18, name: 'Ёлка', color: 5 },
  { x: 43, z: -77, name: 'Снежок', color: 2 },
  { x: 69, z: 36, name: 'Крошка', color: 4 },
  { x: 6, z: 48, name: 'Шоколадка', color: 8 },
  { x: -5, z: -86, name: 'Бусинка', color: 0 },
  { x: 80, z: -10, name: 'Ромашка', color: 3 },
  { x: -64, z: 78, name: 'Морошка', color: 6 },
];
function createCalves() {
  return calves.map((raw, id) => {
    const pos = goodGround(raw.x, raw.z);
    return {
      ...cowBody(pos.x, pos.z, id * 0.629, 122 + id),
      young: true,
      name: raw.name,
      id,
      ox: pos.x,
      oz: pos.z,
      coat: raw.color,
      drive: 0,
    };
  });
}
function walkCow(q, to, dt, speed, margin, t) {
  const distance = dist(q, to);
  if (distance < margin) {
    chaseStep(q, 0, dt);
    return;
  }
  if (!q.retry || q.retry < t) {
    q.retry = t + 0.59;
    q.way = world.clear(q, to, 0.37) ? [] : world.path(q, to);
  }
  while (q.way.length && dist(q, q.way[0]) < 0.52) q.way.shift();
  const spot = q.way[0] || to,
    desired = angle(q, spot);
  q.yaw = turn(q.yaw, desired, 1 - Math.exp(-8.46 * dt));
  const len = min(distance - margin, speed * dt);
  const x = q.x,
    z = q.z;
  world.move(q, sin(desired) * len, cos(desired) * len, 0.293);
  const travelled = Math.hypot(x - q.x, z - q.z);
  if (travelled < 0.0001) q.retry = 0;
  q.drive += travelled;
  chaseStep(q, travelled / dt, dt);
}
function nearestPen(p) {
  return pens.reduce((a, b) => (dist(a, p) < dist(b, p) ? a : b));
}
function drivingPanel(g) {
  const s = g.s,
    h = g.mount,
    owned = s.herds.filter((v) => v.owned);
  const n = owned.reduce((v, w) => v + w.cows.length + 1, 0);
  const following = s.calves.filter((c) => c.rescued && !c.home);
  const mapCard = owned
    .map(
      (a) =>
        '<article style="--ink:' +
        herdHue(a.id) +
        '"><div class="label">' +
        (h === a ? 'Под седлом' : a.parked ? 'На привале' : 'В пути') +
        '</div><h3>' +
        cowName(a) +
        '</h3><p>' +
        herdCountText(a) +
        ' · ' +
        herdGoods[a.id] +
        '<br>' +
        Math.round(dist(g.p, a)) +
        ' м от Риззи<br><b>' +
        calls[a.id].name +
        '</b> · ' +
        calls[a.id].tip +
        '</p>' +
        (h === a
          ? action('shape', a.wedge ? 'Перейти в колонну' : 'Построить клин')
          : action('call-' + a.id, 'Подозвать')) +
        '</article>'
    )
    .join('');
  const herding =
    h && owned.length > 1
      ? action('convoy', s.convoy ? 'Оставить остальные стада' : 'Собрать все корованы')
      : '';
  return (
    '<div class="info">' +
    icon('herd') +
    ' ' +
    n +
    ' взрослых · ' +
    following.length +
    ' телят рядом · ' +
    popcount(s.reunited) +
    ' из 8 дома</div>' +
    '<p>Подберите заблудившихся телят клавишей E и проводите под любую арку. Взрослые стада можно вести вместе или оставлять на привале.</p>' +
    '<div class="records tri">' +
    mapCard +
    '</div><div class="actions two">' +
    herding +
    (h
      ? action('useCall', icon(calls[h.id].icon) + callStatus(g, h).desc) +
        action('rideOff', 'Спешиться') +
        action('milk', 'Подоить') +
        action('raceToggle', s.race ? 'Закончить гонку' : 'Начать заезд') +
        action('lootHerd', 'Забрать груз')
      : '') +
    (s.reunited !== 255 ? action('missing', 'Найти телёнка') : '') +
    (g.role === 2 ? action('orders', 'Приказы войску') : '') +
    action('herdIndex', 'Все корованы') +
    action('back', 'Вернуться') +
    '</div>'
  );
}
function driveAction(gui, key) {
  const g = game,
    s = g.s,
    h = g.mount;
  if (!g || inside) return false;
  switch (key) {
    case 'herdIndex':
      gui.page = 1;
      gui.open('journal');
      return true;
    case 'orders':
      gui.open('orders');
      return true;
    case 'herds':
      gui.open('herds');
      return true;
    case 'useCall':
      gui.close();
      useHerdCall(g);
      return true;
    case 'shape':
      gui.close();
      g.caravans.horn();
      return true;
    case 'rideOff':
      gui.close();
      g.caravans.leave();
      return true;
    case 'milk':
      gui.close();
      g.tales.milk();
      return true;
    case 'raceToggle':
      gui.close();
      if (s.race) g.tales.endRace(false);
      else g.tales.beginRace();
      return true;
    case 'lootHerd':
      gui.close();
      g.caravans.rob();
      return true;
    case 'convoy':
      if (!h) return true;
      s.convoy = !s.convoy;
      for (const q of s.herds)
        if (q.owned && q !== h) {
          q.parked = !s.convoy;
          q.recall = false;
          g.caravans.routes.delete(q);
        }
      if (s.convoy) g.say('train', true);
      gui.close();
      gui.audio.play('bell');
      gui.notify(s.convoy ? 'Корованы идут цепочкой' : 'Остальные стада ждут на месте');
      return true;
    case 'missing': {
      let c = s.calves.filter((v) => !v.home && !v.rescued).sort((a, b) => dist(a, g.p) - dist(b, g.p))[0];
      if (!c) c = nearestPen(g.p);
      placePin(c);
      return true;
    }
  }
  if (key.startsWith('call-')) {
    const q = s.herds[+key.split('-')[1]];
    if (q?.owned && q !== h) {
      q.parked = false;
      q.recall = true;
      g.caravans.routes.delete(q);
      gui.close();
      gui.audio.play('cowbell');
      g.focus = q;
      gui.notify('К вам бежит ' + cowName(q));
    }
    return true;
  }
  return false;
}
Korovans.prototype.youngStep = function (dt) {
  const g = this.g,
    s = g.s,
    p = g.p;
  let front = g.mount?.cows.at(-1) || p;
  for (const v of s.calves) {
    if (v.home) continue;
    if (v.rescued) {
      const gap = dist(v, front);
      walkCow(v, front, dt, clamp(gap * 2.71, 2, 11.7), front === p ? 1.52 : 1.82, s.time);
      front = v;
    } else if (dist(p, v) < 44) {
      const q = { x: v.ox + sin(0.22 * s.time + v.id) * 1.42, z: v.oz + cos(0.32 * s.time) * 1.218 };
      if (world.clear(v, q, 0.44)) walkCow(v, q, dt, 0.58, 0.54, s.time);
      if (dist(p, v) < 4.17) v.yaw = turn(v.yaw, angle(v, p), 1 - Math.exp(-dt * 4));
    }
  }
};
Korovans.prototype.youngPrompt = function (add) {
  const g = this.g,
    p = g.p,
    s = g.s;
  if (p.gliding || p.launch || p.lift > 1.33 || g.mount?.flight || s.race) return;
  for (const v of s.calves)
    if (!v.home && !v.rescued && dist(v, p) < 2.824 && world.clear(p, v, 0.027))
      add(v, 2.823, 'Позвать телёнка · ' + v.name, 'rescue', 4.2);
  const yard = nearestPen(p);
  if (dist(yard, p) < 3.57 && s.calves.some((v) => v.rescued && !v.home && dist(v, yard) < 21.41))
    add(yard, 3.57, 'Вернуть телят домой', 'reunion', 6);
};
Korovans.prototype.rescue = function (v, called = false) {
  const s = this.g.s;
  if (v.rescued || v.home) return;
  v.rescued = true;
  v.retry = 0;
  if (!called) this.g.say('calf', true);
  ui.audio.play('calf');
  ui.notify(v.name + ' идёт за вами · проводите под арку');
  this.g.focus = nearestPen(this.g.p);
  this.g.findPrompt();
};
Korovans.prototype.reunite = function (pen, combined = false) {
  const g = this.g,
    s = g.s,
    p = g.p;
  const kids = s.calves.filter((v) => v.rescued && !v.home && dist(v, pen) < 21.41);
  for (const v of kids) {
    v.home = true;
    s.reunited |= 1 << v.id;
    const i = pens.indexOf(pen);
    const where = goodGround(
      pen.x + Math.sign(pen.x) * (3.28 + v.id * 0.83),
      pen.z + Math.sign(pen.z) * (1.85 + v.id * 0.31)
    );
    Object.assign(v, where, { trot: 0, ox: where.x, oz: where.z, yaw: -Math.sign(pen.x) * 1.16, stable: i });
  }
  if (!kids.length) return 0;
  p.gold += 32 * kids.length;
  p.maxHp += 2 * kids.length;
  p.health = min(p.maxHp, p.health + 12 * kids.length);
  g.focus = null;
  ui.audio.play('reward');
  const count = popcount(s.reunited);
  ui.notify('Телят дома ' + count + ' / 8 · +' + 32 * kids.length + ' золота', 3);
  if (count === 8) g.say('everyCalf', true);
  else if (!combined) g.say('kidsHome', true);
  if (count === 8) {
    s.perks.crown = true;
    ui.notify('Все телята дома · бубенцы больше не тратят силы на таран', 4);
  }
  if (!combined) {
    g.findPrompt();
    g.save(false);
  }
  return kids.length;
};
Korovans.prototype.convoyTarget = function (h) {
  const g = this.g;
  if (!g.s.convoy || !g.mount || !h.owned || h === g.mount) return null;
  const train = [
    g.mount,
    ...this.herds.filter((a) => a.owned && a !== g.mount).sort((a, b) => b.ownedAt - a.ownedAt),
  ];
  return train[train.indexOf(h) - 1].cows.at(-1);
};
Korovans.prototype.halt = function () {
  const g = this.g;
  g.s.convoy = false;
  for (const h of this.herds)
    if (h.owned) {
      h.parked = true;
      h.recall = false;
      h.speed = 0;
      this.routes.delete(h);
    }
};

// Offset the entire itinerary, not just the leader. Opposing groups use
// different sides of each bridge, with a capped miter at the junctions.
const droveRoads = lanes.map((path) =>
  path.map((v, i) => {
    const before = path[(i + path.length - 1) % path.length],
      after = path[(i + 1) % path.length];
    const a = angle(before, v),
      b = angle(v, after),
      scale = 0.82 / max(0.95, 1 + cos(b - a));
    return { x: v.x - (cos(a) + cos(b)) * scale, z: v.z + (sin(a) + sin(b)) * scale };
  })
);
function pressurePair(a, b, pinnedA, pinnedB) {
  const dx = b.x - a.x,
    dz = b.z - a.z;
  if (abs(dx) > 2.61 || abs(dz) > 2.61 || abs(a.lift - b.lift) > 0.89) return;
  const cs = cos(a.yaw),
    sn = sin(a.yaw),
    aligned = abs(cos(a.yaw - b.yaw));
  const across = cs * dx - sn * dz,
    along = sn * dx + cs * dz;
  const width = 0.821 + (1 - aligned) * 0.47,
    extent = 1.941 - (1 - aligned) * 0.53;
  if (abs(across) >= width || abs(along) >= extent) return;
  const squeeze = (1 - (abs(along) / extent) ** 3) ** (1 / 3) * width - abs(across);
  if (squeeze <= 0.001) return;
  const side = abs(across) < 0.021 ? (b.tag > a.tag ? 1 : -1) : Math.sign(across);
  const ex = cs * squeeze * side,
    ez = -sn * squeeze * side;
  const slide = (q, x, z) => {
    const ox = q.x,
      oz = q.z;
    world.move(q, x, z, q.cows ? 0.486 : 0.338);
    if (abs(q.x - ox) + abs(q.z - oz) < 0.001) return false;
    return true;
  };
  const share = pinnedA ? 1 : pinnedB ? 0 : 0.5;
  if (!pinnedB) slide(b, share * ex, share * ez);
  if (!pinnedA) slide(a, (share - 1) * ex, (share - 1) * ez);
}
Korovans.prototype.traffic = function () {
  const g = this.g;
  if (!this.crowd) this.crowd = this.live.map((h) => [h, ...h.cows]);
  for (let i = 0; i < this.crowd.length; i++) {
    const l = this.crowd[i],
      a = l[0];
    if (a.flight) continue;
    for (let j = i + 1; j < this.crowd.length; j++) {
      const r = this.crowd[j],
        b = r[0];
      if (b.flight || abs(a.x - b.x) > 37 || abs(a.z - b.z) > 37) continue;
      const aLive = a === g.mount || (g.s.contract && a === this.courier);
      const bLive = b === g.mount || (g.s.contract && b === this.courier);
      for (const v of l)
        for (const w of r) {
          const fixV = aLive || (v === a && a.parked && !bLive);
          const fixW = bLive || (w === b && b.parked && !aLive);
          if (fixV && fixW) continue;
          pressurePair(v, w, fixV, fixW);
        }
    }
  }
};
