'use strict';
// The idle clip is recorded without the steel pauldrons, leather cuffs and
// belt pouches. Keep its weight shifts and wrist motion but leave room for
// the costume. A planted elbow follows the chest, its wrist follows the hip.
function relaxedArms(h, g, dt) {
  const c = h.motion,
    A = h.avatar;
  const free =
    c.state === 'ground' &&
    !g.opening &&
    !g.inspection &&
    !g.travelMove &&
    !g.mount &&
    !g.p.dance &&
    !g.p.swimming &&
    !g.dodge &&
    !g.attackTime &&
    !g.guard &&
    !g.cliff &&
    !h.emote &&
    !g.p.range &&
    !g.seatChange &&
    !g.scree &&
    !g.p.dive &&
    !g.crouching &&
    !chairReady(g) &&
    g.duel.draw < 0.021 &&
    h.hold < 0.055;
  const goal = free
    ? (1 - smooth(0.063, 1.37, c.speed)) *
      (1 - smooth(0.51, 3.02, abs(c.yawRate))) *
      (1 - smooth(0.011, 0.431, c.crouchW || 0))
    : 0;
  let blend = h.relax ?? goal;
  blend = h.relax = mix(blend, goal, 1 - Math.exp(-dt * (goal > blend ? 8.1 : 21)));
  if (blend < 0.002 || (!free && c.state !== 'ground') || h.emote || g.opening || g.duel.draw > 0.08) return;
  const hips = armaturePoint(h, 'hips');
  const chest = armaturePoint(h, 'upperChest');
  for (const side of ['left', 'right']) {
    const s = side === 'left' ? 1 : -1;
    if (s > 0 && g.p.wounds.arm === 1) continue;
    const upper = A.bone(side + 'UpperArm'),
      fore = A.bone(side + 'LowerArm'),
      hand = A.bone(side + 'Hand');
    const target = armaturePoint(h, side + 'Hand'),
      shoulder = armaturePoint(h, side + 'UpperArm');
    const q = hand.getWorldQuaternion(new T.Quaternion());
    const breath = sin(g.s.time * 1.872 + s * 0.696);
    const x = s * (target.x - hips.x);
    target.x = hips.x + s * (0.219 + 0.004 * s + 0.0031 * breath + clamp(x - 0.183, -0.017, 0.026) * 0.47);
    target.z = mix(target.z, shoulder.z + 0.078 + 0.006 * breath, 0.57);
    const reach = fore.position.length() + hand.position.length();
    const bend = reach * (0.959 - 0.0073 * breath - 0.006 * s);
    const lateral = (target.x - shoulder.x) ** 2 + (target.z - shoulder.z) ** 2;
    target.y = shoulder.y - sqrt(max(0.001, bend * bend - lateral));
    const pole = vec(s * (0.512 - 0.041 * breath) + chest.x, -0.266, -0.784).applyQuaternion(
      h.root.quaternion
    );
    RizziRig.twoBoneIK(upper, fore, hand, h.root.localToWorld(target), pole, blend, 0.876);
    RizziRig.setWorldQuaternion(hand, q);
    for (const [n, finger] of h.grip[side]) A.blendBone(n, finger, blend * (0.124 + 0.041 * breath));
  }
}

// The woollen mantle uses a coarse two-dimensional cloth, sampled smoothly
// for rendering. Coordinates live in the actor's yaw frame. Only the top
// seam follows the chest rotation, so gravity stays vertical on a sprint.
const woolX = 8,
  woolY = 12,
  seam = woolX + 1;
