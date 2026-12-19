'use strict';
// A renderer traversal otherwise walks the entire skeleton of every guard
// and animal, even in another village. Keep the root transform current.
// Explicit getWorldPosition / updateWorldMatrix walks made by IK still
// visit the requested bones, and showing a rig updates the whole tree.
class ActorGroup extends T.Group {
  updateMatrixWorld(force) {
    if (this.visible || !this.parent) super.updateMatrixWorld(force);
    else this.updateWorldMatrix(false, false, force);
  }
}

// The loose sphere on an articulated mesh can still touch the view even
// when a whole cow is behind the rider's camera. Keep one bind-space box
// for every influencing bone. With nonnegative skin weights a posed point
// lies in the convex hull of those transformed boxes. Reject a draw only
// when *all* its boxes are outside the same plane, including a guard band.
const jointBoxes = new WeakMap();
function skinBounds(m) {
  const g = m.geometry;
  const cached = jointBoxes.get(g);
  if (cached) return cached;
  const { position, skinIndex, skinWeight } = g.attributes;
  const boxes = m.skeleton.bones.map(() => new T.Box3());
  const v = vec();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    for (let j = i * 4; j < i * 4 + 4; j++)
      if (skinWeight.array[j] > 0) boxes[skinIndex.array[j]].expandByPoint(v);
  }
  const active = [];
  for (let i = 0; i < boxes.length; i++) {
    const box = boxes[i];
    if (box.isEmpty()) continue;
    box.applyMatrix4(m.skeleton.boneInverses[i]);
    active.push({ i, lo: box.min, hi: box.max });
  }
  jointBoxes.set(g, active);
  return active;
}
function behindClipPlane(m, plane) {
  const { x, y, z } = plane.normal;
  for (const { i, lo, hi } of skinBounds(m)) {
    const e = m.skeleton.bones[i].matrixWorld.elements;
    const dx = e[0] * x + e[1] * y + e[2] * z,
      dy = e[4] * x + e[5] * y + e[6] * z,
      dz = e[8] * x + e[9] * y + e[10] * z;
    const d =
      plane.constant +
      e[12] * x +
      e[13] * y +
      e[14] * z +
      dx * (dx < 0 ? lo.x : hi.x) +
      dy * (dy < 0 ? lo.y : hi.y) +
      dz * (dz < 0 ? lo.z : hi.z);
    if (d >= -0.025) return false;
  }
  return true;
}
class RigVisibility {
  constructor() {
    this.clip = new T.Matrix4();
    this.frustum = new T.Frustum();
    this.sphere = new T.Sphere();
    this.excluded = [];
  }
  begin(view) {
    // Changing a camera, quality tier or pose must immediately restore
    // the full mesh. Keep weapons, saddles, reins and eyes independent.
    for (const m of this.excluded) m.layers.enable(0);
    this.excluded.length = 0;
    if (!lowDetail || view.layers.mask !== 1) return false;
    view.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(
      this.clip.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse)
    );
    return true;
  }
  check(actor) {
    if (!actor.root.visible) return;
    const m = actor.rig?.mesh;
    if (!m || m.layers.mask !== 1 || m.userData.detail === 2 || !m.boundingSphere) return;
    m.updateWorldMatrix(true, false);
    const s = this.sphere.copy(m.boundingSphere).applyMatrix4(m.matrixWorld);
    let edge = 0;
    const planes = this.frustum.planes;
    for (let i = 0; i < 6; i++) {
      const d = planes[i].distanceToPoint(s.center);
      if (d < -s.radius) return; // handled by the renderer's own sphere test
      if (d < s.radius) edge |= 1 << i;
    }
    if (!edge) return;
    m.updateWorldMatrix(false, true);
    for (let i = 0; i < 6; i++)
      if (edge & (1 << i) && behindClipPlane(m, planes[i])) {
        m.layers.disable(0);
        this.excluded.push(m);
        return;
      }
  }
}

