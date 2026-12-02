'use strict';

// The scaleless camera arm is photographed closer to the lens. Scaling *both*
// the hilt and the blade by this factor preserves the projection of every point.
const swordViewScale = 0.78;
function swordMotionPhase(stroke, phase) {
  const hit = stroke?.impact;
  if (!hit || phase <= hit.phase) return phase;
  const wall = hit.kind === 'solid' || hit.kind === 'guard';
  const u = (phase - hit.phase) / (1 - hit.phase);
  // A hard stop travels back through wrist and elbow to the ready pose.
  // Soft contacts retain most of their follow-through.
  if (wall) {
    const recoil = 0.12 * (1 - Math.exp(-21 * u)) * Math.exp(-4 * u) * (1 - u);
    return Math.max(0, hit.phase * (1 - THREE.MathUtils.smootherstep(u, 0, 0.94)) - recoil);
  }
  const loss = hit.kind === 'freight' ? 1.85 : 1.1;
  return Math.max(0, phase - (1 - hit.phase) * loss * u * Math.exp(-5.9 * u) * (1 - u));
}
function newSwordPose() {
  return {
    goal: new THREE.Vector3(),
    elbow: new THREE.Vector3(),
    a: new THREE.Quaternion(),
    b: new THREE.Quaternion(),
    direction: new THREE.Vector3(),
    lane: new THREE.Vector3(),
    turn: new THREE.Quaternion(),
  };
}
function sampleSwordPose(name, phase, hand, view) {
  const clip = swordSample(name),
    values = clip.view;
  const frame = phase * (clip.frames - 1),
    i = Math.floor(frame),
    j = Math.min(i + 1, clip.frames - 1);
  const f = frame - i,
    mix = THREE.MathUtils.lerp;
  const at = (k) => mix(values[i * 10 + k], values[j * 10 + k], f);
  const offset = phase - clip.contact,
    heavy = name === 'heavy',
    side = name === 'returnCut' ? -1 : 1;
  // The capture's frame is the performer's shoulder. Bring the shortened camera
  // rig and recorded prop into the same forward-playing space used by the game.
  const crossing =
    THREE.MathUtils.smootherstep(offset, -0.18, -0.022) *
    (1 - THREE.MathUtils.smootherstep(offset, 0.08, 0.23));
  view.goal.set(
    hand * mix(0.185 - 0.63 * at(0), 0.116 - offset * side * 0.8, crossing),
    mix(-0.205 + 0.73 * at(1), heavy ? -0.215 - offset * 0.75 : -0.205 - offset * 0.32, crossing),
    Math.min(-0.43, mix(-0.405 - 0.48 * at(2), heavy ? -0.608 : side < 0 ? -0.451 : -0.592, crossing)),
  );
  view.a.fromArray(values, i * 10 + 6).normalize();
  view.b.fromArray(values, j * 10 + 6).normalize();
  view.a.slerp(view.b, f);
  view.a.y *= hand;
  view.a.z *= hand;
  view.direction.set(0, 1, 0).applyQuaternion(view.a);
  view.lane
    .set(
      hand * (-0.12 - side * offset * (heavy ? 2.35 : 7.1)),
      heavy ? 0.015 - 6.0 * offset : 0.018 - side * 0.95 * offset,
      -1,
    )
    .normalize();
  view.b.copy(view.a);
  view.turn.setFromUnitVectors(view.direction, view.lane);
  view.b.premultiply(view.turn);
  view.a.slerp(view.b, crossing);
  view.elbow.set(-at(3), at(4), -at(5)).normalize();
  return view;
}
function swordBearingPose(actor, stroke, phase, strength = 1) {
  if (!stroke || !actor.userData.skeleton) return;
  const u = actor.userData,
    joints = (u.swordSupport ||= ['pelvis', 'thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r'].map(
      (k) => u.skeleton.getBoneByName(k),
    ));
  const p = swordMotionPhase(stroke, phase),
    weight = swordWeight(p) * strength;
  const forward = Math.exp(-(((p - stroke.contact - 0.025) / 0.21) ** 2)) * weight;
  const coil = Math.exp(-(((p - stroke.contact + 0.21) / 0.15) ** 2)) * weight;
  const load = (stroke.heavy ? 1.15 : 0.72) * (forward - 0.62 * coil);
  const side = (stroke.name === 'returnCut' ? -1 : 1) * (stroke.owner?.arm === 'lost' ? -1 : 1);
  const restore = (u.heroBladePose ||= []);
  for (let i = 0; i < joints.length; i++) {
    const bone = joints[i];
    if (!bone) continue;
    restore.push([bone, bone.quaternion.clone()]);
    if (!i) {
      bone.rotateY(0.17 * side * load);
      bone.rotateZ(-0.035 * side * load);
    } else {
      const bend = i === 1 || i === 4 ? -0.15 : i === 2 || i === 5 ? 0.23 : -0.08;
      bone.rotateX(bend * (i < 4 ? forward + 0.18 * coil : coil + 0.25 * forward));
    }
  }
}
function swordFloor(g, x, z) {
  return g.dungeon ? 0 : g.march ? marchFloor(x, z) : walkingSurface(x, z);
}
function swordOrigin(g, out) {
  const p = g.march || (g.dungeon ? dungeonPlayer() : g);
  return out.set(
    p.x,
    swordFloor(g, p.x, p.z) + (g.air || 0) + (g.leg === 'lost' ? 0.78 : g.leg === 'chair' ? 1.32 : 1.71),
    p.z,
  );
}
function swordEdge(g, stroke, p, trace) {
  const local = sampleSwordPose(stroke.name, p, g.arm === 'lost' ? -1 : 1, trace.pose);
  swordOrigin(g, trace.eye);
  trace.camera.setFromEuler(trace.angles.set(g.pitch, g.yaw, 0, 'YXZ'));
  trace.hilt
    .copy(local.goal)
    .multiplyScalar(1 / swordViewScale)
    .applyQuaternion(trace.camera)
    .add(trace.eye);
  trace.axis.set(0, 1, 0).applyQuaternion(local.a).applyQuaternion(trace.camera);
  trace.tip.copy(trace.hilt).addScaledVector(trace.axis, 1.09);
  return trace;
}
function swordTrace() {
  return {
    pose: newSwordPose(),
    eye: new THREE.Vector3(),
    hilt: new THREE.Vector3(),
    axis: new THREE.Vector3(),
    tip: new THREE.Vector3(),
    point: new THREE.Vector3(),
    camera: new THREE.Quaternion(),
    angles: new THREE.Euler(),
  };
}
function swordSolid(g, p) {
  const floor = swordFloor(g, p.x, p.z);
  if (p.y < floor + 0.025) return true;
  if (g.dungeon) return !dungeonFree(p.x, p.z, 0.032);
  if (g.march) {
    return (
      (p.y < floor + 3 &&
        marchSolids.some(([x, z, w, d]) => Math.abs(x - p.x) < w + 0.033 && Math.abs(z - p.z) < d + 0.033)) ||
      (p.y < floor + 6 && marchVegetationAt(p.x, p.z, 0.033)) ||
      (p.y < floor + 1.35 && farlandRailAt(p.x, p.z, 0.033))
    );
  }
  return p.y < floor + 4.15 && !world.free(p.x, p.z, 0.033);
}
function swordNearActors(g, eye) {
  const list = g.dungeon ? dungeonState().foes : g.march ? marchFauna(g) : g.actors;
  const bodies = [];
  for (const a of list) {
    if (
      a.hp <= 0 ||
      (!g.dungeon && !g.march && !relayCanChallenge(a) && !['hostile', 'escort', 'resident'].includes(a.team))
    )
      continue;
    const x = g.dungeon || g.march ? a.x : nearest(a.x, eye.x);
    const z = g.dungeon || g.march ? a.z : nearest(a.z, eye.z);
    if (Math.hypot(x - eye.x, z - eye.z) > 3.8) continue;
    const base = swordFloor(g, a.x, a.z);
    const radius = g.dungeon ? bestiary[a.kind].radius : g.march ? 0.59 : 0.38;
    const top = g.dungeon ? bestiary[a.kind].top : g.march ? 1.54 : 1.88;
    bodies.push({ a, x, z, base, radius, top });
  }
  return bodies;
}
function swordTouch(g, stroke, phase) {
  const trace = swordEdge(g, stroke, phase, stroke.trace),
    p = trace.point;
  const bodies = swordNearActors(g, trace.eye);
  const road = !g.dungeon && !g.march;
  // Probe the short segment between shoulder and hilt too: a wall close to the
  // face must intercept the blade before its near end emerges on the far side.
  for (let i = 1; i <= 5; i++) {
    p.lerpVectors(trace.eye, trace.hilt, i / 5);
    if (swordSolid(g, p)) return { kind: 'solid', phase, point: p.clone() };
  }
  for (let i = 0; i <= 12; i++) {
    p.copy(trace.hilt).addScaledVector(trace.axis, 0.13 + i * 0.08);
    if (swordSolid(g, p)) return { kind: 'solid', phase, point: p.clone() };
    if (road && freight?.owner === g) {
      const cargo = freight.itemAtPoint(p);
      if (cargo) return { kind: 'freight', phase, point: p.clone(), cargo };
    }
    let target = bodies.find(
      (b) =>
        p.y > b.base + 0.04 &&
        p.y < b.base + b.top &&
        (p.x - b.x) ** 2 + (p.z - b.z) ** 2 < (b.radius + 0.055) ** 2,
    )?.a;
    if (!target && road) {
      delete p.dragonZone;
      target = convoyArrowHit(p) || huntArrowHit(p) || dragonArrowHit(p);
      if (target?.kind === 'dragon') target.meleeZone = p.dragonZone;
    }
    if (target) return { kind: 'actor', phase, point: p.clone(), target };
  }
  return null;
}
function advanceSwordGeometry(g, stroke, from, to) {
  const a = stroke.contact - 0.021,
    b = stroke.contact + 0.17;
  const brace = (p) => THREE.MathUtils.smootherstep(p, stroke.contact - 0.27, stroke.contact + 0.025);
  // The small transfer of weight moves the actual player capsule through the
  // existing sliding/collision solver. A chair, a crawl, or a leap has no step.
  const grounded = (g.air || 0) < 0.075 && !['lost', 'chair'].includes(g.leg) && !(g.evade > 0);
  const n = Math.max(1, Math.ceil((to - from) * 96));
  for (let i = 1; i <= n; i++) {
    const prev = from + ((to - from) * (i - 1)) / n,
      p = from + ((to - from) * i) / n;
    if (grounded && !stroke.impact && !keys.has('KeyS') && !keys.has('ArrowDown')) {
      const step = (brace(p) - brace(prev)) * (stroke.heavy ? 0.64 : 0.46);
      if (step > 0) {
        const dx = -Math.sin(g.yaw) * step,
          dz = -Math.cos(g.yaw) * step;
        if (g.march) marchMove(g.march, dx, dz);
        else if (g.dungeon) dungeonMove(g, dx, dz, bodyRadius(g), true);
        else move(g, dx, dz);
      }
    }
    if (!stroke.swished && p >= stroke.contact - 0.115) {
      stroke.swished = true;
      fieldStrike('swish', stroke.heavy ? 0.9 : 0.72, stroke.heavy);
    }
    if (!stroke.pending || p < a || prev > b) continue;
    const hit = swordTouch(g, stroke, Math.min(p, b));
    if (hit) {
      stroke.pending = false;
      stroke.impact = hit;
      if (hit.kind === 'solid') {
        const p = hit.point;
        const groundHit = p.y <= swordFloor(g, p.x, p.z) + .026;
        noiseFoley(groundHit ? .095 : .06, groundHit ? 710 : 1950, stroke.heavy ? .13 : .09);
        if (!groundHit) resonantFoley(164, .085, .065, 92);
        if (!g.dungeon && !g.march) fieldImpact(p.x, p.y, p.z, 'dust');
      } else if (hit.kind === 'freight') freight.strike(g, stroke.heavy, null, hit.cargo, hit.point);
      else if (g.march)
        marchHurt(
          hit.target,
          (stroke.heavy ? 45 : 26) + (g.upgrade || 0) * 4,
          true,
          stroke.heavy ? 'heavy' : 'melee',
        );
      else if (resolveSwordContact(g, stroke.heavy, hit.target, hit.point)) hit.kind = 'guard';
    }
  }
  if (to >= b) stroke.pending = false;
}

