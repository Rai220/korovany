'use strict';

// The northern cart road starts at the existing fork above the quarry. All positions are in the
// same metre grid as the lake. A caravan can go out along either bank and return over the other.
const farlandSites = {
  post: { x: 16, z: -255, title: 'Клинская застава', sign: '⌂' },
  kiln: { x: -102, z: -405, title: 'Смолокурня', sign: '♨' },
  ford: { x: 39, z: -530, title: 'Ивовый брод', sign: '≋' },
  stud: { x: 182, z: -405, title: 'Вольный выпас', sign: '♞' },
  haven: { x: -130, z: -662, title: 'Белая пристань', sign: '⚓' },
  beacon: { x: 56, z: -792, title: 'Маяк Ветряного мыса', sign: '✧' },
};
const farlandSiteIndex = { ...marchSites, ...farlandSites };
const farlandRoads = [
  [
    [34, -151, 21],
    [48, -164, 24],
    [43, -179, 26],
    [54, -196, 29],
    [61, -211, 32],
    [49, -223, 30],
    [31, -234, 27],
    [16, -255, 22],
  ],
  [
    [16, -255, 22],
    [4, -275, 19],
    [-26, -285, 18],
    [-40, -311, 15],
    [-60, -330, 11],
    [-77, -355, 12],
    [-85, -384, 9],
    [-102, -405, 10],
  ],
  [
    [16, -255, 22],
    [50, -274, 23],
    [83, -284, 11],
    [92, -291, 7.4],
    [132, -318, 7.4],
    [140, -323, 10],
    [149, -346, 15],
    [171, -367, 14],
    [182, -405, 11],
  ],
  [
    [-102, -405, 10],
    [-115, -432, 12],
    [-87, -455, 9],
    [-45, -473, 10],
    [-22, -497, 6],
    [12, -515, 4],
    [28, -529, 1.45],
    [39, -530, 0.58],
  ],
  [
    [182, -405, 11],
    [178, -438, 12],
    [153, -455, 13],
    [132, -475, 8],
    [90, -486, 7],
    [65, -507, 5],
    [50, -529, 1.45],
    [39, -530, 0.58],
  ],
  [
    [39, -530, 0.58],
    [38, -547, 1.8],
    [12, -561, 6],
    [-22, -573, 10],
    [-57, -590, 11],
    [-84, -615, 13],
    [-117, -629, 10],
    [-130, -662, 5],
  ],
  [
    [39, -530, 0.58],
    [50, -529, 1.45],
    [77, -554, 6],
    [132, -576, 12],
    [158, -604, 18],
    [186, -620, 25],
    [172, -654, 29],
    [143, -675, 32],
    [125, -708, 29],
    [94, -727, 26],
    [83, -749, 28],
    [56, -766, 32],
    [56, -792, 35],
  ],
  [
    [-130, -662, 5],
    [-107, -678, 7],
    [-94, -704, 10],
    [-64, -720, 15],
    [-37, -750, 18],
    [-12, -757, 18],
    [20, -775, 25],
    [56, -792, 35],
  ],
  [
    [-102, -405, 10],
    [-134, -437, 17],
    [-156, -455, 23],
    [-184, -478, 28],
    [-198, -509, 34],
    [-224, -520, 39],
    [-231, -545, 42],
    [-202, -566, 39],
    [-187, -591, 28],
    [-175, -620, 18],
    [-184, -637, 10],
    [-180, -646, 6.4],
    [-173, -646, 5.5],
    [-141, -646, 5.5],
    [-130, -650, 5.4],
    [-130, -662, 5],
  ],
];
const farlandSegments = farlandRoads.flatMap((r) =>
  r.slice(1).map((end, i) => {
    const start = r[i],
      dx = end[0] - start[0],
      dz = end[1] - start[1];
    return { start, end, dx, dz, len: dx * dx + dz * dz };
  }),
);
// A road only shapes the six-metre verge around its centreline. Bucketing avoids a region-wide
// nearest-segment search for each terrain or vegetation vertex during the first visit.
const farlandRoadCells = new Map();
for (const s of farlandSegments) {
  for (
    let i = Math.floor((Math.min(s.start[0], s.end[0]) - 48) / 32);
    i <= Math.floor((Math.max(s.start[0], s.end[0]) + 48) / 32);
    i++
  )
    for (
      let j = Math.floor((Math.min(s.start[1], s.end[1]) - 48) / 32);
      j <= Math.floor((Math.max(s.start[1], s.end[1]) + 48) / 32);
      j++
    ) {
      const key = i * 128 + j;
      if (!farlandRoadCells.has(key)) farlandRoadCells.set(key, []);
      farlandRoadCells.get(key).push(s);
    }
}
function farlandPath(x, z) {
  let d2 = Infinity,
    y = 0;
  for (const s of farlandRoadCells.get(Math.floor(x / 32) * 128 + Math.floor(z / 32)) || []) {
    const ax = x - s.start[0],
      az = z - s.start[1];
    const t = Math.max(0, Math.min(1, (ax * s.dx + az * s.dz) / s.len));
    const dd = (ax - s.dx * t) ** 2 + (az - s.dz * t) ** 2;
    if (dd < d2) {
      d2 = dd;
      y = s.start[2] + (s.end[2] - s.start[2]) * t;
    }
  }
  return { d: Math.sqrt(d2), y };
}
const farlandPads = [
  [16, -255, 22, 16, 12],
  [-102, -405, 10, 16, 12],
  [39, -530, 0.58, 7, 3.3],
  [182, -405, 11, 14, 13],
  [-130, -662, 5, 14, 11],
  [56, -792, 35, 14, 12],
];
// Bed of the Yarnitsa from its upper gorge to the whitewater below Klin. The harbour sits
// against its western tributary; steep banks are broken by the ford and two causeways.
const farlandRiverProfile = [
  [-929, -175],
  [-792, -127],
  [-720, -150],
  [-696, -169],
  [-678, -162],
  [-662, -155],
  [-647, -158],
  [-634, -149],
  [-615, -116],
  [-590, -82],
  [-573, -47],
  [-561, -15],
  [-547, 13],
  [-530, 39],
  [-490, 43],
  [-405, 62],
  [-338, 91],
  [-298, 110],
  [-250, 105],
  [-205, 119],
];
function farlandRiver(z) {
  const profile = farlandRiverProfile;
  let n = 1;
  while (n < profile.length - 1 && profile[n][0] < z) n++;
  const a = profile[n - 1],
    b = profile[n],
    t = Math.max(0, Math.min(1, (z - a[0]) / (b[0] - a[0])));
  return a[1] + (b[1] - a[1]) * t + 4.3 * Math.sin(t * Math.PI) * Math.sin(z * 0.062);
}
const farlandWidth = (z) => 179 + 126 * marchEase(211, 350, -z);
function farlandInside(x, z, r = 0) {
  return z < 218 - r && z > -875 + r && Math.abs(x) < farlandWidth(z) - r;
}
function farlandRegion(p) {
  return p.z < -211 ? 'Северный кряж' : 'Озёрная марка';
}
function farlandRawGround(x, z) {
  const distance = Math.abs(x - farlandRiver(z));
  const warp = 8 * Math.sin(z * 0.027) + 4 * Math.cos(z * 0.065);
  const westRidge = Math.max(0, 1 - Math.abs(x + 232 + warp + (z + 520) * 0.105) / 78);
  const eastRidge = Math.max(0, 1 - Math.abs(x - 283 + warp - (z + 478) * 0.066) / 68);
  const headland = Math.max(0, 1 - Math.abs(z + 804 + 10 * Math.sin(x * 0.037)) / 72);
  const ridge = Math.max(
    westRidge * (44 + 16 * Math.sin(z * 0.031)),
    eastRidge * (46 + 24 * Math.cos(z * 0.037)),
    headland * (19 + 9 * Math.cos(x * 0.06)),
  );
  const high = ridge * (0.73 + 0.27 * Math.abs(Math.sin(x * 0.093 + z * 0.052)));
  let land =
    10 +
    4.7 * Math.sin(x * 0.021 + z * 0.012) +
    3.2 * Math.cos(z * 0.032 - x * 0.008) +
    1.45 * Math.sin(x * 0.067 + z * 0.036) +
    1.2 * Math.cos(x * 0.053 - z * 0.06) +
    high;
  const crag = marchEase(18, 46, high);
  land += crag * (2.3 * Math.abs(Math.sin(z * 0.35 + x * 0.14)) + 1.3 * Math.sin(x * 0.2 - z * 0.18));
  const breadth = 8.3 + 1.6 * Math.sin(z * 0.047) + 8 * marchEase(90, 15, Math.abs(z + 664));
  const river = -2.5 + 0.16 * Math.cos(z * 0.23) + Math.max(0, distance - breadth * 0.54) * 0.49;
  land = river + (land - river) * marchEase(breadth * 0.75, breadth + 23, distance);
  // Salt-pan coast beyond the cape, with two raised promontories and a low weather beach.
  const coast = z + 842 + 15 * Math.sin(x * 0.021) + 6 * Math.sin(x * 0.076);
  const beach = Math.min(land, coast * 0.37);
  land = beach + (land - beach) * marchEase(0, 37, coast);
  const pasture = marchEase(52, 20, Math.abs(x - 207)) * marchEase(60, 30, Math.abs(z + 424));
  return land + (11.3 + 0.026 * (x - 199) + 0.024 * (z + 432) + 0.4 * Math.sin(x * 0.08) - land) * pasture;
}
const farlandRails = [];
function farlandRailAt(x, z, r, contact) {
  if ((x < 87 || z < -437 || z > -286) && (x < -174 || x > -140 || z < -649 || z > -643)) return false;
  for (const [a, b, c, d] of farlandRails) {
    if (
      x < Math.min(a, c) - r - 0.1 ||
      x > Math.max(a, c) + r + 0.1 ||
      z < Math.min(b, d) - r - 0.1 ||
      z > Math.max(b, d) + r + 0.1
    )
      continue;
    const dx = c - a, dz = d - b, length2 = dx*dx + dz*dz || 1;
    const distanceToRail = (xx, zz) => {
      const t = Math.max(0, Math.min(1, ((xx-a)*dx + (zz-b)*dz) / length2));
      return Math.hypot(xx-a-dx*t, zz-b-dz*t);
    };
    if (walkFieldBlocks(x, z, r + .075, distanceToRail, contact)) return true;
  }
  return false;
}
function farlandSpan(x, z) {
  const length = Math.hypot(40, 27),
    u = (40 * (x - 92) - 27 * (z + 291)) / length;
  const v = (27 * (x - 92) + 40 * (z + 291)) / length;
  return { u, v, length };
}
function farlandDeck(x, z) {
  if (x >= -173 && x <= -141 && Math.abs(z + 646) < 1.48) return 5.5;
  if (z > -322 && z < -287 && x > 89 && x < 135) {
    const { u, v, length } = farlandSpan(x, z);
    if (u >= 0 && u <= length && Math.abs(v) < 2.26) return 7.4;
  }
  if (z >= -663.35 && z <= -660.65 && x >= -160 && x <= -137) return 2.25 + 2.75 * marchEase(-149, -137, x);
  return null;
}
function farlandGround(x, z, path) {
  let h = farlandRawGround(x, z);
  // A high path sits on a broad slope. Give its larger cuttings a long earthwork shoulder
  // instead of a narrow strip that leaves a near-vertical wall along the walkable ground.
  const bank = Math.abs(x - farlandRiver(z));
  const shoulder = 8.5 + Math.min(32, Math.abs(path.y - h) * 1.56) * marchEase(10, 36, bank);
  h += (path.y - h) * (1 - marchEase(2.65, shoulder, path.d));
  for (const [cx, cz, y, rx, rz] of farlandPads) {
    const d = Math.max(Math.abs(cx - x) - rx, Math.abs(cz - z) - rz);
    const verge = 5.5 + Math.min(19, Math.abs(y - h) * 1.35) * marchEase(12, 32, bank);
    if (d < verge) h += (y - h) * (1 - marchEase(0, verge, d));
  }
  // Do not let the shoulders of a raised road dam a channel elsewhere in the valley. The ford
  // is intentionally shallow enough to wade; the two high crossings live on independent decks.
  const fromFord = Math.hypot(x - 39, z + 530);
  const bed = 0.55 - 2.75 * marchEase(7, 27, fromFord);
  const channelCut = 1 - marchEase(2.1, 6.4, bank);
  h += (Math.min(h, bed) - h) * channelCut;
  if (x > -173 && x < -141 && Math.abs(z + 646) < 7) {
    const cut = marchEase(0, 4, Math.min(x + 173, -141 - x)) * (1 - marchEase(2, 7, Math.abs(z + 646)));
    h += (farlandRawGround(x, z) - h) * cut;
  }
  if (z < -286 && z > -323 && x > 88 && x < 136) {
    const { u, v, length } = farlandSpan(x, z);
    const cut = marchEase(0, 4, Math.min(u, length - u)) * (1 - marchEase(3.3, 8, Math.abs(v)));
    h += (farlandRawGround(x, z) - h) * cut;
  }
  if (x < -137 && x > -161 && Math.abs(z + 662) < 3.1) {
    const deck = 2.25 + 2.75 * marchEase(-149, -137, x);
    h = Math.min(h, deck - 0.22 + 5 * marchEase(1.3, 3.1, Math.abs(z + 662)));
  }
  return h;
}
const farlandDescriptions = {
  post: 'Под навесом заставы висят две дорожные доски. На запад ведёт просёлок смолокуров, восточная дорога идёт вдоль выпасов. Обе сходятся у Ивового брода.',
  kiln: 'Ветер тянет дым на восток. Жёлоб от земляной печи выведен к обожжённой бочке. За дальними поленницами тропа уходит по высокому гребню.',
  ford: 'Белые вехи указывают твёрдое дно. На западном берегу видна пристань, на восточном начинается длинный подъём к маяку.',
  stud: 'На перекладине сохнут недоуздки. Табунщики оставляют изгородь открытой в сторону травяной балки.',
  haven: 'Краны выстроились над тёмной водой Ярницы. На закате с причала видно огонь Ветряного мыса.',
  beacon:
    'На севере видна приливная отмель, южнее — крыши Белой пристани. Две дороги с мыса спускаются к разным берегам Ярницы.',
};

