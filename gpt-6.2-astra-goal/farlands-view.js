'use strict';

function farlandTerrain(v) {
  const tiles = [];
  function tile(x0, z0, x1, z1, nx, nz) {
    const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz);
    geo.rotateX(-Math.PI / 2);
    geo.translate((x1 + x0) / 2, 0, (z1 + z0) / 2);
    const pos = geo.attributes.position,
      layers = [];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        z = pos.getZ(i),
        p = marchPath(x, z),
        h = marchGround(x, z, p);
      pos.setY(i, h);
      layers.push(
        farlandDeck(x, z) == null ? 1 - marchEase(1.45, 3.3, p.d) : 0,
        marchEase(-0.38, 3.05, h),
        marchEase(10, 45, h) + 0.12 * Math.sin(x * 0.11 + z * 0.046),
      );
    }
    geo.setAttribute('marchLayer', new THREE.Float32BufferAttribute(layers, 3));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, v.groundMaterial);
    mesh.receiveShadow = true;
    v.scene.add(mesh);
    tiles.push(mesh);
  }
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 5; j++) {
      const x = -402.5 + 135 * i,
        z = -242.5 - 138 * j;
      tile(x, z - 138, x + 135, z, 60, 62);
    }
  // Lateral scarps extend beyond the lake mesh and close its northern corners in distant views.
  tile(-402.5, -242.5, -202.5, -158.5, 80, 42);
  tile(202.5, -242.5, 407.5, -158.5, 82, 42);
  const water = new THREE.PlaneGeometry(808, 704, 116, 100);
  water.rotateX(-Math.PI / 2);
  water.translate(0, 0, -587);
  const waterPoints = water.attributes.position,
    depths = [];
  for (let i = 0; i < waterPoints.count; i++) {
    const x = waterPoints.getX(i),
      z = waterPoints.getZ(i);
    depths.push(Math.max(0, marchWater - marchGround(x, z)));
  }
  water.setAttribute('bedDepth', new THREE.Float32BufferAttribute(depths, 1));
  // Sharing the river's water plane makes the reflection pass hide both reaches together.
  const river = new THREE.Mesh(water, v.water.material);
  river.renderOrder = 3;
  v.water.mesh.add(river);
  v.farlandTiles = tiles;
}

