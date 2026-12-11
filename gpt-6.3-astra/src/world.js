'use strict';
const EDGE = 95;
function zoneAt(x, z) {
  return z < 0 ? (x < 0 ? 0 : 1) : x < 0 ? 3 : 2;
}
const riverZ = (x) => 2.55 * sin((x * PI) / 24) + 0.76 * sin((x * PI) / 8);
const riverWidth = (x) => 3.58 + 0.62 * cos(x * 0.74) + 0.23 * cos(x * 0.31);
const channel = (x, z) => abs(z - riverZ(x)) - riverWidth(x);
function bridge(x, z) {
  return abs(z) < 9.36 && (abs(x) < 6.53 || abs(abs(x) - 48) < 2.387);
}
function altitude(x, z) {
  const hill = smooth(1, 34, x) * smooth(-1, 32, z);
  const ridge = smooth(76, 106, max(abs(x), abs(z)));
  const wave =
    sin(x * 0.114 + z * 0.032) * 0.75 +
    sin(z * 0.152) * 0.53 +
    cos(x * 0.177 - z * 0.113) * 0.32 +
    0.12 * sin(z * 0.38 + x * 0.39);
  const flat = smooth(21, 35, Math.hypot(abs(x) - 48, abs(z) - 48));
  let land = hill * 5.3 + ridge * (4 + 2 * cos(x * 0.28) * sin(z * 0.15)) + flat * wave;
  const d = channel(x, z);
  if (d >= 6 && abs(z) >= 12) return land;
  const bank = mix(-0.816, 0.314, smooth(-1.77, 1.02, d));
  let h = mix(bank, land, smooth(1.02, 6.01, d));
  if (abs(z) > 6 && (abs(x) < 7.2 || abs(abs(x) - 48) < 2.8))
    h = mix(h, 0.39, 1 - smooth(0, 2.51, abs(abs(z) - 9.36)));
  return h;
}
function surface(x, z) {
  if (bridge(x, z)) return 0.395 + 0.283 * (1 - (z / 9.36) ** 2);
  return altitude(x, z);
}
function road(x, z) {
  let a = abs(x),
    b = abs(z);
  const track = Math.hypot(clamp(a, 28, 48) - a, b - 28);
  return min(
    Math.hypot(max(a, b) - 48, max(0, min(a, b) - 48)),
    0.7071 * abs(a - b) + max(0, max(a, b) - 28),
    track,
    Math.hypot(a - 48, b - 48) * 0.42,
  );
}
function atBase(i, dx, dz) {
  const f = factions[i];
  return { x: f.x + dx, z: f.z - Math.sign(f.z) * dz };
}
function site(p) {
  const a = abs(p.x) - 48,
    b = 48 - abs(p.z);
  return a > -21 && a < 21 && b > -24 && b < 18;
}
function groundColor(x, z, s, r) {
  const hill = smooth(-6, 20, x) * smooth(-6, 20, z);
  let grass = new T.Color('#82a448').lerp(
    new T.Color('#b7b251'),
    smooth(-50, 24, x) * 0.36 + smooth(0, 39, z) * 0.33,
  );
  grass.lerp(new T.Color('#806959'), hill * 0.93);
  const d = road(x, z),
    a = abs(x) - 48,
    b = 48 - abs(z);
  let courtyard = 1 - smooth(8, 12, Math.hypot(a, b * 0.85));
  if (site({ x, z }) && abs(b - 9) < 2.6 && abs(a) < 11) courtyard = 0.91;
  const path = 1 - smooth(1.74, 2.74, d + 0.28 * sin(x * 1.7 - z * 0.42) + r * 0.41);
  grass.lerp(new T.Color('#bc955e').lerp(new T.Color('#85776d'), hill), max(path, courtyard * 0.84));
  if (abs(z) < 12) grass.lerp(new T.Color('#bca076'), 1 - smooth(-0.1, 1.523, channel(x, z)));
  return grass.multiplyScalar(
    (0.914 + 0.09 * sin(0.48 * x + 0.56 * z) + 0.044 * cos(x * 0.82 - z * 0.23) + r * 0.12) * s,
  );
}
// Tile the two largest vertex buffers so off-camera ground can be culled.
function groundTiles(parent, vertices, colors) {
  const cells = new Map();
  for (let i = 0; i < vertices.length; i += 9) {
    const key = floor(vertices[i] / 23) + 16 * floor(vertices[i + 2] / 23);
    if (!cells.has(key)) cells.set(key, { pos: [], col: [] });
    const cell = cells.get(key);
    for (let j = i; j < i + 9; j++) {
      cell.pos.push(vertices[j]);
      cell.col.push(colors[j]);
    }
  }
  const tiles = [];
  for (const { pos, col } of cells.values()) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const m = mesh(parent, g, vertexMat);
    m.castShadow = false;
    tiles.push(m);
  }
  return tiles;
}
function terrain(p, r) {
  const n = 208,
    points = [],
    colors = [];
  for (let z = -n / 2; z < n / 2; z++)
    for (let x = -n / 2; x < n / 2; x++) {
      const c = groundColor(x + 0.5, z + 0.5, 1, r()),
        verts = [
          [x, altitude(x, z), z],
          [x, altitude(x, z + 1), z + 1],
          [x + 1, altitude(x + 1, z + 1), z + 1],
          [x + 1, altitude(x + 1, z), z],
        ];
      const ids = r() < 0.5 ? [0, 1, 2, 0, 2, 3] : [1, 2, 3, 1, 3, 0];
      for (let j = 0; j < 6; j++) {
        let k = ids[j];
        points.push(...verts[k]);
        let f = 1 + (j < 3 ? 0 : r() * 0.056);
        colors.push(c.r * f, c.g * f, c.b * f);
      }
    }
  groundTiles(p, points, colors);
}
function sky(p, r) {
  const tex = canvas(1536, 768),
    ctx = tex.getContext('2d'),
    grad = ctx.createLinearGradient(0, 0, 0, 424);
  for (let [y, c] of [
    [0, '#1c5486'],
    [0.47, '#438db5'],
    [0.7, '#88c3d2'],
    [0.87, '#ffe7bd'],
    [1, '#fff3c9'],
  ])
    grad.addColorStop(y, c);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1536, 768);
  for (let i = 0; i < 100; i++) {
    let x = r() * 1536,
      y = 117 + r() * 248,
      w = 25 + r() * 111;
    let g = ctx.createLinearGradient(x, y - 32, x, y + 12);
    g.addColorStop(0, '#fffcebcc');
    g.addColorStop(1, '#ffe5b858');
    ctx.fillStyle = g;
    ctx.beginPath();
    for (let j = 0; j < 19; j++) {
      let dx = r() * 2 - 1,
        dy = (1 - dx * dx) * r() * 0.19 * w;
      ctx.moveTo(x + dx * w, y - dy);
      ctx.ellipse(x + dx * w, y - dy, w * (0.048 + r() * 0.25), 2 + dy * 0.97, 0, 0, TAU);
    }
    ctx.fill();
  }
  const map = new T.CanvasTexture(tex);
  map.colorSpace = T.SRGBColorSpace;
  const m = new T.MeshBasicMaterial({ map, side: T.BackSide, fog: false, depthWrite: false });
  m.userData.dispose = true;
  const dome = mesh(p, new T.SphereGeometry(246, 48, 28), m);
  dome.castShadow = dome.receiveShadow = false;
  dome.renderOrder = -2;
  const peaks = group(p);
  for (let j = 0; j < 74; j++) {
    let a = (j * TAU) / 74,
      s = 0.7 + r() * 0.5,
      x = 137 * sin(a),
      z = 137 * cos(a),
      h = (27 + 38 * r()) * s,
      w = 17 + 24 * r();
    let hill = group(peaks, x, -4, z);
    hill.rotation.y = a;
    const color = ['#676c78', '#897f79', '#526578', '#4b6467'][j % 4];
    lathe(
      hill,
      color,
      [
        [0, w, w],
        [h * 0.48, w * 0.46, w * 0.49, 5],
        [h * 0.724, w * 0.26, w * 0.213, 2],
        [h, 0.2, 0.21, -3],
      ],
      7,
    );
    if (h > 39)
      lathe(
        hill,
        '#ffebd4',
        [
          [h * 0.722, w * 0.266, w * 0.217, 2],
          [h, 0.51, 0.56, -3],
        ],
        7,
      );
    for (let s of [-1, 1]) rock(hill, color, s * w * 0.62, 0.42 * h, -2, w * 0.29, 0.293 * h, w * 0.37);
  }
  let mountains = bake(peaks);
  mountains.castShadow = false;
  return dome;
}
function pineShape(g, type) {
  const c =
    type === 0
      ? ['#174539', '#226143', '#347749', '#518548']
      : type === 1
        ? ['#143a36', '#235246', '#276754', '#418052']
        : ['#755628', '#a66f24', '#ce8e29', '#eca431'];
  cyl(g, '#513426', 0, 2.26, 0, 0.105, 0.342, 4.58, 8);
  for (let j = 0; j < 5; j++) {
    const a = (TAU * j) / 5;
    rod(g, '#614029', [0, 0.67, 0], [0.674 * sin(a), -0.07, 0.674 * cos(a)], 0.218, 0.068, 4);
  }
  if (type === 2) {
    for (let j = 0; j < 6; j++) {
      const a = (TAU * j) / 6,
        x = 1.4 * sin(a),
        z = 1.4 * cos(a);
      rod(g, '#61402c', [0, 1.72, 0], [x, 4 + (j % 2), z], 0.162, 0.066);
      rock(g, c[1 + (j % 3)], x, 4.5 + (j % 2), z, 1.71, 1.71, 1.92);
    }
    rock(g, c[3], 0, 6, 0, 2.06, 1.954, 2.01);
    return;
  }
  for (let k = 0; k < 4; k++) {
    let y = 1.87 + k * 1.35,
      w = 2.04 - 0.342 * k,
      h = 3.34 - 0.234 * k;
    let b = group(g, 0, y, 0);
    b.rotation.y = k * 1.19;
    for (let j = 0; j < 10; j++) {
      const a = (TAU * j) / 10,
        d = (TAU * (j + 1)) / 10,
        rad = w * (1 + 0.112 * sin(26 * j + k));
      let v = [sin(a) * rad, -0.22 - 0.214 * cos(j * 43), cos(a) * rad],
        u = [sin(d) * w * 0.66, 0.404, cos(d) * w * 0.66],
        t = [sin(a) * w * 0.64, 0.661, cos(a) * w * 0.64],
        tip = [0, h, 0];
      faces(b, c[(k + 1) % 4 === 0 ? 3 : k + 1], [t, u, tip]);
      faces(b, c[k], [v, u, t, [0, 0.43, 0], u, v]);
      faces(b, c[k === 3 ? 3 : k + 1], [
        tip,
        u,
        [sin(d) * w * 0.64, 0.661, cos(d) * w * 0.64],
        v,
        [0, 0.42, 0],
        t,
      ]);
      faces(b, c[k], [
        [0, 0.5, 0],
        v,
        [sin(a - 0.31) * w, 0.16, cos(a - 0.31) * w],
        t,
        v,
        [sin(a - 0.31) * w, 0.16, cos(a - 0.31) * w],
      ]);
    }
    cyl(b, c[k], 0, 0.7, 0, 0.36 * w, 0.846 * w, 1.04, 10);
  }
}
function treeCard(type) {
  const c = canvas(256, 384),
    a = c.getContext('2d'),
    r = rng(500 + type);
  a.fillStyle = '#463a2c';
  a.fillRect(121, 110, 14, 274);
  if (type === 2) {
    for (let i = 0; i < 140; i++) {
      const t = r() * TAU,
        d = r() * 97;
      a.fillStyle = ['#795222', '#a2712a', '#d69028', '#ecac30'][i % 4];
      a.beginPath();
      a.arc(128 + sin(t) * d, 139 + cos(t) * d, 25 + r() * 22, 0, TAU);
      a.fill();
    }
  } else
    for (let j = 0; j < 4; j++) {
      const y = 314 - j * 61,
        w = 96 - j * 15;
      const c = ['#1d4839', '#265945', '#32704c', '#508748'];
      a.fillStyle = c[j];
      a.beginPath();
      a.moveTo(128, y - 130);
      for (let k = 0; k < 25; k++) a.lineTo(128 - w + (2 * w * k) / 24, y - 11 * r());
      a.fill();
      for (let k = 0; k < 50; k++) {
        let v = r(),
          x = 128 + (r() - 0.5) * 2 * w * v;
        a.fillStyle = c[max(0, j - (r() > 0.5 ? 1 : 0))];
        a.beginPath();
        a.moveTo(x, y - 148 + v * 118);
        a.lineTo(x - 12, y - 117 + v * 129);
        a.lineTo(x + 16, y - 121 + v * 129);
        a.fill();
      }
    }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  const material = new T.MeshBasicMaterial({ map, alphaTest: 0.43, side: T.DoubleSide });
  material.userData.dispose = true;
  return material;
}
function instances(p, geometry, material, count, cast) {
  let m = new T.InstancedMesh(geometry, material, max(1, count));
  m.frustumCulled = false;
  m.castShadow = cast;
  m.receiveShadow = cast;
  m.count = 0;
  p.add(m);
  return m;
}
class Grove {
  constructor(p, world, r) {
    this.list = [];
    this.rings = [];
    this.tmp = new T.Object3D();
    const stem = group();
    cyl(stem, '#543629', 0, 2.27, 0, 0.092, 0.342, 4.61, 8);
    this.trunks = instances(p, bake(stem).geometry, vertexMat, 56, true);
    for (let i = 0; i < 6900; i++) {
      let x = r() * 196 - 98,
        z = r() * 196 - 98,
        f = zoneAt(x, z);
      if (
        channel(x, z) < 1.64 ||
        r() > [0.71, 0.143, 0.11, 0.225][f] ||
        road(x, z) < 3.67 ||
        site({ x, z }) ||
        Math.hypot(x, z) < 9
      )
        continue;
      if (world.near(x, z, 2.05)) continue;
      let k = (f === 3 && r() < 0.53) || (f === 1 && r() < 0.23) ? 2 : r() < 0.55 ? 1 : 0;
      let item = {
        x,
        z,
        y: altitude(x, z) - 0.117,
        k,
        t: r() * TAU,
        s: (0.64 + r() * 0.784) * (f === 0 ? 1.19 : 0.94),
      };
      this.list.push(item);
      world.block(x, z, item.s * 0.342, item.s * 0.342, 9 * item.s, 'tree');
    }
    for (let k = 0; k < 3; k++) {
      const g = group();
      pineShape(g, k);
      let model = bake(g),
        far = new T.PlaneGeometry(5.73, 8.9);
      far.translate(0, 4.45, 0);
      const n = this.list.filter((v) => v.k === k).length;
      this.rings[k] = [
        instances(p, model.geometry, model.material, n, true),
        instances(p, far, treeCard(k), n, false),
      ];
    }
    this.lod = { near: 0, far: 0 };
  }
  update(pos, hero) {
    if (this.last && dist(pos, this.last) < 0.18 && dist(hero, this.last.player) < 0.18) return;
    const dx = hero.x - pos.x,
      dz = hero.z - pos.z,
      l2 = max(0.001, dx * dx + dz * dz);
    this.last = { x: pos.x, z: pos.z, player: { x: hero.x, z: hero.z } };
    this.trunks.count = 0;
    for (let ring of this.rings) for (let m of ring) m.count = 0;
    const a = this.tmp;
    for (const t of this.list) {
      let d = (t.x - pos.x) ** 2 + (t.z - pos.z) ** 2;
      if (d > 117 * 117) continue;
      t.detailed = d < (lowDetail ? (t.detailed ? 21 ** 2 : 18 ** 2) : t.detailed ? 36 ** 2 : 32 ** 2);
      let m = this.rings[t.k][t.detailed ? 0 : 1];
      if (d < 121) {
        const k = clamp(((t.x - pos.x) * dx + (t.z - pos.z) * dz) / l2, 0, 1);
        const rad = (t.k === 2 ? 3.11 : 2.087) * t.s;
        if ((t.x - pos.x - dx * k) ** 2 + (t.z - pos.z - dz * k) ** 2 < rad ** 2) m = this.trunks;
      }
      a.position.set(t.x, t.y, t.z);
      a.scale.setScalar(t.s);
      a.rotation.y = t.detailed ? t.t : Math.atan2(pos.x - t.x, pos.z - t.z);
      a.updateMatrix();
      m.setMatrixAt(m.count++, a.matrix);
    }
    this.trunks.instanceMatrix.needsUpdate = true;
    this.lod.near = this.lod.far = 0;
    for (let [a, b] of this.rings) {
      a.instanceMatrix.needsUpdate = b.instanceMatrix.needsUpdate = true;
      this.lod.near += a.count;
      this.lod.far += b.count;
    }
  }
}

