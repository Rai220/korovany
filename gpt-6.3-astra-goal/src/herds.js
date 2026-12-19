'use strict';
// A cow caravan keeps its own route index, hooves, breadcrumbs, load and owner.
// First four circuits join the three bridges, the rest encircle the uplands.
const lanes = [
  [
    [0, 0],
    [-28, 28],
    [-48, 28],
    [-48, -28],
    [-28, -28],
  ],
  [
    [0, 0],
    [28, -28],
    [48, -28],
    [48, 28],
    [28, 28],
  ],
  [
    [-48, -28],
    [-28, -28],
    [0, 0],
    [-28, 28],
    [-48, 28],
  ],
  [
    [48, 28],
    [28, 28],
    [0, 0],
    [28, -28],
    [48, -28],
  ],
  [
    [-48, -28],
    [-69, -28],
    [-80, -41],
    [-80, -65],
    [-64, -77],
    [-34, -77],
    [-21, -65],
    [-21, -38],
    [-28, -28],
  ],
  [
    [48, -28],
    [69, -28],
    [80, -41],
    [80, -65],
    [64, -77],
    [34, -77],
    [21, -65],
    [21, -38],
    [28, -28],
  ],
  [
    [48, 28],
    [69, 28],
    [80, 41],
    [80, 65],
    [64, 77],
    [34, 77],
    [21, 65],
    [21, 38],
    [28, 28],
  ],
  [
    [-48, 28],
    [-69, 28],
    [-80, 41],
    [-80, 65],
    [-64, 77],
    [-34, 77],
    [-21, 65],
    [-21, 38],
    [-28, 28],
  ],
  [
    [-28, -28],
    [-21, -38],
    [-21, -48],
    [21, -48],
    [21, -38],
    [28, -28],
    [0, 0],
  ],
  [
    [28, 28],
    [21, 38],
    [21, 48],
    [-21, 48],
    [-21, 38],
    [-28, 28],
    [0, 0],
  ],
  [
    [-48, 28],
    [-48, -28],
    [-69, -28],
    [-81, -15],
    [-81, 15],
    [-69, 28],
  ],
  [
    [48, -28],
    [48, 28],
    [69, 28],
    [81, 15],
    [81, -15],
    [69, -28],
  ],
].map((path) => path.map(([x, z]) => ({ x, z })));
const pens = [
  { x: -45, z: -28, title: 'Лесная сыроварня' },
  { x: 45, z: -28, title: 'Белая застава' },
  { x: 45, z: 28, title: 'Медный склон' },
  { x: -45, z: 28, title: 'Молочный двор' },
];
function laneDistance(x, z) {
  const a = abs(x),
    b = abs(z);
  if (a < 17 && b < 43) return 50;
  const seg = (x1, z1, x2, z2) => {
    const u = x2 - x1,
      v = z2 - z1;
    const k = clamp(((a - x1) * u + (b - z1) * v) / (u * u + v * v), 0, 1);
    return (a - x1 - k * u) ** 2 + (b - z1 - k * v) ** 2;
  };
  return sqrt(
    min(
      seg(48, 28, 69, 28),
      seg(69, 28, 80, 41),
      seg(80, 41, 80, 65),
      seg(80, 65, 64, 77),
      seg(64, 77, 34, 77),
      seg(34, 77, 21, 65),
      seg(21, 65, 21, 38),
      seg(21, 38, 28, 28),
      seg(0, 48, 21, 48),
      seg(69, 28, 81, 15),
      seg(81, 15, 81, 0)
    )
  );
}
const cowBody = (x, z, yaw, tag) => ({ x, z, yaw, tag, lift: 0, vy: 0, stride: tag * 4.7, trot: 0 });
function lineUp(h, reset = false, track = false) {
  // Trace backwards along the road, including bends. Extending a tangent
  // through the previous corner could spawn the middle cow inside a cliff.
  h.trail = [];
  const path = lanes[roadOf(h)];
  let j = h.next,
    x = h.x,
    z = h.z;
  let dx = -sin(h.yaw),
    dz = -cos(h.yaw),
    available = track ? 0 : Infinity;
  for (let i = 0; i <= 72; i++) {
    h.trail.push({ x, z, lift: 0 });
    let rest = 0.32;
    while (rest > 1e-6) {
      if (available < 1e-6) {
        j = (j + path.length - 1) % path.length;
        const v = path[j];
        available = Math.hypot(v.x - x, v.z - z);
        if (available < 1e-6) continue;
        dx = (v.x - x) / available;
        dz = (v.z - z) / available;
      }
      const step = min(available, rest);
      x += step * dx;
      z += step * dz;
      rest -= step;
      available -= step;
    }
  }
  if (reset)
    h.cows.forEach((q, i) => {
      const at = (i + 1) * 8;
      Object.assign(q, h.trail[at], { yaw: angle(h.trail[at], h.trail[at - 1]), vy: 0 });
    });
}
function openRoads() {
  return lanes.map((lane, id) => {
    const { x, z } = lane[0],
      yaw = angle(lane[0], lane[1]),
      next = 1,
      wait = 0;
    const h = {
      ...cowBody(x, z, yaw, id),
      id,
      next,
      wait,
      looted: 0,
      travel: 0,
      cows: [],
      trail: [],
      speed: 0,
      owned: false,
      parked: false,
      pace: 100,
      rush: 0,
      bell: 0,
      wedge: false,
      delivery: -1,
      drive: 0,
      chargeCD: 0,
      heading: 0,
    };
    for (let j = 0; j < herdSize(h) - 1; j++) h.cows.push(cowBody(0, 0, yaw, 12 + id * 7 + j));
    lineUp(h, true, true);
    return h;
  });
}
function drawPens(root) {
  const p = group(root),
    circles = [];
  for (const [i, q] of pens.entries()) {
    const y = surface(q.x, q.z),
      a = group(p, q.x, y, q.z);
    const color = ['#35513c', '#1a3351', '#722420', '#753526'][i],
      gold = '#c09655',
      wood = '#583e2b';
    for (const s of [-1, 1]) {
      const b = group(a, 0, 0, 3.28 * s);
      const brass = '#ad8041',
        iron = '#463929';
      clad(cyl(b, wood, 0, 1.966, 0, 0.123, 0.182, 4.391, 11), inlay.beam);
      for (const h of [0.17, 0.621, 2.671, 3.678, 4.123]) {
        cyl(b, iron, 0, h, 0, 0.191, 0.202, 0.119, 12);
        cyl(b, brass, 0, h + 0.067, 0, 0.193, 0.21, 0.034, 12);
      }
      clad(cyl(b, '#656055', 0, 0.144, 0, 0.253, 0.343, 0.559, 8), inlay.sandstone);
      cyl(b, gold, 0, 4.344, 0, 0.017, 0.164, 0.49, 10);
      // The pennant used to be a solid orange box at eye height.
      // Hang it above the reins and keep the side approach open.
      const arm = group(b, 0, 4.072, s * 0.544);
      arm.rotation.y = s * PI * 0.5;
      banner(arm, i, 0, 0, 0, 0.847, 1.413);
      clad(rod(b, iron, [0, 3.518, 0], [0, 4.06, s * 0.716], 0.041), inlay.beam);
      rock(b, brass, 0, 4.062, s * 1.069, 0.07, 0.07, 0.09, 1);
      for (const k of [-1, 1]) {
        cyl(b, wood, k * 2.242, 0.573, 0, 0.082, 0.133, 1.67);
        for (const top of [0.43, 1]) box(b, '#825335', k * 1.14, top, 0, 2.41, 0.125, 0.097);
      }
      rod(b, wood, [0, 2.78, 0], [0, 3.99, -1.32 * s], 0.098);
    }
    line3(
      a,
      wood,
      [
        [0, 3.421, -3.65],
        [0, 4.54, 0],
        [0, 3.421, 3.65],
      ],
      0.164
    );
    for (let j = -4; j <= 4; j++) {
      const u = j * 0.647,
        y1 = 4.4 - abs(u) * 0.27;
      faces(a, j % 2 ? color : gold, [
        [0, y1, u - 0.276],
        [0, y1, u + 0.276],
        [0, y1 - 0.54, u],
      ]);
    }
    const bronze = '#965a21';
    const bell = group(a, 0, 4.39, 0);
    clad(cyl(bell, '#513428', 0, -0.114, 0, 0.066, 0.084, 0.514, 9), inlay.beam);
    lathe(
      bell,
      bronze,
      [
        [-0.719, 0.349],
        [-0.655, 0.371],
        [-0.616, 0.309],
        [-0.452, 0.247],
        [-0.279, 0.217],
        [-0.211, 0.155],
        [-0.117, 0.053],
      ],
      18
    );
    for (const [y, r] of [
      [-0.655, 0.388],
      [-0.567, 0.314],
      [-0.303, 0.232],
    ])
      cyl(bell, gold, 0, y, 0, r, r, 0.037, 17);
    rock(bell, '#bf813e', 0, -0.76, 0, 0.101, 0.13, 0.101, 1);
    const circle = ringMeshForPen(root, q, color);
    circles.push(circle);
  }
  bakeCraft(p, 'town');
  return circles;
}
function ringMeshForPen(p, q, color) {
  const b = new T.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.51,
    side: T.DoubleSide,
    depthWrite: false,
  });
  b.userData.dispose = true;
  // A planar, unlit hoop does not need separate back/front passes.
  b.forceSinglePass = true;
  const m = new T.Mesh(new T.RingGeometry(3.385, 3.434, 80), b);
  m.position.set(q.x, surface(q.x, q.z) + 0.075, q.z);
  m.rotation.x = -PI / 2;
  p.add(m);
  return m;
}
const cowName = (h) => herdNames[h.id];
function seatHeight(h, t) {
  return walkingSurface(h.x, h.z) + h.lift + ungulates[livestockKind(h)][2] + 0.145 + saddleBob(h, t);
}
class Korovans {
  constructor(g) {
    this.g = g;
    this.paint = new CowPainter(world.root);
    this.pads = drawPens(world.root);
    this.routes = new Map();
    this.chargeHits = new Set();
    this.soundAt = this.reverseAt = this.followUntil = this.lookUntil = 0;
    resetRoadbook(g);
    this.refreshRoads();
  }
  get herds() {
    return this.g.s.herds;
  }
  get courier() {
    return this.herds[this.g.s.courier];
  }
  nearest(filter = () => true) {
    const p = this.g.p;
    let best = Infinity,
      target = null;
    for (const h of this.live)
      if (filter(h)) {
        const d = dist(p, h);
        if (d < best) {
          best = d;
          target = h;
        }
      }
    return target;
  }
  find(p = this.g.p, r = 3.11) {
    let candidate = null,
      d = r;
    for (const h of this.live) {
      if (dist(h, p) > 25) continue;
      for (const q of [h, ...h.cows]) {
        const now = dist(p, q);
        if (now < d && world.clear(p, q, 0.1)) {
          candidate = { h, q };
          d = now;
        }
      }
    }
    return candidate;
  }
  offer(add) {
    const g = this.g,
      h = g.mount;
    if (h) {
      if (h.flight) {
        add(h, 2, h.flight.mode === 'land' ? 'Снижение' : 'Посадить корован', 'land', 21);
        return;
      }
      if (windPad(h) && !g.s.race && !g.s.bossActive) add(h, 2, 'Взлететь всем корованом', 'fly', 4);
      const pen = pens.find((v) => dist(g.p, v) < 3.62);
      if (pen && !h.looted && h.drive >= 9 && !g.s.race) {
        const a = this.arrivals(pen),
          n = a.batch.length;
        const qty = g.s.convoy ? n + ' из ' + a.total : 'корован';
        add(pen, 3.62, 'Сдать ' + qty + ' · +' + a.price + ' зол.', 'cash', 9);
      }
      add(h, 2, 'Спешиться', 'leave', 1);
      return;
    }
    const found = this.find(g.p, 4.42);
    if (!found || g.p.gliding || g.p.lift > 2.35) return;
    const q = found.q,
      a = found.h;
    const label = a.owned
      ? 'Оседлать'
      : g.s.contract && this.courier === a
        ? 'Сорвать заказ и угнать'
        : 'Угнать корован';
    add(q, 4.42, label + ' · ' + cowName(a), 'ride', a === this.courier && g.s.contract ? -1 : 2.2);
  }
  hijack(h, q) {
    const g = this.g,
      s = g.s,
      p = g.p;
    if (!h.active || g.dodge || g.sliding || p.launch) return;
    if (s.contract && h === this.courier) g.endEscort(false);
    else if (s.contract) g.endEscort(false, 'Охрана прекращена');
    if (q !== h) {
      // Promote the intercepted animal. The others follow the new leader in physical order.
      for (const key of ['x', 'z', 'tag', 'yaw', 'stride', 'lift', 'trot', 'vy'])
        [h[key], q[key]] = [q[key], h[key]];
      const remaining = h.cows.slice();
      h.cows = [];
      let a = h;
      while (remaining.length) {
        remaining.sort((l, r) => dist(l, a) - dist(r, a));
        a = remaining.shift();
        h.cows.push(a);
      }
      h.trail = [h, ...h.cows].map((v) => ({ x: v.x, z: v.z, lift: v.lift }));
    }
    startSaddle(g, true);
    const silent = p.stealth;
    p.stealth = false;
    const fresh = !h.owned;
    if (fresh) {
      p.thefts++;
      h.drive = 0;
      h.delivery =
        h.id === 0 && s.sold === 0
          ? 3
          : (pens
              .map((u, i) => [i, dist(u, h)])
              .filter((v) => v[1] >= 18)
              .sort((a, b) => a[1] - b[1])[0]?.[0] ?? 0);
      this.stolen(h);
      if (h.id === 0 && s.sold === 0) h.yaw = angle(h, pens[3]);
      if (!g.saga?.marked(h) && !silent && !s.perks.licence && (p.thefts > 1 || g.role !== 3))
        this.pursuit(h);
    }
    h.owned = true;
    if (!g.saga?.marked(h)) g.tales?.limitHeld(h);
    h.parked = false;
    h.recall = false;
    h.speed = h.heading = 0;
    this.followUntil = this.lookUntil = this.reverseAt = 0;
    this.soundAt = s.time + 0.055;
    h.bell = s.time + 3.416;
    h.wait = 0;
    s.mounted = h.id;
    s.lastHerd = h.id;
    p.dance = p.gliding = p.swimming = false;
    p.skyTarget = null;
    p.launch = null;
    Object.assign(p, { x: h.x, z: h.z, yaw: h.yaw, lift: h.lift, vy: h.vy });
    h.seatY = seatHeight(h, s.time);
    g.guard = false;
    g.attackTime = g.combatPose = 0;
    g.focus = null;
    g.target = null;
    s.yaw = h.yaw;
    s.pitch = 0.119;
    g.immune = max(1.34, g.immune);
    ui.audio.play('moo');
    ui.notify(
      (fresh ? 'Корован угнан!  ' : 'В седле · ') + cowName(h) + ' и ещё ' + h.cows.length + ' ' + 'коровы',
      2.52
    );
    g.findPrompt();
    if (g.saga?.hijack(h, fresh)) return;
    if (hunterReady(g) && s.fragments === 7 && !s.bossActive) g.say('ashHerd', true);
    else if (fresh) g.say(silent ? 'stealth' : p.thefts === 2 && !s.perks.licence ? 'escape' : 'steal');
  }
  stolen(h) {
    const g = this.g;
    g.s.collection |= 1 << h.id;
    if (g.role === 0 && g.s.stage === 1) {
      g.s.stage = 2;
      g.reinforce(3);
    }
  }
  pursuit(h) {
    const g = this.g;
    if (g.s.entities.filter((n) => n.type === 'chaser' && n.hp > 0).length >= 4) return;
    for (const i of [-1, 1]) {
      const n = g.spawn(
        {
          x: clamp(h.x - sin(h.yaw) * 7 + 3 * i, 2 - EDGE, EDGE - 2),
          z: clamp(h.z - cos(h.yaw) * 8 + 3 * i, 2 - EDGE, EDGE - 2),
        },
        4,
        'chaser'
      );
      n.hunter = true;
      n.until = g.s.time + 21;
    }
  }
  leave(quiet = false) {
    const g = this.g,
      s = g.s,
      p = g.p,
      h = g.mount;
    if (!h) return;
    if (h.flight && !quiet) {
      h.flight.mode = 'land';
      return;
    }
    if (quiet && h.flight) {
      h.flight = null;
      h.wedge = !!h.wedgeBefore;
      lineUp(h, false);
    }
    if (h.lift - world.support(h) > 0.25 && !quiet) return ui.notify('Сначала приземлитесь');
    if (!quiet) startSaddle(g, false);
    this.halt();
    s.mounted = -1;
    h.speed = h.heading = h.rush = 0;
    h.parked = true;
    h.face = null;
    p.lift = p.vy = 0;
    for (let i = 0; i < 18; i++) {
      const yaw = h.yaw + PI / 2 + i * 2.4;
      const x = clamp(h.x + sin(yaw) * 1.65, -EDGE, EDGE),
        z = clamp(h.z + cos(yaw) * 1.65, -EDGE, EDGE);
      if (!world.near(x, z, 0.44)) {
        p.x = x;
        p.z = z;
        break;
      }
    }
    if (!quiet) {
      ui.notify(cowName(h) + ' ждёт здесь · Q позвать');
      ui.audio.play('bell');
    }
    if (s.race) g.tales?.endRace(false);
    g.findPrompt();
  }
  rob() {
    const g = this.g,
      p = g.p,
      h = g.mount || this.find(p, 4.42)?.h;
    if (!h) return ui.notify('Подойдите к коровану');
    if (h.looted > 0) return ui.notify('Тюки опустели · новый груз через ' + Math.ceil(h.looted) + ' с');
    if (g.s.contract && h === this.courier) g.endEscort(false);
    this.stolen(h);
    h.looted = 85;
    p.loot++;
    p.gold += 46;
    p.potions++;
    this.pursuit(h);
    g.say('rob');
    ui.notify(cowName(h) + ' · +46 золота и настой. За вами погоня!');
    ui.audio.play('reward');
    if (g.focus === h) g.focus = null;
  }
  price(h, pen) {
    const g = this.g;
    return (
      38 +
      6 * h.cows.length +
      (pen === pens[h.delivery] ? 32 : 0) +
      min(32, floor(h.drive * 0.34)) +
      (g.s.perks?.trade ? 24 : 0) +
      (giftLive(g, 11) ? 50 : 0)
    );
  }
  arrivals(pen) {
    const g = this.g,
      h = g.mount;
    const rest = g.s.convoy
      ? g.s.herds.filter((v) => v.owned && h !== v).sort((a, b) => b.ownedAt - a.ownedAt)
      : [];
    const batch = [h];
    let price = this.price(h, pen),
      front = h;
    for (const v of rest) {
      const trail = [front, ...front.cows];
      const tail = trail.at(-1);
      // A train may be 35 m long. Check each link instead of an arbitrary
      // payout radius, so the rear cannot collect a fee across the river.
      if (dist(v, tail) > 4.67 || trail.some((q, i) => i && dist(q, trail[i - 1]) > 5.35)) break;
      if (!v.looted && v.drive >= 9) {
        batch.push(v);
        price += this.price(v, pen);
      }
      front = v;
    }
    return { batch, price, total: 1 + rest.filter((v) => !v.looted).length };
  }
  sell(pen) {
    const g = this.g,
      p = g.p,
      s = g.s,
      h = g.mount;
    if (!h || h.looted > 0 || h.drive < 9 || dist(p, pen) > 3.64) return;
    const { batch, price: value } = this.arrivals(pen);
    for (const v of batch.slice(1)) {
      s.sold++;
      v.looted = 42;
      v.drive = 0;
      v.delivery = (pens.indexOf(pen) + 1) % 4;
    }
    const kids = this.reunite(pen, true);
    p.gold += value;
    p.potions += 1 + (s.errands[3] === 3 ? batch.length : 0);
    s.sold++;
    s.yards |= 1 << pens.indexOf(pen);
    if (giftLive(g, 11)) h.charm.until = s.time;
    this.leave(true);
    h.owned = h.parked = h.wedge = false;
    h.delivery = -1;
    h.looted = 42;
    h.wait = 4;
    h.drive = 0;
    h.next = this.nearestNode(h);
    g.focus = null;
    g.spark(p, '#ffdc70', 17);
    ui.audio.play('reward');
    ui.notify(
      pen.title +
        ' · +' +
        value +
        ' золота и настой' +
        (kids ? ' · телят дома ' + popcount(s.reunited) + '/8' : ''),
      3
    );
    g.say?.('sale');
    g.tales?.onSale(h);
    g.saga?.sale(h);
    g.save(false);
  }
  nearestNode(h) {
    return closestRoadNode(h);
  }
  horn() {
    const g = this.g,
      s = g.s,
      p = g.p,
      h = g.mount;
    if (h) {
      h.wedge = !h.wedge;
      ui.notify(h.wedge ? 'Строй клином · широкий таран' : 'Гуськом · для узких дорог');
      ui.audio.play('bell');
    } else {
      let a = this.nearest((v) => v.owned);
      if (!a) {
        g.focus = this.nearest();
        g.faceGoal();
        return ui.notify('Ближайший корован · E рядом с любой коровой');
      }
      a.recall = true;
      a.parked = false;
      this.routes.delete(a);
      g.say('horn');
      g.focus = a;
      ui.notify('На зов бежит ' + cowName(a));
      ui.audio.play('bell');
    }
  }
  charge(usingCall = false) {
    const h = this.g.mount;
    if (!h) return;
    const iron = giftLive(this.g, 10);
    if (h.chargeCD > 0 || (!iron && !this.g.s.perks.crown && h.pace < 18))
      return ui.notify('Дайте стаду передохнуть');
    h.rush = 0.92;
    h.chargeCD = iron ? 1.56 : 3.25;
    if (!iron && !this.g.s.perks.crown) h.pace -= 18;
    this.chargeHits.clear();
    this.g.immune = max(1, this.g.immune);
    this.g.shake = 0.082;
    if (!usingCall) this.g.say('charge');
    ui.audio.play('stampede');
    ui.audio.play('moo');
  }
  jump() {
    const h = this.g.mount;
    if (!h || waterBound(this.g, h)) return;
    if (h?.flight) {
      h.flight.mode = h.flight.mode === 'land' && h.pace > 10 ? 'glide' : 'land';
      return;
    }
    if (
      !this.g.saga?.run &&
      h &&
      (windPad(h) || (h.lift > 0.013 && h.vy > 0)) &&
      beginWind(this.g, h, windPad(h))
    )
      return;
    if (h && h.lift < world.support(h) + 0.015 && h.pace > 7) {
      h.vy = 6.81;
      h.lift += 0.017;
      h.pace -= 7;
      ui.audio.play('bell');
    }
  }