function restCloak(h) {
  const g = h.game;
  if (!g) return 0;
  if (g.travelMove?.type === 'sit') {
    const q = g.travelMove.param;
    if (q.phase === 'down') return smooth(0, q.durDown, q.t);
    return q.phase === 'idle' ? 1 : 1 - smooth(0, q.durUp, q.t);
  }
  return chairReady(g) ? 1 : h.mount || 0;
}
function woolBasis(x, n) {
  const j = min(floor(x), n - 1),
    u = x - j,
    sq = u * u,
    cu = sq * u;
  return [
    max(0, j - 1),
    j,
    j + 1,
    min(n, j + 2),
    -0.5 * u + sq - 0.5 * cu,
    1 - 2.5 * sq + 1.5 * cu,
    0.5 * u + 2 * sq - 1.5 * cu,
    -0.5 * sq + 0.5 * cu,
  ];
}
class TravellerCloth {
  constructor(h, cloth, cols, rows) {
    this.cloth = cloth;
    this.cols = cols;
    this.rows = rows;
    this.pins = [];
    this.oldPins = [];
    this.nodes = [];
    this.links = [];
    this.vel = vec();
    this.base = vec();
    this.sampleU = Array.from({ length: cols + 1 }, (_, i) => woolBasis((i * woolX) / cols, woolX));
    this.sampleV = Array.from({ length: rows + 1 }, (_, i) => woolBasis((i * woolY) / rows, woolY));
    this.strip = Array.from({ length: seam }, () => vec());
    this.tmp = vec();
    this.inv = new T.Quaternion();
    for (let j = 0; j <= woolY; j++)
      for (let i = 0; i <= woolX; i++) {
        const u = i / woolX,
          v = j / woolY;
        const a = 2 * u - 1;
        // A bias cut: more material at the trailing hem. The gathers have
        // their own rest curvature and do not run along the weave with time.
        const half = 0.107 + 0.059 * smooth(0, 0.34, v) + 0.057 * v;
        const x = half * a - 0.021 - 0.051 * v;
        const fold = (0.011 + 0.016 * v) * cos(19.11 * u + 0.96 * v + 0.49);
        const y = -0.016 - 0.025 * a * a - 0.753 * v + v * v * (0.041 * a * a + 0.023 * a);
        const z = -0.102 - 0.083 * smooth(0, 0.46, v) + 0.043 * a * a - 0.016 * sin(v * PI) + fold;
        const rest = vec(x, y, z);
        const k = this.nodes.length;
        const node = {
          j,
          i,
          a,
          u,
          v,
          rest,
          pt: rest.clone(),
          last: rest.clone(),
          mass: j ? 1 - 0.237 * v : 0,
        };
        this.nodes.push(node);
        if (!j) {
          this.pins.push(vec());
          this.oldPins.push(vec());
        }
        const add = (other, stiffness) => {
          const b = this.nodes[other],
            sum = b.mass + node.mass;
          if (!sum) return;
          this.links.push({
            a: b.pt,
            b: node.pt,
            lo: (b.mass / sum) * stiffness,
            hi: (node.mass / sum) * stiffness,
            len: rest.distanceTo(b.rest),
          });
        };
        if (j) add(k - seam, 0.979);
        if (i) add(k - 1, 0.923);
        if (i && j) add(k - 1 - seam, 0.462);
        if (i < woolX && j) add(k + 1 - seam, 0.462);
        if (j >= 2) add(k - 2 * seam, 0.441);
        if (i >= 2) add(k - 2, 0.372);
      }
    h.drape = this;
  }
  adjustPose(h, g) {
    const scarf = h.scarf;
    for (let i = 0; i < seam; i++) {
      this.oldPins[i].copy(this.pins[i]);
      this.pins[i].copy(this.nodes[i].rest).applyQuaternion(scarf.quaternion).add(scarf.position);
    }
    this.hip = armaturePoint(h, 'hips');
    this.chest = armaturePoint(h, 'upperChest');
    this.elbows = [armaturePoint(h, 'leftLowerArm'), armaturePoint(h, 'rightLowerArm')];
    this.knees = [armaturePoint(h, 'leftLowerLeg'), armaturePoint(h, 'rightLowerLeg')];
    this.case = h.handProps.scabbard;
    this.line = vec(0, 0, 1).applyQuaternion(h.handProps.axis);
    this.low = 0;
    if (!g.mount && g.p.lift < 0.41) {
      const back = h.root.localToWorld(vec(0, 0, -0.417));
      this.low = clamp(surface(back.x, back.z) - h.root.position.y, -0.21, 0.286) + 0.044;
    }
    this.seated = restCloak(h);
    this.mount = !!g.mount;
  }
  reset(h, g) {
    this.owner = g;
    this.lastTime = g.s.time;
    this.yaw = h.motion.yaw;
    this.base.copy(h.root.position);
    this.vel.set(0, 0, 0);
    for (let i = 0; i < seam; i++) this.oldPins[i].copy(this.pins[i]);
    for (const q of this.nodes) {
      q.pt.copy(q.rest).add(h.scarf.position);
      q.last.copy(q.pt);
    }
    this.solve(1, 7);
    for (const q of this.nodes) q.last.copy(q.pt);
  }
  // Keep the fabric outside the back, arm guards and legs. The baldric
  // holds a diagonal strip against the jacket. Its free corner can swing.
  contact(node) {
    const { pt: q, a, v } = node;
    const hip = this.hip,
      top = this.chest;
    const j = clamp((q.y - hip.y) / max(0.09, top.y - hip.y), 0, 1);
    const x = mix(hip.x, top.x, j),
      z = mix(hip.z, top.z, j);
    const width = abs(q.x - x);
    const above = q.y - hip.y;
    const back =
      z -
      (0.144 + 0.027 * max(0, 1 - abs(above) * 5) - 0.044 * smooth(0.244, 0.413, above)) +
      0.057 * smooth(0.057, 0.202, width);
    const tail = 1 - smooth(-0.196, -0.023, above);
    let limit = back + tail * 0.061;
    if (tail > 0) {
      for (const k of this.knees) {
        const t = clamp(-above / max(0.08, hip.y - k.y), 0, 1);
        const sx = mix(hip.x + Math.sign(k.x - hip.x) * 0.081, k.x, t);
        const dx = sx - q.x;
        if (abs(dx) < 0.103) limit = min(limit, mix(hip.z, k.z, t) - sqrt(0.01061 - dx * dx) - 0.021);
      }
    }
    for (const e of this.elbows) {
      const sx = q.x - e.x,
        sy = q.y - e.y,
        d2 = sx * sx + 0.61 * sy * sy;
      if (d2 < 0.0068) limit = min(limit, e.z - 0.016 - sqrt(0.0068 - d2));
    }
    if (this.seated > 0.005) {
      const edge = this.mount ? 0.37 : 0.29;
      const skirt = smooth(0.343, 0.941, v);
      const swept = hip.z - 0.141 - skirt * edge;
      // Slide the tail behind the log during the descent. A horizontal
      // clamp alone would crumple the entire lower half above the seat.
      limit = mix(limit, min(limit, swept), this.seated);
      const radius = this.mount ? 0.354 : 0.277;
      const dz = max(0, hip.z - q.z - 0.173);
      const shelf = hip.y - 0.067 - radius + sqrt(max(0, radius * radius - dz * dz));
      q.y += max(0, shelf - q.y) * this.seated * 0.747;
    }
    q.z = min(q.z, limit);
    const m = this.case,
      d = this.line;
    const l = (q.x - m.x) * d.x + (q.y - m.y) * d.y;
    const reach = clamp(l / max(0.1, d.x * d.x + d.y * d.y), 0, edgeLength);
    const dx = m.x + d.x * reach - q.x,
      dy = m.y + d.y * reach - q.y;
    const ds = dx * dx + dy * dy;
    if (ds < 0.0064 && above > -0.18 && v < 0.766) {
      const ceiling = min(limit, m.z + d.z * reach + 0.027);
      q.z = mix(q.z, max(q.z, ceiling), (1 - smooth(0.0018, 0.0064, ds)) * (1 - smooth(0.533, 0.766, v)));
    }
    q.y = max(q.y, this.low);
    // A turn cannot pull the whole mantle over one shoulder.
    const pin = this.pins[node.i];
    const ax = pin.x - 0.046 * v;
    const drape = 0.063 + 0.156 * v + 0.103 * abs(a) * v;
    q.x = clamp(q.x, ax - drape, ax + drape);
    // The broad panels can shear but an edge cannot invert across the
    // central fold. A weak transverse bias preserves the cut of the cloth.
    const prev = this.nodes[(node.j - 1) * seam + node.i].pt;
    const mid = this.nodes[node.j * seam + woolX / 2];
    const spread = node.rest.x - mid.rest.x;
    q.x = mix(q.x, mid.pt.x + spread, 0.035);
    if (a > 0) q.x = max(q.x, mid.pt.x + 0.432 * spread);
    if (a < 0) q.x = min(q.x, mid.pt.x + 0.432 * spread);
    q.y = max(this.low, min(q.y, prev.y - 0.009));
  }
  solve(alpha, count) {
    for (let i = 0; i < seam; i++) this.nodes[i].pt.lerpVectors(this.oldPins[i], this.pins[i], alpha);
    for (let pass = 0; pass < count; pass++) {
      // Alternate the sweep to prevent a systematic bias to the right.
      const reverse = pass % 2 === 1;
      for (let i = 0, n = this.links.length; i < n; i++) {
        const e = this.links[reverse ? n - 1 - i : i];
        const a = e.a,
          b = e.b;
        const x = b.x - a.x,
          y = b.y - a.y,
          z = b.z - a.z;
        const f = 1 - e.len / sqrt(x * x + y * y + z * z + 1e-12);
        const da = e.lo * f,
          db = e.hi * f;
        a.x += x * da;
        a.y += y * da;
        a.z += z * da;
        b.x -= x * db;
        b.y -= y * db;
        b.z -= z * db;
      }
      for (let i = seam; i < this.nodes.length; i++) this.contact(this.nodes[i]);
    }
  }

