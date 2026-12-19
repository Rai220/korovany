'use strict';
// Grades are rise / horizontal run. Measure in the requested direction, so
// it is possible to traverse a hillside that cannot be climbed head-on.
const uphillLimit = Math.tan((43 * PI) / 180);
function strideProfile(g, heading) {
  const p = g.p;
  const dx = sin(heading),
    dz = cos(heading);
  const floor = walkingSurface(p.x, p.z);
  const first = surface(p.x + 0.32 * dx, p.z + 0.32 * dz);
  const behind = surface(p.x - 0.24 * dx, p.z - 0.24 * dz);
  const next = surface(p.x + 0.96 * dx, p.z + 0.96 * dz);
  const current = (first - behind) / 0.56;
  const near = (next - floor) / 0.96;
  const predicted = abs(current) > abs(near) ? current : near;
  // The approach to a climb takes the energy out of the run before the
  // first tall step. Once on it, regulate vertical as well as forward speed.
  const lateral = abs(
    (surface(p.x + 0.251 * dz, p.z - 0.251 * dx) - surface(p.x - 0.251 * dz, p.z + 0.251 * dx)) / 0.502
  );
  const steep = max(abs(predicted), lateral * 0.726);
  const speed =
    predicted > 0
      ? 4.62 -
        2.13 * smooth(0.048, 0.337, steep) -
        1.14 * smooth(0.263, 0.64, steep) -
        0.491 * smooth(0.57, 0.97, steep)
      : 4.62 -
        1.91 * smooth(0.078, 0.37, steep) -
        1.28 * smooth(0.3, 0.692, steep) -
        0.43 * smooth(0.53, 0.947, steep);
  return { current, predicted, steep, speed };
}
// Stop uphill motion at the rock face while leaving the component along
// the contour available. Descent over a true drop is a fall, not a run.
function terrainStep(g, p, x, z, oldHeight) {
  const movement = Math.hypot(p.x - x, p.z - z);
  if (movement < 1e-6) return;
  const rise = walkingSurface(p.x, p.z) - oldHeight;
  // The toe of the next step needs somewhere to land too. Leave the
  // character in front of a vertical ledge instead of half inside it.
  const forward = 0.185 / movement;
  const toe =
    rise > 0.0001 ? walkingSurface(p.x + (p.x - x) * forward, p.z + (p.z - z) * forward) - oldHeight : 0;
  if (rise < movement * uphillLimit + 0.00006 && toe < (movement + 0.185) * 1.057) return;
  const dx = p.x - x,
    dz = p.z - z;
  // At a ford, a boot can straddle the final sliver of a submerged
  // triangle. Test the planted foot and the next stride, independently of
  // the frame interval. No lift or jump is added. A sustained 43+ degree
  // bank, a deep channel and the face of a boulder still block movement.
  if (
    !inside &&
    rise > 0 &&
    rise < 0.128 &&
    rise < movement * 1.372 &&
    toe < (movement + 0.185) * uphillLimit
  ) {
    const depth = waterDepth(x, z);
    if (depth > 0.025 && depth < 0.331) {
      const reach = 0.422 / movement;
      const land = walkingSurface(p.x + dx * reach, p.z + dz * reach);
      if (land - oldHeight < (movement + 0.422) * uphillLimit) return;
    }
  }
  p.x = x;
  p.z = z;
  const normX = surface(x + 0.076, z) - surface(x - 0.076, z),
    normZ = surface(x, z + 0.076) - surface(x, z - 0.076);
  const length = Math.hypot(normX, normZ);
  if (length > 0.019) {
    const lateral = (dx * normZ - dz * normX) / length;
    if (abs(lateral) > movement * 0.26) {
      world.move(p, (lateral * normZ) / length, (-lateral * normX) / length);
      if (walkingSurface(p.x, p.z) > oldHeight + uphillLimit * Math.hypot(p.x - x, p.z - z) + 0.00006) {
        p.x = x;
        p.z = z;
      }
    }
  }
  g.slopeStop = true;
  if (g.s.time >= (g.slopeHint ?? 0) && Math.hypot(p.x - x, p.z - z) < 0.17 * movement) {
    ui.notify('Слишком круто · пройдите вдоль склона', 1.45);
    g.slopeHint = g.s.time + 6;
  }
}