// A route follows surveyed road segments all the way to the other map sheet. Work backwards
// from the destination once; on the HUD we only need to project the walker onto the nearest lane.
const farlandGraph = new Map();
const farlandEdges = [];
const farlandDirections = new Map();
function farlandNode(x, z) {
  const key = x + ',' + z;
  if (!farlandGraph.has(key)) farlandGraph.set(key, { x, z, links: new Map() });
  return farlandGraph.get(key);
}
for (const road of [...marchRoads, ...farlandRoads]) {
  for (let i = 1; i < road.length; i++) {
    const a = farlandNode(road[i - 1][0], road[i - 1][1]),
      b = farlandNode(road[i][0], road[i][1]);
    if (a === b || a.links.has(b)) continue;
    const dx = b.x - a.x,
      dz = b.z - a.z,
      len = Math.hypot(dx, dz);
    a.links.set(b, len);
    b.links.set(a, len);
    farlandEdges.push({ a, b, dx, dz, len });
  }
}
function farlandLanesTo(goal) {
  if (farlandDirections.has(goal)) return farlandDirections.get(goal);
  const costs = new Map([[goal, 0]]),
    next = new Map(),
    open = new Set(farlandGraph.values());
  while (open.size) {
    let nearest = null,
      best = Infinity;
    for (const n of open)
      if ((costs.get(n) ?? Infinity) < best) {
        nearest = n;
        best = costs.get(n);
      }
    if (!nearest) break;
    open.delete(nearest);
    for (const [to, length] of nearest.links) {
      if (best + length >= (costs.get(to) ?? Infinity)) continue;
      costs.set(to, best + length);
      next.set(to, nearest);
    }
  }
  const result = { costs, next };
  farlandDirections.set(goal, result);
  return result;
}
function farlandRoute(p, target) {
  if (!target || (p.z > -162 && target.z > -162)) return null;
  const goal = farlandGraph.get(target.x + ',' + target.z);
  if (!goal) return null; // Follow moving people and nearby evidence by sight.
  const direct = Math.hypot(p.x - target.x, p.z - target.z);
  if (direct < 12) return { points: [p, target], metres: direct, waypoint: target };
  const { costs, next } = farlandLanesTo(goal);
  let near = Infinity,
    entry,
    at,
    rest = Infinity;
  for (const e of farlandEdges) {
    const t = Math.max(0, Math.min(1, ((p.x - e.a.x) * e.dx + (p.z - e.a.z) * e.dz) / (e.len * e.len)));
    const x = e.a.x + e.dx * t,
      z = e.a.z + e.dz * t,
      d = Math.hypot(p.x - x, p.z - z);
    if (d > near + 0.12) continue;
    const back = t * e.len + costs.get(e.a),
      forward = (1 - t) * e.len + costs.get(e.b),
      candidate = Math.min(back, forward);
    if (Math.abs(d - near) < 0.12 && candidate >= rest) continue;
    near = d;
    rest = candidate;
    entry = { x, z };
    at = back < forward ? e.a : e.b;
  }
  if (!entry || !Number.isFinite(rest)) return null;
  const points = [p, entry];
  for (let n = at; n; n = next.get(n)) points.push(n);
  // Point a few steps ahead at a switchback. Once away from the road the entry point itself guides
  // the player back onto a traversable approach instead of leading through a quay wall or the lake.
  const waypoint =
    near > 4.5 ? entry : points.slice(2).find((n) => Math.hypot(n.x - p.x, n.z - p.z) > 4.5) || target;
  return { points, metres: near + rest, waypoint };
}
function farlandRouteInk(route, X, Z) {
  if (!route) return '';
  const points = route.points.map((p) => X(p.x) + ',' + Z(p.z)).join(' ');
  return (
    '<polyline data-survey-route="" points="' +
    points +
    '" fill="none" stroke="#eed082" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'
  );
}
function farlandMileage(route) {
  if (!route) return '';
  const label =
    route.metres >= 1000
      ? (route.metres / 1000).toFixed(1).replace('.', ',') + ' км'
      : Math.round(route.metres) + ' м';
  return '<p data-road-distance="">До цели по дорогам · ' + label + '</p>';
}

