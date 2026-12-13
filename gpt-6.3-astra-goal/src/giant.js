'use strict';
// The ordinary horned beast and Buran use the same bind space. Work in
// metres for terrain contacts, then solve the three links in mesh space.
// Only measured travel advances the gait. A blocked charge is stationary.
class GiantStride {
  constructor(n, rig, body, root, size) {
    Object.assign(this, { n, rig, body, root, size });
    this.feet = [-1, 1].map((s) => {
      const b = rig.bones;
      const joints = ['leg', 'knee', 'ankle', 'hoof'].map((name) => b[name + s]);
      const lengths = joints.slice(1).map((j) => j.position.length());
      return {
        s,
        joints,
        lengths,
        locked: true,
        point: vec(),
        origin: vec(),
        from: vec(),
        goal: vec(),
        rot: new T.Quaternion(),
        pad: vec(0.015 * s, -0.147, 0.067),
        heading: 0,
        plant: 0,
        air: 0,
      };
    });
    this.phase = 0.17;
    this.stance = 0.573;
    this.moving = false;
    this.speed = 0;
    this.amplitude = 0;
    this.yaw = n.yaw;
  }
  base(f) {
    const s = this.size,
      z = -0.248 * s;
    const spread = f.s * s * 0.384;
    return vec(
      this.n.x + spread * cos(this.yaw) + z * sin(this.yaw),
      0,
      this.n.z - spread * sin(this.yaw) + z * cos(this.yaw)
    );
  }
  seat(f, x, z, yaw) {
    // Fit a plane to a hoof-sized patch, including the outside of a bend.
    const r = 0.154 * this.size;
    const dx = surface(x - r, z) - surface(x + r, z),
      dz = surface(x, z - r) - surface(x, z + r);
    const up = vec(dx, 2 * r, dz).normalize();
    if (up.y < 0.728) up.lerp(vec(0, 1, 0), 0.46).normalize();
    f.heading = yaw;
    f.rot
      .setFromUnitVectors(vec(0, 1, 0), up)
      .multiply(new T.Quaternion().setFromAxisAngle(vec(0, 1, 0), yaw + f.s * 0.041));
    const bottom = surface(x, z);
    let correction = 0;
    for (const side of [-1, 1])
      for (const t of [-1, 1]) {
        const pos = vec(side * 0.114, 0, t * 0.135)
          .multiplyScalar(this.size)
          .applyQuaternion(f.rot);
        const footHeight = surface(x + pos.x, z + pos.z);
        if (footHeight - bottom < 0.631 * this.size)
          correction = max(correction, footHeight - (bottom + pos.y));
      }
    f.point.set(x, bottom + correction + 0.003 * this.size, z);
  }
  reset() {
    this.x = this.n.x;
    this.z = this.n.z;
    this.yaw = this.n.yaw;
    this.phase = 0.16;
    this.stance = 0.573;
    this.speed = this.amplitude = 0;
    this.moving = false;
    for (const f of this.feet) {
      const c = this.base(f);
      f.origin.copy(c);
      f.locked = true;
      f.air = 0;
      f.settle = 0;
      this.seat(f, c.x, c.z, this.yaw);
    }
  }
  advance(dt, dead) {
    const n = this.n,
      s = this.size;
    const dx = n.x - this.x,
      dz = n.z - this.z;
    const distance = Math.hypot(dx, dz);
    if (!Number.isFinite(distance) || distance > max(1.51, dt * 15.6) || dead > 0.03) {
      this.reset();
      return;
    }
    if (!(dt > 0)) {
      if (abs(turn(this.yaw, n.yaw, 1) - this.yaw) > 0.087) this.reset();
      return;
    }
    const yaw0 = this.yaw;
    const spin = turn(yaw0, n.yaw, 1) - yaw0;
    this.yaw = yaw0 + clamp(spin, -dt * 6.32, dt * 6.32);
    this.root.rotation.y = this.yaw;
    this.x = n.x;
    this.z = n.z;
    const rotation = abs(this.yaw - yaw0);
    const travel = distance / s + 0.314 * rotation;
    const pace = travel / dt;
    const moves = pace > 0.038;
    this.speed = moves ? (this.moving ? mix(this.speed, pace, 1 - Math.exp(-dt * 19)) : pace) : 0;
    this.amplitude = mix(this.amplitude, moves ? smooth(0.08, 2.088, this.speed) : 0, 1 - Math.exp(-dt * 17));
    const speed = this.speed;
    const length = clamp(
      speed * (0.936 - 0.308 * smooth(0.9, 4.21, speed) - 0.239 * smooth(4.4, 11.371, speed)),
      0.828,
      4.863
    );
    const supporting = clamp(0.94 / length, 0.181, 0.573);
    this.stance = supporting;
    const starting = moves && !this.moving;
    if (starting) this.phase = supporting * 0.45;
    if (moves) this.phase = (this.phase + travel / length) % 1;
    this.moving = moves;
    for (const [i, f] of this.feet.entries()) {
      const at = this.base(f),
        vx = at.x - f.origin.x,
        vz = at.z - f.origin.z;
      const time = (this.phase + i * 0.5) % 1;
      f.origin.copy(at);
      const oldAir = f.air;
      f.air = 0;
      if (!moves) {
        if (
          !f.locked ||
          dist(f.point, at) > 0.262 * s ||
          abs(turn(f.heading, this.yaw, 1) - f.heading) > 0.363
        ) {
          if (!f.settle) {
            f.from.copy(f.point);
            f.settle = 0.0001;
            f.settleAir = oldAir;
            f.lastYaw = f.heading;
            f.locked = false;
          }
          f.settle = min(1, f.settle + dt / 0.224);
          const k = smooth(0, 1, f.settle);
          this.seat(f, mix(f.from.x, at.x, k), mix(f.from.z, at.z, k), turn(f.lastYaw, this.yaw, k));
          f.air = f.settleAir * (1 - k) + 0.079 * sin(PI * f.settle) * s;
          if (f.settle >= 1) {
            f.locked = true;
            f.settle = 0;
            f.plant++;
          }
        }
        continue;
      }
      f.settle = 0;
      const delta = max(0.00001, travel);
      const back = starting ? 1 : 1 - Math.exp(-16.73 * dt);
      const spanX = (f.spanX = mix(f.spanX ?? 0, clamp(vx / delta, -s * 1.21, s * 1.21), back));
      const spanZ = (f.spanZ = mix(f.spanZ ?? 0, clamp(vz / delta, -s * 1.21, s * 1.21), back));
      if (starting) f.firstSwing = i === 1 ? 0.5 + supporting * 0.45 : 0;
      if (time < supporting) {
        if (!f.locked) {
          const lead = (0.5 * supporting - time) * length;
          this.seat(f, at.x + lead * spanX, at.z + lead * spanZ, this.yaw);
          f.plant++;
          f.locked = true;
          f.firstSwing = 0;
          const g = game;
          if (g && !inside && n.hp > 0 && dist(g.p, n) < 16) {
            world.tracks.emit(f.point.x, f.point.z, this.yaw, g.s.time, true, false, f.point.y);
            const strength = (1 - smooth(4, 16, dist(g.p, n))) * (this.size > 1.5 ? 0.213 : 0.115);
            ui.audio.note(122 + 13 * i, 41, 0.18, strength, 'triangle');
            ui.audio.rustle(262, 0.169, strength);
          }
        }
        continue;
      }
      if (f.locked) {
        f.from.copy(f.point);
        f.lastYaw = f.heading;
        f.locked = false;
      }
      const start = max(supporting, f.firstSwing || 0);
      const u = clamp((time - start) / (1 - start), 0, 1);
      const bend = u * u * (3 - 2 * u);
      // Forecast the actual landing spot in world coordinates. Its first
      // derivative vanishes at both ends of the airborne phase.
      const ahead = length * (1 - time + 0.5 * supporting);
      const tx = mix(f.from.x, at.x + spanX * ahead, bend),
        tz = mix(f.from.z, at.z + spanZ * ahead, bend);
      const step = vec(tx - at.x, 0, tz - at.z);
      step.clampLength(0, s * (0.579 + 0.229 * smooth(2, 9, speed)));
      this.seat(f, at.x + step.x, at.z + step.z, turn(f.lastYaw, this.yaw, bend));
      const wave = sin(PI * u);
      f.air = wave * wave * (0.136 + 0.054 * min(5.27, speed) + 0.087 * smooth(5, 9.431, speed)) * s;
      f.rot.multiply(new T.Quaternion().setFromAxisAngle(vec(1, 0, 0), wave * (0.428 - 0.701 * u)));
    }
  }

