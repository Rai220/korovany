'use strict';

// Length, sweep and elevation of the three phalanges of each supporting finger.
// Angles are in the unmirrored wing plane. Folding rotates the bones, preserving their lengths.
const sargatDigits = [
  [
    [1.85, 1.62, 1.56],
    [-0.12, -0.29, -0.49],
    [0.08, -0.09, -0.16],
    [-1.37, -1.84, -2.0],
    [0.06, -0.14, -0.38],
  ],
  [
    [1.76, 1.6, 1.56],
    [-0.38, -0.65, -0.91],
    [0.1, -0.1, -0.19],
    [-1.35, -1.71, -1.88],
    [0.03, -0.25, -0.40],
  ],
  [
    [1.72, 1.52, 1.46],
    [-0.71, -0.98, -1.25],
    [0.07, -0.12, -0.2],
    [-1.36, -1.62, -1.78],
    [-0.08, -0.27, -0.4],
  ],
  [
    [1.6, 1.45, 1.32],
    [-1.04, -1.37, -1.63],
    [0.06, -0.17, -0.23],
    [-1.39, -1.57, -1.71],
    [-0.16, -0.36, -0.47],
  ],
  [
    [1.47, 1.35, 1.18],
    [-1.42, -1.72, -1.94],
    [0.02, -0.18, -0.24],
    [-1.41, -1.54, -1.67],
    [-0.28, -0.42, -0.52],
  ],
];
const sargatV = () => new THREE.Vector3();
const sargatMix = (a, b, u) => a + (b - a) * u;

function sargatWingSkeleton(side) {
  return {
    side,
    shoulder: sargatV(),
    elbow: sargatV(),
    wrist: sargatV(),
    flank: sargatV(),
    rays: Array.from({ length: 8 }, () => Array.from({ length: 4 }, sargatV)),
    thumb: Array.from({ length: 4 }, sargatV),
    axis: sargatV(),
    pole: sargatV(),
    sampleA: sargatV(),
    sampleB: sargatV(),
    tangent: sargatV(),
    across: sargatV(),
    normal: sargatV(),
  };
}

function sargatWingBones(w, spread, flap, time) {
  const s = w.side,
    open = clamp((spread - 0.08) / 0.92, 0, 1),
    fold = 1 - open;
  // A small differential in the lift of the two wrists banks the creature without throwing the shoulders apart.
  const bank = 0.07 * s * open * Math.sin(time * 1.73 + 0.42);
  const wrist = w.wrist.set(
    s * sargatMix(1.19, 3.84, open),
    sargatMix(3.29, 3.52, open) + flap * (0.42 + 1.06 * open) + bank,
    sargatMix(0.44, 1.59, open) - 0.19 * flap * open,
  );
  w.shoulder.set(s * 0.71, 2.61, 0.6);
  w.flank.set(s * 0.54, 1.91, -1.54);
  const axis = w.axis.subVectors(wrist, w.shoulder),
    dist = axis.length();
  axis.multiplyScalar(1 / dist);
  const humerus = 2.0,
    forearm = 2.44,
    along = (dist * dist + humerus * humerus - forearm * forearm) / (2 * dist);
  const pole = w.pole.set(s * sargatMix(0.10, 0.32, open), sargatMix(-0.06, -0.36, open), -1);
  pole.addScaledVector(axis, -pole.dot(axis)).normalize();
  w.elbow
    .copy(w.shoulder)
    .addScaledVector(axis, along)
    .addScaledVector(pole, Math.sqrt(Math.max(0, humerus * humerus - along * along)));

  const velocity = Math.cos(time * 3.6),
    delayed = open * (0.61 * flap - 0.24 * velocity);
  for (let i = 0; i < 5; i++) {
    const chain = w.rays[i],
      [lengths, openAz, openEl, foldAz, foldEl] = sargatDigits[i];
    chain[0].copy(wrist);
    for (let j = 0; j < 3; j++) {
      // At the top of a stroke the wrist brakes before the outer fingers; they then feather on recovery.
      const az =
        sargatMix(foldAz[j], openAz[j], open) -
        (0.09 * open * velocity * (j + 1)) / 3 +
        0.028 * open * Math.sin(time * 1.7 + 0.21 * i) * j;
      const el =
        sargatMix(foldEl[j], openEl[j], open) +
        delayed * (0.16 + 0.29 * j) * (1 - 0.12 * i) +
        0.034 * fold * Math.sin(time * 1.45 + 0.5 * j + 0.17 * i);
      const length = lengths[j],
        radial = Math.cos(el) * length;
      chain[j + 1].set(
        chain[j].x + s * Math.cos(az) * radial,
        chain[j].y + Math.sin(el) * length,
        chain[j].z + Math.sin(az) * radial,
      );
    }
  }
  // The inner membrane runs to the flank, then turns back along the elbow to the shoulder.
  const inner = w.rays[5],
    edge = w.rays[6];
  inner[0].copy(wrist);
  inner[3].copy(w.flank);
  inner[1].copy(wrist).lerp(w.flank, 0.33);
  inner[1].y += 0.12;
  inner[2].copy(wrist).lerp(w.flank, 0.67);
  inner[2].x += s * 0.15;
  edge[0].copy(wrist);
  edge[1].copy(wrist).lerp(w.elbow, 0.7);
  edge[2].copy(w.elbow);
  edge[3].copy(w.shoulder);
  const leading = w.rays[7];
  leading[0].copy(wrist);
  leading[3].copy(w.shoulder);
  leading[1].copy(wrist).lerp(w.shoulder, 0.34);
  leading[1].z += 0.16;
  leading[2].copy(wrist).lerp(w.shoulder, 0.67);
  leading[2].z += 0.19;
  const thumb = w.thumb;
  thumb[0].copy(wrist);
  thumb[1].copy(wrist).add(w.axis.set(s * 0.08, 0.16, 0.10));
  thumb[2].copy(thumb[1]).add(w.axis.set(s * 0.17, 0.13, 0.10));
  thumb[3].copy(thumb[2]).add(w.axis.set(s * 0.18, -0.15, 0.10));
}

