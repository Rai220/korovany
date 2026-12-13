'use strict';
// Retain only an impact direction and the original location in the save.
// The fall, the bent limbs and the shadow are reconstructed locally.
function fallStart(g, n, source, fromPlayer, kind) {
  const a = g.actors.get(n);
  const yaw = a?.walk?.bearing ?? n.yaw;
  const origin = source || (fromPlayer ? g.p : null);
  const force = kind === 'charge' ? 1.56 : kind === 'ring' ? 1.23 : kind === 'heat' ? 0.43 : 1;
  const push = origin ? angle(origin, n) : yaw + PI * (n.id % 2);
  n.fall = { x: n.x, z: n.z, yaw, push, force, lift: n.lift || 0 };
}
function fallCentre(a, k) {
  if (k === 0) return vec(0, 0.435, 0.028);
  if (k === 1) return vec(0, 0.838, 0);
  if (k === 2) return vec(0, 0.841, 0.069);
  if (k === 3) return vec(0, 1.273, -0.146);
  const hip = a.rig.bones.hip.userData.rest;
  return hip.clone().add(vec(0, 0.126, 0.008));
}
function bindRest(f) {
  const { actor: a, kind: k, side, back, style } = f,
    b = a.rig.bones;
  for (const q of f.joints) {
    q.bone.position.copy(q.bone.userData.rest);
    q.bone.scale.setScalar(1);
    q.bone.quaternion.identity();
  }
  const roll = (x, y, z) => a.body.quaternion.setFromEuler(new T.Euler(x, y, z, 'XYZ'));
  const pose = (name, x, y = 0, z = 0) => b[name].rotation.set(x, y, z);
  if (k == null) {
    const bias = back ? -1 : 1;
    roll(bias * PI * 0.5, side * (0.086 + 0.14 * style), 0.027 * side);
    pose('spine', back ? -0.134 : 0.137, 0.061 * side, -0.06 * side);
    pose('chest', 0.046 * side, -0.13 * side, -0.055 * side);
    pose('neck', back ? -0.186 : 0.121, side * (back ? 0.36 : 0.607), -0.04);
    pose('skull', 0.065, side * (back ? 0.13 : 0.376), -0.064 * side);
    // A cloak yields under a shoulder. The hanging mesh must not prop up
    // the fighter like a rigid board.
    pose('cape', back ? -0.142 : 0.156, 0.03 * side);
    b.cape.scale.z = back ? 0.318 : 0.736;
    for (const s of [-1, 1]) {
      const bend = side === s;
      const fold = bend ? 0.44 + 0.221 * style : 0.173 + 0.123 * style;
      pose(
        'thigh' + s,
        back ? -fold * 0.53 : -0.127,
        -s * (bend ? 0.196 : 0.107),
        s * (bend ? 0.136 : 0.058)
      );
      pose('calf' + s, fold);
      pose('foot' + s, back ? -0.067 : 0.216, -s * 0.238, s * 0.257);
      const out = bend ? 0.549 + 0.265 * style : 0.217 + 0.118 * style;
      pose('arm' + s, back ? -0.104 : 0.133, -s * 0.075, s * out);
      pose('forearm' + s, back ? -0.215 : -0.183, -s * (bend ? 0.21 : 0.091), s * (bend ? 0.394 : -0.143));
      pose('wrist' + s, back ? 0.158 : -0.145, s * 0.143, -s * 0.061);
      if (s > 0 && ['ash', 'legion', 'iron'].includes(a.rig.asset.key))
        pose('wrist1', 0.076, back ? -1.12 : 0.94, 0.13);
    }
  } else if (k === 3) {
    // Horns, yoke and broad shoulders take the impact before the ribcage.
    roll(-1.492, side * (0.284 + 0.363 * style), 0.08 * side);
    pose('chest', 0.353, -side * 0.103);
    pose('neck', 0.281, side * 0.354);
    pose('skull', 0.138, side * 0.196, -side * 0.18);
    for (const s of [-1, 1]) {
      const high = side === s;
      pose('leg' + s, high ? -0.475 : -0.198, -s * 0.265, s * 0.197);
      pose('knee' + s, high ? 0.569 : 0.239);
      pose('ankle' + s, -0.137);
      pose('hoof' + s, 0.211, s * 0.285);
      pose('arm' + s, -0.143, -0.244 * s, s * (high ? 0.59 : 0.319));
      pose('elbow' + s, -0.317, 0.136 * s, -s * 0.124);
      if (s < 0) pose('hand-1', 1.28, -0.456, 0.19);
    }
  } else if (k === 1) {
    roll(0.06 * side, 0.051 * side, side * 1.519);
    pose('neck', 0.273, side * 0.121);
    pose('head', 0.181, side * 0.076, -side * 0.183);
    pose('tail', -0.146, side * 0.154);
    pose('tuft', -0.257, -side * 0.16);
    for (let j = 0; j < 4; j++) {
      const high = (j % 2 ? 1 : -1) === side;
      pose(
        'high' + j,
        (j < 2 ? -0.427 : 0.411) * (high ? 1.24 : 0.814),
        0,
        high ? -0.146 * side : 0.125 * side
      );
      pose('knee' + j, (j < 2 ? 0.357 : -0.604) * (high ? 1.36 : 0.68));
      pose('hoof' + j, j < 2 ? 0.32 : -0.123);
    }
  } else if (k === 0) {
    roll(0.117, 0.098 * side, 0.283 * side);
    pose('abdomen', -0.121, 0.061 * side);
    pose('head', 0.173, -side * 0.196, 0.128 * side);
    for (let i = 0; i < 6; i++) {
      const s = i % 2 ? 1 : -1;
      pose('femur' + i, 0.13 * sin(i * 2), s * (0.329 + 0.15 * style), s * (0.371 + 0.058 * cos(i)));
      pose('claw' + i, 0.163 * cos(i), 0, -s * (1.34 + 0.233 * sin(i + style)));
    }
  } else {
    // A low folded drake. Leave the tail free to follow the grade.
    roll(0.74, 0.12 * side, 0.139 * side);
    pose('chest', 0.216, -side * 0.132);
    pose('neck', 0.251, side * 0.4);
    pose('head', 0.181, side * 0.237, -side * 0.272);
    pose('chin', 0.094);
    pose('tail', -0.462, 0.344 * side);
    pose('hook', -0.468, 0.43 * side);
    for (const s of [-1, 1]) {
      pose('wing' + s, -0.154 + 0.136 * s * side, -s * 0.431, -s * (1.117 - 0.17 * s * side));
      pose('tip' + s, -0.266, -s * 0.163, s * (0.463 + 0.242 * s * side));
      pose('leg' + s, -1.19, -s * 0.188, s * 0.864);
      pose('knee' + s, 0.83);
      pose('arm' + s, 0.361, 0.173 * s, 0.092 * s);
      pose('fore' + s, 0.526);
    }
  }
}
function fallRig(f) {
  const b = f.actor.rig.mesh.skeleton.bones;
  const names = (...list) => new Set(list);
  const centre = new Set(['hip', 'spine', 'chest', 'hips', 'trunk', 'abdomen', 'base']);
  // Secure the pelvis first. Each specified joint can then fold around
  // its parent but never change link lengths or exceed its angular limit.
  const branches = [];
  const add = (bone, parts, limit, relax = 0.68) => {
    const j = f.actor.rig.bones[bone];
    if (!j) return;
    const ids = b.map((q, i) => (parts.has(q.name) ? i : -1)).filter((i) => i >= 0);
    branches.push({ bone: j, ids, limit, relax, neutral: j.quaternion.clone() });
  };
  for (const s of [-1, 1]) {
    if (f.kind == null) {
      add('wrist' + s, names('wrist' + s), 1.247, 0.441);
      add('arm' + s, names('forearm' + s, 'wrist' + s), 0.724, 0.433);
      add('forearm' + s, names('wrist' + s), 0.616, 0.387);
      add('thigh' + s, names('calf' + s, 'foot' + s), 0.629);
      add('foot' + s, names('foot' + s), 0.493, 0.52);
    } else if (f.kind === 3) {
      add('arm' + s, names('elbow' + s, 'hand' + s), 0.671, 0.427);
      add('elbow' + s, names('hand' + s), 0.591, 0.396);
      add('leg' + s, names('knee' + s, 'ankle' + s, 'hoof' + s), 0.733);
      add('ankle' + s, names('ankle' + s, 'hoof' + s), 0.527, 0.41);
    } else if (f.kind === 2) {
      add('wing' + s, names('wing' + s, 'tip' + s), 1.24);
      add('tip' + s, names('tip' + s), 1.141, 0.49);
      add('arm' + s, names('arm' + s, 'fore' + s), 0.919);
      add('leg' + s, names('leg' + s, 'knee' + s), 0.819);
    }
  }
  if (f.kind === 0)
    for (let i = 0; i < 6; i++) {
      add('femur' + i, names('femur' + i, 'claw' + i), 0.974);
      add('claw' + i, names('claw' + i), 0.741, 0.39);
    }
  if (f.kind === 1)
    for (let j = 0; j < 4; j++) {
      add('high' + j, names('high' + j, 'knee' + j, 'hoof' + j), 1);
      add('knee' + j, names('knee' + j, 'hoof' + j), 0.583, 0.42);
    }
  add('spine', names('chest', 'neck', 'skull'), 0.453, 0.573);
  add('cape', names('cape'), 0.933, 0.79);
  add('hem', names('hem'), 0.513, 0.56);
  add('hand-1', names('hand-1'), 0.914, 0.53);
  add('tail', names('tail', 'tuft', 'hook'), 1.174);
  add('hook', names('hook'), 0.72, 0.46);
  add('neck', names('neck', 'skull', 'head', 'chin'), 0.655, 0.591);
  add('skull', names('skull'), 0.321, 0.27);
  add('head', names('head', 'chin', 'fang1', 'fang-1'), 0.471, 0.4);
  return { core: b.map((q) => +centre.has(q.name)), branches };
}

