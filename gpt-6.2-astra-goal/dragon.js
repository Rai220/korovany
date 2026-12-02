'use strict';

const dragonSite = Object.freeze({ x: 95, z: 120, name: 'Пепельная седловина' });
const dragonName = 'Саргат Пепельнокрылый';
const dragonHealth = 760;
// The marker is the saddle entrance. The beast rests four metres further along its flattest shelf.
const dragonPerch = { x: 98.9, z: 119.1 };
const dragonMoves = {
  perch: 'Охраняет седловину',
  roar: 'Прикрыл горло рогами',
  hunt: 'Подбирается к вам',
  biteWind: 'Отводит голову для укуса',
  bite: 'Укус · открыто горло',
  inhale: 'Раскаляется горло · уйдите вбок',
  flame: 'Бьёт огнём · уязвимо горло',
  chargeWind: 'Пригибает рога · шагните в сторону',
  charge: 'Идёт на таран',
  recover: 'Переводит дух · чешуя разошлась',
  takeoff: 'Взлёт · грудь прикрыта',
  orbit: 'Кружит · цельтесь в перепонки',
  brand: 'Покиньте огненный круг',
  cast: 'Сгусток в полёте · крылья раскрыты',
  impact: 'Огненный выброс · крылья раскрыты',
  descend: 'Садится · чешуя сомкнута',
  dead: 'Повержен',
};
// Deterministic field Foley. Air turbulence and a pulsed, resonant throat share the user's effects mixer.
const dragonSounds = new Map();
function dragonSound(kind, d) {
  if (
    typeof audioCtx === 'undefined' ||
    !audioCtx ||
    !soundOn ||
    !prefs.effects ||
    !active ||
    document.hidden
  )
    return;
  const ctx = audioCtx;
  if (!dragonSounds.has(kind)) {
    const rate = 22050,
      duration = kind === 'roar' ? 1.42 : kind === 'flame' ? 1.59 : kind === 'wing' ? 0.71 : 0.49;
    const buf = ctx.createBuffer(1, Math.ceil(rate * duration), rate),
      samples = buf.getChannelData(0);
    let state = 972103,
      rumble = 0,
      air = 0,
      phase = 0;
    for (let i = 0; i < samples.length; i++) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const u = i / samples.length,
        t = i / rate,
        noise = state / 2147483648 - 1;
      rumble += 0.047 * (noise - rumble);
      air += 0.43 * (noise - air);
      const env =
        Math.min(1, u / (kind === 'roar' ? 0.11 : 0.06)) * (1 - u) ** (kind === 'flame' ? 0.49 : 0.83);
      let voice;
      if (kind === 'roar') {
        phase += (2 * Math.PI * (41 + 24 * Math.sin(Math.PI * u) + 3.3 * Math.sin(27 * t))) / rate;
        const glottis = Math.max(0, Math.sin(phase + 0.09 * Math.sin(phase * 2))) ** 3;
        voice =
          0.39 * Math.sin(phase) +
          0.16 * Math.sin(phase * 2) +
          glottis * (0.39 * Math.sin(phase * 6 + 0.6) + 0.23 * Math.sin(phase * 13)) +
          0.6 * rumble +
          0.24 * air;
      } else if (kind === 'flame')
        voice = (0.82 * air + 0.78 * rumble) * (0.79 + 0.15 * Math.sin(t * 35) + 0.055 * Math.sin(t * 58));
      else if (kind === 'wing') voice = 1.72 * rumble + 0.33 * air * Math.sin(Math.PI * u);
      else voice = rumble * 1.8 + 0.22 * Math.sin(58 * Math.PI * t * (1 - 0.38 * u));
      samples[i] = Math.tanh(voice * 1.32) * env;
    }
    dragonSounds.set(kind, buf);
  }
  const source = ctx.createBufferSource(),
    gain = ctx.createGain();
  source.buffer = dragonSounds.get(kind);
  gain.gain.value =
    prefs.effects *
    (kind === 'roar' ? 0.4 : kind === 'flame' ? 0.37 : 0.28) *
    clamp(1.2 - distance(d, game) / 39, 0.22, 1) *
    (realmVoice.active ? 0.59 : 1);
  source.connect(gain).connect(ctx.destination);
  source.onended = () => {
    source.disconnect();
    gain.disconnect();
  };
  source.start();
}
function wakeDragon(s = game) {
  if (!s.dragon) {
    s.dragon = {
      kind: 'dragon',
      team: 'hostile',
      name: dragonName,
      minLevel: 5,
      maxHp: dragonHealth,
      hp: dragonHealth,
      x: dragonPerch.x,
      z: dragonPerch.z,
      yaw: Math.atan2(-0.66, -0.75),
      lift: 0,
      anim: 0,
      mode: 'perch',
      left: 0,
      span: 0,
      phase: 1,
      turn: 0,
      flights: 0,
      passes: 0,
      engaged: false,
      looted: false,
      far: 0,
    };
  }
  return s.dragon;
}
function dragonMode(d, mode, span) {
  d.mode = mode;
  d.span = d.left = span;
  d.struck = false;
  d.pulse = 0;
  d.fromX = d.x;
  d.fromZ = d.z;
  d.fromLift = d.lift;
  if (mode === 'biteWind' || mode === 'inhale' || mode === 'chargeWind') {
    d.aim = Math.atan2(wrapped(game.x - d.x), wrapped(game.z - d.z));
    d.turnFrom = d.yaw;
  }
  d.ranged = ['flame', 'cast', 'impact', 'brand', 'orbit'].includes(mode);
  if (mode === 'roar' || mode === 'takeoff') {
    dragonSound(mode === 'roar' ? 'roar' : 'wing', d);
    fieldStrike('swish', 0.44, true);
  }
  if (mode === 'flame') dragonSound('flame', d);
  if (mode === 'impact' || mode === 'charge') dragonSound('impact', d);
  if (mode === 'inhale') {
    // Aim at the spot seen during the intake. A sidestep breaks the aim; a ridge can still shield the rider.
    d.breathRange = clamp(distance(d, game) - 2.92, 2.5, 12);
    d.breathHeight = walkingSurface(game.x, game.z) + (game.leg === 'lost' ? 0.55 : 1.1) + (game.air || 0);
    tone(91, 0.64, 'triangle', 0.055, 181);
  }
  if (mode === 'brand') {
    d.impactLift = 0;
    d.markX = game.x;
    d.markZ = game.z;
    tone(391, 0.26, 'sine', 0.055, 270);
  }
  if (mode === 'cast') {
    d.castX = d.x + Math.sin(d.yaw) * 3.1;
    d.castZ = d.z + Math.cos(d.yaw) * 3.1;
    d.castY = walkingSurface(d.x, d.z) + d.lift + 2.9;
    fieldStrike('swish', 0.6, true);
  }
}
function beginDragon(d) {
  if (dragonOutOnRange(game)) return;
  if (d.engaged || d.hp <= 0) return;
  d.engaged = true;
  d.far = 0;
  d.turn = 0;
  d.passes = 0;
  dragonMode(d, 'roar', 0.87);
  notify('Саргат Пепельнокрылый · держитесь сбоку от пасти', 3.0);
}
function dragonNavigate(d, yaw, speed, dt) {
  const max = speed * dt;
  for (const bend of [0, 0.42, -0.42, 0.84, -0.84]) {
    const a = yaw + bend,
      x = d.x + Math.sin(a) * max,
      z = d.z + Math.cos(a) * max;
    if (Math.hypot(x - dragonSite.x, z - dragonSite.z) > 17.5 || !world.free(x, z, 0.94)) continue;
    if (Math.abs(walkingSurface(x, z) - walkingSurface(d.x, d.z)) > max * 0.91 + 0.09) continue;
    d.x = x;
    d.z = z;
    return;
  }
}
function dragonClearLine(x, z, y, tx, tz, ty, spacing = 1.3) {
  const dx = wrapped(tx - x),
    dz = wrapped(tz - z),
    n = Math.ceil(Math.hypot(dx, dz) / spacing);
  for (let i = 1; i < n; i++) {
    const t = i / n,
      xx = x + dx * t,
      zz = z + dz * t,
      yy = y + (ty - y) * t;
    const floor = walkingSurface(xx, zz);
    if (yy < floor + 0.035 || (yy < floor + 3.4 && !world.free(xx, zz, 0.03))) return false;
  }
  return true;
}
function dragonGroundedBody(d, x, z, r = 0.35) {
  if (d.hp <= 0 || d.lift > 1.5) return false;
  const dx = wrapped(x - d.x),
    dz = wrapped(z - d.z),
    cs = Math.cos(d.yaw),
    sn = Math.sin(d.yaw);
  return ((dx * cs - dz * sn) / (r + 0.91)) ** 2 + ((dx * sn + dz * cs) / (r + 1.64)) ** 2 < 1;
}
function separateDragon(d) {
  if (!dragonGroundedBody(d, game.x, game.z) || game.air > 2.6) return;
  const dx = wrapped(game.x - d.x),
    dz = wrapped(game.z - d.z),
    len = Math.hypot(dx, dz);
  const a = len > 0.02 ? Math.atan2(dx, dz) : d.yaw + Math.PI * 0.5;
  for (const offset of [0, 0.5, -0.5, 1.15, -1.15, Math.PI]) {
    const angle = a + offset,
      x = d.x + Math.sin(angle) * 2.06,
      z = d.z + Math.cos(angle) * 2.06;
    if (world.free(x, z, 0.35)) {
      game.x = wrapped(x);
      game.z = wrapped(z);
      break;
    }
  }
}
function dragonPhase(d) {
  return d.hp <= d.maxHp * 0.29 ? 3 : d.hp <= d.maxHp * 0.66 ? 2 : 1;
}
function dragonAttack(d) {
  const dist = distance(d, game),
    n = d.turn++;
  if (d.phase === 2 && (d.flights === 0 || n % 4 === 0)) {
    d.flights++;
    d.passes = 0;
    d.orbitAngle = Math.atan2(d.x - dragonSite.x, d.z - dragonSite.z);
    dragonMode(d, 'takeoff', 1.08);
    return;
  }
  if ((d.phase === 3 && n % 5 === 1) || (dist > 11 && n % 2 === 0)) {
    dragonMode(d, 'chargeWind', 1.18);
    return;
  }
  if (n % 3 === 1 || dist > 6.3) {
    dragonMode(d, 'inhale', 1.4);
    return;
  }
  dragonMode(d, 'biteWind', 0.9);
}
function dragonOrbFlight(d, left = d.left) {
  const u = clamp(1 - left / d.span, 0, 1);
  return {
    x: d.castX + wrapped(d.markX - d.castX) * u,
    z: d.castZ + wrapped(d.markZ - d.castZ) * u,
    y: d.castY + (walkingSurface(d.markX, d.markZ) + 0.13 - d.castY) * u + 2.55 * Math.sin(Math.PI * u),
  };
}
function dragonBreathAngle(d) {
  return d.aim - 0.21 + 0.42 * clamp(1 - d.left / d.span, 0, 1);
}
const dragonHeadJoint = new THREE.Vector3(0, 0.7, 1.5);
const dragonNeckJoint = new THREE.Vector3(0, 2.31, 0.99);
const dragonMouthTip = new THREE.Vector3(0, -0.18, 0.91);
const dragonMouthRotation = new THREE.Euler();
function dragonGroundTilt(d) {
  const sn = Math.sin(d.yaw),
    c = Math.cos(d.yaw);
  const slope = clamp(
    (walkingSurface(d.x + sn * 0.9, d.z + c * 0.9) - walkingSurface(d.x - sn * 0.9, d.z - c * 0.9)) / 1.8,
    -0.46,
    0.46,
  );
  const cross = clamp(
    (walkingSurface(d.x + c * 0.7, d.z - sn * 0.7) - walkingSurface(d.x - c * 0.7, d.z + sn * 0.7)) / 1.4,
    -0.38,
    0.38,
  );
  return { pitch: -Math.atan(slope), roll: Math.atan(cross) };
}
// Evaluate these joints from simulation time: looking away or skipping a render cannot move a fire hit.
function dragonFlamePose(d) {
  const sway = Math.sin(d.anim * 1.73);
  return {
    bodyY: -0.1 + 0.026 * sway,
    bodyX: -0.016 * sway - 0.05 * clamp(d.lift / 3, 0, 1),
    neckX: 0.21 + 0.047 * sway,
    neckY: 0.12 * Math.sin(d.anim * 0.93),
    headX: 0.1 + 0.065 * Math.sin(d.anim * 1.05),
    headY: angles(dragonBreathAngle(d) - d.yaw) * 0.91 + 0.09 * Math.sin(d.anim * 0.8 - 0.6),
  };
}
function dragonFireRadius(u) {
  return 0.083 + 0.97 * u ** 0.72;
}
function dragonFirePath(d) {
  const pose = dragonFlamePose(d),
    tilt = dragonGroundTilt(d),
    grounded = 1 - clamp(d.lift, 0, 1);
  const tip = dragonMouthTip
    .clone()
    .applyEuler(dragonMouthRotation.set(pose.headX, pose.headY, 0))
    .add(dragonHeadJoint)
    .applyEuler(dragonMouthRotation.set(pose.neckX, pose.neckY, 0))
    .add(dragonNeckJoint)
    .applyEuler(dragonMouthRotation.set(pose.bodyX, 0, 0));
  tip.y += pose.bodyY;
  tip.applyEuler(dragonMouthRotation.set(tilt.pitch * grounded, d.yaw, tilt.roll * grounded, 'YXZ'));
  // Restore default bone rotation order for the next sample.
  dragonMouthRotation.order = 'XYZ';
  const x = d.x + tip.x,
    z = d.z + tip.z,
    y = walkingSurface(d.x, d.z) + d.lift + tip.y;
  const angle = dragonBreathAngle(d),
    sn = Math.sin(angle),
    cs = Math.cos(angle),
    range = d.breathRange || 7;
  const aimY = Number.isFinite(d.breathHeight)
    ? d.breathHeight
    : walkingSurface(x + sn * range, z + cs * range) + 1.1;
  const slope = clamp((aimY - y) / range, -0.55, 0.44);
  const blocked = (u) => {
    const xx = x + sn * u,
      zz = z + cs * u,
      floor = walkingSurface(xx, zz),
      h = y + slope * u - floor;
    return h <= 0.1 || (h < 3.35 && !world.free(xx, zz, 0.035));
  };
  let len = 12;
  for (let u = 0.25; u <= 12; u += 0.25)
    if (blocked(u)) {
      let lo = u - 0.25,
        hi = u;
      for (let k = 0; k < 5; k++) {
        const mid = (lo + hi) / 2;
        if (blocked(mid)) hi = mid;
        else lo = mid;
      }
      len = lo;
      break;
    }
  return {
    x,
    z,
    y,
    sn,
    cs,
    slope,
    len,
    width: 0.35 + 0.131 * len,
    height: 0.32 + 0.117 * len,
    tx: x + sn * len,
    tz: z + cs * len,
    ty: y + slope * len,
  };
}
function dragonBreathContact(g, ray) {
  const dx = wrapped(g.x - ray.x),
    dz = wrapped(g.z - ray.z);
  const along = dx * ray.sn + dz * ray.cs,
    side = dx * ray.cs - dz * ray.sn;
  if (ray.len < 0.08 || along < -0.18 || along > ray.len) return false;
  const u = clamp(along / ray.len, 0, 1),
    radius = dragonFireRadius(u);
  const feet = walkingSurface(g.x, g.z) + (g.air || 0);
  const center = ray.y + ray.slope * along;
  const dy = Math.max(0, feet + 0.08 - center, center - feet - fireBodyHeight(g));
  // Shrink the transparent fringe gradually. The player's capsule can still brush a visible edge.
  const fringe = 1 - 0.72 * terrainFade(0.77, 1, u);
  const rx = 0.26 + ray.width * radius * fringe,
    ry = 0.06 + ray.height * radius * fringe;
  return (
    (side / rx) ** 2 + (dy / ry) ** 2 <= 1 &&
    dragonClearLine(
      ray.x,
      ray.z,
      ray.y,
      g.x,
      g.z,
      clamp(center, feet + 0.08, feet + fireBodyHeight(g)),
      0.22,
    )
  );
}
function dragonOrbContact(g, d, dt) {
  const feet = walkingSurface(g.x, g.z) + (g.air || 0),
    height = fireBodyHeight(g);
  // Sweep this short section of the actual curved flight. A long frame cannot tunnel through the hero.
  const previous = dragonOrbFlight(d, d.left + dt),
    current = dragonOrbFlight(d);
  const spans = Math.max(
    1,
    Math.ceil(Math.hypot(current.x - previous.x, current.y - previous.y, current.z - previous.z) / 0.18),
  );
  let lastOpen = previous;
  for (let n = 0; n <= spans; n++) {
    const o = dragonOrbFlight(d, d.left + dt * (1 - n / spans));
    const floor = walkingSurface(o.x, o.z);
    if ((o.y < floor + 3.35 && !world.free(o.x, o.z, 0.16)) || o.y < floor - 0.02)
      return { orb: lastOpen, hero: false };
    const dy = Math.max(0, feet + 0.15 - o.y, o.y - feet - height + 0.15);
    if (Math.hypot(wrapped(g.x - o.x), wrapped(g.z - o.z), dy) < 0.86) return { orb: o, hero: true };
    lastOpen = o;
  }
  return null;
}
function dragonImpactVolume(d) {
  const u = clamp(1 - d.left / d.span, 0, 1);
  return { radius: 0.5 + 2.37 * Math.sin(Math.PI * 0.5 * u), height: 0.26 + 1.35 * Math.sin(Math.PI * u) };
}
function dragonBiteReach(d, max, arc) {
  const dx = wrapped(game.x - d.x),
    dz = wrapped(game.z - d.z),
    bearing = Math.atan2(dx, dz);
  return (
    Math.hypot(dx, dz) < max &&
    Math.abs(angles(bearing - d.yaw)) < arc &&
    game.air < 2.7 &&
    dragonClearLine(
      d.x,
      d.z,
      walkingSurface(d.x, d.z) + 2.45,
      game.x,
      game.z,
      walkingSurface(game.x, game.z) + 1.15,
    )
  );
}
function sampleDragonMove(d, dt) {
  const u = clamp(1 - d.left / d.span, 0, 1);
  const dist = distance(game, d);
  if (d.mode === 'roar') {
    const bearing = Math.atan2(wrapped(game.x - d.x), wrapped(game.z - d.z));
    d.yaw += clamp(angles(bearing - d.yaw), -dt * 1.43, dt * 1.43);
  } else if (d.mode === 'biteWind' || d.mode === 'chargeWind' || d.mode === 'inhale') {
    d.yaw = d.turnFrom + angles(d.aim - d.turnFrom) * terrainFade(0, 0.7, u);
  } else if (d.mode === 'hunt') {
    const heading = Math.atan2(wrapped(game.x - d.x), wrapped(game.z - d.z));
    d.yaw += clamp(angles(heading - d.yaw), -dt * 1.55, dt * 1.55);
    if (dist > 4.5) dragonNavigate(d, d.yaw, d.phase === 3 ? 3.35 : 2.62, dt);
    if (dist < 5 && d.left > 0.36) d.left = 0.36;
  } else if (d.mode === 'bite' && u > 0.29 && !d.struck) {
    d.struck = true;
    if (dragonBiteReach(d, 5.35, 0.65)) hitPlayer(d.phase === 3 ? 20 : 15, d);
  } else if (d.mode === 'flame') {
    if (dragonBreathContact(game, dragonFirePath(d)))
      burnContact(game, (d.phase === 3 ? 28 : 22) * dt, 'Пламя Саргата', d);
  } else if (d.mode === 'cast' && !d.struck) {
    const contact = dragonOrbContact(game, d, dt);
    if (contact) {
      const { orb, hero } = contact;
      d.markX = wrapped(orb.x);
      d.markZ = wrapped(orb.z);
      d.impactLift = Math.max(0, orb.y - walkingSurface(orb.x, orb.z) - 0.3);
      if (hero) burnContact(game, 13, 'Огненный сгусток', d);
      nextDragonMove(d);
    }
  } else if (d.mode === 'impact') {
    const v = dragonImpactVolume(d),
      r = distance(game, { x: d.markX, z: d.markZ });
    const lift = d.impactLift || 0,
      air = game.air || 0;
    if (
      r < v.radius + 0.22 &&
      air + 0.06 < lift + v.height &&
      air + fireBodyHeight(game) > lift &&
      dragonClearLine(
        d.markX,
        d.markZ,
        walkingSurface(d.markX, d.markZ) + lift + 0.32,
        game.x,
        game.z,
        walkingSurface(game.x, game.z) + clamp(lift + 0.49, air + 0.07, air + fireBodyHeight(game)),
        0.22,
      )
    )
      burnContact(game, 27 * dt, lift > 0.8 ? 'Огненный выброс' : 'Горящая земля');
  } else if (d.mode === 'charge') {
    dragonNavigate(d, d.aim, 13.1, dt);
    if (!d.struck && dragonBiteReach(d, 4.3, 0.55)) {
      d.struck = true;
      hitPlayer(22, d);
    }
  } else if (d.mode === 'takeoff') {
    d.lift = 7.6 * terrainFade(0, 1, u);
  } else if (d.mode === 'orbit') {
    d.orbitAngle += dt * 0.44;
    const a = d.orbitAngle;
    // Blend into the orbit from the takeoff position so the dragon never teleports across the saddle.
    const k = 1 - Math.exp(-dt * 0.96);
    d.x += (dragonSite.x + Math.sin(a) * 9.4 - d.x) * k;
    d.z += (dragonSite.z + Math.cos(a) * 8.4 - d.z) * k;
    d.lift = 7.6 + 0.68 * Math.sin(d.anim * 1.12);
    const heading = Math.atan2(wrapped(game.x - d.x), wrapped(game.z - d.z));
    d.yaw += clamp(angles(heading - d.yaw), -dt * 1.65, dt * 1.65);
  } else if (d.mode === 'descend') {
    const k = terrainFade(0, 1, u);
    d.x = d.fromX + (d.landX - d.fromX) * k;
    d.z = d.fromZ + (d.landZ - d.fromZ) * k;
    d.lift = d.fromLift * (1 - k);
  }
}
function landDragon(d) {
  let best = Infinity,
    land = { x: dragonSite.x, z: dragonSite.z };
  for (const r of [0, 3, 5.5, 8])
    for (let j = 0; j < (r ? 12 : 1); j++) {
      const a = (j * Math.PI) / 6,
        x = dragonSite.x + r * Math.sin(a),
        z = dragonSite.z + r * Math.cos(a);
      if (!world.free(x, z, 1.55)) continue;
      const slope = Math.hypot(
        walkingSurface(x + 0.8, z) - walkingSurface(x - 0.8, z),
        walkingSurface(x, z + 0.8) - walkingSurface(x, z - 0.8),
      );
      const value =
        2.3 * slope +
        0.18 * Math.hypot(x - d.x, z - d.z) +
        0.38 * Math.max(0, 3.7 - Math.hypot(game.x - x, game.z - z));
      if (value < best) {
        land = { x, z };
        best = value;
      }
    }
  d.landX = land.x;
  d.landZ = land.z;
  dragonMode(d, 'descend', 1.65);
}
function nextDragonMove(d) {
  switch (d.mode) {
    case 'roar':
      if (d.phase === 1) {
        d.turn++;
        dragonMode(d, distance(d, game) > 5.25 ? 'inhale' : 'biteWind', 1.04);
      } else if (d.phase === 2) {
        d.flights = 0;
        dragonAttack(d);
      } else dragonMode(d, 'chargeWind', 1.07);
      break;
    case 'hunt':
      dragonAttack(d);
      break;
    case 'biteWind':
      dragonMode(d, 'bite', 0.45);
      break;
    case 'inhale':
      dragonMode(d, 'flame', 1.65);
      break;
    case 'chargeWind':
      dragonMode(d, 'charge', 0.79);
      break;
    case 'bite':
    case 'flame':
    case 'charge':
      dragonMode(d, 'recover', d.phase === 3 ? 2.12 : 2.75);
      break;
    case 'recover':
      dragonMode(d, 'hunt', 1.8);
      break;
    case 'takeoff':
      dragonMode(d, 'orbit', 1.08);
      break;
    case 'orbit':
      dragonMode(d, 'brand', 1.32);
      break;
    case 'brand':
      dragonMode(d, 'cast', 0.93);
      break;
    case 'cast':
      dragonMode(d, 'impact', 0.58);
      fieldImpact(d.markX, walkingSurface(d.markX, d.markZ) + (d.impactLift || 0) + 0.12, d.markZ, 'dust');
      break;
    case 'impact':
      if (++d.passes < 2 && d.phase === 2) dragonMode(d, 'orbit', 1.32);
      else landDragon(d);
      break;
    case 'descend':
      d.lift = 0;
      dragonMode(d, 'recover', 4.35);
      break;
  }
}
function dragonTick(dt) {
  const s = game;
  if (!s || s.inside || s.dungeon || s.delivery || s.health <= 0) return;
  if (dragonOutOnRange(s)) return;
  const home = distance(s, dragonSite);
  if (!s.dragon && home > 78) return;
  const d = wakeDragon(s);
  if (d.hp <= 0) {
    d.fall = Math.min(1, (d.fall || 0) + dt * 0.91);
    d.lift = Math.max(0, d.lift - dt * 8.7);
    return;
  }
  if (home > 75 && !d.engaged) return;
  d.anim = (d.anim + dt) % 240;
  if (d.hitTint) d.hitTint = Math.max(0, d.hitTint - dt);
  if (d.warning) d.warning = Math.max(0, d.warning - dt);
  if (!d.engaged) {
    if (home < (heroLevel() < 5 ? 7 : 15)) beginDragon(d);
    return;
  }
  if (home > 29) d.far += dt;
  else d.far = 0;
  if (d.far > 5.5) {
    // The mountains remain a safe place to retreat. The next fight starts with a rested guardian.
    d.x = dragonPerch.x;
    d.z = dragonPerch.z;
    d.lift = 0;
    d.hp = d.maxHp;
    d.phase = 1;
    d.engaged = false;
    d.flights = 0;
    d.mode = 'perch';
    return;
  }
  const next = dragonPhase(d);
  // Finish a committed attack before adopting a new pattern. Every landed hit still removes HP.
  const groundedOpening = d.mode === 'recover' || (d.mode === 'hunt' && d.turn > 0);
  if (next > d.phase && d.phase === 1 && groundedOpening) {
    d.phase = 2;
    d.turn = 0;
    d.flights = 0;
    dragonAttack(d);
  } else if (
    next > d.phase &&
    d.phase === 2 &&
    (d.mode === 'impact' || d.mode === 'recover' || (d.mode === 'hunt' && d.passes > 0))
  ) {
    d.phase = 3;
    d.turn = 0;
    if (d.lift > 1.0) landDragon(d);
    else dragonMode(d, 'roar', 0.88);
  }
  d.left -= dt;
  d.pulse -= dt;
  sampleDragonMove(d, dt);
  if (d.left <= 0 && game.health > 0) nextDragonMove(d);
  if (d.engaged) separateDragon(d);
}
function dragonTarget(range, cone) {
  const d = game?.dragon;
  if (!d || dragonOutOnRange(game) || game.inside || game.delivery || d.hp <= 0) return null;
  const dx = wrapped(d.x - game.x),
    dz = wrapped(d.z - game.z);
  if (Math.hypot(dx, dz) > range + 4.7) return null;
  const eye =
    walkingSurface(game.x, game.z) +
    (game.leg === 'lost' ? 0.78 : game.leg === 'chair' ? 1.32 : 1.71) +
    (game.air || 0);
  const base = walkingSurface(d.x, d.z) + d.lift;
  let targetZone = null,
    best = Infinity;
  for (const [zone, z, y, r] of [
    ['chest', 0, 1.9, 1.02],
    ['throat', 1.85, 2.49, 0.58],
    ['head', 2.87, 2.85, 0.65],
    ['tail', -1.33, 1.72, 0.66],
  ]) {
    const xx = dx + Math.sin(d.yaw) * z,
      zz = dz + Math.cos(d.yaw) * z,
      h = Math.hypot(xx, zz),
      dy = base + y - eye;
    if (
      Math.hypot(h, dy) > range + r ||
      Math.abs(angles(Math.atan2(-xx, -zz) - game.yaw)) > cone + Math.atan2(r, h) ||
      Math.abs(Math.atan2(dy, h) - game.pitch) > 0.76 + Math.atan2(r, h)
    )
      continue;
    const error =
      Math.hypot(angles(Math.atan2(-xx, -zz) - game.yaw), Math.atan2(dy, h) - game.pitch) + 0.035 * h;
    if (error < best && dragonClearLine(game.x, game.z, eye, game.x + xx, game.z + zz, base + y)) {
      best = error;
      targetZone = zone;
    }
  }
  d.meleeZone = targetZone;
  return targetZone ? d : null;
}
const dragonArrowVolumes = [
  ['throat', 2.1, 2.49, 0.49, 0.47, 0.89],
  ['head', 3.09, 2.99, 0.55, 0.52, 0.82],
  ['chest', 0, 1.98, 0.99, 0.9, 1.75],
  ['tail', -2.66, 1.58, 0.4, 0.37, 1.47],
];
const dragonOpenJaw = new Set(['inhale', 'flame', 'bite', 'cast']);
const dragonOpenWing = new Set(['orbit', 'brand', 'cast', 'impact']);
function dragonFlightSpread(d, u) {
  if (d.mode === 'takeoff') return 0.15 + 0.84 * terrainFade(0.16, 0.8, u);
  if (d.mode === 'descend') return 0.19 + 0.8 * (1 - terrainFade(0.12, 0.92, u));
  return 0.99;
}
function dragonWingSurface(d, x, z) {
  return sargatWingSurface(d, x, z);
}
function dragonArrowHit(a) {
  const d = game?.dragon;
  if (!d || dragonOutOnRange(game) || game.inside || game.delivery || d.hp <= 0) return null;
  const dx = wrapped(a.x - d.x),
    dz = wrapped(a.z - d.z);
  if (Math.abs(dx) > 10 || Math.abs(dz) > 10) return null;
  const c = Math.cos(d.yaw),
    s = Math.sin(d.yaw),
    x = dx * c - dz * s,
    z = dx * s + dz * c,
    y = a.y - walkingSurface(d.x, d.z) - d.lift;
  for (const [zone, zz, yy, rx, ry, rz] of dragonArrowVolumes) {
    if ((x / rx) ** 2 + ((y - yy) / ry) ** 2 + ((z - zz) / rz) ** 2 <= 1) {
      const mouth = zone === 'head' && z > 2.4 && Math.abs(x) < 0.38 && y < 2.96 && dragonOpenJaw.has(d.mode);
      a.dragonZone = mouth ? 'throat' : zone;
      return d;
    }
  }
  const wing = dragonWingSurface(d, x, z);
  if (wing !== null && Math.abs(y - wing) < 0.32) {
    a.dragonZone = 'wing';
    return d;
  }
  return null;
}
function dragonShell(d, zone, type) {
  if (d.mode === 'recover') return type === 'heavy' ? 1.48 : 1.24;
  if (['perch', 'roar', 'takeoff', 'descend'].includes(d.mode)) return type === 'heavy' ? 0.24 : 0.12;
  if (zone === 'wing' && dragonOpenWing.has(d.mode)) return 1.23;
  if (zone === 'throat' && dragonOpenJaw.has(d.mode)) return 1.42;
  if (type === 'parry' && ['charge', 'bite'].includes(d.mode)) return 1.05;
  return d.lift > 1 ? 0.22 : type === 'heavy' ? 0.57 : 0.37;
}
function dragonHit(amount, byPlayer, type = 'melee') {
  const d = wakeDragon();
  if (dragonOutOnRange(game) || !byPlayer || d.hp <= 0 || !(amount > 0) || game.inside || game.delivery) return false;
  if (heroLevel() < 5) {
    beginDragon(d);
    if (!d.warning) {
      notify('Чешуя не пробита · нужен V уровень', 2.3);
      d.warning = 2.2;
    }
    return false;
  }
  beginDragon(d);
  const shot = type === 'arrow' ? game.arrow : null;
  const zone = shot?.dragonZone || (type === 'arrow' ? 'chest' : d.meleeZone || 'chest');
  const multiplier = dragonShell(d, zone, type);
  d.hp = Math.max(0, d.hp - Math.max(1, Math.round(amount * multiplier)));
  d.hitTint = 0.22;
  if (multiplier < 0.6) {
    fieldStrike('ring', multiplier < 0.25 ? 0.54 : 0.31, true);
    if (shot) fieldImpact(shot.x, shot.y, shot.z);
  } else if (zone === 'wing' || zone === 'throat') {
    tone(148, 0.08, 'triangle', 0.045, 65);
  }
  if (d.hp <= 0) {
    d.mode = 'dead';
    d.engaged = false;
    d.fall = 0;
    game.kills++;
    awardXP(200, 'Саргат Пепельнокрылый');
    notify('Саргат повержен · у туши осталась янтарная чешуя', 4.5);
    scoreCue('impact');
    checkpoint();
  } else {
    if (type === 'parry' && ['charge', 'bite'].includes(d.mode)) dragonMode(d, 'recover', 2.9);
    scoreCue('impact');
  }
  return true;
}
function dragonLootPrompt() {
  const d = game?.dragon;
  return d && d.hp <= 0 && !d.looted && !game.inside && !game.delivery && distance(d, game) < 4.7
    ? 'Обыскать Саргата'
    : null;
}
function collectDragonLoot() {
  if (!dragonLootPrompt()) return false;
  const d = game.dragon;
  d.looted = true;
  game.coins += 145;
  if (game.story?.entries)
    game.story.entries.push([
      'Янтарная чешуя',
      'Трофей Саргата Пепельнокрылого, добытый на Пепельной седловине.',
    ]);
  notify('Янтарная чешуя · 145 монет', 4);
  checkpoint();
  return true;
}

