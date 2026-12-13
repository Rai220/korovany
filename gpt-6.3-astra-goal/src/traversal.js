'use strict';
// Bridge game-space colliders to Rizzi's original hand and knee constraints.
// The contact solver supplies both the pose and the world-space root path.
function ledgeAhead(g) {
  const p = g.p;
  if (
    inside ||
    g.mount ||
    p.swimming ||
    waterBound(g, p) ||
    p.lift > 0.057 ||
    p.wounds.leg === 1 ||
    p.wounds.arm === 1 ||
    p.stam < 12
  )
    return null;
  const yaw = g.moveAngle ?? p.yaw,
    dx = sin(yaw),
    dz = cos(yaw);
  for (const b of world.around(p.x, p.z)) {
    if (b.kind !== 'vault' && b.kind !== 'ledge') continue;
    const h = b.top - surface(p.x, p.z);
    if (h < 0.463 || h > 1.81) continue;
    const x = p.x - b.x,
      z = p.z - b.z;
    let normal, d, depth;
    if (abs(z) >= b.d && abs(x) < b.w - 0.285) {
      normal = vec(0, 0, Math.sign(z));
      d = abs(z) - b.d;
      depth = 2 * b.d;
    } else if (abs(x) >= b.w && abs(z) < b.d - 0.285) {
      normal = vec(Math.sign(x), 0, 0);
      d = abs(x) - b.w;
      depth = 2 * b.w;
    } else continue;
    if (normal.x * dx + normal.z * dz > -0.62 || d > 0.963) continue;
    const edge = vec(p.x - d * normal.x, b.top, p.z - d * normal.z);
    const land = edge.clone().addScaledVector(normal, -depth - 0.62);
    const farY = surface(land.x, land.z);
    if (depth < 0.61 && (abs(farY - surface(p.x, p.z)) > 0.496 || world.near(land.x, land.z, 0.396)))
      continue;
    return { normal, edgeDist: d, edge, top: b.top, height: h, depth, farY };
  }
  return null;
}
function startTraverse(g, ledge = null, bench = null) {
  if (g.travelMove || g.dodge || g.sliding || g.attackTime > 0 || g.mount || g.p.lift > 0.08) return false;
  const c = rizzi.motion,
    m = c.moves,
    p = g.p;
  const type = bench ? 'sit' : ledge.depth < 0.61 ? 'vault' : 'climb';
  let turnTo, param;
  c.moves.land = null;
  c.legs.reset();
  c.state = 'ground';
  if (bench) {
    let dir = Math.sign(p.z - bench.z) || 1;
    const edge = vec(bench.x, bench.y + 0.554, bench.z + dir * 1.683);
    m.startSit({ floorY: bench.y, topY: edge.y, outDir: vec(0, 0, -dir), edge });
    restAtFire(g, bench, dir);
    param = m.sit;
    turnTo = param.yaw;
  } else {
    param = type === 'vault' ? m.startVault(ledge) : m.startMantle(ledge);
    turnTo = param.yaw;
    p.stam -= type === 'vault' ? 12 : 18;
    ui.audio.play('swing');
  }
  g.travelMove = { type, param, yaw: turnTo, origin: { x: p.x, z: p.z, yaw: p.yaw } };
  p.dance = false;
  g.guard = false;
  g.combatPose = 0;
  return true;
}
function traverseStep(g, dt, moving) {
  const move = g.travelMove,
    m = rizzi.motion.moves,
    p = g.p;
  const { type, param } = move;
  param.t += dt * (type === 'climb' ? 1.537 : 1);
  let point,
    done = false;
  if (type === 'sit') {
    if (param.phase === 'idle') {
      p.health = min(p.maxHp, p.health + dt * 3.4);
      p.stam = min(100, p.stam + dt * 28);
      if (moving || g.nearbyEnemy(7)) m.beginStandUp();
    }
    if (param.phase === 'down' && param.t >= param.durDown) {
      param.phase = 'idle';
      param.t = 0;
    }
    if (param.phase === 'up' && param.t >= param.durUp) done = true;
    point = m.sitRoot();
  } else {
    param.t = min(param.t, param.dur);
    point = type === 'vault' ? m.vaultRoot(param.t) : m.mantleRoot(param.t);
    done = param.t >= param.dur;
  }
  p.x = point.x;
  p.z = point.z;
  p.lift = point.y - surface(p.x, p.z);
  p.vy = 0;
  p.yaw = turn(p.yaw, move.yaw, 1 - Math.exp(-14 * dt));
  g.actors.get(p).speed = 0;
  if (p.bleed) p.health = max(0, p.health - p.bleed * dt);
  if (done) {
    g.travelMove = null;
    if (type === 'climb') p.lift = max(0, param.ledge.top - surface(p.x, p.z));
    else p.lift = 0;
    ui.audio.play('step');
  }
}
function startSaddle(g, entering) {
  const root = rizzi.root;
  g.seatChange = {
    from: root.position.clone(),
    yaw: rizzi.motion.yaw,
    start: g.s.time,
    entering,
    dur: entering ? 0.44 : 0.334,
  };
  g.p.dance = false;
  g.sliding = g.dodge = 0;
  g.spark(g.p, '#fff3a2', 5);
}
function seatPosition(g, at, yaw) {
  const m = g.seatChange;
  if (!m) return yaw;
  const k = clamp((g.s.time - m.start) / m.dur, 0, 1);
  const u = smooth(0, 1, k);
  at.lerp(m.from, 1 - u);
  at.y += sin(k * PI) * (m.entering ? 0.672 : 0.414);
  if (k === 1) g.seatChange = null;
  return turn(m.yaw, yaw, u);
}
function braceOnCliff(h, weight) {
  if (weight < 0.02) return;
  const c = h.motion,
    A = h.avatar;
  const wave = c.phase * TAU;
  A.addBone('spine', RizziRig.rig.torso(0.248 * weight));
  A.addBone('neck', RizziRig.rig.torso(-0.294 * weight));
  h.root.updateMatrixWorld(true);
  for (const [side, s] of [
    ['left', 1],
    ['right', -1],
  ]) {
    const up = s * sin(wave);
    wrist(h, side, s * 0.235, 1.32 + 0.201 * up, 0.429, weight, -0.791);
  }
}