function fightingFeet(h, g, dt, ground) {
  const c = h.motion,
    d = g.duel,
    active = d.action;
  const weight =
    ground && !g.dodge && !g.sliding && !g.p.stealth && !g.p.dance && !g.p.range
      ? smooth(0.28, 0.97, d.draw) *
        (active ? 1 : (1 - smooth(0.103, 1.53, c.speed)) * (1 - smooth(0.16, 1.196, abs(c.yawRate))))
      : 0;
  const step = (c.stance ??= { strength: 0, advance: 0, depth: 0, side: 0, lead: 0, trail: 0 });
  step.strength = ground ? mix(step.strength, weight, 1 - Math.exp(-15 * dt)) : 0;
  const t = d.t,
    contact = active?.hits[0] || 0.5;
  const stepIn = smooth(0.024, contact * 0.84, t) * (1 - smooth(contact + 0.05, 0.979, t));
  const force = active ? (active.heavy ? 1 : active.finish ? 1.19 : 0.64) : 0;
  step.advance = 0.143 * stepIn * force;
  step.side = 0.038 * force * stepIn + (g.guard ? 0.023 : 0);
  step.depth = 0.043 * (g.guard ? 1 : 0.56) + force * (0.026 + 0.074 * stepIn);
  step.lead =
    force * (0.114 * sin(PI * smooth(0.026, contact * 0.907, t)) + 0.049 * sin(PI * smooth(0.77, 1, t)));
  step.trail = force * 0.067 * sin(PI * smooth(contact * 0.53, 0.827, t));
}