function farlandBuildings(v, b) {
  farlandRails.length = 0;
  const { box, add, beam } = b;
  const charcoal = new THREE.MeshStandardMaterial({ color: 0x342d26, roughness: 0.97 });
  const wax = new THREE.MeshStandardMaterial({ color: 0xffce75, emissive: 0xffa33c, emissiveIntensity: 1.7 });
  const pane = new THREE.MeshStandardMaterial({ color: 0x50636a, roughness: 0.26, metalness: 0.42 });
  const cone = new THREE.CylinderGeometry(0.72, 1, 1, 16);
  const hood = new THREE.CylinderGeometry(0.63, 1, 1, 12);
  const log = new THREE.CylinderGeometry(1, 1, 1, 10, 1);
  const clinker = new THREE.LatheGeometry(
    [
      [0, 0],
      [1, 0],
      [1, 0.22],
      [0.91, 0.53],
      [0.72, 0.79],
      [0.42, 0.98],
      [0.19, 1.06],
      [0.17, 1.13],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
    22,
  );
  const local = (x, z) => marchGround(x, z);
  const signs = [],
    smoke = [],
    flags = [];
  function placard(text, x, z, angle = 0) {
    const y = local(x, z),
      sign = marchPlacard(text, 3.85);
    sign.position.set(x, y + 1.82, z);
    sign.rotation.y = angle;
    v.scene.add(sign);
    box('beam', x, y + 1, z, 0.19, 2.2, 0.19);
    box('oak', x, y + 1.82, z, 3.96, 0.84, 0.04, angle);
    signs.push(sign);
  }
  function clearBuilding(x, z, w, d) {
    // Survey every footprint against both the road and the arrival circle. A house can move
    // along its original contour, but never close a route that the atlas promises is open.
    for (const [dx, dz] of [
      [0, 0],
      [-3, 0],
      [3, 0],
      [0, -5],
      [0, 5],
      [-7, -4],
      [7, -4],
      [-10, 5],
      [10, 5],
      [-11, -7],
      [11, -7],
    ]) {
      const xx = x + dx,
        zz = z + dz;
      let open = true;
      for (const fx of [-0.55, 0, 0.55])
        for (const fz of [-0.55, 0, 0.55]) if (farlandPath(xx + fx * w, zz + fz * d).d < 3.4) open = false;
      if (
        open &&
        !Object.values(farlandSites).some(
          (s) => Math.abs(xx - s.x) < w * 0.51 + 4.1 && Math.abs(zz - s.z) < d * 0.51 + 4.1,
        )
      )
        return [xx, zz];
    }
    return null;
  }
  function cottage(x, z, w, d, variant = 0) {
    const place = clearBuilding(x, z, w, d);
    if (!place) return;
    [x, z] = place;
    const y = local(x, z),
      h = 2.9 + (variant % 3) * 0.37;
    box('stone', x, y - 0.32, z, w + 0.42, 1.24, d + 0.42);
    box(variant % 3 === 2 ? 'oak' : 'pale', x, y + h * 0.49, z, w, h, d);
    marchWall(x, z, w, d);
    add('roof', variant % 2 ? 'slate' : 'beam', x, y + h, z, w + 1.32, w * 0.47, d + 1.48);
    for (const side of [-1, 1]) {
      for (const t of [-0.47, 0, 0.47])
        box('beam', x + side * (w / 2 + 0.055), y + h * 0.5, z + t * d, 0.18, h, 0.22);
      box('beam', x + side * (w / 2 + 0.08), y + h * 0.86, z, 0.2, 0.19, d + 0.2);
      for (const fz of [-0.33, 0.3]) {
        box('oak', x + side * (w / 2 + 0.105), y + h * 0.57, z + d * fz, 0.11, 1.1, 1.24);
        box(pane, x + side * (w / 2 + 0.17), y + h * 0.57, z + d * fz, 0.065, 0.87, 0.92);
        box('oak', x + side * (w / 2 + 0.215), y + h * 0.57, z + d * fz, 0.05, 0.08, 0.98);
      }
      const zz = z + side * (d / 2 + 0.1);
      for (const end of [-1, 1]) {
        beam('beam', [x + end * w * 0.47, y + h * 0.96, zz], [x, y + h + w * 0.44, zz], 0.2);
        beam('oak', [x + end * w * 0.48, y + 0.25, zz], [x + end * w * 0.16, y + h * 0.8, zz], 0.13);
      }
      box('beam', x, y + h, zz, w, 0.2, 0.18);
    }
    box('oak', x, y + 1.05, z + d / 2 + 0.13, 1.16, 2.14, 0.18);
    box('stone', x + w * 0.26, y + h + w * 0.19, z - d * 0.23, 0.72, w * 0.65, 0.74);
    box('dark', x + w * 0.26, y + h + w * 0.47, z - d * 0.23, 0.92, 0.24, 0.93);
  }
  function banner(x, z, h, color) {
    const y = local(x, z);
    add('post', 'beam', x, y + h * 0.5, z, 0.12, h, 0.12);
    const g = new THREE.PlaneGeometry(2.65, 1.03, 10, 3);
    g.translate(1.325, 0, 0);
    const f = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }));
    f.position.set(x, y + h - 0.61, z);
    v.scene.add(f);
    flags.push(f);
  }
  function fence(x, z, x2, z2) {
    const count = Math.ceil(Math.hypot(x2 - x, z2 - z) / 3.6);
    let last = null;
    for (let k = 0; k <= count; k++) {
      const xx = x + ((x2 - x) * k) / count,
        zz = z + ((z2 - z) * k) / count,
        y = local(xx, zz);
      if (farlandPath(xx, zz).d < 3.8) {
        last = null;
        continue;
      }
      add('post', 'oak', xx, y + 0.63, zz, 0.12, 1.34, 0.12);
      marchWall(xx, zz, 0.25, 0.25);
      if (last) {
        farlandRails.push([last[0], last[2], xx, zz]);
        for (const level of [0.51, 1.04]) {
          beam('beam', [last[0], last[1] + level, last[2]], [xx, y + level, zz], 0.095, 0.15);
        }
      }
      last = [xx, y, zz];
    }
  }
  function flagRoof(x, y, z, r, h) {
    add('spire', 'slate', x, y + h * 0.5, z, r, h, r);
    add('post', 'brass', x, y + h + 0.27, z, 0.055, 0.68, 0.055);
  }
  // Klin customs post: twin masonry pylons, carved corbels, laced braces and signals.
  cottage(26, -261, 6.3, 9.2);
  cottage(1, -250, 5.4, 7.8, 1);
  const gateY = local(19, -247);
  for (const side of [-1, 1]) {
    const x = 19 + side * 5.0;
    add('post', 'stone', x, gateY + 1.2, -247, 0.97, 2.7, 0.97);
    box('beam', x, gateY + 3.43, -247, 0.77, 2.18, 0.73);
    box('oak', x, gateY + 4.34, -247, 1.07, 0.23, 0.99);
    flagRoof(x, gateY + 4.43, -247, 1.16, 1.54);
    beam('oak', [x, gateY + 3, -247], [x - side * 1.75, gateY + 4.3, -247], 0.28);
  }
  box('beam', 19, gateY + 4.38, -247, 10.6, 0.35, 0.45);
  placard('КЛИНСКАЯ ЗАСТАВА', 22.8, -248);
  banner(6, -246, 6.6, 0x934d39);
  // Charcoal burners' turf kilns with blackened throats, vents, firewood and tar troughs.
  cottage(-114, -412, 5.1, 7, 2);
  cottage(-94, -416, 4.2, 5.6, 1);
  for (const [x, z, r] of [
    [-113, -397, 3.1],
    [-118, -403, 2.6],
  ]) {
    const y = local(x, z);
    add(clinker, 'dark', x, y - 0.24, z, r, 2.5, r);
    box('stone', x, y + 0.5, z + r * 0.74, 1.63, 1.3, 0.87);
    box(charcoal, x, y + 0.35, z + r * 0.74 + 0.46, 1.06, 0.87, 0.12);
    for (const side of [-1, 1])
      beam('oak', [x + side * 0.53, y + 0.28, z + r * 0.83], [x + side * 0.38, y + 0.13, z + r + 1.75], 0.15);
    marchWall(x, z, r * 1.58, r * 1.58);
    smoke.push([x, y + 2.52, z]);
  }
  for (let i = 0; i < 16; i++) {
    const x = -108 + (i % 5) * 0.35,
      z = -415 + Math.floor(i / 5) * 0.34,
      y = local(x, z);
    add(log, 'oak', x, y + 0.21 + Math.floor(i / 5) * 0.27, z, 0.19, 3.35, 0.19, 0.06, 0, Math.PI / 2);
  }
  placard('СМОЛОКУРНЯ', -97, -400, 0.15);
  // The stud has a long open-sided hay shelter and rails out towards the grazing basin.
  cottage(175, -415, 5.6, 9.8, 2);
  cottage(169, -399, 4.8, 6.2, 1);
  const hx = 193,
    hz = -398,
    hy = local(hx, hz);
  add('roof', 'beam', hx, hy + 3.2, hz, 7.8, 2.31, 10.4);
  for (const a of [-1, 1])
    for (const b of [-1, 0, 1]) {
      const x = hx + 2.95 * a,
        z = hz + b * 4.25;
      box('oak', x, hy + 1.47, z, 0.31, 3.52, 0.35);
      marchWall(x, z, 0.34, 0.37);
      beam('beam', [x, hy + 2.24, z], [x - a * 1.2, hy + 3.28, z], 0.16);
    }
  for (const [x, z, x2, z2] of [
    [190, -394, 217, -391],
    [217, -391, 229, -402],
    [181, -421, 194, -432],
  ])
    fence(x, z, x2, z2);
  placard('ВОЛЬНЫЙ ВЫПАС', 187, -402, -0.19);
  // White-tipped ford stakes remain visible when the water darkens in bad weather.
  for (let i = 0; i < 9; i++) {
    const x = 20 + i * 4.3,
      z = -530 + (i - 4) * 0.05 + (i % 2 ? 4.2 : -4.2),
      y = local(x, z);
    add('post', 'oak', x, y + 0.67, z, 0.11, 1.45, 0.11, 0, 0.03 * Math.sin(i));
    box('pale', x, y + 1.27, z, 0.21, 0.3, 0.21);
  }
  placard('ИВОВЫЙ БРОД', 45, -536, -0.7);
  cottage(67, -535, 4.4, 5.2, 2);
  // A genuine separate deck spans the cut riverbed. Longitudinal timbers connect three stone piers.
  const L = Math.hypot(40, 27),
    dx = 40 / L,
    dz = -27 / L,
    sideX = -dz,
    sideZ = dx;
  const pt = (u, l, y) => [92 + dx * u + l * sideX, y, -291 + dz * u + l * sideZ];
  const ry = -Math.atan2(dz, dx);
  for (let k = 0; k < 86; k++) {
    const a = pt(((k + 0.5) * L) / 86, 0, 7.29);
    box('oak', ...a, L / 86 + 0.005, 0.22, 4.65, ry);
  }
  for (const side of [-1, 1]) {
    beam('beam', pt(0, side * 1.87, 6.72), pt(L, side * 1.87, 6.72), 0.48, 0.49);
    beam('oak', pt(0, side * 2.04, 8.31), pt(L, side * 2.04, 8.31), 0.13, 0.16);
    const a = pt(0, side * 2.04, 0),
      end = pt(L, side * 2.04, 0);
    farlandRails.push([a[0], a[2], end[0], end[2]]);
    for (let k = 0; k <= 12; k++) {
      const [x, y, z] = pt((k * L) / 12, side * 2.04, 7.91);
      box('beam', x, y, z, 0.16, 1.14, 0.18, ry);
      if (k % 3 === 0 && k > 0 && k < 12) {
        box('stone', x, 2.39, z, 1.26, 8.34, 1.36, ry);
        beam('oak', pt((k * L) / 12, side * 1.88, 4.47), pt((k * L) / 12 - 4, side * 1.88, 6.7), 0.32);
        beam('oak', pt((k * L) / 12, side * 1.88, 4.47), pt((k * L) / 12 + 4, side * 1.88, 6.7), 0.32);
      }
    }
  }
  placard('МЕДВЕЖИЙ МОСТ', 89, -294, 0.7);
  // Rope-bound footbridge of the charcoal burners. Willow runners visibly bow between the piles.
  for (let i = 0; i < 58; i++)
    box('beam', -173 + ((i + 0.5) * 32) / 58, 5.4, -646, 32 / 58 + 0.006, 0.2, 3.0);
  for (const side of [-1, 1]) {
    const z = -646 + side * 1.36;
    beam('oak', [-173, 5.13, z], [-141, 5.13, z], 0.23, 0.28);
    for (let i = 0; i <= 8; i++) {
      const x = -173 + i * 4;
      box('oak', x, 5.94, z, 0.13, 1.08, 0.14);
      if (i === 2 || i === 6) add('post', 'dark', x, 1.1, z, 0.28, 8.35, 0.28);
      if (i === 8) continue;
      beam('beam', [x, 6.45, z], [x + 2, 6.24, z], 0.065);
      beam('beam', [x + 2, 6.24, z], [x + 4, 6.45, z], 0.065);
    }
    farlandRails.push([-173, z, -141, z]);
  }
  // White Haven: landing and working cantilever crane, warehouses with staggered roof lines.
  cottage(-122, -672, 6.7, 9.3, 0);
  cottage(-112, -661, 5.1, 8.1, 1);
  cottage(-131, -646, 4.8, 7.2, 2);
  for (let i = 0; i < 41; i++) {
    const x = -160 + ((i + 0.5) * 23) / 41,
      y = farlandDeck(x, -662);
    box('oak', x, y - 0.11, -662, 23 / 41 + 0.005, 0.21, 2.64);
    if (i % 7 === 0)
      for (const side of [-1, 1]) add('post', 'beam', x, y - 1.52, -662 + side * 1.14, 0.19, 3.05, 0.19);
  }
  const craneX = -139.2,
    craneZ = -666.2,
    cy = local(craneX, craneZ);
  box('stone', craneX, cy + 0.28, craneZ, 2.3, 0.64, 2.3);
  add('post', 'beam', craneX, cy + 3.02, craneZ, 0.31, 5.54, 0.31);
  beam('oak', [craneX + 1.23, cy + 4.25, craneZ], [craneX - 5.54, cy + 6.65, craneZ], 0.34);
  beam('beam', [craneX, cy + 2.84, craneZ], [craneX - 3.27, cy + 5.8, craneZ], 0.2);
  beam('iron', [craneX - 5.3, cy + 6.52, craneZ], [craneX - 5.3, cy + 2.77, craneZ], 0.05);
  marchWall(craneX, craneZ, 1.4, 1.4);
  placard('БЕЛАЯ ПРИСТАНЬ', -124, -658);
  // A tapered, banded navigational light is visible from the eastern upland over 200 m away.
  const bx = 64,
    bz = -800,
    by = local(bx, bz);
  add(cone, 'stone', bx, by + 5.25, bz, 3.32, 11.1, 3.32);
  for (let i = 0; i < 4; i++) {
    const r = 3.33 - i * 0.22;
    add('post', i % 2 ? 'dark' : 'pale', bx, by + 0.58 + 2.62 * i, bz, r, 0.38, r);
  }
  const balcony = by + 11.1;
  add('post', 'dark', bx, balcony, bz, 2.96, 0.49, 2.96);
  add('post', 'pale', bx, balcony + 0.26, bz, 2.72, 0.16, 2.72);
  for (let i = 0; i < 12; i++) {
    const a = (i * 2 * Math.PI) / 12,
      e = ((i + 1) * 2 * Math.PI) / 12;
    const side = (angle, h, r) => [bx + Math.cos(angle) * r, balcony + h, bz + Math.sin(angle) * r];
    box('iron', ...side(a, 0.84, 2.52), 0.075, 1.02, 0.075);
    beam('iron', side(a, 1.34, 2.52), side(e, 1.34, 2.52), 0.065);
    if (i % 2 === 0) box('brass', ...side(a, 1.62, 1.63), 0.17, 2.68, 0.17);
  }
  const braziers = [];
  for (const [ox, oz, rise] of [
    [0, -0.53, 1.72],
    [-1.24, 0.72, 1.13],
    [1.24, 0.72, 1.13],
  ]) {
    const x = bx + ox,
      z = bz + oz,
      h = balcony + rise;
    add('post', 'iron', x, h - 0.59, z, 0.13, 0.98, 0.13);
    add(hood, 'iron', x, h - 0.13, z, 0.51, 0.39, 0.51, 0, Math.PI);
    add('post', charcoal, x, h + 0.015, z, 0.42, 0.065, 0.42);
    const flame = new THREE.Mesh(new THREE.SphereGeometry(1, 11, 7), wax);
    flame.position.set(x, h + 0.39, z);
    const flank = new THREE.Mesh(
      new THREE.ConeGeometry(0.25, 1.08, 8),
      new THREE.MeshBasicMaterial({ color: 0xeb8f3b }),
    );
    flank.position.set(x + 0.12, h + 0.5, z + 0.03);
    v.scene.add(flame, flank);
    braziers.push({ flame, flank, x, h, z });
  }
  add('spire', 'slate', bx, balcony + 3.67, bz, 2.25, 2.07, 2.25);
  marchWall(bx, bz, 5.62, 5.62);
  cottage(72, -785, 5.45, 7.62, 1);
  banner(45, -800, 7, 0x676f86);
  placard('ВЕТРЯНОЙ МЫС', 61, -786, -0.25);
  // Trail furniture between settlements: place route signs at real forks, and the high road cairns.
  for (const [x, z, txt, yaw] of [
    [43, -174, 'КЛИН · НА СЕВЕР', -0.25],
    [-52, -333, 'К СМОЛОКУРНЕ', 0.43],
    [141, -346, 'ВЫПАС И БРОД', -0.3],
    [-194, -502, 'ЛИСИЙ ХРЕБЕТ', -0.41],
    [156, -626, 'НА ВЕТРЯНОЙ МЫС', 0.42],
    [-83, -716, 'ДОРОГА К МАЯКУ', -0.5],
  ])
    placard(txt, x, z, yaw);
  for (let i = 0; i < 7; i++) {
    const x = -202 - 3 * i,
      z = -510 - 4.2 * i,
      y = local(x, z);
    if (farlandPath(x, z).d < 2.65) continue;
    for (let n = 0; n < 3; n++)
      add(
        hood,
        'pale',
        x + 0.03 * n,
        y + 0.22 + n * 0.34,
        z,
        0.71 - n * 0.16,
        0.45,
        0.56 - n * 0.11,
        i * 0.8 + n * 0.69,
      );
  }
  return { signs, smoke, flags, braziers, lantern: [bx, balcony + 1.72, bz], wax };
}