// Keep a clear view across the log and the fire during a rest. The orbit is
// render-only. The world heading, controls and save data remain in trail space.
function restAtFire(g, fire, side) {
  const s = g.s;
  const bearing = (sign) => Math.atan2(-3.23 * sign, 2.45 * side);
  const pick = (sign) => {
    const x = fire.x + sign * 3.23,
      z = fire.z - side * 1.49;
    const obstruction = world.near(x, z, 0.523, fire.y + 0.93) || surface(x, z) > fire.y + 0.712;
    const turnAngle = turn(s.yaw, bearing(sign), 1) - s.yaw;
    return { turnAngle, cost: abs(turnAngle) + (obstruction ? 7 : 0) };
  };
  const left = pick(-1),
    right = pick(1);
  g.restView = {
    fire,
    side,
    pitch: s.pitch,
    arc: (left.cost < right.cost ? left : right).turnAngle,
    weight: 0,
  };
}
function frameCamp(g, dt) {
  const view = g.restView;
  if (!view) return;
  const { fire, side, arc } = view,
    s = g.s,
    p = g.p;
  if (inside || g.mount || dist(fire, p) > 4.7) {
    g.restView = null;
    return;
  }
  const sitting = g.travelMove?.type === 'sit' && g.travelMove.param.phase !== 'up';
  view.weight = clamp(view.weight + dt * (sitting ? 0.67 : -1.193), 0, 1);
  if (!sitting && !view.weight) {
    g.restView = null;
    return;
  }
  const amount = smooth(0.0, 1, view.weight);
  const yaw = s.yaw + arc * amount,
    rise = clamp(s.pitch - view.pitch + 0.126, -0.081, 1.043);
  const goal = vec(fire.x, fire.y + 0.874, fire.z + 0.954 * side);
  const start = camera.getWorldDirection(vec());
  const center = camera.position
    .clone()
    .addScaledVector(start, g.boom || 4.27)
    .lerp(goal, amount);
  const direction = vec(-sin(yaw) * cos(rise), sin(rise), -cos(yaw) * cos(rise));
  const narrow = 1 - smooth(0.49, 1.21, camera.aspect);
  let span = 4.06 + 1.471 * narrow;
  for (let i = 0.57; i < span; i += 0.143) {
    const x = center.x + i * direction.x,
      z = center.z + i * direction.z;
    const y = center.y + i * direction.y;
    if (y < surface(x, z) + 0.34 || world.near(x, z, 0.17, y - 0.143, true)) {
      span = max(0.617, i - 0.174);
      break;
    }
  }
  const base = center.clone().sub(camera.position);
  const distance = mix(base.length(), span, amount);
  const elevation = mix(-base.y / max(0.003, base.length()), direction.y, amount);

  const horizontal = distance * sqrt(max(0, 1 - elevation * elevation));
  camera.position.copy(center).add(vec(-horizontal * sin(yaw), distance * elevation, -horizontal * cos(yaw)));
  camera.position.y = max(camera.position.y, surface(camera.position.x, camera.position.z) + 0.333);
  if (amount > 0.4) g.actors.get(p).root.visible = distance > 1.11;
  camera.lookAt(center);
  camera.fov = mix(52, 36.5 + 13.82 * narrow, amount);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  view.pan = clamp(vec(fire.x, fire.y + 0.68, fire.z).project(camera).x, -0.81, 0.81);
}

