'use strict';
// Cattle and wolves share a four-beat locomotor rig. The actual meshes,
// proportions, contact points, cadence and load are distinct.
const rugs = [
  '#843624',
  '#804f2e',
  '#3c5561',
  '#652524',
  '#53583e',
  '#495063',
  '#865632',
  '#655744',
  '#884928',
  '#325454',
  '#394134',
  '#663c49',
];
const herdNames = [
  'Искра',
  'Ватрушка',
  'Метель',
  'Брусника',
  'Фисташка',
  'Тучка',
  'Карамель',
  'Плюшка',
  'Зорька',
  'Пенка',
  'Гречка',
  'Сметана',
];
const herdGoods = [
  'копчёный сыр',
  'солонина',
  'соль из рудника',
  'целебная кора',
  'кедровое масло',
  'закалённое стекло',
  'пчелиный воск',
  'шерсть',
  'бочонки смолы',
  'дублёные кожи',
  'рожь',
  'клеймёное серебро',
];

function herdHue(i) {
  return rugs[i % rugs.length];
}
const ungulates = {
  // distance to front hoof, rear hoof, back height, head joint y/z, barrel half-width, leg spread
  pied: [0.265, -0.84, 1.415, 1.363, 0.786, 0.386, 0.181],
  grey: [0.332, -0.847, 1.426, 1.423, 0.772, 0.398, 0.197],
  red: [0.232, -0.828, 1.475, 1.483, 0.765, 0.426, 0.207],
  hill: [0.191, -0.9, 1.237, 1.193, 0.771, 0.329, 0.166],
  young: [0.123, -0.48, 0.821, 0.831, 0.374, 0.179, 0.108],
  hound: [0.604, -0.511, 1.192, 1.052, 0.702, 0.324, 0.198],
};
function livestockKind(h, q = h) {
  if (q.young) return 'young';
  const variant = q.tag ?? h.id;
  return ['pied', 'grey', 'hill', 'red', 'grey', 'red', 'pied', 'hill'][variant % 8];
}
function quadruped(rig) {
  const { key, size } = rig.asset;
  const [front, rear, back, headY, headZ, barrel, width] = ungulates[key];
  const wolf = key === 'hound';
  const low = size[2] * -0.5;
  const hoof = back * 0.067,
    pivot = back * 0.672;
  rig.add('trunk', 'base', 0, 0.676 * back, 0);
  rig.add('neck', 'trunk', 0, headY * 0.812, headZ * 0.53);
  rig.add('head', 'neck', 0, headY, headZ);
  rig.add('tail', 'trunk', 0, back * 0.888, low * 0.81);
  rig.add('tuft', 'tail', 0, back * 0.526, low * 0.958);
  for (let j = 0; j < 4; j++) {
    const s = j % 2 ? 1 : -1,
      f = j < 2,
      z = f ? front : rear;
    const kneeZ = z + (f ? -0.026 : -0.074) * back;
    rig.add('high' + j, 'trunk', s * width, pivot, z + (f ? 0 : 0.061 * back));
    rig.add('knee' + j, 'high' + j, s * width, back * 0.329, kneeZ);
    rig.add('hoof' + j, 'knee' + j, s * width, hoof, z);
  }
  rig.skin((x, y, z) => {
    const rel = y / back;
    const tail =
      smooth(wolf ? rear - 0.137 : low * 0.863, wolf ? rear - 0.311 : low * 0.965, z) *
      (wolf ? 1 : 1 - smooth(0.052, 0.145, abs(x)));
    if (tail > 0 && rel < 0.974) {
      const a = smooth(0.437, 0.637, rel);
      return ['tail', tail * a, 'tuft', tail * (1 - a), 'trunk', 1 - tail];
    }
    const n = smooth(front, headZ * 0.97, z) * smooth(0.332, 0.682, rel);
    if (n > 0) {
      const skull = smooth(headZ * 0.784, headZ * 1.13, z);
      return ['trunk', 1 - n, 'neck', n * (1 - skull), 'head', n * skull];
    }
    const f = z > (front + rear) * 0.5,
      j = (x > 0 ? 1 : 0) + (f ? 0 : 2);
    const axis = f ? front : rear;
    const leg =
      (1 - smooth(0.386, 0.713, rel)) *
      (1 - smooth(0.105, 0.241, abs(z - axis) / back)) *
      (1 - smooth(0.28, 0.476, rel) * (1 - smooth(0.017, 0.111, abs(x) / back)));
    if (leg < 0.002) return ['trunk', 1];
    const calf = 1 - smooth(0.263, 0.426, rel),
      ankle = 1 - smooth(0.066, 0.158, rel);
    return [
      'trunk',
      1 - leg,
      'high' + j,
      leg * (1 - calf),
      'knee' + j,
      leg * calf * (1 - ankle),
      'hoof' + j,
      leg * calf * ankle,
    ];
  });
}