// All fingers, arm muscles and horn tips are lofted into just two dynamic draws per wing.
function sargatWingTubes(paths, material, side) {
  const sides = 10,
    positions = [],
    normals = [],
    uv = [],
    indices = [];
  const cos = Array.from({ length: sides + 1 }, (_, i) => Math.cos((i * 2 * Math.PI) / sides));
  const sin = Array.from({ length: sides + 1 }, (_, i) => Math.sin((i * 2 * Math.PI) / sides));
  for (const path of paths) {
    path.start = positions.length / 3;
    for (let k = 0; k < path.points.length; k++)
      for (let i = 0; i <= sides; i++) {
        const here = path.start + k * (sides + 1) + i;
        positions.push(0, 0, 0);
        normals.push(0, 1, 0);
        uv.push(i / sides, path.distance[k]);
        if (i && k) indices.push(here - sides - 2, here - sides - 1, here, here - sides - 2, here, here - 1);
      }
  }
  const geometry = new THREE.BufferGeometry();
  for (const [name, data] of [
    ['position', positions],
    ['normal', normals],
  ])
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(data, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(side * 3, 2.6, -0.6), 9);
  return { mesh, paths, cos, sin, sides };
}

function sargatTubePath(points, radii, flatten = 1) {
  return { points, radii, flatten, distance: points.map((_, i) => (i / (points.length - 1)) * 1.6) };
}
function sargatWriteTubes(w, tubes) {
  const { geometry } = tubes.mesh,
    pos = geometry.attributes.position.array,
    norm = geometry.attributes.normal.array;
  for (const { start, points, radii, flatten } of tubes.paths) {
    let out = start * 3;
    for (let k = 0; k < points.length; k++) {
      const p = points[k],
        axis = w.tangent
          .subVectors(points[Math.min(points.length - 1, k + 1)], points[Math.max(0, k - 1)])
          .normalize();
      const across = w.across.set(axis.z, 0, -axis.x);
      if (across.lengthSq() < 0.00001) across.set(1, 0, 0);
      across.normalize();
      const normal = w.normal.crossVectors(axis, across).normalize(),
        r = radii[k];
      for (let i = 0; i <= tubes.sides; i++) {
        const c = tubes.cos[i],
          s = tubes.sin[i],
          ss = s * flatten;
        pos[out] = p.x + r * (c * across.x + ss * normal.x);
        pos[out + 1] = p.y + r * (c * across.y + ss * normal.y);
        pos[out + 2] = p.z + r * (c * across.z + ss * normal.z);
        const n = s / flatten,
          inverse = 1 / Math.sqrt(c * c + n * n);
        norm[out++] = (across.x * c + normal.x * n) * inverse;
        norm[out++] = (across.y * c + normal.y * n) * inverse;
        norm[out++] = (across.z * c + normal.z * n) * inverse;
      }
    }
  }
  geometry.attributes.position.needsUpdate = true;
  geometry.attributes.normal.needsUpdate = true;
}