function farlandMap() {
  const p = game.march,
    selected = navigationGoal().target,
    route = farlandRoute(p, selected);
  const X = (x) => (x + 327) * 0.56,
    Z = (z) => (z + 888) * 0.56;
  const paths = farlandRoads
    .map((road) => '<polyline points="' + road.map(([x, z]) => X(x) + ',' + Z(z)).join(' ') + '"/>')
    .join('');
  const pins = Object.entries(farlandSites)
    .map(([id, site]) => {
      const x = X(site.x),
        z = Z(site.z),
        left = site.x > 80;
      return (
        '<g role="button" tabindex="0" class="lake-pin' +
        (site === selected ? ' selected' : '') +
        '" data-march-mark="' +
        id +
        '" aria-label="' +
        site.title +
        '"><circle cx="' +
        x +
        '" cy="' +
        z +
        '" r="4.5"/><text x="' +
        (x + (left ? -8 : 8)) +
        '" y="' +
        (z + 2) +
        '" text-anchor="' +
        (left ? 'end' : 'start') +
        '">' +
        site.title +
        '</text></g>'
      );
    })
    .join('');
  const list = Object.entries(farlandSites)
    .map(
      ([id, site]) =>
        '<button type="button" data-lake-list="' +
        id +
        '" aria-pressed="' +
        (site === selected) +
        '"><span aria-hidden="true">' +
        site.sign +
        '</span>' +
        site.title +
        '</button>',
    )
    .join('');
  const hero =
    p.z < -138
      ? '<g transform="translate(' +
        X(p.x) +
        ' ' +
        Z(p.z) +
        ') rotate(' +
        (-game.yaw * 180) / Math.PI +
        ')"><circle r="4.7" fill="#342d21" stroke="#ffe4b4"/><path fill="#ffeec1" d="M0 -8 3.4 3.4 0 1.8 -3.4 3.4Z"/></g>'
      : '';
  return (
    '<div class="lake-atlas"><svg role="group" aria-label="Топографическая карта Северного кряжа" viewBox="0 0 366.24 420">' +
    '<image href="./assets/environment/north-relief.webp" width="366.24" height="420" preserveAspectRatio="none"/>' +
    '<g class="lake-roads shadow">' +
    paths +
    '</g><g class="lake-roads">' +
    paths +
    '</g>' +
    farlandRouteInk(route, X, Z) +
    '<text x="72" y="282" text-anchor="middle" class="lake-water-name" transform="rotate(-72 72 282)">ЛИСИЙ ХРЕБЕТ</text>' +
    '<text x="146" y="76" class="lake-water-name" transform="rotate(63 146 76)">ЯРНИЦА</text>' +
    pins +
    hero +
    '<g class="lake-scale" transform="translate(14 396)"><path d="M0 0v4h56v-4" stroke="currentColor" fill="none"/><text x="14" y="-3">100 м</text></g>' +
    '<g class="lake-scale" transform="translate(344 25)"><path d="M0 2l-3 11 3-2 3 2Z" fill="currentColor"/><text y="-2" text-anchor="middle">С</text></g></svg>' +
    '<div class="lake-atlas-key"><h3>Северный кряж</h3><p>От звонницы на север идёт Клинская дорога. У заставы она расходится по двум берегам Ярницы.</p>' +
    farlandMileage(route) +
    list +
    '<button data-lake-sheet="lake" type="button">↓ Карта Озёрной марки</button><small>Горизонтали через 5 м</small></div></div>'
  );
}

