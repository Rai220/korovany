'use strict';
// Striped wool is taut over the ridge pole and hangs loose at the edge.
// A single surface covers the roof, both valances and the runner.
const fairCloth = [];
function sailcloth(f) {
  if (fairCloth[f]) return fairCloth[f];
  const map = panels[f],
    m = new T.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.876, side: T.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.gale = climate.wind;
    s.uniforms.t = climate.time;
    s.uniforms.pigments = pigments;
    s.vertexShader =
      'attribute vec2 hem; uniform float t,gale; varying vec3 cloth; varying float seal;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      vec3 transformed=position;
      float flutter=hem.x*(.045+.149*gale);
      float air=sin(5.321*position.x+2.81*t+.317*position.y+modelMatrix[3].x);
      transformed.y+=flutter*(.14+.373*air);
      transformed.z+=flutter*(.613*air+.158*sin(3.61*t+8.47*position.x));
      seal=hem.y;cloth=position;
    `
      );
    s.fragmentShader =
      'varying vec3 cloth; varying float seal; uniform highp sampler2DArray pigments;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        vec3 thread=texture(pigments,vec3(cloth.x*1.485,(cloth.z-cloth.y)*1.343,17.)).rgb;
        float dye=clamp(thread.r*1.97+.48,.34,1.46);
        float stripe=fract(2.1*cloth.x);
        float hemline=smoothstep(.025,.036,stripe)*(1.-smoothstep(.042,.054,stripe));
        vec3 tint=mix(vec3(.814,.687,.413),vec3(.946,1.031,1.15),smoothstep(.03,.079,stripe));
        vec3 crest=texture2D(map,vMapUv).rgb;
        diffuseColor.rgb=mix(tint,crest*1.37,seal)*dye;
        diffuseColor.rgb+=vec3(.418,.282,.083)*hemline*(1.-seal);
      `
        )
        .replace(
          '#include <opaque_fragment>',
          `
        outgoingLight+=diffuseColor.rgb*(.034+.097*max(.0,normal.y));
        #include <opaque_fragment>
      `
        );
  };
  return (fairCloth[f] = m);
}
function awning(parent, f) {
  const pts = [],
    uv = [],
    col = [],
    ids = [],
    hem = [];
  const main = ['#266049', '#28466d', '#853127', '#933918'][f],
    ivory = '#d1b487';
  function patch(w, h, fn, color, seal = 0) {
    const begin = pts.length / 3;
    for (let j = 0; j <= h; j++)
      for (let i = 0; i <= w; i++) {
        const u = i / w,
          v = j / h;
        const [x, y, z, bend = 0, tone = 1] = fn(u, v);
        const c = new T.Color(color).multiplyScalar(tone);
        pts.push(x, y, z);
        uv.push(u, 1 - v);
        hem.push(bend, seal);
        col.push(c.r, c.g, c.b);
        if (i && j) {
          const k = begin + j * (w + 1) + i;
          ids.push(k - w - 2, k - w - 1, k, k - w - 2, k, k - 1);
        }
      }
  }
  const height = (x) => 3.481 - 0.174 * (1 - 0.174 * x * x) - 0.039 * cos(13.196 * x);
  for (const side of [-1, 1])
    for (let j = 0; j < 10; j++) {
      const xAt = (u) => (j - 5 + u) / 2.1,
        c = j % 2 === 0 ? ivory : main;
      const edge = (x) => 2.69 + (0.087 * abs(x)) / 2.38 + 0.042 * sin(10.156 * x) + 0.013 * cos(23.441 * x);
      patch(
        6,
        7,
        (u, v) => {
          const x = xAt(u),
            bulge = sin(v * PI);
          return [
            x,
            mix(height(x), edge(x), v) - 0.119 * bulge + 0.03 * bulge * sin(11.04 * x),
            side * v * 1.583,
            0.33 * bulge,
            0.884 + 0.166 * cos(PI * 2 * u),
          ];
        },
        c
      );
      patch(
        7,
        5,
        (u, v) => {
          const x = xAt(u),
            fold = 0.038 * sin(x * 16.759 + v * 0.743) + 0.021 * cos(33 * x);
          return [
            x,
            edge(x) - v * (0.222 + 0.116 * sin(u * PI) + 0.037 * sin(5.62 * x)),
            side * (1.583 + v * fold),
            v * v * (0.71 + 0.146 * sin(x * 4.23)),
            0.851 + 0.154 * cos(PI * 3 * u + 0.2 * v),
          ];
        },
        c
      );
    }
  // The merchant's emblem folds over the edge of the counter.
  patch(
    17,
    15,
    (u, v) => [
      (u - 0.5) * 1.113,
      1.042 - 0.856 * v,
      1.247 + (0.017 + 0.036 * v) * sin(26 * u + 1.63 * v),
      v * v * 0.22,
    ],
    '#f6f0e6',
    1
  );
  patch(15, 4, (u, v) => [(u - 0.5) * 1.113, 1.042 + 0.003 * sin(13 * u), 0.491 + v * 0.756], '#f6f0e6', 1);
  const geom = new T.BufferGeometry();
  for (const [name, a, n] of [
    ['position', pts, 3],
    ['uv', uv, 2],
    ['color', col, 3],
    ['hem', hem, 2],
  ])
    geom.setAttribute(name, new T.Float32BufferAttribute(a, n));
  geom.setIndex(ids);
  geom.computeVertexNormals();
  const o = new T.Mesh(geom, sailcloth(f));
  o.castShadow = o.receiveShadow = true;
  group(parent).userData.hanging = o;
}
function provisions(w, p, f, seed) {
  const r = rng(138458 + seed),
    detailed = group(p);
  const produce = relics.get('apple'),
    stock = instances(detailed, produce.meshes[0], produce.mat, 45, true);
  const tmp = new T.Object3D();
  for (let level = 0; level < 2; level++)
    for (let k = 0; k < 3 - level; k++)
      for (let i = 0; i < 6 - level; i++) {
        const x = -1.62 + 0.154 * i + level * 0.076 + r() * 0.03,
          z = 0.641 + 0.146 * k + level * 0.078 + r() * 0.031;
        tmp.position.set(x, 1.093 + level * 0.124, z);
        const w = 0.136 + r() * 0.04,
          h = w * (0.921 + r() * 0.322);
        tmp.rotation.set((r() - 0.5) * 0.816, r() * TAU, (r() - 0.5) * 0.861);
        tmp.scale.set(w / produce.size[0], h / produce.size[1], w / produce.size[2]);
        tmp.updateMatrix();
        stock.setColorAt(stock.count, new T.Color(i === 5 || k === 1 ? '#e9ae78' : '#d8f5cf'));
        stock.setMatrixAt(stock.count++, tmp.matrix);
      }
  stock.frustumCulled = true;
  stock.computeBoundingSphere();
  (w.provisions ??= []).push({ detailed, stock, centre: detailed.getWorldPosition(vec()), produce });
  const place = (key, x, y, z, w0, h, d, angle = 0) =>
    facade(w, p, key, x, y, z, w0, h, d, angle, '#f6d8bc', 0.38);
  place('bowl', -1.428, 1.285, -0.961, 0.61, 0.257, 0.604);
  place('urn', 0.972, 1.277, -0.972, 0.463, 0.654, 0.454);
  place('copper', 1.513, 1.046, 0.742, 0.432, 0.397, 0.433, 0.68);
  place('keg', -1.44, 0.011, -0.649, 0.712, 0.926, 0.712);
  place('crate', 1.397, 0.002, -0.698, 0.984, 0.617, 0.837, -0.04);
}
function updateTrade(w, eye) {
  for (const { detailed, stock, centre, produce } of w.provisions || []) {
    const d = dist(centre, eye);
    detailed.visible = d < (lowDetail ? 9.3 : 22.5);
    if (!detailed.visible) continue;
    stock.material = lowDetail ? produce.reduced : produce.mat;
  }
}
function stall(w, stage, g, f, x, z, turn = 0) {
  const p = group(g, x, 0, z),
    wares = group(stage, x, 0, z);
  wares.rotation.y = p.rotation.y = turn;
  const seed = f * 1024 + floor(x * 62),
    r = rng(52031 + seed);
  const wood = '#653a24',
    oak = '#925b39',
    bronze = '#a27940';
  awning(p, f);
  provisions(w, wares, f, seed);
  for (const s of [-1, 1]) {
    for (const j of [-1, 1]) {
      clad(cyl(p, wood, s * 2, 1.332, j * 1.214, 0.071, 0.087, 2.668, 11), inlay.beam);
      for (const h of [0.152, 2.498, 2.548, 2.594]) {
        cyl(p, h < 2 ? '#322b25' : bronze, s * 2, h, j * 1.214, 0.091, 0.096, h > 2 ? 0.049 : 0.212, 11);
      }
      clad(
        rod(p, wood, [s * 2, 2.166, j * 1.214], [s * 1.474, 2.623, j * 1.214], 0.048, 0.052, 7),
        inlay.wood
      );
    }
    clad(rod(p, oak, [s * 2, 2.588, -1.477], [s * 2, 2.588, 1.477], 0.062), inlay.wood);
    clad(rod(p, oak, [s * 2, 2.592, -1.42], [s * 2, 3.127, 0], 0.067), inlay.wood);
    clad(rod(p, oak, [s * 2, 2.592, 1.42], [s * 2, 3.127, 0], 0.067), inlay.wood);
    clad(rod(p, wood, [-2.422, 2.547, 1.443 * s], [2.422, 2.547, 1.443 * s], 0.064), inlay.wood);
  }
  clad(rod(p, wood, [-2.414, 3.192, 0], [2.417, 3.192, 0], 0.073), inlay.wood);
  for (let j = 0; j < 6; j++)
    clad(box(p, j % 2 ? wood : oak, 0, 0.084 + 0.157 * j, 0.821, 4.12, 0.144, 0.722), inlay.wood);
  for (let k of [-1, 1]) {
    clad(box(p, oak, 1.89 * k, 0.477, 1.194, 0.142, 0.936, 0.071), inlay.beam);
    for (let j = 0; j < 6; j++)
      cyl(p, '#342722', 1.89 * k, 0.084 + 0.157 * j, 1.232, 0.021, 0.029, 0.019, 7).rotation.x = PI / 2;
  }
  clad(box(p, oak, 0, 0.968, 0.821, 4.164, 0.124, 0.82), inlay.wood);
  for (let i = 0; i < 7; i++)
    clad(box(p, i % 2 ? oak : wood, 0, 0.823 + i * 0.164, -1.184, 3.995, 0.161, 0.098), inlay.wood);
  for (const k of [-1, 1]) clad(box(p, oak, k * 1.227, 1.233, -0.944, 1.422, 0.079, 0.497), inlay.wood);
  // Crate corners, handles and a shallow lip around the stacked apples.
  for (let d of [-1, 1]) {
    clad(box(p, oak, -1.211, 1.163, 0.811 + d * 0.289, 1.131, 0.199, 0.044), inlay.wood);
    clad(box(p, wood, -1.211 + d * 0.551, 1.17, 0.811, 0.042, 0.214, 0.607), inlay.wood);
    for (let k of [-1, 1])
      box(p, '#412c21', -1.211 + d * 0.516, 1.164, 0.811 + k * 0.293, 0.036, 0.222, 0.048);
  }
  clad(box(p, '#4b3425', -1.211, 1.069, 0.811, 1.059, 0.07, 0.578), inlay.wood);
  const tincture = (x, y, z, size, i) => {
    const a = group(p, x, y, z);
    a.scale.setScalar(size);
    const dye = ['#3b563f', '#422828', '#5c3821', '#243837', '#8f4a2e'][(i + f) % 5];
    lathe(
      a,
      dye,
      [
        [0, 0.092],
        [0.02, 0.105],
        [0.172, 0.109],
        [0.231, 0.09],
        [0.267, 0.047],
        [0.312, 0.043],
        [0.319, 0.057],
        [0.354, 0.053],
      ],
      13
    );
    cyl(a, '#ba9e64', 0, 0.374, 0, 0.04, 0.036, 0.052, 10);
    for (const h of [0.057, 0.171]) cyl(a, bronze, 0, h, 0, 0.112, 0.112, 0.01, 13);
    const tag = group(a, 0, 0.125, 0.103);
    tag.rotation.z = 0.071 + r() * 0.39;
    box(tag, '#dcc592', 0, 0, 0, 0.121, 0.076, 0.014);
    cyl(tag, '#982725', 0, -0.03, 0.013, 0.019, 0.021, 0.016, 9).rotation.x = PI / 2;
  };
  for (let i = 0; i < 5; i++)
    tincture(0.732 + 0.214 * (i % 3), 1.041, 0.609 + floor(i / 3) * 0.289, 0.781 + r() * 0.426, i);
  for (let i = 0; i < 3; i++) tincture(-0.943 + 0.173 * i, 1.273, -0.884, 0.49 + r() * 0.27, i + 3);
  clad(rod(p, wood, [-1.98, 2.64, -0.643], [1.98, 2.64, -0.643], 0.042), inlay.wood);
  for (let j = 0; j < 4; j++) {
    const x = 1.478 - j * 0.221,
      h = 2.194 + r() * 0.113;
    rod(p, '#aa9065', [x, 2.64, -0.643], [x, h, -0.643], 0.008);
    for (let i = 0; i < 8; i++) {
      const phi = i * 2.391,
        span = 0.019 + 0.073 * r(),
        len = 0.12 + r() * 0.25;
      clad(
        rod(
          p,
          ['#646139', '#856929', '#475331', '#806c3a'][i % 4],
          [x, h + 0.044, -0.643],
          [x + span * sin(phi), h - len, -0.643 + span * cos(phi)],
          0.006,
          0.028,
          4
        ),
        inlay.weave
      );
    }
    cyl(p, bronze, x, h, -0.643, 0.029, 0.033, 0.034, 8);
  }
}
