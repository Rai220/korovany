'use strict';
const chimeHill = { x: 0, z: 69, title: 'Небесная звонница' };
const windSites = [
  { x: -30, z: 16, dx: -12, dz: -13, y: 31, title: 'Сад ласточек' },
  { x: 16, z: -74, dx: 14, dz: -11, y: 47, title: 'Облачная обитель' },
  { x: 83, z: 39, dx: 9, dz: -14, y: 38, title: 'Пристань небес' },
  { x: -107, z: -4, dx: -12, dz: 11, y: 54, title: 'Над истоками' },
];
const windmills = [
  { x: -18.53, z: 11.02, t: -0.57, s: 0.54 },
  { x: 32.94, z: -33.465, t: 1.3835, s: 1.06, stairs: 1 },
  { x: -66, z: 19, t: 0.142, s: 0.91 },
  // On the north-east approach, clear of the rock below the eastern keep.
  { x: 73.55, z: 43.37, t: 2.964, s: 0.914, base: 13.42, stairs: 1 },
  { x: -32, z: 65, t: 2.47, s: 0.88 },
];
function keepClear(x, z) {
  if (Math.hypot(x, z - chimeHill.z) < 17.2) return true;
  for (const p of restSites) if (Math.hypot(p.x - x, p.z - z) < 3.23) return true;
  for (const q of windmills) if (Math.hypot(q.x - x, q.z - z) < 4.21) return true;
  for (const q of windSites) if (Math.hypot(q.x - x, q.z - z) < 4.12) return true;
  for (const q of ruins) if (Math.hypot(q.x - x, q.z - z) < 5.76) return true;
  return false;
}
function crystalColumn(p, tint, x, y, z, size) {
  const g = group(p, x, y, z);
  g.scale.setScalar(size);
  lathe(
    g,
    tint,
    [
      [0, 0.036],
      [0.36, 0.19],
      [0.7, 0.191],
      [1.18, 0.009],
    ],
    5
  );
  return g;
}
function singingTower(wld) {
  const q = chimeHill,
    y = altitude(q.x, q.z);
  const a = group(wld.root, q.x, y, q.z),
    p = group(a),
    lift = group(a),
    roof = group(lift),
    b = group(lift, 0, 7.629, 0);
  const stone = '#847764',
    gold = '#ad8449',
    obsidian = '#413933',
    blue = '#6a5941';
  wld.fireRing = new FireRing(wld, y);
  for (let i = 0; i < 24; i++) {
    const u = (i * PI) / 12,
      g = group(p);
    g.rotation.y = u;
    box(g, obsidian, 0, 0.019, 13.1, 3.453, 0.06, 0.94);
    box(g, blue, 0, 0.066, 13.204, 3.423, 0.052, 0.151);
    if (i % 3 === 0) continue;
    clad(cyl(g, stone, 0, 0.204, 13.1, 0.563, 0.628, 0.482, 11), inlay.sandstone);
    clad(cyl(g, gold, 0, 0.393, 13.1, 0.589, 0.571, 0.079, 11), inlay.beam);
    beacon(wld, a, 13.1 * sin(u), 2.391, 13.1 * cos(u), 1.317);
    wld.fireRing.add(q.x + 13.1 * sin(u), q.z + 13.1 * cos(u), u);
  }
  wld.bellPosts = [];
  for (let s of [-1, 1]) {
    const g = group(a, 3.51 * s, 0, 0);
    for (let i = 0; i < 10; i++)
      clad(box(g, i % 2 ? stone : '#635947', 0, 0.421 + i * 0.762, 0, 1.213, 0.771, 1.356), inlay.sandstone);
    for (let y of [0.51, 2.16, 6.93, 7.6]) cyl(g, obsidian, 0, y, 0, 1.03, 1.019, 0.173, 8);
    banner(g, 3, 6.4 * s * 0.001, 6.447, 0.714, 1.423, 3.226);
    const post = bakeCraft(g, 'hall');
    const glass = craftMat.clone();
    glass.onBeforeCompile = craftMat.onBeforeCompile;
    glass.transparent = true;
    glass.depthWrite = false;
    glass.side = T.FrontSide;
    wld.bellPosts.push({
      post,
      glass,
      x: q.x + s * 3.51,
      z: q.z,
      flags: g.children.filter((o) => o !== post),
      cover: 0,
    });
    wld.block(q.x + 3.51 * s, q.z, 0.649, 0.687, 7.84, 'bellPost');
  }
  box(roof, stone, 0, 7.874, 0, 9.768, 0.578, 1.732);
  box(roof, obsidian, 0, 8.338, 0, 10.471, 0.557, 2.063);
  for (const s of [-1, 1]) {
    clad(rod(roof, '#473628', [0, 9.921, 0], [5.16 * s, 8.37, 0], 0.183, 0.226), inlay.wood);
    clad(box(roof, '#48362a', s * 2.61, 9.337, 0.007, 5.987, 0.38, 3.414, 0, 0, -s * 0.312), inlay.clay);
    facade(wld, a, 'ruin', s * 14.35, -1.91, -13.65, 6.81, 9.43, 6.164, -s * 0.28, '#807c6e', 1.14);
  }
  for (const s of [-1, 1]) {
    clad(rod(roof, '#403633', [3.51 * s, 6.404, 0], [2.04 * s, 7.846, 0], 0.194, 0.218, 10), inlay.beam);
    cyl(roof, '#60493b', 0.326 * s, 7.562, 0, 0.136, 0.138, 0.807, 14);
  }

  // The resonant arch rises on two bronze runners. The yoke and the
  // lantern beam clear the view through the gate in the flying phase.
  for (let side of [-1, 1]) {
    const x = 3.51 * side;
    clad(box(roof, '#453028', x, 5.86, 0, 0.906, 4.12, 0.904), inlay.wood);
    for (let j = 0; j < 6; j++) {
      const y = 4.271 + j * 0.575;
      clad(box(roof, '#aa7946', x, y, 0, 0.991, 0.12, 1.026), inlay.beam);
    }
  }
  bakeCraft(roof, 'hall');
  lathe(
    b,
    '#a37b48',
    [
      [-3.998, 1.864],
      [-3.68, 1.944],
      [-3.441, 1.615],
      [-2.447, 1.18],
      [-1.135, 1.012],
      [-0.869, 0.69],
      [-0.3, 0.25],
    ],
    20
  );
  for (let [h, r] of [
    [-3.557, 1.889],
    [-2.127, 1.208],
    [-1.41, 1.14],
  ])
    cyl(b, gold, 0, h, 0, r, r, 0.164, 20);
  rock(b, gold, 0, -4.12, 0, 0.521, 0.629, 0.517);
  for (let i = 0; i < 8; i++) {
    const u = group(b);
    u.rotation.y = (i * PI) / 4;
    rock(u, blue, 0, -1.758, 1.108, 0.162, 0.27, 0.138);
  }
  bakeCraft(p, 'hall');
  tailored(b, dye.gilt);
  return b;
}

