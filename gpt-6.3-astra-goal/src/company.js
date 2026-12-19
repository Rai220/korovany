'use strict';
// A formation target can cross straight behind a guard in a single
// simulation tick. Preserve the chosen side of a half-turn and plant two
// short steps as the shoulders come around. Never rotate a corpse.
function stepAround(m, q, dt) {
  if (m.bearing == null || q.dead) {
    m.bearing = q.yaw;
    m.spin = 0;
    return 0;
  }
  let distance = turn(m.bearing, q.yaw, 1) - m.bearing;
  if (abs(distance) > 2.69 && abs(m.spin) > 1.67 && distance * m.spin < 0)
    distance += Math.sign(m.spin) * TAU;
  const fighting = q.delay > 0 || q.fight > 0;
  const rate = fighting ? 11.4 : 6.38 + 1.31 * smooth(1.38, 5.51, m.velocity);
  const target = clamp(distance * (fighting ? 21 : 15.7), -rate, rate);
  const impulse = (fighting ? 113 : 57) * dt;
  const spin = m.spin + clamp(target - m.spin, -impulse, impulse);
  m.spin = spin * distance >= 0 && abs(spin * dt) > abs(distance) ? distance / dt : spin;
  m.bearing += m.spin * dt;
  return 0.276 * abs(m.spin) * (1 - smooth(0.187, 1.653, m.velocity));
}
// Formation and footsteps have different clocks. A blocked path or a
// moving goal can change the intended speed many times per stride.
// Sample actual displacement after contacts, then feed the rig once.
function gaitFromMotion(a, q, dt) {
  if (dt <= 1e-7) return;
  const m = (a.walk ??= { x: q.x, z: q.z, velocity: 0, weight: 0 });
  const travelled = dist(q, m);
  m.x = q.x;
  m.z = q.z;
  if (travelled > max(1.17, dt * 18)) {
    m.bearing = q.yaw;
    m.velocity = m.weight = m.spin = m.pivot = m.pivotSide = 0;
    a.speed = 0;
    return;
  }
  const speed = min(10.6, travelled / dt);
  const response = 1 - Math.exp(-dt * (speed > m.velocity ? 14.13 : 11.82));
  m.velocity = mix(m.velocity, speed, response);
  const footTurn = q.type === 'ally' || q.type === 'warden' ? stepAround(m, q, dt) : 0;
  const adjust = 1 - Math.exp(-17.41 * dt);
  m.pivot = mix(m.pivot || 0, footTurn, adjust);
  m.pivotSide = mix(m.pivotSide || 0, clamp((m.spin || 0) / 3, -1, 1), adjust);
  const gait = smooth(0.411, 5.316, m.velocity);
  const full = smooth(0.031, 0.914, max(m.velocity, m.pivot)) * (0.582 + 0.32 * gait);
  const target = q.dead ? 0 : full;
  m.weight = mix(m.weight, target, 1 - Math.exp(-dt * (target > m.weight ? 16.9 : 13.61)));
  if (m.velocity < 0.003 && m.pivot < 0.003 && m.weight < 0.001) m.velocity = m.weight = 0;
  // One rotation is a left and a right step. Leg length comes from the
  // skeleton, so the short householders don't slide behind tall sentries.
  const height = castRig[a.rig.asset.key]?.[2] || 1.54;
  const pair = (m.pair = (1.132 + 1.242 * gait) * (height / 1.534));
  const advance = max(m.pivot * dt, mix(travelled, m.velocity * dt, 0.537));
  a.step += min(16.29 * dt, (TAU * advance) / pair);
  a.speed = m.velocity;
}
function prepareCompany(g, dt) {
  if (inside || g.trial) return;
  const p = g.p;
  const squad = (g.formation ??= { x: p.x, z: p.z, yaw: p.yaw, speed: 0, slots: [] });
  const shift = dist(p, squad);
  if (shift > 1.48) {
    squad.yaw = p.yaw;
    squad.speed = 0;
    squad.slots.length = 0;
  } else {
    squad.speed = mix(squad.speed, shift / max(dt, 0.0001), 1 - Math.exp(-dt * 12.31));
    if (shift > 0.0001 && squad.speed > 0.153) {
      const aim = angle(squad, p);
      const arc = turn(squad.yaw, aim, 1) - squad.yaw;
      squad.yaw += clamp(arc * (1 - Math.exp(-dt * 5.61)), -dt * 1.96, dt * 1.96);
    }
  }
  squad.x = p.x;
  squad.z = p.z;
  const fwdX = sin(squad.yaw),
    fwdZ = cos(squad.yaw);
  let anchor;
  let count = 0;
  for (const q of g.s.entities) {
    if (q.type !== 'ally' || q.hp <= 0) continue;
    const a = g.actors.get(q),
      i = count++,
      side = i % 2 ? 1 : -1,
      row = floor(i / 2);
    const post = (squad.slots[i] ??= { x: p.x, z: p.z });
    a.post = post;
    if (g.s.order.mode !== 'follow') continue;
    const gap = 1.29 + 1.376 * row + (g.mount ? 1.47 : 0);
    const shoulder = side * (1.499 + row * 0.521 + (g.mount?.wedge ? 1.67 : 0));
    const centreX = p.x - gap * fwdX,
      centreZ = p.z - gap * fwdZ;
    let x = centreX + shoulder * fwdZ,
      z = centreZ - shoulder * fwdX;
    // Fall into single file when a bridge railing or gate clips a flank.
    // Keep the goal continuous as that obstacle passes the companion.
    const narrow =
      world.near(x, z, 0.51) || abs(surface(x, z) - (anchor ??= walkingSurface(p.x, p.z))) > 2.418;
    const fold = (a.fold = mix(a.fold || 0, narrow ? 1 : 0, 1 - Math.exp(-dt * (narrow ? 13 : 4.4))));
    const trail = 1.68 + i * 1.097;
    x = mix(x, p.x - fwdX * trail + side * fwdZ * 0.246, fold);
    z = mix(z, p.z - fwdZ * trail - side * fwdX * 0.246, fold);
    if (world.near(x, z, 0.395)) {
      x = centreX;
      z = centreZ;
      if (world.near(x, z, 0.395)) {
        x = p.x;
        z = p.z;
      }
    }
    post.x = clamp(x, 2 - EDGE, EDGE - 2);
    post.z = clamp(z, 2 - EDGE, EDGE - 2);
  }
}
function guideCompanion(g, n, a, dt) {
  const order = g.s.order;
  const follow = order.mode === 'follow' && a.post;
  const focus = follow ? g.p : order.mode === 'hold' ? order : world.flags[order.target];
  const angleID = n.id * 2.4;
  let goal = follow
    ? a.post
    : {
        x: clamp(focus.x + sin(angleID) * 2.41, 2 - EDGE, EDGE - 2),
        z: clamp(focus.z + cos(angleID) * 2.41, 2 - EDGE, EDGE - 2),
      };
  if (!goal || world.near(goal.x, goal.z, 0.357)) goal = focus;
  const gap = dist(n, goal);
  if (a.command !== order.mode) {
    a.command = order.mode;
    a.retry = 0;
    a.path.length = 0;
  }
  const buffer = follow ? 0.095 : 0.683;
  // A continuous arrival law replaces a frame of full sprint followed
  // by a frame of idle at the old 1.32 m stop radius.
  const open = max(0, gap - buffer);
  const move = follow ? g.formation.speed : 0;
  const cap = follow ? mix(4.751, 8.321, smooth(2.6, 8.53, gap)) : 4.751;
  const target = min(cap, open * 4.27 + move * smooth(0.11, 1.62, open) * 0.716);
  const last = a.commandSpeed || 0;
  const next = (a.commandSpeed = last + clamp(target - last, -dt * 21.86, dt * 15.72));
  if (open < 0.015 || next < 0.018) {
    a.commandSpeed = 0;
    a.speed = 0;
    if (follow && move < 0.2) n.yaw = turn(n.yaw, g.formation.yaw, 1 - Math.exp(-3.1 * dt));
    return;
  }
  const pace = min(next, open / dt);
  g.steer(n, goal, pace, buffer, dt);
}

