'use strict';
// Stone voussoirs, paired bronze leaves and old wooden galleries. Local
// +Z always faces the square, regardless of which side of the pass we're on.
function portico(world, stage, works, f) {
  const fort = f === 2;
  const p = group(works);
  const rim = fort ? '#514131' : '#bba779',
    rockFace = fort ? '#6c645f' : '#a3987e';
  const metal = fort ? '#aa6831' : '#d7a952',
    dark = fort ? '#252026' : '#43444a';
  const iron = fort ? '#393031' : '#454445',
    timber = fort ? '#40281e' : '#634431';
  const masonry = (g, c, x, y, z, w, h, d) => clad(box(g, c, x, y, z, w, h, d), inlay.sandstone);
  const band = (g, c, x, y, z, w, h, d) => clad(box(g, c, x, y, z, w, h, d), inlay.beam);
  const arch = (g, cy, inside, outside, z, index, segments, c, pale) => {
    const a = ((index + 0.029) * PI) / segments,
      b = ((index + 0.971) * PI) / segments;
    const point = (phi, r, h) => [cos(phi) * r, cy + sin(phi) * r, h];
    const q = (col, a, b, c, d) => clad(quad(g, col, a, b, c, d), pale ? inlay.marble : inlay.sandstone);
    const face = [point(a, inside, z), point(a, outside, z), point(b, outside, z), point(b, inside, z)];
    q(c, ...face);
    for (let i = 0; i < 4; i++) {
      const A = face[i],
        B = face[(i + 1) % 4];
      q(i === 3 ? rim : c, A, [A[0], A[1], z - 0.239], [B[0], B[1], z - 0.239], B);
    }
  };
  const sun = group(p, 0, 4.517, 0.677);
  for (const [color, r, d] of [
    [dark, 0.619, 0.01],
    [metal, 0.537, 0.062],
    [iron, 0.476, 0.109],
  ]) {
    const disc = cyl(sun, color, 0, 0, d, r, r * 1.028, 0.121, 24);
    disc.rotation.x = PI * 0.5;
  }
  for (let j = 0; j < 18; j++) {
    const rim = group(sun);
    rim.rotation.z = (j * TAU) / 18;
    rock(rim, metal, 0, 0.453, 0.189, 0.023, 0.023, 0.021);
    if (!fort) rock(rim, metal, 0, 0.277, 0.168, 0.041, 0.166, 0.062);
  }
  if (fort) {
    for (const side of [-1, 1]) {
      const horn = [
        [0.058, 0.024],
        [0.236, 0.041],
        [0.315, 0.147],
        [0.292, 0.312],
        [0.368, 0.431],
      ].map(([x, y]) => [x * side, y, 0.214]);
      line3(sun, metal, horn, [0.144, 0.109, 0.073, 0.048, 0.002], 7);
      rock(sun, metal, 0.105 * side, 0.018, 0.258, 0.097, 0.11, 0.041);
    }
    rock(sun, metal, 0, -0.097, 0.194, 0.164, 0.251, 0.116, 1);
    rock(sun, '#bc431d', 0, -0.269, 0.278, 0.092, 0.08, 0.039, 1);
  } else rock(sun, '#f8bc47', 0, 0, 0.206, 0.157, 0.157, 0.126, 1);
  for (let j = 0; j < 23; j++) {
    const center = j === 11;
    const tone = center ? metal : shade(rockFace, 0.734 + 0.341 * sin(j * 81.13) ** 2);
    arch(p, 3.479, center ? 1.593 : 1.691, 2.111, center ? 0.711 : 0.563, j, 23, tone, !fort);
    arch(p, 3.479, 1.491, 1.669, 0.478, j, 23, iron, false);
  }
  for (const side of [-1, 1]) {
    const q = group(p);
    q.scale.x = side;
    masonry(q, iron, 1.891, 1.773, 0.189, 0.718, 3.622, 0.569);
    for (let j = 0; j < 8; j++)
      masonry(q, j % 2 ? rockFace : rim, 1.882, 0.232 + 0.424 * j, 0.396, 0.485, 0.397, 0.318);
    for (let i = 0; i < 2; i++) {
      const x = 1.572 + i * 0.598;
      const c = i ? dark : rim;
      clad(cyl(q, c, x, 1.771, 0.541, 0.064, 0.078, 3.207, 8), inlay.beam);
      for (const y of [0.393, 1.001, 2.924, 3.311]) cyl(q, metal, x, y, 0.54, 0.106, 0.119, 0.069, 8);
    }
    for (const y of [0.269, 3.351]) masonry(q, rockFace, 1.863, y, 0.396, 0.867, 0.221, 0.657);
    // Metalwork over oak, and a knocker set into each leaf of the door.
    for (const y of [0.299, 1.291, 2.663, 3.403]) {
      band(q, iron, 0.647, y, 0.301, 1.208, 0.145, 0.046);
      for (let j = 0; j < 4; j++) rock(q, metal, 0.176 + j * 0.267, y, 0.341, 0.029, 0.029, 0.023);
      const tip = group(q, 0.312, y, 0.308);
      tip.rotation.z = PI * 0.25;
      box(tip, metal, 0, 0, 0.043, 0.151, 0.151, 0.041);
    }
    band(q, metal, 0.068, 1.829, 0.298, 0.049, 3.446, 0.056);
    const knocker = group(q, 0.333, 1.706, 0.339);
    const plate = box(knocker, iron, 0, 0.135, 0, 0.261, 0.288, 0.054);
    plate.rotation.z = PI * 0.25;
    const ring = mesh(
      knocker,
      geo('knocker', () => new T.TorusGeometry(0.163, 0.032, 7, 23)),
      metal,
      0,
      0,
      0.071
    );
    ring.castShadow = false;
    rock(knocker, metal, 0, 0.136, 0.073, 0.084, 0.076, 0.123, 1);
    const bracket = group(p, side * 2.637, 2.703, 0.712);
    for (const [y, w, h] of [
      [0, 0.133, 0.424],
      [0.226, 0.206, 0.097],
      [0.293, 0.334, 0.136],
    ]) {
      clad(cyl(bracket, iron, 0, y, 0, w, w * 0.614, h, 9), inlay.beam);
    }
    for (let j = 0; j < 6; j++) {
      const a = (TAU * j) / 6;
      rod(
        bracket,
        metal,
        [0.241 * sin(a), 0.281, 0.241 * cos(a)],
        [0.361 * sin(a), 0.704, 0.361 * cos(a)],
        0.026,
        0.012
      );
    }
    for (let j = 0; j < 2; j++)
      clad(rod(bracket, dark, [-0.19 + j * 0.381, -0.492, -0.646], [0, 0, 0], 0.097, 0.077), inlay.beam);
    beacon(world, stage, side * 2.637, 3.056, 0.712, fort ? 1.479 : 1.147);
    // Recessed slit windows and corbels catch the evening sun.
    for (let j = 0; j < 3; j++) {
      const x = side * (5.488 + j * 1.737);
      const v = group(p, x, 0, 0.042);
      masonry(v, rim, 0, 1.869, 0.06, 0.423, 3.944, 0.526);
      masonry(v, rockFace, 0, 0.246, 0.133, 0.767, 0.71, 0.753);
      for (const y of [0.546, 3.491, 5.687]) masonry(v, rim, 0, y, 0.046, 0.768, 0.188, 0.696);
      box(v, '#191719', 0, 4.636, 0.068, 0.314, 1.461, 0.083);
      for (const k of [-1, 1]) {
        masonry(v, rockFace, k * 0.216, 4.623, 0.095, 0.106, 1.428, 0.197);
        band(v, iron, k * 0.049, 4.639, 0.126, 0.023, 1.384, 0.035);
      }
      masonry(v, rockFace, 0, 3.937, 0.19, 0.663, 0.193, 0.42);
      const support = clad(box(v, timber, 0, 5.112, 0.437, 0.283, 1.636, 0.301), inlay.beam);
      support.rotation.x = 0.491;
    }
    const g = group(p, side * 7.41, 5.922, 0.483);
    band(g, dark, 0, 0, 0, 5.681, 0.198, 1.016);
    for (let i = 0; i <= 16; i++) {
      const x = (i - 8) * 0.341;
      band(g, timber, x, 0.521, 0.43, 0.191, 0.92, 0.149);
      band(g, metal, x, 0.886, 0.426, 0.207, 0.049, 0.161);
    }
    for (const y of [0.243, 0.957]) band(g, timber, 0, y, 0.452, 5.794, 0.152, 0.206);
  }
}