// A shared articulated rig. Local +Z is the direction the character faces.
const liveries = [
  ['#23604a', '#103632', '#42815a', '#c8954e', '#eac984', '#46281e', '#75452a', '#a9ced0'],
  ['#235192', '#162c56', '#4386be', '#c08a43', '#ffdc85', '#352631', '#73442d', '#9dafb8'],
  ['#82213a', '#32162b', '#bf3b37', '#ae6930', '#ffb854', '#251724', '#563335', '#474359'],
  ['#a16931', '#533632', '#c79c53', '#b78752', '#f1ce8c', '#512e23', '#975d38', '#a1aab2'],
  ['#393148', '#1d192d', '#79647c', '#947155', '#daa571', '#261d2b', '#553740', '#717484'],
];
const artCache = new Map();
function rigid(p, key, build) {
  if (!artCache.has(key)) {
    const temp = group();
    build(temp);
    const m = bake(temp);
    m.geometry.userData.shared = true;
    artCache.set(key, m.geometry);
  }
  return mesh(p, artCache.get(key), vertexMat);
}
function blade(p, livery) {
  const gold = livery[4],
    iron = livery[7];
  rod(p, '#37242b', [0, 0, -0.19], [0, 0, 0.13], 0.029);
  rock(p, gold, 0, 0, -0.19, 0.046);
  rod(p, gold, [-0.15, 0, 0.14], [0.15, 0, 0.14], 0.033);
  for (let s of [-1, 1]) {
    rock(p, gold, s * 0.15, 0, 0.14, 0.043, 0.037, 0.038);
    quad(p, iron, [0, 0.03, 0.18], [0.062 * s, 0, 0.17], [0.035 * s, 0, 0.91], [0, 0.016, 1.12]);
    quad(p, '#d5e2de', [0, -0.03, 0.18], [0.062 * s, 0, 0.17], [0.035 * s, 0, 0.91], [0, 0.016, 1.12]);
  }
  rock(p, gold, 0, 0, 0.16, 0.08, 0.047, 0.09);
  rock(p, livery[2], 0, 0.04, 0.16, 0.035, 0.021, 0.055);
}
function bow(p, L, detail) {
  for (let s of [-1, 1]) {
    const curve = [
      [0, 0, 0],
      [0, 0.16 * s, 0.024],
      [0, 0.3 * s, 0.002],
      [0, 0.57 * s, -0.118],
      [0, 0.73 * s, -0.128],
      [0, 0.82 * s, -0.075],
    ];
    line3(p, L[5], curve, [0.027, 0.037, 0.033, 0.024, 0.014, 0.008], 8);
    line3(
      p,
      L[3],
      curve.map(([x, y, z]) => [x + 0.002, y, z + 0.013]),
      [0.02, 0.029, 0.02, 0.011, 0.007, 0.003]
    );
    rod(p, L[4], [0, 0, -0.221], curve.at(-1), 0.0041, 0.0041, 4);
    rod(p, L[4], [0, 0.106 * s, 0.014], [0, 0.179 * s, 0.023], 0.034, 0.039);
    if (detail) {
      rod(p, L[4], [0, 0.525 * s, -0.095], [0, 0.561 * s, -0.109], 0.028, 0.028);
      line3(
        p,
        L[4],
        [
          [0, 0.14 * s, 0.06],
          [0, 0.21 * s, 0.109],
          [0, 0.34 * s, 0.082],
          [0, 0.41 * s, 0.041],
        ],
        [0.024, 0.014, 0.009, 0.001]
      );
      line3(
        p,
        L[3],
        [
          [0, 0.68 * s, -0.12],
          [0, 0.727 * s, -0.18],
          [0, 0.8 * s, -0.2],
        ],
        [0.016, 0.011, 0.001]
      );
    }
  }
}
// Local axes are measured at the waist, neck, hip, and shoulder of
// each source mesh, after bottom trims and metre conversion.
const castRig = {
  // Centre X/Z, neck Y, neck Z, shoulder half-span, leg half-span, volume of coat
  ranger: [0, -0.014, 1.482, 0.014, 0.211, 0.141, 0.132],
  legion: [0.047, -0.057, 1.623, -0.012, 0.227, 0.169, 0.123],
  ash: [0.079, -0.106, 1.716, -0.051, 0.246, 0.238, 0.184],
  rogue: [0.018, 0.02, 1.393, 0.182, 0.216, 0.383, 0.164],
  pilgrim: [0.136, -0.163, 1.582, -0.108, 0.227, 0.192, 0.146],
  queen: [0, -0.024, 1.53, 0.016, 0.181, 0.157, 0.115],
  lord: [0.031, -0.069, 1.701, -0.026, 0.255, 0.184, 0.142],
  dusk: [0.043, -0.047, 1.546, 0.043, 0.191, 0.245, 0.096],
  iron: [0.018, -0.004, 1.553, 0.031, 0.193, 0.159, 0.121],
  sage: [0.041, -0.064, 1.511, -0.031, 0.196, 0.122, 0.143],
  priest: [0, 0.019, 1.483, 0.087, 0.196, 0.139, 0.181],
  farmer: [-0.096, -0.041, 1.431, 0.028, 0.213, 0.157, 0.121],
  maid: [-0.016, -0.015, 1.401, 0.011, 0.198, 0.129, 0.147],
  mystic: [0, 0.005, 1.507, 0.042, 0.191, 0.132, 0.177],
  norse: [-0.048, -0.047, 1.528, 0.008, 0.213, 0.163, 0.162],
  forge: [0.091, -0.155, 1.46, -0.063, 0.282, 0.21, 0.231],
  dealer: [-0.021, -0.06, 1.476, 0.033, 0.286, 0.194, 0.228],
  seer: [0.058, -0.041, 1.479, 0.027, 0.192, 0.147, 0.178],
  widow: [0.051, 0.188, 1.528, 0.271, 0.201, 0.131, 0.165],
  deserter: [0.011, 0.045, 1.557, 0.087, 0.246, 0.181, 0.163],
};
const draped = new Set(['sage', 'maid', 'mystic', 'priest', 'seer', 'widow', 'dealer']);
function skinFighter(map, record) {
  for (const [j, g] of map.asset.meshes.entries()) {
    const [raw, hooks] = record.levels[j],
      src = unitsToBytes(raw);
    if (hooks) {
      const cuts = new Uint16Array(unitsToBytes(hooks).buffer);
      const old = g.index.array,
        index = new Uint16Array(old.length - 3 * cuts.length);
      let cursor = 0;
      for (let i = 0; i < old.length; i += 3) {
        if (cuts[cursor] === i / 3) {
          cursor++;
          continue;
        }
        for (let k = 0; k < 3; k++) index[i - 3 * cursor + k] = old[i + k];
      }
      g.setIndex(new T.BufferAttribute(index, 1));
    }
    const count = g.attributes.position.count;
    if (src.length !== 8 * count) throw Error('Проверьте версию сетки ' + map.asset.key);
    const joints = record.names.map((key) => map.names[key]);
    const ids = new Uint8Array(count * 4),
      weights = new Float32Array(count * 4);
    for (let i = 0; i < count; i++)
      for (let k = 0; k < 4; k++) {
        ids[4 * i + k] = joints[src[8 * i + k]];
        weights[4 * i + k] = src[8 * i + k + 4] / 255;
      }
    g.setAttribute('skinIndex', new T.BufferAttribute(ids, 4));
    g.setAttribute('skinWeight', new T.BufferAttribute(weights, 4));
  }
  // Each of the three levels is now resident on the shared mesh.
  record.levels = null;
}
function biped(map) {
  bindBody(map);
  // The armoured tabard used to follow the rigid pelvis to its lower
  // edge. A short extra joint lets the cloth gather on an uphill boot.
  if (!['lord', 'queen'].includes(map.asset.key)) return;
  const seat = map.joints[map.names.hip].rest;
  const anchor = seat.y - 0.107;
  map.add('hem', 'hip', seat.x, anchor, seat.z);
  for (const g of map.asset.meshes) {
    const { skinIndex, position } = g.attributes;
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) > anchor) continue;
      for (let j = i * 4; j < i * 4 + 4; j++)
        if (skinIndex.array[j] === map.names.hip) skinIndex.array[j] = map.names.hem;
    }
  }
}
function bindBody(map) {
  const { key } = map.asset;
  const record = window.actorJoints[key];
  const [ax, az, neck, headZ] = record?.fit[0] || castRig[key];
  const shoulder = castRig[key][4],
    step = record?.fit[0][4] || castRig[key][5],
    robe = castRig[key][6];
  const waist = neck * 0.593;
  map.add('hip', 'base', ax, waist, az);
  map.add('spine', 'hip', ax, waist + 0.087, az);
  map.add('chest', 'spine', ax, neck - 0.241, az);
  map.add('neck', 'chest', ax, neck, headZ);
  map.add('skull', 'neck', ax, neck + 0.059, headZ);
  map.add('cape', 'chest', ax, neck - 0.154, az - 0.169);
  for (let s of [-1, 1]) {
    if (record) {
      const [arm, elbow, wrist] = record.fit[s < 0 ? 1 : 2];
      map.add('arm' + s, 'chest', ...arm);
      map.add('forearm' + s, 'arm' + s, ...elbow);
      map.add('wrist' + s, 'forearm' + s, ...wrist);
    } else {
      map.add('arm' + s, 'chest', ax + s * shoulder, neck - 0.107, az);
      map.add('forearm' + s, 'arm' + s, ax + s * shoulder * 1.394, neck - 0.387, az + 0.039);
      map.add('wrist' + s, 'forearm' + s, ax + s * shoulder * 1.62, neck - 0.624, az + 0.086);
    }
    map.add('thigh' + s, 'hip', ax + s * step * 0.697, waist, az);
    map.add('calf' + s, 'thigh' + s, ax + s * step, 0.498, az + 0.018);
    map.add('foot' + s, 'calf' + s, ax + s * step, 0.121, az);
  }
  if (record) return skinFighter(map, record);
  map.skin((x, y, z) => {
    const d = x - ax,
      u = abs(d),
      s = d > 0 ? 1 : -1,
      depth = z - az;
    const h = y / neck;
    const carries = [
      key === 'ranger' && z > 0.098 && abs(y - 0.879) < 0.155,
      key === 'legion' &&
        ((s > 0 && u > 0.266 && depth > 0.068 && y < 1.56 && y > 0.664) ||
          (s < 0 && u > 0.369 && y < 0.991 && y > 0.137)),
      key === 'lord' && u > 0.355 && (s < 0 || depth > 0.032) && y > 0.279,
      key === 'iron' &&
        ((s > 0 && u > 0.272 && depth > 0.039 && y < 1.29 && y > 0.633) ||
          (s < 0 && u > 0.283 && y < 0.91 && y > 0.241)),
      key === 'ash' && s > 0 && depth > 0.13 && u > 0.132 && y > 0.729 && h < 0.87,
      key === 'norse' && s > 0 && u > 0.294 && h < 0.833 && h > 0.36,
      key === 'farmer' && s > 0 && u > 0.312 && depth > 0.042,
      key === 'widow' && s < 0 && u > 0.437 && z > 0.283,
      key === 'sage' && s < 0 && u > 0.296 && depth > 0.139,
      (key === 'mystic' || key === 'seer') && s < 0 && u > 0.297 && depth > 0.14,
      key === 'forge' && depth > 0.296 && y > 0.526 && y < 1.317,
      key === 'pilgrim' && s < 0 && u > 0.273 && depth > 0.211 && y < 1.084,
      key === 'deserter' && depth > 0.245 && y < 1.047 && y > 0.213,
    ];
    if (carries.includes(true)) {
      const handle = key === 'deserter' || key === 'ranger' || key === 'forge' ? -1 : s;
      return ['wrist' + handle, 1];
    }
    if (h > 0.93 && u < 0.237) {
      const mask = smooth(0.935, 1.023, h),
        head = smooth(neck, neck + 0.089, y);
      return ['chest', 1 - mask, 'neck', mask * (1 - head), 'skull', mask * head];
    }
    if (
      (['iron', 'ash', 'norse', 'widow', 'seer'].includes(key) && depth < -0.168 && h < 0.951) ||
      (key === 'ranger' && y > 0.917 && depth < -0.113)
    )
      return ['cape', 1];
    if (
      h < 0.531 &&
      u > 0.391 &&
      y > 0.14 &&
      ['ash', 'dusk', 'queen', 'iron'].includes(key) &&
      depth > -0.113
    )
      return ['wrist' + s, 1];
    if (u > shoulder * 0.693 && h < 1.218 && h > (draped.has(key) ? 0.482 : 0.495)) {
      const hand = smooth(neck - 0.487, neck - 0.689, y),
        elbow = smooth(neck - 0.319, neck - 0.478, y);
      const w = smooth(max(robe * 0.861, shoulder * 0.69), shoulder * 1.187, u) * smooth(0.467, 0.554, h);
      if (w > 0.001)
        return [
          'chest',
          1 - w,
          'arm' + s,
          w * (1 - elbow),
          'forearm' + s,
          w * elbow * (1 - hand),
          'wrist' + s,
          w * elbow * hand,
        ];
    }
    if (y < waist + 0.102) {
      const leg =
        smooth(waist + 0.072, waist - 0.193, y) *
        (draped.has(key) ? 0.457 * smooth(0.019, 0.223, u) : smooth(0.023, 0.133, u));
      const knee = smooth(0.589, 0.421, y),
        foot = smooth(0.227, 0.094, y);
      return [
        'hip',
        1 - leg,
        'thigh' + s,
        leg * (1 - knee),
        'calf' + s,
        leg * knee * (1 - foot),
        'foot' + s,
        leg * knee * foot,
      ];
    }
    return weighted('spine', 'chest', smooth(waist + 0.038, neck - 0.214, y));
  });
  map.asset.meshes.forEach((m, j) => relaxSkin(m, map.joints.length, [9, 4, 2][j]));
}
// Characters under a helmet use the same walk, brace and recoil as residents.
// A planted foot lingers on the ground longer than the lifting foot.
function makeActor(f, elite = false, profile = null, id = 0, kind = 'merchant', visualKey = null) {
  const key =
    visualKey ||
    profile?.model ||
    (elite
      ? ['dusk', 'lord', 'ash', 'pilgrim'][f]
      : f === 1 && id % 3 === 2
        ? 'queen'
        : f === 4 && kind === 'bandit' && id % 2 === 1
          ? 'deserter'
          : ['ranger', 'legion', 'ash', 'pilgrim', 'rogue'][f]);

  const rig = rigSurface(key, biped),
    b = rig.bones;
  const root = new ActorGroup(),
    body = group(root);
  body.add(rig.mesh);
  const edge = actorEdge(rig, key);
  const arms = [1, -1].map((d) => ({ arm: b['arm' + d], fore: b['forearm' + d] }));
  const legs = [b.thigh1, b['thigh-1']],
    knees = [b.calf1, b['calf-1']];
  const skull = b.skull,
    identity = profile;
  const avatar = profile ? regionalFace(rig, profile) : null;
  const viseme = { value: vec(1, 0, 0) };
  const reach = key === 'rogue' || key === 'dusk' ? 1.27 : 1;
  const cloak = draped.has(key),
    staff = ['sage', 'seer', 'mystic', 'farmer', 'widow'].includes(key);
  const carried = ['forge', 'ranger', 'deserter'].includes(key);

  function pose(t = 0, run = 0, hit = 0, guard = false, ranged = false, wounds, dead = 0, lift = 0) {
    const d = dist(root.position, camera.position);
    if (profile) avatar.lod(d);
    else surfaceDetail(rig, d, 1.036);
    const drive = smooth(0.016, 0.86, run) * (1 - dead),
      beat = sin(t),
      phase = (clock + 0.28 * f + (profile?.id || 0)) * 0.972;
    const breath = sin(phase * 2.11),
      impact = sin(PI * hit),
      pitch = sin(hit * TAU);
    const collapse = smooth(0, 1, dead);
    b.cape.scale.y = 1;
    if (b.hem) b.hem.scale.y = 1;
    body.position.set(0, 0.006 + 0.116 * collapse, 0);
    body.rotation.set(collapse * 1.464 + 0.021 * drive, 0, 0.063 * collapse);
    b.hip.position.y =
      b.hip.userData.rest.y +
      0.008 * breath +
      0.045 * drive * abs(beat) -
      0.081 * impact -
      0.117 * (wounds?.leg === 1 ? 1 : 0);
    b.hip.rotation.set(0.049 * drive, -beat * 0.13 * drive, 0.049 * drive * cos(t));
    b.spine.rotation.set(0.09 * drive + 0.171 * impact, 0.23 * beat * drive - 0.364 * pitch, 0.017 * breath);
    b.chest.rotation.set(0.039 + 0.021 * breath, 0.04 * cos(phase), -0.023 * drive * beat);
    b.cape.rotation.set(
      0.078 * breath + 0.173 * drive + 0.037 * climate.wind.value * sin(phase * 4.37),
      0.041 * sin(phase),
      0
    );
    b.neck.rotation.set(-0.087 * drive, -0.076 * beat * drive, 0);
    skull.rotation.set(0.022 * breath + 0.141 * collapse, 0.071 * sin(phase), 0.019 * cos(phase));
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1;
      const swing = beat * s * drive;
      const flex = max(0, s * cos(t)) * drive;
      legs[i].rotation.set(
        -0.459 * swing - 0.342 * flex - 0.266 * lift - 0.12 * collapse,
        0,
        0.04 * s * flex * reach
      );
      knees[i].rotation.set(0.737 * flex + 0.247 * lift + 0.28 * collapse, 0, 0);
      b['foot' + s].rotation.set(0.28 * swing - 0.11 * flex, 0, 0);
      const free = staff || carried ? 0.216 : 1;
      arms[i].arm.rotation.set(
        0.429 * swing * free - 0.046 * breath - 0.469 * impact,
        0,
        s * (0.036 - 0.023 * breath + 0.039 * drive + 0.113 * impact)
      );
      arms[i].fore.rotation.set(-0.073 * free - 0.238 * drive * free - 0.217 * impact, 0, 0);
      b['wrist' + s].rotation.set(0, 0, 0);
    }
    arms[1].arm.rotation.x -= 0.81 * impact + 0.431 * pitch;
    arms[1].fore.rotation.y = 0.611 * pitch;
    if (guard) arms[0].arm.rotation.x -= 0.881;
    if (wounds?.arm === 1) arms[1].arm.rotation.z = 0.193;
    if (avatar && ui?.conversation?.actor?.root !== root) perform(false);
  }
  const actor = {
    root,
    body,
    pose,
    rig,
    arms,
    legs,
    knees,
    skull,
    perform,
    viseme,
    identity,
    greet,
    avatar,
    edge,
    delivery: avatar ? newPerformance(profile.id) : null,
  };
  function perform(close) {
    if (avatar) expressActor(actor, close);
  }
  function greet(v) {
    const i = staff && key === 'farmer' ? 1 : 0;
    const w = carried || key === 'legion' || key === 'norse' ? 0.26 : 0.73;
    arms[i].arm.rotation.x -= w * v;
    arms[i].fore.rotation.x -= 1.17 * w * v;
  }
  return actor;
}