function sargatFillSpars(w) {
  const h = w.shoulder,
    e = w.elbow,
    p = w.wrist,
    pectoral = w.armPath;
  pectoral[0].copy(h).addScaledVector(w.axis.set(-w.side, 0.15, 0.22), 0.23);
  pectoral[1].copy(h);
  pectoral[2].copy(h).lerp(e, 0.22);
  pectoral[3].copy(h).lerp(e, 0.5);
  pectoral[4].copy(h).lerp(e, 0.83);
  pectoral[5].copy(e);
  pectoral[6].copy(e).lerp(p, 0.18);
  pectoral[7].copy(e).lerp(p, 0.43);
  pectoral[8].copy(e).lerp(p, 0.77);
  pectoral[9].copy(p);
  for (let j = 1; j < 5; j++) pectoral[j].x += w.side * 0.09 * Math.sin((j * Math.PI) / 5);
  for (let i = 0; i < 5; i++) {
    const ray = w.rays[i],
      contour = w.fingerPaths[i],
      nail = w.tipPaths[i];
    contour[0].copy(ray[0]);
    for (let j = 0; j < 3; j++) {
      contour[j * 3 + 1].copy(ray[j]).lerp(ray[j + 1], 0.26);
      contour[j * 3 + 1].y += 0.018;
      contour[j * 3 + 2].copy(ray[j]).lerp(ray[j + 1], 0.89);
      contour[j * 3 + 3].copy(ray[j + 1]);
    }
    nail[0].copy(ray[3]).lerp(ray[2], 0.033);
    w.axis.subVectors(ray[3], ray[2]).normalize();
    nail[1].copy(ray[3]);
    nail[2].copy(nail[1]).addScaledVector(w.axis, 0.095);
    nail[3].copy(nail[2]).addScaledVector(w.axis, 0.083);
    nail[3].y -= 0.071;
  }
}

const sargatRadialSteps = 15,
  sargatPanelSteps = 7;
function sargatWebMesh(mat, side) {
  const rad = sargatRadialSteps,
    spans = sargatPanelSteps * 7;
  const p = [0, 0, 0],
    uv = [0.5, 0],
    colors = [0.56, 0.5, 0.48],
    idx = [];
  const tri = (a, b, c) => (side > 0 ? idx.push(a, b, c) : idx.push(a, c, b));
  for (let j = 1; j <= rad; j++)
    for (let i = 0; i <= spans; i++) {
      const id = p.length / 3,
        t = j / rad,
        v = i / sargatPanelSteps;
      const translucent = Math.sin(Math.PI * (v % 1)) ** 0.55 * Math.sin(Math.PI * t * 0.94) ** 0.34;
      p.push(0, 0, 0);
      uv.push(0.1 + v * 0.36, t * 1.2);
      colors.push(0.71 + 0.28 * translucent, 0.65 + 0.32 * translucent, 0.62 + 0.32 * translucent);
      if (!i) continue;
      if (j === 1) tri(0, id - 1, id);
      else {
        tri(id - spans - 2, id - 1, id);
        tri(id - spans - 2, id, id - spans - 1);
      }
    }
  const geo = cryptGeo(p, uv, idx);
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.attributes.position.setUsage(THREE.DynamicDrawUsage);
  geo.attributes.normal.setUsage(THREE.DynamicDrawUsage);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(side * 3, 2.6, -0.6), 9);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
function sargatRayPoint(ray, t, out) {
  const f = Math.min(2.999999, t * 3),
    k = Math.floor(f);
  return out.copy(ray[k]).lerp(ray[k + 1], f - k);
}
function sargatWebPoint(w, panel, t, v, spread, flap, time, out) {
  const ridge = Math.sin(v * Math.PI),
    span = Math.min(1, spread),
    fold = 1 - span;
  // A scallop shortens the free trailing edge; the web remains sewn to every phalanx and to the flank.
  const r = t * (1 - ridge * t * t * t * (panel < 5 ? 0.12 : 0.045));
  sargatRayPoint(w.rays[panel], r, w.sampleA);
  sargatRayPoint(w.rays[panel + 1], r, w.sampleB);
  out.copy(w.sampleA).lerp(w.sampleB, v);
  const chord = Math.sin(r * Math.PI),
    outer = 1 - panel / 8;
  const camber = ridge * (0.1 + 0.17 * span - 0.055 * flap) * chord;
  const ripple =
    Math.sin(t * 12 - v * 1.3 - time * 4.1 + panel * 0.62) * 0.045 * span * outer * t * t * ridge;
  const pleat = Math.sin(v * Math.PI * 3 + t * 0.65) * ridge * Math.min(1, r * 2) * (0.18 * fold) * outer;
  out.y += camber + ripple - 0.07 * ridge * r * r + pleat;
  out.x += w.side * fold * pleat * 0.65;
}

