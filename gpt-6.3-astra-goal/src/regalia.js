'use strict';
// One continuous prop follows the moving chest, then the articulated palm.
// Its silhouette, cloth and engraved steel are original to the valley.
const edgeLength = 1.016,
  gripOffset = vec(0.058, -0.019, -0.004);
const handOver = new T.Quaternion().setFromRotationMatrix(
  new T.Matrix4().makeBasis(vec(0, -1, 0), vec(-1, 0, 0), vec(0, 0, -1))
);
const handUnder = handOver.clone().multiply(new T.Quaternion().setFromAxisAngle(vec(0, 0, 1), PI));
const offhandOffset = vec(-0.058, -0.019, -0.004);
const bindChest = new T.Quaternion(0, 1, 0, 0);
function valleySteel(h) {
  const grip = (h.blade = group(h.root));
  const casework = (h.sheath = group(h.root));
  const strap = group(casework);
  const accent = '#b98a54',
    silver = '#adb4bf',
    leather = '#462821',
    oxblood = '#74231a',
    steel = '#303a44';
  const detail = (p, c, x, z, w, b, a, fin) => {
    const m = cyl(p, c, x, 0, z, w, b, a, 13);
    m.rotation.x = PI / 2;
    return clad(m, fin);
  };
  const decor = group(grip);
  detail(decor, leather, 0, -0.027, 0.019, 0.017, 0.236, dye.hide);
  for (let j = 0; j < 14; j++) {
    const band = detail(
      decor,
      j === 0 || j === 13 ? accent : '#211c1a',
      0,
      -0.133 + 0.0161 * j,
      0.0204,
      0.0204,
      j % 13 === 0 ? 0.012 : 0.0035,
      j % 13 === 0 ? dye.gilt : dye.hide
    );
    band.rotation.z = 0.12;
  }
  detail(decor, steel, 0, -0.156, 0.029, 0.022, 0.04, dye.plate);
  detail(decor, accent, 0, -0.174, 0.02, 0.032, 0.018, dye.gilt);
  clad(rock(decor, oxblood, 0, 0, -0.184, 0.023, 0.023, 0.032, 2), dye.gilt);
  const q = group(decor);
  detail(q, steel, 0, 0.108, 0.042, 0.026, 0.073, dye.plate);
  detail(q, accent, 0, 0.127, 0.045, 0.048, 0.012, dye.gilt);
  for (const s of [-1, 1]) {
    const points = [
      [0, 0, 0.108],
      [s * 0.066, 0, 0.097],
      [s * 0.12, 0, 0.088],
      [s * 0.15, 0, 0.063],
      [s * 0.171, 0, 0.067],
      [s * 0.193, 0, 0.097],
    ];
    for (let j = 1; j < points.length; j++)
      clad(
        rod(
          decor,
          j === 4 ? accent : steel,
          points[j - 1],
          points[j],
          0.023 - 0.0027 * j,
          0.021 - 0.0027 * j,
          10
        ),
        j === 4 ? dye.gilt : dye.plate
      );
    for (const k of [-1, 1])
      for (let j = 1; j < points.length; j++) {
        const off = (v) => [v[0], k * (0.019 - 0.056 * abs(v[0])), v[2]];
        clad(rod(decor, accent, off(points[j - 1]), off(points[j]), 0.0031, 0.003, 6), dye.gilt);
      }
    const motif = group(decor, 0, s * 0.04, 0.09);
    clad(rock(motif, accent, 0, 0, 0, 0.022, 0.011, 0.031, 1), dye.gilt);
    clad(rock(motif, '#357c80', 0, s * 0.006, 0, 0.014, 0.009, 0.018, 2), dye.plate);
  }
  tailored(decor, dye.plate);
  const edges = group(grip);
  const point = (z, w, d, side, v) => [side * w, v * d, z];
  const cross = [
    [0.136, 0.043, 0.011],
    [0.223, 0.043, 0.0105],
    [0.249, 0.034, 0.0096],
    [0.798, 0.027, 0.0071],
    [0.911, 0.022, 0.006],
    [0.979, 0.012, 0.004],
    [edgeLength, 0.0002, 0.0002],
  ];
  for (const side of [-1, 1])
    for (const k of [-1, 1])
      for (let j = 1; j < cross.length; j++) {
        const strip = (v, u) =>
          point(v[0], v[1] * u, v[2] * [1, 0.731, 0.021][u === 0 ? 0 : u === 0.783 ? 1 : 2], side, k);
        for (const [u, v, c] of [
          [0, 0.783, j < 3 ? '#626a70' : side * k === 1 ? '#858e99' : '#687683'],
          [0.783, 1, '#c8dfed'],
        ])
          quad(
            edges,
            c,
            strip(cross[j - 1], u),
            strip(cross[j], u),
            strip(cross[j], v),
            strip(cross[j - 1], v)
          );
      }
  for (const s of [-1, 1]) {
    const knot = (x, z) => [x, s * (0.0119 - (z - 0.16) * 0.0064), z];
    line3(edges, '#394348', [knot(0, 0.223), knot(0, 0.782), knot(0, 0.89)], [0.0057, 0.0045, 0.0006], 5);
    for (let j = 0; j < 5; j++) {
      const z = 0.169 + 0.027 * j;
      for (const d of [-1, 1])
        line3(
          edges,
          j % 2 ? silver : accent,
          [knot(0, z), knot(0.011 * d, z + 0.018), knot(0, z + 0.029)],
          0.00146,
          4
        );
    }
  }
  const metal = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.218,
    metalness: 0.653,
    side: T.DoubleSide,
    flatShading: true,
  });
  metal.onBeforeCompile = (s) => {
    s.uniforms.glint = { value: 0 };
    h.bladeShine = s.uniforms.glint;
    s.vertexShader =
      'varying vec3 forged;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n forged=position;');
    s.fragmentShader =
      'varying vec3 forged;uniform float glint;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
     float brushed=fract(sin(dot(floor(forged.xz*vec2(723.,623.)),vec2(37.47,21.83)))*24573.462);
     outgoingLight*=.882+.182*brushed;
     outgoingLight+=diffuseColor.rgb*vec3(.397,.464,.51);
     outgoingLight+=vec3(2.21,1.41,.667)*glint*smoothstep(.12,.411,forged.z);
     #include <opaque_fragment>`
      );
  };
  h.metal = bake(edges, metal);
  grip.name = 'Звонкий клинок';
  casework.name = 'Ножны перевала';
  // The case hangs from the harness independently of the moving hand.
  const shell = group(strap);
  shell.rotation.x = PI / 2;
  clad(
    lathe(
      shell,
      '#2d2727',
      [
        [0.141, 0.051, 0.021],
        [0.241, 0.05, 0.021],
        [0.29, 0.044, 0.021],
        [0.901, 0.031, 0.017],
        [1.037, 0.014, 0.013],
      ],
      14
    ),
    dye.hide
  );
  for (const [z, w, len] of [
    [0.153, 0.056, 0.025],
    [0.231, 0.055, 0.014],
    [0.272, 0.048, 0.026],
    [0.456, 0.045, 0.052],
    [0.713, 0.041, 0.019],
    [0.916, 0.033, 0.047],
    [1.008, 0.022, 0.066],
  ]) {
    const fit = detail(
      strap,
      z === 0.456 ? leather : accent,
      0,
      z,
      w * 0.976,
      w,
      len,
      z === 0.456 ? dye.hide : dye.gilt
    );
    fit.scale.z *= 0.569;
    for (const k of [-1, 1])
      clad(rock(strap, '#c68740', 0, 0.5 * k * w, z, 0.005, 0.004, 0.007, 1), dye.gilt);
  }
  for (const s of [-1, 1]) {
    for (let j = 0; j < 9; j++) {
      const z = 0.28 + j * 0.069;
      const u = s * (0.028 - j * 0.0017);
      clad(
        rod(strap, j % 4 === 1 ? accent : oxblood, [u, 0.017, z], [0, 0.022, z + 0.046], 0.0027, 0.0019, 5),
        dye.hide
      );
      clad(rod(strap, leather, [u, 0.017, z], [u, 0.017, z + 0.07], 0.0037, 0.0029, 5), dye.hide);
    }
  }
  tailored(strap, dye.hide);
  const b = group(h.root);
  rigid(b, 'rizzi-longbow', (m) =>
    bow(m, ['#283333', '#493835', '#584039', '#b79243', '#976d41', '#53443c', '#64422b', '#959588'], true)
  );
  h.bow = b;
  h.handProps = {
    frame: 0,
    pos: vec(),
    rotation: new T.Quaternion(),
    scabbard: vec(),
    axis: new T.Quaternion(),
  };
}
function axisPose(axis, turn = 0) {
  const v = vec(...axis).normalize();
  const basis = vec(0, 1, 0);
  if (Math.abs(v.y) > 0.988) basis.set(0, 0, -1);
  const x = vec().crossVectors(basis, v).normalize(),
    y = vec().crossVectors(v, x).normalize();
  return new T.Quaternion()
    .setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, v))
    .multiply(new T.Quaternion().setFromAxisAngle(vec(0, 0, 1), turn));
}
function guardPose(a, e, roll = 0) {
  return new T.Quaternion().setFromEuler(new T.Euler(-e, a, roll, 'YXZ'));
}
const backAxis = axisPose([0.579, -0.81, -0.069], 3.079);
// A key is [normalised time, palm X/Y/Z, azimuth, elevation, bank].
// Cubic tangents avoid the pauses and flips of a sequence of Euler poses.
function sampleKeys(keys, t, out = []) {
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1][0] < t) i++;
  const a = keys[i],
    b = keys[i + 1],
    prior = keys[Math.max(0, i - 1)],
    after = keys[Math.min(keys.length - 1, i + 2)];
  const u = clamp((t - a[0]) / (b[0] - a[0]), 0, 1),
    u2 = u * u,
    u3 = u * u2;
  for (let k = 1; k < a.length; k++) {
    const m = ((b[k] - prior[k]) / (b[0] - prior[0])) * (b[0] - a[0]),
      n = ((after[k] - a[k]) / (after[0] - a[0])) * (b[0] - a[0]);
    out[k - 1] =
      a[k] * (2 * u3 - 3 * u2 + 1) + m * (u3 - 2 * u2 + u) + b[k] * (-2 * u3 + 3 * u2) + n * (u3 - u2);
  }
  return out;
}
function armaturePoint(h, n) {
  return h.root.worldToLocal(h.avatar.bone(n).getWorldPosition(vec()));
}
function placeGrip(h, side, local, q, reach, elbow, fingers) {
  const A = h.avatar,
    s = side === 'right' ? -1 : 1;
  const upper = A.bone(side + 'UpperArm'),
    fore = A.bone(side + 'LowerArm'),
    hand = A.bone(side + 'Hand');
  const world = h.root.localToWorld(local.clone());
  const delta = world.clone().sub(upper.getWorldPosition(vec()));
  const maxArm = fore.position.length() + hand.position.length() - 0.0015;
  if (delta.length() > maxArm) world.copy(upper.getWorldPosition(vec())).add(delta.setLength(maxArm));
  RizziRig.twoBoneIK(
    upper,
    fore,
    hand,
    world,
    elbow.applyQuaternion(h.root.quaternion),
    reach,
    1,
    vec(0, s, 0)
  );
  const desired = h.root.quaternion.clone().multiply(q);
  const twist = hand.getWorldQuaternion(new T.Quaternion()).slerp(desired, reach);
  RizziRig.setWorldQuaternion(hand, twist);
  for (const [n, t] of h.grip[side]) A.blendBone(n, t, fingers);
  hand.updateWorldMatrix(true, true);
  return h.root.worldToLocal(hand.localToWorld(vec(-s * 0.058, -0.019, -0.004)));
}
function groundClearance(h, origin, q, length, margin) {
  const start = h.root.localToWorld(origin.clone());
  const axis = vec(0, 0, 1).applyQuaternion(q).applyQuaternion(h.root.quaternion);
  const horiz = Math.hypot(axis.x, axis.z);
  if (horiz < 0.0001) return;
  const desired = axis.clone();
  // Only constrain a downward sweep where the terrain intersects it.
  const endY = surface(start.x + axis.x * length, start.z + axis.z * length);
  if (start.y + axis.y * length >= endY + margin) return;
  const pitch = clamp((endY + margin - start.y) / length, -0.989, 0.815);
  desired.y = pitch;
  const span = sqrt(1 - pitch * pitch) / horiz;
  desired.x *= span;
  desired.z *= span;
  const inv = h.root.quaternion.clone().invert();
  q.premultiply(
    new T.Quaternion().setFromUnitVectors(axis.applyQuaternion(inv), desired.applyQuaternion(inv))
  );
}
function scabbardFrame(h) {
  const A = h.avatar,
    frame = h.handProps;
  const q = h.root.quaternion
    .clone()
    .invert()
    .multiply(A.bone('upperChest').getWorldQuaternion(new T.Quaternion()))
    .multiply(bindChest);
  const pelvis = armaturePoint(h, 'hips');
  const anchor = armaturePoint(h, 'upperChest');
  const hipQ = h.root.quaternion
    .clone()
    .invert()
    .multiply(A.bone('hips').getWorldQuaternion(new T.Quaternion()))
    .multiply(bindChest);
  const tucked = smooth(0.015, 0.599, (h.motion.weights.roll || 0) + (h.motion.weights.slide_loop || 0));
  const off = vec(0.238, -0.207, -0.184 - 0.261 * restCloak(h));
  const leftHip = pelvis.clone().add(off.clone().lerp(off.applyQuaternion(hipQ), tucked));
  frame.scabbard.copy(anchor).add(vec(-0.218, 0.217, -0.177).applyQuaternion(q));
  if (tucked > 0) {
    const mouth = h.root.localToWorld(frame.scabbard.clone());
    frame.scabbard.y += max(0, surface(mouth.x, mouth.z) + 0.122 - mouth.y) * tucked;
  }
  const forward = leftHip.sub(frame.scabbard).normalize();
  frame.axis.setFromUnitVectors(vec(0, 0, 1).applyQuaternion(backAxis), forward).multiply(backAxis);
  groundClearance(h, frame.scabbard, frame.axis, edgeLength, 0.085);
}
function weaponPose(h, g) {
  const frame = h.handProps,
    d = g.duel;
  scabbardFrame(h);
  const amount = d?.draw || 0;
  const base = frame.scabbard,
    q0 = frame.axis;
  frame.pos.copy(base);
  frame.rotation.copy(q0);
  if (amount <= 0.0001) return;
  const target = bladePose(g);
  const shoulder = armaturePoint(h, 'upperChest');
  const y = shoulder.y - 1.179;
  const palm = vec(target[0], target[1] + y, target[2]);
  const aim = guardPose(target[3], target[4], target[5]);
  const out = vec(0, 0, -1).applyQuaternion(q0);
  const rising = base.clone().addScaledVector(out, 0.184);
  const release = smooth(0.24, 0.53, amount);
  const free = smooth(0.492, 0.804, amount);
  const settle = smooth(0.739, 1, amount);
  const contact = smooth(0, 0.244, amount);
  const squeeze = smooth(0.127, 0.281, amount);
  const high = vec(-0.506, 1.423 + y, 0.118);
  const goal = base.clone().lerp(rising, release).lerp(high, free).lerp(palm, settle);
  const outAngle = axisPose([-0.981, 0.082, -0.17], -1.9);
  const q = q0.clone().slerp(outAngle, free).slerp(aim, settle);
  const dbl = smooth(0.168, 0.938, target[6] || 0) * settle;
  if (dbl > 0) {
    const offset = vec(0, 0, -0.112)
      .applyQuaternion(q)
      .sub(offhandOffset.clone().applyQuaternion(q.clone().multiply(handUnder)));
    const delta = goal.clone().add(offset).sub(armaturePoint(h, 'leftUpperArm'));
    const limit =
      h.avatar.bone('leftLowerArm').position.length() + h.avatar.bone('leftHand').position.length() - 0.009;
    if (delta.length() > limit) goal.addScaledVector(delta, dbl * (limit / delta.length() - 1));
  }
  if (amount > 0.811 && !g.p.dive) groundClearance(h, goal, q, edgeLength, 0.064);
  // Wrist and object have exactly the same grip point, even at full reach.
  const wristQ = q.clone().multiply(handOver);
  const wristPos = goal.clone().sub(gripOffset.clone().applyQuaternion(wristQ));
  const up = 1 - smooth(0.466, 0.943, amount);
  const solved = placeGrip(
    h,
    'right',
    wristPos,
    wristQ,
    contact,
    vec(-0.619, -0.846 + 1.01 * up, -0.413 + 0.862 * up),
    squeeze
  );
  frame.pos.copy(base).lerp(solved, smooth(0.222, 0.272, amount));
  frame.rotation.copy(q);
  if (amount > 0.721) {
    const extra = smooth(0.721, 1, amount);
    const low = vec(0.212 + 0.051 * sin(4.32 * g.s.time), 1.021 + y, 0.247);
    const tuck = g.combatRoll ? smooth(0.03, 0.227, g.dodge) * (1 - smooth(0.56, 0.709, g.dodge)) : 0;
    wrist(h, 'left', low.x, low.y, low.z, extra * (1 - tuck), -0.632);
    if (dbl > 0.001) {
      const leftQ = frame.rotation.clone().multiply(handUnder);
      const target = vec(0, 0, -0.112)
        .applyQuaternion(frame.rotation)
        .add(frame.pos)
        .sub(offhandOffset.clone().applyQuaternion(leftQ));
      placeGrip(h, 'left', target, leftQ, dbl, vec(0.584, -0.68, -0.379), dbl);
    }
  }
}
function showSteel(h, g) {
  const d = g.duel,
    v = h.handProps;
  // VRM adds a small gaze twist to the chest after the action solver.
  // Follow the resulting palm even when rolling under a locked target.
  if (d.draw >= 0.272) {
    v.pos.copy(h.root.worldToLocal(h.avatar.bone('rightHand').localToWorld(gripOffset.clone())));
    if (d.draw > 0.811 && !g.p.dive) groundClearance(h, v.pos, v.rotation, edgeLength, 0.049);
  }
  h.sheath.position.copy(v.scabbard);
  h.sheath.quaternion.copy(v.axis);
  h.blade.visible = h.sheath.visible = true;
  h.blade.position.copy(v.pos);
  h.blade.quaternion.copy(v.rotation);
  if (h.bladeShine) h.bladeShine.value = d?.shine || 0;
  h.blade.updateWorldMatrix(true, true);
}