function banner(g, f, x, y, z, w, h) {
  let [c, d, , gold, pale] = liveries[f];
  const a = group(g, x, y, z);
  rod(a, gold, [-0.65 * w, 0, 0], [0.65 * w, 0, 0], 0.046);
  box(a, c, 0, -h * 0.43, 0, w, 0.86 * h, 0.048);
  faces(a, c, [
    [-0.5 * w, -0.85 * h, 0],
    [0, -h, 0],
    [0.5 * w, -0.85 * h, 0],
  ]);
  for (let s of [-1, 1]) {
    box(a, gold, 0.449 * s * w, -0.43 * h, 0.029, 0.034 * w, 0.86 * h, 0.024);
    rod(a, gold, [0.45 * s * w, -0.84 * h, 0.029], [0, -0.975 * h, 0.029], 0.021 * w);
  }
  const b = group(a, 0, -0.421 * h, 0.038);
  b.scale.set(w, w, w);
  for (let s of [-1, 1]) {
    let pts = [
      [
        [0, -0.237, 0],
        [0.11 * s, -0.066, 0],
        [0.1 * s, 0.132, 0],
        [0.234 * s, 0.315, 0],
      ],
      [
        [0, -0.131, 0],
        [0.192 * s, -0.131, 0],
        [0.291 * s, 0.167, 0],
        [0.134 * s, 0.039, 0],
        [0, 0.246, 0],
      ],
      [
        [0, -0.284, 0],
        [0.179 * s, -0.069, 0],
        [0.32 * s, 0.251, 0],
        [0.111 * s, 0.061, 0],
        [0, 0.196, 0],
      ],
      [
        [0, -0.257, 0],
        [0.217 * s, 0, 0],
        [0, 0.268, 0],
      ],
    ][f];
    line3(b, pale, pts, 0.032, 4);
    if (f === 0)
      line3(
        b,
        pale,
        [
          [0.1 * s, 0.018, 0],
          [0.268 * s, 0.094, 0],
          [0.3 * s, 0.197, 0],
        ],
        0.028,
        4,
      );
  }
}
function house(p, f, x, z, yaw, w = 5, d = 4, stilt = 0) {
  const h = 3.31,
    post = '#67432c',
    trim = '#ab7240',
    wall = f === 0 ? '#a47041' : '#d3aa75',
    roof = f === 0 ? '#33584b' : '#8d432e';
  const g = group(p, x, stilt, z);
  g.rotation.y = yaw;
  if (stilt) {
    for (let s of [-1, 1])
      for (let j of [-1, 1])
        cyl(g, post, s * (w / 2 - 0.28), -stilt / 2, j * (d / 2 - 0.24), 0.19, 0.26, stilt + 0.2);
    box(g, post, 0, -0.134, 0, w + 0.92, 0.301, d + 0.77);
    for (let i = 0; i < 8; i++)
      box(g, trim, 0, (-stilt * i) / 8 - 0.162, d * 0.5 + i * 0.25, 1.27, 0.231, 0.332);
    for (let j of [-1, 1]) rod(g, post, [j * 0.605, 0, d * 0.5], [j * 0.605, -stilt, d * 0.5 + 2], 0.072);
  }
  box(g, wall, 0, h / 2, 0, w, h, d);
  for (let i = 0; i < 10; i++)
    box(g, i % 2 ? trim : '#84542f', 0, i * 0.328 + 0.18, 0, w + 0.053, 0.047, d + 0.041);
  for (let s of [-1, 1]) {
    for (let j of [-1, 1]) box(g, post, (s * w) / 2, h / 2, (j * d) / 2, 0.25, h + 0.16, 0.26);
    box(g, post, 0, h * 0.91, (s * d) / 2, w + 0.203, 0.174, 0.167);
    faces(g, wall, [
      [-w * 0.5, h - 0.013, (s * d) / 2],
      [w * 0.5, h - 0.013, (s * d) / 2],
      [0, h + 2.23, (s * d) / 2],
    ]);
    for (let k = 0; k < 6; k++) {
      let a = ((w * 0.5 + 0.61) * k) / 6,
        b = ((w * 0.5 + 0.61) * (k + 1)) / 6;
      box(
        g,
        shade(roof, 0.9 + 0.08 * (k % 3)),
        s * (a + b) * 0.5,
        h + 2.19 - (k + 0.5) * 0.453,
        0,
        (w / 2 + 0.61) * 0.245,
        0.19,
        d + 1.44,
        0,
        0,
        -s * Math.atan2(2.728, w * 0.5 + 0.61),
      );
    }
    for (let j of [-1, 1])
      rod(
        g,
        post,
        [0, h + 2.26, j * (d * 0.5 + 0.737)],
        [s * (w * 0.5 + 0.72), h - 0.57, j * (d * 0.5 + 0.737)],
        0.135,
        0.135,
        5,
      );
    const u = s * w * 0.32;
    box(g, post, u, 1.801, d * 0.5 + 0.081, 1.14, 1.33, 0.157);
    box(g, '#ffba50', u, 1.79, d * 0.5 + 0.17, 0.911, 1.02, 0.052);
    box(g, post, u, 1.79, d * 0.5 + 0.221, 0.082, 1.11, 0.07);
    box(g, post, u, 1.79, d * 0.5 + 0.221, 0.97, 0.068, 0.072);
    box(g, trim, u, 1.136, d * 0.5 + 0.211, 1.32, 0.108, 0.349);
  }
  box(g, post, 0, 1.235, d * 0.5 + 0.08, 1.46, 2.54, 0.174);
  for (let i = 0; i < 5; i++) box(g, '#905331', (i - 2) * 0.241, 1.17, d * 0.5 + 0.181, 0.222, 2.34, 0.12);
  for (let j of [0.431, 1.87]) box(g, post, 0, j, d * 0.5 + 0.257, 1.196, 0.128, 0.084);
  rock(g, '#ebbd66', 0.377, 1.112, d * 0.5 + 0.346, 0.079);
  rod(g, trim, [0, h + 2.203, -d * 0.5 - 0.78], [0, h + 2.203, d * 0.5 + 0.78], 0.172);
  if (f === 0) {
    for (let s of [-1, 1])
      line3(
        g,
        '#bb863c',
        [
          [s * 1.081, h + 1.37, d * 0.5 + 0.771],
          [s * 0.173, h + 2.36, d * 0.5 + 0.771],
          [-s * 0.177, h + 2.934, d * 0.5 + 0.771],
        ],
        [0.103, 0.119, 0.012],
      );
    banner(g, 0, 0, h + 1.069, d / 2 + 0.096, 1.204, 1.711);
  } else box(g, '#746354', w * 0.29, h + 1.3, -0.989, 0.658, 2.63, 0.752);
}
function spire(g, f, x, y, z, r, h, flag) {
  let palace = f === 1,
    stone = palace ? '#e7cd9e' : '#524959',
    trim = palace ? '#bd9464' : '#2e2a36',
    dark = palace ? '#434653' : '#221c29',
    roof = palace ? '#315879' : '#442438',
    gold = palace ? '#efb74d' : '#ab5833';
  let p = group(g, x, y, z);
  cyl(p, stone, 0, h / 2, 0, r * 0.95, r, h, 12);
  for (let v of [0.054, 0.22, 0.73, 0.944, 1]) cyl(p, trim, 0, v * h, 0, r * 1.061, r * 1.069, 0.24, 12);
  cyl(p, stone, 0, h + 0.202, 0, r * 1.161, r * 1.016, 0.566, 12);
  for (let i = 0; i < 10; i++) {
    let a = group(p);
    a.rotation.y = (i * TAU) / 10;
    box(a, stone, 0, h + 0.761, r * 0.98, 0.326 * r, 0.68, 0.302 * r);
    if (!palace) cyl(a, dark, 0, h + 1.514, r * 0.98, 0, r * 0.225, 1.417, 5);
    for (let y of [0.426, 0.828]) {
      box(a, dark, 0, h * y, r * 0.969, 0.249 * r, h * 0.133, 0.119);
      box(a, palace ? '#f2b857' : '#ff6827', 0, h * y, r * 0.995, 0.1 * r, h * 0.101, 0.096);
    }
  }
  if (palace || flag) {
    for (let i = 0; i < 3; i++)
      cyl(
        p,
        shade(roof, 1 + i * 0.191),
        0,
        h + 1.33 + i * r * 0.783,
        0,
        max(0.001, (0.76 - 0.38 * i) * r),
        (1.257 - 0.384 * i) * r,
        r * 0.962,
        12,
      );
    const top = h + 1.51 + r * 2;
    rock(p, gold, 0, top, 0, 0.214, 0.334, 0.214);
    cyl(p, gold, 0, top + 1, 0, 0.035, 0.046, 2.614, 6);
    if (flag) {
      quad(
        p,
        liveries[f][0],
        [0, top + 2.14, 0],
        [1.429, top + 2.08, 0.198],
        [1.429, top + 1.203, 0.198],
        [0, top + 1.161, 0],
      );
      faces(p, liveries[f][0], [
        [1.429, top + 2.08, 0.198],
        [3.44, top + 2.39, -0.121],
        [1.429, top + 1.203, 0.198],
      ]);
    }
  }
}
function fortress(g, f) {
  const palace = f === 1,
    stone = palace ? '#ddc199' : '#5b5260',
    trim = palace ? '#b49771' : '#3b3440',
    dark = palace ? '#714334' : '#2a202d';
  box(g, stone, 0, 5.341, -11, 14, 10.72, 10);
  spire(g, f, 0, 6, -12, 3.169, 11.267, true);
  for (let s of [-1, 1]) {
    spire(g, f, s * 5.66, 0, -8, 2.226, 13.25, true);
    spire(g, f, s * 11.3, 0, -2.703, 2.087, 8.013, false);
    spire(g, f, s * 3.61, 0, -2.153, 2.217, 9.51, true);
    box(g, stone, s * 7.623, 2.713, -2.842, 7.11, 5.443, 2.192);
    box(g, trim, s * 7.623, 0.41, -2.842, 7.14, 0.835, 2.432);
    for (let j = 0; j < 5; j++) box(g, stone, s * (5.01 + 1.38 * j), 5.806, -2.767, 0.834, 0.795, 1.866);
    for (let i = 1; i < 11; i++) box(g, trim, s * 7.648, i * 0.454, -1.74, 5.71, 0.027, 0.043);
    banner(g, f, s * 3.622, 6.541, 0.15, 1.654, 3.542);
    banner(g, f, s * 7.828, 5.26, -1.554, 1.373, 2.46);
  }
  box(g, stone, 0, 6.118, -2.17, 5.12, 2.8, 3.045);
  box(g, trim, 0, 7.424, -2.17, 5.13, 0.331, 3.264);
  for (let j = -2; j <= 2; j++) box(g, stone, 1.02 * j, 7.924, -1.116, 0.602, 0.763, 0.67);
  box(g, dark, 0, 2.563, -1.14, 4.71, 5.13, 0.31);
  for (let i = -5; i <= 5; i++) box(g, shade(dark, 1.62), i * 0.41, 2.556, -0.942, 0.372, 5.14, 0.122);
  for (let j = 1; j <= 3; j++) box(g, '#3a3233', 0, j * 1.18, -0.887, 4.42, 0.164, 0.152);
  for (let j = 0; j <= 12; j++) {
    const a = (j * PI) / 12;
    box(g, trim, 2.02 * cos(a), 3.173 + 2.02 * sin(a), -0.536, 0.474, 0.57, 0.542, 0, 0, a);
  }
  for (let s of [-1, 1]) {
    box(g, trim, s * 2.026, 1.61, -0.536, 0.482, 3.22, 0.542);
    rock(g, '#cb9248', s * 0.356, 2.102, -0.696, 0.168, 0.168, 0.181);
  }
  banner(g, f, 0, 7.284, -0.376, 1.49, 1.952);
}
function stall(g, f) {
  const wood = '#73412d',
    c = liveries[f][0];
  for (let i of [-1, 1]) for (let j of [-1, 1]) cyl(g, wood, i * 2, 1.457, j * 1.222, 0.074, 0.084, 2.921, 6);
  for (let i = 0; i < 9; i++) {
    let x = (i - 4) * 0.531,
      col = i % 2 ? '#f3d6a0' : c;
    box(g, col, x, 2.904, 0, 0.539, 0.087, 3.322, 0.121);
    box(g, col, x, 2.561, 1.63, 0.535, 0.33, 0.052);
    faces(g, col, [
      [x - 0.263, 2.411, 1.661],
      [x + 0.263, 2.411, 1.661],
      [x, 2.23, 1.661],
    ]);
  }
  for (let j = 0; j < 6; j++) box(g, j % 2 ? wood : '#a46239', 0, 0.083 + 0.157 * j, 0.821, 4.12, 0.138, 0.722);
  box(g, '#b57642', 0, 0.971, 0.821, 4.164, 0.124, 0.82);
  for (let j = 0; j < 5; j++) {
    let x = 1.44 - j * 0.298;
    cyl(g, '#783f2f', x, 1.173, 0.743, 0.119, 0.092, 0.244, 7);
    cyl(g, '#ffce7a', x, 1.341, 0.743, 0.057, 0.059, 0.107, 7);
  }
  for (let j = 0; j < 24; j++)
    rock(
      g,
      j % 3 ? '#b03d23' : '#d79833',
      -1.729 + 0.19 * (j % 7),
      1.135 + 0.051 * sin(j),
      0.59 + 0.138 * floor(j / 7),
      0.136,
    );
  box(g, wood, 0, 1.607, -1.112, 4, 1.151, 0.092);
  for (let j = 0; j < 7; j++) box(g, '#deae60', (j - 3) * 0.496, 1.593, -1.023, 0.176, 0.551, 0.076, 0, 0, 0.34);
}
function lamp(g, x, z, f) {
  const p = group(g, x, 0, z);
  cyl(p, '#493126', 0, 1.421, 0, 0.072, 0.114, 2.877);
  cyl(p, '#986239', 0, 2.66, 0, 0.251, 0.179, 0.15, 6);
  cyl(p, f === 2 ? '#fe7226' : '#ffe089', 0, 2.934, 0, 0.225, 0.217, 0.459, 6);
  cyl(p, '#4a4244', 0, 3.303, 0, 0.011, 0.344, 0.365, 6);
  for (let j = 0; j < 4; j++)
    cyl(p, '#3c352a', 0.167 * (j % 2 ? 1 : -1), 2.978, 0.167 * (j < 2 ? 1 : -1), 0.017, 0.021, 0.521);
}

