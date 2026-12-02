'use strict';

// Velocity comes from the distance the collision controller actually allowed.
// Keep it transient so a character who loads at a gate cannot inherit an old slide.
const riderStride = new WeakMap();

function advanceFootwork(s, forward, right, targetSpeed, dt) {
  let gait = riderStride.get(s);
  if (!gait || Math.hypot(wrapped(s.x - gait.x), wrapped(s.z - gait.z)) > 1.5) {
    gait = { x: s.x, z: s.z, vx: 0, vz: 0, speed: 0, change: 0, grade: 0, phase: 0, land: 0 };
    riderStride.set(s, gait);
  }
  if (dt <= 0) return gait;
  const saturation = targetSpeed > 5.6 ? countryFront(s).wetness : 0;
  targetSpeed *= 1 - .12 * saturation;
  const axis = Math.hypot(forward, right) || 1;
  const targetX = (targetSpeed * (Math.cos(s.yaw) * right - Math.sin(s.yaw) * forward)) / axis;
  const targetZ = (targetSpeed * (-Math.sin(s.yaw) * right - Math.cos(s.yaw) * forward)) / axis;
  const dx = targetX - gait.vx,
    dz = targetZ - gait.vz;
  const braking = gait.vx * dx + gait.vz * dz < 0;
  const traction = s.air > 0.15 && s.vy !== 0 ? 10 : braking ? 49 : 32;
  const fraction = Math.min(1, (traction * dt) / (Math.hypot(dx, dz) || 1));
  const x = s.x,
    z = s.z;
  const oldSpeed = gait.speed;
  const vx = gait.vx + dx * fraction,
    vz = gait.vz + dz * fraction;
  if (Math.abs(vx) + Math.abs(vz) > 0.005) move(s, vx * dt, vz * dt);
  gait.vx = wrapped(s.x - x) / dt;
  gait.vz = wrapped(s.z - z) / dt;
  gait.speed = Math.hypot(gait.vx, gait.vz);
  gait.change += (clamp((gait.speed - oldSpeed) / dt, -25, 22) - gait.change) * (1 - Math.exp(-dt * 8));
  if (gait.speed > 0.12) {
    gait.bearing = Math.atan2(gait.vx, gait.vz);
    // One sample a little ahead measures the surface the leading foot is approaching.
    const rise =
      walkingSurface(s.x + (gait.vx / gait.speed) * 0.48, s.z + (gait.vz / gait.speed) * 0.48) -
      walkingSurface(s.x, s.z);
    gait.grade += (clamp(rise / 0.48, -0.8, 0.8) - gait.grade) * (1 - Math.exp(-dt * 9));
    const cadence = gait.speed < 2.3 ? 1.1 + 0.52 * gait.speed : 2.02 + 0.17 * gait.speed;
    gait.phase += dt * cadence * Math.PI * 2;
  } else gait.grade *= Math.exp(-dt * 7);
  gait.land *= Math.exp(-dt * 9);
  gait.x = s.x;
  gait.z = s.z;
  return gait;
}

function travelPlaybackRate(actor, state, speed) {
  const style = actor.userData.actorStyle;
  const measured = capturedGaits[style.sex][state].speed * (style.person?.depth || 1);
  return clamp(speed / measured, 0.32, state === 'run' ? 2.25 : 2.1);
}

function footClip(actor, speed, bearing) {
  const run = speed > (actor.userData.state === 'run' ? 2.4 : 2.95);
  const state = speed < 0.19 ? 'idle' : run ? 'run' : 'walk';
  const reverse = Math.cos(angles(bearing - actor.rotation.y)) < -0.48;
  return {
    state,
    rate: state === 'idle' ? 1 : travelPlaybackRate(actor, state, speed) * (reverse ? -1 : 1),
  };
}

// Work in the rig's space. An actor can be taller and narrower than its bind figure.
function placeBoot(actor, thigh, shin, foot, worldGoal, side) {
  const position = bone => actor.worldToLocal(bone.getWorldPosition(new THREE.Vector3()));
  const hip = position(thigh), knee = position(shin), ankle = position(foot);
  const goal = actor.worldToLocal(worldGoal.clone());
  const upperLength = knee.distanceTo(hip), lowerLength = ankle.distanceTo(knee);
  const axis = goal.clone().sub(hip);
  const distance = clamp(axis.length(), Math.abs(upperLength - lowerLength) + .0005, upperLength + lowerLength - .0005);
  axis.normalize();
  const perpendicular = (v, normal) => v.addScaledVector(normal, -v.dot(normal));
  // Preserve the measured knee plane. As the leg straightens it becomes ill-defined;
  // favour a small outward bias on the anatomical side of this hip in that case.
  const oldAxis = ankle.clone().sub(hip).normalize();
  const bend = perpendicular(knee.clone().sub(hip), oldAxis);
  const anatomical = perpendicular(new THREE.Vector3(side * .07, 0, 1), axis).normalize();
  const weight = THREE.MathUtils.smoothstep(bend.length(), .015, .095) * .86;
  const pole = perpendicular(bend, axis).normalize();
  if (pole.dot(anatomical) > .15) anatomical.lerp(pole, weight).normalize();
  const along = (upperLength ** 2 - lowerLength ** 2 + distance ** 2) / (2 * distance);
  const newKnee = hip.clone().addScaledVector(axis, along)
    .addScaledVector(anatomical, Math.sqrt(Math.max(0, upperLength ** 2 - along ** 2)));
  // Preserve the original boot orientation relative to the parent of the entire leg.
  const sole = thigh.quaternion.clone().multiply(shin.quaternion).multiply(foot.quaternion);
  function aim(bone, child, at) {
    const direction = bone.parent.worldToLocal(actor.localToWorld(at.clone())).sub(bone.position).normalize();
    const old = child.position.clone().applyQuaternion(bone.quaternion).normalize();
    bone.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(old, direction));
    bone.updateWorldMatrix(false, true);
  }
  aim(thigh, shin, newKnee);
  aim(shin, foot, goal);
  foot.quaternion.copy(thigh.quaternion.clone().multiply(shin.quaternion).invert().multiply(sole));
}