// A staggered field of raised, keeled scutes. The identical relief lattice is used for colour and bump.
let dragonMaterials;
function makeDragonMaterials() {
  if (dragonMaterials) return dragonMaterials;
  function tissue(color, roughness, extra = {}) {
    return new THREE.MeshStandardMaterial({ color, roughness, side: THREE.DoubleSide, ...extra });
  }
  const crest = dragonSurface('hide').clone();
  crest.color.setHex(0xc0bca8);
  const ridge = dragonSurface('horn').clone();
  ridge.color.setHex(0xb1a599);
  const skin = dragonSurface('membrane');
  return (dragonMaterials = {
    scales: dragonSurface('hide'),
    crest,
    vent: dragonSurface('belly'),
    ridge,
    horn: dragonSurface('horn'),
    teeth: dragonSurface('bone'),
    eye: tissue(0xba8b47, 0.17),
    dark: tissue(0x130f0c, 0.24),
    flesh: tissue(0x533c3d, 0.47),
    tongue: tissue(0x785452, 0.43),
    skin,
    throat: tissue(0x72473b, 0.50, { emissive: 0xfb5512, emissiveIntensity: 0.12 }),
  });
}
function dragonScute(g, m, x, y, z, w, h, l, side = 0) {
  // A flattened leaf with a peaked keel, pointing back along the animal.
  cryptPlate(
    g,
    m,
    [
      [x - w, y, z + l * 0.35],
      [x - w * 0.66, y + h * 0.13, z + l * 0.77],
      [x + w * 0.64, y + h * 0.12, z + l * 0.7],
      [x + w, y, z + l * 0.16],
      [x + side * w * 0.62, y + h * 0.15, z - l * 0.82],
    ],
    [x + side * w * 0.28, y + h, z + 0.06 * l],
  );
}
function buildSargat() {
  const m = { ...makeDragonMaterials() }, g = new THREE.Group();
  g.name = dragonName;
  const anatomy = createSargatAnatomy(g, m);
  const { legs, wings } = createSargatAppendages(anatomy.body, m);
  return { g, ...anatomy, legs, wings, m, spread: 0.12, flap: 0, last: -1 };
}

