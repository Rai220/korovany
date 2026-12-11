'use strict';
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
      [0.02, 0.029, 0.02, 0.011, 0.007, 0.003],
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
        [0.024, 0.014, 0.009, 0.001],
      );
      line3(
        p,
        L[3],
        [
          [0, 0.68 * s, -0.12],
          [0, 0.727 * s, -0.18],
          [0, 0.8 * s, -0.2],
        ],
        [0.016, 0.011, 0.001],
      );
    }
  }
}
function mantle(g, f, L, detail) {
  let [base, dark, light, gold, pale] = L;
  let n = detail ? 22 : 10;
  const at = (u, v, offset = 0) => {
    let y = 1.684 - v * 1.29;
    const t = pow(v, 1.6),
      x = (0.29 + 0.236 * v) * u - 0.21 * t;
    let z =
      -0.154 -
      0.14 * v -
      0.29 * t +
      0.12 * u * u +
      0.04 * cos(u * 14 + v * 2) * (0.56 + v) +
      0.023 * cos(u * 24 + 1);
    return [x, y + v * v * (0.09 * u + 0.035 * cos(13 * u) + 0.11 * abs(u) ** 4), z - offset];
  };
  for (let j = 0; j < 6; j++)
    for (let i = 0; i < n; i++) {
      const a = -1 + (i * 2) / n,
        b = a + 2 / n,
        v = j / 6,
        w = (j + 1) / 6;
      let c = shade(base, (0.74 + 0.15 * cos(a * 11) + 0.1 * sin(a * 17)) * (1 - 0.26 * v));
      quad(g, c, at(a, v), at(b, v), at(b, w), at(a, w));
      for (let k of detail ? [0.905, 0.94] : [0.92])
        quad(g, gold, at(a, k, 0.003), at(b, k, 0.003), at(b, k + 0.011, 0.003), at(a, k + 0.011, 0.003));
    }
  for (let s of [-1, 1])
    for (let j = 0; j < 6; j++) {
      let a = s * 0.94,
        b = s * 0.97,
        v = j / 6,
        w = (j + 1) / 6;
      quad(g, gold, at(a, v, 0.006), at(b, v, 0.006), at(b, w, 0.006), at(a, w, 0.006));
    }
  if (!detail) return;
  // Embroidered heraldry follows the folds.
  const path = (pts, s, r = 0.009, c = pale) => {
    const pp = [];
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = pts[i - 1],
        [x, y] = pts[i],
        len = Math.ceil(16 * Math.hypot(x - a, y - b));
      for (let k = 0; k < len; k++) pp.push(at(s * mix(a, x, k / len), mix(b, y, k / len), 0.019));
    }
    pp.push(at(s * pts.at(-1)[0], pts.at(-1)[1], 0.019));
    line3(g, c, pp, r, 4);
  };
  for (let s of [-1, 1]) {
    path(
      [
        [0, 0.18],
        [0.62, 0.39],
        [0.56, 0.57],
        [0, 0.756],
      ],
      s,
      0.005,
      gold,
    );
    path(
      [
        [0, 0.69],
        [0.46, 0.57],
        [0.57, 0.48],
      ],
      s,
      0.004,
    );
    if (f === 0) {
      path(
        [
          [0, 0.61],
          [0.104, 0.545],
          [0.091, 0.48],
          [0.204, 0.43],
          [0.225, 0.36],
          [0.19, 0.321],
        ],
        s,
        0.013,
      );
      path(
        [
          [0.209, 0.401],
          [0.356, 0.36],
          [0.397, 0.32],
        ],
        s,
      );
      path(
        [
          [0.154, 0.462],
          [0.36, 0.433],
          [0.462, 0.387],
        ],
        s,
        0.011,
      );
      path(
        [
          [0.32, 0.436],
          [0.44, 0.454],
          [0.514, 0.428],
        ],
        s,
        0.006,
      );
      path(
        [
          [0.114, 0.52],
          [0.265, 0.486],
          [0.205, 0.54],
          [0.095, 0.55],
        ],
        s,
        0.011,
      );
      path(
        [
          [0, 0.618],
          [0.057, 0.48],
          [0, 0.45],
        ],
        s,
        0.007,
      );
    } else if (f === 1) {
      path(
        [
          [0, 0.585],
          [0.32, 0.585],
          [0.44, 0.407],
          [0.18, 0.481],
          [0, 0.361],
        ],
        s,
        0.018,
      );
      path(
        [
          [0, 0.54],
          [0.264, 0.54],
          [0.339, 0.458],
        ],
        s,
      );
    } else {
      path(
        [
          [0, 0.63],
          [0.24, 0.54],
          [0.4, 0.36],
          [0.17, 0.46],
          [0, 0.395],
        ],
        s,
        0.018,
      );
      path(
        [
          [0, 0.61],
          [0.052, 0.48],
          [0.174, 0.513],
        ],
        s,
        0.013,
      );
    }
    path(
      [
        [0, 0.86],
        [0.056, 0.824],
        [0, 0.8],
      ],
      s,
      0.009,
    );
  }
}
function head(g, f, L, detail) {
  const [base, dark, light, gold, pale, leather, tan, steel] = L;
  const skin = f === 2 ? '#975449' : '#c3825a',
    hair = f === 0 ? '#d79a4e' : '#402529';
  if (f === 0 || f > 2) {
    lathe(
      g,
      skin,
      [
        [-0.085, 0.075, 0.079, 0, 0.076],
        [-0.008, 0.126, 0.114, 0, 0.049],
        [0.093, 0.138, 0.126, 0, 0.035],
        [0.178, 0.108, 0.096],
      ],
      9,
    );
    for (let s of [-1, 1]) {
      box(g, '#322322', s * 0.061, 0.031, 0.154, 0.053, 0.012, 0.008, 0, s * 0.28, s * 0.07);
      box(g, '#78422c', s * 0.06, 0.057, 0.15, 0.066, 0.014, 0.014, 0, s * 0.29, s * 0.24);
      rock(g, hair, s * 0.119, 0.009, 0.084, 0.029, 0.123, 0.043);
      if (f === 0) {
        const ear = [
          [0.108 * s, 0.031, 0.085],
          [0.136 * s, -0.035, 0.053],
          [0.291 * s, 0.147, -0.087],
          [0.158 * s, 0.065, -0.011],
        ];
        faces(g, skin, [
          ear[0],
          ear[1],
          ear[2],
          ear[0],
          ear[2],
          ear[3],
          ear[1],
          ear[3],
          ear[2],
          ear[0],
          ear[3],
          ear[1],
        ]);
        line3(g, '#efa365', [ear[0], ear[3], ear[2]], [0.016, 0.017, 0.001]);
        rod(g, gold, [s * 0.164, 0.016, 0.03], [s * 0.172, 0.05, 0.03], 0.014);
        if (detail) {
          line3(
            g,
            hair,
            [
              [s * 0.114, 0.093, 0.135],
              [s * 0.127, -0.06, 0.145],
              [s * 0.155, -0.2, 0.102],
            ],
            [0.025, 0.024, 0.002],
          );
          for (let i = 0; i < 5; i++)
            rock(
              g,
              i % 2 ? hair : pale,
              s * (0.16 + 0.013 * sin(i * 2)),
              -0.057 - i * 0.043,
              -0.024 - 0.013 * i,
              0.025,
              0.034,
              0.027,
            );
        }
      }
    }
    rock(g, skin, 0, 0.002, 0.159, 0.025, 0.032, 0.035);
    lathe(
      g,
      dark,
      [
        [-0.128, 0.134, 0.13, 0, 0.04],
        [-0.06, 0.147, 0.149, 0, 0.04],
        [0.002, 0.135, 0.121, 0, 0.057],
      ],
      10,
    );
    // Open hood with a projecting brow and a swept back point.
    const rings = [
      [-0.128, 0.219, 0.167, -0.069],
      [-0.02, 0.201, 0.185, -0.054],
      [0.127, 0.183, 0.197, -0.015],
      [0.22, 0.135, 0.18, -0.042],
      [0.273, 0.06, 0.106, -0.116],
      [0.27, 0.004, 0.004, -0.238],
    ];
    let prev;
    for (let j = 0; j < rings.length; j++) {
      let [y, w, d, z] = rings[j],
        a = [0.93, 0.81, 0.52, 0, 0, 0][j],
        pts = [];
      for (let i = 0; i <= 14; i++) {
        const t = a + ((TAU - 2 * a) * i) / 14,
          corner = i === 0 || i === 14;
        pts.push([
          sin(t) * w,
          y + (corner && j === 3 ? -0.062 : 0),
          z + cos(t) * d + (corner && j === 3 ? 0.114 : corner ? 0.033 : 0),
        ]);
      }
      if (prev) {
        for (let i = 0; i < 14; i++)
          quad(g, shade(base, 0.9 + 0.1 * cos(i * 3)), prev[i], prev[i + 1], pts[i + 1], pts[i]);
        if (j <= 3) for (let i of [0, 14]) rod(g, gold, prev[i], pts[i], 0.009);
        if (detail) for (let i of [4, 10]) rod(g, light, prev[i], pts[i], 0.004);
      }
      prev = pts;
    }
  } else {
    lathe(
      g,
      steel,
      [
        [-0.126, 0.15, 0.142],
        [-0.012, 0.166, 0.151],
        [0.126, 0.171, 0.166],
        [0.226, 0.106, 0.109],
        [0.253, 0.025, 0.034],
      ],
      10,
    );
    cyl(g, gold, 0, 0.111, 0, 0.181, 0.181, 0.032, 10);
    box(g, '#120f1b', 0, 0.037, 0.131, 0.275, 0.087, 0.07);
    for (let s of [-1, 1]) {
      box(g, f === 2 ? '#ff621f' : '#badff0', s * 0.067, 0.039, 0.169, 0.073, 0.012, 0.009, 0, 0, s * 0.18);
      box(g, steel, 0.086 * s, -0.04, 0.132, 0.114, 0.125, 0.075, 0.04, s * 0.36, -s * 0.13);
      rod(g, gold, [0.013 * s, 0.027, 0.187], [0.16 * s, 0.083, 0.136], 0.017, 0.014);
      if (f === 2) {
        const pts = [
          [s * 0.125, 0.101, 0],
          [s * 0.228, 0.164, -0.027],
          [s * 0.29, 0.283, -0.098],
          [s * 0.273, 0.431, -0.184],
        ];
        line3(g, '#231c27', pts, [0.086, 0.073, 0.043, 0.002], 8);
        rod(g, gold, pts[0], pts[1], 0.09, 0.077);
      } else {
        rod(g, gold, [s * 0.14, 0.044, 0.074], [s * 0.235, 0.227, -0.107], 0.043, 0.003);
        rock(g, gold, s * 0.159, 0.046, 0.075, 0.041);
      }
    }
    rod(g, gold, [0, 0.15, 0.161], [0, -0.112, 0.18], 0.027, 0.016);
    if (f === 1) {
      cyl(g, gold, 0, 0.241, 0, 0.049, 0.07, 0.073);
      line3(
        g,
        '#b83029',
        [
          [0, 0.254, 0],
          [0, 0.337, -0.074],
          [0, 0.34, -0.193],
          [0, 0.276, -0.281],
          [0, 0.176, -0.32],
        ],
        [0.05, 0.081, 0.07, 0.043, 0.005],
        9,
      );
    }
  }
}

