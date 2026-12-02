'use strict';

// Axial stations are measured in the boss's own metre grid. Width, dorsal height and
// ventral depth are independent so the ribs, sternum and nape have different profiles.
const sargatAxialStations = [
  [-5.84, 1.72, 0.004, 0.006, 0.006],
  [-5.58, 1.73, 0.043, 0.062, 0.045],
  [-5.14, 1.74, 0.095, 0.12, 0.089],
  [-4.66, 1.73, 0.139, 0.182, 0.13],
  [-4.12, 1.74, 0.205, 0.246, 0.177],
  [-3.57, 1.78, 0.282, 0.315, 0.23],
  [-2.98, 1.83, 0.347, 0.372, 0.28],
  [-2.48, 1.88, 0.416, 0.422, 0.34],
  [-2.03, 1.9, 0.54, 0.53, 0.42],
  [-1.57, 1.95, 0.7, 0.66, 0.55],
  [-1.22, 1.98, 0.75, 0.67, 0.585],
  [-0.83, 2.0, 0.67, 0.61, 0.525],
  [-0.41, 2.03, 0.63, 0.65, 0.575],
  [0.01, 2.06, 0.75, 0.74, 0.77],
  [0.4, 2.1, 0.84, 0.82, 0.89],
  [0.76, 2.15, 0.9, 0.86, 0.92],
  [1.04, 2.19, 0.82, 0.8, 0.82],
  [1.26, 2.27, 0.69, 0.72, 0.73],
  [1.49, 2.4, 0.563, 0.595, 0.648],
  [1.75, 2.57, 0.463, 0.515, 0.568],
  [1.97, 2.73, 0.386, 0.433, 0.46],
  [2.17, 2.87, 0.315, 0.362, 0.39],
  [2.4, 2.96, 0.276, 0.285, 0.299],
  [2.57, 3.0, 0.24, 0.228, 0.24],
  [2.71, 3.03, 0.137, 0.15, 0.145],
  [2.8, 3.02, 0.03, 0.046, 0.04],
];
const sargatHeadStations = [
  [-0.62, 0.081, 0.045, 0.081, 0.06],
  [-0.49, 0.112, 0.3, 0.259, 0.211],
  [-0.36, 0.122, 0.48, 0.35, 0.26],
  [-0.22, 0.13, 0.555, 0.381, 0.268],
  [-0.06, 0.132, 0.55, 0.348, 0.237],
  [0.13, 0.125, 0.492, 0.291, 0.18],
  [0.3, 0.098, 0.454, 0.239, 0.152],
  [0.49, 0.084, 0.378, 0.21, 0.139],
  [0.69, 0.085, 0.326, 0.177, 0.115],
  [0.86, 0.085, 0.348, 0.195, 0.12],
  [0.995, 0.088, 0.338, 0.18, 0.115],
  [1.094, 0.077, 0.267, 0.129, 0.097],
  [1.165, 0.052, 0.143, 0.068, 0.062],
  [1.198, 0.04, 0.019, 0.015, 0.012],
];
const sargatJawStations = [
  [-0.105, 0.006, 0.06, 0.061, 0.061],
  [0.025, 0.006, 0.259, 0.111, 0.14],
  [0.18, -0.015, 0.421, 0.112, 0.19],
  [0.34, -0.045, 0.444, 0.102, 0.18],
  [0.52, -0.062, 0.407, 0.086, 0.142],
  [0.74, -0.05, 0.349, 0.079, 0.102],
  [0.96, -0.036, 0.293, 0.064, 0.078],
  [1.14, -0.017, 0.29, 0.066, 0.082],
  [1.263, -0.013, 0.249, 0.06, 0.072],
  [1.326, -0.006, 0.126, 0.047, 0.049],
  [1.348, 0.004, 0.025, 0.016, 0.014],
];
function sargatProfile(rows, z) {
  let i = 0;
  while (i < rows.length - 2 && rows[i + 1][0] < z) i++;
  const a = rows[i],
    b = rows[i + 1],
    p = rows[Math.max(0, i - 1)],
    n = rows[Math.min(rows.length - 1, i + 2)];
  const span = b[0] - a[0],
    t = THREE.MathUtils.clamp((z - a[0]) / span, 0, 1),
    u = t * t,
    h = u * t;
  return a.slice(1).map((val, k) => {
    const j = k + 1,
      da = (b[j] - p[j]) / (b[0] - p[0]),
      db = (n[j] - a[j]) / (n[0] - a[0]);
    return (
      (2 * h - 3 * u + 1) * val + (h - 2 * u + t) * da * span + (-2 * h + 3 * u) * b[j] + (h - u) * db * span
    );
  });
}
const sargatBell = (x, center, width) => Math.exp(-(((x - center) / width) ** 2));
const sargatSigned = (v, e) => Math.sign(v) * Math.abs(v) ** e;
function sargatBodyPoint(z, a) {
  const [cy, w, up, down] = sargatProfile(sargatAxialStations, z),
    c = Math.cos(a),
    s = Math.sin(a);
  const side = Math.abs(c),
    shoulder = sargatBell(z, 0.76, 0.56),
    hips = sargatBell(z, -1.38, 0.52);
  const ribs =
    sargatBell(z, 0.025, 0.84) * Math.cos(17 * z + 2.9 * s + 0.5 * Math.cos(5 * s)) * 0.018 * side ** 3;
  const lat = 0.09 * shoulder * sargatBell(s, 0.24, 0.36) + 0.085 * hips * sargatBell(s, 0.02, 0.43);
  const nape = sargatBell(z, 1.88, 0.52);
  const neckTendon = 0.045 * nape * side * (0.5 + 0.5 * Math.cos(10 * (s - 0.1) - z * 0.98));
  const width = w * (1 + ribs + lat + neckTendon);
  const ridge = 0.075 * sargatBell(side, 0, 0.22) * Math.max(0, s) * Math.min(1, w / 0.3);
  const breast = 0.095 * shoulder * Math.min(0, s) * sargatBell(c, 0, 0.46);
  const softBelly =
    0.04 * Math.sin(18 * z - 3 * Math.abs(c)) * Math.min(0, s) * sargatBell(z, 0.1, 1.0) * Math.abs(s) ** 4;
  return [
    sargatSigned(c, 0.91) * width,
    cy + sargatSigned(s, 0.94) * (s > 0 ? up : down) + ridge + breast + softBelly,
    z,
  ];
}
function sargatSkullPoint(z, a) {
  const [cy, w, up, down] = sargatProfile(sargatHeadStations, z),
    c = Math.cos(a),
    s = Math.sin(a),
    side = Math.abs(c);
  const socket = sargatBell(z, 0.072, 0.157) * sargatBell(s, 0.34, 0.25);
  const buttress = 0.061 * sargatBell(z, -0.12, 0.27) * sargatBell(s, 0.74, 0.22);
  const maxilla = 0.036 * sargatBell(z, 0.3, 0.23) * sargatBell(s, -0.49, 0.3);
  const naris = sargatBell(z, 0.929, 0.092) * sargatBell(s, 0.46 + (z - 0.929) * 0.61, 0.139);
  const noseCrest = 0.049 * sargatBell(z, 0.74, 0.41) * sargatBell(side, 0.39, 0.14) * Math.max(0, s);
  const temple = 0.028 * sargatBell(z, -0.29, 0.23) * Math.cos(s * 11 + z * 7) * side * side;
  const palate =
    0.077 *
    sargatBell(z, 0.14, 0.51) *
    THREE.MathUtils.smoothstep(-s, 0.56, 0.96) *
    (1 - 0.46 * sargatBell(c, 0, 0.17));
  return [
    sargatSigned(c, 0.77) * (w - 0.063 * socket + buttress + maxilla + temple - 0.046 * naris),
    cy + sargatSigned(s, 0.88) * (s > 0 ? up : down) + noseCrest + palate - 0.026 * naris,
    z,
  ];
}
function sargatJawPoint(z, a) {
  const [y, w, up, down] = sargatProfile(sargatJawStations, z),
    c = Math.cos(a),
    s = Math.sin(a);
  const chin = 0.025 * sargatBell(z, 0.36, 0.39) * sargatBell(Math.abs(c), 0.61, 0.18) * Math.max(0, -s);
  return [sargatSigned(c, 0.79) * w, y + sargatSigned(s, 0.82) * (s > 0 ? up : down) - chin, z];
}
const sargatSkinPalette = new WeakMap();
function sargatTinted(m) {
  if (!sargatSkinPalette.has(m)) {
    const result = m.clone();
    result.vertexColors = true;
    sargatSkinPalette.set(m, result);
  }
  return sargatSkinPalette.get(m);
}
// Store surfaces in material runs. Teeth, osteoderms and horn sheaths retain their UVs and
// smooth normals but do not cost a draw call for every individual piece.
class SargatSculpt {
  constructor(parent, name, skin = null) {
    this.parent = parent;
    this.name = name;
    this.skin = skin;
    this.parts = new Map();
  }
  patch(material, rows, cols, point, options = {}) {
    let part = this.parts.get(material);
    if (!part) {
      part = { pos: [], uv: [], col: [], ix: [], seams: [], weights: [], bones: [] };
      this.parts.set(material, part);
    }
    const first = part.pos.length / 3;
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      for (let i = 0; i <= cols; i++) {
        const u = i / cols,
          v = point(t, u),
          p = v.p || v;
        part.pos.push(...p);
        part.uv.push(...(v.uv || [u, t]));
        part.col.push(...(v.color || [1, 1, 1]));
        if (this.skin) {
          const [a, b, w] = this.skin.weights(v.axis ?? p[2]);
          part.bones.push(a, b, 0, 0);
          part.weights.push(1 - w, w, 0, 0);
        }
        if (i && j) {
          const h = first + j * (cols + 1) + i,
            a = h - cols - 2,
            b = a + 1,
            c = h,
            d = h - 1;
          if (options.flip) part.ix.push(a, c, b, a, d, c);
          else part.ix.push(a, b, c, a, c, d);
        }
      }
      if (options.wrap) part.seams.push([first + j * (cols + 1), first + j * (cols + 1) + cols]);
    }
  }
  finish() {
    const meshes = [];
    for (const [material, p] of this.parts) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(p.col, 3));
      geo.setIndex(p.ix);
      geo.computeVertexNormals();
      const normal = geo.attributes.normal,
        n = new THREE.Vector3(),
        q = new THREE.Vector3();
      for (const [a, b] of p.seams) {
        n.fromBufferAttribute(normal, a).add(q.fromBufferAttribute(normal, b)).normalize();
        normal.setXYZ(a, n.x, n.y, n.z);
        normal.setXYZ(b, n.x, n.y, n.z);
      }
      if (material.userData.gularHeat) {
        const heat = new Float32Array(p.pos.length / 3);
        for (let i = 0; i < heat.length; i++) {
          const z = p.pos[3 * i + 2],
            under = Math.max(0, -normal.getY(i));
          heat[i] = this.skin
            ? (0.05 * sargatBell(z, 0.8, 0.8) + sargatBell(z, 1.98, 0.67)) * under
            : this.parent.name === 'Нижняя челюсть'
              ? 0.28 * (1 - THREE.MathUtils.smoothstep(z, 0.02, 0.85))
              : 0;
        }
        geo.setAttribute('gularHeat', new THREE.BufferAttribute(heat, 1));
      }
      let mesh;
      if (this.skin) {
        geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(p.bones, 4));
        geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(p.weights, 4));
        mesh = new THREE.SkinnedMesh(geo, material);
        this.parent.add(mesh);
        mesh.bind(this.skin.skeleton, this.skin.bind);
        // The bones can move the snout and tail past the rest AABB on a lunge.
        mesh.frustumCulled = false;
      } else {
        mesh = new THREE.Mesh(geo, material);
        this.parent.add(mesh);
      }
      mesh.name = this.name + ' · ' + (material.name || 'рельеф');
      mesh.castShadow = mesh.receiveShadow = true;
      meshes.push(mesh);
    }
    this.parts.clear();
    return meshes;
  }
}
function sargatBone(parent, name, x = 0, y = 0, z = 0) {
  const bone = new THREE.Bone();
  bone.name = name;
  bone.position.set(x, y, z);
  parent.add(bone);
  return bone;
}
// A centripetal centreline and parallel transport keep long, hooked structures smooth at inflections.
function sargatTaper(sculpt, mat, knots, options = {}) {
  const curve = new THREE.CatmullRomCurve3(knots.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  const steps = options.steps || Math.max(9, 3 * (knots.length - 1)),
    sides = options.sides || 12;
  const frames = curve.computeFrenetFrames(steps, false);
  const centers = Array.from({ length: steps + 1 }, (_, i) => curve.getPointAt(i / steps));
  const firstT = options.firstTint || [1, 1, 1],
    lastT = options.lastTint || firstT;
  const arc = curve.getLengths(100 * (knots.length - 1));
  const radii = knots.map((k, i) => [arc[i * 100] / arc[arc.length - 1], k[3]]);
  sculpt.patch(
    mat,
    steps,
    sides,
    (t, u) => {
      const j = Math.round(t * steps),
        at = centers[j],
        normal = frames.normals[j],
        binormal = frames.binormals[j];
      const a = u * Math.PI * 2,
        base = Math.max(0.0008, sargatProfile(radii, t)[0]);
      const flutes = options.flutes || 0,
        annuli = options.annuli || 0;
      const r =
        base *
        (1 + flutes * Math.cos(7 * a + t * 2.35)) *
        (1 + annuli * (0.5 + 0.5 * Math.cos(2 * Math.PI * (t * 14 - 0.56 * t * t))) ** 5);
      const rx = Math.cos(a) * r,
        ry = Math.sin(a) * r * (options.flat || 1);
      return {
        p: [
          at.x + normal.x * rx + binormal.x * ry,
          at.y + normal.y * rx + binormal.y * ry,
          at.z + normal.z * rx + binormal.z * ry,
        ],
        axis: options.axis ?? at.z,
        uv: [u * (options.uRepeat || 1), t * (options.vRepeat || 1)],
        color: firstT.map((c, i) => c + (lastT[i] - c) * t),
      };
    },
    { wrap: true },
  );
}
function sargatAxialSkin(root, body, neck, head, tail) {
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton([body, neck, head, ...tail]);
  const joints = [
    ...tail
      .map((b, i) => ({ id: i + 3, z: b.getWorldPosition(new THREE.Vector3()).z, radius: 0.21 + i * 0.012 }))
      .reverse(),
    { id: 0, z: 1.02, radius: 0.48 },
    { id: 1, z: 2.38, radius: 0.29 },
  ];
  // Each row gives the bone south of this joint; the next row supplies its northern neighbour.
  function weights(z) {
    for (let i = 0; i < joints.length; i++) {
      const j = joints[i],
        next = joints[i + 1]?.id ?? 2;
      if (z < j.z - j.radius) return [j.id, j.id, 0];
      if (z < j.z + j.radius)
        return [j.id, next, THREE.MathUtils.smoothstep(z, j.z - j.radius, j.z + j.radius)];
    }
    return [2, 2, 0];
  }
  return { skeleton, bind: root.matrixWorld.clone(), weights };
}
function sargatAxialBands(sc, m) {
  // The actual hide is welded from the end of the tail to the occiput, including the
  // shoulder and seven moving tail joints. Ventral scutes share the same boundary coordinates.
  const sides = 62,
    samples = 162,
    start = -5.84,
    length = 8.64;
  for (const [mat, lo, hi, cols, underside] of [
    [m.scales, -0.46, Math.PI + 0.46, 46, false],
    [m.vent, Math.PI + 0.46, 2 * Math.PI - 0.46, sides - 46, true],
  ]) {
    sc.patch(mat, samples, cols, (t, u) => {
      const z = start + length * t,
        a = lo + (hi - lo) * u,
        p = sargatBodyPoint(z, a);
      const ry = 0.94 + 0.06 * Math.cos(16 * z - 2 * Math.abs(Math.cos(a)));
      return {
        p,
        uv: [(a / Math.PI) * 1.35, (z + 5.9) * 0.72],
        color: underside ? [ry, 0.94 * ry, 0.84 * ry] : [0.98, 1, 0.98],
      };
    });
  }
}

function sargatOnSurface(surface, z, a, lift = 0) {
  const p = surface(z, a);
  if (!lift) return p;
  const da = surface(z, a + 0.002),
    dz = surface(z + 0.001, a);
  const ax = da[0] - p[0],
    ay = da[1] - p[1],
    az = da[2] - p[2],
    bx = dz[0] - p[0],
    by = dz[1] - p[1],
    bz = dz[2] - p[2];
  const nx = ay * bz - az * by,
    ny = az * bx - ax * bz,
    nz = ax * by - ay * bx,
    k = lift / Math.max(1e-12, Math.hypot(nx, ny, nz));
  return [p[0] + k * nx, p[1] + k * ny, p[2] + k * nz];
}
// Each tile is founded inside the same surface it shields. The outer part combines a rounded
// leading edge, bevelled flanks, a raised carina and a swept, tapering posterior point.
function sargatOsteoderm(sc, mat, surface, z, a, wide, long, height, skew = 0) {
  sc.patch(
    mat,
    5,
    14,
    (t, u) => {
      const k = u * 2 * Math.PI,
        xc = Math.cos(k),
        ys = Math.sin(k),
        r = 0.014 + 0.986 * t;
      const dz = long * r * xc * (xc < 0 ? 1.29 : 0.84),
        w = wide * r * ys * (0.83 + 0.17 * xc);
      const ridge = (1 - r * r) * (0.58 + 0.42 * Math.exp(-Math.abs(w / Math.max(0.001, wide)) * 4));
      const lift = height * (ridge + 0.15 * r ** 4 - 0.22) - 0.006;
      const p = sargatOnSurface(surface, z + dz, a + w + skew * dz, lift);
      return {
        p,
        uv: [0.5 + xc * r * 0.47, 0.5 + ys * r * 0.47],
        color: [0.91 + 0.09 * ridge, 0.93 + 0.07 * ridge, 1],
      };
    },
    { wrap: true },
  );
}
function sargatBack(sc, m) {
  // Low, interrupted rows follow the shoulder and pelvis. Between those bony shields the
  // silhouette narrows toward the loins, where the underlying rib and muscle forms remain visible.
  for (let side = 0; side < 2; side++) {
    for (const [z, extent, rows] of [
      [0.69, 0.73, 3],
      [-1.34, 0.53, 2],
      [1.84, 0.58, 2],
    ]) {
      for (let row = 0; row < rows; row++)
        for (let i = 0; i < (z > 1.4 ? 5 : 6); i++) {
          const n = z > 1.4 ? 5 : 6,
            dz = (i / (n - 1) - 0.5) * 2 * extent;
          const a = 0.2 + row * 0.39 + 0.085 * Math.cos(dz * 3) + (i % 2) * 0.047;
          sargatOsteoderm(
            sc,
            m.crest,
            sargatBodyPoint,
            z + dz + row * 0.047,
            side ? Math.PI - a : a,
            0.177 + 0.04 * Math.sin((i + 1) * 1.72),
            z > 1.4 ? 0.135 : 0.165,
            0.042 + (1 - row / rows) * 0.022,
            side ? 0.21 : -0.21,
          );
        }
    }
    for (let i = 0; i < 15; i++) {
      const z = -5.24 + i * 0.254,
        r = (z + 5.43) / 4;
      const angle = 0.49 + 0.12 * Math.sin(i * 0.43);
      sargatOsteoderm(
        sc,
        m.crest,
        sargatBodyPoint,
        z,
        side ? Math.PI - angle : angle,
        0.23,
        0.08 + 0.068 * r,
        0.021 + 0.033 * r,
      );
    }
  }
  // Low ribbed ventral plates meet at the midline with an offset, like an alligator's belly.
  for (let i = 0; i < 21; i++) {
    const z = -2.6 + i * 0.224,
      w = sargatProfile(sargatAxialStations, z)[1];
    for (const side of [-1, 1]) {
      const theta = 1.5 * Math.PI + side * 0.35;
      sargatOsteoderm(
        sc,
        m.vent,
        sargatBodyPoint,
        z + side * 0.026,
        theta,
        0.33,
        0.143,
        Math.min(0.047, w * 0.06),
        side * 0.31,
      );
    }
  }
  // Blade-like neurapophyses have a broad, fleshy root and a weathered keratin cutting edge.
  // They are individual organic sections, not pyramids. Shape and rake change along the neck.
  for (let i = 0; i < 31; i++) {
    const z = -5.33 + i * 0.25;
    const base = sargatBodyPoint(z, Math.PI / 2),
      radius = sargatProfile(sargatAxialStations, z)[1];
    const length =
      0.066 +
      0.27 * sargatBell(z, -1.2, 1.55) +
      0.44 * sargatBell(z, 0.74, 0.78) +
      0.21 * sargatBell(z, 1.91, 0.61);
    const height = length * (0.85 + 0.24 * Math.sin(i * 2.37));
    const half = Math.min(0.125 + height * 0.11, radius * 0.42);
    const rake = 0.12 + height * 0.49,
      sweep = 0.022 * Math.sin(i * 2.97),
      y = base[1] - 0.066;
    sc.patch(
      m.horn,
      10,
      14,
      (t, u) => {
        const a = u * 2 * Math.PI,
          fade = Math.max(0.003, (1 - t) ** 0.66);
        const thickness = half * 0.61 * fade * (1 + 0.14 * Math.cos(a * 3 + t));
        const breadth = (half * 0.92 + height * 0.14) * fade;
        return {
          p: [
            sweep * t * t + Math.cos(a) * thickness,
            y + height * (0.17 + t * 0.96) + 0.012 * Math.sin(a) * fade,
            z - rake * t ** 1.43 + Math.sin(a) * breadth,
          ],
          axis: z,
          uv: [u, t],
          color: [0.48 + 0.47 * t, 0.43 + 0.48 * t, 0.38 + 0.49 * t],
        };
      },
      { wrap: true, flip: true },
    );
  }
}
function sargatAxial(root, body, neck, head, tail, m) {
  const skin = sargatAxialSkin(root, body, neck, head, tail);
  const sculpt = new SargatSculpt(root, 'Саргат · осевой покров', skin);
  sargatAxialBands(sculpt, m);
  sargatBack(sculpt, m);
  const meshes = sculpt.finish();
  return { meshes, skeleton: skin.skeleton };
}
// The pigmented iris sits beneath a polished convex cornea and a heavy upper lid.
let sargatEyeMaterial;
function sargatIris() {
  if (sargatEyeMaterial) return sargatEyeMaterial;
  const map = new THREE.TextureLoader().load(sargatIrisPlate);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  sargatEyeMaterial = new THREE.MeshPhysicalMaterial({
    name: 'янтарная радужка',
    map,
    roughness: 0.23,
    clearcoat: 1,
    clearcoatRoughness: 0.09,
  });
  return sargatEyeMaterial;
}
function sargatEyes(sc, m, side) {
  const zcenter = 0.095,
    cy = 0.263,
    baseX = 0.472;
  const eye = (dx, dy, depth) => [side * (baseX + depth - 0.17 * dx - 0.13 * dy), cy + dy, zcenter + dx];
  const iris = sargatIris();
  sc.patch(
    iris,
    9,
    36,
    (t, u) => {
      const a = u * 2 * Math.PI,
        r = 0.009 + 0.991 * t,
        c = Math.cos(a),
        s = Math.sin(a);
      const xx = 0.145 * c * r,
        yy = 0.078 * s * r * (1 - 0.22 * Math.abs(c)) + 0.14 * xx;
      return {
        p: eye(xx, yy, 0.065 * Math.sqrt(Math.max(0, 1 - r * r)) + 0.012),
        uv: [0.5 + 0.49 * c * r, 0.5 + 0.34 * s * r],
      };
    },
    { wrap: true, flip: side < 0 },
  );
  for (const top of [false, true]) {
    const verts = [];
    for (let i = 0; i < 9; i++) {
      const a = (Math.PI * i) / 8,
        x = 0.151 * Math.cos(a),
        y = (top ? 0.084 : -0.066) * Math.sin(a) + 0.14 * x;
      verts.push([...eye(x, y, 0.02 + 0.03 * Math.sin(a)), i === 0 || i === 8 ? 0.01 : top ? 0.04 : 0.026]);
    }
    sargatTaper(sc, top ? m.crest : m.vent, verts, { steps: 30, sides: 10, flat: top ? 0.6 : 0.53 });
  }
  // A tiny catchlight stays visible beneath the deep supraorbital hood even without a sky probe.
  const spec = eye(0.037, 0.028, 0.074);
  sc.patch(
    m.teeth,
    4,
    10,
    (t, u) => {
      const a = u * Math.PI * 2;
      return [
        spec[0] + side * 0.0015 * (1 - t),
        spec[1] + 0.007 * Math.sin(a) * t,
        spec[2] + 0.009 * Math.cos(a) * t,
      ];
    },
    { wrap: true, flip: side < 0 },
  );
}
function sargatMuzzle(sc, m, side) {
  // A narrow, oblique naris sinks into the premaxilla. Its raised outer lip tapers
  // flush with the snout at both ends and leaves the lower edge open.
  const theta = side > 0 ? 0.48 : Math.PI - 0.48;
  function naris(radius, angle, lift) {
    const c = Math.cos(angle),
      s = Math.sin(angle);
    return sargatOnSurface(
      sargatSkullPoint,
      0.929 + 0.115 * radius * c,
      theta + side * radius * (0.181 * s * (0.88 - 0.25 * c) + 0.075 * c),
      lift,
    );
  }
  sc.patch(m.naris, 8, 28, (t, u) => naris(t, 2 * Math.PI * u, 0.004 + 0.005 * t * t), {
    wrap: true,
    flip: side < 0,
  });
  const rim = [];
  for (let i = 0; i <= 13; i++) {
    const t = i / 13,
      a = -0.32 + 1.21 * Math.PI * t,
      lid = Math.sin(Math.PI * t);
    rim.push([...naris(1.07, a, 0.006 + 0.009 * lid), 0.002 + 0.014 * lid ** 0.72]);
  }
  sargatTaper(sc, m.scales, rim, { steps: 32, sides: 9, flat: 0.69 });
  // Small scale pits under the premaxilla follow the curvature of the snout.
  for (let j = 0; j < 6; j++) {
    const z = 0.47 + j * 0.095,
      angle = side > 0 ? -0.225 : Math.PI + 0.225;
    sc.patch(
      m.ridge,
      3,
      8,
      (t, u) => {
        const a = u * Math.PI * 2;
        return sargatOnSurface(
          sargatSkullPoint,
          z + 0.015 * t * Math.cos(a),
          angle + 0.071 * t * Math.sin(a),
          0.007,
        );
      },
      { wrap: true },
    );
  }
}

function sargatHeadArmor(sc, m, side) {
  const S = (x, y, z, r) => [side * x, y, z, r];
  // The brow arises at the bridge of the nose and curls away from the eye like the
  // lacrimal/supraorbital crest of a large archosaur. A second ridge braces the cheek.
  sargatTaper(
    sc,
    m.crest,
    [
      S(0.16, 0.206, 0.697, 0.012),
      S(0.285, 0.274, 0.435, 0.061),
      S(0.405, 0.369, 0.234, 0.099),
      S(0.49, 0.425, 0.054, 0.116),
      S(0.51, 0.445, -0.155, 0.135),
      S(0.478, 0.42, -0.338, 0.08),
      S(0.42, 0.365, -0.45, 0.012),
    ],
    { steps: 43, sides: 14, flat: 0.7 },
  );
  sargatTaper(
    sc,
    m.scales,
    [
      S(0.253, 0.083, 0.96, 0.012),
      S(0.324, 0.074, 0.698, 0.025),
      S(0.398, 0.081, 0.45, 0.05),
      S(0.488, 0.13, 0.21, 0.073),
      S(0.534, 0.151, -0.03, 0.078),
      S(0.56, 0.206, -0.24, 0.097),
      S(0.52, 0.3, -0.38, 0.037),
    ],
    { steps: 38, sides: 12, flat: 0.76 },
  );
  sargatTaper(
    sc,
    m.crest,
    [
      S(0.49, 0.076, 0.175, 0.014),
      S(0.554, 0.049, 0.044, 0.076),
      S(0.574, 0.022, -0.158, 0.101),
      S(0.597, 0.069, -0.359, 0.094),
      S(0.67, 0.16, -0.56, 0.045),
      S(0.726, 0.24, -0.71, 0.002),
    ],
    { steps: 26, sides: 13, flat: 0.73, flutes: 0.1 },
  );
  // Large paired temporal horns have wide buttresses, a broken annular texture near the
  // base, longitudinal fluting and a long smooth recurved tip. No cone intersections.
  const horn = (points, steps = 39, sides = 15) => {
    sargatTaper(sc, m.horn, points, {
      steps,
      sides,
      flutes: 0.097,
      annuli: 0.085,
      firstTint: [0.48, 0.39, 0.31],
      lastTint: [1, 0.94, 0.84],
      vRepeat: 1.7,
    });
  };
  horn(
    [
      S(0.355, 0.374, -0.253, 0.18),
      S(0.47, 0.502, -0.399, 0.206),
      S(0.595, 0.634, -0.62, 0.165),
      S(0.689, 0.763, -0.881, 0.118),
      S(0.729, 0.894, -1.091, 0.07),
      S(0.704, 1.007, -1.269, 0.036),
      S(0.641, 1.106, -1.429, 0.002),
    ],
    49,
    18,
  );
  horn(
    [
      S(0.474, 0.239, -0.287, 0.132),
      S(0.611, 0.293, -0.421, 0.132),
      S(0.744, 0.363, -0.585, 0.106),
      S(0.845, 0.405, -0.791, 0.066),
      S(0.902, 0.473, -0.965, 0.023),
      S(0.91, 0.539, -1.065, 0.001),
    ],
    34,
    14,
  );
  horn(
    [
      S(0.49, 0.013, -0.244, 0.103),
      S(0.62, -0.012, -0.393, 0.101),
      S(0.732, -0.023, -0.542, 0.079),
      S(0.813, -0.012, -0.723, 0.047),
      S(0.876, 0.043, -0.896, 0.002),
    ],
    27,
    13,
  );
  // Ear aperture and five graduating nuchal shields sit beneath the horn rack.
  for (let row = 0; row < 2; row++)
    for (let i = 0; i < 4; i++) {
      const z = -0.414 + i * 0.112,
        theta = 0.04 + row * 0.42 + (i % 2) * 0.075;
      sargatOsteoderm(
        sc,
        m.crest,
        sargatSkullPoint,
        z,
        side > 0 ? theta : Math.PI - theta,
        0.19,
        0.074,
        0.044,
        side * -0.38,
      );
    }
  for (let i = 0; i < 5; i++) {
    const z = 0.26 + i * 0.145,
      theta = 0.58 + 0.14 * Math.sin(i * 0.73);
    sargatOsteoderm(
      sc,
      m.crest,
      sargatSkullPoint,
      z,
      side > 0 ? theta : Math.PI - theta,
      0.205,
      0.086,
      0.028,
      side * 0.6,
    );
  }
}
function sargatDentition(sc, jsc, m, side) {
  const upper = [],
    lower = [];
  const upperAngle = side > 0 ? -0.64 : Math.PI + 0.64,
    lowerAngle = side > 0 ? 0.66 : Math.PI - 0.66;
  for (let j = 0; j < 17; j++) {
    const z = -0.075 + j * 0.074,
      zz = z + 0.19;
    const p = sargatSkullPoint(z, upperAngle),
      q = sargatJawPoint(zz, lowerAngle);
    if (j < 16) upper.push([p[0], p[1] - 0.013, p[2], 0.025 + 0.015 * Math.sin(((j + 0.5) * Math.PI) / 17)]);
    if (j < 16) lower.push([q[0], q[1] + 0.012, q[2], 0.021 + 0.011 * Math.sin(((j + 0.5) * Math.PI) / 17)]);
    if (j === 16) continue;
    let fang = 0.061 + 0.052 * (0.52 + 0.48 * Math.sin(j * 2.33 + side * 0.3));
    if (j === 3 || j === 10) fang = 0.185 + (j === 3 ? 0.05 : 0);
    const r = 0.017 + fang * 0.137;
    sargatTaper(
      sc,
      m.teeth,
      [
        [p[0] * 0.984, p[1] + 0.018, z, r * 1.08],
        [p[0], p[1] - 0.021, z + 0.013, r],
        [p[0] + side * 0.012, p[1] - fang * 0.57, z + 0.015, r * 0.55],
        [p[0] - side * 0.012, p[1] - fang, z - 0.029, 0.0011],
      ],
      { steps: 13, sides: 8, flat: 0.78, firstTint: [0.71, 0.62, 0.49], lastTint: [1, 0.98, 0.9] },
    );
    const zp = zz + 0.029,
      base = sargatJawPoint(zp, lowerAngle),
      height = fang * 0.58 + 0.017;
    sargatTaper(
      jsc,
      m.teeth,
      [
        [base[0] * 0.97, base[1] - 0.016, zp, 0.021 + height * 0.042],
        [base[0] * 0.977, base[1] + 0.024, zp + 0.009, 0.018],
        [base[0] * 0.96, base[1] + height * 0.69, zp + 0.011, 0.01],
        [base[0] * 0.942, base[1] + height, zp - 0.012, 0.001],
      ],
      { steps: 10, sides: 8, flat: 0.8, firstTint: [0.72, 0.62, 0.51], lastTint: [1, 0.97, 0.91] },
    );
  }
  sargatTaper(sc, m.flesh, upper, { steps: 35, sides: 10, flat: 0.76 });
  sargatTaper(jsc, m.flesh, lower, { steps: 38, sides: 10, flat: 0.63 });
}
function sargatMouth(sc, jsc, m) {
  // Rugae on the palate are visible when the animal bites. They join the living gum line
  // along the tooth roots; the throat opening sits deep behind them.
  for (let i = 0; i < 10; i++) {
    const z = 0.015 + i * 0.091;
    const rib = Array.from({ length: 9 }, (_, j) => {
      const a = Math.PI + 0.79 + (j / 8) * (Math.PI - 1.58),
        pz = z - (0.05 + 0.026 * Math.sin(i * 0.62)) * Math.sin((j / 8) * Math.PI);
      const p = sargatOnSurface(sargatSkullPoint, pz, a, 0.012);
      return [...p, 0.009 + 0.011 * Math.sin((j / 8) * Math.PI)];
    });
    sargatTaper(sc, m.flesh, rib, { steps: 14, sides: 7, flat: 0.64 });
  }
  for (const side of [-1, 1]) {
    const center = 1.5 * Math.PI + side * 0.285;
    sc.patch(
      m.dark,
      5,
      18,
      (t, u) => {
        const a = u * 2 * Math.PI;
        return sargatOnSurface(
          sargatSkullPoint,
          -0.077 + 0.132 * t * Math.cos(a),
          center + 0.079 * t * Math.sin(a),
          0.0035,
        );
      },
      { wrap: true },
    );
  }
  // An animal tongue rises out of the lower jaw, with a central groove, a padded root and
  // two short mobile tips. The jaw itself remains visibly rimmed by teeth.
  const tongueRows = [
    [0.002, 0.044, 0.063, 0.047, 0.05],
    [0.13, 0.072, 0.192, 0.086, 0.077],
    [0.31, 0.077, 0.274, 0.093, 0.08],
    [0.54, 0.052, 0.264, 0.075, 0.055],
    [0.78, 0.044, 0.206, 0.064, 0.045],
    [0.99, 0.049, 0.158, 0.059, 0.04],
    [1.108, 0.054, 0.076, 0.035, 0.022],
  ];
  jsc.patch(
    m.tongue,
    30,
    26,
    (t, u) => {
      const z = 0.002 + 1.106 * t,
        [y, w, up, down] = sargatProfile(tongueRows, z),
        a = u * 2 * Math.PI,
        c = Math.cos(a),
        s = Math.sin(a);
      return {
        p: [w * c, y + s * (s > 0 ? up : down) - 0.02 * sargatBell(c, 0, 0.13) * Math.max(0, s), z],
        uv: [u, t],
      };
    },
    { wrap: true },
  );
  for (const side of [-1, 1]) {
    sargatTaper(
      jsc,
      m.tongue,
      [
        [side * 0.044, 0.054, 1.031, 0.055],
        [side * 0.068, 0.069, 1.111, 0.049],
        [side * 0.097, 0.053, 1.187, 0.029],
        [side * 0.106, 0.045, 1.235, 0.002],
      ],
      { steps: 14, sides: 10, flat: 0.58 },
    );
    const tendon = Array.from({ length: 10 }, (_, i) => {
      const z = 0.12 + i * 0.117,
        a = side > 0 ? -0.4 : Math.PI + 0.4,
        p = sargatOnSurface(sargatJawPoint, z, a, 0.009);
      return [...p, 0.019 + 0.024 * Math.sin((Math.PI * i) / 9)];
    });
    sargatTaper(jsc, m.vent, tendon, { steps: 24, sides: 10, flat: 0.6 });
  }
}
function sargatCranium(head, jaw, m) {
  const sc = new SargatSculpt(head, 'Саргат · череп');
  const jsc = new SargatSculpt(jaw, 'Саргат · нижняя челюсть');
  function cover(sculpt, surface, z0, z1, mat, from, to, n, mn) {
    sculpt.patch(mat, n, mn, (t, u) => {
      const z = z0 + (z1 - z0) * t,
        a = from + (to - from) * u;
      const p = surface(z, a);
      return { p, uv: [(a / (Math.PI * 2)) * 1.5, (z - z0) * 1.2] };
    });
  }
  cover(sc, sargatSkullPoint, -0.62, 1.198, m.scales, -0.56, Math.PI + 0.56, 64, 43);
  cover(sc, sargatSkullPoint, -0.62, 1.198, m.flesh, Math.PI + 0.56, 2 * Math.PI - 0.56, 64, 20);
  cover(jsc, sargatJawPoint, -0.105, 1.348, m.vent, Math.PI - 0.66, 2 * Math.PI + 0.66, 48, 36);
  cover(jsc, sargatJawPoint, -0.105, 1.348, m.flesh, 0.66, Math.PI - 0.66, 48, 16);
  for (let i = 0; i < 7; i++) {
    const z = -0.26 + i * 0.197;
    sargatOsteoderm(
      sc,
      m.crest,
      sargatSkullPoint,
      z,
      Math.PI / 2,
      0.34 - i * 0.018,
      0.13 - i * 0.005,
      0.055 - i * 0.004,
    );
  }
  for (const side of [-1, 1]) {
    sargatHeadArmor(sc, m, side);
    sargatEyes(sc, m, side);
    sargatMuzzle(sc, m, side);
    sargatDentition(sc, jsc, m, side);
  }
  sargatMouth(sc, jsc, m);
  sc.finish();
  jsc.finish();
}
// The elastic cheek follows both mandibles. The leading edge bows toward the jaw hinge
// when it opens; the folds originate in the hinge and disappear under the toothed gums.
function sargatRictus(head, jaw, m) {
  head.updateWorldMatrix(true, true);
  const skeleton = new THREE.Skeleton([head, jaw]);
  const skin = { skeleton, bind: head.matrixWorld.clone(), weights: (t) => [0, 1, t] };
  const sc = new SargatSculpt(head, 'Саргат · защёчные складки', skin);
  for (const side of [-1, 1]) {
    sc.patch(
      m.flesh,
      20,
      30,
      (t, u) => {
        const front = u,
          fold = Math.cos((5.5 + t * 0.7) * Math.PI * u - 3.8 * t);
        const z = -0.28 + 0.63 * u - 0.105 * t - 0.081 * Math.sin(t * Math.PI) * u * u;
        const x =
          0.335 +
          0.117 * Math.sin(Math.PI * u * 0.85) -
          0.027 * t -
          0.037 * Math.sin(t * Math.PI) +
          0.01 * fold * Math.sin(t * Math.PI);
        const top = 0.012 + 0.045 * (1 - front),
          bottom = -0.176 - 0.013 * front;
        const y = top + (bottom - top) * t;
        const shade = 0.67 + 0.23 * front + 0.08 * fold;
        return {
          p: [x * side, y, z],
          axis: t,
          color: [shade, shade * 0.93, shade * 0.97],
          uv: [u * 1.26, t * 0.84],
        };
      },
      { flip: side < 0 },
    );
  }
  return sc.finish();
}
function sargatOralMaterial(material, tongue) {
  const mat = material.clone();
  mat.vertexColors = true;
  mat.roughness = tongue ? 0.36 : 0.42;
  // Periodic fine papillae and longitudinal capillaries. The palate remains legible
  // in the cavernous shadow of a wide bite without emissive or translucent tissue.
  const size = 128,
    colour = new Uint8Array(size * size * 4),
    height = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const a = (2 * Math.PI * x) / size,
        b = (2 * Math.PI * y) / size;
      const warp = a + 0.055 * Math.sin(3 * b + 0.6 * Math.sin(2 * a)) + 0.021 * Math.sin(7 * b - 2 * a);
      const vein =
        (0.5 + 0.5 * Math.cos(11 * warp + 1.7 * Math.sin(b) + 0.5 * Math.sin(3 * b - 2 * a))) ** 18;
      const cells =
        0.5 + 0.5 * Math.sin(30 * warp + 1.4 * Math.sin(23 * b)) * Math.sin(21 * b + 1.3 * Math.cos(20 * a));
      const fine = 0.5 + 0.5 * Math.sin(41 * a - 37 * b + 0.7 * Math.sin(b * 11));
      const i = 4 * (size * y + x),
        v = 210 + 26 * cells + 7 * fine;
      colour[i] = v + 10 * vein;
      colour[i + 1] = v - 34 * vein;
      colour[i + 2] = v - 17 * vein;
      colour[i + 3] = 255;
      const h = 49 + 123 * cells + 16 * fine - 16 * vein;
      height[i] = height[i + 1] = height[i + 2] = h;
      height[i + 3] = 255;
    }
  function texture(data, srgb) {
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return tex;
  }
  mat.map = texture(colour, true);
  mat.bumpMap = texture(height, false);
  mat.bumpScale = tongue ? 0.0025 : 0.0017;
  mat.name = tongue ? 'Слизистая языка' : 'Мягкие ткани рта';
  return mat;
}
let sargatOralSurfaces;
function sargatThroatHeat(material) {
  material.userData.gularHeat = true;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float gularHeat; varying float vGularHeat;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGularHeat=gularHeat;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGularHeat;')
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vGularHeat;',
      );
  };
  material.customProgramCacheKey = () => 'sargat-gular-heat';
}
function createSargatAnatomy(root, m) {
  const body = sargatBone(root, 'Грудная клетка');
  const neck = sargatBone(body, 'Шея', 0, 2.31, 0.99),
    head = sargatBone(neck, 'Череп', 0, 0.7, 1.5);
  const jaw = sargatBone(head, 'Нижняя челюсть', 0, -0.17, -0.19);
  const tail = [];
  for (let i = 0; i < 7; i++)
    tail.push(
      sargatBone(
        tail[i - 1] || body,
        'Хвост ' + (i + 1),
        0,
        i ? -0.02 : 1.86,
        i ? -(0.67 - (i - 1) * 0.025) : -1.64,
      ),
    );
  const surf = { ...m };
  for (const key of ['scales', 'vent', 'crest', 'horn', 'teeth']) surf[key] = sargatTinted(m[key]);
  // A single material instance drives the warming ventral hide during inhalation and flame.
  m.vent = surf.vent = surf.vent.clone();
  sargatThroatHeat(m.vent);
  sargatOralSurfaces ||= {
    flesh: sargatOralMaterial(m.flesh, false),
    tongue: sargatOralMaterial(m.tongue, true),
    naris: new THREE.MeshStandardMaterial({ name: 'Носовая полость', color: 0x0f0c0c, roughness: 0.85 }),
  };
  Object.assign(surf, sargatOralSurfaces);
  const axial = sargatAxial(root, body, neck, head, tail, surf);
  sargatCranium(head, jaw, surf);
  sargatRictus(head, jaw, surf);
  const throat = beastPart(
    jaw,
    new THREE.SphereGeometry(1, 19, 11),
    m.throat,
    0,
    0.101,
    0.126,
    0.22,
    0.06,
    0.16,
  );
  throat.name = 'Зев';
  return { body, neck, head, jaw, tail, throat, axial };
}