function settleBranches(f, rig) {
  const { shape } = f;
  let floor = -Infinity;
  for (const [i, hit] of shape.touches.entries()) if (rig.core[i]) floor = max(floor, hit.lift);
  if (!Number.isFinite(floor)) return;
  const arm = vec(),
    axis = vec(),
    q = new T.Quaternion(),
    parent = new T.Quaternion();
  for (const { bone, ids, limit, relax, neutral } of rig.branches) {
    let deepest;
    for (const id of ids) {
      const h = shape.touches[id];
      if (!deepest || h.lift > deepest.lift) deepest = h;
    }
    if (!deepest || !Number.isFinite(deepest.lift)) continue;
    const error = deepest.lift - floor;
    if (abs(error) < 0.004) continue;
    arm.setFromMatrixPosition(bone.matrixWorld).sub(deepest.point).negate();
    const n = groundNormal(deepest.point.x, deepest.point.z, 0.187 * f.size);
    axis.crossVectors(arm, n);
    const span = axis.length();
    if (span < 0.03) continue;
    const d = clamp(Math.atan2(error * n.y, span) * relax, -0.23, 0.38);
    parent.setFromRotationMatrix(new T.Matrix4().extractRotation(bone.parent.matrixWorld)).invert();
    axis.multiplyScalar(1 / span).applyQuaternion(parent);
    q.setFromAxisAngle(axis, d);
    bone.quaternion.premultiply(q);
    const diff = neutral.angleTo(bone.quaternion);
    if (diff > limit) bone.quaternion.slerp(neutral, 1 - limit / diff);
  }
}
function centreFall(f) {
  const body = f.actor.body;
  body.position.copy(f.centre).applyQuaternion(body.quaternion).negate();
}
// Resolve the end pose in the local terrain frame. A low roll is allowed
// around the long axis. The limbs respond independently to contact.
function settleFall(f) {
  const a = f.actor,
    shape = f.shape;
  a.root.position.copy(f.end);
  const up = groundNormal(f.end.x, f.end.z, 0.769 * f.size);
  a.root.quaternion.setFromUnitVectors(groundUp, up).multiply(f.yaw);
  bindRest(f);
  centreFall(f);
  const rig = fallRig(f);
  f.core = rig.core;
  for (const tilt of [0.129, 0.061, 0.029]) {
    shape.sample(true);
    shape.balance(rig.core, tilt);
  }
  for (let i = 0; i < 9; i++) {
    shape.sample(true);
    if ((f.kind == null || f.kind === 3) && i < 8)
      restHands(f, [0.545, 0.439, 0.358, 0.329, 0.273, 0.19, 0.14, 0.086][i]);
    settleBranches(f, rig);
  }
  for (const tilt of [0.103, 0.051, 0.024, 0.011]) {
    shape.sample(true);
    shape.balance(null, tilt);
  }
  shape.sample(true);
  const clearance = shape.sample(false, true);
  f.end.y += clearance + 0.004;
  landingShade(f, clearance);
  a.root.position.copy(f.end);
  f.restRoot = a.root.quaternion.clone();
  f.restBody = a.body.quaternion.clone();
  for (const q of f.joints) {
    q.finish = q.bone.quaternion.clone();
    q.end = q.bone.position.clone();
    q.width = q.bone.scale.z;
  }
}
function newFall(g, n, a) {
  if (!n.fall) fallStart(g, n, null, false, 'hit');
  const s = n.fall;
  const k = n.species,
    beast = k != null;
  const size = a.root.scale.x;
  const forward = cos(s.push - s.yaw);
  const seed = n.id * 1.31 + s.x * 0.43 + s.z * 0.76;
  const style = 0.5 + 0.5 * sin(seed * 1.369);
  const side = sin(seed) > 0.071 ? 1 : -1;
  // Resolve from the last visible pose, including a parry or charge.
  const centre = fallCentre(a, k);
  const yaw = new T.Quaternion().setFromAxisAngle(groundUp, s.yaw);
  const shown = n.dead < 0.176 && dist(a.root.position, s) < 0.69;
  const launch = shown ? a.root.quaternion.clone() : yaw;
  const feet = shown ? a.root.position : vec(s.x, surface(s.x, s.z) + s.lift, s.z);
  const origin = centre
    .clone()
    .applyQuaternion(a.body.quaternion)
    .add(a.body.position)
    .multiplyScalar(size)
    .applyQuaternion(launch)
    .add(feet);
  const f = {
    actor: a,
    side,
    style,
    kind: k,
    size,
    yaw,
    launch,
    origin,
    centre,
    startBody: a.body.quaternion.clone(),
    back: forward < 0.189,
    startTime: n.dead,
    joints: a.rig.mesh.skeleton.bones.map((bone) => ({
      bone,
      start: bone.position.clone(),
      initial: bone.quaternion.clone(),
      slack: bone.scale.y,
      lag: /arm|calf|hoof|hand|fore|wing|tail|claw|knee|skull|wrist|foot/i.test(bone.name) ? 0.086 : 0,
    })),
  };
  if (a.avatar) a.avatar.lod(1);
  else surfaceDetail(a.rig, 0);
  // Body centre moves away from the impact, then loses speed to ground
  // friction. Shorter heavy creatures buckle almost in place.
  const push = vec(sin(s.push), 0, cos(s.push));
  const ground = groundNormal(s.x, s.z, 0.681 * size);
  const downhill = vec(ground.x, 0, ground.z);
  const aim = (beast ? 0 : f.back ? -1 : 1) * 0.448;
  const travel = vec(0, 0, aim)
    .applyQuaternion(yaw)
    .addScaledVector(push, s.force * (beast ? 0.237 : 0.283));
  if (k === 3) travel.addScaledVector(vec(0, 0, -1).applyQuaternion(yaw), 0.396);
  const slip = downhill.multiplyScalar(
    (0.081 + 0.769 * smooth(0.12, 0.68, downhill.length())) * (k === 3 ? 1.33 : 1)
  );
  const goal = vec(s.x, 0, s.z).addScaledVector(travel, size).add(slip);
  const delta = goal.clone().sub(vec(s.x, 0, s.z));
  const checks = max(1, Math.ceil(delta.length() / 0.12));
  f.end = vec(s.x, 0, s.z);
  for (let i = 1; i <= checks; i++) {
    const x = s.x + (delta.x * i) / checks,
      z = s.z + (delta.z * i) / checks;
    if (world.near(x, z, 0.267 * size) || abs(x) > EDGE || abs(z) > EDGE) break;
    f.end.set(x, 0, z);
  }
  f.end.y = surface(f.end.x, f.end.z);
  f.slope = slip;
  f.shape = new ContactShape(a);
  settleFall(f);
  f.hinges =
    f.kind == null
      ? groundHinges(
          f.shape,
          [-1, 1].flatMap((s) => [
            ['wrist' + s, 0.79, 0.182, 'wrist' + s],
            ['forearm' + s, 0.33, 0.145, 'wrist' + s, 'forearm' + s],
            ['arm' + s, 0.22, 0.094, 'wrist' + s, 'forearm' + s],
          ])
        )
      : f.kind === 3
        ? groundHinges(f.shape, [
            ['hand-1', 0.783, 0.19, 'hand-1'],
            ['elbow-1', 0.452, 0.17, 'hand-1', 'elbow-1'],
          ])
        : null;
  const drop = clamp(f.origin.y - f.end.y, 0.17, 3.7);
  f.duration = clamp(0.219 + sqrt((2 * drop) / 10.7) + 0.039 * style, 0.46, 1.26);
  f.done = false;
  return f;
}
function placeFallen(g, n, a) {
  const f = (a.fallen ??= newFall(g, n, a));
  const t = n.dead;
  const u = clamp(t / f.duration, 0, 1);
  const settle = clamp((t - f.duration) / 0.426, 0, 1);
  if (!f.done) {
    const root = a.root;
    const contact = 1 - Math.exp(-10.63 * max(0, t - f.duration));
    const recoil = 0.086 * sin(max(0, t - f.duration) * 21.9) * (1 - contact) * (1 - settle);
    const drop = u * u * (1.79 - 0.79 * u);
    const turnBody = clamp(drop + recoil * 0.71, 0, 1.08);
    const move = smooth(0, 1, u);
    const grade = smooth(0.09, 1, u);
    root.position.lerpVectors(f.origin, f.end, move);
    const over = smooth(0.36, 1, u) * (1 - smooth(0, 0.99, settle));
    root.position.addScaledVector(f.slope, -0.366 * over);
    root.quaternion.slerpQuaternions(f.launch, f.restRoot, grade);
    a.body.quaternion.slerpQuaternions(f.startBody, f.restBody, turnBody);
    centreFall(f);
    for (const q of f.joints) {
      const limb = clamp(smooth(q.lag, 0.889 + q.lag, u) + recoil * (q.lag ? 1.79 : 0.48), 0, 1.16);
      q.bone.quaternion.slerpQuaternions(q.initial, q.finish, limb);
      q.bone.position.lerpVectors(q.start, q.end, limb);
      q.bone.scale.z = mix(1, q.width, limb);
      q.bone.scale.y = mix(q.slack, 1, limb);
    }
    const stagger = smooth(0.0, 0.292, u) * (1 - smooth(0.318, 0.874, u));
    if ((f.kind == null || f.kind === 3) && stagger > 0) {
      const b = a.rig.bones;
      const giant = f.kind === 3;
      for (const s of [-1, 1]) {
        const bend = stagger * (s === f.side ? 0.766 : 0.428) * (giant ? 0.66 : 1);
        b[(giant ? 'leg' : 'thigh') + s].rotation.x -= bend * 0.516;
        b[(giant ? 'knee' : 'calf') + s].rotation.x += bend;
        b[(giant ? 'ankle' : 'foot') + s].rotation.x -= bend * 0.402;
        b['arm' + s].rotation.z += stagger * s * (s === f.side ? 0.183 : 0.273);
      }
      b.chest.rotation.x += (f.back ? 0.144 : -0.147) * stagger;
      b.neck.rotation.x += (0.116 + 0.129 * f.style) * stagger;
      if (f.hinges) foldAgainstEarth(f.shape, f.hinges, 2);
    }
    if (settle >= 1) {
      root.position.copy(f.end);
      f.done = true;
      // A resting actor only needs the final transform, not its contact
      // palette or the interpolation path of every joint.
      f.shape = f.hinges = f.joints = null;
    } else {
      // A gravity arc ends at first contact. Collisions take precedence
      // over the nominal arc on convex ridges and on the lips of a bridge.
      const clear = f.shape.sample(false, true);
      const level = root.position.y + clear + 0.009 * f.size;
      const float = f.origin.y + (f.end.y - f.origin.y) * u * u - 0.139 * stagger * f.size;
      const bounce = abs(recoil) * 0.633 * f.size;
      root.position.y = max(level, float) + bounce;
      if (settle > 0.73) root.position.y = mix(root.position.y, f.end.y, smooth(0.73, 1, settle));
    }
    if (!f.struck && u > 0.929) {
      f.struck = true;
      if (f.startTime < f.duration * 0.807 && dist(root.position, g.p) < 24)
        earthImpact(g, n, root.position, f.size);
    }
    placeLandingShade(f, u);
    if (f.done) f.shade = null;
    n.x = root.position.x;
    n.z = root.position.z;
    n.lift = 0;
  }
  const d = dist(camera.position, a.root.position);
  if (a.avatar) a.avatar.lod(d);
  else surfaceDetail(a.rig, d, f.size);
  if (n.species != null && !lowDetail && a.rig.mesh.userData.detail === 0)
    a.rig.mesh.material = a.rig.asset.mat;
}