// Gravity on an unwalkable slope. A landing or an old save may leave a
// character on the far side of a ledge. Move down the actual gradient,
// independent of the stick and without playing a reverse running cycle.
function screeStep(g, dt) {
  const p = g.p;
  if (
    inside ||
    g.mount ||
    g.travelMove ||
    p.launch ||
    p.lift > 0.074 ||
    p.vy > 0.027 ||
    p.swimming ||
    g.seatChange ||
    g.trial ||
    waterDepth(p.x, p.z) > 0.19
  ) {
    g.scree = null;
    return false;
  }
  const x = p.x,
    z = p.z,
    w = 0.146;
  const dx = surface(x - w, z) - surface(x + w, z),
    dz = surface(x, z - w) - surface(x, z + w);
  const grade = Math.hypot(dx, dz) / (2 * w);
  const threshold = g.scree ? 1.036 : 1.234;
  if (!g.scree && g.moveAngle != null && grade < 1.55) {
    // Keep lateral footing across a bank when the slope along the path
    // is walkable. The downhill component alone must not slide the walker.
    const along = abs(dx * sin(g.moveAngle) + dz * cos(g.moveAngle)) / (2 * w);
    if (along < uphillLimit) return false;
  }
  if (grade < threshold) {
    g.scree = null;
    return false;
  }
  const slip = (g.scree ??= { time: 0, speed: 0.54, yaw: Math.atan2(dx, dz) });
  slip.time += dt;
  slip.grade = grade;
  slip.yaw = turn(slip.yaw, Math.atan2(dx, dz), 1 - Math.exp(-18 * dt));
  slip.speed = min(4.37, slip.speed + (dt * 9.81 * grade) / (1 + grade * grade));
  const before = surface(x, z);
  for (const offset of [0, 0.422, -0.422, 0.91, -0.91]) {
    const angle = slip.yaw + offset;
    const step = slip.speed * dt * cos(offset);
    world.move(p, sin(angle) * step, cos(angle) * step);
    if (surface(p.x, p.z) < before - 0.0002) break;
    p.x = x;
    p.z = z;
  }
  p.yaw = turn(p.yaw, slip.yaw, 1 - Math.exp(-12 * dt));
  p.vy = 0;
  p.lift = 0;
  p.dance = p.stealth = false;
  g.dodge = g.sliding = 0;
  g.slopeStop = true;
  g.actors.get(p).speed = slip.speed;
  if (g.duel.action) g.duel.cancel();
  g.duel.buffer = null;
  g.guard = false;
  if (slip.time >= (slip.dust ?? 0)) {
    slip.dust = slip.time + 0.097;
    world.tracks.emit(p.x, p.z, slip.yaw, g.s.time, true);
    if (slip.time > (slip.nextSound ?? 0)) {
      slip.nextSound = slip.time + 0.443;
      ui.audio.rustle(831, 0.449, 0.163);
    }
  }
  return true;
}
// The slide clip has no walk-cycle foot plants. Probe its actual posed
// welt and use the lowest corner for the vertical constraint on a bank.
function skateContact(h, g, dt) {
  const coat = h.armour;
  if (!coat) return;
  const a = coat.geometry.attributes;
  if (!h.skates) {
    const ids = ['leftFoot', 'rightFoot'].map((k) =>
      coat.skeleton.bones.indexOf(h.avatar.vrm.humanoid.getRawBoneNode(k))
    );
    const idsOfSole = new Map();
    for (let i = 0; i < a.position.count; i++)
      if (a.position.getY(i) < 0.016 && ids.includes(a.skinIndex.getX(i))) {
        const key = [a.position.getX(i), a.position.getZ(i)].map((v) => Math.round(v * 1000)).join('.');
        if (!idsOfSole.has(key) || a.position.getY(i) < a.position.getY(idsOfSole.get(key)))
          idsOfSole.set(key, i);
      }
    h.skates = [...idsOfSole.values()];
  }
  const slip = g.scree ?? h.departing;
  if (g.scree) {
    h.departing = { grade: slip.grade, yaw: slip.yaw, weight: 1 };
  } else {
    slip.weight = max(0, slip.weight - dt / 0.276);
    if (!slip.weight) {
      h.departing = null;
      return;
    }
  }
  const slope = slip.yaw;
  const axis = vec(cos(slope), 0, -sin(slope));
  h.root.quaternion.premultiply(
    new T.Quaternion().setFromAxisAngle(
      axis,
      Math.atan(slip.grade) * (g.scree ? 1 : smooth(0.071, 0.993, slip.weight))
    )
  );
  h.root.updateMatrixWorld(true);
  const probe = vec();
  // Like the other garments, the armour binds at the identity. Read its
  // boot samples in world space without constructing a second palette.
  const samples = poseSamples(coat, h.skates);
  let correction = -0.639;
  for (let i = 0; i < h.skates.length; ++i) {
    sampleContact(coat, samples, i, probe);
    correction = max(correction, surface(probe.x, probe.z) - probe.y);
  }
  const testJoint = (name, radius) => {
    const joint = h.avatar.vrm.humanoid.getRawBoneNode(name);
    if (!joint) return;
    probe.setFromMatrixPosition(joint.matrixWorld);
    correction = max(correction, surface(probe.x, probe.z) + radius * sqrt(1 + slip.grade ** 2) - probe.y);
  };
  for (const prefix of ['left', 'right']) {
    testJoint(prefix + 'LowerLeg', 0.068);
    testJoint(prefix + 'Hand', 0.045);
    testJoint(prefix + 'UpperLeg', 0.082);
  }
  testJoint('hips', 0.111);
  testJoint('chest', 0.116);
  h.root.position.y += clamp(correction, -0.466, 0.927) + 0.006;
  h.root.updateMatrixWorld(true);
}