class Landmarks {
  constructor(wld) {
    let r = rng(773);
    this.tower = singingTower(wld);
    this.mills = windmills.map((v) => harvestMill(wld, v));
    this.springs = windSites.map((q, i) => votive(wld, q, i));
    this.isles = windSites.map((q, i) => gardenPeak(wld, q, i, r));
  }
  update(t, s) {
    for (const [i, v] of this.mills.entries())
      v.rotation.z = (s?.windAngle || 0) * (1 + i * 0.073) + i * 0.52;
    const lifted = s?.hunt?.slain ? 1 : smooth(0, 1.953, s?.hunt?.rise || 0);
    this.tower.parent.position.y = lifted * 3.53;
    this.tower.rotation.x = sin(3 * t) * (s?.bossActive || s?.finished ? 1.01 : 0.096);
    for (const [i, v] of this.isles.entries()) {
      v.chip.visible = v.ray.visible = !(s?.skyKeys & (1 << i));
      v.chip.position.y = 1.426 + 0.185 * sin(t * 3.5 + i);
      v.chip.rotation.y = 2.601 * t;
      this.springs[i].vane.visible = dist(this.springs[i], camera.position) < (lowDetail ? 24 : 67);
      // Never drop the support independently of its summit and ruins.
      v.root.visible = true;
      const far = dist(v, camera.position);
      if (v.crag) detailIndex(v.crag.geometry, 0.59, lowDetail && far > 53);
      this.springs[i].vane.rotation.y = t * 0.98;
      this.springs[i].vane.position.y = 0.072 * (1 + sin(t * 2.87));
    }
  }
  heightAt(x, z, y) {
    for (const v of this.isles)
      if (abs(v.y - y) < 1.18 && (v.x - x) ** 2 + (v.z - z) ** 2 < v.r ** 2) return v.y;
    return null;
  }
}