function village(world, i) {
  let f = factions[i],
    p = group(world.root, f.x, altitude(f.x, f.z), f.z),
    g = group(p);
  g.scale.z = -Math.sign(f.z);
  const block = (x, z, w, d, h) => {
    let b = atBase(i, x, z);
    world.block(b.x, b.z, w / 2, d / 2, h, 'wall');
  };
  if (i === 1 || i === 2) {
    fortress(g, i);
    block(0, -2.52, 26.78, 5.03, 8);
    block(0, -10.5, 15.57, 12.27, 14);
    for (let s of [-1, 1]) {
      house(g, i, s * 15.968, 4, (-s * PI) / 2, 5.031, 3.83);
      block(s * 15.968, 4, 4.1, 5.044, 5.5);
      for (let j = 0; j < 3; j++) {
        box(g, '#74412d', s * (12.6 + j * 0.13), 0.62, 1.2 + 1.074 * j, 1.174, 1.24, 1.015);
      }
      block(s * 12.79, 2.275, 1.4, 3.24, 1.33);
    }
  } else {
    house(g, i, 0, -3.364, 0, 7.83, 6.479);
    block(0, -3.343, 7.963, 6.786, 6);
    if (i === 0) {
      const a = group(g, 0, -0.49, -9.223);
      a.scale.setScalar(3.67);
      pineShape(a, 0);
      block(0, -9.223, 2.267, 2.267, 26);
    }
    for (let s of [-1, 1]) {
      house(g, i, s * 9.053, -2.494, 0, 5.328, 4.55, i ? 0 : 1.74);
      block(s * 9.053, -2.494, 5.694, 4.66, 6.92);
      if (i === 0) block(s * 9.053, 0.816, 1.284, 2.57, 1.76);
      house(g, i, s * 16, 6, (-s * PI) / 2, 6, 4);
      block(s * 16, 6, 4.22, 6.205, 5.95);
      if (!i) {
        for (let j = 0; j < 4; j++) {
          let x = s * (5.11 + j * 4.263),
            z = -5.966 - (j % 2) * 1.946;
          let a = group(g, x, -0.399, z);
          a.scale.setScalar(1.631 + 0.418 * j);
          pineShape(a, j % 2);
          block(x, z, 1.21, 1.21, 18);
        }
      } else {
        const a = group(g, s * 7.149, 0, 14.21);
        a.rotation.y = PI;
        stall(a, 1);
        block(s * 7.149, 14.21, 4.121, 2.626, 3);
      }
    }
  }
  for (let s of [-1, 1]) {
    for (let z of [3.184, 13.52]) {
      lamp(g, s * 3.232, z, i);
      block(s * 3.232, z, 0.236, 0.236, 3.51);
    }
    for (let j = 0; j < 5; j++) {
      let x = s * (10.213 + j * 1.96),
        z = 11.125;
      cyl(g, '#68412e', x, 0.693, z, 0.101, 0.136, 1.436, 6);
      if (j < 4) for (let h of [0.57, 1.051]) box(g, '#925736', x + s * 0.979, h, z, 2.012, 0.144, 0.139);
    }
    block(s * 14.074, 11.125, 8.11, 0.249, 1.34);
  }
  let st = group(g, 6.173, 0, 7.476);
  stall(st, i);
  block(6.173, 7.476, 4.216, 2.715, 3.12);
  const shop = atBase(i, 6.173, 7.58),
    merchant = makeActor(3);
  merchant.root.position.set(shop.x, p.position.y, shop.z);
  merchant.root.rotation.y = f.z > 0 ? PI : 0;
  world.root.add(merchant.root);
  world.merchants.push(merchant);
  const flag = group(g, -2.285, 0, 1.674);
  cyl(flag, '#604128', 0, 2.432, 0, 0.055, 0.085, 4.904, 7);
  rock(flag, '#ffca56', 0, 4.931, 0, 0.137, 0.242, 0.137);
  banner(flag, i, 0, 4.671, 0.11, 1.174, 2.061);
  block(-2.285, 1.674, 0.23, 0.23, 5);
  for (let j = 0; j < 6; j++) {
    const x = -7.043 + (j % 3) * 1.007,
      z = 6.45 + floor(j / 3);
    if (j % 3 === 0) {
      box(g, '#935535', x, 0.51, z, 0.96, 1.014, 0.954);
      for (let u of [-1, 1]) box(g, '#5c3f30', x, 0.516 + u * 0.361, z, 1.014, 0.092, 0.967);
    } else {
      cyl(g, '#995d34', x, 0.592, z, 0.424, 0.465, 1.179, 9);
      for (let y of [0.174, 0.912]) cyl(g, '#413536', x, y, z, 0.469, 0.469, 0.099, 9);
    }
  }
  block(-6, 6.93, 3.017, 2.05, 1.19);
  villageDetails(g, i, rng(303 + i));
  for (let x of [-9.212, 9.28]) block(x + 0.35, 6.38, 1.47, 0.78, 1.22);
  if (i === 2) for (let s of [-1, 1]) block(s * 17.3, -11.54, 7.87, 14.332, 8.26);
  bake(p);
  const npc = atBase(i, 6.17, 9.318),
    point = atBase(i, 0, 2.054);
  world.shops.push({ ...npc, f: i });
  world.flags.push({ ...point, f: i });
}
function undergrowth(world, r) {
  let p = world.root,
    decor = group(p);
  for (let j = 0; j < 360; j++) {
    let x = r() * 196 - 98,
      z = r() * 196 - 98,
      i = zoneAt(x, z);
    if (channel(x, z) < 0.863 || site({ x, z }) || road(x, z) < 3.7 || world.near(x, z, 1)) continue;
    let y = altitude(x, z),
      w = 0.3 + r() * (i === 2 ? 3.5 : 1.27);
    let b = rock(decor, i === 2 ? '#584b48' : '#74776a', x, y - 0.17 * w, z, w, w * 0.803, w * 0.859);
    b.rotation.y = r() * TAU;
    if (w > 1.26) world.block(x, z, 0.704 * w, 0.687 * w, w * 0.732, 'stone');
  }
  for (let j = 0; j < 135; j++) {
    let t = (TAU * j) / 135,
      u = 100 / max(abs(sin(t)), abs(cos(t))),
      x = sin(t) * u,
      z = cos(t) * u;
    const h = 5 + r() * 12;
    let a = rock(decor, zoneAt(x, z) === 2 ? '#5b4e56' : '#686758', x, altitude(x, z), z, 6, h, 7);
    a.rotation.set(r() * 0.4, r() * PI, r() * 0.33);
  }
  bake(decor);
  // Meadow blades, leaves and scattered roadside stones share one buffer.
  const positions = [],
    colors = [],
    leaf = (v, c) => {
      positions.push(...v);
      for (let i = 0; i < 3; i++) colors.push(c.r, c.g, c.b);
    };
  const palette = [
    '#799331',
    '#99af3e',
    '#677c2f',
    '#bbc345',
    '#f9da62',
    '#fffbcb',
    '#ad8acb',
    '#ce772b',
    '#74633b',
    '#b3894c',
    '#755538',
    '#ad8655',
  ].map((s) => new T.Color(s));
  for (let i = 0; i < 24200; i++) {
    const x = r() * 194 - 97,
      z = r() * 194 - 97,
      roadside = road(x, z) < 2.65,
      a = abs(x) - 48,
      b = 48 - abs(z),
      f = zoneAt(x, z);
    if (channel(x, z) < -0.5) continue;
    if (site({ x, z }) && abs(a) < 10 && b < 13 && b > -3 && !roadside) continue;
    const y = altitude(x, z) - 0.042,
      h = 0.067 + r() * 0.392,
      flower = r() < 0.11;
    if (roadside) {
      const w = 0.066 + r() * 0.163;
      leaf([x - w, y + 0.058, z + w, x + w, y + 0.067, z, x, y + 0.085, z - w], palette[10 + (i % 2)]);
      continue;
    }
    for (let j = 0; j < 4; j++) {
      let u = x + r() * 0.341,
        v = z + r() * 0.262,
        q = y + h * (0.45 + r());
      leaf(
        [u, y, v, u + 0.071, y, v + 0.062, u + 0.133 - r() * 0.314, q, v + 0.091],
        palette[(f === 2 ? 8 : 0) + (j % (f === 2 ? 2 : 4))],
      );
      if (flower && j === 1) {
        const s = 0.071,
          c = palette[4 + (i % 4)];
        leaf([u - s, q - 0.042, v, u, q + 0.094, v + 0.04, u + s, q - 0.042, v], c);
        leaf([u, q - 0.042, v - s, u, q + 0.08, v, u, q - 0.042, v + s], c);
      }
    }
  }
  world.grass = groundTiles(p, positions, colors);
}
function wagonModel(p) {
  const root = group(p),
    g = group(root),
    wheels = [],
    hooves = [];
  const wood = '#774125',
    gold = '#e7ac54';
  box(g, wood, 0, 0.754, -1.168, 2.13, 0.325, 3.36);
  for (let j = 0; j < 4; j++) {
    let y = 0.952 + j * 0.172;
    for (let s of [-1, 1]) {
      box(g, '#b5703d', s * 1.06, y, -1.168, 0.107, 0.156, 3.32);
      box(g, '#a3612f', 0, y, -1.168 + s * 1.619, 2.09, 0.156, 0.104);
    }
  }
  for (let s of [-1, 1])
    for (let t of [-1, 1]) {
      let wheel = group(root, s * 1.203, 0.693, -1.168 + t * 1.058);
      wheels.push(wheel);
      rigid(wheel, 'wagon wheel', (a) => {
        mesh(a, new T.TorusGeometry(0.632, 0.071, 5, 14), wood).rotation.y = PI / 2;
        cyl(a, gold, 0, 0, 0, 0.119, 0.124, 0.226).rotation.z = PI / 2;
        for (let j = 0; j < 5; j++) box(a, wood, 0, 0, 0, 0.062, 1.24, 0.076, (j * PI) / 5);
      });
    }
  for (let j = 0; j < 9; j++) {
    const z = -2.642 + j * 0.377;
    for (let i = 0; i < 10; i++) {
      let a = (i * PI) / 10,
        b = ((i + 1) * PI) / 10;
      quad(
        g,
        j % 4 === 0 ? '#ae4528' : '#ffe3ac',
        [1.111 * cos(a), 1.537 + 1.176 * sin(a), z - 0.191],
        [1.111 * cos(a), 1.537 + 1.176 * sin(a), z + 0.191],
        [1.111 * cos(b), 1.537 + 1.176 * sin(b), z + 0.191],
        [1.111 * cos(b), 1.537 + 1.176 * sin(b), z - 0.191],
      );
    }
  }
  for (let j = 0; j < 6; j++) {
    box(g, '#c1863e', (j % 2) - 0.5, 1.201 + floor(j / 2) * 0.304, -1.884, 0.881, 0.293, 1.48);
    box(g, gold, (j % 2) - 0.5, 1.201 + floor(j / 2) * 0.304, -1.884, 0.09, 0.308, 1.501);
  }
  for (let s of [-1, 1]) {
    box(g, wood, s * 0.61, 0.864, 1.261, 0.088, 0.102, 2.211);
    rock(g, '#a86534', s * 0.235, 1.258, 1.796, 0.316, 0.391, 0.807);
  }
  const horse = '#9f562e';
  rock(g, horse, 0, 1.215, 1.84, 0.508, 0.566, 0.953);
  rod(g, horse, [0, 1.29, 2.294], [0, 2.047, 2.631], 0.371, 0.256);
  rock(g, horse, 0, 2.071, 2.783, 0.278, 0.277, 0.394);
  rock(g, '#4f3227', 0, 1.936, 3.071, 0.215, 0.163, 0.23);
  for (let s of [-1, 1]) {
    cyl(g, horse, s * 0.145, 2.36, 2.613, 0.012, 0.089, 0.27);
    rock(g, '#1d1818', s * 0.246, 2.128, 2.864, 0.043);
    for (let t of [-1, 1]) {
      const foot = group(root, s * 0.27, 1.034, 1.837 + t * 0.602);
      hooves.push(foot);
      rigid(foot, 'hoof', (a) => {
        cyl(a, horse, 0, -0.45, 0, 0.142, 0.081, 0.933);
        cyl(a, '#2e201b', 0, -0.906, 0.029, 0.097, 0.151, 0.206);
      });
    }
  }
  line3(
    g,
    '#3f241e',
    [
      [0, 2.311, 2.567],
      [0, 2.058, 2.319],
      [0, 1.496, 2.076],
    ],
    [0.127, 0.14, 0.112],
  );
  cyl(g, wood, 0, 1.34, 1.876, 0.535, 0.537, 0.26, 9, 0.507).rotation.x = PI / 2;
  bake(g);
  const sh = shadow(root, 4.07, 8.01);
  sh.position.y = 0.074;
  return { root, wheels, hooves };
}