function restoreTravelPose(u) {
  if (!u.travelPose) return;
  for (let i = u.travelPose.length - 1; i >= 0; i--) {
    const [bone, rotation] = u.travelPose[i];
    bone.quaternion.copy(rotation);
  }
  u.travelPose.length = 0;
}

function rotateTravelJoints(actor, stride, dt, originals) {
  const u = actor.userData;
  if (!u.skeleton) return;
  const pelvis = u.skeleton.getBoneByName('pelvis');
  const chest = u.skeleton.getBoneByName('spine_02');
  const upper = u.skeleton.getBoneByName('spine_03');
  const lean = clamp(stride.change * 0.0055 + stride.grade * 0.15, -0.115, 0.15);
  // Running direction and upper-body aim can differ when carrying a shield.
  let twist = angles((stride.bearing ?? actor.rotation.y) - actor.rotation.y);
  if (Math.abs(twist) > Math.PI * 0.66) twist = angles(twist + Math.PI);
  const target = stride.speed > 0.28 ? clamp(twist, -0.82, 0.82) : 0;
  u.gaitTwist = THREE.MathUtils.damp(u.gaitTwist || 0, target, 11, dt);
  for (const [bone, pitch, yaw] of [
    [pelvis, -lean * 0.29, u.gaitTwist],
    [chest, lean * 0.47, -u.gaitTwist * 0.62],
    [upper, lean * 0.35, -u.gaitTwist * 0.33],
  ]) {
    originals.push([bone, bone.quaternion.clone()]);
    bone.rotateX(pitch);
    bone.rotateY(yaw);
  }
}

function weightBearingPose(actor, stride, dt, t, airborne) {
  const u = actor.userData;
  u.travelPose ||= [];
  rotateTravelJoints(actor, stride, dt, u.travelPose);
  if (airborne) {
    delete u.strideFeet;
    return;
  }
  if (stride.speed > 0.08 || stride.land > 0.004 || u.strideFeet) {
    // Reuse the same loaded-sole constraint as the escorts. The world-space foot
    // stays still for the support phase even when turning on a sloped trail.
    const saved = u.turnBones;
    u.turnBones = u.travelPose;
    plantTravelFeet(actor, t);
    u.turnBones = saved;
  }
}

// A swordsman keeps his chest towards the opponent even when retreating or
// crossing the opponent's line. Measure travel independently of the actor's aim.
function measurePedestrianStride(actor, t) {
  const u = actor.userData;
  const stride = (u.roadStride ||= {
    x: actor.position.x,
    z: actor.position.z,
    at: t,
    bearing: actor.rotation.y,
    grade: 0,
    speed: 0,
    change: 0,
    reverse: false,
  });
  const dt = t - stride.at;
  const dx = wrapped(actor.position.x - stride.x),
    dz = wrapped(actor.position.z - stride.z);
  const length = Math.hypot(dx, dz);
  if (dt > 0 && dt <= 0.2 && length < 2) {
    const speed = length / dt;
    stride.change += (clamp((speed - stride.speed) / dt, -16, 16) - stride.change) * (1 - Math.exp(-7 * dt));
    stride.speed = speed;
    if (length > 0.001) {
      stride.grade +=
        (clamp(
          (walkingSurface(actor.position.x, actor.position.z) - walkingSurface(stride.x, stride.z)) / length,
          -0.72,
          0.72,
        ) -
          stride.grade) *
        (1 - Math.exp(-dt * 9));
      stride.bearing = Math.atan2(dx, dz);
      const alignment = Math.cos(stride.bearing - actor.rotation.y);
      if (alignment < -0.55) stride.reverse = true;
      else if (alignment > -0.2) stride.reverse = false;
    }
  } else if (dt !== 0) {
    stride.speed = stride.change = stride.grade = 0;
    stride.reverse = false;
  }
  stride.x = actor.position.x;
  stride.z = actor.position.z;
  stride.at = t;
  return stride;
}
