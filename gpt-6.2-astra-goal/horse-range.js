'use strict';

// Clearings belong to their own landscape; the northern march has no wrapping coordinates.
const horsePastures = [
  { id: 'willows', x: -47, z: 83, map: 'road', name: 'Ивовые поляны' },
  { id: 'crown', x: 78, z: -52, map: 'road', name: 'Коронный луг' },
  { id: 'spur', x: 79, z: 57, map: 'road', name: 'Подгорный выпас' },
  { id: 'market', x: -24, z: -53, map: 'road', name: 'Ямской выгон' },
  { id: 'saddle', x: 98, z: 112, map: 'road', name: 'Пепельная седловина' },
  { id: 'stud', x: 201, z: -411, map: 'march', name: 'Ветряной выпас' },
  { id: 'ford', x: 57, z: -523, map: 'march', name: 'Ивовый брод' },
];
const horseCoats = [
  { hide: 0x9d6751, mane: 0x3e2b23, blaze: true },
  { hide: 0x61514a, mane: 0x302b2d },
  { hide: 0xc39a65, mane: 0x3c322e, blaze: true },
  { hide: 0xb2aca1, mane: 0x6d655c },
  { hide: 0x83513a, mane: 0x322821 },
];
const horseHideCache = new Map();
function horseHide(coat, face) {
  const key = coat.hide + ':' + face;
  if (!horseHideCache.has(key)) {
    const mat = paintedSurface(face ? 'animal-horse' : 'hide-horse', 0, 0.89).clone();
    // Use the directional hair in the scanned hide as relief in the coat colour. A dun and
    // a dapple-grey keep their own pigment even when they share the same fur close-up.
    mat.color.setHex(coat.hide);
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        'vec3 fur=texture2D(map,vMapUv).rgb; float strand=dot(fur,vec3(.299,.587,.114)); diffuseColor.rgb*=.57+1.28*sqrt(max(0.,strand));',
      );
    };
    horseHideCache.set(key, mat);
  }
  return horseHideCache.get(key);
}
const rangeFloor = (map, x, z) => (map === 'march' ? marchFloor(x, z) : walkingSurface(x, z));
const rangeFree = (map, x, z, r) =>
  map === 'march' ? marchLocalFree(x, z, r) : world.free(x, z, r) && creekDepth(x, z) < 0.22;
const rangeDist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const rangeMapDist = (map, a, b) =>
  map === 'road' ? Math.hypot(wrapped(a.x - b.x), wrapped(a.z - b.z)) : rangeDist(a, b);