function poseSargat(rig, d, t) {
  let u = d.span ? clamp(1 - d.left / d.span, 0, 1) : 0;
  const fall = d.hp <= 0 ? clamp(d.fall || 0, 0, 1) : 0,
    alive = 1 - fall,
    mode = d.mode,
    air = clamp(d.lift / 3, 0, 1),
    beat = Math.sin(d.anim * 3.6);
  const closed = mode === 'roar' || mode === 'takeoff' || mode === 'descend';
  const spread = fall
    ? 0.3
    : mode === 'takeoff' || mode === 'descend' || air
      ? dragonFlightSpread(d, u)
      : mode === 'roar'
        ? 0.11 + 0.11 * Math.sin(u * Math.PI)
        : mode === 'recover'
          ? 0.3
          : mode === 'inhale' || mode === 'flame'
            ? 0.45
            : mode === 'charge' || mode === 'chargeWind'
              ? 0.25
              : 0.115;
  const dt = rig.last < 0 ? 0.1 : Math.min(0.2, Math.max(0, t - rig.last));
  rig.last = t;
  const gain = 1 - Math.exp(-dt * 6.2);
  rig.spread = fall >= 1 ? spread : rig.spread + gain * (spread - rig.spread);
  const flap =
    air * (mode === 'descend' || mode === 'orbit' ? beat * 0.76 : beat * 0.94) +
    (mode === 'roar' ? 0.3 * Math.sin(u * Math.PI) : 0);
  for (const w of rig.wings) shapeWing(w, rig.spread, flap * alive - fall * 0.68, d.anim);
  const gait = (mode === 'hunt' ? 0.7 : mode === 'charge' ? 1.05 : 0) * alive,
    footBeat = d.anim * (mode === 'charge' ? 9.1 : 4.4);
  const sway = Math.sin(d.anim * 1.73),
    inhale = mode === 'inhale' ? Math.sin(u * Math.PI * 0.5) : 0,
    fire = mode === 'flame' ? 1 : 0;
  const cast = mode === 'cast' ? 1 : 0;
  const bow = mode === 'chargeWind' ? Math.sin(u * Math.PI * 0.5) : mode === 'charge' ? 1 : 0;
  const snap = mode === 'bite' ? Math.sin(u * Math.PI) : 0,
    rear = mode === 'roar' ? Math.sin(Math.PI * u) : 0,
    rest = mode === 'recover' ? Math.sin(u * Math.PI) : 0;
  if (fire && !fall) {
    const p = dragonFlamePose(d);
    rig.body.position.y = p.bodyY;
    rig.body.rotation.set(p.bodyX, 0, 0);
    rig.neck.rotation.set(p.neckX, p.neckY, 0);
    rig.head.rotation.set(p.headX, p.headY, 0);
  } else {
    rig.body.position.y =
      -0.1 + 0.026 * sway * alive + 0.043 * Math.abs(Math.sin(footBeat)) * gait - 0.49 * fall;
    rig.body.rotation.set(
      (-0.032 * sway - 0.043 * gait * Math.cos(footBeat)) * 0.5 * alive - 0.05 * air,
      0.0,
      -0.98 * terrainFade(0, 1, fall),
    );
    rig.neck.rotation.x =
      (-0.12 * inhale + 0.24 * bow + 0.25 * rear - 0.16 * rest - 0.08 * snap + 0.047 * sway) *
        alive +
      0.42 * fall;
    rig.neck.rotation.y = (0.12 * Math.sin(d.anim * 0.93) - 0.16 * snap) * alive - 0.16 * fall;
    rig.head.rotation.x =
      (0.065 * Math.sin(d.anim * 1.05) + 0.27 * snap - 0.15 * rear + 0.12 * bow) * alive +
      0.11 * fall;
    rig.head.rotation.y =
      (0.09 * Math.sin(d.anim * 0.8 - 0.6)) *
      alive;
  }
  // The mandible seats against the maxilla at rest; on a roar the hinge opens before the throat.
  const vocal = Math.max(inhale, fire, cast, snap, rest, rear);
  rig.jaw.rotation.x =
    (-0.15 + 0.22 * vocal +
      0.014 * sway +
      0.52 * rear +
      0.41 * inhale +
      0.48 * fire +
      0.4 * cast +
      0.48 * snap +
      0.34 * rest) *
      alive +
    0.16 * fall;
  rig.throat.scale.set(0.22, 0.06 + (inhale + fire) * 0.09, 0.16 + (inhale + fire) * 0.05);
  rig.m.throat.emissiveIntensity = 0.12 + 2.6 * inhale + 3.0 * fire + 2.2 * cast + 1.1 * rest;
  rig.m.vent.emissive.setHex(0x853012);
  rig.m.vent.emissiveIntensity = alive * (0.18 * inhale + 0.22 * fire);
  rig.m.skin.emissiveIntensity = air && !closed ? 0.38 : 0.13;
  for (let i = 0; i < rig.tail.length; i++) {
    const a = rig.tail[i];
    a.rotation.y = (0.13 * Math.sin(d.anim * 1.42 - i * 0.48) + 0.04 * i) * alive + 0.11 * fall;
    a.rotation.x = (-0.034 + 0.043 * Math.sin(d.anim * 1.6 - i * 0.4)) * alive - 0.018 * fall;
  }
  animateSargatLegs(rig, d, gait, footBeat, air, fall);
}