function buildDragonWing(body, m, side) {
  const w = sargatWingSkeleton(side);
  w.g = cryptJoint(body, side < 0 ? 'Левое крыло' : 'Правое крыло');
  const nodes = (n) => Array.from({ length: n }, sargatV);
  w.armPath = nodes(10);
  w.fingerPaths = Array.from({ length: 5 }, () => nodes(10));
  w.tipPaths = Array.from({ length: 5 }, () => nodes(4));
  const arms = [
    sargatTubePath(w.armPath, [0.31, 0.43, 0.395, 0.34, 0.219, 0.21, 0.235, 0.206, 0.105, 0.132], 0.78),
  ];
  const tips = [sargatTubePath(w.thumb.slice(1), [0.099, 0.075, 0.004], 0.8)];
  arms.push(sargatTubePath(w.thumb.slice(0, 2), [0.132, 0.1], 0.89));
  for (let i = 0; i < 5; i++) {
    const width = i === 0 ? 0.145 : 0.104 - i * 0.008;
    arms.push(
      sargatTubePath(
        w.fingerPaths[i],
        [1, 0.85, 0.62, 0.74, 0.58, 0.42, 0.49, 0.37, 0.2, 0.17].map((r) => r * width),
        0.8,
      ),
    );
    tips.push(sargatTubePath(w.tipPaths[i], [width * 0.23, width * 0.32, width * 0.18, 0.003], 0.73));
  }
  w.hide = sargatWingTubes(arms, dragonSurface('hide'), side);
  w.horns = sargatWingTubes(tips, dragonSurface('horn'), side);
  w.web = sargatWebMesh(dragonSurface('membrane'), side);
  w.geo = w.web.geometry;
  w.g.add(w.hide.mesh, w.horns.mesh, w.web);
  w.g.userData.dragonWing = true;
  shapeWing(w, 0.12, 0, 0);
  return w;
}

function shapeWing(w, spread, flap, time = w.time || 0) {
  w.time = time;
  sargatWingBones(w, spread, flap, time);
  sargatFillSpars(w);
  sargatWriteTubes(w, w.hide);
  sargatWriteTubes(w, w.horns);
  const pos = w.geo.attributes.position.array;
  pos[0] = w.wrist.x;
  pos[1] = w.wrist.y;
  pos[2] = w.wrist.z;
  let k = 3;
  for (let j = 1; j <= sargatRadialSteps; j++)
    for (let i = 0; i <= sargatPanelSteps * 7; i++) {
      const panel = Math.min(6, Math.floor(i / sargatPanelSteps)),
        v = i / sargatPanelSteps - panel;
      sargatWebPoint(w, panel, j / sargatRadialSteps, v, spread, flap, time, w.axis);
      pos[k++] = w.axis.x;
      pos[k++] = w.axis.y;
      pos[k++] = w.axis.z;
    }
  w.geo.attributes.position.needsUpdate = true;
  w.geo.computeVertexNormals();
}

// The arrow samples the same posed fingers and cambered membrane as the renderer.
// This deliberately does not depend on render cadence: an arrow can arrive between two distant animation frames.
const sargatCollisionWings = [];
function sargatTriangleY(a, b, c, x, z) {
  const ax = b.x - a.x,
    az = b.z - a.z,
    bx = c.x - a.x,
    bz = c.z - a.z,
    det = ax * bz - az * bx;
  if (Math.abs(det) < 0.00001) return null;
  const u = ((x - a.x) * bz - (z - a.z) * bx) / det,
    v = (ax * (z - a.z) - az * (x - a.x)) / det;
  return u >= -0.001 && v >= -0.001 && u + v <= 1.001 ? a.y + (b.y - a.y) * u + (c.y - a.y) * v : null;
}
function sargatWingSurface(d, x, z) {
  if (d.lift < 2 || Math.abs(x) < 0.7 || Math.abs(x) > 9.25 || z > 2.45 || z < -5.0) return null;
  const side = x < 0 ? -1 : 1,
    idx = side < 0 ? 0 : 1,
    w = (sargatCollisionWings[idx] ||= sargatWingSkeleton(side));
  const spread = dragonFlightSpread(d, clamp(1 - d.left / d.span, 0, 1));
  const flap =
    clamp(d.lift / 3, 0, 1) *
    Math.sin(d.anim * 3.6) *
    (d.mode === 'descend' || d.mode === 'orbit' ? 0.76 : 0.94);
  const radial = 9,
    spans = 7 * 3,
    stride = spans + 1;
  if (!w.grid) w.grid = Array.from({ length: (radial + 1) * stride }, sargatV);
  if (w.anim !== d.anim || w.flap !== flap || w.spread !== spread) {
    w.anim = d.anim;
    w.flap = flap;
    w.spread = spread;
    sargatWingBones(w, spread, flap, d.anim);
    for (let j = 0; j <= radial; j++)
      for (let i = 0; i <= spans; i++) {
        const panel = Math.min(6, Math.floor(i / 3));
        sargatWebPoint(w, panel, j / radial, i / 3 - panel, spread, flap, d.anim, w.grid[j * stride + i]);
      }
  }
  for (let j = 1; j <= radial; j++)
    for (let i = 1; i <= spans; i++) {
      const k = j * stride + i,
        a = w.grid[k - stride - 1],
        b = w.grid[k - 1],
        c = w.grid[k],
        e = w.grid[k - stride];
      if (
        x < Math.min(a.x, b.x, c.x, e.x) ||
        x > Math.max(a.x, b.x, c.x, e.x) ||
        z < Math.min(a.z, b.z, c.z, e.z) ||
        z > Math.max(a.z, b.z, c.z, e.z)
      )
        continue;
      const y = sargatTriangleY(a, b, c, x, z) ?? sargatTriangleY(a, c, e, x, z);
      if (y !== null) return y - 0.1 + 0.05 * z;
    }
  return null;
}