function tackle(v, key, carrying, tint) {
  const [front, rear, back, headY, headZ, width] = ungulates[key];
  const leather = '#412819',
    rub = '#725137',
    brass = '#b99051',
    iron = '#3c3530',
    cloth = tint;
  const gear = leatherwork(v.bones.trunk, 'tack-' + key + carrying + tint, (p) => {
    // Shaped saddle blanket follows the animal's barrel. Two girths
    // carry the pack. Folded edges and individual brass rivets catch light.
    const d = group(p, 0, -0.676 * back, 0);
    const span = width + 0.045;
    const pts = (s, t, z) => [s * span * Math.sin(t), back + 0.043 - (1 - Math.cos(t)) * back * 0.283, z];
    for (const s of [-1, 1]) {
      for (let h = 0; h < 9; h++) {
        const t0 = (1.79 * h) / 9,
          t1 = t0 + 1.79 / 9,
          z0 = -0.79,
          z1 = 0.284;
        clad(quad(d, cloth, pts(s, t0, z0), pts(s, t1, z0), pts(s, t1, z1), pts(s, t0, z1)), dye.weave);
        for (const z of [z0, z1, -0.54, 0.121]) {
          const row = (a) => {
            const v = pts(s, a, z);
            v[0] *= 1.012;
            v[1] += 0.012;
            return v;
          };
          rod(
            d,
            z === z0 || z === z1 ? rub : leather,
            row(t0),
            row(t1),
            z === z0 || z === z1 ? 0.013 : 0.032
          );
        }
      }
      rod(d, brass, pts(s, 1.773, -0.791), pts(s, 1.773, 0.28), 0.012);
      if (carrying) {
        const bag = group(d, s * (span + 0.119), back - 0.188, -0.242);
        bag.rotation.z = -s * 0.071;
        const outline = [
          [-0.282, 0.096, 0.292],
          [-0.245, 0.154, 0.361],
          [0.121, 0.162, 0.397],
          [0.234, 0.133, 0.362],
          [0.261, 0.057, 0.304],
        ];
        lathe(bag, '#503322', outline, 12);
        lathe(
          bag,
          rub,
          [
            [0.071, 0.164, 0.402],
            [0.216, 0.165, 0.386],
            [0.272, 0.088, 0.329],
          ],
          12
        );
        for (const dz of [-0.183, 0.19]) {
          box(bag, leather, s * 0.162, -0.011, dz, 0.024, 0.456, 0.06);
          box(bag, brass, s * 0.182, 0.002, dz, 0.016, 0.091, 0.082);
          box(bag, leather, s * 0.195, 0.002, dz, 0.011, 0.065, 0.052);
          for (const z of [-0.027, 0.027]) rock(bag, brass, s * 0.195, 0.118, dz + z, 0.013);
        }
      }
    }
    const roll = group(d, 0, back + (carrying ? 0.224 : 0.138), carrying ? -0.346 : -0.619);
    const rad = carrying ? 0.218 : 0.114;
    const clothRoll = group(roll);
    clothRoll.rotation.z = PI / 2;
    const felt = carrying ? '#766048' : '#4a382d';
    clad(
      lathe(
        clothRoll,
        felt,
        [
          [-0.419, 0.652 * rad],
          [-0.401, rad * 1.013],
          [-0.321, rad * 1.079],
          [-0.252, rad * 0.92],
          [-0.137, rad * 1.042],
          [0.101, rad * 1.029],
          [0.267, rad * 0.914],
          [0.343, rad * 1.071],
          [0.406, rad],
          [0.431, rad * 0.799],
        ],
        17
      ),
      dye.weave
    );
    for (const s of [-1, 1]) {
      cyl(roll, leather, s * 0.253, 0, 0, rad + 0.011, rad + 0.012, 0.056, 13).rotation.z = PI / 2;
      const spiral = [];
      for (let k = 0; k <= 37; k++) {
        const u = k / 37,
          a = u * 13.57;
        spiral.push([s * (0.423 + 0.009 * u), cos(a) * u * 0.853 * rad, sin(a) * u * 0.842 * rad]);
      }
      line3(roll, '#382a24', spiral, 0.011, 4);
    }
    if (!carrying) {
      lathe(
        d,
        leather,
        [
          [back, 0.224, 0.347],
          [back + 0.086, 0.242, 0.378],
          [back + 0.162, 0.189, 0.297],
        ],
        13
      );
      for (const z of [-0.312, 0.291]) rock(d, rub, 0, back + 0.174, z, 0.219, 0.103, 0.078, 1);
    }
    const collar = group(d, 0, headY * 0.803, headZ * 0.63);
    collar.rotation.x = -0.46;
    const belt = mesh(
      collar,
      geo('collar', () => new T.TorusGeometry(0.33, 0.03, 6, 17)),
      leather
    );
    belt.scale.x = 0.865;
    const chime = group(d, 0, headY * 0.803 - 0.376, headZ * 0.731);
    lathe(
      chime,
      brass,
      [
        [-0.143, 0.097],
        [-0.1, 0.084],
        [0, 0.062],
        [0.037, 0.02],
      ],
      10
    );
    cyl(chime, iron, 0, -0.146, 0, 0.098, 0.097, 0.018, 10);
    rock(chime, iron, 0, -0.178, 0, 0.029);
  });
  return gear;
}