// Integrate a short camera ray through the moving jet. The same taper is used by
// dragonBreathContact. Only the entry face draws, including when the eye is inside.
function dragonFireMesh() {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uPower: { value: 1 },
      eyeLocal: { value: new THREE.Vector3() }, extent: { value: new THREE.Vector3() },
      samples: { value: 20 },
    },
    transparent: true, side: THREE.DoubleSide, depthWrite: false,
    vertexShader: `
      varying vec3 local;
      void main() {
        local = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec3 local;
      uniform vec3 eyeLocal, extent;
      uniform float uTime, uPower, samples;
      float hash3(vec3 p) {
        p = fract(p * vec3(.1093, .1137, .1031));
        p += dot(p, p.zxy + 31.27);
        return fract((p.x + p.y) * p.z);
      }
      float cellNoise(vec3 p) {
        vec3 i = floor(p), f = fract(p);
        f = f*f*(3.-2.*f);
        vec4 a = vec4(hash3(i), hash3(i+vec3(1,0,0)), hash3(i+vec3(0,1,0)), hash3(i+vec3(1,1,0)));
        vec4 b = vec4(hash3(i+vec3(0,0,1)), hash3(i+vec3(1,0,1)), hash3(i+vec3(0,1,1)), hash3(i+1.));
        vec4 c = mix(a,b,f.z);
        return mix(mix(c.x,c.y,f.x),mix(c.z,c.w,f.x),f.y);
      }
      void main() {
        const vec3 lo = vec3(-1.23,-1.23,0.), hi = vec3(1.23,1.23,1.);
        bool inside = all(greaterThanEqual(eyeLocal,lo)) && all(lessThanEqual(eyeLocal,hi));
        if (gl_FrontFacing == inside) discard;
        vec3 ray = normalize(local-eyeLocal);
        vec3 inv = 1. / (ray + vec3(.000001));
        vec3 planesA = (lo-eyeLocal)*inv, planesB = (hi-eyeLocal)*inv;
        vec3 entry = min(planesA,planesB), exitP = max(planesA,planesB);
        float a = max(0.,max(entry.x,max(entry.y,entry.z)));
        float b = min(exitP.x,min(exitP.y,exitP.z));
        if (b <= a) discard;
        vec3 stride = ray*((b-a)/samples);
        float segment = length(stride*extent);
        vec3 point = eyeLocal + a*ray + .5*stride, light = vec3(0.);
        float transmit = 1.;
        for (int i=0; i<20; i++) {
          if (float(i) >= samples) break;
          float z = clamp(point.z, 0., 1.);
          float radius = .083 + .97*pow(z,.72);
          vec2 p = point.xy / radius;
          float advect = z*12.6 - uTime*8.15;
          p -= vec2(sin(advect*.95+.9*sin(advect*.42)), cos(advect*.78))
                 * (.05 + .16*z);
          float radial = length(p);
          if (radial < 1.17) {
            vec3 flow = vec3(p*(1.65+z), advect);
            float roll = cellNoise(flow + vec3(.65*sin(advect),.43*cos(advect*.72),0.));
            float eddy = cellNoise(flow*2.71 + vec3(roll*1.8, roll*.9, -roll*1.3));
            float grain = .64*roll + .36*eddy;
            // Rolls gather in hot knots and pull thinning, darker tongues off the edges.
            float curl = sin(advect*1.63 - radial*4.8 + 5.4*roll);
            float rim = .78 + .31*curl*(.22+.78*z) + 1.24*(grain-.48);
            float edge = rim - radial;
            float fill = smoothstep(-.14,.25,edge) * (1.-smoothstep(.83,1.,z));
            float core = 1. - smoothstep(.06,.72,radial+.19*z+.15*(.5-grain));
            float heat = clamp(.12 + core*(.90-.48*z) + .85*(grain-.26) + .18*curl,0.,1.);
            vec3 colour = mix(vec3(.076,.041,.026),vec3(.93,.13,.012),smoothstep(.12,.55,heat));
            colour = mix(colour,vec3(1.55,.66,.09),smoothstep(.44,.81,heat));
            colour = mix(colour,vec3(1.95,1.42,.67),smoothstep(.71,1.,heat));
            float absorb = 1. - exp(-fill*segment*(1.26+heat*3.5)*uPower);
            light += transmit*absorb*colour;
            transmit *= 1.-absorb;
            if (transmit<.016) break;
          }
          point += stride;
        }
        float alpha = 1.-transmit;
        if(alpha<.012)discard;
        gl_FragColor = vec4(light/alpha,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  material.forceSinglePass = true;
  const volume = new THREE.BoxGeometry(2.46,2.46,1);
  volume.translate(0,0,.5);
  const jet = new THREE.Mesh(volume,material);
  jet.frustumCulled = false;
  jet.renderOrder = 4;
  jet.onBeforeRender = (renderer, scene, camera) => {
    camera.getWorldPosition(material.uniforms.eyeLocal.value);
    jet.worldToLocal(material.uniforms.eyeLocal.value);
    material.uniforms.extent.value.copy(jet.scale);
    material.uniforms.samples.value = prefs.quality === 'light' ? 10 : prefs.quality === 'high' ? 20 : 16;
  };
  return jet;
}
function dragonCoalGlow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d'), light = ctx.createRadialGradient(32,32,0,32,32,32);
  light.addColorStop(0,'rgba(255,233,173,.9)');
  light.addColorStop(.28,'rgba(255,135,50,.62)');
  light.addColorStop(.58,'rgba(235,78,18,.15)');
  light.addColorStop(1,'rgba(150,34,7,0)');
  ctx.fillStyle = light;
  ctx.fillRect(0,0,64,64);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
  }));
  halo.scale.setScalar(1.42);
  return halo;
}
function buildDragonScene(realm) {
  const rig = buildSargat(),
    fx = new THREE.Group();
  realm.scene.add(rig.g, fx);
  const jet = dragonFireMesh();
  fx.add(jet);
  const cinders = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshBasicMaterial({ color: 0xffa545, toneMapped: false }),
    32,
  );
  cinders.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  cinders.frustumCulled = false;
  fx.add(cinders);
  const coal = new THREE.IcosahedronGeometry(.36, 3);
  const verts = coal.attributes.position, pigment = [];
  for (let i = 0; i < verts.count; i++) {
    const x = verts.getX(i), y = verts.getY(i), z = verts.getZ(i);
    const fracture = Math.abs(Math.sin(15*x + 11*z + 2.4*Math.sin(12*y - 7*x)));
    const heat = 1 - THREE.MathUtils.smoothstep(fracture, .10, .65);
    const r = .97 + .05*Math.sin(18*z-7*x)*Math.cos(9*y+x);
    verts.setXYZ(i,x*r,y*r,z*r);
    pigment.push(.28+1.25*heat,.057+.66*heat,.013+.11*heat);
  }
  coal.setAttribute('color', new THREE.Float32BufferAttribute(pigment,3));
  const orb = new THREE.Mesh(coal, new THREE.MeshBasicMaterial({vertexColors:true}));
  const corona = dragonCoalGlow();
  fx.add(orb);
  orb.add(corona);
  const firelight = new THREE.PointLight(0xffa25b, 0, 8, 2);
  fx.add(firelight);
  const p = [],
    uv = [],
    ix = [];
  for (let j = 0; j < 3; j++)
    for (let i = 0; i <= 96; i++)
      for (let side = 0; side < 2; side++) {
        p.push(0, 0, 0);
        uv.push(i / 96, side);
        const k = p.length / 3 - 1;
        if (i && side) ix.push(k - 3, k - 2, k, k - 3, k, k - 1);
      }
  const geo = cryptGeo(p, uv, ix),
    sigil = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({
        color: 0xffb942,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
  sigil.frustumCulled = false;
  fx.add(sigil);
  const loot = new THREE.Group();
  fx.add(loot);
  const amber = new THREE.MeshStandardMaterial({
    color: 0xf6a03f,
    emissive: 0xd97c12,
    emissiveIntensity: 0.42,
    roughness: 0.27,
    metalness: 0.4,
    side: THREE.DoubleSide,
  });
  dragonScute(loot, amber, 0, 0.1, 0, 0.16, 0.15, 0.25);
  dragonScute(loot, amber, 0.09, 0.07, -0.12, 0.14, 0.13, 0.19);
  const shade = footShade();
  realm.scene.add(shade);
  shade.scale.set(2.47, 1, 5.48);
  return {
    rig,
    fx,
    jet,
    firelight,
    orb,
    corona,
    sigil,
    loot,
    shade,
    cinders,
    ember: new THREE.Object3D(),
    from: new THREE.Vector3(),
    to: new THREE.Vector3(),
    dir: new THREE.Vector3(),
    forward: new THREE.Vector3(0, 0, 1),
    lastWing: -Infinity,
  };
}
function paintDragonMark(scene, d, t) {
  const progress = clamp(1 - d.left / d.span, 0, 1),
    impact = d.mode === 'impact',
    remaining = d.mode === 'brand' ? progress * 0.47 : d.mode === 'cast' ? 0.47 + progress * 0.53 : 1;
  const pos = scene.sigil.geometry.attributes.position.array;
  let k = 0;
  const groundKey = d.markX + ',' + d.markZ;
  if (scene.markKey !== groundKey) {
    scene.markKey = groundKey;
    scene.markGround = Array.from({ length: 97 }, (_, i) => {
      const a = (i / 96) * Math.PI * 2;
      return Array.from({ length: 8 }, (_, n) =>
        walkingSurface(d.markX + Math.sin(a) * n * 0.53, d.markZ + Math.cos(a) * n * 0.53),
      );
    });
  }
  const fill = impact ? 2.7 + 0.56 * progress : 2.8 * remaining;
  for (let j = 0; j < 3; j++)
    for (let i = 0; i <= 96; i++)
      for (let side = 0; side < 2; side++) {
        const a = (i / 96) * Math.PI * 2,
          sector = Math.floor((i % 96) / 4),
          r0 = j === 0 ? 2.8 : j === 1 ? fill : 2.54;
        const r = r0 + (side ? 1 : -1) * (j === 0 ? 0.055 : j === 1 ? 0.07 : sector % 2 ? 0.0 : 0.045);
        const n = clamp(Math.floor(r / 0.53), 0, 6),
          p = clamp(r / 0.53 - n, 0, 1),
          g = scene.markGround[i];
        pos[k++] = d.markX + Math.sin(a) * r;
        pos[k++] = g[n] + (g[n + 1] - g[n]) * p + 0.13;
        pos[k++] = d.markZ + Math.cos(a) * r;
      }
  scene.sigil.geometry.attributes.position.needsUpdate = true;
  scene.sigil.material.color.set(impact ? 0xff7734 : d.mode === 'cast' ? 0xff944a : 0xffca66);
  scene.sigil.material.opacity = impact ? 1 - progress : 0.78 + 0.18 * Math.sin(t * 12);
}
function renderDragonEffects(scene, d, t, s) {
  const { jet, orb, corona, sigil, loot, from, to, dir } = scene;
  scene.firelight.intensity = 0;
  jet.visible = d.mode === 'flame';
  orb.visible = d.mode === 'cast';
  sigil.visible = ['brand', 'cast', 'impact'].includes(d.mode) && !(d.mode === 'impact' && d.impactLift > .8);
  scene.cinders.visible = jet.visible || d.mode === 'impact';
  loot.visible = d.hp <= 0 && !d.looted && d.fall > 0.75;
  if (jet.visible) {
    const ray = dragonFirePath(d);
    from.set(nearest(ray.x, s.x), ray.y, nearest(ray.z, s.z));
    to.set(nearest(ray.tx, s.x), ray.ty, nearest(ray.tz, s.z));
    jet.position.copy(from);
    dir.subVectors(to, from);
    const n = dir.length();
    jet.quaternion.setFromUnitVectors(scene.forward, dir.multiplyScalar(1 / Math.max(0.001, n)));
    jet.scale.set(ray.width, ray.height, n);
    scene.firelight.position.copy(from).lerp(to, .11);
    scene.firelight.intensity = (15 + 2 * Math.sin(t*24)) * Math.min(1, (d.span-d.left)*6);
    for (let i = 0; i < scene.cinders.count; i++) {
      const u = (t * (0.56 + (i % 4) * 0.064) + i * 0.728) % 1,
        a = i * 2.39996 + t * 0.54,
        wide = 0.074 + u ** 1.14 * 1.54,
        side = Math.cos(a) * wide;
      scene.ember.position.copy(from).lerp(to, u);
      scene.ember.position.x += ray.cs * side;
      scene.ember.position.z -= ray.sn * side;
      scene.ember.position.y += Math.sin(a) * wide + 0.32 * u * u;
      const size = 0.018 + 0.043 * Math.sin(u * Math.PI);
      scene.ember.scale.set(size, size * 0.74, size);
      scene.ember.updateMatrix();
      scene.cinders.setMatrixAt(i, scene.ember.matrix);
    }
    scene.cinders.instanceMatrix.needsUpdate = true;
    jet.material.uniforms.uTime.value = t;
    jet.material.uniforms.uPower.value = Math.min(1, (d.span - d.left) * 6, d.left * 5 + 0.12);
  }
  if (scene.groundFlames) scene.groundFlames.visible = d.mode === 'impact';
  if (d.mode === 'impact') {
    const u = 1 - d.left / d.span,
      cy = walkingSurface(d.markX, d.markZ) + (d.impactLift || 0);
    if (!scene.groundFlames) {
      const bed = new THREE.Group(), tongue = buildOpenFlame();
      bed.add(tongue);
      for (let j=1; j<16; j++) bed.add(tongue.clone());
      scene.fx.add(bed);
      scene.groundFlames = bed;
    }
    const volume = dragonImpactVolume(d);
    scene.groundFlames.children.forEach((flame, j) => {
      const a = j*2.39996, r = j ? volume.radius*.80*Math.sqrt(j/15) : 0;
      const x = d.markX + Math.sin(a)*r, z = d.markZ + Math.cos(a)*r;
      flame.position.set(nearest(x,s.x),walkingSurface(x,z)+(d.impactLift || 0)+.03,nearest(z,s.z));
      flame.rotation.y = a;
      flame.scale.set(volume.radius*.35, volume.height*(j ? .8 : 1), volume.radius*.35);
      flame.material.uniforms.time.value = t;
    });
    for (let i = 0; i < scene.cinders.count; i++) {
      const a = i * 2.39996,
        dist = (0.51 + (i % 7) * 0.33) * u,
        rad = 0.09 + 0.1 * (1 - u);
      scene.ember.position.set(
        nearest(d.markX + Math.sin(a) * dist, s.x),
        cy + 0.16 + (0.5 + (i % 5) * 0.29) * Math.sin(Math.PI * u),
        nearest(d.markZ + Math.cos(a) * dist, s.z),
      );
      scene.ember.scale.set(rad, rad * 1.7, rad);
      scene.ember.updateMatrix();
      scene.cinders.setMatrixAt(i, scene.ember.matrix);
    }
    scene.cinders.instanceMatrix.needsUpdate = true;
  }
  if (orb.visible) {
    const a = dragonOrbFlight(d);
    orb.position.set(nearest(a.x, s.x), a.y, nearest(a.z, s.z));
    orb.scale.setScalar(0.91 + 0.13 * Math.sin(t * 14));
    orb.rotation.set(.7*t,1.95*t,.48*t);
    corona.material.opacity = .81 + .12*Math.sin(t*22);
    scene.firelight.position.copy(orb.position);
    scene.firelight.intensity = 9;
  }
  if (sigil.visible) {
    paintDragonMark(scene, d, t);
    sigil.position.set(nearest(d.markX, s.x) - d.markX, 0, nearest(d.markZ, s.z) - d.markZ);
  }
  if (loot.visible) {
    const x = d.x + 0.87 * Math.cos(d.yaw),
      z = d.z - 0.87 * Math.sin(d.yaw);
    loot.position.set(nearest(x, s.x), walkingSurface(x, z) + 0.15, nearest(z, s.z));
    loot.rotation.y = d.yaw + 0.2;
  }
}
function drawDragon(realm, s, t) {
  const d = s.dragon,
    range = d ? distance(d, s) : Infinity,
    visible = !!d && !dragonOutOnRange(s) && !s.inside && !s.dungeon && range < 74;
  if (!realm.sargat && !visible) return;
  const scene = (realm.sargat ||= buildDragonScene(realm));
  scene.rig.g.visible = scene.fx.visible = scene.shade.visible = visible;
  if (!visible) return;
  scene.rig.rangeFloor = null;
  const g = scene.rig.g,
    floor = walkingSurface(d.x, d.z),
    tilt = dragonGroundTilt(d);
  g.position.set(nearest(d.x, s.x), floor + d.lift, nearest(d.z, s.z));
  const grounded = 1 - clamp(d.lift, 0, 1);
  g.rotation.set(tilt.pitch * grounded, d.yaw, tilt.roll * grounded, 'YXZ');
  if (
    t < scene.lastWing ||
    range < 30 ||
    t - scene.lastWing > (range < 45 ? 0.045 : 0.1) ||
    scene.rig.last < 0
  ) {
    poseSargat(scene.rig, d, t);
    scene.lastWing = t;
  }
  scene.shade.position.set(g.position.x, floor + 0.043, g.position.z);
  scene.shade.rotation.set(tilt.pitch, d.yaw, tilt.roll, 'YXZ');
  scene.shade.scale.set(2.27 + d.lift * 0.073, 1, 4.64 + d.lift * 0.072);
  scene.shade.visible = d.lift < 6 && range < 41;
  renderDragonEffects(scene, d, t, s);
}