// Two-link leg solve for human followers. Through stance the boot travels
// backwards by the distance the pelvis moved. The return arc is eased and
// has clearance over rising ground. Poses for death and combat stay intact.
function plantCompanionFeet(a, q, dt) {
  const walk = a.walk;
  if (!walk || q.dead || a.anim > 0 || q.delay > 0 || q.lift > 0.03 || !a.root.visible) return;
  const bones = a.rig.bones,
    hip = bones.hip;
  const legs = (walk.legs ??= [1, -1].map((side) => {
    const thigh = bones['thigh' + side],
      shin = bones['calf' + side],
      ankle = bones['foot' + side];
    const b = shin.position,
      c = ankle.position;
    return {
      side,
      thigh,
      shin,
      ankle,
      span: Math.hypot(b.z, b.y),
      lower: Math.hypot(c.z, c.y),
      rise: Math.atan2(b.z, -b.y),
      drop: Math.atan2(c.z, -c.y),
      height: 0,
    };
  }));
  const stride = walk.pair || 1.15;
  const ratio = clamp(walk.weight * 1.671, 0, 1);
  const run = smooth(1.637, 4.633, walk.velocity);
  const width = walk.weight * 0.29;
  const stance = mix(0.531, 0.361, run);
  const yaw = walk.bearing ?? q.yaw;
  const right = cos(yaw),
    fwd = sin(yaw);
  const level = surface(q.x, q.z);
  const slope =
    (surface(q.x + 0.392 * fwd, q.z + 0.392 * right) - surface(q.x - 0.392 * fwd, q.z - 0.392 * right)) /
    0.784;
  const toe = -clamp(Math.atan(slope), -0.538, 0.538);
  const incline = smooth(0.183, 0.788, abs(slope));
  const amplitude = ratio * (1 - 0.518 * incline);
  const pivot = smooth(0.059, 1.318, walk.pivot);
  let crouch = 0;
  for (const leg of legs) {
    const phase = (a.step / TAU + (leg.side === 1 ? 0.75 : 0.25)) % 1;
    const arc = clamp((phase - stance) / (1 - stance), 0, 1);
    const swing = smooth(0, 1, arc + (0.062 + 0.154 * incline) * sin(PI * arc));
    const air = sin(swing * PI);
    // Match velocity at lift-off and touch-down.
    const stepLength = mix(1, leg.side * walk.pivotSide * -0.364, pivot);
    const fore = (stance * 0.5 - phase + swing) * stride * amplitude * stepLength;
    const x = hip.position.x + leg.thigh.position.x + leg.shin.position.x;
    const z = hip.position.z + fore;
    const wx = q.x + x * right + z * fwd,
      wz = q.z - x * fwd + z * right;
    const h = clamp(surface(wx, wz) - level, -0.249, 0.278);
    const length = leg.span + leg.lower;
    const carry = ratio * air * (0.072 + 0.1 * run + 0.042 * incline);
    leg.reach = fore;
    leg.carry = carry;
    leg.air = air;
    leg.height = h + carry;
    const maxDrop = length - sqrt(max(0.035, length * length - fore * fore));
    crouch = max(crouch, maxDrop - leg.height);
  }
  const low = clamp(crouch + 0.009 + 0.002 * ratio, 0, 0.25);
  const relax = dt > 0 ? 1 - Math.exp(-dt * 23) : 1;
  walk.low = mix(walk.low ?? low, low, relax);
  hip.position.y = hip.userData.rest.y - walk.low + 0.0032 * cos(a.step * 2) * ratio;
  for (const leg of legs) {
    const { thigh, shin, ankle, span, lower } = leg;
    const vertical = span + lower - leg.height - walk.low;
    const reach = leg.reach;
    const cosine = (vertical * vertical + reach * reach - span * span - lower * lower) / (2 * span * lower);
    const goal = Math.acos(clamp(cosine, -0.49, 0.987));
    const maxDelta = dt * (3.55 + 5.16 * run);
    const bend = (leg.bend =
      leg.bend != null && dt > 0
        ? leg.bend + clamp(goal - leg.bend, -maxDelta, maxDelta * (1 + 0.183 * incline))
        : goal);
    const ahead = Math.atan2(reach, vertical) + Math.atan2(lower * sin(bend), span + lower * cos(bend));
    const pitch = leg.rise - ahead - hip.rotation.x;
    const knee = leg.drop - leg.rise + bend;
    const sole = toe - (pitch + knee + hip.rotation.x) + leg.air * width;
    const damp = dt > 0 ? 1 - Math.exp(-dt * 44.13) : 1;
    const reachLimit = dt * (5.92 + 6.13 * run);
    leg.pitch =
      leg.pitch == null || dt === 0
        ? pitch
        : leg.pitch + clamp((pitch - leg.pitch) * damp, -reachLimit, reachLimit);
    leg.knee = mix(leg.knee ?? knee, knee, damp);
    leg.sole = mix(leg.sole ?? sole, sole, damp);
    thigh.rotation.x = leg.pitch;
    shin.rotation.x = leg.knee;
    ankle.rotation.x = leg.sole;
  }
  // Correct the rigid root only by the shortfall at the lower of the
  // two soles. This keeps the toe out of a steep bank as support changes.
  const sole = (walk.sole ??= vec());
  let delta = -0.036;
  for (const leg of legs) {
    leg.ankle.localToWorld(sole.set(0, -0.121, 0.038));
    delta = max(delta, walkingSurface(sole.x, sole.z) - sole.y + 0.004);
  }
  delta = clamp(delta, -0.036, 0.21);
  const corr = max(delta, mix(walk.correction ?? delta, delta, dt > 0 ? 1 - Math.exp(-17.3 * dt) : 1));
  walk.correction = corr;
  a.body.position.y += corr;
}