// In the shoulder camera the weapon is part of the skinned costume. Recover its
// grip and edge in hand-bone space once, so the same world-space sweep can drive
// the articulated arm without severing the weapon from the fingers.
function swordArmRig(hero) {
  const skeleton = hero.userData.skeleton,
    blade = hero.getObjectByName('blade');
  if (!blade) return null;
  const [upper, lower, wrist] = ['upperarm_r', 'lowerarm_r', 'hand_r'].map((n) => skeleton.getBoneByName(n));
  const v = () => new THREE.Vector3(),
    q = () => new THREE.Quaternion();
  const toBone = skeleton.boneInverses[skeleton.bones.indexOf(wrist)].clone().multiply(blade.bindMatrix);
  const point = (index) =>
    v().fromBufferAttribute(blade.geometry.attributes.position, index).applyMatrix4(toBone);
  const base = point(0).add(point(3)).multiplyScalar(0.5);
  const along = point(20).add(point(23)).multiplyScalar(0.5).sub(base).normalize();
  const grip = base.addScaledVector(along, -0.1);
  return {
    upper,
    lower,
    wrist,
    along,
    grip,
    trace: swordTrace(),
    shoulder: v(),
    elbow: v(),
    palm: v(),
    wristTarget: v(),
    elbowTarget: v(),
    pole: v(),
    dir: v(),
    v: v(),
    w: v(),
    targetQ: q(),
    localQ: q(),
    q: q(),
  };
}
function alignSwordArm(hero, g, stroke, phase) {
  if (!stroke) return;
  const p = swordMotionPhase(stroke, phase),
    offset = p - stroke.contact;
  const weight =
    THREE.MathUtils.smootherstep(offset, -0.2, -0.018) *
    (1 - THREE.MathUtils.smootherstep(offset, 0.1, 0.24));
  if (weight <= 0) return;
  const rig = (hero.userData.swordArm ||= swordArmRig(hero));
  if (!rig) return;
  const edge = swordEdge(g, stroke, p, rig.trace);
  const {
    upper,
    lower,
    wrist,
    shoulder,
    elbow,
    palm,
    dir,
    pole,
    elbowTarget,
    wristTarget,
    v,
    w,
    targetQ,
    localQ,
    q,
  } = rig;
  upper.getWorldPosition(shoulder);
  lower.getWorldPosition(elbow);
  wrist.getWorldPosition(palm);
  wrist.getWorldQuaternion(targetQ);
  v.copy(rig.along).applyQuaternion(targetQ);
  targetQ.premultiply(q.setFromUnitVectors(v, edge.axis));
  wristTarget.copy(rig.grip).applyQuaternion(targetQ).multiplyScalar(-1).add(edge.hilt);
  const a = shoulder.distanceTo(elbow),
    b = elbow.distanceTo(palm);
  const reach = Math.min(a + b - 0.003, Math.max(Math.abs(a - b) + 0.003, wristTarget.distanceTo(shoulder)));
  dir.subVectors(wristTarget, shoulder).normalize();
  pole.subVectors(elbow, shoulder).addScaledVector(dir, -v.subVectors(elbow, shoulder).dot(dir)).normalize();
  const chord = (reach * reach + a * a - b * b) / (2 * reach);
  elbowTarget
    .copy(shoulder)
    .addScaledVector(dir, chord)
    .addScaledVector(pole, Math.sqrt(Math.max(0, a * a - chord * chord)));
  wristTarget.copy(shoulder).addScaledVector(dir, reach);
  const restore = hero.userData.heroBladePose;
  const turn = (bone, end, target) => {
    restore.push([bone, bone.quaternion.clone()]);
    bone.getWorldPosition(v);
    end.getWorldPosition(w);
    w.sub(v).normalize();
    v.subVectors(target, v).normalize();
    q.setFromUnitVectors(w, v);
    bone.getWorldQuaternion(localQ).premultiply(q);
    localQ.premultiply(bone.parent.getWorldQuaternion(q).invert());
    bone.quaternion.slerp(localQ, weight);
  };
  turn(upper, lower, elbowTarget);
  turn(lower, wrist, wristTarget);
  restore.push([wrist, wrist.quaternion.clone()]);
  localQ.copy(targetQ).premultiply(wrist.parent.getWorldQuaternion(q).invert());
  wrist.quaternion.slerp(localQ, weight);
}