// Link lengths and rest-pose angles are properties of the bind skeleton.
// Sharing the IK formula across the wolf and all five cattle rigs keeps
// the same hoof trajectory at every distance and frame rate.
function hoofChains(b) {
  const links = [];
  for (let j = 0; j < 4; ++j) {
    const high = b['high' + j],
      low = b['knee' + j],
      ankle = b['hoof' + j],
      a = low.userData.rest,
      c = ankle.userData.rest;
    const first = Math.hypot(a.y, a.z),
      second = Math.hypot(c.y, c.z);
    const hinge = Math.atan2(a.z, -a.y);
    links.push({
      high,
      low,
      ankle,
      first,
      second,
      hinge,
      bendRest: Math.atan2(c.z, -c.y) - hinge,
      lengthY: -a.y - c.y,
      lengthZ: c.z + a.z,
      first2: first ** 2,
      second2: second ** 2,
      product: 2 * first * second,
    });
  }
  return links;
}
function animateLegs(rig, phase, moving, gallop, air, bob, grade = 0, pivot = 0) {
  const { asset } = rig;
  const links = (rig.hoofChains ??= hoofChains(rig.bones));
  const y = ungulates[asset.key][2];
  const cow = asset.key !== 'hound';
  const flightLeg = air > 0.1 ? min(1, air) : 0;
  for (let j = 0; j < 4; j++) {
    const side = j % 2 ? -1 : 1,
      forward = j < 2;
    const u = phase + (side > 0 ? 0 : PI * (1 - 0.68 * gallop)) + (forward ? 0 : mix(1.588, 3.47, gallop));
    const chain = links[j],
      { high, low, ankle } = chain;
    // Shorten contact in the gallop. A shaped path gives a more even
    // speed through stance than a swinging pendulum, especially on turns.
    const w = sin(u),
      v = cos(u);
    const contact = cow && v < 0;
    const path = contact ? w * (0.787 + 0.213 * w * w) : w;
    const direction = cow ? 1 - abs(pivot) - side * pivot : 1;
    const footSwing = path * moving * direction;
    const lifted = cow ? max(0, (v + 0.234 * gallop) / (1 + 0.234 * gallop)) : max(0, v);
    const raised = lifted ** (cow ? 1.71 : 1.36) * moving;
    const dy =
      chain.lengthY +
      bob -
      raised * y * (cow ? 0.091 + 0.062 * gallop : 0.131 + 0.116 * gallop) -
      y * 0.154 * flightLeg;
    const dz =
      chain.lengthZ +
      y *
        (footSwing * (cow ? 0.191 + 0.097 * gallop : 0.135 + 0.147 * gallop) +
          (forward ? 0.103 : -0.179) * flightLeg);
    const bend =
      Math.acos(clamp((dy * dy + dz * dz - chain.first2 - chain.second2) / chain.product, -0.935, 0.998)) *
      (forward ? -1 : 1);
    const ang =
      Math.atan2(dz, dy) - Math.atan2(chain.second * sin(bend), chain.first + chain.second * cos(bend));
    high.rotation.set(
      chain.hinge - ang,
      high.rotation.y,
      0.049 * raised * side + (cow ? (forward ? 1 : -1) * pivot * path * 0.184 : 0)
    );
    low.rotation.x = chain.bendRest - bend;
    ankle.rotation.x = -high.rotation.x - low.rotation.x + 0.411 * raised - 0.21 * flightLeg - grade * 0.58;
  }
}
class CowPainter {
  constructor(parent) {
    this.node = group(parent);
    this.stand = new Map();
    this.visibility = new RigVisibility();
    this.wings = buildFins(parent);
    this.obj = new T.Object3D();
    this.shade = instances(
      parent,
      geo('plane', () => new T.PlaneGeometry(1, 1)),
      shadowMat,
      48,
      false
    );
  }
  prepareView(view) {
    const pass = this.visibility;
    if (!pass.begin(view)) return;
    for (const actor of this.stand.values()) pass.check(actor);
    for (const [n, a] of game.actors) if (n !== game.p && !n.dragon) pass.check(a);
    for (const a of game.people.actors) pass.check(a);
  }
  mount(key, q, lead, faction) {
    const rig = rigSurface(key, quadruped),
      root = new ActorGroup();
    this.node.add(root);
    coatAnimal(rig.asset);
    root.add(rig.mesh);
    const buckle = q.young ? null : tackle(rig, key, !lead, herdHue(faction));
    return {
      rig,
      root,
      buckle,
      key,
      lead,
      eyes: cattleEyes(rig, key),
      halter: lead && !q.young ? halter(rig, key) : null,
    };
  }
  draw(herds, p, t, calves = []) {
    const m = this.shade;
    m.count = this.wings.count = 0;
    const look = camera.getWorldDirection(vec());
    for (const v of this.stand.values()) {
      v.used = false;
      v.root.visible = false;
    }
    const show = (h, q, j) => {
      const d = dist(p, q),
        key = livestockKind(h, q),
        lead = j === 0;
      const dot = (q.x - camera.position.x) * look.x + (q.z - camera.position.z) * look.z;
      if (
        d > (q.young ? 35 : lowDetail ? 55 : 88) ||
        (d > 13 && dot < (lowDetail ? 0.03 * d : -6) && p.lift < 5)
      )
        return;
      let item = this.stand.get(q.tag);
      if (item && (item.key !== key || item.lead !== lead)) {
        disposeTree(item.root);
        item = null;
      }
      if (!item) {
        item = this.mount(key, q, lead, h.id);
        this.stand.set(q.tag, item);
      }
      const { root, rig, buckle } = item,
        b = rig.bones;
      root.visible = item.used = true;
      item.lastSeen = t;
      item.eyes.visible = d < (lowDetail ? 6 : 13);
      if (item.eyes.visible) {
        const t0 = (t + 0.539 * q.tag) % (5.17 + 0.612 * sin(q.tag * 2.351));
        item.eyes.morphTargetInfluences[0] = smooth(0.21, 0.331, t0) * smooth(0.521, 0.383, t0);
      }
      const size = q.young ? 0.963 : lead ? 1 : 0.963 + 0.044 * sin(11.1 * q.tag);
      root.scale.setScalar(size);
      const dx = sin(q.yaw) * 0.59,
        dz = cos(q.yaw) * 0.59;
      const tilt =
        (q.wing || 0) > 0.05
          ? -clamp(q.vy * 0.009, -0.21, 0.182)
          : clamp((surface(q.x - dx, q.z - dz) - surface(q.x + dx, q.z + dz)) / 1.29, -0.374, 0.374);
      const base = walkingSurface(q.x, q.z);
      root.position.set(q.x, base + q.lift + 0.011, q.z);
      root.rotation.set(tilt, q.yaw, 0, 'YXZ');
      const gallop = smooth(0.597, 1, q.trot) * smooth(2.416, 7.225, q.gait ?? abs(h.speed || 0));
      const u = t + q.tag * 7.47,
        bob = saddleBob(q, t);
      const air = clamp(q.lift * 1.499, 0, 1);
      if (lowDetail) {
        const e = dist(q, camera.position);
        surfaceDetail(rig, e, lead ? 0.635 : 0.428);
      } else surfaceDetail(rig, d);
      if (buckle) {
        buckle.material = lowDetail ? vertexMat : clothMat;
        detailIndex(buckle.geometry, 0.0267, lowDetail);
      }
      if (item.halter) item.halter.material = lowDetail ? vertexMat : clothMat;
      if (buckle) buckle.visible = d < (lowDetail ? 13 : 36);
      if (item.halter) item.halter.visible = d < (lowDetail ? 12 : 23);
      b.trunk.position.y = b.trunk.userData.rest.y + bob;
      const lean = lead && q === game?.mount ? clamp(q.heading || 0, -3, 3) : 0;
      b.trunk.rotation.set(
        0.017 * sin(q.stride * 2) * q.trot,
        0,
        0.014 * sin(q.stride) * q.trot - 0.021 * lean * gallop
      );
      b.neck.rotation.y = 0.061 * lean;
      const sniff = 0.79 * pow(max(0, sin(0.57 * u)), 8) * (1 - q.trot) * (lead ? 0.17 : 1);
      b.neck.rotation.x = 0.057 + 0.031 * sin(u * 2.658) + 0.056 * q.trot * sin(q.stride * 2) + sniff;
      b.head.rotation.x = 0.036 * cos(u * 1.524) + 0.146 * sniff;
      b.head.rotation.y = (0.036 + 0.221 * (1 - q.trot)) * sin(0.825 * u);
      b.tail.rotation.z = 0.384 * sin(u * 1.9) + 0.26 * sin(u * 2.65);
      b.tuft.rotation.z = 0.364 * sin(u * 2.96 - 0.5);
      if (d < (lowDetail ? 27 : 54) || q.trot > 0.03)
        animateLegs(rig, q.stride, q.trot, gallop, air, bob, tilt, q.pivot);
      if (q.wing > 0.034) paintFins(this.wings, this.obj, q, size, t);
      if (d < 39 && q.lift < 2.28) {
        const a = this.obj;
        a.position.set(q.x, base + 0.041, q.z);
        a.rotation.set(-PI / 2 + tilt, q.yaw, 0, 'YXZ');
        a.scale.set(1.333 * size, 2.65 * size, 1);
        a.updateMatrix();
        m.setMatrixAt(m.count++, a.matrix);
      }
    };
    for (const h of herds) {
      show(h, h, 0);
      h.cows.forEach((q, j) => show(h, q, j + 1));
    }
    for (const q of calves) show(q, q, 0);
    for (const [tag, v] of this.stand)
      if (!v.used && t - v.lastSeen > 14 && v.root.parent) {
        disposeTree(v.root);
        this.stand.delete(tag);
      }
    m.instanceMatrix.needsUpdate = this.wings.instanceMatrix.needsUpdate = true;
  }
  dispose() {
    this.stand.clear();
  }
}