  step(h, g) {
    this.adjustPose(h, g);
    const time = g.s.time,
      now = h.root.position;
    const yaw = h.motion.yaw;
    const dt = time - this.lastTime;
    const angle = turn(this.yaw, yaw, 1) - this.yaw;
    if (this.owner !== g || dt < 0 || dt > 0.147 || this.base.distanceTo(now) > 1.81 || abs(angle) > 1.481) {
      this.reset(h, g);
      this.weave(h);
      return;
    }
    if (dt < 0.00001) {
      this.solve(1, 2);
      this.weave(h);
      return;
    }
    const old = this.vel,
      raw = this.tmp.subVectors(now, this.base).multiplyScalar(1 / dt);
    const s = sin(yaw),
      c = cos(yaw);
    const impulse = raw.sub(old).multiplyScalar(1 - Math.exp(-dt * 14));
    old.add(impulse);
    const ax = clamp((s * impulse.z - c * impulse.x) / dt, -18, 18);
    const az = clamp((-s * impulse.x - c * impulse.z) / dt, -24, 24);
    const ay = clamp(-impulse.y / dt, -18, 14);
    const air = inside ? 0 : g.s.weather.wind;
    const wet = clamp(climate.wet.value + 0.34 * g.s.weather.rain, 0, 1);
    const gust = air * (1.78 + 0.364 * sin(time * 2.36) + 0.38 * sin(time * 1.12 + 0.32));
    const wx = gust * (1 + 0.23 * cos(now.z * 0.13 + time * 3.41)) - old.x;
    const wz = gust * (0.21 + 0.39 * sin(0.69 * time + now.x * 0.17)) - old.z;
    const x = c * wx - s * wz,
      z = s * wx + c * wz;
    const glide = g.p.gliding || g.p.launch;
    const lift = glide ? 5.78 : 0;
    const count = max(1, Math.ceil(dt * 120 - 0.00001)),
      d = dt / count;
    const damping = Math.exp(-(3.24 + 1.73 * wet + min(3, 0.31 * abs(z))) * d);
    const drag = 0.553 - 0.17 * wet;
    for (let j = 0; j < count; j++) {
      const flow = time - (count - j - 1) * d;
      for (let k = seam; k < this.nodes.length; k++) {
        const node = this.nodes[k];
        const { pt: q, last: o, v, a } = node;
        const px = q.x,
          py = q.y,
          pz = q.z;
        const vx = (px - o.x) * damping,
          vy = (py - o.y) * damping,
          vz = (pz - o.z) * damping;
        const yawLoss = (angle / count) * 0.62 * smooth(0.045, 0.68, v);
        const fall = 0.24 + 0.76 * v;
        const ripple =
          sin(10.614 * flow - 7.12 * v + 1.82 * a) + 0.37 * sin(17.45 * flow - 4.22 * v - 2.638 * a);
        const spin = clamp((x - vx / d) * 0.676, -5.13, 5.13);
        const rush = clamp(z - vz / d, -7.47, 4.67);
        const gustY = 0.043 * ripple * (rush * rush + 3 * air) * v;
        const dx = clamp(spin * abs(spin) * drag + 0.53 * ax + air * ripple, -10, 10);
        const dz = clamp(rush * abs(rush) * drag * (0.95 + 0.138 * ripple) + 0.553 * az, -23, 11);
        const dy = -9.81 + 0.542 * ay + gustY + lift;
        q.x += vx + dx * d * d * fall - pz * yawLoss;
        q.y += vy + dy * d * d;
        q.z += vz + dz * d * d * fall + px * yawLoss;
        // Transform the old position too: a rotating reference frame is
        // not a second impulse on the next step.
        o.set(px - pz * yawLoss, py, pz + px * yawLoss);
      }
      this.solve((j + 1) / count, 4);
    }
    this.base.copy(now);
    this.lastTime = time;
    this.yaw = yaw;
    this.weave(h);
  }
  weave(h) {
    const pos = this.cloth.geometry.attributes.position,
      anchor = h.scarf;
    const inv = this.inv.copy(anchor.quaternion).invert(),
      p = this.tmp;
    let k = 0;
    for (let j = 0; j <= this.rows; j++) {
      const b = this.sampleV[j],
        v = j / this.rows;
      for (let n = 0; n < seam; n++) {
        const a = this.strip[n].set(0, 0, 0);
        for (let m = 0; m < 4; m++) a.addScaledVector(this.nodes[n + seam * b[m]].pt, b[m + 4]);
      }
      for (let i = 0; i <= this.cols; i++, k++) {
        const t = this.sampleU[i],
          u = i / this.cols;
        p.set(0, 0, 0);
        for (let m = 0; m < 4; m++) p.addScaledVector(this.strip[t[m]], t[m + 4]);
        const fold =
          sin(21.67 * u + 1.44 * v + 0.274 * cos(15.73 * u + 3.47 * v)) +
          0.34 * sin(39.22 * u + 3.148 * v + 0.541);
        p.z -= (0.003 + 0.0143 * smooth(0, 0.53, v)) * (0.58 + fold);
        p.y += v ** 8 * (0.017 * cos(7.11 * u) + 0.016 * sin(13.3 * u) + 0.004 * sin(61 * u));
        p.sub(anchor.position).applyQuaternion(inv);
        pos.setXYZ(k, p.x, p.y, p.z);
      }
    }
    pos.needsUpdate = true;
    this.cloth.geometry.computeVertexNormals();
  }
}