function makeActor(f, detail = false) {
  const L = liveries[f],
    [base, dark, light, gold, pale, leather, tan, steel] = L;
  const root = group(),
    body = group(root),
    arms = [],
    legs = [],
    key = f + '_' + Number(detail) + '_',
    part = (parent, id, fn) => rigid(parent, key + id, fn);
  part(body, 'torso', (g) => {
    lathe(g, base, [
      [0.722, 0.273, 0.191],
      [0.81, 0.28, 0.184],
      [1.13, 0.184, 0.137],
      [1.499, 0.278, 0.179],
      [1.613, 0.262, 0.15],
      [1.671, 0.108, 0.123],
    ]);
    cyl(g, gold, 0, 0.749, 0, 0.28, 0.278, 0.024, 10, 0.69);
    lathe(g, f === 0 ? tan : steel, [
      [1.17, 0.192, 0.147],
      [1.411, 0.269, 0.198],
      [1.547, 0.282, 0.174],
      [1.61, 0.216, 0.144],
    ]);
    for (let i = 0; i < 3; i++)
      cyl(
        g,
        i === 1 ? leather : tan,
        0,
        1.128 - i * 0.048,
        0,
        0.212 + i * 0.006,
        0.217 + i * 0.006,
        0.053,
        10,
        0.793,
      );
    rock(g, gold, 0, 1.072, 0.183, 0.079, 0.059, 0.023);
    rock(g, base, 0, 1.071, 0.199, 0.046, 0.029, 0.015);
    for (let i = 0; i < 3; i++) {
      box(g, leather, (i - 1) * 0.169, 1.373, 0.187, 0.08, 0.277, 0.039, 0, 0, -0.798);
      box(g, gold, (i - 1) * 0.169, 1.373, 0.21, 0.086, 0.024, 0.011, 0, 0, -0.798);
    }
    for (let s of [-1, 1]) {
      box(g, leather, s * 0.234, 1.01, 0.025, 0.107, 0.152, 0.21, 0, 0, s * 0.178);
      box(g, tan, s * 0.237, 1.048, 0.034, 0.123, 0.092, 0.215, 0, 0, s * 0.145);
      rock(g, gold, s * 0.303, 1.035, 0.043, 0.012, 0.017, 0.016);
    }
    for (let i = 0; i < 4; i++) {
      const c = cyl(
        g,
        i === 2 ? light : i === 0 ? dark : base,
        0,
        1.57 + i * 0.044,
        0,
        0.295 - 0.028 * i,
        0.332 - 0.03 * i,
        0.072,
        11,
        0.79,
      );
      c.rotation.z = (i % 2 ? 1 : -1) * 0.116;
    }
    rock(g, gold, 0.195, 1.612, 0.181, 0.068, 0.068, 0.031);
    rock(g, f === 2 ? '#d83c19' : '#44bca4', 0.195, 1.613, 0.208, 0.033, 0.034, 0.022);
  });
  const skull = group(body, 0, 1.804, 0.016);
  part(skull, 'head', (g) => head(g, f, L, detail));
  const cape = group(body, 0, 1.643, -0.08);
  part(cape, 'cape', (g) => {
    const a = group(g, 0, -1.643, 0.08);
    mantle(a, f, L, detail);
  });
  let quiver;
  if (f === 0 || f === 4) {
    quiver = group(body, -0.246, 1.58, -0.266);
    quiver.rotation.z = 0.43;
    quiver.rotation.x = 0.105;
    part(quiver, 'quiver', (g) => {
      cyl(g, leather, 0, -0.174, 0, 0.11, 0.082, 0.615, 10);
      for (let y of [-0.459, -0.27, 0.071, 0.116])
        cyl(g, y === -0.27 ? tan : gold, 0, y, 0, 0.105 + y * 0.04, 0.106 + y * 0.04, 0.028, 10);
      for (let i = 0; i < 7; i++) {
        let a = group(g, 0.066 * cos(i * 2.4), 0.124, 0.065 * sin(i * 2.4));
        a.rotation.z = -0.179 * cos(i * 2.4);
        a.rotation.x = 0.167 * sin(i * 2.4);
        let h = 0.321 + 0.045 * sin(i * 45);
        cyl(a, tan, 0, h / 2, 0, 0.007, 0.007, h, 5);
        cyl(a, pale, 0, h, 0, 0.008, 0.009, 0.023, 5);
        for (let s of [-1, 1])
          quad(
            a,
            i % 3 === 0 ? '#b64d27' : '#edcc85',
            [0, h - 0.142, 0],
            [s * 0.029, h - 0.099, 0],
            [s * 0.028, h - 0.012, 0],
            [0, h - 0.042, 0],
          );
      }
    });
  }
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1;
    let leg = group(body, s * 0.126, 0.912, 0);
    legs.push(leg);
    part(leg, 'leg', (g) => {
      cyl(g, '#32272b', 0, -0.227, 0, 0.119, 0.082, 0.467, 8, 0.953);
      rock(g, f === 0 ? tan : steel, 0, -0.442, 0.073, 0.096, 0.123, 0.079);
      cyl(g, leather, 0, -0.646, 0, 0.102, 0.074, 0.37, 8, 1.07);
      cyl(g, tan, 0, -0.513, 0, 0.115, 0.108, 0.076);
      cyl(g, gold, 0, -0.489, 0, 0.117, 0.117, 0.014);
      cyl(g, tan, 0, -0.769, 0, 0.092, 0.092, 0.049);
      box(g, '#24191b', 0, -0.877, 0.039, 0.177, 0.064, 0.307);
      rock(g, leather, 0, -0.817, 0.054, 0.106, 0.105, 0.175);
      if (detail)
        for (let k = 0; k < 4; k++)
          box(g, tan, 0, -0.58 - 0.041 * k, 0.098, 0.081, 0.014, 0.014, 0, 0, k % 2 ? -0.44 : 0.44);
    });
    let arm = group(body, s * 0.302, 1.514, 0),
      fore = group(arm, 0, -0.31, 0);
    arms.push({ arm, fore });
    part(arm, 'arm' + s, (g) => {
      cyl(g, dark, 0, -0.174, 0, 0.089, 0.081, 0.331, 9);
      for (let k = 0; k < 3; k++) {
        let b = group(g, 0, -0.071 + 0.067 * k, 0);
        b.rotation.z = s * 0.214;
        const r = 0.147 - k * 0.009;
        cyl(b, f === 0 ? (k === 1 ? leather : tan) : steel, 0, 0, 0, r - 0.022, r, 0.096, 9, 1.088);
        cyl(b, gold, 0, -0.046, 0, r, r + 0.004, 0.013, 9, 1.088);
        if (detail)
          for (let j = -1; j <= 1; j++)
            rock(b, pale, s * (r - 0.014 - j * j * 0.026), -0.019, 0.076 * j, 0.009, 0.011, 0.011);
      }
      rock(g, f === 0 ? tan : steel, 0, 0.083, 0, 0.118, 0.055, 0.133);
      if (f === 2)
        for (let j = 0; j < 3; j++)
          rod(
            g,
            steel,
            [s * 0.086, 0.051, -0.093 + j * 0.091],
            [s * 0.204, 0.215, -0.11 + j * 0.11],
            0.055,
            0.001,
          );
    });
    part(fore, 'fore', (g) => {
      rock(g, dark, 0, 0, 0, 0.08, 0.083, 0.082);
      cyl(g, f === 0 ? leather : steel, 0, -0.14, 0, 0.099, 0.065, 0.247, 8);
      for (let k = 0; k < 3; k++)
        cyl(g, k === 1 ? tan : gold, 0, -0.047 - 0.097 * k, 0, 0.099 - 0.012 * k, 0.102 - 0.012 * k, 0.023, 8);
      rock(g, leather, 0, -0.302, 0, 0.071, 0.098, 0.083);
      if (detail) {
        rock(g, tan, -0.048, -0.302, 0.049, 0.034, 0.061, 0.034);
        for (let j = 0; j < 4; j++) box(g, '#2e2121', 0.018, -0.261 - 0.026 * j, 0.06, 0.081, 0.013, 0.033);
      }
    });
  }
  let weapon = group(arms[1].fore, 0, -0.294, 0.039),
    sword = part(weapon, 'blade', (g) => blade(g, L)),
    longbow = part(weapon, 'bow', (g) => bow(g, L, detail)),
    shield = group(arms[0].fore, -0.124, -0.16, 0.022);
  part(shield, 'shield', (g) => {
    for (let k = 0; k < 3; k++)
      cyl(
        g,
        [leather, gold, base][k],
        -0.019 * k,
        0,
        0,
        0.33 - 0.027 * k,
        0.33 - 0.027 * k,
        0.031,
        10,
        1.13,
      ).rotation.z = PI / 2;
    rock(g, gold, -0.08, 0, 0, 0.077, 0.112, 0.117);
  });
  shield.visible = f === 1;
  const peg = group(body, 0.126, 0.912),
    hook = group(body, -0.302, 1.514);
  part(peg, 'peg', (g) => {
    cyl(g, tan, 0, -0.203, 0, 0.118, 0.083, 0.409);
    cyl(g, gold, 0, -0.413, 0, 0.105, 0.107, 0.092);
    cyl(g, steel, 0, -0.651, 0, 0.061, 0.045, 0.412);
    box(g, gold, 0, -0.847, 0.021, 0.125, 0.109, 0.222);
  });
  part(hook, 'hook', (g) => {
    cyl(g, steel, 0, -0.202, 0, 0.107, 0.075, 0.411);
    cyl(g, gold, 0, -0.408, 0, 0.081, 0.082, 0.078);
    line3(
      g,
      steel,
      [
        [0, -0.429, 0],
        [0, -0.55, 0.04],
        [0, -0.586, 0.144],
        [0, -0.483, 0.184],
      ],
      [0.035, 0.026, 0.019, 0.002],
    );
  });
  peg.visible = hook.visible = longbow.visible = false;
  function pose(t, run = 0, hit = 0, guard = false, ranged = false, wounds = {}, dead = 0, jump = 0) {
    let step = sin(t) * run,
      atk = sin(hit * PI),
      crawl = wounds.leg === 1;
    body.position.y =
      (abs(step) * 0.048 + sin(clock * 2) * 0.008) * (1 - dead) +
      0.175 * dead +
      (crawl ? 0.115 * (1 - dead) : 0);
    body.rotation.x = (crawl ? 1.446 : 0.112 * run) * (1 - dead) + 1.57 * dead;
    body.rotation.z = dead * 0.105;
    body.rotation.y = step * 0.086 + sin(hit * TAU) * 0.62;
    skull.rotation.y = -0.11 * step + sin(clock * 0.91) * 0.081;
    skull.rotation.x = sin(clock * 1.4) * 0.041 - (crawl ? 0.8 : 0);
    cape.rotation.x = run * 0.31 + 0.043 * sin(clock * 2.1) + 0.028 * sin(t) * run - 0.26 * dead;
    cape.rotation.y = 0.04 * sin(clock * 1.1);
    for (let i = 0; i < 2; i++) {
      let s = i ? 1 : -1,
        { arm, fore } = arms[i];
      arm.rotation.set(0.56 * step * s - 0.142 - 0.25 * jump, 0, s * (0.17 + 0.19 * jump + 0.38 * dead));
      fore.rotation.x = -0.209 - 0.21 * run;
      legs[i].rotation.x = -0.72 * step * s + s * jump * 0.44;
      legs[i].rotation.z = 0.095 * s;
    }
    sword.visible = !ranged && f !== 3;
    longbow.visible = ranged;
    if (crawl) {
      arms[0].arm.rotation.x = -1.76 + 0.41 * step;
      arms[1].arm.rotation.x = -1.74 - 0.41 * step - 0.37 * atk;
      legs[0].rotation.x = 0.08 * step;
    }
    arms[0].arm.visible = !wounds.arm;
    hook.visible = wounds.arm === 2;
    legs[1].visible = !wounds.leg;
    peg.visible = wounds.leg === 2;
    peg.rotation.copy(legs[1].rotation);
    if (guard) {
      arms[0].arm.rotation.x = -1.04;
      arms[0].fore.rotation.x = -0.68;
      shield.rotation.y = 1.1;
    }
    if (ranged) {
      arms[1].arm.rotation.x -= 1.12 * atk;
      arms[0].arm.rotation.x -= 0.79 * atk;
      arms[0].fore.rotation.x -= 0.919 * atk;
      weapon.rotation.set(0.44 + 1.1 * atk, 0, 0.29 - 0.29 * atk);
    } else {
      arms[1].arm.rotation.x -= 1.2 * atk;
      arms[1].fore.rotation.x -= atk * 0.41;
      arms[1].arm.rotation.z += 0.51 * atk;
      weapon.rotation.set(-0.62 + 2.44 * atk, 0.351 + 1.25 * sin(hit * TAU), 0);
    }
  }
  function portrait(t) {
    pose(0, 0, 0, false, f === 0);
    body.rotation.y = 0.028 * sin(0.74 * t);
    skull.rotation.y = 0.727 + 0.071 * sin(t * 0.71);
    skull.rotation.x = -0.061 + 0.024 * sin(t * 1.14);
    legs[0].rotation.z = -0.222;
    legs[1].rotation.z = 0.215;
    legs[1].rotation.x = -0.067;
    arms[1].arm.rotation.set(-0.326, 0, 0.265);
    arms[1].fore.rotation.x = -0.438;
    if (f === 0) weapon.rotation.set(0.985, 0.935, 0.164);
    else weapon.rotation.set(1.501, 0.326, -0.313);
    arms[0].arm.rotation.x = 0.037;
    cape.rotation.x = 0.17 + 0.071 * sin(t * 1.5);
    cape.rotation.y = 0.083 + 0.093 * sin(t);
    cape.rotation.z = -0.076 + 0.04 * cos(t * 1.7);
    if (f === 1) {
      shield.rotation.y = -0.4;
      arms[0].arm.rotation.z = -0.429;
    }
  }
  pose(0);
  return { root, body, pose, portrait, skull, weapon, arms, legs };
}