const rangeClamp = (a, b, u) => a + (b - a) * clamp(u, 0, 1);
function newHorseRange(g) {
  return {
    version: 1,
    witnessed: !!(g.dragon && (g.dragon.engaged || g.dragon.hp <= 0 || g.dragon.turn > 0)),
    clock: 0,
    kills: 0,
    alarms: 0,
    cooldown: 24,
    pastures: {},
    flight: null,
    lastMap: null,
    patrol: 0,
  };
}
function dragonOutOnRange(g) {
  if (!g || g.dragon?.hp <= 0 || g.dragon?.engaged) return false;
  return !(g.horseRange?.witnessed ?? g.dragon?.turn > 0) || !!g.horseRange?.flight;
}
function horseWitnessActive(g) {
  return Boolean(g?.horseRange?.flight?.witness);
}
function horseRandom(n) {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}
function rangeStep(map, x, z, nx, nz) {
  return (
    rangeFree(map, nx, nz, 0.46) &&
    Math.abs(rangeFloor(map, nx, nz) - rangeFloor(map, x, z)) < 0.09 + 0.68 * Math.hypot(nx - x, nz - z)
  );
}
function openPasturePoint(p, x, z) {
  for (let radius = 0; radius <= 17; radius += 1.5) {
    for (let i = 0; i < (radius ? 12 : 1); i++) {
      const a = (i * Math.PI) / 6 + radius * 0.23,
        cx = x + radius * Math.sin(a),
        cz = z + radius * Math.cos(a);
      if (
        rangeFree(p.map, cx, cz, 0.75) &&
        rangeStep(p.map, cx, cz, cx + 0.6, cz) &&
        rangeStep(p.map, cx, cz, cx, cz + 0.6)
      )
        return { x: cx, z: cz };
    }
  }
  return { x, z };
}
function stockPasture(r, p, g) {
  const n = p.id === 'stud' ? 5 : 3;
  return (r.pastures[p.id] ||= Array.from({ length: n }, (_, i) => {
    const seed = ((g.aiSeed || 4) % 4817) + horsePastures.indexOf(p) * 173 + i * 37,
      ang = i * 2.4 + 0.7;
    const pos = openPasturePoint(p, p.x + Math.sin(ang) * (i + 1) * 1.45, p.z + Math.cos(ang) * (i + 1) * 1.45);
    return {
      id: p.id + '-' + i,
      pasture: p.id,
      ...pos,
      seed,
      yaw: horseRandom(seed) * 6.28,
      coat:
        p.id === 'stud' && (i === 1 || i === 4)
          ? 2
          : (Math.floor(horseRandom(seed + 9) * 4) + i) % horseCoats.length,
      scale: 0.91 + 0.15 * horseRandom(seed + 7),
      phase: i * 0.29,
      speed: 0,
      next: 0,
      tx: pos.x,
      tz: pos.z,
      fear: 0,
      fleeYaw: 0,
      serial: 0,
      pieces: null,
    };
  }));
}
function stepHorse(h, p, herd, r, dt) {
  if (h.pieces) return;
  const flee = h.fear > 0;
  h.fear = Math.max(0, h.fear - dt);
  if (!flee && r.clock >= h.next) {
    const homeDistance = rangeDist(h, p),
      n = ++h.serial;
    h.rest = homeDistance < 16 && horseRandom(h.seed + n * 9) < 0.39;
    const a = horseRandom(h.seed + n * 19) * Math.PI * 2,
      radius = 3 + horseRandom(h.seed + n * 31) * 12;
    h.tx = p.x + Math.sin(a) * radius;
    h.tz = p.z + Math.cos(a) * radius;
    h.next = r.clock + (h.rest ? 3 : 5) + horseRandom(h.seed + n * 11) * 6;
  }
  const dx = h.tx - h.x,
    dz = h.tz - h.z;
  let heading = flee ? h.fleeYaw : Math.atan2(dx, dz);
  const speed = flee
    ? 6.7 + 0.7 * horseRandom(h.seed)
    : h.rest || Math.hypot(dx, dz) < 1
      ? 0
      : 1.05 + 0.45 * horseRandom(h.seed + 2);
  h.speed = rangeClamp(h.speed, speed, dt * (flee ? 3.4 : 2));
  h.graze = rangeClamp(h.graze || 0, h.rest && !flee && speed === 0 ? 1 : 0, dt * 2.4);
  if (h.speed < 0.025) return;
  let sx = 0,
    sz = 0;
  for (const o of herd) {
    const dist = rangeDist(h, o);
    if (o !== h && !o.pieces && dist < 2.7 && dist > 0.001) {
      const strength = (2.7 - dist) / dist;
      sx += (h.x - o.x) * strength;
      sz += (h.z - o.z) * strength;
    }
  }
  heading = Math.atan2(Math.sin(heading) + sx * 0.49, Math.cos(heading) + sz * 0.49);
  const limit = dt * (flee ? 3.5 : 1.44);
  h.yaw += clamp(angles(heading - h.yaw), -limit, limit);
  // Test well ahead of a hoof so the horse starts turning before its chest reaches a trunk.
  for (const bend of [0, 0.45, -0.45, 0.91, -0.91, 1.52, -1.52]) {
    const a = h.yaw + bend,
      sn = Math.sin(a),
      cs = Math.cos(a),
      travel = h.speed * dt;
    if (!rangeStep(p.map, h.x, h.z, h.x + sn * Math.max(travel, 0.7), h.z + cs * Math.max(travel, 0.7)))
      continue;
    h.yaw += clamp(bend, -limit, limit);
    const x = h.x + Math.sin(h.yaw) * travel,
      z = h.z + Math.cos(h.yaw) * travel;
    if (rangeStep(p.map, h.x, h.z, x, z)) {
      h.x = x;
      h.z = z;
      h.phase = (h.phase + travel / (1.65 + 0.37 * h.speed)) % 1;
      return;
    }
  }
  h.yaw += limit * 1.7;
  h.speed *= Math.exp(-3 * dt);
  if (!flee) h.next = Math.min(h.next, r.clock + 0.6);
}
function clearFlightLine(map, eye, prey) {
  if (eye.y <= rangeFloor(map, eye.x, eye.z) + .035) return false;
  const ground = rangeFloor(map, prey.x, prey.z) + 1.3;
  for (let i = 1; i < 12; i++) {
    const u = i / 12,
      x = rangeClamp(eye.x, prey.x, u),
      z = rangeClamp(eye.z, prey.z, u);
    const y = rangeClamp(eye.y, ground, u),
      land = rangeFloor(map, x, z);
    if (y < land + 0.06 || (y < land + 3.1 && !rangeFree(map, x, z, 0.08))) return false;
  }
  return true;
}
function birdSeesHorse(map, d, h) {
  if (h.pieces || rangeDist(d, h) > 51) return false;
  const bearing = Math.atan2(h.x - d.x, h.z - d.z);
  return Math.abs(angles(bearing - d.yaw)) < 1.1 && clearFlightLine(map, d, h);
}
function huntLane(map, h, observer) {
  // Survey both sides of the action as well as the escape line; this also works for procedurally placed trees.
  let best = null;
  for (let i = 0; i < 16; i++) {
    const turn = ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI) / 8,
      a = h.yaw + turn;
    const sn = Math.sin(a),
      cs = Math.cos(a);
    for (const side of [-1, 1]) {
      let score = -Math.abs(turn) * 0.3;
      for (const along of [-2, 0, 2, 4, 6, 8, 10]) {
        const x = h.x + along * sn,
          z = h.z + along * cs,
          y = rangeFloor(map, x, z);
        score += rangeFree(map, x, z, 0.65) ? 1 : -7;
        score -= Math.abs(y - rangeFloor(map, x + sn, z + cs)) * 1.6;
      }
      const aim = { x: h.x + sn * 3, z: h.z + cs * 3 };
      for (const [across, back, up] of [
        [6.8, -3, 2.2],
        [17.5, -1.5, 4.8],
        [8, 0, 2.3],
      ]) {
        const eye = { x: aim.x + cs * side * across + sn * back, z: aim.z - sn * side * across + cs * back };
        eye.y = rangeFloor(map, eye.x, eye.z) + up;
        score += clearFlightLine(map, eye, aim) ? 4 : -9;
        if (!rangeFree(map, eye.x, eye.z, 0.15)) score -= 8;
      }
      score += clamp((((observer.x - h.x) * cs - (observer.z - h.z) * sn) * side) / 9, -0.7, 0.7);
      if (!best || score > best.score) best = { yaw: a, side, score };
    }
  }
  return best;
}
const horseMoves = { watch: 1.8, stalk: 1.65, dive: 1.18, pin: 1.15, tear: 1.72, rise: 1.9 };
function setFlightStage(f, stage, duration = horseMoves[stage]) {
  f.stage = stage;
  f.elapsed = 0;
  f.duration = duration;
  f.fromX = f.x;
  f.fromY = f.y;
  f.fromZ = f.z;
  f.fromYaw = f.yaw;
}
function firstHunt(r, p, h, g, observer) {
  if (p.id === 'stud') {
    const dun = r.pastures[p.id]
      .filter((o) => o.coat === 2 && !o.pieces && rangeDist(o, h) < 17)
      .sort((a, b) => rangeDist(a, observer) - rangeDist(b, observer))[0];
    if (dun) h = dun;
  }
  const lane = huntLane(p.map, h, observer),
    a = lane.yaw,
    sn = Math.sin(a),
    cs = Math.cos(a);
  const x = h.x - sn * 17 + cs * lane.side * 2,
    z = h.z - cs * 17 - sn * lane.side * 2;
  const f = {
    map: p.map,
    pasture: p.id,
    target: h.id,
    witness: true,
    x,
    z,
    y: rangeFloor(p.map, x, z) + 7.8,
    yaw: a,
    side: lane.side,
    track: a,
    hunts: 0,
    clock: 0,
  };
  r.flight = f;
  setFlightStage(f, 'watch');
  h.yaw = a;
  h.speed = 0;
  h.rest = true;
  keys.clear();
  if (g.march) g.march.shot = null;
  g.arrow = null;
  notify('Саргат Пепельнокрылый · ' + p.name, 3.6);
}
function chooseRangeTarget(f, p, herd, observer) {
  const seen = herd.filter((h) => birdSeesHorse(p.map, f, h)).sort((a, b) => rangeDist(f, a) - rangeDist(f, b));
  const h = seen[0];
  if (!h) return false;
  f.target = h.id;
  f.pasture = p.id;
  f.sighting = { x: f.x, y: f.y, z: f.z, yaw: f.yaw, hx: h.x, hz: h.z };
  const lane = huntLane(p.map, h, observer);
  f.side = lane.side;
  f.track = lane.yaw;
  // The horse turns into the only open galloping line while the predator banks onto its tail.
  setFlightStage(f, 'stalk', Math.max(1.85, rangeDist(f, h) / 7));
  return true;
}
function pastureFoley(kind, h, observer, witness) {
  const dist = witness ? 6 : rangeMapDist(game.march ? 'march' : 'road', h, observer);
  if (dist > 54) return;
  const volume = Math.max(0.08, 1 - dist / 57);
  if (kind === 'wing') dragonSound('wing', game);
  if (kind === 'roar') dragonSound('roar', game);
  if (kind === 'pin') {
    resonantFoley(94, 0.29, 0.19 * volume, 35);
    resonantFoley(186, 0.1, 0.064 * volume, 87, 0.035);
  }
  if (kind === 'tear') {
    fieldStrike('swish', 0.18 * volume, true);
    resonantFoley(294, 0.085, 0.065 * volume, 113);
  }
  if (kind === 'hoof') {
    resonantFoley(174, 0.07, 0.084 * volume, 68, 0, -0.18);
    resonantFoley(155, 0.09, 0.064 * volume, 55, 0.083, 0.18);
  }
}
function alarmHerd(f, herd, h) {
  for (const o of herd) {
    if (o === h || o.pieces || rangeDist(o, h) > 24) continue;
    const bearing = Math.atan2(o.x - f.x, o.z - f.z);
    o.fear = 4.2 + 2.1 * horseRandom(o.seed);
    o.fleeYaw = bearing + (horseRandom(o.seed + 1) - 0.5) * 1.28;
  }
}
const horsePivots = [
  [0, 1.27, 0.44],
  [0, 1.27, -0.44],
  [0.27, 0.69, -0.62],
];
function breakHorse(r, f, h) {
  if (h.pieces) return;
  const roll = 1.34,
    sn = Math.sin(h.yaw),
    cs = Math.cos(h.yaw),
    floor = rangeFloor(f.map, h.x, h.z);
  h.pieces = horsePivots.map(([px, py, pz], i) => {
    const lx = (px * Math.cos(roll) - py * Math.sin(roll)) * h.scale,
      ly = (px * Math.sin(roll) + py * Math.cos(roll)) * h.scale;
    return {
      x: h.x + lx * cs + pz * sn * h.scale,
      y: floor + 0.15 + ly,
      z: h.z - lx * sn + pz * cs * h.scale,
      yaw: h.yaw,
      roll,
      pitch: 0,
      vx: cs * [-0.5, -1.4, 1.65][i] + sn * [0.55, -1.7, -0.3][i],
      vy: [0.35, 2.05, 2.72][i],
      vz: -sn * [-0.5, -1.4, 1.65][i] + cs * [0.55, -1.7, -0.3][i],
      spin: [0.22, -1.2, 3.4][i],
      age: 0,
    };
  });
  h.death = r.clock;
  h.speed = 0;
  r.kills++;
}
function settleHorsePieces(h, p, dt) {
  for (const [i, b] of h.pieces.entries()) {
    if (b.age >= 4) continue;
    b.age += dt;
    b.vy -= 9.81 * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    const floor = rangeFloor(p.map, b.x, b.z) + [0.35, 0.34, 0.17][i] * h.scale;
    if (b.y <= floor) {
      b.y = floor;
      b.vy = Math.abs(b.vy) > 0.8 ? -b.vy * 0.18 : 0;
      b.vx *= Math.exp(-dt * 5);
      b.vz *= Math.exp(-dt * 5);
      b.spin *= Math.exp(-dt * 6);
    }
    b.roll += b.spin * dt;
    b.pitch += b.spin * dt * 0.15;
  }
}
function departRange(f) {
  setFlightStage(f, 'home', f.map === 'road' ? Math.max(2, rangeDist(f, dragonPerch) / 18) : 4.5);
  f.toX = f.map === 'road' ? dragonPerch.x : f.x + 42;
  f.toZ = f.map === 'road' ? dragonPerch.z : f.z - 48;
}
function updateRangeFlight(r, f, p, herd, g, observer, dt) {
  const h = herd.find((x) => x.id === f.target);
  f.clock += dt;
  f.elapsed += dt;
  const u = clamp(f.elapsed / f.duration, 0, 1),
    smooth = u * u * (3 - 2 * u);
  if (f.stage === 'home') {
    f.x = rangeClamp(f.fromX, f.toX, u);
    f.z = rangeClamp(f.fromZ, f.toZ, u);
    f.yaw += angles(Math.atan2(f.toX - f.fromX, f.toZ - f.fromZ) - f.yaw) * Math.min(1, dt * 2.7);
    const lift = f.map === 'road' ? rangeClamp(9, 0, terrainFade(0.82, 1, u)) : rangeClamp(8, 20, u);
    f.y = rangeClamp(f.fromY, rangeFloor(f.map, f.x, f.z) + lift, terrainFade(0, 0.2, u));
    if (u >= 1) {
      r.flight = null;
      r.cooldown = 36 + horseRandom(r.kills + g.side) * 16;
    }
    return;
  }
  if (f.stage === 'depart') {
    f.y = rangeFloor(f.map, f.x, f.z) + 0.12 + 8 * smooth;
    f.yaw = f.fromYaw + angles(Math.atan2(p.x - f.x, p.z - f.z) - f.fromYaw) * smooth;
    if (u >= 1) setFlightStage(f, 'patrol', 6 + rangeDist(f, p) / 12);
    return;
  }
  if (f.stage === 'patrol') {
    if (!f.alarm && f.map === 'march' && g.northernRoad?.riderEnd === 'post') {
      const stud = horsePastures.find((site) => site.id === 'stud');
      if (rangeDist(f, stud) < 70 && r.pastures.stud && clearFlightLine('march', f, stud)) {
        f.alarm = true;
        r.alarms = (r.alarms || 0) + 1;
        alarmHerd(f, r.pastures.stud, stud);
        if (rangeDist(stud, observer) < 76) {
          tone(486, 0.22, 'sine', 0.042, 426);
          notify('На выпасе ударили в било. Табун уходит от тени.', 3);
        }
      }
    }
    const a = Math.atan2(p.x - f.x, p.z - f.z) + 0.15;
    f.yaw += angles(a - f.yaw) * Math.min(1, dt * 1.8);
    const speed = rangeDist(f, p) > 56 ? 16 : 8;
    f.x += Math.sin(f.yaw) * dt * speed;
    f.z += Math.cos(f.yaw) * dt * speed;
    const ground = rangeFloor(f.map, f.x, f.z);
    f.y = Math.max(ground + 4, rangeClamp(f.y, ground + 8, dt * 1.6));
    if (rangeDist(f, p) < 70) {
      const fields = horsePastures.filter(
        (site) => site.map === p.map && r.pastures[site.id] && rangeDist(site, f) < 64,
      );
      fields.sort((a, b) => rangeDist(f, a) - rangeDist(f, b));
      if (fields.some((site) => chooseRangeTarget(f, site, r.pastures[site.id], observer))) return;
    }
    if (u >= 1) departRange(f);
    return;
  }
  if (!h) {
    departRange(f);
    return;
  }
  const sn = Math.sin(f.track),
    cs = Math.cos(f.track);
  if (f.stage === 'watch') {
    h.graze = rangeClamp(h.graze || 0, 1, dt * 2);
    f.y += Math.sin(f.clock * 1.8) * dt * 0.26;
    h.yaw = f.track;
  } else if (f.stage === 'stalk' || f.stage === 'dive') {
    const dive = f.stage === 'dive',
      speed = dive ? 4.2 : 1.5;
    h.rest = false;
    h.graze = rangeClamp(h.graze || 0, 0, dt * 3.2);
    h.yaw += angles(f.track - h.yaw) * Math.min(1, dt * (dive ? 5.5 : 2.4));
    const dx = Math.sin(h.yaw) * dt * speed,
      dz = Math.cos(h.yaw) * dt * speed;
    if (rangeStep(f.map, h.x, h.z, h.x + dx, h.z + dz)) {
      h.x += dx;
      h.z += dz;
      h.phase += (dt * speed) / (1.7 + 0.36 * speed);
    }
    h.speed = speed;
    const behind = dive ? 3.25 : 8.8,
      tx = h.x - sn * behind,
      tz = h.z - cs * behind;
    f.x = rangeClamp(f.fromX, tx, dive ? smooth : u);
    f.z = rangeClamp(f.fromZ, tz, dive ? smooth : u);
    const floor = rangeFloor(f.map, f.x, f.z),
      lift = dive ? 0.36 : 5.9;
    f.y = Math.max(
      floor + lift,
      rangeClamp(f.fromY, floor + lift, smooth) +
        (dive ? 2.25 * Math.sin(Math.PI * u) : 0.45 * Math.sin(Math.PI * u)),
    );
    f.yaw = f.fromYaw + angles(f.track - f.fromYaw) * smooth;
    if (Math.floor(f.clock * 2.8) !== Math.floor((f.clock - dt) * 2.8))
      pastureFoley('hoof', h, observer, f.witness);
  } else if (f.stage === 'pin' || f.stage === 'tear') {
    f.y = rangeFloor(f.map, f.x, f.z) + 0.34 * (1 - terrainFade(0, 0.5, f.stage === 'pin' ? u : 1));
    h.speed = 0;
    if (f.stage === 'tear' && u >= 0.43 && !h.pieces) {
      breakHorse(r, f, h);
      pastureFoley('tear', h, observer, f.witness);
    }
  } else if (f.stage === 'rise') {
    f.x = f.fromX + sn * 8 * u;
    f.z = f.fromZ + cs * 8 * u;
    f.y = rangeClamp(f.fromY, rangeFloor(f.map, f.x, f.z) + 8, smooth);
  }
  if (u < 1) return;
  if (f.stage === 'watch') {
    setFlightStage(f, 'stalk');
    pastureFoley('wing', h, observer, f.witness);
  } else if (f.stage === 'stalk') {
    setFlightStage(f, 'dive');
    alarmHerd(f, herd, h);
    rangeWhinny(h, observer, f.witness);
    pastureFoley('roar', h, observer, f.witness);
  } else if (f.stage === 'dive') {
    f.yaw = f.track;
    setFlightStage(f, 'pin');
    pastureFoley('pin', h, observer, f.witness);
    f.impactRear = (f.x - h.x) * Math.sin(h.yaw) + (f.z - h.z) * Math.cos(h.yaw);
  } else if (f.stage === 'pin') setFlightStage(f, 'tear');
  else if (f.stage === 'tear') {
    setFlightStage(f, 'rise');
    pastureFoley('wing', h, observer, f.witness);
  } else if (f.stage === 'rise') {
    if (f.witness) {
      f.witness = false;
      r.witnessed = true;
      r.firstPrey = { pasture: p.id, coat: h.coat };
      g.story.entries.push([
        'Тень над табуном',
        p.name + '. Саргат ударил сзади. Уцелевшие лошади разбежались при тени его крыльев.',
      ]);
      keys.clear();
      checkpoint(g);
    }
    departRange(f);
  }
}
function horseRangeTick(g, dt) {
  if (!g || g.inside || g.delivery || g.dungeon || g.health <= 0) return false;
  const map = g.march ? 'march' : 'road',
    observer = g.march || g,
    r = (g.horseRange ||= newHorseRange(g));
  if (r.lastMap !== map) {
    if (r.flight && r.flight.map !== map) {
      r.flight = null;
      r.cooldown = Math.max(r.cooldown, 7);
    }
    r.lastMap = map;
  }
  r.clock += dt;
  let closest = null,
    nearestDistance = Infinity;
  for (const p of horsePastures) {
    if (
      p.map !== map ||
      (rangeMapDist(map, p, observer) > 96 &&
        r.flight?.pasture !== p.id &&
        (!r.flight || rangeDist(p, r.flight) > 65))
    )
      continue;
    const herd = stockPasture(r, p, g);
    for (const h of herd) {
      if (h.pieces) {
        settleHorsePieces(h, p, dt);
        // Once the player has left the carcass behind, a new generation can graze this pasture.
        if (r.clock - h.death > 165 && rangeMapDist(map, observer, h) > 47) {
          const pos = openPasturePoint(p, p.x + Math.sin(h.seed) * 4, p.z + Math.cos(h.seed) * 5);
          Object.assign(h, pos, { pieces: null, death: 0, rest: false, next: 0, fear: 0, speed: 0 });
        } else continue;
      }
      const d = rangeMapDist(map, observer, h);
      if (r.flight?.target !== h.id || r.flight.stage === 'home') {
        if (!r.flight?.witness && d < 2.3 && h.fear <= 0) {
          const dx = map === 'road' ? wrapped(h.x - observer.x) : h.x - observer.x;
          const dz = map === 'road' ? wrapped(h.z - observer.z) : h.z - observer.z;
          h.fleeYaw = Math.atan2(dx, dz);
          h.fear = 1.7 + horseRandom(h.seed);
        }
        const previousPhase = h.phase;
        stepHorse(h, p, herd, r, dt);
        if (d < 16 && !r.flight?.witness && h.phase < previousPhase && r.clock >= (r.nextHoof || 0)) {
          pastureFoley('hoof', h, observer, false);
          r.nextHoof = r.clock + 0.28;
        }
      }
      if (d < nearestDistance) {
        nearestDistance = d;
        closest = { p, h, herd };
      }
    }
  }
  if (g.dragon?.hp <= 0 || g.dragon?.engaged) {
    r.flight = null;
    return false;
  }
  if (!r.flight) {
    const saddle = map === 'road' ? rangeMapDist(map, observer, dragonSite) : Infinity;
    const [homeX, homeZ] = CENTERS[sides[g.side].place];
    const atBarracks =
      map === 'road' &&
      Math.hypot(observer.x - homeX + (g.side === 0 ? 2.5 : 0), observer.z - homeZ - (g.side === 0 ? 15 : 5)) <
        9;
    if (
      !r.witnessed &&
      !swing && !g.blockTime &&
      !(map === 'road' ? g.actors : g.marchFauna || []).some(a => a.hp > 0 &&
        (a.team === 'hostile' || a.marchFoe && a.engaged) && rangeMapDist(map,a,observer)<7) &&
      closest &&
      !atBarracks &&
      (nearestDistance < 20 ||
        (map === 'march' && closest.p.id === 'stud' && nearestDistance < 29) ||
        saddle < 40)
    ) {
      firstHunt(r, closest.p, closest.h, g, observer);
    } else if (r.witnessed && saddle > 30 && (r.cooldown -= dt) <= 0) {
      const fields = horsePastures.filter((site) => site.map === map);
      const p = closest && nearestDistance < 55 ? closest.p : fields[r.patrol % fields.length];
      stockPasture(r, p, g);
      const angle = horseRandom(++r.patrol + g.side) * Math.PI * 2;
      // From the old roads the hunting flight leaves the physical boss perch. In the northern
      // march its incoming route crosses the distant ridge before it can first appear in the lens.
      const x = map === 'road' ? dragonPerch.x : p.x + Math.sin(angle) * 174;
      const z = map === 'road' ? dragonPerch.z : p.z + Math.cos(angle) * 174;
      const f = {
        map,
        pasture: p.id,
        target: null,
        witness: false,
        x,
        z,
        y: rangeFloor(map, x, z) + (map === 'road' ? 0 : 16),
        yaw: map === 'road' ? (g.dragon?.yaw ?? -0.72) : Math.atan2(p.x - x, p.z - z),
        clock: 0,
      };
      r.flight = f;
      if (map === 'road') setFlightStage(f, 'depart', 1.5);
      else setFlightStage(f, 'patrol', 6 + rangeDist(f, p) / 12);
    }
  }
  if (r.flight) {
    const f = r.flight;
    const p = horsePastures.find((p) => p.id === f.pasture);
    updateRangeFlight(r, f, p, r.pastures[p.id], g, observer, dt);
  }
  return horseWitnessActive(g);
}