// A shoulder camera on foot can otherwise look directly into the rolls of
// a following animal. Test a short swept capsule through each body, horns
// and cargo. Raise the boom above the nearest obstruction, then ease down
// without moving the herd, the player's aim, or the collision world.
function herdClearance(g, dt) {
  const p = g.p,
    eye = camera.position;
  let rise = 0;
  if (!inside && !g.mount && !g.opening && !g.restView && !p.gliding && g.caravans?.live) {
    const vx = eye.x - p.x,
      vz = eye.z - p.z;
    const length2 = max(0.04, vx * vx + vz * vz),
      radius2 = length2 + 5 * sqrt(length2) + 5;
    const focus = walkingSurface(p.x, p.z) + p.lift + 1.035;
    const measure = (q, lead) => {
      const dx = q.x - p.x,
        dz = q.z - p.z;
      if (dx * dx + dz * dz > radius2) return;
      const y = walkingSurface(q.x, q.z) + q.lift;
      const xDir = sin(q.yaw),
        zDir = cos(q.yaw);
      function sample(u, h, half) {
        const x = dx + u * xDir,
          z = dz + u * zDir,
          t = (vx * x + vz * z) / length2;
        if (t < 0.071 || t > 1.36) return;
        const at = clamp(t, 0, 1);
        const side2 = (x - at * vx) ** 2 + (z - at * vz) ** 2;
        if (side2 > half * half) return;
        const margin = (1 - smooth(0.18, 1, side2 / (half * half))) * smooth(0.071, 0.249, t);
        const missing = y + h - mix(focus, eye.y, at);
        if (missing > 0) rise = max(rise, margin * min(1.96, missing / max(0.27, at)));
      }
      sample(-0.759, 1.684, 1.024);
      sample(-0.261, lead ? 1.839 : 2.086, 1.072);
      sample(0.218, 1.784, 0.964);
      sample(0.854, 1.733, 0.765);
    };
    for (const h of g.caravans.live) {
      measure(h, true);
      for (const q of h.cows) measure(q, false);
    }
  }
  const previous = g.clearance || 0;
  const value = dt > 0 ? mix(previous, rise, 1 - Math.exp(-dt * (rise > previous ? 17.81 : 4.328))) : rise;
  return (g.clearance = value > 0.002 ? value : 0);
}
