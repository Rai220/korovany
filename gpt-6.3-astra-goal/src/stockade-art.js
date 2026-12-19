'use strict';
// Freestanding fixtures on actual valley supports. All opaque static parts
// share one wood/iron pass. Animating leaves, hanging cloth and gates move
// in their own local frames independently of the world collision grid.
const postIron = '#39383b',
  postBronze = '#b38344',
  postOak = '#73523c';
function postPike(p, a, b, r = 0.08) {
  return clad(rod(p, postOak, a, b, r, r, 6), inlay.wood);
}
function postBar(p, c, a, b, r = 0.04) {
  return rod(p, c, a, b, r, r, 7);
}
// Each half of the hammered crest stays with its own hinge after impact.
function postCrest(door, sign) {
  const g = group(door, -2.249 * sign, 1.618, 0.362);
  g.scale.x = sign;
  const bone = '#cda563',
    patina = '#815437';
  const strand = [
    [0.202, 0.31, 0],
    [0.546, 0.277, 0.034],
    [0.882, 0.36, 0.061],
    [1.081, 0.57, 0.085],
    [1.14, 0.81, 0.091],
    [1.033, 1.066, 0.13],
  ];
  line3(g, bone, strand, [0.154, 0.171, 0.129, 0.1, 0.078, 0.009], 8);
  line3(
    g,
    patina,
    [
      [0.18, 0.28, -0.11],
      [0.76, 0.236, -0.06],
      [1.082, 0.44, 0.013],
    ],
    [0.157, 0.068, 0.03],
    6
  );
  const plate = (a, b, c) => faces(g, bone, [a, b, c]);
  plate([0, 0.51, 0.083], [0.552, 0.196, 0.056], [0.067, -0.224, 0.115]);
  plate([0, 0.51, 0.083], [0.067, -0.224, 0.115], [0, -0.887, 0.182]);
  plate([0.067, -0.224, 0.115], [0.342, -0.024, 0.088], [0.166, -0.719, 0.142]);
  plate([0.067, -0.224, 0.115], [0.166, -0.719, 0.142], [0, -0.887, 0.182]);
  plate([0.075, -0.13, 0.072], [0.527, -0.012, 0.055], [0.43, -0.22, 0.01]);
  postBar(g, patina, [0.062, 0.402, 0.143], [0.063, -0.592, 0.19], 0.032);
  postBar(g, postBronze, [0.047, -0.715, 0.188], [0.138, -0.612, 0.166], 0.037);
  for (let k = 0; k < 3; k++)
    postBar(g, postIron, [0.39 + k * 0.074, 0.43, 0.03], [0.372 + k * 0.074, 0.122, 0.046], 0.019);
  for (let i = 0; i < 8; i++) {
    const x = 1.107 + 0.116 * i,
      y = 0.063 + 0.561 * (i / 7) ** 1.62;
    const ring = group(g, x, y, -0.062);
    ring.rotation.z = i * 0.094;
    ring.rotation.x = i % 2 === 0 ? 0.928 : 0;
    for (const side of [-1, 1]) {
      postBar(ring, postIron, [-0.075, 0, 0], [0, 0.057 * side, 0], 0.022);
      postBar(ring, postIron, [0, 0.057 * side, 0], [0.076, 0, 0], 0.022);
    }
  }
}
function postRoof(p, y) {
  for (let row = 0; row < 2; row++) {
    const h = y + row * 0.756,
      w = 1.44 * (1 - 0.37 * row);
    const ring = (t, v) => [
      [-w * t, h + v, -w * t],
      [w * t, h + v, -w * t],
      [w * t, h + v, w * t],
      [-w * t, h + v, w * t],
    ];
    const a = ring(1, 0),
      b = ring(0.674, 0.223),
      c = ring(row ? 0.13 : 0.49, 0.826);
    for (let k = 0; k < 4; k++) {
      const j = (k + 1) % 4;
      clad(quad(p, '#712c25', a[k], a[j], b[j], b[k]), inlay.bark);
      clad(quad(p, '#63343a', b[k], b[j], c[j], c[k]), inlay.clay);
      postBar(p, postBronze, a[k], b[k], 0.043);
      postBar(p, postBronze, b[k], c[k], 0.035);
      postBar(p, postBronze, a[k], a[j], 0.044);
      for (let u = 1; u < 6; u++) {
        const edge = (v) => v[k].map((n, i) => mix(n, v[j][i], u / 6));
        postBar(p, '#392723', edge(b), edge(c), 0.021);
      }
    }
  }
  cyl(p, postBronze, 0, y + 1.694, 0, 0.022, 0.161, 0.58, 6);
}
function postBanner(p, x, y, z, free) {
  const cloth = canvas(192, 336),
    c = cloth.getContext('2d'),
    r = rng(315);
  const gold = free ? '#ffebba' : '#e0ad67';
  c.fillStyle = free ? '#184e51' : '#742520';
  c.fillRect(0, 0, 192, 336);
  c.fillStyle = free ? '#236466' : '#481821';
  c.fillRect(16, 0, 160, 336);
  c.fillStyle = '#130e1ba6';
  c.fillRect(30, 0, 132, 270);
  c.fillStyle = gold;
  for (const a of [8, 22, 168, 182]) c.fillRect(a, 0, 2, 336);
  // A pair of horns above the iron yoke. Liberated, the tower flies
  // the harpooners' open ring in gold thread on blue-green cloth.
  c.save();
  c.translate(96, 128);
  if (!free) {
    for (const sign of [-1, 1]) {
      c.save();
      c.scale(sign, 1);
      c.beginPath();
      c.moveTo(4, 3);
      c.lineTo(35, -11);
      c.bezierCurveTo(66, -24, 55, -48, 44, -72);
      c.bezierCurveTo(97, -25, 79, 3, 37, 17);
      c.lineTo(25, 70);
      c.lineTo(5, 88);
      c.lineTo(9, 46);
      c.lineTo(5, 31);
      c.closePath();
      c.fill();
      c.fillStyle = '#210f1a';
      c.beginPath();
      c.moveTo(34, 14);
      c.lineTo(26, 30);
      c.lineTo(13, 33);
      c.closePath();
      c.fill();
      c.restore();
    }
    c.fillRect(-3, -42, 6, 113);
  } else {
    c.strokeStyle = gold;
    c.lineWidth = 10;
    c.beginPath();
    c.arc(0, 6, 52, -0.99, 4.13);
    c.stroke();
    c.beginPath();
    c.moveTo(-9, 49);
    c.lineTo(7, -47);
    c.lineTo(-10, -35);
    c.lineTo(14, -78);
    c.lineTo(26, -29);
    c.lineTo(15, -47);
    c.lineTo(-1, 49);
    c.fill();
  }
  c.rotate(PI / 4);
  for (const t of [-80, 78, 86]) c.fillRect(t, t, 8, 8);
  c.restore();
  for (let j = 0; j < 1600; j++) {
    c.fillStyle = r() > 0.6 ? '#ffdf9f1a' : '#12111233';
    c.fillRect(r() * 192, r() * 336, r() * 4, 0.43 + r());
  }
  const map = new T.CanvasTexture(cloth);
  map.colorSpace = T.SRGBColorSpace;
  const mat = new T.MeshLambertMaterial({ map, side: T.DoubleSide });
  mat.userData.dispose = true;
  mat.onBeforeCompile = (s) => {
    s.uniforms.t = climate.time;
    s.uniforms.breeze = climate.wind;
    s.vertexShader =
      'uniform float t,breeze;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        'vec3 transformed=position;float edge=1.-uv.y;transformed.z+=edge*(.046+.131*breeze)*sin(t*3.64+position.x*4.81+position.y*2.36);'
      );
  };
  const g = new T.PlaneGeometry(1.76, 3.24, 14, 15),
    uv = g.attributes.uv,
    v = g.attributes.position;
  for (let i = 0; i < v.count; i++) {
    const u = uv.getX(i),
      b = 1 - uv.getY(i);
    v.setY(i, -3.24 * b + 3.24 * (0.32 * abs(u - 0.5) + 0.048 * r()) * pow(b, 8));
    v.setZ(i, 1.76 * (0.036 * sin(23 * u + b) + 0.057 * b));
  }
  g.computeVertexNormals();
  const obj = mesh(p, g, mat, x, y, z);
  obj.castShadow = false;
  return obj;
}
function postLantern(root, x, y, z, size) {
  const frame = group(root, x, y, z),
    body = group(frame);
  for (let k = 0; k < 6; k++) {
    const a = (TAU * k) / 6;
    postBar(body, postIron, [0.16 * sin(a), 0, 0.16 * cos(a)], [0.243 * sin(a), 0.38, 0.243 * cos(a)], 0.03);
  }
  cyl(body, postIron, 0, 0.04, 0, 0.194, 0.143, 0.14, 7);
  cyl(body, postBronze, 0, 0.36, 0, 0.251, 0.25, 0.052, 7);
  bake(body);
  const flame = kindle(frame, 0, 0.154, 0, 0.593, 1.159, 'torch', y);
  world.blazes.push({ item: flame, x, z });
  frame.scale.setScalar(size);
  return frame;
}
function postWalker(parent, id) {
  const i = id === 0 ? 11 : 21;
  const a = makeActor(id ? 1 : 2, false, {
    ...valleyFaces[i],
    model: wardrobe[i],
    name: id ? 'Аксен' : 'Мина',
  });
  parent.add(a.root);
  a.contact = shadow(parent, 1.13, 1.27);
  return a;
}
function showPostWalker(a, q, dt, prisoner, helping) {
  a.root.position.set(q.x, surface(q.x, q.z), q.z);
  a.root.rotation.y = q.yaw;
  a.contact.position.set(q.x, a.root.position.y + 0.055, q.z);
  heelShade(a.contact, q.x, q.z);
  const weight = clamp((q.speed || 0) * 0.276, 0, 1);
  a.pose(q.step || 0, weight);
  const b = a.rig.bones;
  if (prisoner) {
    b.spine.rotation.x += 0.22;
    b.neck.rotation.x += 0.11 + 0.067 * sin(clock * 2.81);
    a.arms.forEach(({ arm, fore }, i) => {
      arm.rotation.x = -0.27;
      fore.rotation.x = -0.99;
      fore.rotation.y = i ? 0.36 : -0.36;
    });
  } else if (helping) {
    b.chest.rotation.x += 0.319;
    a.arms.forEach(({ arm, fore }) => {
      arm.rotation.x = -1.18;
      fore.rotation.x = -0.254;
    });
  } else if (weight < 0.2) a.greet(0.319 + 0.134 * sin(clock * 3.4));
  stanceOnBank(a, q, dt);
}
class StockadeArt {
  constructor(post) {
    this.post = post;
    const p = (this.root = new ActorGroup());
    world.root.add(p);
    p.name = 'Чёрная застава';
    const build = group(p),
      fine = group(p);
    this.detail = fine;
    const rand = rng(942589);
    for (const [x, z, X, Z] of postWalls) {
      const n = Math.ceil(Math.hypot(X - x, Z - z) / 0.337);
      const end = x === X;
      const side = end ? (x < 35 ? -0.16 : 0.16) : 0;
      const offset = end ? 0 : z > 18 ? 0.16 : -0.16;
      for (let i = 0; i <= n; i++) {
        const u = mix(x, X, i / n),
          v = mix(z, Z, i / n),
          base = surface(u, v);
        const high = base + 2.166 + 0.384 * rand() + 0.47 * (i % 5 === 0);
        const width = 0.148 + 0.039 * rand();
        const c = rand() < 0.33 ? '#473432' : rand() < 0.4 ? '#68503b' : '#71523a';
        const tip = group(build, u, base, v);
        const stake = lathe(
          tip,
          c,
          [
            [-0.431, width],
            [high - base - 0.13, width * 0.918],
            [high - base + 0.431, 0.018, 0.025, (rand() - 0.5) * 0.19, (rand() - 0.5) * 0.194],
          ],
          5
        );
        clad(stake, inlay.bark);
        if (i % 5 === 0) {
          cyl(fine, postIron, u, high - 0.29, v, 0.217, 0.211, 0.145, 6);
          cyl(fine, postBronze, u, high - 0.39, v, 0.207, 0.198, 0.047, 6);
        }
        if (i % 4 === 0 && i < n) {
          const t = min(n, i + 4) / n,
            sx = mix(x, X, t),
            sz = mix(z, Z, t);
          for (const h of [0.57, 1.89]) {
            const a = [u + side, base + h, v + offset],
              b = [sx + side, surface(sx, sz) + h, sz + offset];
            postPike(build, a, b, h === 0.57 ? 0.086 : 0.069);
          }
        }
      }
    }
    const gy = surface(35.5, 24);
    this.doors = [];
    for (const sign of [-1, 1]) {
      const x = 35.5 + sign * 2.25;
      for (const dz of [-0.24, 0.25]) {
        const base = surface(x, 24 + dz);
        clad(box(build, '#332930', x, gy + 1.83, 24 + dz, 0.384, 4.18 + abs(gy - base), 0.418), inlay.beam);
        for (const t of [0.55, 2.87, 3.75]) box(build, postBronze, x, gy + t, 24 + dz, 0.46, 0.121, 0.47);
      }
      postPike(build, [x, gy + 2.16, 24.35], [x + 0.91 * sign, gy - 0.19, 25.04], 0.119);
      const hinge = group(p, x, gy, 24),
        door = group(hinge);
      this.doors.push(hinge);
      for (let j = 0; j < 9; j++) {
        const u = (j + 0.5) * 0.25,
          at = x - sign * u;
        const base = surface(at, 24) - gy - 0.17;
        clad(
          box(
            door,
            rand() < 0.45 ? '#552e26' : '#69392c',
            -sign * u,
            (base + 3.09) * 0.5,
            0,
            0.245,
            3.09 - base,
            0.2
          ),
          inlay.wood
        );
      }
      for (const h of [0.59, 1.49, 2.71]) {
        box(door, postIron, -sign * 1.13, h, 0.136, 2.24, 0.191, 0.11);
        for (let j = 0; j < 7; j++)
          cyl(door, postBronze, -sign * (0.16 + 0.317 * j), h, 0.231, 0.041, 0.057, 0.063, 6).rotation.x =
            PI / 2;
      }
      postPike(door, [-0.147 * sign, 0.471, 0.24], [-2.12 * sign, 2.886, 0.24], 0.093);
      postCrest(door, sign);
      bakeCraft(door);
    }
    for (let i = 0; i < 3; i++)
      clad(
        box(
          build,
          i === 1 ? '#402937' : '#855232',
          35.5,
          gy + 3.47 + i * 0.21,
          24,
          5.61 + i * 0.34,
          0.224,
          0.782
        ),
        inlay.wood
      );
    for (let j = -4; j <= 4; j++)
      cyl(build, postIron, 35.5 + j * 0.632, gy + 4.21, 24, 0.015, 0.173, 0.711 + 0.287 * (j % 2 === 0), 5);
    const watch = group(build, 31, surface(31, 22.18), 22.18);
    for (const side of [-1, 1])
      for (const sign of [-1, 1])
        clad(box(watch, postOak, 0.857 * side, 1.96, sign * 0.857, 0.19, 5.63, 0.19), inlay.beam);
    for (let k = 0; k < 2; k++) {
      const y = 1.26 + k * 1.91;
      for (const s of [-1, 1]) {
        postPike(watch, [-0.86, y - 0.878, 0.9 * s], [0.86, y + 0.87, 0.9 * s], 0.065);
        postPike(watch, [-0.86, y - 0.878, 0.9 * s], [-0.86, y + 0.87, -0.9 * s], 0.065);
      }
    }
    for (let i = 0; i < 3; i++)
      clad(box(watch, '#45372b', 0, 3.07 + 0.6 * i, 0, 2.27, 0.15, 2.22), inlay.wood);
    for (let i = 0; i < 9; i++) box(watch, postOak, 0.98, 1.9 + i * 0.22, 0, 0.18, 0.088, 0.67);
    postRoof(watch, 4.79);
    for (const side of [-1, 1]) {
      postPike(
        build,
        [31 + side * 0.84, watch.position.y + 4.37, 23.04],
        [31 + side * 0.93, gy + 4.46, 23.62],
        0.077
      );
      postBar(
        build,
        postBronze,
        [31 + side * 0.84, watch.position.y + 5.25, 23.03],
        [31 + side * 0.93, gy + 4.46, 23.62],
        0.026
      );
    }
    postBar(build, postBronze, [29.93, gy + 4.46, 23.62], [32.07, gy + 4.46, 23.62], 0.07);
    this.hostileFlag = postBanner(p, 31, gy + 4.46, 23.65, false);
    this.rebelFlag = postBanner(p, 31, gy + 4.46, 23.65, true);
    this.torch = postLantern(p, 31, watch.position.y + 3.31, 22.54, 0.75);
    this.gateLight = postLantern(p, 37.75, gy + 2.64, 24.61, 0.83);
    // A torn strip of the wheelwright's shawl marks the west hatch.
    this.wicket = group(p, 29.5, surface(29.5, 15.5), 15.5);
    for (let i = 0; i < 6; i++)
      clad(box(this.wicket, '#75503a', 0, 0.991, (i - 2.5) * 0.33, 0.196, 2.71, 0.318), inlay.wood);
    for (const y of [0.61, 1.817]) box(this.wicket, postIron, -0.093, y, 0, 0.106, 0.106, 2.13);
    for (const side of [-1, 1]) {
      postBar(this.wicket, '#a88042', [-0.18, 1.421, 0], [-0.139, 1.5, side * 0.815], 0.029);
      for (let i = 0; i < 8; i++) {
        const hem = (j, k) => [
          -0.213 - 0.049 * sin(j * 0.782 + k),
          1.421 - 0.122 * j,
          side * (0.036 * j + 0.089 * k + 0.053 * cos(j * 0.761)),
        ];
        quad(this.wicket, i % 2 ? '#19886f' : '#1f927e', hem(i, 0), hem(i, 1), hem(i + 1, 1), hem(i + 1, 0));
      }
    }
    rock(this.wicket, '#2b806c', -0.218, 1.41, 0, 0.13, 0.101, 0.148, 0);
    bakeCraft(this.wicket);
    for (const z of [14.39, 16.62])
      postPike(
        build,
        [29.52, this.wicket.position.y - 0.71, z],
        [29.52, this.wicket.position.y + 3.047, z],
        0.159
      );
    box(build, postOak, 29.5, this.wicket.position.y + 2.81, 15.5, 0.33, 0.27, 2.67);
    for (let i = 0; i < 5; i++) {
      const z = 17.12 + i * 1.425;
      const y = surface(29.5, z) + 1.923;
      postBar(fine, '#b89154', [29.53, y, z], [29.186, y, z], 0.034);
      quad(
        fine,
        '#2c8070',
        [29.29, y, z - 0.11],
        [29.25, y - 0.51, z - 0.05],
        [29.29, y - 0.35, z + 0.09],
        [29.31, y, z + 0.065]
      );
    }
    const wheel = group(build, 31.84, surface(31.84, 13.02), 13.02);
    box(wheel, postOak, 0, 0.61, 0, 0.58, 1.57, 0.47);
    for (const x of [-0.23, 0.23])
      cyl(wheel, postIron, x, 1.16, 0.13, 0.49, 0.49, 0.067, 12).rotation.z = PI / 2;
    cyl(wheel, '#c34024', 0, 1.16, 0.13, 0.343, 0.343, 0.46, 10).rotation.z = PI / 2;
    const spool = [31.84, wheel.position.y + 1.46, 13.19];
    const hook = [34.54, surface(34.54, 12.5) + 3.41, 12.63];
    postPike(build, [hook[0], hook[1] - 3.86, hook[2]], hook, 0.066);
    const base = surface(postSite.basket.x, postSite.basket.z);
    const peak = [39.85, base + 4.98, 20.84];
    this.fuse = group(p);
    this.line = [
      spool,
      hook,
      [37.1, hook[1] - 0.11, 12.63],
      [40.98, hook[1] + 0.32, 12.63],
      [41.05, base + 3.166, 18.31],
      peak,
    ];
    line3(this.fuse, '#db4a23', this.line, 0.044, 6);
    bake(this.fuse);
    const beacon = group(build, 39.85, base, 20.84);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        postPike(beacon, [0.92 * sx, -0.74, 0.91 * sz], [0.56 * sx, 4.8, 0.54 * sz], 0.132);
        postPike(beacon, [0.84 * sx, 0.44, 0.85 * sz], [0.66 * sx, 2.44, -0.64 * sz], 0.069);
        for (let j = 1; j < 4; j++)
          box(beacon, postIron, sx * (0.91 - j * 0.07), j, 0.84 * sz, 0.311, 0.145, 0.298);
      }
    lathe(
      beacon,
      postIron,
      [
        [3.81, 0.31],
        [4.19, 0.93],
        [4.53, 1.031],
        [4.69, 0.88],
      ],
      12
    );
    for (let j = 0; j < 14; j++) {
      const a = (TAU * j) / 14;
      const pt = (d, y) => [d * sin(a), y, d * cos(a)];
      postBar(beacon, postBronze, pt(0.336, 3.78), pt(1.2, 4.95), 0.057);
      postPike(beacon, pt(0.24, 4.39), pt(1.22, 5.56), 0.106);
    }
    this.ignition = kindle(p, 39.85, base + 4.54, 20.84, 2.38, 4.51, 'camp', 0.681);
    this.match = kindle(p, ...spool, 0.39, 0.67, 'torch', 0.511);
    this.signalHeat = { item: this.ignition, x: 39.85, z: 20.84, out: true };
    this.matchHeat = { item: this.match, atFire: this.match.position, out: true };
    world.blazes.push(this.signalHeat, this.matchHeat);
    const crate = group(build, 34.19, surface(34.19, 16.32), 16.32);
    for (let j = 0; j < 8; j++)
      clad(box(crate, '#624127', (j - 3.5) * 0.237, 0.476, 0, 0.231, 1.449, 0.87), inlay.wood);
    for (const s of [-1, 1]) {
      box(crate, postIron, s * 0.792, 0.532, 0, 0.088, 1.581, 0.936);
      postPike(crate, [0.85 * s, -0.14, 0.462], [-0.85 * s, 1.109, 0.462], 0.063);
    }
    const cy = (this.cageY = surface(39, 16.12));
    const bars = group(build, 39, cy, 16.12);
    for (const s of [-1, 1]) {
      for (const z of [0, -3]) {
        const bottom = surface(39 + s * 1.75, 16.12 + z) - cy - 0.36;
        clad(box(bars, '#402f28', s * 1.75, (2.49 + bottom) * 0.5, z, 0.24, 2.49 - bottom, 0.24), inlay.wood);
        box(bars, postBronze, s * 1.75, 2.25, z, 0.29, 0.121, 0.29);
      }
      for (let k = 1; k < 10; k++) {
        const x = s * 1.75,
          z = -k * 0.3;
        postBar(bars, postIron, [x, surface(39 + x, 16.12 + z) - cy - 0.15, z], [x, 2.45, z], 0.034);
      }
      for (const y of [1.32, 2.26]) box(bars, postIron, s * 1.75, y, -1.5, 0.061, 0.088, 3);
    }
    for (let j = -5; j <= 5; j++)
      postBar(bars, postIron, [j * 0.301, -1.96, -3], [j * 0.301, 2.42, -3], 0.031);
    this.grate = group(p, 39, cy, 16.38);
    for (let i = -5; i <= 5; i++)
      postBar(this.grate, postIron, [i * 0.293, -0.28, 0], [i * 0.293, 2.4, 0], 0.036);
    for (const h of [0, 0.84, 2.26]) box(this.grate, postIron, 0, h, 0, 3.46, 0.116, 0.113);
    line3(
      this.grate,
      '#886139',
      [
        [-0.13, 0.983, 0.112],
        [-0.13, 1.26, 0.111],
        [0, 1.315, 0.12],
        [0.123, 1.27, 0.091],
        [0.13, 0.933, 0.11],
      ],
      0.045,
      8
    );
    box(this.grate, postBronze, 0, 0.98, 0.102, 0.374, 0.363, 0.151);
    for (const s of [-1, 1]) {
      box(this.grate, postIron, 0, 0.98 + 0.174 * s, 0.111, 0.397, 0.044, 0.182);
      for (const t of [-1, 1]) rock(this.grate, '#c5a67c', t * 0.143, 0.98 + 0.113 * s, 0.187, 0.031);
    }
    box(this.grate, '#291d10', 0, 0.98, 0.185, 0.075, 0.174, 0.042);
    bake(this.grate);
    for (const s of [-1, 1]) {
      clad(box(bars, '#4e3724', s * 1.752, 3.46, 0.246, 0.18, 2.36, 0.211), inlay.wood);
      postBar(bars, postIron, [s * 1.74, 4.26, 0.28], [s * 1.74, 2.59, -1.91], 0.075);
      cyl(bars, postBronze, s * 1.77, 4.45, 0.282, 0.173, 0.173, 0.27, 9).rotation.z = PI / 2;
    }
    box(bars, postIron, 0, 4.55, 0.231, 3.75, 0.171, 0.21);
    for (const z of [0, -3]) clad(box(bars, '#4f3e38', 0, 2.42, z, 3.88, 0.234, 0.286), inlay.beam);
    for (let i = -6; i <= 6; i++)
      clad(box(bars, '#593b32', i * 0.296, 2.56, -1.5, 0.288, 0.137, 3.57), inlay.wood);
    const awning = group(fine, 39, cy, 16.12);
    for (let i = 0; i < 10; i++) {
      const at = (j, t) => [
        j * 0.392 - 1.96,
        2.736 + sin(j * 1.38) * 0.043 - 0.394 * max(0, t - 0.79),
        -3.32 + t * 3.91,
      ];
      for (let k = 0; k < 6; k++)
        clad(
          quad(
            awning,
            k % 2 ? '#542a21' : '#4c2521',
            at(i, k / 6),
            at(i + 1, k / 6),
            at(i + 1, (k + 1) / 6),
            at(i, (k + 1) / 6)
          ),
          inlay.weave
        );
    }
    this.light = postLantern(p, 40.59, cy + 1.93, 16.37, 0.548);
    const lever = group(build, 32.3, surface(32.3, 22.6), 22.6);
    box(lever, postIron, 0, 0.585, 0, 0.168, 1.65, 0.14);
    postBar(lever, postBronze, [0, 1.34, 0], [0.43, 1.61, -0.12], 0.063);
    for (let i = 0; i < 8; i++)
      box(
        lever,
        postBronze,
        0.33 * sin((i * PI) / 4),
        1.047 + 0.33 * cos((i * PI) / 4),
        0,
        0.263,
        0.094,
        0.127,
        0,
        0,
        (-i * PI) / 4
      );
    const bait = postSite.bait;
    const trap = group(fine, bait.x, surface(bait.x, bait.z), bait.z);
    lathe(
      trap,
      '#533824',
      [
        [-0.183, 0.197],
        [0.34, 0.321],
        [0.43, 0.294],
      ],
      9
    );
    for (let j = 0; j < 3; j++)
      cyl(trap, '#bf8949', 0, 0.15 + j * 0.112, 0, 0.296 + j * 0.024, 0.292 + j * 0.024, 0.043, 9);
    for (let j = 0; j < 4; j++)
      rock(
        trap,
        j % 2 ? '#e78968' : '#892d21',
        0.16 * sin(j * 1.57),
        0.412 + 0.021 * j,
        0.1 * cos(j * 1.57),
        0.14,
        0.132,
        0.18
      );
    this.hold = bakeCraft(build, 'hall');
    this.hold.name = 'Застава · дуб и железо';
    bakeCraft(fine);
    this.motion = { gate: +!!post.s.gate, wicket: +!!post.s.wicket, cage: +!!post.s.freed };
    const q = (this.crowd = new ActorGroup());
    p.add(q);
    this.prisoners = [0, 1].map((i) => postWalker(q, i));
    this.vision = postWatch(p);
    this.meter = postGauge();
    this.hold.geometry.addEventListener('dispose', () => this.meter.remove());
  }

  update(dt, d) {
    const post = this.post,
      g = post.g,
      s = post.s,
      p = g.p;
    const nearby = post.freeChoice() && (post.insideFight(p) || (s.fuse > 0 && d < 17)) && !s.rescued;
    if (this.meter.hidden === nearby) this.meter.hidden = !nearby;
    if (nearby) {
      if (!this.meter.isConnected) $('hud').append(this.meter);
      let text = '',
        fraction = 0,
        tone = 'amber';
      if (s.rescued) text = 'Застава свободна';
      else if (s.fuse > 0) {
        text = 'Сигнал через ' + Math.ceil(s.fuse) + ' с';
        fraction = 1 - s.fuse / 8.4;
        tone = 'danger';
      } else if (s.freed) {
        text = 'На свободе · ' + s.escape.filter((q) => q.safe).length + ' / 2';
        tone = 'free';
        fraction = s.escape.filter((q) => q.safe).length * 0.5;
      } else if (s.alarm) {
        tone = 'danger';
        text = s.reinforced ? 'Прибыло подкрепление' : 'Тревога · шнур оборван';
        fraction = 1;
      } else if (post.level > 0.01) {
        tone = 'danger';
        text = 'На виду';
        fraction = post.level;
      } else if (s.decoy > 0) {
        text = 'Дозор отвлечён · ' + Math.ceil(s.decoy) + ' с';
        tone = 'free';
        fraction = s.decoy / 29;
      } else {
        text = s.cut ? 'Маяк погашен' : p.stealth ? 'Тихий шаг' : 'В зоне дозора';
        tone = 'free';
        fraction = 0.04;
      }
      if (this.meter.dataset.tone !== tone) this.meter.dataset.tone = tone;
      if (this.meter.firstElementChild.textContent !== text) this.meter.firstElementChild.textContent = text;
      this.meter.lastElementChild.style.transform = 'scaleX(' + fraction.toFixed(3) + ')';
    }
    const active = (this.root.visible = d < (lowDetail ? 44 : 86));
    if (!active) return;
    const simple = lowDetail || budget.economy;
    this.detail.visible = d < (simple ? 14 : 35);
    this.gateLight.visible = this.torch.visible = this.light.visible = d < (simple ? 17 : 35);
    this.hostileFlag.visible = !s.rescued;
    this.rebelFlag.visible = !!s.rescued;
    const move = (name, on, speed) => {
      const v = (this.motion[name] = clamp(this.motion[name] + (on ? 1 : -1) * speed * dt, 0, 1));
      return smooth(0, 1, v);
    };
    const gate = move('gate', s.gate, s.ram ? 2.92 : 1.06);
    for (const [i, q] of this.doors.entries()) {
      q.rotation.y = (i ? -1 : 1) * gate * (s.ram ? 1.684 : 1.552);
      q.rotation.z = s.ram ? (i ? 1 : -1) * gate * 0.12 : 0;
    }
    const swing = -move('wicket', s.wicket, 1.39) * 1.569;
    this.wicket.rotation.y = swing;
    this.wicket.position.x = 29.5 + sin(swing) * 1.08;
    this.wicket.position.z = 14.42 + cos(swing) * 1.08;
    this.grate.position.y = this.cageY + move('cage', s.freed, 1.86) * 2.42;
    this.fuse.visible = !s.cut && !s.reinforced && !s.rescued;
    this.ignition.visible = !!s.reinforced && !s.rescued;
    this.match.visible = s.fuse > 0;
    this.signalHeat.out = !this.ignition.visible;
    this.matchHeat.out = !this.match.visible;
    if (this.match.visible) {
      const k = (1 - s.fuse / 8.4) * (this.line.length - 1),
        n = min(floor(k), this.line.length - 2);
      this.match.position.fromArray(this.line[n]).lerp(vec(...this.line[n + 1]), k - n);
      this.matchHeat.x = this.match.position.x;
      this.matchHeat.z = this.match.position.z;
    }
    if (s.rescued && d > 23) s.departed = true;
    this.crowd.visible = d < 27 && !s.departed;
    if (this.crowd.visible)
      for (let i = 0; i < 2; i++) {
        const q = s.escape?.[i] || { x: 39 + (i ? 0.57 : -0.57), z: 14.44, yaw: i ? -0.34 : 0.4 };
        if (q.safe) {
          q.yaw = turn(q.yaw, angle(q, p), 1 - Math.exp(-4 * dt));
        }
        showPostWalker(this.prisoners[i], q, dt, !s.freed, false);
      }
    this.vision.update(post, nearby && p.stealth && !s.alarm && !s.freed);
    if (s.drop && !s.key && !s.freed) {
      if (!this.key) {
        const key = (this.key = group(this.root));
        for (let j = 0; j < 9; j++) {
          const point = (k) => [0.103 * cos((k * TAU) / 9), 0.103 * sin((k * TAU) / 9), 0];
          postBar(key, '#e8b04f', point(j), point(j + 1), 0.025);
        }
        postBar(key, '#c5833d', [0, -0.089, 0], [0, -0.42, 0], 0.032);
        box(key, postBronze, 0.064, -0.313, 0, 0.147, 0.057, 0.078);
        box(key, postBronze, 0.045, -0.395, 0, 0.088, 0.049, 0.07);
        bake(key);
        shine(key, 0, -0.13, 0, '#ffbf52', 0.69, 0.71);
      }
      this.key.position.set(
        s.drop.x,
        surface(s.drop.x, s.drop.z) + 0.791 + 0.033 * sin(clock * 2.4),
        s.drop.z
      );
      this.key.rotation.y = clock * 1.41;
    } else if (this.key) this.key.visible = false;
  }
}
function postGauge() {
  const meter = document.createElement('div');
  meter.className = 'stockWatch';
  meter.hidden = true;
  meter.innerHTML = '<span></span><i></i>';
  $('hud').appendChild(meter);
  return meter;
}
function postWatch(parent) {
  // A soft patch of torchlight follows each watchman's exact field of
  // view. Stop at cover, using the same obstacle grid as line of sight.
  const count = 23,
    depth = 5;
  const geo = new T.BufferGeometry(),
    rays = 3;
  const xyz = new T.Float32BufferAttribute(new Float32Array(3 * count * depth * rays), 3);
  const rgba = new T.Float32BufferAttribute(new Float32Array(4 * count * depth * rays), 4);
  const index = [];
  for (let k = 0; k < rays; k++)
    for (let line = 0; line < count; line++)
      for (let j = 0; j < depth; j++) {
        const i = k * count * depth + line * depth + j;
        const edge = line === 0 || line === count - 1 ? 0 : 1;
        rgba.setXYZW(i, 1, 0.484, 0.081, edge * [0, 0.276, 0.163, 0.114, 0][j]);
        if (line > 0 && j > 0) index.push(i, i - 1, i - depth, i - 1, i - depth - 1, i - depth);
      }
  geo.setAttribute('position', xyz.setUsage(T.DynamicDrawUsage));
  geo.setAttribute('color', rgba);
  geo.setIndex(index);
  const m = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
  });
  m.userData.dispose = true;
  m.forceSinglePass = true;
  const o = new T.Mesh(geo, m);
  o.frustumCulled = false;
  o.visible = false;
  parent.add(o);
  let last = -1;
  return {
    update(post, show) {
      o.visible = !!show;
      if (!show || (clock - last < 0.043 && clock >= last)) return;
      last = clock;
      let num = 0;
      for (const n of post.guards) {
        if (n.hp <= 0 || num >= rays) continue;
        const reach = post.vision(n),
          start = num * count * depth;
        for (let j = 0; j < count; j++) {
          const angle = n.yaw + (j / (count - 1) - 0.5) * 1.818;
          const u = sin(angle),
            v = cos(angle);
          let r = 0.17;
          while (r < reach && !world.near(n.x + u * r, n.z + v * r, 0.052)) r += 0.253;
          for (let h = 0; h < depth; h++) {
            const scale = (h / (depth - 1)) * r;
            const x = n.x + u * scale,
              z = n.z + v * scale;
            xyz.setXYZ(start + j * depth + h, x, surface(x, z) + 0.037, z);
          }
        }
        num++;
      }
      xyz.needsUpdate = true;
      geo.setDrawRange(0, num * (count - 1) * (depth - 1) * 6);
    },
  };
}
class StockadeCrew {
  constructor(post) {
    this.post = post;
    const a = postSite.launcher,
      y = surface(a.x, a.z);
    const p = (this.root = new ActorGroup());
    world.root.add(p);
    p.name = 'Гарпунщики';
    const base = group(p, a.x, y, a.z);
    for (const s of [-1, 1]) {
      for (const t of [-1, 1])
        postPike(base, [s * 0.76, -0.047, t * 0.72], [s * 0.2, 0.877, t * 0.196], 0.117);
      box(base, postOak, s * 0.53, 0.316, 0, 0.14, 0.23, 1.42);
      const hub = group(base, s * 0.66, 0.397, 0);
      for (let j = 0; j < 8; j++) {
        const theta = (j * PI) / 4;
        postBar(hub, postOak, [0, 0, 0], [0, 0.43 * sin(theta), 0.43 * cos(theta)], 0.041);
        postBar(
          hub,
          postIron,
          [0, 0.43 * sin(theta), 0.43 * cos(theta)],
          [0, 0.43 * sin(theta + PI / 4), 0.43 * cos(theta + PI / 4)],
          0.051
        );
      }
    }
    cyl(base, postIron, 0, 0.832, 0, 0.34, 0.43, 0.3, 10);
    bakeCraft(base);
    const head = (this.head = group(p, a.x, y + 1.037, a.z));
    for (const s of [-1, 1]) {
      line3(
        head,
        postOak,
        [
          [0, 0, 0.67],
          [s * 0.697, 0.01, 0.66],
          [s * 1.224, 0.03, 0.44],
          [s * 1.703, 0.06, 0.21],
        ],
        [0.143, 0.107, 0.083, 0.049],
        6
      );
      postBar(head, postBronze, [s * 0.09, 0.037, -0.826], [s * 0.09, 0.037, 1.52], 0.058);
      postBar(head, '#c59760', [s * 1.68, 0.06, 0.21], [0, 0.012, -0.582], 0.021);
    }
    box(head, '#68402d', 0, -0.083, 0, 0.19, 0.136, 2.88);
    cyl(head, postBronze, 0, 0, 0.046, 0.189, 0.19, 0.287, 9);
    bakeCraft(head);
    this.bolt = group(p);
    postBar(this.bolt, '#65372b', [0, 0, -1.26], [0, 0, 0.15], 0.053);
    cyl(this.bolt, '#e2c073', 0, 0, 0.196, 0.016, 0.186, 0.693, 7).rotation.x = PI / 2;
    bake(this.bolt);
    this.cable = cyl(p, '#efce89', 0, 0, 0, 0.022, 0.022, 1, 6);
    this.cable.castShadow = false;
    this.hands = [0, 1].map((i) => postWalker(p, i));
  }
  update(dt) {
    const g = this.post.g,
      n = g.hunt?.n,
      a = postSite.launcher;
    this.root.visible = dist(a, g.p) < (lowDetail ? 21 : 41);
    if (!this.root.visible) return;
    const target = n ? vec(n.x, surface(n.x, n.z) + n.lift + 1.97, n.z) : vec(3, 20, 71);
    const t = n?.stockShot != null ? n.age - n.stockShot : -1;
    const h = this.head;
    h.lookAt(target);
    showPostWalker(this.hands[0], { x: a.x + 0.91, z: a.z - 1.46, yaw: -0.473 }, dt, false, false);
    showPostWalker(this.hands[1], { x: a.x - 0.91, z: a.z - 0.53, yaw: 1.19 }, dt, false, true);
    this.bolt.visible = t < 0.47;
    const origin = vec(0, 0.112, 1).applyQuaternion(h.quaternion).add(h.position);
    if (this.bolt.visible) {
      this.bolt.position.copy(origin).lerp(target, clamp(t / 0.47, 0, 1));
      this.bolt.quaternion.copy(h.quaternion);
    }
    this.cable.visible = t >= 0 && t < 1.49;
    if (this.cable.visible) {
      const end = t < 0.47 ? this.bolt.position : target;
      const delta = end.clone().sub(origin);
      this.cable.position.lerpVectors(origin, end, 0.5);
      this.cable.scale.y = max(0.01, delta.length());
      this.cable.quaternion.setFromUnitVectors(groundUp, delta.normalize());
    }
  }
}