// Split along an existing longitude in the pelt mesh, preserving its fur texture and vertex normals.
const horseSections = new WeakMap();
function horseBarrelSection(geo, sign) {
  if (!horseSections.has(geo)) horseSections.set(geo, {});
  const cache = horseSections.get(geo);
  if (cache[sign]) return cache[sign];
  const split = geo.clone(),
    points = geo.attributes.position,
    index = geo.index.array,
    kept = [];
  for (let i = 0; i < index.length; i += 3) {
    const z = points.getZ(index[i]) + points.getZ(index[i + 1]) + points.getZ(index[i + 2]);
    if (sign * z >= 0) kept.push(index[i], index[i + 1], index[i + 2]);
  }
  split.setIndex(kept);
  return (cache[sign] = split);
}
function makeRangeMount(coatIndex) {
  const m = makeBeast(false, horseCoats[coatIndex]),
    a = m.userData;
  const pivot = joint(a.body, 'Подвижная шея', 0, 1.41, 0.47);
  for (const node of [a.body.getObjectByName('neck'), a.body.getObjectByName('mane'), a.head])
    pivot.attach(node);
  shapeRangeLegs(m, horseCoats[coatIndex]);
  const parts = horsePivots.map(([x, y, z], i) =>
    joint(m, ['Передняя четверть', 'Круп', 'Задняя нога'][i], x, y, z),
  );
  const geo = a.barrel.geometry;
  const rear = a.barrel.clone();
  rear.geometry = horseBarrelSection(geo, -1);
  a.barrel.geometry = horseBarrelSection(geo, 1);
  a.body.add(rear);
  for (const node of [...a.body.children])
    (node === rear || node === a.tail ? parts[1] : parts[0]).attach(node);
  for (const leg of a.legs) parts[leg.front ? 0 : leg.side < 0 ? 1 : 2].attach(leg.hip);
  const caps = [];
  // Hide the mating faces of the two halves until the jaws actually pull them apart.
  for (let i = 0; i < 2; i++) {
    const cap = new THREE.Group();
    m.add(cap);
    cap.position.set(0, 1.31, i ? -0.008 : 0.008);
    carved(cap, (s) => {
      s.oval(0x6d3631, 0, 0, 0, 0.401, 0.431, 0.055);
      s.oval(0x8c4b42, -0.08, 0.09, 0, 0.17, 0.12, 0.061);
      s.oval(0x786052, 0, 0.27, 0, 0.055, 0.049, 0.067);
    });
    parts[i].attach(cap);
    caps.push(cap);
    cap.visible = false;
  }
  Object.assign(a, { parts, caps, pivot, pivots: parts.map((part) => part.position.clone()) });
  m.name = 'Вольная лошадь';
  return m;
}
function rangeHorseLegs(a, h, t, fallen) {
  const gallop = clamp((h.speed - 2) / 4.5, 0, 1),
    energy = clamp(h.speed, 0, 1);
  const graze = fallen ? 0 : h.graze || 0;
  a.pivot.position.y = -0.14 * graze + (1.41 - horsePivots[0][1]);
  a.pivot.rotation.x = fallen
    ? 0.34
    : rangeClamp(
        -0.07 + Math.sin(h.phase * 6.28) * (0.035 + 0.08 * gallop),
        1.18 + 0.07 * Math.sin(0.92 * t + h.seed),
        graze,
      );
  a.head.rotation.x = fallen
    ? 0.11
    : a.pivot.rotation.x > 0.3
      ? 0.51 + 0.09 * Math.sin(t * 1.3 + h.seed)
      : 0.07 * Math.cos(h.phase * 6.28);
  a.head.rotation.y = fallen ? -0.29 : 0.09 * Math.sin(t * 0.79 + h.seed);
  a.tail.rotation.x = fallen ? -0.13 : gallop * 0.57;
  a.tail.rotation.z = fallen ? 0.2 : (0.17 + 0.15 * energy) * Math.sin(t * (2.2 + gallop * 2) + h.seed);
  for (const ear of a.ears)
    ear.rotation.set(
      fallen ? -0.27 : -0.21 * gallop,
      ear.userData.restYaw + (fallen ? 0 : Math.sin(0.98 * t + ear.userData.side + h.seed) * 0.18),
      ear.userData.side * 0.04,
    );
  for (const { hip, knee, foot, front, side } of a.legs) {
    if (fallen) {
      hip.rotation.x = (front ? -0.78 : 0.68) + side * 0.18;
      knee.rotation.x = front ? 0.74 : -0.87;
      foot.rotation.x = 0.19;
      continue;
    }
    const phase = (h.phase + (side < 0 ? 0.5 - 0.36 * gallop : 0) + (front ? 0.73 - 0.19 * gallop : 0)) % 1;
    const stance = 0.63 - 0.18 * gallop;
    const step = (0.85 + 0.72 * gallop) * energy;
    const forward =
      phase < stance ? step * (0.5 - phase / stance) : step * (-0.5 + (phase - stance) / (1 - stance));
    const lift =
      phase < stance
        ? 0
        : Math.sin((Math.PI * (phase - stance)) / (1 - stance)) * (0.19 + 0.23 * gallop) * energy;
    const down = 0.965 - lift,
      reach = Math.min(0.979, Math.hypot(down, forward));
    const bend = (front ? 1 : -1) * Math.acos(clamp((reach * reach - 0.25 - 0.2304) / 0.48, -1, 1));
    hip.rotation.x =
      -Math.atan2(forward, down) - Math.atan2(0.48 * Math.sin(bend), 0.5 + 0.48 * Math.cos(bend));
    knee.rotation.x = bend;
    foot.rotation.x = -hip.rotation.x - bend;
  }
}
function poseRangeHorse(m, h, map, t, f) {
  const a = m.userData,
    dead = !!h.pieces;
  const caught = !dead && f?.target === h.id && ['pin', 'tear'].includes(f.stage);
  const tilt = caught ? 1.34 * (f.stage === 'tear' ? 1 : terrainFade(0.08, 0.87, f.elapsed / f.duration)) : 0;
  for (const cap of a.caps) cap.visible = dead;
  rangeHorseLegs(a, h, t, dead || tilt > 0.45);
  if (dead) {
    m.position.set(0, 0, 0);
    m.rotation.set(0, 0, 0);
    m.scale.setScalar(1);
    a.parts.forEach((n, i) => {
      const b = h.pieces[i];
      n.position.set(b.x, b.y, b.z);
      n.rotation.set(b.pitch, b.yaw, b.roll, 'YXZ');
      n.scale.setScalar(h.scale);
    });
  } else {
    const sn = Math.sin(h.yaw),
      cs = Math.cos(h.yaw),
      floor = rangeFloor(map, h.x, h.z);
    const slope = clamp(
      (rangeFloor(map, h.x + sn * 0.6, h.z + cs * 0.6) - rangeFloor(map, h.x - sn * 0.6, h.z - cs * 0.6)) / 1.2,
      -0.55,
      0.55,
    );
    m.position.set(
      h.x,
      floor +
        (0.13 * tilt) / 1.34 +
        Math.abs(Math.sin(h.phase * Math.PI * 2)) * 0.065 * clamp(h.speed / 6, 0, 1),
      h.z,
    );
    m.rotation.set(-Math.atan(slope) * (1 - tilt / 1.34), h.yaw, tilt, 'YXZ');
    m.scale.setScalar(h.scale);
    a.parts.forEach((n, i) => {
      n.position.copy(a.pivots[i]);
      n.rotation.set(0, 0, 0);
      n.scale.setScalar(1);
    });
  }
}
function drawRangeDragon(realm, art, map, f, t) {
  const boss = (realm.sargat ||= buildDragonScene(realm)),
    rig = boss.rig,
    g = rig.g;
  if (g.parent !== art.group) art.group.add(g);
  const dx = map === 'road' ? nearest(f.x, game.x) - f.x : 0,
    dz = map === 'road' ? nearest(f.z, game.z) - f.z : 0;
  g.visible = true;
  g.position.set(f.x + dx, f.y, f.z + dz);
  const floor = rangeFloor(map, f.x, f.z),
    lift = Math.max(0, f.y - floor);
  const u = clamp(f.elapsed / f.duration, 0, 1);
  const pin = f.stage === 'pin',
    tear = f.stage === 'tear',
    dive = f.stage === 'dive',
    rise = f.stage === 'rise';
  // Pitch at the shoulder on impact; the jaw reaches the horse's actual rump before it pulls back.
  const bow = pin
    ? rangeClamp(0.22, 0.64, terrainFade(0, 0.48, u))
    : tear
      ? 0.64 - 0.2 * terrainFade(0.3, 0.64, u)
      : dive
        ? 0.22 * terrainFade(0.63, 1, u)
        : rise
          ? 0.44 * (1 - terrainFade(0, 0.45, u))
          : 0;
  g.rotation.set(bow * 0.32 + (dive ? 0.13 * Math.sin(Math.PI * u) : 0), f.yaw, 0, 'YXZ');
  const d = art.pose;
  d.anim = f.clock;
  d.rangeStage = f.stage;
  d.lift = lift;
  d.mode = f.stage === 'depart' ? 'takeoff' : pin || tear ? 'recover' : 'orbit';
  d.left = f.duration - f.elapsed;
  d.span = f.duration;
  rig.rangeFloor = map === 'march' ? marchFloor : walkingSurface;
  poseSargat(rig, d, t);
  if (pin || tear || dive || rise) {
    rig.body.position.y -= bow * 0.62;
    rig.neck.rotation.x = bow * 1.35;
    rig.head.rotation.x = bow * 0.63;
    rig.neck.rotation.y = tear ? -0.12 + 0.35 * terrainFade(0.32, 0.63, u) : 0.035;
    rig.head.rotation.y = tear ? -0.16 * Math.sin(Math.PI * u) : 0;
    const gape = pin
      ? rangeClamp(0.62, 0.12, terrainFade(0.06, 0.44, u))
      : tear
        ? 0.1 + 0.48 * terrainFade(0.43, 0.73, u)
        : dive
          ? 0.63 * terrainFade(0.45, 0.86, u)
          : 0.2 * (1 - u);
    rig.jaw.rotation.x = gape;
    if (art.prey && (pin || tear)) {
      const grip = pin ? terrainFade(0, 0.32, u) : 1 - terrainFade(0.78, 1, u);
      rangeGrip(rig, art.prey, grip);
    }
    for (const w of rig.wings)
      shapeWing(
        w,
        pin
          ? rangeClamp(0.9, 0.38, u)
          : tear
            ? 0.35 + 0.14 * Math.sin(Math.PI * u)
            : rise
              ? rangeClamp(0.44, 1, u)
              : 1,
        dive ? -0.32 + 0.37 * u : rise ? Math.sin(f.clock * 4) * 0.72 : -0.23,
      );
  }
  const shade = boss.shade;
  if (shade.parent !== art.group) art.group.add(shade);
  shade.position.set(f.x + dx, floor + 0.041, f.z + dz);
  shade.scale.set(2.2 + Math.min(5, lift) * 0.13, 1, 4.2 + Math.min(5, lift) * 0.14);
  shade.rotation.set(0, f.yaw, 0);
  shade.visible = lift < 11;
}
function witnessCamera(realm, art, g, h, f) {
  const c = realm.camera,
    u = clamp(f.elapsed / f.duration, 0, 1),
    sn = Math.sin(f.track),
    cs = Math.cos(f.track);
  const toward = f.side;
  let along, across, eyeY, targetX, targetZ, targetY, lens;
  const land = rangeFloor(f.map, h.x, h.z);
  if (f.stage === 'watch') {
    along = 1.25 - 0.85 * u;
    across = 6.3 + 0.55 * u;
    eyeY = 1.7 + 0.22 * u;
    targetX = h.x;
    targetZ = h.z;
    targetY = land + 1.35;
    lens = 39;
  } else if (f.stage === 'stalk' || f.stage === 'dive') {
    const k = f.stage === 'stalk' ? 0.64 - 0.07 * u : 0.57 - 0.12 * u;
    targetX = rangeClamp(h.x, f.x, k);
    targetZ = rangeClamp(h.z, f.z, k);
    targetY = rangeClamp(land + 1.1, f.y + 2.1, k) + 0.26;
    across = f.stage === 'stalk' ? 19.1 - 2.4 * u : 16.7 - 4.5 * u;
    along = -1.5;
    eyeY = 3.5;
    lens = 53;
  } else {
    const k = f.stage === 'rise' ? 0.28 + 0.19 * u : 0.25;
    targetX = rangeClamp(h.x, f.x, k);
    targetZ = rangeClamp(h.z, f.z, k);
    targetY = rangeClamp(
      land + (f.stage === 'pin' ? 1.13 - 0.45 * terrainFade(0, 0.8, u) : 0.56),
      f.y + 1.7,
      k,
    );
    along = f.stage === 'rise' ? -1.3 : -0.5;
    across = f.stage === 'rise' ? 8.3 + 3.9 * u : 7.6 + (f.stage === 'pin' ? 0.72 * (1 - u) : 0.5 * u);
    eyeY = f.stage === 'rise' ? 2.15 + 1.7 * u : 1.77;
    lens = f.stage === 'rise' ? 48 : 42;
  }
  // Maintain horizontal framing in a narrow browser. The same actors remain in shot in portrait.
  across *= Math.max(1, 1.36 / c.aspect);
  if (f.map === 'road') {
    targetX = nearest(targetX, g.x);
    targetZ = nearest(targetZ, g.z);
  }
  const x = targetX + cs * toward * across + sn * along,
    z = targetZ - sn * toward * across + cs * along;
  c.position.set(x, Math.max(rangeFloor(f.map, x, z) + 1.25, land + eyeY + (f.stage === 'stalk' ? 1.3 : 0)), z);
  c.fov = lens;
  c.lookAt(targetX, targetY, targetZ);
  c.updateProjectionMatrix();
  c.updateMatrixWorld(true);
  // A spooked horse can run between a shoulder-height lens and the kill. Cull the part of
  // the herd that intersects the near sightline, as we do the hero when a wall shortens a boom.
  const dx = x - targetX,
    dz = z - targetZ,
    span = dx * dx + dz * dz;
  for (const pool of art.pool.values())
    for (const view of pool) {
      const m = view.mount;
      if (!m.visible || m === art.prey || !m.userData.rangeId) continue;
      const ox = m.position.x - targetX,
        oz = m.position.z - targetZ;
      const along = (ox * dx + oz * dz) / span;
      const sideDistance = Math.hypot(ox - dx * along, oz - dz * along);
      if (
        Math.hypot(m.position.x - x, m.position.z - z) < 3.1 ||
        (along > 0.15 && along < 1.3 && sideDistance < 1.62)
      ) {
        m.visible = false;
        view.shade.visible = false;
      }
    }
  if (f.map === 'road') realm.skyMesh.position.copy(c.position);
  realm.hideHands();
  if (realm.fieldHero) realm.fieldHero.visible = false;
  if (realm.marchView?.hero) realm.marchView.hero.visible = false;
  if (realm.marker) realm.marker.visible = false;
  art.fill.position.set(targetX + cs * toward * 3.4, land + 5, targetZ - sn * toward * 3.4);
}
function drawHorseRange(realm, g, t) {
  const r = g.horseRange,
    f = r?.flight,
    map = g.march ? 'march' : 'road',
    observer = g.march || g;
  $('play').classList.toggle('horse-witness', Boolean(f?.witness));
  if (!r && !realm.rangeArt) return;
  const art = (realm.rangeArt ||= {
    group: new THREE.Group(),
    pool: new Map(),
    pose: { hp: 1 },
    fill: new THREE.PointLight(0xffdbb1, 18, 15, 2),
  });
  const scene = map === 'march' ? realm.marchView.scene : realm.scene;
  if (art.group.parent !== scene) scene.add(art.group);
  if (!art.fill.parent) art.group.add(art.fill);
  art.fill.visible = !!f?.witness;
  const used = new Map(),
    entries = [];
  art.prey = null;
  for (const p of horsePastures)
    if (p.map === map)
      for (const h of r?.pastures[p.id] || []) {
        const d = rangeMapDist(map, h, observer);
        if (d < 62 || f?.target === h.id) entries.push({ h, d });
      }
  entries.sort((a, b) => (b.h.id === f?.target) - (a.h.id === f?.target) || a.d - b.d);
  for (const { h, d } of entries.slice(0, 9)) {
    const pool = art.pool.get(h.coat) || [];
    art.pool.set(h.coat, pool);
    const slot = used.get(h.coat) || 0;
    used.set(h.coat, slot + 1);
    if (!pool[slot]) {
      const mount = makeRangeMount(h.coat),
        shade = footShade();
      art.group.add(mount, shade);
      pool[slot] = { mount, shade };
    }
    const { mount, shade } = pool[slot];
    mount.visible = true;
    mount.userData.rangeId = h.id;
    poseRangeHorse(mount, h, map, t, f);
    const dx = map === 'road' ? nearest(h.x, g.x) - h.x : 0,
      dz = map === 'road' ? nearest(h.z, g.z) - h.z : 0;
    if (dx || dz) {
      mount.position.x += dx;
      mount.position.z += dz;
    }
    if (f?.target === h.id) art.prey = mount;
    shade.visible = d < 38;
    shade.scale.set(0.78, 1, h.pieces ? 2.8 : 2.35);
    shade.position.set(h.x + dx, rangeFloor(map, h.x, h.z) + 0.023, h.z + dz);
    shade.rotation.y = h.yaw;
  }
  for (const [coat, pool] of art.pool)
    for (let i = used.get(coat) || 0; i < pool.length; i++)
      pool[i].mount.visible = pool[i].shade.visible = false;
  const boss = realm.sargat;
  if (!f?.witness && art.returnFov !== undefined) {
    realm.camera.fov = art.returnFov;
    realm.camera.updateProjectionMatrix();
    delete art.returnFov;
  }
  if (f && (rangeMapDist(map, f, observer) < 90 || f.witness)) {
    drawRangeDragon(realm, art, map, f, t);
    if (f.witness) {
      art.returnFov ??= realm.camera.fov;
      const h = r.pastures[f.pasture].find((h) => h.id === f.target);
      if (h) witnessCamera(realm, art, g, h, f);
    }
  } else if (boss && boss.rig.g.parent === art.group) {
    realm.scene.add(boss.rig.g, boss.shade);
    boss.rig.rangeFloor = null;
    if (map === 'march' || dragonOutOnRange(g) || !g.dragon || rangeMapDist(map, g, g.dragon) >= 74)
      boss.rig.g.visible = boss.shade.visible = false;
  }
}