class World {
  constructor() {
    const r = rng(20260214);
    this.root = group(scene);
    this.grid = new Map();
    this.blocks = [];
    this.flags = [];
    this.shops = [];
    this.merchants = [];
    this.dome = sky(this.root, r);
    scene.fog = new T.FogExp2(0xffeabd, 0.0125);
    this.root.add(new T.HemisphereLight(0xfff4ea, 0xc1b3b6, 1.47));
    let sun = new T.DirectionalLight(0xffe1a7, 2.36);
    this.sun = sun;
    sun.castShadow = true;
    sun.shadow.mapSize.set(1536, 1536);
    Object.assign(sun.shadow.camera, { left: -21, right: 21, top: 21, bottom: -21, near: 0.5, far: 95 });
    sun.shadow.bias = -0.00032;
    sun.shadow.normalBias = 0.038;
    this.root.add(sun, sun.target);
    terrain(this.root, r);
    this.river = riverScene(this, rng(2026));
    for (let i = 0; i < 4; i++) village(this, i);
    this.grove = new Grove(this.root, this, r);
    undergrowth(this, r);
    this.wagon = wagonModel(this.root);
    this.air = atmosphere(this);
    this.access = new Uint8Array(191 * 191);
    for (let z = -95; z <= 95; z++)
      for (let x = -95; x <= 95; x++) this.access[(z + 95) * 191 + x + 95] = Number(!this.near(x, z, 0.52));
    this.prev = new Int32Array(191 * 191);
    this.queue = new Int32Array(191 * 191);
    camera.fov = 61;
    camera.updateProjectionMatrix();
  }
  block(x, z, w, d, h, kind) {
    const b = { x, z, w, d, top: altitude(x, z) + h, kind };
    this.blocks.push(b);
    for (let j = floor((z - d - 1) / 5); j <= floor((z + d + 1) / 5); j++)
      for (let i = floor((x - w - 1) / 5); i <= floor((x + w + 1) / 5); i++) {
        let k = j * 100 + i;
        if (!this.grid.has(k)) this.grid.set(k, []);
        this.grid.get(k).push(b);
      }
  }
  around(x, z) {
    return this.grid.get(floor(x / 5) + floor(z / 5) * 100) || [];
  }
  near(x, z, r = 0.37, y = -99) {
    return this.around(x, z).some((b) => abs(b.x - x) < b.w + r && abs(b.z - z) < b.d + r && b.top > y);
  }
  support(p) {
    const y = surface(p.x, p.z);
    let top = 0;
    for (const b of this.around(p.x, p.z))
      if (abs(p.x - b.x) < b.w + 0.363 && abs(p.z - b.z) < b.d + 0.363) top = max(top, b.top - y);
    return top;
  }
  move(p, dx, dz, r = 0.363) {
    const y = surface(p.x, p.z) + (p.lift || 0) + 0.015;
    let x = clamp(p.x + dx, -EDGE, EDGE),
      z = clamp(p.z + dz, -EDGE, EDGE);
    if (!this.near(x, p.z, r, y)) p.x = x;
    if (!this.near(p.x, z, r, y)) p.z = z;
  }
  clear(a, b, r = 0.2) {
    const len = dist(a, b),
      steps = Math.ceil(len / 0.51);
    for (let i = 1; i < steps; i++)
      if (this.near(mix(a.x, b.x, i / steps), mix(a.z, b.z, i / steps), r, altitude(a.x, a.z) + 0.511))
        return false;
    return true;
  }
  // Breadth-first routing over a 1 m walkability grid, used only if sight is blocked.
  path(a, b) {
    const index = (p) => (Math.round(p.z) + 95) * 191 + Math.round(p.x) + 95;
    let start = index(a),
      target = index(b),
      q = this.queue,
      prev = this.prev;
    let head = 0,
      tail = 1,
      best = start,
      dBest = 1e8;
    prev.fill(-1);
    q[0] = start;
    prev[start] = start;
    while (head < tail) {
      const u = q[head++],
        x = u % 191,
        z = floor(u / 191),
        d = (x - 95 - b.x) ** 2 + (z - 95 - b.z) ** 2;
      if (d < dBest) {
        best = u;
        dBest = d;
      }
      if (u === target || d < 1) break;
      for (let v of [x < 190 ? u + 1 : -1, x > 0 ? u - 1 : -1, u + 191, u - 191]) {
        if (this.access[v] && prev[v] === -1) {
          prev[v] = u;
          q[tail++] = v;
        }
      }
    }
    let route = [];
    for (let u = best; u !== start; u = prev[u]) route.push({ x: (u % 191) - 95, z: floor(u / 191) - 95 });
    route.reverse();
    return route;
  }
  update(pos, t) {
    this.dome.position.copy(camera.position);
    this.river(t);
    this.air.update(pos, t);
    this.grove.update(camera.position, pos);
    for (const tile of this.grass)
      tile.visible = dist(tile.geometry.boundingSphere.center, pos) < (lowDetail ? 35 : 63);
    const x = Math.round(pos.x * 12) / 12,
      z = Math.round(pos.z * 12) / 12,
      y = altitude(x, z);
    this.sun.position.set(x - 24, y + 35, z + 17);
    this.sun.target.position.set(x, y, z);
    for (const a of this.merchants) {
      a.root.visible = dist(pos, a.root.position) < 62;
      if (a.root.visible) a.pose(0);
    }
  }
  dispose() {
    this.air.dispose();
    this.sun.shadow.dispose();
    disposeTree(this.root);
    scene.fog = null;
  }
}

