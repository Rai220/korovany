'use strict';
// Each barrier has two hinges. The unbroken barrier costs three opaque
// submissions, regardless of the number of links, nails and brass bands.
function tollFrame(parent, a) {
  const root = group(parent, a.x, walkingSurface(a.x, a.z), a.z);
  root.rotation.y = a.yaw;
  const posts = group(root),
    arms = [],
    iron = '#373335',
    bronze = '#b88243',
    oak = '#553320',
    paint = '#9a2c1c';
  const link = geo('tollLoop', () => new T.TorusGeometry(0.12, 0.026, 5, 12));
  const fire = a.kind === 'fire';
  for (const s of [-1, 1]) {
    const p = group(posts, 3.16 * s, 0, 0);
    const foot = walkingSurface(a.x + s * 3.16 * cos(a.yaw), a.z - s * 3.16 * sin(a.yaw)) - root.position.y;
    const low = min(-0.5, foot - 0.41),
      top = max(3.42, foot + 2.4);
    clad(cyl(p, oak, 0, (top + low) / 2, 0, 0.121, 0.19, top - low, 9), inlay.beam);
    cyl(p, bronze, 0, top + 0.18, 0, 0.003, 0.137, 0.42, 8);
    for (const y of [0.41, 1.03, 1.23, 2.11, 3.12, 3.37]) {
      cyl(p, iron, 0, y, 0, 0.181, 0.181, 0.097);
      cyl(p, bronze, 0, y + 0.05, 0, 0.187, 0.187, 0.018);
    }
    for (const d of [-1, 1])
      clad(rod(p, oak, [0, 1.66, 0], [0.41 * s, low, d * 0.93], 0.096, 0.156, 7), inlay.beam);
    rod(p, iron, [-s * 0.13, 3.19, 0], [s * 0.86, 3.19, 0], 0.035);
    const flag = group(p, 0.43 * s, 2.67, 0);
    for (let i = 0; i < 10; i++) {
      const x = (i - 4.5) * 0.068,
        y = 0.28 * abs(x);
      box(flag, paint, x, y, sin(i * 1.33) * 0.047, 0.074, 1.16, 0.027);
      box(flag, bronze, x, y - 0.51, sin(i * 1.33) * 0.047, 0.072, 0.023, 0.034);
    }
    box(flag, bronze, 0, 0.023, -0.084, 0.25, 0.25, 0.018, 0, 0, 0.785);
    box(flag, paint, 0, 0.023, -0.099, 0.186, 0.186, 0.018, 0, 0, 0.785);
    const arm = group(root, s * 3.16, 0.97, 0);
    arms.push(arm);
    const length = 3.14;
    clad(box(arm, fire ? '#2b201c' : oak, -s * 1.57, -0.14, 0, length, 0.178, 0.166), inlay.beam);
    for (let i = 0; i < 7; i++) {
      const x = -s * (0.13 + 0.456 * i);
      box(arm, i % 2 ? iron : paint, x, -0.14, 0, 0.154, 0.188, 0.178, 0, 0, s * 0.18);
      for (const d of [-1, 1]) rock(arm, bronze, x, -0.14, 0.095 * d, 0.03, 0.03, 0.023);
    }
    for (let i = 0; i < 15; i++) {
      const u = i / 15,
        x = -s * (0.09 + u * 3.02);
      const m = mesh(arm, link, i % 4 ? iron : bronze, x, 0.088 + 0.32 * (1 - u) ** 2, 0);
      m.scale.set(1.3, 0.7, 1);
      m.rotation.set(i % 2 ? 0.27 : PI * 0.47, 0, s * 0.17 * (1 - u));
    }
    if (!fire) {
      for (let i = 0; i < 6; i++)
        box(arm, paint, -s * (0.25 + i * 0.5), -0.36, 0, 0.122, 0.35, 0.039, 0, 0, s * 0.31);
    }
    bakeCraft(arm);
  }
  bakeCraft(posts);
  let ring;
  if (!fire) {
    ring = group(root, 0, 1.169, -0.11);
    mesh(ring, link, '#fcc566').scale.setScalar(2.46);
    for (let i = 0; i < 4; i++) {
      const point = group(ring);
      point.rotation.z = (i * PI) / 2;
      box(point, '#ffe7a4', 0, 0.288, 0, 0.09, 0.113, 0.14, 0, 0, 0.786);
    }
    bake(ring);
    shine(ring, 0, 0.01, -0.14, '#ffac38', 1.18, 0.63);
  } else {
    for (let i = -2; i <= 2; i++) {
      const flame = kindle(
        root,
        i * 1.174,
        0.56,
        sin(i * 2) * 0.11,
        1.74,
        1.48 + sin(i * 4.17) * 0.52,
        'vent',
        i
      );
      flame.rotation.z = 0.11 * sin(i * 3.71);
    }
  }
  return { root, arms, ring };
}
function drawRaider(n, a, dt) {
  const speed = min(1, a.speed * 0.22),
    step = n.gallop;
  if (!a.warg) {
    const w = (a.warg = makeBeast({ species: 1, id: n.id, x: n.x, z: n.z }));
    w.root.scale.setScalar(1.21);
    a.root.add(w.root);
    // Attach the pad and breast-plate to the moving trunk. The anchor
    // below the pelvis is shared by animation and saddle geometry.
    const trunk = w.rig.bones.trunk;
    const saddle = (a.saddle = group(trunk, 0, 0.368, -0.14));
    rigid(saddle, 'hound-pad', (tack) => {
      const brass = '#bd8846',
        iron = '#4d4b4a',
        hide = '#542e1d';
      rock(tack, '#772d1f', 0, -0.061, 0, 0.385, 0.163, 0.401, 1);
      rock(tack, hide, 0, 0.012, 0, 0.32, 0.103, 0.318, 1);
      for (const s of [-1, 1]) {
        rock(tack, '#462c22', s * 0.314, -0.19, -0.166, 0.093, 0.146, 0.198, 1);
        for (let k = 0; k < 4; k++) {
          box(
            tack,
            k % 2 ? iron : brass,
            s * (0.379 + k * 0.009),
            -0.19 + k * 0.051,
            -0.186,
            0.027,
            0.054,
            0.265,
            -0.02,
            0,
            0.11 * s
          );
          rock(tack, brass, s * 0.374, -0.025, 0.484 + k * 0.064, 0.028);
        }
        for (const z of [-0.232, 0.327]) {
          rod(tack, hide, [s * 0.309, -0.024, z], [s * 0.352, -0.412, z], 0.042);
          rod(tack, brass, [s * 0.352, -0.41, z], [s * 0.119, -0.74, z], 0.034);
        }
        rod(tack, hide, [s * 0.133, 0.225, 0], [s * 0.274, 0.086, 0.649], 0.014);
        rod(tack, brass, [s * 0.274, 0.086, 0.649], [s * 0.182, -0.109, 0.878], 0.019);
      }
      rod(tack, brass, [-0.294, 0.043, -0.245], [0.294, 0.043, -0.245], 0.049);
    });
    rigid(w.rig.bones.head, 'hound-mask', (face) => {
      for (const d of [-1, 1]) {
        rock(face, '#47362f', 0.198 * d, 0.063, 0.063, 0.103, 0.198, 0.15, 1);
        line3(
          face,
          '#cf9858',
          [
            [0, 0.173, 0.177],
            [0.153 * d, 0.144, 0.189],
            [0.245 * d, 0.061, 0.043],
            [0.174 * d, -0.094, -0.021],
          ],
          0.022
        );
        cyl(face, '#645138', 0.149 * d, 0.231, -0.045, 0.005, 0.084, 0.294, 7).rotation.z = -0.313 * d;
      }
      rock(face, '#393b3e', 0, 0.135, 0.166, 0.113, 0.112, 0.082, 1);
      rock(face, '#cc9451', 0, 0.141, 0.24, 0.041, 0.092, 0.018);
    });
    // The rogue's sword is a separate rigid prop. Carry the crossbow instead.
    for (const child of a.rig.bones['wrist-1'].children) if (child.isMesh) child.visible = false;
    const bow = (a.bow = group(a.root));
    rod(bow, '#493124', [0, 0, -0.282], [0, 0, 0.57], 0.04, 0.027);
    for (const d of [-1, 1]) {
      line3(
        bow,
        '#f3d392',
        [
          [0, 0, 0.49],
          [d * 0.241, 0, 0.419],
          [d * 0.4, 0, 0.307],
        ],
        [0.034, 0.025, 0.012]
      );
      rod(bow, '#a08c6e', [d * 0.4, 0, 0.307], [0, 0, -0.144], 0.007);
    }
    rod(bow, '#f4ac4f', [0, 0.035, -0.143], [0, 0.035, 0.58], 0.014);
    bake(bow);
    const arrow = (a.arrow = group(a.root));
    rod(arrow, '#ffdc80', [0, 0, -0.494], [0, 0, 0.062], 0.014);
    rod(arrow, '#fff2b4', [0, 0, 0.054], [0, 0, 0.22], 0.044, 0.003);
    for (const j of [-1, 1]) box(arrow, '#d0713a', 0.029 * j, 0, -0.38, 0.045, 0.01, 0.135, 0, 0.21 * j);
    bake(arrow);
    shine(arrow, 0, 0, 0.15, '#ff9f34', 0.268, 0.82);
    a.beacon = shine(bow, 0, 0.035, 0.58, '#ff6722', 0.53, 0.63);
    const lineMat = new T.LineBasicMaterial({ color: '#ff6a32', transparent: true, depthWrite: false });
    lineMat.userData.dispose = true;
    const line = (a.sight = new T.Line(new T.BufferGeometry().setFromPoints([vec(), vec()]), lineMat));
    line.frustumCulled = false;
    a.root.add(line);
  }
  const w = a.warg;
  w.pose(step, speed, 0, false, false, null, 0, 0, dt);
  a.pose(step, 0, 0, false, true, null, 0, 0, dt);
  const aim = n.stun > 0 ? 0 : smooth(2.28, 0.64, n.bolt);
  const bone = a.rig.bones;
  const anchor = a.root.worldToLocal(a.saddle.getWorldPosition(vec()));
  a.body.rotation.x = 0.067;
  a.body.position.copy(anchor).sub(bone.hip.position.clone().applyQuaternion(a.body.quaternion));
  a.body.position.y += 0.131;
  const direction = turn(n.yaw, angle(n, game.p), 1) - n.yaw;
  const desired = clamp(direction, -2.41, 2.41) * aim;
  const swing = (a.turnBow = turn(a.turnBow || 0, desired, 1 - Math.exp(-dt * 13)));
  bone.spine.rotation.set(0.21 - 0.15 * aim, swing * 0.27, 0);
  bone.chest.rotation.y = swing * 0.51;
  bone.neck.rotation.y = swing * 0.137;
  const chest = a.root.worldToLocal(bone.chest.getWorldPosition(vec()));
  a.bow.position.copy(chest).add(vec(0.38 * sin(swing), 0.055 + 0.099 * aim, 0.38 * cos(swing)));
  a.bow.rotation.set(0.46 - 0.24 * aim, swing, -0.097 * n.side, 'YXZ');
  for (let i = 0; i < 2; i++) {
    const side = i ? -1 : 1;
    a.legs[i].rotation.set(-1.21, 0, 0.24 * side);
    a.knees[i].rotation.x = 1.43;
    const arm = a.arms[i].arm,
      elbow = a.arms[i].fore,
      hand = bone['wrist' + side];
    const point = a.bow.localToWorld(vec(0.047 * side, -0.051, i ? -0.08 : 0.118));
    const pole = vec(0.61 * side, -0.73, -0.25).applyQuaternion(
      bone.chest.getWorldQuaternion(new T.Quaternion())
    );
    arm.updateWorldMatrix(true, true);
    RizziRig.twoBoneIK(arm, elbow, hand, point, pole, 1, 1, vec(side, 0, 0));
  }
  a.arrow.visible = !!n.loosed && !n.stun;
  a.beacon.visible = aim > 0.05;
  a.sight.visible = aim > 0.05 && !n.loosed;
  if (a.beacon.visible) {
    a.beacon.material.opacity = aim * 0.86;
    const b = a.sight.geometry.attributes.position;
    const target = a.root.worldToLocal(
      vec(game.p.x, walkingSurface(game.p.x, game.p.z) + 1.66 + game.p.lift, game.p.z)
    );
    const point = a.root.worldToLocal(a.beacon.getWorldPosition(vec()));
    b.setXYZ(0, point.x, point.y, point.z);
    b.setXYZ(1, target.x, target.y, target.z);
    b.needsUpdate = true;
    a.sight.material.opacity = 0.8 * aim;
    if (a.arrow.visible) {
      const u = clamp(1 - n.bolt / 0.29, 0, 1);
      // A dodge passes over the bolt, the hunter cannot correct elevation.
      target.y = surface(game.p.x, game.p.z) + 1.38 - a.root.position.y;
      a.arrow.position.lerpVectors(point, target, u);
      a.arrow.position.y += 0.29 * sin(u * PI);
      a.arrow.quaternion.setFromUnitVectors(vec(0, 0, 1), target.sub(point).normalize());
    }
  }
}
function raidArm(h, g) {
  const burst = g.saga?.throw;
  if (!burst || !g.mount) return;
  const t = burst.age,
    extend = smooth(0.035, 0.134, t) * (1 - smooth(0.27, 0.54, t)),
    w = smooth(0, 0.072, t) * (1 - smooth(0.46, 0.61, t));
  wrist(h, 'right', -0.52 + 0.25 * extend, 1.23 + 0.348 * (1 - extend), 0.16 + extend * 0.546, w, -0.23);
}
class RaidScene {
  constructor(owner) {
    this.owner = owner;
    this.root = group(world.root);
    this.frames = [];
    this.wolves = [];
  }
  clear() {
    releaseGlows(this.root);
    disposeTree(this.root);
  }
  releaseWolf(a, n) {
    // The hunter tumbles clear of the saddle. Keep the animal's momentum
    // in world space, independent of the falling rider's hip and spine.
    const w = a.warg;
    if (w.loose) return;
    w.loose = true;
    this.root.attach(w.root);
    this.wolves.push({ w, n, x: n.x, z: n.z, yaw: n.yaw, age: 0 });
  }
  gallop() {
    for (const v of this.wolves) {
      const { w, n } = v;
      if (v.age >= 2.35) continue;
      const dt = max(0, min(0.12, n.dead - v.age));
      v.age = n.dead;
      if (v.age >= 2.35) {
        w.root.visible = false;
        continue;
      }
      const yaw = v.yaw + n.side * 0.36 * smooth(0, 1, v.age);
      world.move(v, 8.36 * dt * sin(yaw), 8.36 * dt * cos(yaw), 0.31);
      w.root.position.set(v.x, walkingSurface(v.x, v.z), v.z);
      w.root.rotation.set(0, yaw, 0);
      w.pose(n.gallop + v.age * 14, 1, 0, false, false, null, 0, 0, dt);
    }
  }
  smash(i, how) {
    const b = this.frames[i];
    if (!b) return;
    b.broken = this.owner.g.s.time;
    b.pull = how === 'hook' ? -1 : 1;
  }
  prime() {
    // Upload only the two materials needed at the first flank. Do this
    // while the rider is on foot, outside the timed section.
    for (const k of ['rogue', 'hound']) {
      const m = relics.get(k)?.mat;
      if (m?.map) renderer.initTexture(m.map);
      if (m?.normalMap && !lowDetail) renderer.initTexture(m.normalMap);
    }
    this.createHook();
  }
  createHook() {
    const l = (this.chain = group(this.root));
    l.visible = false;
    const gold = '#ffe6a2';
    // A deformable four-sided cable is one indexed mesh, including the
    // bends. Keep the GPU buffers and update just the 52 corner positions.
    const geometry = new T.BufferGeometry(),
      indices = [],
      colors = [];
    for (let i = 0; i < 13; i++)
      for (let j = 0; j < 4; j++) {
        const p = i * 4 + j,
          r = i * 4 + ((j + 1) % 4);
        if (i) indices.push(p - 4, r - 4, p, p, r - 4, r);
        colors.push(...new T.Color(i % 2 ? gold : '#b78953').toArray());
      }
    geometry.setIndex(indices);
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    this.cord = new T.BufferAttribute(new Float32Array(13 * 4 * 3), 3).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('position', this.cord);
    const rope = mesh(l, geometry, vertexMat);
    rope.frustumCulled = rope.castShadow = rope.receiveShadow = false;
    const tip = group(l);
    cyl(tip, '#734832', 0, 0.133, 0, 0.062, 0.052, 0.34);
    for (let j = 0; j < 3; j++) {
      const claw = group(tip);
      claw.rotation.y = (j * TAU) / 3;
      line3(
        claw,
        gold,
        [
          [0, 0.302, 0],
          [0.118, 0.216, 0],
          [0.132, 0.123, 0],
          [0.054, 0.085, 0],
        ],
        [0.034, 0.033, 0.024, 0.002]
      );
    }
    bake(tip);
    shine(tip, 0, 0.26, 0, '#ffbc52', 0.75, 0.65);
  }
  cable(t) {
    if (!this.chain) this.createHook();
    this.chain.visible = true;
    const age = t.age,
      q = t.a || t.n;
    const start = rizzi.avatar.bone('rightHand').getWorldPosition(vec());
    const end = vec(
      q.x,
      walkingSurface(q.x, q.z) + (t.a ? 1.169 : t.n.dead ? 0.47 : t.n.raider ? 2.14 : 1.42),
      q.z
    );
    const reach = smooth(0.031, 0.164, age) * (1 - smooth(0.3, 0.591, age));
    const mid = vec(),
      dir = vec(),
      normal = vec(),
      cross = vec();
    const bend = 0.46 - reach * 0.57;
    for (let i = 0; i <= 12; i++) {
      const f = (reach * i) / 12;
      mid.lerpVectors(start, end, f);
      mid.y += sin(PI * f) * bend;
      dir.subVectors(end, start);
      dir.y += PI * cos(PI * f) * bend;
      dir.normalize();
      normal.set(-dir.z, 0, dir.x);
      if (normal.lengthSq() < 1e-6) normal.set(1, 0, 0);
      normal.setLength(0.024);
      cross.crossVectors(normal, dir);
      for (let j = 0; j < 4; j++) {
        const off = j % 2 ? normal : cross,
          d = j < 2 ? 1 : -1;
        this.cord.setXYZ(i * 4 + j, mid.x + d * off.x, mid.y + d * off.y, mid.z + d * off.z);
      }
    }
    this.cord.needsUpdate = true;
    this.chain.children[0].geometry.computeVertexNormals();
    const tip = this.chain.children[1];
    tip.position.copy(mid);
    tip.quaternion.setFromUnitVectors(vec(0, 1, 0), dir);
  }
  frame() {
    const o = this.owner,
      g = o.g;
    if (inside || (!g.mount && !o.run && !this.frames.some(Boolean))) {
      this.root.visible = false;
      return;
    }
    this.root.visible = true;
    if (this.wolves.length) this.gallop();
    const gates = o.gates();
    for (let i = 0; i < max(gates.length, this.frames.length); i++) {
      const a = gates[i],
        built = this.frames[i];
      if (built?.broken != null) {
        const t = g.s.time - built.broken;
        if (t > 1.4) {
          releaseGlows(built.root);
          disposeTree(built.root);
          this.frames[i] = null;
          continue;
        }
        for (let j = 0; j < 2; j++) {
          const arm = built.arms[j];
          arm.rotation.y = (j ? -1 : 1) * built.pull * smooth(0, 0.44, t) * 1.76;
          arm.rotation.z = (j ? 1 : -1) * 0.25 * smooth(0.27, 1.16, t);
        }
        if (built.ring) built.ring.visible = false;
        built.root.position.y =
          walkingSurface(built.root.position.x, built.root.position.z) - smooth(0.934, 1.4, t) * 5;
      } else if (built?.cleared) {
        const at = built.cleared;
        const along = (g.p.x - at.x) * sin(at.yaw) + (g.p.z - at.z) * cos(at.yaw);
        if (along > 7 || dist(g.p, at) > 11) {
          releaseGlows(built.root);
          disposeTree(built.root);
          this.frames[i] = null;
        }
      } else if (!a || o.done(i) || dist(a, g.p) > 36) {
        if (built) built.root.visible = false;
      } else {
        const b = (this.frames[i] ??= tollFrame(this.root, a));
        b.root.visible = true;
        if (b.ring) b.ring.rotation.z = 0.11 * sin(g.s.time * 2);
      }
    }
    if (o.throw) this.cable(o.throw);
    else if (this.chain) this.chain.visible = false;
  }
}