function farlandTrees() {
  const trees = [];
  for (let i = -35; i <= 35; i++)
    for (let j = -97; j <= -22; j++) {
      const x = (i + meadowHash(i, j, 11) * 0.88) * 9.4,
        z = (j + meadowHash(i, j, 13) * 0.88) * 9.4;
      if (z > -228 || !farlandInside(x, z, -20)) continue;
      if ((Math.abs(x - 67) < 7 && Math.abs(z + 535) < 8) || farlandDeck(x, z) != null) continue;
      const path = farlandPath(x, z);
      if (
        path.d < 4.2 ||
        farlandPads.some(([cx, cz, y, rx, rz]) => Math.abs(x - cx) < rx + 6 && Math.abs(z - cz) < rz + 6)
      )
        continue;
      const y = marchGround(x, z, path);
      const bank = Math.abs(x - farlandRiver(z));
      const grove = 0.4 + 0.22 * Math.sin(x * 0.063 + z * 0.048) + 0.15 * Math.cos(x * 0.037 - z * 0.073);
      const pasture = Math.hypot((x - 208) / 55, (z + 421) / 51) < 1;
      if (pasture || y < 1.5 || y > 52 || meadowHash(i, j, 16) > grove + 0.16 * (bank < 22)) continue;
      // On stream-cut bluffs the trunk base would only touch the sheer face. Seed the gentler
      // flanks and the gravel terraces; reeds handle the wet strip along the water below.
      const slope =
        Math.hypot(
          marchGround(x + 0.65, z) - marchGround(x - 0.65, z),
          marchGround(x, z + 0.65) - marchGround(x, z - 0.65),
        ) / 1.3;
      if (slope > 0.7) continue;
      const fir = meadowHash(i, j, 22) < (bank < 26 ? 0.13 : 0.46 + y * 0.006);
      const h = 4.2 + meadowHash(i, j, 24) * 11 + (fir ? 1 : 0);
      trees.push({ x, z, y, h, fir, a: meadowHash(i, j, 29) * Math.PI * 2, r: 0.12 + h * 0.013 });
    }
  return trees;
}