// A four-toed digitigrade foot. Long flexor tendons cross the hock and each digit
// has a movable proximal joint, distal joint, toe pad and hooked keratin ungual.
function sargatLegJoint(parent, name, x, y, z) {
  const bone = new THREE.Bone();
  bone.name = name;
  bone.position.set(x, y, z);
  parent.add(bone);
  return bone;
}
function sargatLeg(parent, m, s, back) {
  const hide = dragonSurface('hide'),
    belly = dragonSurface('belly'),
    horn = dragonSurface('horn');
  const hip = sargatLegJoint(
    parent,
    back ? 'Тазобедренный сустав' : 'Лопатка',
    s * (back ? 0.57 : 0.62),
    back ? 1.93 : 2.19,
    back ? -1.11 : 0.88,
  );
  hip.rotation.order = 'ZXY';
  const y1 = back ? -0.75 : -0.88,
    z1 = back ? 0.55 : -0.44,
    x1 = s * (back ? 0.37 : 0.31);
  const y2 = back ? -0.73 : -0.81,
    z2 = back ? -0.78 : 0.41,
    x2 = s * (back ? 0.1 : 0.11);
  const y3 = back ? -0.42 : -0.38,
    z3 = back ? 0.36 : 0.18;
  const rows = (bone, material, coords, sides = 13, aspect = 0.91) =>
    cryptSweep(bone, material, coords, sides, 3, aspect);
  const knee = sargatLegJoint(hip, back ? 'Колено' : 'Локоть', x1, y1, z1);
  const ankle = sargatLegJoint(knee, back ? 'Скакательный сустав' : 'Запястье', x2, y2, z2);
  const foot = sargatLegJoint(ankle, 'Плюсна', 0, y3, z3);
  const digits = [];
  if (back) {
    rows(
      hip,
      hide,
      [
        [-s * 0.11, 0.23, -0.12, 0.32],
        [s * 0.1, 0.04, -0.09, 0.5],
        [s * 0.25, -0.25, 0.12, 0.475],
        [s * 0.34, -0.56, 0.35, 0.34],
        [x1, y1, z1, 0.23],
      ],
      20,
    );
    // Vastus lateralis and gluteal mass cover the femur and blend into the knee.
    rows(
      hip,
      hide,
      [
        [s * 0.12, 0.17, -0.17, 0.22],
        [s * 0.32, -0.05, -0.09, 0.31],
        [s * 0.4, -0.36, 0.19, 0.235],
        [x1, y1 + 0.04, z1, 0.13],
      ],
      15,
      0.78,
    );
    rows(
      knee,
      hide,
      [
        [0, 0.08, 0.04, 0.22],
        [s * 0.05, -0.12, -0.07, 0.293],
        [s * 0.12, -0.35, -0.28, 0.272],
        [s * 0.11, -0.55, -0.54, 0.163],
        [x2, y2, z2, 0.122],
      ],
      16,
    );
    rows(
      knee,
      belly,
      [
        [s * 0.04, -0.13, -0.19, 0.14],
        [s * 0.13, -0.33, -0.46, 0.145],
        [s * 0.15, -0.55, -0.73, 0.085],
        [x2, y2 + 0.055, z2 - 0.12, 0.069],
      ],
      12,
      0.67,
    );
  } else {
    rows(
      hip,
      hide,
      [
        [-s * 0.09, 0.32, 0.095, 0.24],
        [s * 0.08, 0.13, 0.075, 0.39],
        [s * 0.19, -0.17, -0.05, 0.382],
        [s * 0.26, -0.55, -0.23, 0.272],
        [x1, y1, z1, 0.198],
      ],
      19,
    );
    rows(
      hip,
      hide,
      [
        [s * 0.13, 0.2, 0.05, 0.15],
        [s * 0.29, -0.07, 0.01, 0.21],
        [s * 0.34, -0.42, -0.15, 0.166],
        [x1, y1 + 0.085, z1, 0.11],
      ],
      14,
      0.8,
    );
    rows(
      knee,
      hide,
      [
        [0, 0.07, -0.08, 0.179],
        [s * 0.035, -0.13, -0.06, 0.235],
        [s * 0.095, -0.3, 0.02, 0.224],
        [s * 0.11, -0.56, 0.25, 0.16],
        [x2, y2, z2, 0.124],
      ],
      16,
    );
    rows(
      knee,
      belly,
      [
        [s * 0.1, -0.21, -0.045, 0.101],
        [s * 0.16, -0.42, 0.09, 0.104],
        [s * 0.15, -0.62, 0.26, 0.067],
        [x2, y2, z2, 0.055],
      ],
      11,
      0.66,
    );
  }
  // Heel spur, Achilles tendon and metatarsal end in the fan of weight-bearing toes.
  rows(
    ankle,
    hide,
    [
      [0, 0.07, -0.06, 0.132],
      [s * 0.018, -0.025, -0.019, 0.15],
      [s * 0.025, y3 * 0.46, z3 * 0.26, 0.114],
      [0, y3, z3, 0.148],
    ],
    14,
  );
  rows(
    ankle,
    belly,
    [
      [s * 0.035, 0.09, -0.12, 0.073],
      [s * 0.055, -0.045, -0.115, 0.078],
      [s * 0.045, y3 * 0.58, z3 * 0.13, 0.053],
      [0, y3 + 0.01, z3 - 0.06, 0.061],
    ],
    10,
    0.76,
  );
  rows(
    foot,
    hide,
    [
      [0, 0.025, -0.11, 0.141],
      [0, 0.032, 0.014, 0.177],
      [0, 0.012, 0.14, 0.123],
    ],
    15,
    0.59,
  );
  const fan = [
    [-0.57, 0.4],
    [-0.08, 0.49],
    [0.51, 0.42],
    [2.55, 0.225],
  ];
  for (let index = 0; index < fan.length; index++) {
    const [yaw, len] = fan[index],
      outer = index === 3,
      lateral = outer ? 0.09 : (index - 1) * 0.094;
    const toe = sargatLegJoint(
      foot,
      outer ? 'Прибылой палец' : 'Палец ' + (index + 1),
      s * lateral,
      outer ? 0.059 : 0.023,
      outer ? -0.031 : 0.06,
    );
    toe.rotation.order = 'YXZ';
    toe.rotation.y = s * yaw;
    const end = sargatLegJoint(toe, 'Дистальная фаланга', 0, -0.035, len * 0.54);
    const radius = outer ? 0.064 : 0.084;
    rows(
      toe,
      hide,
      [
        [0, 0, -0.032, radius],
        [0, 0.007, 0.056, radius * 1.13],
        [0, -0.006, len * 0.31, radius * 0.83],
        [0, -0.035, len * 0.54, radius * 0.72],
      ],
      11,
      0.7,
    );
    rows(
      end,
      hide,
      [
        [0, 0, -0.034, radius * 0.73],
        [0, 0.016, 0.019, radius * 0.8],
        [0, 0.013, len * 0.22, radius * 0.52],
      ],
      11,
      0.7,
    );
    // A raised knuckle and recurved, laterally flattened tip remain distinct in silhouette.
    rows(
      end,
      horn,
      [
        [0, 0.017, len * 0.14, radius * 0.63],
        [0, 0.045, len * 0.29, radius * 0.57],
        [0, 0.043, len * 0.41, radius * 0.4],
        [0, 0.013, len * 0.5, radius * 0.22],
        [0, -0.017, len * 0.535, 0.004],
      ],
      11,
      0.78,
    );
    digits.push({ toe, end, yaw: s * yaw, outer });
  }
  return {
    s,
    back,
    hip,
    knee,
    ankle,
    foot,
    digits,
    x1,
    x2,
    y1,
    z1,
    y2,
    z2,
    y3,
    z3,
    l1: Math.hypot(y1, z1),
    l2: Math.hypot(y2, z2),
    a1: Math.atan2(z1, -y1),
    a2: Math.atan2(z2, -y2),
    contact: sargatV(),
    lock: sargatV(),
    anchor: false,
    groundPitch: 0,
  };
}