  drive(dt, h) {
    const g = this.g,
      s = g.s,
      p = g.p;
    if (h.flight) return ringFlight(g, h, dt);
    const old = h.speed;
    if (!g.saga?.guide(h, dt)) driveReins(this, h, dt);
    const x = h.x,
      z = h.z;
    world.move(h, sin(h.yaw) * h.speed * dt, cos(h.yaw) * h.speed * dt, 0.56);
    const distance = Math.hypot(h.x - x, h.z - z);
    if (distance < abs(h.speed * dt) * 0.1 && abs(h.speed) > 2.3) {
      if (abs(old) > 5) {
        ui.audio.play('bump');
        g.shake = 0.12;
      }
      h.speed *= 0.28;
      h.rush = 0;
    }
    h.drive += distance;
    p.rideMeters += distance;
    h.vy -= dt * 16.8;
    h.lift += h.vy * dt;
    const floorY = world.support(h);
    if (h.lift <= floorY) {
      h.lift = floorY;
      h.vy = 0;
    }
    p.x = h.x;
    p.z = h.z;
    p.lift = h.lift;
    p.vy = h.vy;
    p.yaw = h.yaw;
    if (h.rush > 0) {
      for (const n of s.entities) {
        if (
          n.hp <= 0 ||
          !g.hostile(n) ||
          this.chargeHits.has(n) ||
          (n.dragon && !['down', 'lunge', 'claw'].includes(n.mode))
        )
          continue;
        if (dist(n, h) < 2.02 || h.cows.some((c) => dist(c, n) < 1.53)) {
          this.chargeHits.add(n);
          g.damage(n, (s.perks?.ram ? 125 : 76) * (giftLive(g, 10) ? 2 : 1), true, null, 'charge');
          if (!n.dragon) {
            world.move(n, 1.7 * sin(h.yaw), 1.7 * cos(h.yaw));
            n.delay = 0;
            n.cool = 1.2;
          }
          g.shake = 0.132;
        }
      }
    }
  }
  autopilot(h, dt) {
    const g = this.g,
      path = droveRoads[roadOf(h)],
      lead = this.convoyTarget(h),
      to = lead || (h.recall ? g.p : path[h.next]);
    h.wait = max(0, h.wait - dt);
    h.speed = 0;
    if (lead && dist(h, lead) < 2.67) return;
    if (!lead && (h.parked || h.wait > 0)) return;
    if (!lead && h.recall && dist(h, to) < 2.9) {
      h.recall = false;
      h.parked = true;
      if (g.focus === h) g.focus = null;
      ui.audio.play('moo');
      return;
    }
    if (!lead && !h.recall && dist(h, to) < 0.3) {
      h.next = (h.next + 1) % path.length;
      h.wait = (1 + ((h.id + h.next) % 3)) * 1.2;
      this.routes.delete(h);
      return;
    }
    let c = this.routes.get(h);
    if (!c || c.expires < g.s.time || c.to !== to) {
      c = {
        expires: g.s.time + (lead || h.recall ? 0.52 : 2.29),
        to,
        way: world.clear(h, to, 0.57) ? [] : world.path(h, to),
      };
      this.routes.set(h, c);
    }
    while (c.way.length && dist(c.way[0], h) < 0.64) c.way.shift();
    let a = angle(h, c.way[0] || to);
    h.yaw = turn(h.yaw, a, 1 - Math.exp(-dt * 5.7));
    h.speed =
      (lead
        ? clamp((dist(h, to) - 2.51) * 5.11, 1.6, 12.78)
        : h.recall
          ? 7.8
          : h.looted
            ? 2.65
            : 1.49 + (h.id % 4) * 0.161) * max(0, cos(h.yaw - a));
    let x = h.x,
      z = h.z;
    world.move(h, sin(a) * h.speed * dt, cos(a) * h.speed * dt, 0.46);
    if (abs(h.x - x) + abs(h.z - z) < 0.00005 && h.speed > 0.1) {
      c.expires = 0;
      h.stuck = (h.stuck || 0) + dt;
      if (h.stuck > 2.2) {
        h.next = (h.next + 1) % path.length;
        h.stuck = 0;
        if (h.recall) {
          h.parked = true;
          h.recall = false;
          ui.notify('Дорога закрыта · корован ждёт у метки');
        }
      }
    } else h.stuck = 0;
  }
  follow(h, dt, mounted) {
    // Sample the actual path by arc length. A turn travels down the file and
    // every cow jumps at the same obstacle as the leader, at its own time.
    if (h.flight) {
      h.cows.forEach((q, i) => followWind(h, q, i, dt, this.g.s.time));
      return;
    }
    h.wing = (h.wing || 0) * Math.exp(-dt * 6);
    const points = h.trail,
      first = points[0];
    if (dist(h, first) > 0.24) points.unshift({ x: h.x, z: h.z, lift: h.lift });
    if (points.length > 105) points.length = 105;
    let prev = h,
      k = 0,
      offset = 0,
      front = h;
    const fan = h.wedge && (mounted || h.parked || h.recall);
    for (let i = 0; i < h.cows.length; i++) {
      if (h.cows[i].wing > 0.034) {
        followWind(h, h.cows[i], i, dt, this.g.s.time);
        front = h.cows[i];
        continue;
      }
      let q = h.cows[i],
        reach = fan ? (1 + floor(i / 2)) * 2.53 : (i + 1) * 2.54;
      while (k < points.length - 1 && dist(prev, points[k]) + offset < reach) {
        const next = points[k++];
        offset += dist(prev, next);
        prev = next;
      }
      const b = points[k],
        u = clamp((reach - offset) / max(0.001, dist(prev, b)), 0, 1);
      const dr = fan
        ? (i % 2 ? -1 : 1) * (1.17 + 0.68 * floor(i / 2))
        : 0.102 * sin(q.tag * 3 + h.travel * 0.42);
      let a = angle(b, prev),
        x = mix(prev.x, b.x, u) + cos(a) * dr,
        z = mix(prev.z, b.z, u) - sin(a) * dr;
      if (fan && world.near(x, z, 0.53)) {
        x = prev.x;
        z = prev.z;
      }
      let gap = Math.hypot(x - q.x, z - q.z);
      if (gap > 1.6 && !world.clear(q, { x, z }, 0.34)) {
        if (!q.way || !q.way.length || q.retry < this.g.s.time) {
          q.way = world.path(q, { x, z });
          q.retry = this.g.s.time + 0.56;
        }
        while (q.way.length && dist(q, q.way[0]) < 0.57) q.way.shift();
        if (q.way.length) {
          x = q.way[0].x;
          z = q.way[0].z;
        }
      }
      const dx = x - q.x,
        dz = z - q.z,
        l = Math.hypot(dx, dz);
      let v = min(l / max(dt, 0.001), abs(h.speed) + min(6, gap * 5));
      const beforeX = q.x,
        beforeZ = q.z;
      // A file can back away from a wall without swapping ends.
      const reverse = h.speed < -0.021 && dx * sin(q.yaw) + dz * cos(q.yaw) < 0;
      if (l > 0.025) {
        const beta = Math.atan2(dx, dz) + (reverse ? PI : 0);
        if (v > 0.47) q.yaw = turn(q.yaw, beta, 1 - Math.exp(-9 * dt));
        const ox = q.x,
          oz = q.z;
        world.move(q, (dx / l) * v * dt, (dz / l) * v * dt, 0.327);
        if (Math.hypot(ox - q.x, oz - q.z) < 0.001 && gap > 1.6) {
          const dir = angle(q, front);
          world.move(q, sin(dir) * 4 * dt, cos(dir) * 4 * dt, 0.31);
        }
      } else v = 0;
      const goal = max(world.support(q), min(2, mix(prev.lift, b.lift, u)));
      q.lift = mix(q.lift, goal, 1 - Math.exp(-dt * 24));
      chaseStep(q, ((reverse ? -1 : 1) * Math.hypot(q.x - beforeX, q.z - beforeZ)) / max(0.00001, dt), dt);
      front = q;
    }
  }
  tick(dt) {
    const g = this.g;
    this.shifts();
    for (const h of this.herds) if (!h.active && h.looted) h.looted = max(0, h.looted - dt);
    for (const h of this.live) {
      if (h === g.opening?.raid?.herd) continue;
      const ox = h.x,
        oz = h.z,
        active = h === g.mount;
      h.looted = max(0, h.looted - dt);
      if (active) this.drive(dt, h);
      else {
        if (h.lift > 0.001) {
          h.lift = max(world.support(h), h.lift - 4 * dt);
          h.vy = 0;
        }
        if (g.s.contract && h === this.courier) g.escortStep(dt);
        else if (!g.saga?.moveTarget(h, dt)) this.autopilot(h, dt);
      }
      const moved = Math.hypot(h.x - ox, h.z - oz);
      if (active && h.speed < 0 && moved > 0.00001) {
        // Retrace the leader's movement as one file instead of making a
        // hairpin in its breadcrumb trail under the next cow's feet.
        for (const pt of h.trail) {
          pt.x += h.x - ox;
          pt.z += h.z - oz;
        }
      }
      h.travel += moved;
      if (h.owned && !active && g.s.convoy) h.drive += moved;
      const contact = chaseStep(
        h,
        ((h.speed < 0 ? -1 : 1) * moved) / max(0.00001, dt),
        dt,
        active ? h.heading : 0
      );
      if (active && contact) hoofContact(this, h, moved, dt);
      h.seatY = seatHeight(h, g.s.time);
      this.follow(h, dt, active);
    }
    this.youngStep(dt);
    this.traffic();
    advanceHerdCall(g);
  }
  avoid(n) {
    if (n.dead || (n === this.g.p && (this.g.travelMove || this.g.mount || n.lift > 0.8))) return;
    for (const h of this.live) {
      if (dist(h, n) > 19) continue;
      const bump = (q) => {
        if (q.lift > 1.32) return;
        let dx = n.x - q.x,
          dz = n.z - q.z;
        if (abs(dx) > 1.45 || abs(dz) > 1.45) return;
        const a = cos(q.yaw),
          b = sin(q.yaw),
          c = clamp(dx * b + dz * a, -0.47, 0.51);
        dx -= c * b;
        dz -= c * a;
        let l = Math.hypot(dx, dz);
        if (l > 0.725) return;
        if (l < 0.001) {
          dx = a;
          dz = -b;
          l = 1;
          return world.move(n, dx * 0.56, dz * 0.56);
        }
        world.move(n, (dx * (0.73 - l)) / l, (dz * (0.73 - l)) / l);
      };
      bump(h);
      h.cows.forEach(bump);
    }
  }
  draw() {
    const g = this.g;
    this.paint.draw(this.live, g.p, g.s.time, g.s.calves);
    paintHerdCall(this);
    this.pads.forEach((m, i) => {
      m.visible = !!g.mount && !g.mount.flight;
      m.material.opacity = 0.58 + 0.24 * cos(g.s.time * 4);
      m.material.color.set(i === g.mount?.delivery ? '#ffdd4c' : '#81ffdc');
    });
  }
}