// A tussock bends as it grows. The upper blades catch the light, and the bases keep their
// shadow even on the low graphics preset. No transparent sheets are needed along the river.
function farlandTussock(reeds) {
  const positions = [],
    colors = [],
    indices = [];
  const low = new THREE.Color(reeds ? 0x59683a : 0x627143);
  const tip = new THREE.Color(reeds ? 0xb4ac6e : 0xa3a05d);
  for (let i = 0; i < 16; i++) {
    const a = i * 2.39996,
      bend = 0.19 + 0.19 * meadowHash(i, 4, 46),
      h = (reeds ? 0.95 : 0.43) * (0.48 + 0.71 * meadowHash(i, 6, 48));
    const x = 0.34 * Math.cos(a) * meadowHash(i, 9, 51),
      z = 0.34 * Math.sin(a) * meadowHash(i, 8, 52);
    const base = positions.length / 3;
    for (let k = 0; k < 3; k++) {
      const u = k / 2,
        width = (reeds ? 0.032 : 0.024) * (1 - u * 0.96),
        reach = bend * u * u;
      for (const side of [-1, 1]) {
        positions.push(
          x + Math.cos(a) * reach + side * width * Math.sin(a),
          h * u,
          z + Math.sin(a) * reach - side * width * Math.cos(a),
        );
        const tint = low.clone().lerp(tip, u * 0.86);
        colors.push(tint.r, tint.g, tint.b);
      }
    }
    indices.push(
      base,
      base + 2,
      base + 1,
      base + 1,
      base + 2,
      base + 3,
      base + 2,
      base + 4,
      base + 3,
      base + 3,
      base + 4,
      base + 5,
    );
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
function farlandBrush(v, b) {
  const grass = trailGeometry('grass_medium_01', 'far'),
    stem = trailFoliage('grass_medium_01', '.04', 0.3);
  const fern = trailGeometry('fern_02', 'near'),
    leaf = trailFoliage('fern_02', '.025', 0.32);
  const rock = new THREE.IcosahedronGeometry(1, 0);
  const mistle = new THREE.MeshLambertMaterial({ color: 0xad8e9f });
  const tussock = farlandTussock(false),
    reeds = farlandTussock(true);
  const green = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const fields = [
    [204, -412, 45, 36],
    [-98, -398, 32, 32],
    [30, -261, 36, 35],
    [-124, -665, 33, 30],
    [63, -790, 37, 34],
  ];
  for (let i = 0; i < 4000; i++) {
    const q = i % 7,
      u = meadowHash(i, 11, 91),
      w = meadowHash(i, 9, 94),
      a = meadowHash(i, 3, 11) * Math.PI * 2;
    const field = fields[q];
    let x, z;
    if (field) {
      x = field[0] + (u - 0.5) * 2 * field[2];
      z = field[1] + (w - 0.5) * 2 * field[3];
    } else {
      z = -255 - w * 573;
      x = farlandRiver(z) + (u > 0.5 ? 1 : -1) * (7 + Math.abs(Math.sin(a)) * 13);
    }
    if (
      farlandPath(x, z).d < 2.4 ||
      farlandDeck(x, z) != null ||
      marchSolids.some(([cx, cz, w, d]) => Math.abs(x - cx) < w + 0.25 && Math.abs(z - cz) < d + 0.25)
    )
      continue;
    const y = marchGround(x, z);
    if (y < 0.3 || y > 47) continue;
    const byWater = y < 2.7 && Math.abs(x - farlandRiver(z)) < 24;
    const tuft = byWater ? reeds : tussock,
      scale = 0.68 + meadowHash(i, 32, 19) * 0.74;
    b.add(tuft, green, x, y - 0.035, z, scale, scale, scale, a);
  }
  // Keep the grass dense on the shoulders of the road where the walker sees individual blades.
  for (const [n, seg] of farlandSegments.entries()) {
    const len = Math.sqrt(seg.len),
      nx = -seg.dz / len,
      nz = seg.dx / len;
    for (let i = 0; i < Math.ceil(len * 1.65); i++) {
      const t = meadowHash(n, i, 35),
        side = i % 2 ? 1 : -1,
        k = meadowHash(n, i, 36);
      const breadth = 3.45 + k * k * 16,
        x = seg.start[0] + t * seg.dx + side * breadth * nx,
        z = seg.start[1] + t * seg.dz + side * breadth * nz;
      if (z > -216 || farlandPath(x, z).d < 2.8 || farlandDeck(x, z) != null) continue;
      const y = marchGround(x, z);
      if (
        y < marchWater + 0.22 ||
        farlandPads.some(([cx, cz, h, rx, rz]) => Math.abs(cx - x) < rx && Math.abs(cz - z) < rz)
      )
        continue;
      const ang = t * 15.61,
        h = 0.67 + k * 1.29;
      const fernPatch = k > 0.9 && y < 20;
      b.add(fernPatch ? fern : grass, fernPatch ? leaf : stem, x, y - 0.03, z, h, h, h, ang);
      if (k > 0.951 && y > 22) {
        for (let j = 0; j < 4; j++)
          b.add(rock, mistle, x + 0.28 * Math.sin(j), y + 0.29, z + 0.32 * Math.cos(j), 0.12, 0.08, 0.1);
      }
      if (k < 0.035 && y > 19) {
        b.add(
          rock,
          'dark',
          x,
          y - 0.11,
          z,
          0.56 + t * 0.66,
          0.3 + k * 5,
          0.47 + t * 0.5,
          ang,
          0.13,
          ang * 0.2,
        );
      }
    }
  }
}

function buildFarlands(v, b) {
  farlandTerrain(v);
  const a = farlandBuildings(v, b);
  farlandBrush(v, b);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const c = canvas.getContext('2d'),
    glow = c.createRadialGradient(32, 32, 1, 32, 32, 31);
  glow.addColorStop(0, 'rgba(255,255,255,.72)');
  glow.addColorStop(0.32, 'rgba(255,255,255,.43)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = glow;
  c.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  const smoke = [...a.smoke, a.lantern].flatMap((source, k) =>
    Array.from({ length: 7 }, (_, i) => {
      const material = new THREE.SpriteMaterial({
        map: tex,
        color: 0xa4a29b,
        transparent: true,
        depthWrite: false,
      });
      const object = new THREE.Sprite(material);
      v.scene.add(object);
      return { object, source, beacon: k === a.smoke.length, phase: (i + 0.2 * k) / 7, seed: 11 * i + k };
    }),
  );
  const flare = new THREE.Sprite(
    new THREE.SpriteMaterial({
      color: 0xffcf7c,
      map: tex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  flare.position.fromArray(a.lantern);
  v.scene.add(flare);
  v.farlands = { ...a, smoke, flare };
}

function updateFarlands(v, t) {
  const f = v.farlands;
  if (!f) return;
  const p = game?.march || { x: 0, z: 0 };
  for (const flag of f.flags) {
    if (Math.hypot(p.x - flag.position.x, p.z - flag.position.z) > 130) continue;
    const pos = flag.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        w = x / 2.65;
      pos.setZ(
        i,
        w * (0.31 * Math.sin(t * 2.8 - x * 2.3) + 0.14 * Math.sin(t * 4.4 - x * 3.5 + pos.getY(i) * 2)),
      );
    }
    pos.needsUpdate = true;
  }
  const lit = game?.northernRoad?.lit === true;
  const smokeNear = Math.hypot(p.x + 111, p.z + 401) < 240,
    capeNear = lit && Math.hypot(p.x - 64, p.z + 800) < 260;
  for (const puff of f.smoke) {
    const o = puff.object;
    o.visible = puff.beacon ? capeNear : smokeNear;
    if (!o.visible) continue;
    const k = (t * 0.122 + puff.phase) % 1,
      [x, y, z] = puff.source;
    o.position.set(x + 2.6 * k * k + Math.sin(t * 0.72 + puff.seed) * k * 0.48, y + 5.8 * k, z + 1.5 * k * k);
    o.scale.setScalar(0.54 + 2.3 * k);
    o.material.opacity = 0.48 * Math.sin(k * Math.PI);
  }
  const pulse = 0.36 + 0.64 * Math.pow(Math.max(0, Math.cos(t * 0.78)), 8);
  const dusk = v.airUniforms.dim.value;
  f.flare.visible = lit;
  for (const [i, a] of f.braziers.entries()) {
    a.flame.visible = a.flank.visible = lit;
    if (!lit) continue;
    const wave = Math.sin(t * 9.2 + i * 2.7);
    a.flame.scale.set(0.22 + 0.02 * wave, 0.42 + 0.084 * wave, 0.22);
    a.flank.rotation.z = -0.13 + 0.1 * Math.sin(t * 5.7 + i);
    a.flank.scale.y = 0.82 + 0.16 * wave;
  }
  f.flare.material.opacity = (0.28 + 0.66 * dusk) * pulse;
  f.flare.scale.setScalar(2.7 + 4.3 * dusk + 2.4 * pulse);
  f.wax.emissiveIntensity = 0.73 + pulse * (1.4 + 1.8 * dusk);
}
