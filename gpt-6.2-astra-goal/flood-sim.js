'use strict';

// Metres in the valley, seconds on the river. The bow faces -Z at zero yaw.
(function (root) {
  const capacity = 2;
  const limit = 270;
  const increment = 1 / 60;
  const bounds = Object.freeze({ minZ: -79, maxZ: 82, islandMinZ: -41, islandMaxZ: 41 });
  const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
  const smooth = (v) => v * v * (3 - 2 * v);
  const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const sites = Object.freeze(
    [
      {
        id: 'home',
        name: 'Высокий причал',
        title: 'Убежище',
        x: 0,
        z: 65,
        buildX: 0,
        buildZ: 72,
        faceX: 0,
        faceZ: -1,
      },
      {
        id: 'roof',
        name: 'Крыша красильни',
        title: 'Аглая',
        x: 22,
        z: 7,
        buildX: 28.4,
        buildZ: 7,
        faceX: -1,
        faceZ: 0,
      },
      {
        id: 'loft',
        name: 'Сенной чердак',
        title: 'Тимофей',
        x: 4,
        z: -54,
        buildX: 4,
        buildZ: -61,
        faceX: 0,
        faceZ: 1,
      },
      {
        id: 'mill',
        name: 'Мельница',
        title: 'Ящик лекарств',
        x: -23,
        z: -18,
        buildX: -29.5,
        buildZ: -18,
        faceX: 1,
        faceZ: 0,
      },
    ].map(Object.freeze),
  );
  const manifests = {
    roof: { mass: 64, take: 'Взять Аглаю на борт' },
    loft: { mass: 82, take: 'Взять Тимофея на борт' },
    mill: { mass: 38, take: 'Взять ящик лекарств' },
  };
  const obstacles = Object.freeze(
    [
      { id: 'refuge-piles', kind: 'pier', x: 0, z: 72, r: 3.8 },
      { id: 'dyehouse', kind: 'house', x: 28.4, z: 7, r: 3.65 },
      { id: 'hayloft', kind: 'house', x: 4, z: -61, r: 4.1 },
      { id: 'watermill', kind: 'mill', x: -29.5, z: -18, r: 3.6 },
      { id: 'old-stone', kind: 'rock', x: 15.9, z: 28, r: 1.43 },
      { id: 'bridge-foot', kind: 'pile', x: 25.8, z: -20.8, r: 0.94 },
      { id: 'west-willow', kind: 'snag', x: -13.2, z: 27, r: 1.02 },
      { id: 'mill-stump', kind: 'snag', x: -14.7, z: -30.1, r: 0.93 },
      { id: 'boulder', kind: 'rock', x: -18.7, z: -52.8, r: 1.31 },
      { id: 'drifting-trunk', kind: 'log', x: 18.9, z: -13, r: 0.65, length: 4.5 },
      { id: 'willow-limb', kind: 'log', x: -20.1, z: 13, r: 0.42, length: 2.7 },
    ].map(Object.freeze),
  );

  function islandCenter(z) {
    return 1.25 * Math.sin((z + 7) / 22) - 0.5;
  }

  function banks(z) {
    const bed = 0.9 + 2.6 * Math.sin((z - 8) / 26);
    const width = 28.8 + 2.9 * Math.cos((z + 5) / 26);
    const halfIsland = Math.abs(z) < 41 ? 9.9 * Math.sqrt(1 - (z / 41) ** 2) : 0;
    const mid = islandCenter(z);
    return {
      left: bed - width,
      right: bed + width + 1.2 * Math.sin(z / 14),
      islandLeft: halfIsland ? mid - halfIsland : null,
      islandRight: halfIsland ? mid + halfIsland : null,
    };
  }

  function channel(x, z) {
    const b = banks(z);
    if (z < bounds.minZ || z > bounds.maxZ || x < b.left || x > b.right) return 'land';
    if (b.islandLeft === null) return 'open';
    if (x < b.islandLeft) return 'west';
    if (x > b.islandRight) return 'east';
    return 'land';
  }

  function waterLevel(time) {
    return smooth(clamp(time / limit, 0, 1));
  }

  function current(x, z, time = 0) {
    const b = banks(z);
    const branch = channel(x, z);
    if (branch === 'land') return { x: 0, z: 0 };
    const tide = waterLevel(time);
    const west = branch === 'west';
    const left = branch === 'east' ? b.islandRight : b.left;
    const right = west ? b.islandLeft : b.right;
    const pos = clamp((x - left) / (right - left), 0, 1);
    const midstream = 4 * pos * (1 - pos);
    const branchSpeed = west ? 0.53 : branch === 'east' ? 1.56 : 0.98;
    const nearRefuge = 1 - 0.66 * Math.exp(-((z - 65) ** 2 + x * x) / 125);
    const rate = (0.18 + branchSpeed * midstream) * (0.76 + tide * 0.77) * nearRefuge;
    const bend = 0.14 * Math.cos((z - 8) / 26) + 0.085 * Math.sin(z / 13 + time * 0.04);
    return { x: rate * bend, z: rate };
  }

  function obstacleAt(o, time = 0) {
    if (o.kind !== 'log') return o;
    // Timber caught in a back-eddy drifts, turns broadside and circles back upstream.
    const p = time * (o.id === 'drifting-trunk' ? 0.095 : 0.13) + (o.id === 'willow-limb' ? 1.7 : 0);
    return {
      ...o,
      x: o.x + Math.cos(p) * 1.55,
      z: o.z + Math.sin(p) * 4.55,
      yaw: 0.45 + Math.sin(p + 1) * 0.87,
    };
  }

  function create() {
    return {
      version: 1,
      phase: 'active',
      outcome: null,
      reason: '',
      x: 0,
      z: 65,
      yaw: 0,
      vx: 0,
      vz: 0,
      turn: 0,
      hull: 100,
      time: 0,
      carryTime: 0,
      moored: true,
      cargo: [],
      delivered: [],
      hits: 0,
      lastImpact: -10,
      impactPower: 0,
      impactKind: '',
      throttle: 0,
      steer: 0,
      stroke: 0,
      travel: 0,
    };
  }

  const speed = (s) => Math.hypot(s.vx, s.vz);
  const mass = (s) => s.cargo.reduce((m, id) => m + manifests[id].mass, 169);
  const draft = (s) => 0.19 + (mass(s) - 169) * 0.00105;

  function settle(s, reason) {
    if (s.phase !== 'active') return null;
    s.phase = 'ended';
    s.reason = reason;
    s.outcome = s.delivered.length === 3 ? 'full' : s.delivered.length ? 'partial' : 'failed';
    s.vx = s.vz = s.turn = s.throttle = s.steer = 0;
    return { type: 'end', id: s.outcome, reason, ids: s.delivered.slice() };
  }

  // Positive in navigable water. For an upright ellipse the implicit function divided
  // by its gradient is a metric distance near the shore, including the island's tips.
  function shoreDistance(x, z) {
    const b = banks(z);
    const dx = (x - islandCenter(z)) / 9.9;
    const dz = z / 41;
    const radius = Math.hypot(dx, dz);
    const island = ((radius - 1) * radius) / (Math.hypot(dx / 9.9, dz / 41) || 0.01);
    return Math.min(x - b.left, b.right - x, z - bounds.minZ, bounds.maxZ - z, radius ? island : -9.9);
  }

  function depth(x, z, time = 0) {
    const shore = shoreDistance(x, z);
    if (shore < 0) return 0;
    // The western backwater shelves gradually. High water gives loaded boats more clearance.
    return 0.09 + Math.min(20, shore) * (channel(x, z) === 'west' ? 0.084 : 0.105) + 0.17 * waterLevel(time);
  }

  function solidContact(x, z, solids) {
    let distance = shoreDistance(x, z),
      kind = 'bank',
      nx = 0,
      nz = 0;
    for (const o of solids) {
      if (Math.abs(x - o.x) > o.r + 4 || Math.abs(z - o.z) > o.r + 4) continue;
      let dx = x - o.x,
        dz = z - o.z;
      if (o.length) {
        const ux = Math.sin(o.yaw),
          uz = -Math.cos(o.yaw);
        const along = clamp(dx * ux + dz * uz, -o.length / 2, o.length / 2);
        dx -= ux * along;
        dz -= uz * along;
      }
      const d = Math.hypot(dx, dz);
      if (d - o.r < distance) {
        distance = d - o.r;
        kind = o.kind;
        nx = d > 0.0001 ? dx / d : 1;
        nz = d > 0.0001 ? dz / d : 0;
      }
    }
    if (distance >= 0.84) return null;
    if (kind === 'bank') {
      nx = shoreDistance(x + 0.045, z) - shoreDistance(x - 0.045, z);
      nz = shoreDistance(x, z + 0.045) - shoreDistance(x, z - 0.045);
      const n = Math.hypot(nx, nz) || 1;
      nx /= n;
      nz /= n;
    }
    return { distance, nx, nz, kind };
  }

  function contactHull(s, solids) {
    const fx = Math.sin(s.yaw),
      fz = -Math.cos(s.yaw);
    for (const offset of [1.22, -1.15, 0]) {
      const c = solidContact(s.x + fx * offset, s.z + fz * offset, solids);
      if (!c) continue;
      const radius = offset ? 0.63 : 0.83;
      const overlap = radius - c.distance;
      if (overlap <= 0) continue;
      s.x += c.nx * overlap;
      s.z += c.nz * overlap;
      const inbound = -(s.vx * c.nx + s.vz * c.nz);
      if (inbound <= 0) continue;
      s.vx += inbound * c.nx * 1.13;
      s.vz += inbound * c.nz * 1.13;
      s.turn -= offset * (fz * c.nx - fx * c.nz) * Math.min(inbound * 0.12, 0.42);
      if (inbound < 1.35 || s.time - s.lastImpact < 0.85) continue;
      const hard = ['rock', 'pile', 'pier'].includes(c.kind) ? 1.12 : c.kind === 'bank' ? 0.67 : 0.89;
      const loss = Math.min(39, (inbound - 1) ** 1.3 * 3.1 * hard);
      s.hull = Math.max(0, s.hull - loss);
      s.hits++;
      s.impactKind = c.kind;
      s.impactPower = loss;
      s.lastImpact = s.time;
    }
  }

  function tick(s, throttle, steer, brake) {
    const dt = increment;
    s.time += dt;
    s.throttle = throttle;
    s.steer = steer;
    if (s.moored && (Math.abs(throttle) > 0.04 || Math.abs(steer) > 0.04)) s.moored = false;
    if (!s.moored) {
      const m = mass(s),
        light = 169 / m;
      const flux = current(s.x, s.z, s.time);
      const fx = Math.sin(s.yaw),
        fz = -Math.cos(s.yaw),
        rx = -fz,
        rz = fx;
      const forward = (s.vx - flux.x) * fx + (s.vz - flux.z) * fz;
      const sideways = (s.vx - flux.x) * rx + (s.vz - flux.z) * rz;
      const rowing = brake ? 0 : throttle * (throttle >= 0 ? 4.75 : 3.15);
      const u = (rowing - forward * (0.27 + Math.abs(forward) * 0.078)) * light;
      const v = -sideways * (1.92 + Math.abs(sideways) * 0.16) * Math.sqrt(light);
      s.vx += (u * fx + v * rx) * dt;
      s.vz += (u * fz + v * rz) * dt;
      const silt = Math.max(0, draft(s) - depth(s.x, s.z, s.time));
      if (silt > 0) {
        const bottomDrag = Math.exp(-dt * silt * 19);
        s.vx *= bottomDrag;
        s.vz *= bottomDrag;
      }
      if (brake) {
        // Backwater on both oars. The current still moves the hull between strokes.
        const arrest = Math.exp(-dt * 3.1 * light);
        s.vx *= arrest;
        s.vz *= arrest;
      }
      const targetTurn = steer * (1.42 + Math.min(2, Math.abs(forward)) * 0.1) * Math.sqrt(light);
      s.turn += (targetTurn - s.turn) * (1 - Math.exp(-dt * 4.2 * light));
      s.yaw = angle(s.yaw + s.turn * dt);
      const x = s.x,
        z = s.z;
      s.x += s.vx * dt;
      s.z += s.vz * dt;
      contactHull(
        s,
        obstacles.map((o) => obstacleAt(o, s.time)),
      );
      s.travel += Math.hypot(s.x - x, s.z - z);
      s.stroke =
        (s.stroke +
          dt *
            Math.max(Math.abs(throttle), Math.abs(steer) * 0.69, brake && speed(s) > 0.24 ? 0.55 : 0) *
            4.1) %
        (2 * Math.PI);
    }
    if (s.hull <= 0) return settle(s, 'hull');
    if (s.time >= limit - 1e-7) {
      s.time = limit;
      return settle(s, 'crest');
    }
    return null;
  }

  function step(s, axes, dt) {
    if (!s || s.phase !== 'active' || !Number.isFinite(dt) || dt <= 0) return null;
    const throttle = clamp(Number(axes?.throttle) || 0, -1, 1);
    const steer = clamp(Number(axes?.steer) || 0, -1, 1);
    s.carryTime += Math.min(dt, limit);
    let event = null;
    while (s.carryTime + 1e-10 >= increment && s.phase === 'active') {
      s.carryTime = Math.max(0, s.carryTime - increment);
      event = tick(s, throttle, steer, Boolean(axes?.brake));
    }
    if (s.phase !== 'active' || s.carryTime < 1e-10) s.carryTime = 0;
    return event;
  }

  function berth(s) {
    return sites.find((o) => Math.hypot(s.x - o.x, s.z - o.z) <= (o.id === 'home' ? 5 : 4.5));
  }

  function action(s) {
    if (!s || s.phase !== 'active') return null;
    const site = berth(s);
    if (!site) return null;
    const { id } = site;
    if (id !== 'home' && (s.cargo.includes(id) || s.delivered.includes(id))) return null;
    if (id === 'home' && !s.cargo.length && !s.delivered.length) return null;
    const kind = id === 'home' ? (s.cargo.length ? 'unload' : 'finish') : 'board';
    if (kind === 'board' && s.cargo.length >= capacity)
      return { kind, id, label: 'Оба места заняты · вернитесь к причалу', enabled: false, reason: 'full' };
    if (speed(s) > 2.6) return { kind, id, label: 'Погасите ход у причала', enabled: false, reason: 'speed' };
    const label =
      kind === 'board'
        ? manifests[id].take
        : kind === 'finish'
          ? 'Закончить рейс у причала'
          : s.cargo.every((entry) => entry === 'mill')
            ? 'Передать лекарства'
            : s.cargo.includes('mill')
              ? 'Высадить пассажира и передать лекарства'
              : 'Высадить на берег';
    return { kind, id, label, enabled: true };
  }

  function moor(s) {
    s.vx = s.vz = s.turn = 0;
    s.moored = true;
  }

  function finish(s) {
    if (!s || s.phase !== 'active' || berth(s)?.id !== 'home' || speed(s) > 2.6 || s.cargo.length)
      return null;
    return settle(s, 'return');
  }

  function interact(s) {
    const a = action(s);
    if (!a?.enabled) return null;
    if (a.kind === 'finish') return finish(s);
    moor(s);
    if (a.kind === 'board') {
      s.cargo.push(a.id);
      return { type: 'board', id: a.id, ids: [a.id] };
    }
    const ids = s.cargo.splice(0);
    s.delivered.push(...ids);
    if (s.delivered.length === 3) return settle(s, 'return');
    return { type: 'unload', id: 'home', ids };
  }

  function pack(s) {
    return { ...s, cargo: s.cargo.slice(), delivered: s.delivered.slice() };
  }

  function restore(data) {
    if (!data || data.version !== 1 || !['active', 'ended'].includes(data.phase)) return null;
    const p = create();
    for (const k of [
      'x',
      'z',
      'yaw',
      'vx',
      'vz',
      'turn',
      'hull',
      'time',
      'carryTime',
      'hits',
      'lastImpact',
      'impactPower',
      'throttle',
      'steer',
      'stroke',
      'travel',
    ]) {
      if (!Number.isFinite(data[k])) return null;
      p[k] = data[k];
    }
    if (!Array.isArray(data.cargo) || !Array.isArray(data.delivered)) return null;
    const ids = [...data.cargo, ...data.delivered];
    if (
      data.cargo.length > capacity ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => typeof id !== 'string' || !Object.hasOwn(manifests, id))
    )
      return null;
    if (
      p.time < 0 ||
      p.time > limit + 0.1 ||
      p.hull < 0 ||
      p.hull > 100 ||
      p.carryTime < 0 ||
      p.carryTime >= increment + 1e-7 ||
      Math.abs(p.vx) > 21 ||
      Math.abs(p.vz) > 21 ||
      Math.abs(p.turn) > 8 ||
      p.hits < 0 ||
      !Number.isInteger(p.hits) ||
      p.travel < 0 ||
      shoreDistance(p.x, p.z) < -0.5
    )
      return null;
    p.cargo = data.cargo.slice();
    p.delivered = data.delivered.slice();
    p.moored = data.moored === true;
    p.impactKind = typeof data.impactKind === 'string' ? data.impactKind.slice(0, 16) : '';
    if (data.phase === 'ended') {
      if (!['return', 'hull', 'crest'].includes(data.reason)) return null;
      settle(p, data.reason);
      if (data.outcome !== p.outcome) return null;
    } else if (!p.hull || p.time >= limit || p.delivered.length === 3) return null;
    return p;
  }

  const api = Object.freeze({
    bounds,
    sites,
    obstacles,
    limit,
    capacity,
    banks,
    channel,
    current,
    waterLevel,
    depth,
    obstacleAt,
    create,
    step,
    action,
    interact,
    finish,
    speed,
    draft,
    mass,
    pack,
    restore,
  });
  root.FloodSim = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