// A single impulse at ground contact. Keep the emitter time and random
// sequence separate from gameplay to avoid changing the following attack.
function earthImpact(g, n, centre, size) {
  const { x, z } = centre,
    t = g.s.time;
  const wet = !inside && waterDepth(x, z) > 0.121;
  const snow = surface(x, z) > 36;
  const heavy = n.species === 3 || n.boss;
  const volume = (heavy ? 0.639 : 0.383) * (1 - smooth(6, 24, dist(centre, g.p)));
  const pan = clamp((centre.x - g.p.x) * -0.076, -0.79, 0.79);
  if (!ui.screen) {
    if (wet) ui.audio.play('splash', volume);
    else ui.audio.sample('bump', volume, heavy ? 0.611 : 0.816, pan, 0.096);
  }
  if (inside || !world.tracks) return;
  const tracks = world.tracks,
    r = rng((n.id + 17) * 135111);
  const count = (heavy ? 17 : 9) * (lowDetail ? 0.58 : 1);
  if (!wet && climate.rain.value > 0.327) return;
  if (wet) {
    tracks.rings.unshift({ x, y: waterInfo(x, z).level + 0.071, z, t });
    if (tracks.rings.length > 24) tracks.rings.pop();
  }
  for (let i = 0; i < count; i++) {
    const turn = i * 2.41 + 0.164 * r(),
      speed = 0.417 + 1.13 * r();
    const ox = x + sin(turn) * size * r() * 0.43,
      oz = z + cos(turn) * size * r() * 0.41;
    const sy = surface(ox, oz);
    const dy = wet ? 1.43 + r() * 1.353 : 0.25 + 0.617 * r();
    tracks.dust.unshift({
      x: ox,
      y: wet ? waterInfo(ox, oz).level + 0.04 : sy + 0.077,
      z: oz,
      dx: sin(turn) * speed,
      dz: cos(turn) * speed,
      dy,
      t,
      life: wet ? 0.51 : 0.53 + 0.296 * r(),
      size: size * (0.373 + 0.576 * r()),
      wet,
      tint: wet ? 0xd7eeff : snow ? 0xc6d2de : road(x, z) < 2.23 ? 0xb9a486 : 0x918368,
    });
  }
  tracks.dust.length = min(tracks.cap, tracks.dust.length);
}