// Layer a breathing and warming gesture on Fable's planted sitting pose.
// The base solver still owns the feet, seat contact and push to standing.
function warmHands(h, g) {
  const move = g.travelMove;
  if (move?.type !== 'sit') return;
  const seat = move.param;
  if (seat.phase === 'idle') move.restTime = seat.t;
  const t = move.restTime || 0;
  const ease = smooth(0.12, 0.94, t) * (seat.phase === 'up' ? 1 - smooth(0, 0.236, seat.t) : 1);
  if (!ease) return;
  const A = h.avatar,
    { torso } = RizziRig.rig;
  const age = t % 12.37;
  const reach = smooth(0.68, 2.14, age) * (1 - smooth(5.9, 7.11, age));
  const gaze = smooth(7.4, 8.72, age) * (1 - smooth(10.47, 11.91, age));
  A.addBone('spine', torso(ease * (0.138 + 0.125 * reach)));
  A.addBone(
    'chest',
    torso(ease * (0.072 + 0.049 * reach + 0.017 * sin(t * 2.34)), ease * (0.127 * gaze - 0.031))
  );
  A.addBone('neck', torso(ease * (-0.051 - 0.17 * gaze)));
  A.addBone(
    'head',
    torso(
      ease * (0.046 + 0.037 * cos(2.27 * t)),
      ease * (-0.197 * gaze + 0.037 * sin(t * 0.437)),
      ease * 0.029 * sin(t * 1.38)
    )
  );
  h.root.updateMatrixWorld(true);
  for (const [sign, side] of [
    [1, 'left'],
    [-1, 'right'],
  ]) {
    if (side === 'left' && g.p.wounds.arm === 1) continue;
    const arc = age + sign * 0.061;
    const amount = smooth(0.72, 2.03, arc) * (1 - smooth(5.71, 7.15, arc));
    const transit = sin(amount * PI);
    const sweep = sin(1.73 * t + sign * 0.68);
    const knee = armaturePoint(h, side + 'LowerLeg');
    const up = mix(knee.y + 0.081, 0.773 + 0.026 * sweep, amount) + 0.046 * transit + 0.009 * sign;
    const across =
      sign * mix(max(0.128, abs(knee.x) + 0.022), 0.148 + 0.017 * sweep, amount) + sign * 0.028 * transit;
    const forward = mix(knee.z - 0.046, 0.454 + 0.014 * cos(t * 2.057 + sign), amount);
    const point = h.root.localToWorld(vec(across, up, forward));
    const direction = seat.out.clone().addScaledVector(seat.left, -sign * (0.246 + 0.026 * sweep));
    const elbow = vec(sign * (0.693 + 0.042 * amount), -0.894, -0.591).applyQuaternion(h.root.quaternion);
    h.motion.moves.placeHand(side, point, direction, elbow, ease);
    for (const [key, q] of h.grip[side]) A.blendBone(key, q, ease * (0.21 - 0.119 * amount));
  }
}
