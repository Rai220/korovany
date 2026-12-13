'use strict';
// The workshop inventory belongs to the host. It sits on existing surfaces
// and shares the room's single static draw, leaving the footpaths unchanged.
function dressHome(c, table, side) {
  const id = residentIndex(c.door.f, c.door.theme);
  const host = valleyFaces[id],
    f = host.fabric,
    r = rng(8385 + id * 283);
  const p = c.bakeRoot,
    oak = '#704024',
    gold = '#eeb856',
    iron = '#394557',
    bone = '#ffedb3';
  const clay = '#ae5233';
  const accent = shade(f, 1.618);
  function fern(parent, x, y, z, s, kind = 0) {
    const sprig = group(parent, x, y, z);
    sprig.scale.setScalar(s);
    sprig.rotation.y = r() * TAU;
    for (let i = 0; i < 9; i++) {
      const a = group(sprig);
      a.rotation.y = i * 2.4;
      const stalk = kind === 0 ? 0.271 + r() * 0.269 : 0.721 + r() * 0.319;
      rod(a, '#6d9333', [0, 0, 0], [0.147, stalk, 0.031], 0.014, 0.009, 4);
      for (const n of [-1, 1]) {
        const h = stalk * 0.54;
        const tip = [0.381 * n, h + 0.133, 0.072],
          mid = [n * 0.241, h + 0.113, 0.112];
        faces(a, i % 2 ? '#71ae42' : '#98bd49', [
          [0.055, h, 0],
          mid,
          tip,
          [0.055, h, 0],
          [0.193 * n, h, 0.153],
          mid,
        ]);
      }
      if (kind === 1) {
        for (let j = 0; j < 5; j++)
          rock(
            a,
            ['#ffb83d', '#f98563', '#ffefb4'][i % 3],
            0.146 + 0.057 * sin(j * 2.512),
            stalk,
            0.058 * cos(j * 2.512),
            0.059,
            0.051,
            0.052
          );
        rock(a, '#ffad31', 0.156, stalk + 0.051, 0, 0.041);
      } else if (kind === 2) {
        for (let j = 0; j < 3; j++)
          rock(
            a,
            j === 2 ? '#edb3d0' : '#a272b4',
            0.148,
            stalk + 0.072 * j,
            0.022,
            0.066 - 0.009 * j,
            0.073,
            0.044
          );
      }
    }
  }
  function vessel(parent, x, y, z, color, scale = 1) {
    const a = group(parent, x, y, z);
    a.scale.setScalar(scale);
    lathe(
      a,
      color,
      [
        [0, 0.123],
        [0.066, 0.197],
        [0.243, 0.174],
        [0.279, 0.081],
        [0.372, 0.068],
        [0.39, 0.099],
      ],
      11
    );
    cyl(a, '#684831', 0, 0.423, 0, 0.073, 0.071, 0.074, 8);
    cyl(a, gold, 0, 0.344, 0, 0.086, 0.087, 0.053, 10);
    rock(a, '#ffeeaf', 0.04, 0.217, 0.153, 0.044, 0.066, 0.029);
  }
  function bell(parent, x, y, z, radius) {
    const a = group(parent, x, y, z);
    a.scale.setScalar(radius);
    lathe(
      a,
      gold,
      [
        [0, 1],
        [0.203, 0.914],
        [0.61, 0.674],
        [1.191, 0.521],
        [1.384, 0.041],
      ],
      14
    );
    cyl(a, '#964d23', 0, 0.231, 0, 0.948, 0.96, 0.134, 14);
    rock(a, gold, 0, -0.114, 0, 0.236);
    rock(a, accent, 0, 0.697, 0.692, 0.18, 0.224, 0.071);
  }
  function wheel(a, x, y, z, size) {
    cyl(a, '#f3b93d', x, y + size * 0.34, z, size, size, size * 0.67, 15);
    cyl(a, '#ed8b27', x, y + size * 0.122, z, size * 1.02, size * 1.02, size * 0.079, 15);
    for (let i = 0; i < 4; i++) {
      const phi = 2.4 * i;
      cyl(
        a,
        '#bd7522',
        x + 0.57 * size * sin(phi),
        y + size * 0.682,
        z + 0.57 * size * cos(phi),
        size * 0.145,
        size * 0.16,
        0.015,
        8
      );
    }
  }
  function loaf(parent, x, y, z, scale, spin) {
    const a = group(parent, x, y, z);
    a.scale.setScalar(scale);
    a.rotation.y = spin;
    rock(a, '#db863a', 0, 0.092, 0, 0.341, 0.152, 0.204, 1);
    for (let j = -1; j <= 1; j++)
      rock(a, '#ffe08c', 0.132 * j, 0.226 - abs(j) * 0.021, 0, 0.036, 0.027, 0.132).rotation.y = -0.28;
  }
  function insignia(x, y, z) {
    const b = group(p, x, y, z);
    rod(b, oak, [-0.854, 0, 0], [0.854, 0, 0], 0.063);
    clad(box(b, f, 0, -0.911, 0, 1.414, 1.828, 0.033), inlay.weave);
    faces(b, f, [
      [-0.71, -1.821, 0],
      [0.71, -1.821, 0],
      [0, -2.24, 0],
    ]);
    for (const side of [-1, 1]) {
      box(b, gold, 0.627 * side, -0.937, 0.029, 0.047, 1.82, 0.011);
      rod(b, gold, [0.629 * side, -1.806, 0.029], [0, -2.157, 0.029], 0.023);
    }
    const motif = group(b, 0, -0.935, 0.071);
    for (let i = 0; i < 6; i++) {
      const a = group(motif);
      a.rotation.z = (i * TAU) / 6;
      rock(a, i % 2 ? gold : bone, 0, 0.336, 0, 0.064, 0.203, 0.03);
    }
    rock(motif, '#84ead7', 0, 0, 0, 0.172, 0.172, 0.066);
  }
  const herb = [0, 1, 3, 14].includes(id),
    baker = id === 4 || id === 11,
    smith = id === 9;
  const tableY = 1.105;
  // Cover the table before arranging the host's tools.
  clad(box(table, f, 0, tableY + 0.007, 0, 1.713, 0.022, 0.915), inlay.weave);
  for (const k of [-1, 1]) {
    clad(box(table, f, k * 0.846, 0.732, 0, 0.024, 0.777, 0.918), inlay.weave);
    box(table, gold, k * 0.849, 0.476, 0, 0.038, 0.048, 0.916);
    for (let n = 0; n < 15; n++)
      cyl(table, bone, k * 0.861, 0.316, n * 0.061 - 0.427, 0.013, 0.007, r() * 0.109 + 0.083, 4);
  }
  for (const a of [-1, 1]) {
    const u = group(p, a * 1.172, 2.648, -5.49);
    cyl(u, clay, 0, 0.153, 0, 0.201, 0.137, 0.327, 10);
    cyl(u, gold, 0, 0.247, 0, 0.226, 0.226, 0.039, 10);
    if (id !== 10) fern(u, 0, 0.326, 0, 0.75, herb ? 2 : 0);
    else bell(u, 0, 0.351, 0, 0.291);
  }
  // A painted shield, woven hanging, or bell crest above the chimney.
  const emblem = group(p, 0, 3.728, -5.694);
  if (baker || [13, 15].includes(id)) {
    banner(emblem, 3, 0, 0.632, 0.12, 1.33, 1.31);
  } else if (id === 10 || smith) {
    bell(emblem, 0, -0.346, 0, 0.513);
  } else {
    for (let h = 0; h < 4; h++)
      cyl(
        emblem,
        [oak, gold, f, accent][h],
        0,
        0,
        h * 0.047,
        0.63 - 0.126 * h,
        0.64 - 0.126 * h,
        0.077,
        9
      ).rotation.x = PI / 2;
    rock(emblem, bone, 0, 0, 0.196, 0.076, 0.326, 0.056, 1);
  }
  for (let s of [-1, 1]) {
    insignia(s * 3.35, 4.941, -6.845);
    if (!herb && !baker) continue;
    const a = group(p, s * 4.11, 4.83, 0.92);
    rod(a, oak, [0, 0, -1.94], [0, 0, 2.14], 0.047);
    for (let i = 0; i < 8; i++) {
      const z = i * 0.492 - 1.74,
        y = 0.264 + r() * 0.48;
      rod(a, '#d1ab6b', [0, 0, z], [0, -y, z], 0.014);
      if (baker) {
        for (let j = 0; j < 4; j++)
          rock(
            a,
            i % 2 ? '#ad472d' : '#f0dfb5',
            0.074 * sin(j * 2.4),
            -y - j * 0.161,
            z + 0.04 * cos(j * 2.4),
            0.091,
            0.122,
            0.086
          );
      } else {
        const bunch = group(a, 0, -y, z);
        bunch.rotation.x = PI - 0.163;
        fern(bunch, 0, 0, 0, 0.645, i % 3 === 1 ? 2 : 0);
      }
    }
  }
  for (let i = 0; i < 3; i++) {
    const z = (i - 1) * 1.047;
    if (herb) {
      vessel(table, 0.37, 1.131, z, ['#29a894', '#ec6283', '#695ac1'][i]);
      const pot = group(table, -0.226, 1.124, z);
      cyl(pot, '#aa502c', 0, 0.17, 0, 0.241, 0.162, 0.346, 9);
      fern(pot, 0, 0.347, 0, 0.61, i === 1 ? 1 : 2);
    } else if (baker) {
      crockery(table, 0, 1.128, z);
      for (let j = 0; j < 3; j++) loaf(table, -0.389, 1.156, z + 0.28 * (j - 1), 0.81, 0.157 * j);
      crockery(table, 0.538, 1.122, z + 0.271, true);
    } else if (id === 12) {
      for (let j = 0; j <= i; j++) wheel(table, 0.257, 1.146 + j * 0.279, z, 0.418);
      wheel(table, -0.399, 1.164, z + 0.206, 0.213);
    } else if (id === 10) {
      bell(table, 0, 1.195, z, 0.43 - i * 0.078);
      rod(table, oak, [-0.633, 1.165, z - 0.41], [-0.411, 1.144, z + 0.307], 0.034);
      rock(table, '#935733', -0.411, 1.233, z + 0.261, 0.135);
    } else if (smith) {
      for (let j = -1; j <= 1; j++)
        box(table, j ? iron : gold, 0.177, 1.244, z + j * 0.22, 0.488, 0.16, 0.202);
      rod(table, oak, [-0.47, 1.139, z - 0.287], [-0.54, 1.139, z + 0.42], 0.044);
      box(table, iron, -0.524, 1.17, z + 0.297, 0.362, 0.176, 0.154);
    } else {
      crockery(table, 0.17, 1.129, z);
      crockery(table, 0.56, 1.139, z + 0.274, true);
      vessel(table, -0.426, 1.139, z + 0.12, accent, 0.94);
    }
  }
  // The cartographer's and cattle driver's route chart on the wall.
  if (id === 6 || id === 15 || id === 2) {
    const frame = group(p, -side * 4.537, 2.82, -6.719);
    box(frame, oak, 0, 0, 0, 2.8, 1.932, 0.092);
    box(frame, '#e9c780', 0, 0, 0.067, 2.622, 1.772, 0.033);
    for (let i = -1; i <= 1; i += 2)
      for (let j = -1; j <= 1; j += 2) {
        box(
          frame,
          shade(['#3caa71', '#c1ba77', '#a05643', '#cf9e46'][i + 1 + (j + 1) / 2], 0.745),
          i * 0.652,
          j * 0.438,
          0.092,
          1.198,
          0.806,
          0.015
        );
        rock(frame, gold, i * 0.714, j * 0.441, 0.142, 0.066);
      }
    const river = [];
    for (let j = -9; j <= 9; j++) river.push([j * 0.141, 0.052 * sin(j * 0.714), 0.119]);
    line3(frame, '#4eadd3', river, 0.033, 6);
    line3(
      frame,
      '#8d2d18',
      [
        [-0.714, -0.441, 0.152],
        [-0.284, -0.168, 0.144],
        [-0.27, 0.218, 0.14],
        [0.714, 0.441, 0.144],
      ],
      0.017
    );
  }
}
