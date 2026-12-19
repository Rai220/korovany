'use strict';
// The VRM lives across scene changes. Hero animation always runs in world metres.
// Gameplay authoritative movement -> terrain probes -> Rizzi's gait IK -> action layer -> raw VRM.
let rizzi;
const ROLL_TIME = 0.72,
  DASH_TIME = 0.461;
function bootHeight(x, z, y) {
  let h = surface(x, z);
  if (!inside && world && y > h + 1.28) {
    const island = world.marks.heightAt(x, z, y);
    if (island != null) return island;
  }
  if (world && y > h + 0.12)
    for (const b of world.around(x, z))
      if (abs(x - b.x) < b.w && abs(z - b.z) < b.d && b.top < y + 0.29) h = max(h, b.top);
  return h;
}
// The VRM splits hair and clothing by their original studio materials.
// After the valley outfit is applied, each group has one opaque finish
// and one skeleton. Pack the visible primitives once, before GPU upload.
// Leave morph targets, hidden layers and differently bound props alone.
function batchHeroSkin(root, prefix) {
  const parts = [];
  root.traverseVisible((q) => {
    if (q.isSkinnedMesh && q.name.startsWith(prefix)) parts.push(q);
  });
  if (parts.length < 2) return;
  const first = parts[0],
    material = first.material;
  if (Array.isArray(material) || material.transparent) return;
  const attrs = first.geometry.attributes,
    keys = Object.keys(attrs);
  let vertices = 0,
    count = 0;
  for (const q of parts) {
    const g = q.geometry;
    if (
      q.parent !== first.parent ||
      q.children.length ||
      q.material !== material ||
      q.skeleton !== first.skeleton ||
      q.bindMode !== first.bindMode ||
      !q.bindMatrix.equals(first.bindMatrix) ||
      !q.matrix.equals(first.matrix) ||
      !g.index ||
      g.drawRange.start !== 0 ||
      g.drawRange.count !== Infinity ||
      Object.keys(g.morphAttributes).length ||
      Object.keys(g.attributes).length !== keys.length
    )
      return;
    for (const key of keys) {
      const a = g.attributes[key],
        model = attrs[key];
      if (
        !a ||
        a.isInterleavedBufferAttribute ||
        a.itemSize !== model.itemSize ||
        a.normalized !== model.normalized ||
        a.array.constructor !== model.array.constructor
      )
        return;
    }
    vertices += g.attributes.position.count;
    count += g.index.count;
  }
  if (vertices > 65535) return;
  const packed = new T.BufferGeometry();
  packed.userData.shared = true;
  for (const key of keys) {
    const a = attrs[key],
      dest = new a.array.constructor(vertices * a.itemSize);
    let at = 0;
    for (const q of parts) {
      const source = q.geometry.attributes[key].array;
      dest.set(source, at);
      at += source.length;
    }
    packed.setAttribute(key, new T.BufferAttribute(dest, a.itemSize, a.normalized));
  }
  const order = new Uint16Array(count);
  let at = 0,
    offset = 0;
  for (const q of parts) {
    for (const i of q.geometry.index.array) order[at++] = i + offset;
    offset += q.geometry.attributes.position.count;
  }
  packed.setIndex(new T.BufferAttribute(order, 1));
  first.geometry = packed;
  first.boundingSphere = first.boundingBox = null;
  for (let i = 1; i < parts.length; i++) parts[i].removeFromParent();
}
async function prepareHero() {
  const avatar = await new RizziRig.Avatar().load('rizzi.vrm');
  // The model's studio terminal is unused in the valley. Even its zero-
  // intensity PointLight changes the renderer's program key whenever the
  // camera hides the hero. Keep this prop out of the scene entirely.
  avatar.holo.group.removeFromParent();
  if ($('progress')) $('progress').textContent = 'Седлаем Искру…';
  const motion = await new RizziRig.Character(avatar, bootHeight).load();
  const treated = new Set(),
    outlines = [];
  avatar.vrm.scene.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = false;
      o.geometry.userData.shared = true;
      for (const m of [].concat(o.material)) {
        if (m.isOutline) {
          if (!outlines.includes(m)) outlines.push(m);
          continue;
        }
        if (treated.has(m)) continue;
        treated.add(m);
        // MToon was authored for a soft studio key. Keep skin highlights
        // below clipping under the outdoor sun and the amber hearth lights.
        if (/SKIN/.test(m.name)) {
          m.color.setRGB(0.59, 0.48, 0.465);
          m.shadeColorFactor?.setRGB(0.61, 0.44, 0.47);
        } else if (/CLOTH/.test(m.name)) m.color.setRGB(0.784, 0.82, 0.898);
      }
    }
  });
  avatar.autoGestures = false;
  const hero = { root: avatar.root, avatar, motion, outlines };
  avatar.driver = (dt) => {
    motion.animate(dt);
    actionLayer(hero, dt);
  };
  await bindLikeness(hero);
  commission(hero);
  batchHeroSkin(avatar.vrm.scene, 'Bodybaked');
  batchHeroSkin(avatar.vrm.scene, 'Hair001baked');
  outfit(hero);
  travelLamp(hero);
  buildChair(hero);
  rizzi = hero;
  // The GPU owns the decoded textures. The source buffers aren't needed again.
  delete window.RizziData.data;
}
function resetHero(p) {
  const h = rizzi,
    a = h.avatar,
    c = h.motion;
  h.game = null;
  h.resetHair();
  h.relax = undefined;
  h.hold = h.guard = h.mount = h.wave = h.stun = h.glide = 0;
  h.emote = null;
  h.ready = false;
  a.talking = false;
  a.active.length = 0;
  a._eyeInit = false;
  a.head.pitch = a.head.yaw = 0;
  a.root.visible = true;
  c.teleport(p.x, surface(p.x, p.z) + p.lift, p.z, p.yaw);
  for (let n of Object.keys(c.weights)) c.weights[n] = n === 'idle' ? 1 : 0;
  c.phase = 0;
  c.sfxEvents.length = 0;
  c.run = null;
  c.ikW = 1;
  c.lean.rollV = c.lean.pitchV = 0;
  return h;
}
function outfit(h) {
  const { root } = h;
  valleySteel(h);
  h.barrier = group(root);
  const guard = mat('#a59567').clone();
  guard.transparent = true;
  guard.depthWrite = false;
  guard.emissive.setHex(0x443217);
  guard.opacity = 0.38;
  h.glass = cyl(h.barrier, guard, 0, 0, 0, 0.49, 0.49, 0.03, 12);
  h.glass.rotation.x = PI / 2;
  rigid(h.barrier, 'aegis', (m) => {
    for (let i = 0; i < 12; i++) {
      const a = group(m);
      a.rotation.z = (i * PI) / 6;
      rod(a, i % 3 ? '#827765' : '#a37647', [0, 0.51, 0], [0.255, 0.442, 0], 0.017);
      if (i % 3 === 0)
        line3(
          a,
          '#fff7bd',
          [
            [-0.115, 0.18, 0.03],
            [0, 0.435, 0.03],
            [0.115, 0.18, 0.03],
          ],
          [0.002, 0.026, 0.002]
        );
    }
    rock(m, '#386077', 0, 0, 0.014, 0.176, 0.176, 0.057);
    rock(m, '#ffc64a', 0, 0, 0.046, 0.126, 0.126, 0.061);
    rock(m, '#946638', 0, 0, 0.09, 0.07, 0.091, 0.049);
  });
  h.rigging = group(root);
  h.cords = [];
  for (const s of [-1, 1]) {
    rigid(h.rigging, 'stirrup' + s, (g) => {
      line3(
        g,
        '#613121',
        [
          [0.263 * s, 0.76, 0],
          [0.409 * s, 0.575, 0.095],
          [0.476 * s, 0.427, 0.152],
        ],
        [0.023, 0.019, 0.017]
      );
      line3(
        g,
        '#99714b',
        [
          [0.477 * s, 0.462, 0.166],
          [0.544 * s, 0.399, 0.163],
          [0.537 * s, 0.282, 0.147],
          [0.415 * s, 0.282, 0.147],
          [0.409 * s, 0.4, 0.16],
          [0.477 * s, 0.462, 0.166],
        ],
        0.013
      );
    });
    for (let i = 0; i < 4; i++) {
      const part = cyl(h.rigging, '#483021', 0, 0, 0, 0.008, 0.008, 1, 6);
      part.castShadow = false;
      h.cords.push(part);
    }
  }
  h.scarf = group(root);
  h.scarf.scale.setScalar(1);
  winterScarf(h);
  h.glideRig = group(root);
  rigid(h.glideRig, 'swallow', (m) => {
    const gold = '#ad8458',
      blue = '#362f28',
      sky = '#957854',
      red = '#692929';
    for (const sign of [-1, 1]) {
      const g = group(m);
      g.scale.x = sign;
      for (let k = 0; k < 9; k++) {
        let u = k / 9,
          v = (k + 1) / 9;
        const f = (t) => [1.83 * t, 0.18 * cos(t * 3.4) + 0.28 * t, 0.58 - 1.14 * t * t];
        const b = (t) => [1.83 * t, 0.04 * cos(t * 3.4) + 0.24 * t, -0.73 + 0.3 * sin(t * PI) - 0.17 * t];
        const a = f(u),
          d = f(v),
          e = b(v),
          j = b(u);
        quad(g, k < 2 ? red : k % 3 ? sky : blue, a, d, e, j);
        const tail = [0.92 * (u + v), j[1] - 0.05, (j[2] + e[2]) * 0.5 - 0.17];
        faces(g, k % 2 ? blue : sky, [j, e, tail]);
        line3(g, gold, [a, d], 0.026);
        line3(g, gold, [j, tail, e], 0.012);
      }
      rod(g, blue, [0.22, -0.38, 0], [0.94, 0.115, 0.19], 0.028);
      rod(g, gold, [0, -0.4, 0], [0.37, -0.4, 0], 0.033);
    }
    rock(m, '#a07239', 0, 0.14, 0.56, 0.16, 0.12, 0.28);
  });
  h.grip = {};
  for (const side of ['left', 'right'])
    h.grip[side] = Object.entries(RizziRig.rig.fingers(side, { all: 1.04, Thumb: 0.65 }));
}
function wrist(h, side, x, y, z, strength, elbowY = -0.52) {
  if (strength < 0.002) return;
  const A = h.avatar,
    upper = A.bone(side + 'UpperArm'),
    lower = A.bone(side + 'LowerArm'),
    hand = A.bone(side + 'Hand');
  const s = side === 'left' ? 1 : -1;
  const point = h.root.localToWorld(vec(x, y, z));
  const pole = vec(s * 0.68, elbowY, -0.37).applyQuaternion(h.root.quaternion);
  RizziRig.twoBoneIK(upper, lower, hand, point, pole, strength, 1, vec(0, s, 0));
  hand.quaternion.slerp(new T.Quaternion(), strength);
  for (const [n, q] of h.grip[side]) A.blendBone(n, q, strength);
}
// twoBoneIK reads the three world matrices on its input chain. Updating
// from the tip walks its ancestors up to the root without traversing the
// raw VRM, spring bones, fingers or clothing for every hand adjustment.
function prepareGrips(avatar) {
  avatar.bone('leftHand').updateWorldMatrix(true, false);
  avatar.bone('rightHand').updateWorldMatrix(true, false);
}
function actionLayer(h, dt) {
  const A = h.avatar,
    c = h.motion,
    g = h.game;
  if (!g) return;
  const p = g.p,
    t = g.s.time,
    ride = g.mount;
  const { torso, upperLeg, lowerLeg, foot, arm } = RizziRig.rig;
  const blend = (name, x, k = 16) => (h[name] = mix(h[name] || 0, x, 1 - Math.exp(-k * dt)));
  const phase = g.attackTime > 0 ? 1 - g.attackTime / g.attackDuration : 0;
  const atk = sin(phase * PI);
  const ranged = g.attackTime > 0 ? g.aiming : p.range;
  const busy = g.dodge > 0 || (p.gliding && !(p.range && g.attackTime)) || g.sliding || p.dance;
  const hold = blend('hold', busy ? 0 : g.attackTime > 0 || g.guard || g.combatPose > 0 ? 1 : 0, 22);
  const seat = g.seatChange,
    loading = seat ? smooth(0.23, 0.91, (g.s.time - seat.start) / seat.dur) : 0;
  const guard = blend('guard', g.guard ? 1 : 0, 23),
    mount = blend('mount', seat ? (seat.entering ? loading : 1 - loading) : ride ? 1 : 0, 26);
  const glide = blend('glide', p.gliding ? 1 : 0);
  const hurt = blend('stun', g.shake > 0.11 ? 1 : 0, 24);
  if (mount > 0.001) {
    const hips = A.bone('hips');
    hips.position.x *= 1 - mount;
    hips.position.z *= 1 - mount;
    hips.position.y = mix(hips.position.y, c.moves.hipY, mount);
    A.blendBone('hips', torso(0.02, 0, 0), mount);
    A.blendBone('spine', torso(0.08 + min(0.28, abs(ride?.speed || 0) * 0.021), 0, 0.04 * sin(t * 3)), mount);
    A.blendBone('chest', torso(-0.04, 0, 0), mount);
    A.blendBone('neck', torso(-0.12), mount);
    for (const [side, s] of [
      ['left', 1],
      ['right', -1],
    ]) {
      A.blendBone(side + 'UpperLeg', upperLeg(side, { out: 0.86, fwd: 0.96, twist: 0.1 }), mount);
      A.blendBone(side + 'LowerLeg', lowerLeg(1.29), mount);
      A.blendBone(side + 'Foot', foot(0.21, s * 0.18), mount);
      for (const [n, q] of Object.entries(arm(side, { down: 1.13, fwd: 0.72, bend: 0.58, twist: 0.01 })))
        A.blendBone(n, q, mount);
    }
  }
  const steel = g.duel;
  const steelKey = steel.draw > 0 ? bladePose(g) : readySteel;
  const handling = smooth(0.11, 0.86, steel.draw);
  const tw =
    steel.draw > 0 ? (steelKey[7] || 0) * handling + 0.33 * sin(steel.draw * PI) : ranged ? -0.77 * hold : 0;
  const drive = (steelKey[8] || 0) * handling;
  if (g.quick && !ride) {
    const lean = sin((PI * g.dodge) / DASH_TIME);
    const side = sin(g.dodgeAngle - p.yaw);
    A.addBone('spine', torso(0.218 * lean, -0.221 * side * lean, -0.362 * side * lean));
    A.addBone('chest', torso(0.162 * lean, 0.168 * side * lean, 0.121 * side * lean));
    A.addBone('neck', torso(-0.228 * lean, 0.069 * side * lean, 0.142 * side * lean));
  }
  if (steel.hurt > 0.001 && !ride) {
    const side = sin((steel.reelFrom ?? p.yaw) - p.yaw);
    A.addBone('spine', torso(-0.208 * steel.hurt, 0.193 * steel.hurt, 0.324 * side * steel.hurt));
    A.addBone('chest', torso(-0.192 * steel.hurt, 0.246 * steel.hurt, -0.11 * steel.hurt));
  }
  if (!ride && handling > 0.011) {
    A.addBone('spine', torso(0, tw * 0.12, 0.057 * handling));
    A.addBone('spine', torso(drive * 0.462, 0, -0.106 * sin(steel.draw * PI)));
    A.addBone('chest', torso(drive * 0.434, 0, 0));
    A.addBone('neck', torso(-drive * 0.426, 0, 0));
  }
  A.addBone('spine', torso(0.22 * guard - 0.18 * hurt + 0.12 * atk, tw * 0.45));
  A.addBone('chest', torso(0.05 * atk, tw * 0.55));
  A.addBone('head', torso(0.18 * hurt, -tw * 0.66));
  g.opening?.pose(A);
  if (h.emote && !busy && c.speed < 0.2 && hold < 0.025 && !ride) {
    const pose = RizziRig.GESTURES[h.emote.name],
      elapsed = t - h.emote.start;
    if (!pose || elapsed >= pose.dur) h.emote = null;
    else {
      const w = smooth(0, 0.26, elapsed) * (1 - smooth(pose.dur - 0.44, pose.dur, elapsed));
      for (const [key, q] of Object.entries(pose.pose)) A.blendBone(key, q, w);
      pose.extra?.(elapsed, {
        set: (n, q) => A.blendBone(n, q, w),
        add: (n, q) => A.addBone(n, q, w),
        hop: () => {},
        lookAt: () => {},
        tapHolo: () => {},
      });
    }
  }
  const drawBow = hold > 0.01 && !p.dive && ranged && steel.draw <= 0.11;
  if (mount > 0.01 || glide > 0.01 || g.inspection || drawBow) prepareGrips(A);
  relaxedArms(h, g, dt);
  if (mount > 0.01)
    for (const [s, side] of [
      [1, 'left'],
      [-1, 'right'],
    ]) {
      wrist(h, side, s * 0.145, 1.035, 0.394, mount);
      // Fixed stirrups outside the flank. Project the knees forward rather
      // than inheriting the toe directions from the last running stride.
      const upper = A.bone(side + 'UpperLeg'),
        lower = A.bone(side + 'LowerLeg'),
        boot = A.bone(side + 'Foot');
      const stirrup = h.root.localToWorld(vec(0.482 * s, 0.378, 0.084));
      const pole = vec(0.42 * s, 0.37, 0.875).applyQuaternion(h.root.quaternion);
      boot.updateWorldMatrix(true, false);
      RizziRig.twoBoneIK(upper, lower, boot, stirrup, pole, mount, 1, vec(-c.v0sign, 0, 0));
      const ankle = boot.getWorldQuaternion(new T.Quaternion());
      const shoe = vec(0.17 * s, -0.05, 1)
        .normalize()
        .applyQuaternion(h.root.quaternion);
      const left = vec()
        .crossVectors(vec(0, 1, 0), shoe)
        .normalize();
      const up = vec().crossVectors(shoe, left).normalize();
      const goal = c.legs.basisQ(left, up, shoe, new T.Quaternion());
      RizziRig.setWorldQuaternion(boot, ankle.slerp(goal, mount));
    }
  if (glide > 0.01)
    for (const [s, side] of [
      [1, 'left'],
      [-1, 'right'],
    ])
      wrist(h, side, s * 0.27, 1.62, 0.17, glide);
  liftBell(h, g, dt);
  warmHands(h, g);
  carePose(h, g, p);
  braceOnCliff(h, blend('scaling', g.cliff || 0, 8));
  if (p.dive) {
    A.addBone('spine', torso(0.35));
    A.addBone('chest', torso(0.32));
    prepareGrips(A);
    wrist(h, 'right', -0.061, 0.761, 0.48, 1);
    wrist(h, 'left', 0.079, 0.804, 0.54, 1);
  }
  if (drawBow) {
    wrist(h, 'left', 0.08, 1.18 + 0.13 * atk, 0.39 + 0.24 * atk, hold);
    wrist(h, 'right', -0.15, 1.16 + 0.18 * atk, 0.24 - 0.22 * min(1, atk * 1.42), hold, 0.05);
  }
  if (steel.draw > 0.0001) prepareGrips(A);
  weaponPose(h, g);
  if (g.saga?.throw) raidArm(h, g);
}
// Attach to solved joints in character space, independent of the VRM export convention.
function equipment(h, g, speed) {
  const A = h.avatar,
    root = h.root,
    p = g.p,
    t = g.s.time;
  const joint = (name) => root.worldToLocal(A.bone(name).getWorldPosition(vec()));
  const ready = h.hold > 0.32,
    phase = g.attackTime > 0 ? 1 - g.attackTime / g.attackDuration : 0;
  const ranged = g.attackTime > 0 ? g.aiming : p.range;
  showSteel(h, g);
  carryBell(h, g);
  h.bow.visible =
    ranged &&
    g.duel.draw < 0.11 &&
    !g.dodge &&
    !p.dance &&
    (!p.gliding || g.attackTime > 0) &&
    !g.opening &&
    !g.travelMove;
  h.rigging.visible = !!g.mount && h.mount > 0.764;
  if (g.mount) {
    if (!ready) h.bow.visible = false;
  }
  h.barrier.visible = h.guard > 0.05 && ranged;
  const left = h.barrier.visible || (h.bow.visible && ready) ? joint('leftHand') : null;
  if (h.barrier.visible) {
    h.barrier.position.copy(left).z += 0.11;
    h.barrier.scale.setScalar(h.guard);
    h.barrier.rotation.z = t * 0.45;
  }
  h.glideRig.visible = h.glide > 0.025;
  h.glideRig.position.set(0, 2.04, 0.18);
  h.glideRig.scale.setScalar(h.glide);
  h.glideRig.rotation.z = 0.07 * sin(t * 2);
  if (ready && h.bow.visible) {
    h.bow.position.copy(left).add(vec(0.01, 0.007, 0.04));
    h.bow.rotation.set(0.05, 0, -0.43 + 0.42 * sin(phase * PI));
  } else if (!ready) {
    if (h.bow.visible) {
      h.bow.position.copy(joint('upperChest')).add(vec(0.02, -0.126, -0.144));
      h.bow.rotation.set(0, PI, 0.78);
    }
    h.bow.scale.setScalar(0.91);
  }
  // Follow the gambeson as the upper body twists. The VRM bind space is
  // turned by 180 degrees relative to character-local forward.
  root.getWorldQuaternion(h.scarf.quaternion).invert();
  h.scarf.quaternion.multiply(A.bone('upperChest').getWorldQuaternion(h.scarfJoint)).multiply(h.scarfBind);
  h.scarf.position.copy(joint('neck')).add(vec(0, -0.007, -0.003).applyQuaternion(h.scarf.quaternion));
  h.fabric(g);
  moveLamp(g, h);
  // Wounds disable one limb. Prosthetic glow replaces the temporary splint after treatment.
  const bones = A.vrm.humanoid;
  for (const [side, part] of [
    ['leftLowerArm', 'arm'],
    ['leftLowerLeg', 'leg'],
  ]) {
    const b = bones.getRawBoneNode(side);
    if (!b) continue;
    b.scale.setScalar(p.wounds[part] === 1 ? 0.025 : 1);
    if (!h[part]) {
      const m = group(b);
      rigid(m, 'brace' + part, (x) => {
        for (const v of [0.04, 0.12, 0.2]) cyl(x, '#ffd470', 0, -v, 0, 0.072, 0.071, 0.026, 12);
        cyl(x, '#239c98', 0, -0.12, 0, 0.066, 0.061, 0.19, 12);
      });
      if (part === 'arm') {
        m.rotation.z = -PI / 2;
        m.scale.setScalar(0.76);
      }
      h[part] = m;
    }
    h[part].visible = p.wounds[part] === 2;
  }
}
function animateHero(g, dt) {
  const h = rizzi,
    A = h.avatar,
    c = h.motion,
    p = g.p,
    a = g.actors.get(p),
    ride = g.mount;
  h.game = g;
  for (const m of h.outlines) m.visible = false;
  const isAir = p.lift > world.support(p) + 0.034 || abs(p.vy) > 0.4 || p.gliding || p.launch;
  const pos = vec(p.x, walkingSurface(p.x, p.z) + p.lift, p.z);
  if (ride) pos.y = (ride.seatY ?? pos.y + 1.47) + 0.082 - c.moves.hipY;
  const yaw = g.opening?.facing ?? seatPosition(g, pos, ride ? ride.yaw : p.yaw);
  if (!h.ready || (h.root.position.distanceTo(pos) > 2.5 && !g.travelMove)) {
    c.teleport(...pos, yaw);
    h.departing = null;
    h.ready = true;
  }
  const prev = h.root.position.clone(),
    prevYaw = c.yaw;
  const run = ride ? abs(ride.speed) : a.speed;
  const vx = pos.x - prev.x,
    vz = pos.z - prev.z;
  const fromMotion = dt > 0 && !ride && !isAir && Math.hypot(vx, vz) > 0.0002;
  const heading = fromMotion ? Math.atan2(vx, vz) : yaw;
  const dx = sin(heading) * 0.346,
    dz = cos(heading) * 0.346;
  const ground = !isAir && !ride && !g.travelMove && !p.swimming && p.lift < 0.18;
  const grade = ground
    ? clamp((surface(p.x + dx, p.z + dz) - surface(p.x - dx, p.z - dz)) / 0.692, -1.09, 1.09)
    : 0;
  const across = ground
    ? clamp((surface(p.x + dz, p.z - dx) - surface(p.x - dz, p.z + dx)) / 0.692, -1.09, 1.09)
    : 0;
  const hiking = !!(ground && !wheelchair(g));
  const mode =
    g.travelMove?.type ||
    (chairReady(g)
      ? 'riding'
      : g.seatChange && h.mount < 0.54
        ? 'air'
        : ride
          ? 'riding'
          : g.dodge && !g.quick
            ? 'roll'
            : g.sliding || g.scree
              ? 'slide'
              : p.swimming
                ? 'swim'
                : isAir
                  ? 'air'
                  : 'ground');
  if (mode !== c.state) {
    if (c.state === 'air' && mode === 'ground') c.moves.startLanding(min(4.75, abs(c.vel.y)), run);
    if (mode === 'air') {
      c.jumped = p.vy > 0;
      c.hop = run < 0.8 ? 1 : 0;
      c.lead = c.phase < 0.5 ? 'right' : 'left';
      c.airTime = 0;
      c.moves.land = null;
    }
    c.state = mode;
  }
  const look = g.target && g.attackTime > 0 ? angle(p, g.target) : g.s.yaw;
  A.focus.set(p.x + sin(look) * 4, pos.y + 1.34 - g.s.pitch * 0.67, p.z + cos(look) * 4);
  if (g.opening) A.focus.lerp(camera.position, 1 - g.opening.fade);
  if (g.restView && g.travelMove?.type === 'sit') {
    const { fire, weight } = g.restView;
    A.focus.lerp(vec(fire.x, fire.y + 0.896 + 0.064 * sin(g.s.time * 0.86), fire.z), weight);
  }
  A.speechPose = ui?.audio?.mouth() || null;
  A.talking = !!A.speechPose;
  A.setExpression(
    g.opening?.expression ||
      (g.shake > 0.07
        ? 'sad'
        : g.attackTime || g.guard
          ? 'focus'
          : p.dance || ride
            ? 'grin'
            : isAir
              ? 'surprised'
              : 'smile')
  );
  // 60 Hz rAF alternates between 16.6 and 16.7 ms. Leave headroom for
  // that jitter to avoid a second full VRM solve every other frame. The
  // elapsed time is unchanged and physics has its own substep budget.
  const n = max(1, Math.ceil(dt * 54)),
    d = dt ? dt / n : 1 / 60;
  for (let i = 1; i <= n; i++) {
    c.yaw = turn(prevYaw, yaw, i / n);
    c.yawRate = clamp(Math.atan2(sin(yaw - prevYaw), cos(yaw - prevYaw)) / (n * d), -5, 5);
    c.turnErr = turn(c.yaw, yaw, 1) - c.yaw;
    c.speed = mix(c.speed, ride ? 0 : min(4.65, run), 1 - Math.exp(-18 * d));
    c.spd = c.speed;
    c.grade = mix(c.grade, grade, 1 - Math.exp(-10 * d));
    c.bankGrade = mix(c.bankGrade || 0, across, 1 - Math.exp(-12 * d));
    c.flatPath = hiking && abs(c.grade) < 0.52;
    c.travelYaw = heading;
    c.vel.set(c.speed * sin(heading), p.vy, c.speed * cos(heading));
    c.lean.pitch = mix(
      c.lean.pitch,
      hiking ? smooth(0.04, 1.03, c.speed) * clamp(c.grade * 0.438, -0.126, 0.294) : 0,
      1 - Math.exp(-9 * d)
    );
    c.fighting = mix(
      c.fighting || 0,
      (g.guard || g.combatPose > 0 || g.duel.draw > 0.61) && !ride ? 1 : 0,
      1 - Math.exp(-11 * d)
    );
    fightingFeet(h, g, d, hiking);
    c.airTime += d;
    (c.rollS ??= {}).t = (1 - g.dodge / ROLL_TIME) * 1.13;
    (c.slideS ??= {}).t = g.scree?.time ?? 0.72 - (g.sliding || 0);
    c.dancing = !!p.dance;
    c.crouchW = mix(
      c.crouchW,
      p.wounds.leg === 1 || g.crouching ? 1 : g.quick ? 0.449 * sin((PI * g.dodge) / DASH_TIME) : 0,
      1 - Math.exp(-11 * d)
    );
    c.lean.roll = mix(c.lean.roll, clamp(c.yawRate * run * 0.012, -0.17, 0.17), 1 - Math.exp(-7 * d));
    h.root.position.lerpVectors(prev, pos, i / n);
    if (hiking && p.lift < 0.015)
      h.root.position.y = walkingSurface(h.root.position.x, h.root.position.z) + p.lift;
    h.root.rotation.set(0, c.yaw, -c.lean.roll * 0.67, 'YXZ');
    A.update(d);
  }
  if (g.scree || h.departing) skateContact(h, g, dt);
  h.combMotion(dt, g, run);
  h.likeness.apply();
  footSound(g, c);
  equipment(h, g, run);
}