function sargatPlant(rig, leg, phase, gait, weight, load) {
  const { hip, knee, ankle, foot, contact } = leg;
  const zRest = hip.position.z + leg.z1 + leg.z2 + leg.z3;
  const stride = 0.58 * gait,
    cycle = (((phase / (2 * Math.PI)) % 1) + 1) % 1;
  // For the first 62% of the stride the pad carries weight and stays at its world-space landing point.
  const swing = clamp((cycle - 0.62) / 0.38, 0, 1),
    eased = swing * swing * (3 - 2 * swing);
  const offset = (cycle < 0.62 ? 1 - (2 * cycle) / 0.62 : -1 + 2 * eased) * stride;
  const lift = 0.35 * gait * Math.sin(Math.PI * swing);
  contact.set(hip.position.x + leg.x1 + leg.x2, 0, zRest + offset);
  rig.g.localToWorld(contact);
  const wantLock = gait > 0.05 && cycle < 0.62 && weight > 0.92;
  if (wantLock && leg.anchor && Math.hypot(leg.lock.x - contact.x, leg.lock.z - contact.z) < 0.87) {
    contact.x = leg.lock.x;
    contact.z = leg.lock.z;
  } else if (wantLock) leg.lock.copy(contact);
  leg.anchor = wantLock;
  const floor = rig.rangeFloor || walkingSurface;
  const floorY = floor(contact.x, contact.z);
  const heelTurn = rig.g.rotation.y;
  const aheadY = floor(contact.x + 0.34 * Math.sin(heelTurn), contact.z + 0.34 * Math.cos(heelTurn));
  const pitch = clamp(-Math.atan2(aheadY - floorY, 0.34) - rig.g.rotation.x, -0.42, 0.42);
  contact.y = floorY + 0.06 + lift;
  rig.body.worldToLocal(contact);
  const metAngle = (leg.back ? 0.12 : -0.06) * Math.sin(phase) * gait + 0.24 * load;
  let y = contact.y - hip.position.y - (leg.y3 * Math.cos(metAngle) - leg.z3 * Math.sin(metAngle));
  const z = contact.z - hip.position.z - (leg.y3 * Math.sin(metAngle) + leg.z3 * Math.cos(metAngle));
  const lateral = contact.x - hip.position.x - leg.x1 - leg.x2,
    sideAngle = clamp(Math.atan2(lateral, -y), -0.34, 0.34);
  hip.rotation.z = sargatMix(hip.rotation.z, sideAngle, weight);
  y = -Math.hypot(y, lateral);
  const limit = leg.l1 + leg.l2 - 0.004;
  // Small slope correction only when full extension cannot reach a sharp join between terrain samples.
  const ext = clamp(Math.abs(y) / Math.sqrt(Math.max(0.04, limit * limit - z * z)), 1, 1.2);
  hip.scale.y = 1 + (ext - 1) * weight;
  y /= ext;
  const dist = clamp(Math.hypot(y, z), Math.abs(leg.l1 - leg.l2) + 0.001, limit);
  const phi =
    Math.atan2(z, -y) +
    (leg.back ? 1 : -1) *
      Math.acos(clamp((leg.l1 ** 2 + dist ** 2 - leg.l2 ** 2) / (2 * leg.l1 * dist), -1, 1));
  const kneePhi = Math.atan2(z - Math.sin(phi) * leg.l1, -y - Math.cos(phi) * leg.l1);
  const hp = leg.a1 - phi,
    kn = leg.a2 - kneePhi - hp;
  hip.rotation.x = sargatMix(hip.rotation.x, hp, weight);
  knee.rotation.x = sargatMix(knee.rotation.x, kn, weight);
  ankle.rotation.x = sargatMix(ankle.rotation.x, metAngle - hp - kn, weight);
  foot.rotation.x = sargatMix(foot.rotation.x, pitch - metAngle + 0.25 * lift, weight);
  return lift;
}
function animateSargatLegs(rig, d, gait, footBeat, air, fall) {
  const stage = d.rangeStage,
    dive = stage === 'dive',
    grip = stage === 'pin' || stage === 'tear';
  const u = d.span ? clamp(1 - d.left / d.span, 0, 1) : 0;
  for (const leg of rig.legs) {
    // A walk follows a lateral sequence of footfalls; a charge brings the rear feet up in a bounding pair.
    const phase =
      footBeat + (leg.s > 0 ? Math.PI : 0) + (leg.back ? (d.mode === 'charge' ? 0.76 : Math.PI * 0.69) : 0);
    const wave = Math.sin(phase),
      reach = dive ? terrainFade(0.28, 0.88, u) : 0,
      load = grip ? 1 : 0;
    leg.hip.scale.set(1, 1, 1);
    leg.hip.rotation.x =
      gait * 0.41 * wave + air * (leg.back ? -0.82 : 0.86) - fall * 0.33 - reach * (leg.back ? 0.18 : 1.35);
    leg.hip.rotation.z = leg.s * (-0.071 * air + fall * 0.36 + load * 0.08);
    leg.knee.rotation.x =
      -0.35 * gait * Math.max(0, -wave) +
      air * (leg.back ? 1.39 : -1.55) +
      0.48 * fall +
      reach * (leg.back ? -0.45 : 1.15);
    leg.ankle.rotation.x = 0.1 * gait * wave + air * (leg.back ? -0.83 : 0.79) + 0.13 * fall - reach * 0.26;
    leg.foot.rotation.x = air * 0.31 * (1 - reach) + fall * 0.24;
    let swing = 0;
    if (air < 0.98 && fall < 0.045) swing = sargatPlant(rig, leg, phase, gait, 1 - air, load);
    else leg.anchor = false;
    const curl = clamp(air * (0.83 - 0.83 * reach) + load * 0.75 + swing * 0.72 + fall * 0.46, 0, 1);
    for (let i = 0; i < leg.digits.length; i++) {
      const { toe, end, yaw, outer } = leg.digits[i];
      toe.rotation.y = yaw * (1 + 0.23 * reach - 0.39 * curl);
      toe.rotation.x =
        (outer ? -0.09 : 0.025) + curl * (outer ? 0.74 : 0.54) + 0.027 * Math.sin(phase + i) * air;
      end.rotation.x = 0.04 + curl * (outer ? 0.71 : 0.9);
    }
  }
}
// Keep all pads and claws independently articulated while rendering the four legs in three draws.
function sargatBatchLegs(body, legs) {
  const bones = [],
    batches = new Map(),
    removed = [];
  body.updateWorldMatrix(true, true);
  const inverse = new THREE.Matrix4().copy(body.matrixWorld).invert(),
    transform = new THREE.Matrix4();
  const normal = new THREE.Matrix3(),
    v = sargatV();
  for (const { hip } of legs)
    hip.traverse((bone) => {
      if (!bone.isBone) return;
      const joint = bones.length;
      bones.push(bone);
      for (const piece of bone.children) {
        if (!piece.isMesh) continue;
        const mat = piece.material,
          geo = piece.geometry;
        if (!batches.has(mat)) batches.set(mat, { p: [], n: [], uv: [], j: [], w: [], ix: [] });
        const batch = batches.get(mat),
          start = batch.p.length / 3;
        transform.multiplyMatrices(inverse, piece.matrixWorld);
        normal.getNormalMatrix(transform);
        for (let i = 0; i < geo.attributes.position.count; i++) {
          v.fromBufferAttribute(geo.attributes.position, i).applyMatrix4(transform);
          batch.p.push(v.x, v.y, v.z);
          v.fromBufferAttribute(geo.attributes.normal, i).applyMatrix3(normal).normalize();
          batch.n.push(v.x, v.y, v.z);
          batch.uv.push(geo.attributes.uv.getX(i), geo.attributes.uv.getY(i));
          batch.j.push(joint, 0, 0, 0);
          batch.w.push(1, 0, 0, 0);
        }
        for (const id of geo.index.array) batch.ix.push(start + id);
        removed.push(piece);
      }
    });
  for (const piece of removed) {
    piece.removeFromParent();
    piece.geometry.dispose();
  }
  const skeleton = new THREE.Skeleton(bones);
  for (const [mat, b] of batches) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(b.j, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(b.w, 4));
    geo.setIndex(b.ix);
    const mesh = new THREE.SkinnedMesh(geo, mat);
    mesh.name = 'Лапы Саргата';
    body.add(mesh);
    mesh.bind(skeleton, body.matrixWorld);
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.1, 0), 4.5);
    mesh.castShadow = mesh.receiveShadow = true;
  }
}
function createSargatAppendages(body, m) {
  const legs = [];
  for (const side of [-1, 1]) for (const back of [false, true]) legs.push(sargatLeg(body, m, side, back));
  sargatBatchLegs(body, legs);
  return { legs, wings: [buildDragonWing(body, m, -1), buildDragonWing(body, m, 1)] };
}