function validHorseRange(g) {
  const r = g.horseRange;
  if (r == null) return true;
  const numeric = (obj, keys) => keys.every((k) => Number.isFinite(obj[k]));
  if (
    r.version !== 1 ||
    typeof r.witnessed !== 'boolean' ||
    !Number.isInteger(r.kills) ||
    r.kills < 0 ||
    !numeric(r, ['clock', 'cooldown', 'patrol']) ||
    !r.pastures ||
    Array.isArray(r.pastures)
  )
    return false;
  for (const [id, herd] of Object.entries(r.pastures)) {
    const p = horsePastures.find((p) => p.id === id);
    if (!p || !Array.isArray(herd) || herd.length !== (id === 'stud' ? 5 : 3)) return false;
    for (const [i, h] of herd.entries()) {
      if (
        !h ||
        h.id !== id + '-' + i ||
        h.pasture !== id ||
        !Number.isInteger(h.coat) ||
        !horseCoats[h.coat] ||
        !numeric(h, [
          'x',
          'z',
          'yaw',
          'seed',
          'scale',
          'phase',
          'speed',
          'next',
          'tx',
          'tz',
          'fear',
          'fleeYaw',
          'serial',
        ]) ||
        h.scale < 0.6 ||
        h.scale > 1.4
      )
        return false;
      if (
        h.pieces &&
        (!Array.isArray(h.pieces) ||
          h.pieces.length !== 3 ||
          !Number.isFinite(h.death) ||
          !h.pieces.every(
            (b) => b && numeric(b, ['x', 'y', 'z', 'vx', 'vy', 'vz', 'pitch', 'roll', 'yaw', 'spin', 'age']),
          ))
      )
        return false;
    }
  }
  const f = r.flight;
  if (!f) return true;
  const pasture = horsePastures.find((p) => p.id === f.pasture && p.map === f.map);
  if (
    !pasture ||
    !r.pastures[f.pasture] ||
    !['depart', 'patrol', 'home', ...Object.keys(horseMoves)].includes(f.stage) ||
    typeof f.witness !== 'boolean' ||
    !numeric(f, ['x', 'y', 'z', 'yaw', 'fromX', 'fromY', 'fromZ', 'fromYaw', 'clock', 'elapsed', 'duration']) ||
    f.duration <= 0
  )
    return false;
  if (f.stage === 'home') return numeric(f, ['toX', 'toZ']) && !f.witness;
  if (f.stage === 'depart' || f.stage === 'patrol') return !f.witness;
  return numeric(f, ['track', 'side']) && r.pastures[f.pasture].some((h) => h.id === f.target);
}
function rangeWhinny(h, observer, witness) {
  if (!soundOn || !active || document.hidden || !audioCtx || !prefs.effects) return;
  const dist = witness ? 4 : rangeMapDist(game.march ? 'march' : 'road', h, observer);
  if (dist > 49) return;
  const ctx = audioCtx,
    rate = 22050;
  if (!rangeWhinny.buffer) {
    const buf = ctx.createBuffer(1, Math.floor(rate * 1.04), rate),
      data = buf.getChannelData(0);
    let phase = 0,
      chest = 0,
      breath = 0,
      random = 71333;
    for (let i = 0; i < data.length; i++) {
      const t = i / rate,
        k = i / data.length;
      random = (Math.imul(1664525, random) + 1013904223) >>> 0;
      breath += 0.4 * (random / 2147483648 - 1 - breath);
      const pitch = 465 + 260 * Math.sin(k * Math.PI) - 235 * k + 24 * Math.sin(34 * t);
      phase += (2 * Math.PI * pitch) / rate;
      chest += (2 * Math.PI * (160 + 58 * Math.sin(k * Math.PI))) / rate;
      const flutter = 1 - terrainFade(0.35, 0.83, k) * (0.38 - 0.38 * Math.sin(t * (53 + 8 * k)));
      const env = terrainFade(0, 0.12, k) * (1 - terrainFade(0.66, 1, k)) * flutter;
      data[i] =
        env *
        (0.27 * Math.sin(phase) +
          0.13 * Math.sin(phase * 2 + 0.15 * Math.sin(chest)) +
          0.052 * Math.sin(phase * 3) +
          0.17 * Math.sin(chest) +
          0.037 * breath);
    }
    rangeWhinny.buffer = buf;
  }
  const source = ctx.createBufferSource(),
    gain = ctx.createGain();
  source.buffer = rangeWhinny.buffer;
  source.playbackRate.value = 0.91 + horseRandom(h.seed) * 0.16;
  gain.gain.value = prefs.effects * 0.43 * (1 - dist / 53);
  source.connect(gain).connect(ctx.destination);
  source.onended = () => {
    source.disconnect();
    gain.disconnect();
  };
  source.start();
}
function rangeGrip(rig, mount, grip) {
  const samples = (rig.gripVectors ||= Array.from({ length: 3 }, () => new THREE.Vector3()));
  const [tip, target, direction] = samples;
  const haunch = mount.userData.parts[1];
  target.set(0, 0.13, -0.2);
  haunch.localToWorld(target);
  // Each correction is measured in the current joint's own frame. Both the falling animal and
  // the unequally moving quarters can therefore remain between the teeth on uneven ground.
  for (let i = 0; i < 4; i++) {
    for (const bone of [rig.neck, rig.head]) {
      tip.set(0, -0.025, 0.87);
      rig.head.localToWorld(tip);
      bone.worldToLocal(tip);
      direction.copy(target);
      bone.worldToLocal(direction);
      const yaw = Math.atan2(
        tip.z * direction.x - tip.x * direction.z,
        tip.z * direction.z + tip.x * direction.x,
      );
      bone.rotation.y = clamp(bone.rotation.y + clamp(yaw, -0.28, 0.28) * grip, -0.76, 0.76);
      const pitch = Math.atan2(
        tip.y * direction.z - tip.z * direction.y,
        tip.y * direction.y + tip.z * direction.z,
      );
      bone.rotation.x = clamp(bone.rotation.x + clamp(pitch, -0.33, 0.33) * grip, -0.6, 1.58);
    }
  }
  rig.gripTarget ||= new THREE.Vector3();
  rig.gripTip ||= new THREE.Vector3();
  rig.gripTarget.copy(target);
  rig.gripTip.set(0, -0.025, 0.87);
  rig.head.localToWorld(rig.gripTip);
}