// The three crossings line up with the main roads. The rest of the river can be forded.
function riverScene(world, r) {
  const g = group(world.root),
    water = group(world.root),
    reeds = group(world.root);
  const marks = [],
    ripple = group(world.root);
  for (let x = -104; x < 104; x++) {
    const depth = (x, t) => [x, -0.139, riverZ(x) + riverWidth(x) * t];
    for (let j = 0; j < 8; j++) {
      let a = j / 4 - 1,
        b = a + 0.25;
      const c = shade(
        ['#73b7ac', '#428e91', '#347887', '#3b8291', '#44858e', '#438896', '#61a29e', '#88c4ad'][j],
        0.891 + r() * 0.156,
      );
      quad(water, c, depth(x, a), depth(x, b), depth(x + 1, b), depth(x + 1, a));
    }
    for (let j = 0; j < 7; j++) {
      let z = riverZ(x) + (r() * 2 - 1) * riverWidth(x) * 0.868;
      marks.push([x, z, 0.118 + r() * 0.689, 0.019 + 0.051 * r(), TAU * r()]);
    }
    if (abs(x) < 7.19 || abs(abs(x) - 48) < 3.59) continue;
    for (let s of [-1, 1]) {
      const z = riverZ(x) + s * (riverWidth(x) + r() * 0.72 - 0.39);
      if (r() < 0.37) {
        let v = 0.225 + r() * 0.536;
        rock(reeds, r() < 0.5 ? '#7c7a64' : '#7d715c', x, altitude(x, z) - 0.065, z, v, 0.583 * v, v * 1.096);
      }
      if (r() < 0.333)
        for (let j = 0; j < 13; j++) {
          let dx = x + r() * 0.767,
            dz = z + r() * 0.554,
            y = altitude(dx, dz) - 0.167,
            h = 0.529 + r() * 0.883;
          faces(reeds, j % 3 ? '#809344' : '#977c3c', [
            [dx, y, dz],
            [dx + 0.085, y, dz + 0.057],
            [dx + 0.119 - r() * 0.25, y + h, dz + 0.164],
          ]);
          if (j % 4 === 0)
            rod(reeds, '#774625', [dx, y + h - 0.295, dz], [dx + 0.062, y + h, dz], 0.032, 0.025, 4);
        }
    }
  }
  const foam = new T.MeshBasicMaterial({
    color: '#d7ffff',
    transparent: true,
    opacity: 0.595,
    depthWrite: false,
  });
  foam.userData.dispose = true;
  const m = instances(
    ripple,
    geo('plane', () => new T.PlaneGeometry(1, 1)),
    foam,
    marks.length,
    false,
  );
  m.count = marks.length;
  const a = new T.Object3D();
  a.rotation.x = -PI / 2;
  const w = bake(water);
  w.castShadow = false;
  w.receiveShadow = true;
  bake(reeds);
  for (let x of [-48, 0, 48]) {
    let wide = !x,
      u = wide ? 6.51 : 2.39;
    for (let j = 0; j < 32; j++) {
      const z = -9.0675 + j * 0.585,
        y = surface(x, z);
      box(g, shade(wide ? '#a99579' : '#946340', 0.823 + r() * 0.36), x, y - 0.116, z, u * 2, 0.218, 0.584);
      if (wide) {
        for (let k = 0; k < 3; k++) {
          let dx = (r() * 2 - 1) * 6.2;
          box(g, '#97836b', dx, y + 0.008, z, 0.042, 0.018, 0.58);
        }
      }
    }
    for (let s of [-1, 1]) {
      for (let k = -3; k <= 3; k++) {
        const z = k * 2.371,
          y = surface(x, z),
          dx = x + s * (u - 0.083);
        if (wide && abs(z) > 3) continue;
        box(
          g,
          wide ? '#8a7560' : '#593821',
          dx,
          (y - 1) * 0.5,
          z,
          wide ? 0.431 : 0.251,
          2.88 + y,
          wide ? 0.493 : 0.27,
        );
        cyl(g, '#b7905d', dx, y + 0.923, z, 0.213, 0.223, 0.153, 6);
        if (k < 3 && (!wide || k < 1)) {
          const next = surface(x, z + 2.371);
          for (let c of [0.391, 0.792])
            rod(
              g,
              wide ? '#b5a27b' : '#684833',
              [dx, y + c, z],
              [dx, next + c, z + 2.371],
              wide ? 0.127 : 0.075,
              wide ? 0.127 : 0.075,
              5,
            );
        }
      }
      let dx = x + s * (u - 0.084),
        d = wide ? 3.34 : 8.26;
      world.block(dx, 0, 0.116, d, 1.64, 'rail');
      for (let z of [-6.25, 6.25]) box(g, wide ? '#756455' : '#583925', x, -0.511, z, u * 1.981, 1.639, 0.569);
      box(g, wide ? '#786955' : '#583925', dx, 0.032, 0, 0.282, 0.631, 17.916);
    }
  }
  bake(g);
  return (t) => {
    for (let i = 0; i < marks.length; i++) {
      let [x, z, w, h, phase] = marks[i],
        q = t * 1.03 + phase;
      a.position.set(x + 0.29 * sin(q), -0.125, z + 0.087 * cos(q));
      a.scale.set(w * (0.53 + 0.465 * cos(q)), h, 1);
      a.updateMatrix();
      m.setMatrixAt(i, a.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  };
}

// Small-scale colour and movement at street level, grouped to minimise draw calls.
function villageDetails(p, f, r) {
  const a = group(p),
    green = f === 2 ? ['#684226', '#713726', '#8a552e'] : ['#46652f', '#7a962f', '#5b833b'];
  const flower =
    f === 0
      ? ['#cfb4e6', '#fff8c8', '#ffb01a']
      : f === 2
        ? ['#ff682b', '#e68b36', '#a13e2e']
        : ['#ffdf5b', '#fff9cd', '#d85d28'];
  function planter(x, z, span) {
    for (let j = 0; j < span * 23; j++) {
      let px = x + span * (r() - 0.5),
        pz = z + (r() - 0.5) * 0.73,
        h = 0.195 + r() * 0.407;
      for (let k = 0; k < 6; k++) {
        const angle = (TAU * k) / 6,
          v = sin(angle),
          u = cos(angle),
          s = 0.12 + r() * 0.41;
        quad(
          a,
          green[k % 3],
          [px, 0, pz],
          [px + s * v * 0.55 - u * 0.067, h * 0.5, pz + s * u * 0.55 - v * 0.054],
          [px + s * v, h * 0.696, pz + s * u],
          [px + s * v * 0.55 + u * 0.067, h * 0.54, pz + s * u * 0.55 + v * 0.054],
        );
      }
      if (j % 4 === 0) {
        rod(a, green[0], [px, 0, pz], [px, h, pz], 0.016, 0.009, 4);
        for (let k = 0; k < 4; k++) {
          let v = sin((k * PI) / 2 + 0.41),
            u = cos((k * PI) / 2 + 0.41);
          faces(a, flower[j % 3], [
            [px, h - 0.039, pz],
            [px + 0.103 * v + 0.063 * u, h + 0.034, pz + 0.084 * u - 0.059 * v],
            [px + 0.1 * v - 0.062 * u, h + 0.034, pz + 0.084 * u + 0.057 * v],
          ]);
        }
      }
    }
  }
  for (let s of [-1, 1]) {
    planter(s * 3.39, 13.6, 1.085);
    planter(s * 3.38, 3.1, 1.1);
    planter(s * 7.326, f === 0 ? 1.14 : 0.621, 3.41);
    planter(s * 13.428, 11.105, 5.41);
    for (let i = 0; i < 18; i++) {
      const x = s * (2.89 + r() * 0.59),
        z = 12.88 + r() * 1.352,
        h = 0.083 + r() * 0.105;
      rock(a, '#817665', x, 0.011, z, h, h * 0.87, h * 0.96);
    }
  }
  // Broken pavers on the steps and at the mouth of each square.
  const col = f === 2 ? '#786a61' : f === 1 ? '#c7a576' : '#b89862';
  for (let j = 0; j < 218; j++) {
    const z = r() * 13.875,
      x = (r() - 0.5) * (z > 5 ? 8 : 4.34);
    if (z > 2.21 && r() < 0.653) continue;
    const h = 0.146 + r() * 0.254;
    let m = cyl(a, shade(col, 0.865 + r() * 0.311), x, 0.014, z, h, h + 0.042, 0.053, 6, r() * 0.27 + 0.53);
    m.rotation.y = r() * PI * 0.23;
  }
  for (let x of [-9.212, 9.28]) {
    for (let j = 0; j < 3; j++) {
      const b = group(a, x + (j % 2) * 0.71, 0.325 + floor(j / 2) * 0.566, 6.38);
      b.rotation.y = 0.41 * j;
      box(b, '#c69545', 0, 0, 0, 0.77, 0.621, 0.736);
      for (let s of [-1, 1]) box(b, '#83602e', 0.205 * s, 0, 0, 0.051, 0.651, 0.764);
    }
  }
  if (f === 2) {
    for (let s of [-1, 1])
      for (let j = 0; j < 6; j++) {
        let h = 3.1 + 7 * r();
        rock(a, '#554951', s * (15 + r() * 5), 0, -7 - j * 1.72, 4.48, h, 4.53).rotation.z = s * 0.27;
      }
  }
}
function atmosphere(world) {
  const r = rng(20190),
    p = world.root;
  const beacons = [];
  for (let i = 0; i < 4; i++)
    for (let s of [-1, 1])
      for (let z of [3.184, 13.52]) {
        const v = atBase(i, s * 3.232, z);
        beacons.push(v.x, altitude(v.x, v.z) + 2.969, v.z);
      }
  function points(coords, size, color, opacity) {
    const b = new T.BufferGeometry();
    b.setAttribute('position', new T.Float32BufferAttribute(coords, 3));
    const m = new T.PointsMaterial({
      color,
      map: blob,
      size,
      transparent: true,
      opacity,
      blending: T.AdditiveBlending,
      depthWrite: false,
    });
    const o = new T.Points(b, m);
    o.frustumCulled = false;
    p.add(o);
    return o;
  }
  const lamps = points(beacons, 2.207, '#ffab3b', 0.87);
  const dust = Float32Array.from({ length: 132 * 3 }, r),
    floating = points(new Float32Array(dust.length), 0.114, '#ffe477', 0.84);
  const vapour = points(new Float32Array(22 * 3), 1.56, '#ebe6cd', 0.248);
  const pos = floating.geometry.attributes.position,
    smoke = vapour.geometry.attributes.position;
  return {
    update(q, t) {
      lamps.material.opacity = 0.87 + sin(t * 7) * 0.093 + 0.048 * sin(t * 17);
      const y = surface(q.x, q.z);
      for (let j = 0; j < dust.length; j += 3) {
        let x = dust[j] * 32,
          z = dust[j + 1] * 32,
          k = dust[j + 2];
        x = ((x + sin(k * 14 + t * 0.51) - q.x + 160) % 32) - 16 + q.x;
        z = ((z + sin(k * 7 + t * 0.379) - q.z + 160) % 32) - 16 + q.z;
        pos.setXYZ(j / 3, x, y + 0.19 + k * 4.439 + 0.448 * cos(k + t * 1.21 + j), z);
      }
      pos.needsUpdate = true;
      let f = zoneAt(q.x, q.z),
        b = atBase(f, 2.27, -4.342);
      vapour.visible = f === 3;
      if (f === 3) {
        for (let i = 0; i < 22; i++) {
          let a = (t * 0.245 + i * 0.076) % 1;
          smoke.setXYZ(i, b.x - a * a * 3 + 0.33 * a * sin(i * 7), 5.76 + a * 4.77, b.z + sin(t + i) * 0.148);
        }
        smoke.needsUpdate = true;
      }
    },
    dispose() {
      for (let o of [lamps, floating, vapour]) o.material.dispose();
    },
  };
}