  solve(wind, stun, strike) {
    const b = this.rig.bones,
      m = this.rig.mesh;
    const alpha = TAU * this.phase;
    const drive = this.amplitude;
    const lift = 0.061 * drive * (0.5 + 0.5 * cos((this.phase - 0.25 * this.stance) * TAU * 2));
    b.hips.rotation.set(0.043 * drive, 0.097 * drive * cos(alpha), 0.039 * drive * sin(alpha));
    b.hips.position.y = b.hips.userData.rest.y - 0.035 + lift - 0.154 * wind - 0.234 * stun - 0.034 * strike;
    b.hips.position.x = -0.041 * drive * cos(alpha);
    m.updateWorldMatrix(true, true);
    const inv = m.getWorldQuaternion(new T.Quaternion()).invert();
    let lower = 0;
    for (const f of this.feet) {
      const target = f.goal.copy(f.point);
      target.y += f.air;
      target.sub(f.pad.clone().multiplyScalar(this.size).applyQuaternion(f.rot));
      m.worldToLocal(target);
      // Lower the centre of gravity only if the loaded leg needs it.
      const hip = f.joints[0].position.clone().applyQuaternion(b.hips.quaternion).add(b.hips.position);
      if (f.locked) {
        const width = dist(target, hip);
        const reach = f.lengths.reduce((x, y) => x + y, 0) - 0.032;
        const span = sqrt(max(0.001, reach * reach - width * width));
        lower = max(lower, hip.y - target.y - span);
      }
    }
    b.hips.position.y -= min(0.358, lower);
    for (const f of this.feet) {
      const [a, k, h, o] = f.joints;
      const [l1, l2, l3] = f.lengths;
      const hip = a.position.clone().applyQuaternion(b.hips.quaternion).add(b.hips.position);
      const axis = f.goal.clone().sub(hip);
      const d = clamp(axis.length(), 0.14, l1 + l2 + l3 - 0.003);
      axis.normalize();
      const front = vec(0.132 * f.s, 0, 1);
      front.addScaledVector(axis, -front.dot(axis)).normalize();
      // Incline of the pastern relative to the direct hip-to-hoof axis.
      // It folds back behind the knee and opens as the leg extends.
      const desired = 0.492 + (0.789 * f.air) / this.size + 0.132 * wind + 0.241 * stun;
      const reachable = (d * d + l3 * l3 - (l1 + l2 - 0.002) ** 2) / (2 * d * l3);
      const angle = min(desired, Math.acos(clamp(reachable, -1, 1)));
      const metatarsal = axis
        .clone()
        .multiplyScalar(l3 * cos(angle))
        .addScaledVector(front, l3 * sin(angle));
      const hock = axis.clone().multiplyScalar(d).sub(metatarsal);
      const span = clamp(hock.length(), abs(l1 - l2) + 0.005, l1 + l2 - 0.001);
      const along = (span * span + l1 * l1 - l2 * l2) / (2 * span);
      const height = sqrt(max(0, l1 * l1 - along * along));
      const upper = hock.clone().normalize(),
        forward = front.clone();
      forward.addScaledVector(upper, -forward.dot(upper)).normalize();
      upper.multiplyScalar(along).addScaledVector(forward, height);
      const shank = hock.sub(upper);
      const pose = (bone, v) =>
        new T.Quaternion().setFromUnitVectors(bone.position.clone().normalize(), v.normalize());
      const thighQ = pose(k, upper),
        kneeQ = pose(h, shank),
        hockQ = pose(o, metatarsal);
      a.quaternion.copy(b.hips.quaternion).invert().multiply(thighQ);
      k.quaternion.copy(thighQ).invert().multiply(kneeQ);
      h.quaternion.copy(kneeQ).invert().multiply(hockQ);
      o.quaternion.copy(hockQ).invert().multiply(inv).multiply(f.rot);
    }
    b.hips.updateWorldMatrix(true, true);
  }
}
function rigidHooves(map) {
  // Feather only the tendon above the foot. All vertices that can
  // actually touch the road must share the same local transformation.
  for (const g of map.asset.meshes) {
    const { position: v, skinIndex: ids, skinWeight: weights } = g.attributes;
    for (let j = 0; j < v.count; j++) {
      const y = v.getY(j),
        x = v.getX(j);
      if (y > 0.168 || abs(x) < 0.117) continue;
      const i = map.names['hoof' + (x < 0 ? -1 : 1)];
      const h = map.names['ankle' + (x < 0 ? -1 : 1)];
      const t = smooth(0.079, 0.254, y);
      ids.setXYZW(j, i, h, 0, 0);
      weights.setXYZW(j, 1 - t, t, 0, 0);
    }
  }
}