function shapeRangeLegs(m, coat) {
  const fur = horseHide(coat, false);
  // Forearms narrow across the carpus; hind legs carry a long gaskin back to the hock.
  const fore = [
      [-0.54, 0.052, 0.062, 0],
      [-0.49, 0.073, 0.082, 0.013],
      [-0.43, 0.071, 0.074, 0.016],
      [-0.33, 0.081, 0.083, -0.006],
      [-0.15, 0.105, 0.125, -0.018],
      [0.05, 0.123, 0.161, -0.033],
      [0.21, 0.151, 0.195, -0.065],
      [0.35, 0.132, 0.16, -0.08],
      [0.43, 0.06, 0.07, -0.06],
    ],
    hind = [
      [-0.54, 0.065, 0.07, 0],
      [-0.48, 0.088, 0.101, 0.015],
      [-0.37, 0.099, 0.118, 0.03],
      [-0.21, 0.132, 0.176, 0.015],
      [-0.04, 0.175, 0.224, -0.036],
      [0.13, 0.185, 0.249, -0.077],
      [0.28, 0.162, 0.214, -0.086],
      [0.4, 0.094, 0.14, -0.074],
      [0.45, 0.045, 0.061, -0.07],
    ];
  const pastern = new THREE.MeshStandardMaterial({
    color: coat === horseCoats[3] ? 0x77716a : 0x504039,
    roughness: 0.87,
  });
  const horn = new THREE.MeshStandardMaterial({ color: 0x49403c, roughness: 0.56 });
  for (const { hip, knee, foot, front } of m.userData.legs) {
    for (const group of [hip, knee, foot]) {
      for (const child of [...group.children])
        if (child.isMesh) {
          group.remove(child);
          child.geometry.dispose();
        }
    }
    tailored(hip, 'Мышечный пояс', interpolateSections(front ? fore : hind, 0.05), fur, 18);
    const cannon = front
      ? [
          [-0.5, 0.045, 0.047, 0.012],
          [-0.45, 0.053, 0.061, 0.006],
          [-0.37, 0.052, 0.053, -0.012],
          [-0.22, 0.054, 0.056, -0.026],
          [-0.13, 0.063, 0.063, -0.031],
          [-0.065, 0.071, 0.08, -0.01],
          [0.01, 0.075, 0.083, 0.007],
          [0.048, 0.053, 0.055, 0.003],
        ]
      : [
          [-0.5, 0.05, 0.053, 0.012],
          [-0.44, 0.056, 0.064, -0.006],
          [-0.33, 0.054, 0.058, -0.03],
          [-0.19, 0.062, 0.067, -0.055],
          [-0.11, 0.072, 0.081, -0.064],
          [-0.05, 0.078, 0.091, -0.051],
          [0.005, 0.084, 0.1, 0.003],
          [0.053, 0.063, 0.068, 0.012],
        ];
    tailored(knee, 'Пясть', interpolateSections(cannon, 0.05), pastern, 16);
    tailored(
      foot,
      'Копыто',
      [
        [-0.094, 0.097, 0.123, 0.047],
        [-0.084, 0.102, 0.127, 0.046],
        [-0.051, 0.095, 0.112, 0.035],
        [0.01, 0.079, 0.084, 0.012],
        [0.036, 0.051, 0.054, -0.004],
      ],
      horn,
      22,
    );
  }
}
