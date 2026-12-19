'use strict';
// The catalogue lists twelve carriers. Only four have a place on the roads,
// one for each outer circuit. A hijacked or hired herd keeps its place.
const tradeCircuits = [7, 5, 4, 6];
function roadOf(h) {
  return h.road ?? tradeCircuits[h.id % 4];
}
const herdSize = (h) => 3 + (h.id % 2);
const herdCountText = (h) => h.cows.length + 1 + ' коровы';
function resetRoadbook(g) {
  const s = g.s;
  const tracked = new Set([s.mounted, s.contract ? s.courier : -1]);
  const protectedHerd = (h) => tracked.has(h.id) || h.owned || h.flight;
  const order = s.herds.slice().sort((a, b) => {
    const weight = (h) => (protectedHerd(h) ? -2 : h.active ? -1 : 0);
    return weight(a) - weight(b) || a.id - b.id;
  });
  const free = new Set(tradeCircuits);
  for (const h of order) {
    h.cows.length = Math.min(h.cows.length, herdSize(h) - 1);
    const former = h.road;
    const lane = free.has(roadOf(h)) ? roadOf(h) : free.values().next().value;
    h.active = lane != null;
    h.road = lane ?? tradeCircuits[h.id % 4];
    if (h.active) free.delete(lane);
    if (former !== h.road && !protectedHerd(h)) {
      depart(h, h.road, h.road === tradeCircuits[h.id % 4]);
      if (h.active && order.some((q) => q !== h && protectedHerd(q) && dist(q, h) < 29)) {
        const ways = lanes[h.road];
        let segment = 0,
          best = -1;
        for (let j = 0; j < ways.length; j++) {
          const distance = min(
            ...order.filter(protectedHerd).map((q) => dist(q, ways[(j + 1) % ways.length]))
          );
          if (distance > best) {
            segment = j;
            best = distance;
          }
        }
        depart(h, h.road, false, segment);
      }
    } else if (h.next >= lanes[h.road].length || former !== h.road) {
      h.next = closestRoadNode(h);
    }
  }
  s.nextShift ??= s.time + 84;
  s.shiftCount ??= 0;
}
function closestRoadNode(h) {
  const road = lanes[roadOf(h)];
  let next = 0;
  for (let k = 1; k < road.length; k++) if (dist(h, road[k]) < dist(h, road[next])) next = k;
  return next;
}
function depart(h, road, opening = false, segment = 3) {
  const route = lanes[road];
  const a = route[segment],
    b = route[(segment + 1) % route.length];
  const [x, z, next, wait] =
    opening && h.id < 4
      ? [
          [-25.9, 25.9, 8, 68],
          [25, -25, 8, 10],
          [-43, -28, 0, 37],
          [43, 28, 0, 24],
        ][h.id]
      : [mix(a.x, b.x, 0.745), mix(a.z, b.z, 0.745), (segment + 1) % route.length, 2.65];
  Object.assign(h, {
    road,
    x,
    z,
    next,
    wait,
    yaw: angle({ x, z }, route[next]),
    lift: 0,
    vy: 0,
    trot: 0,
    heading: 0,
    owned: false,
    speed: 0,
    parked: false,
    face: null,
    recall: false,
    stuck: 0,
    rush: 0,
    drive: 0,
    wing: 0,
    wedge: false,
    flight: null,
    chargeCD: 0,
    pace: 100,
    delivery: -1,
  });
  for (const c of h.cows) Object.assign(c, { wing: 0, trot: 0, lift: 0, vy: 0 });
  lineUp(h, true, !(opening && h.id === 0));
}
Korovans.prototype.refreshRoads = function () {
  this.live = this.herds.filter((h) => h.active);
  this.crowd = null;
};
Korovans.prototype.changeShift = function (request = null) {
  const g = this.g,
    s = g.s;
  if (request?.active) return true;
  if (s.race || s.bossActive || s.saga?.run || inside) return false;
  const distant = request ? 30 : 72;
  // A selected target remains in the world until another is requested.
  const canRelease = (h) =>
    !h.owned &&
    h !== g.mount &&
    !h.recall &&
    !h.flight &&
    !(s.contract && h === this.courier) &&
    (request || h !== g.focus) &&
    !(h.id === 0 && !s.sold && !s.collection && g.role === 3) &&
    dist(h, g.p) > distant &&
    h.cows.every((v) => dist(v, g.p) > distant);
  const eligible = this.live.filter(canRelease);
  const waiting = this.herds.filter((h) => !h.active);
  if (!eligible.length || !waiting.length) return false;
  const order = waiting.sort((a, b) => (a.rested || 0) - (b.rested || 0) || a.id - b.id);
  const chosen = request || order[0];
  if (!waiting.includes(chosen)) return false;
  const priority = (h) => (h.road === tradeCircuits[chosen.id % 4] ? 0 : 1) + (h.duty || 0) * 0.12;
  eligible.sort((a, b) => priority(a) - priority(b) || dist(g.p, b) - dist(g.p, a));
  for (const h of eligible) {
    const road = roadOf(h),
      path = lanes[road];
    const indices = path.map((v, i) => i);
    if (request) indices.sort((u, v) => dist(path[u], g.p) - dist(path[v], g.p));
    else indices.sort((u, v) => ((u + chosen.id) % path.length) - ((v + chosen.id) % path.length));
    for (const i of indices) {
      depart(chosen, road, false, i);
      const pack = [chosen, ...chosen.cows];
      if (pack.some((v) => dist(v, g.p) < distant || world.near(v.x, v.z, 0.371))) continue;
      if (this.live.some((other) => other !== h && dist(other, chosen) < 33)) continue;
      h.active = false;
      h.rested = s.time;
      h.speed = 0;
      chosen.active = true;
      chosen.duty = (chosen.duty || 0) + 1;
      this.routes.delete(h);
      this.routes.delete(chosen);
      this.refreshRoads();
      s.shiftCount++;
      s.nextShift = s.time + 56;
      return true;
    }
  }
  return false;
};
Korovans.prototype.shifts = function () {
  const s = this.g.s;
  if (s.time < s.nextShift) return;
  if (!this.changeShift()) s.nextShift = s.time + 7;
};
