'use strict';

function relayReserve(x, z) {
  return x > -23 && x < -2.5 && z > -61.5 && z < -51.1;
}
function relayPaint(kind) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = kind === 'ledger' ? 320 : 192;
  const q = c.getContext('2d');
  const paper = kind === 'ledger';
  q.fillStyle = paper ? '#bda67b' : '#3e4540';
  q.fillRect(0, 0, c.width, c.height);
  let seed = 98351;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 5200; i++) {
    q.fillStyle = rand() > 0.5 ? 'rgba(59,42,29,.10)' : 'rgba(222,210,172,.10)';
    q.fillRect(rand() * 512, rand() * c.height, 1 + rand() * (paper ? 3 : 22), 1);
  }
  q.strokeStyle = paper ? '#6b5340' : '#c1a16b';
  q.lineWidth = 2;
  q.strokeRect(11, 10, 490, c.height - 20);
  q.strokeRect(16, 15, 480, c.height - 30);
  q.textAlign = 'center';
  q.fillStyle = paper ? '#504231' : '#e7d6ac';
  if (paper) {
    q.font = 'italic 32px Georgia';
    q.fillText('Весовая книга', 256, 50);
    q.textAlign = 'left';
    q.font = '19px Georgia';
    const rows = [
      '12 пудов. Лён. Стан у реки.',
      '24 кг соли. Нижний брод.',
      '24 кг соли. Нижний брод.',
      'Воск к учёту. В.',
    ];
    rows.forEach((v, i) => {
      const y = 98 + i * 49;
      q.fillText(v, 32, y, 399);
      q.beginPath();
      q.moveTo(27, y + 8);
      q.lineTo(477, y + 8);
      q.stroke();
    });
    for (const [i, y] of [144, 193].entries()) {
      q.fillStyle = '#702f25';
      q.beginPath();
      q.arc(447, y - 4, 16, 0, Math.PI * 2);
      q.fill();
      q.strokeStyle = '#b27152';
      q.beginPath();
      q.arc(447, y - 4, 11, 0.4, 6.1);
      q.stroke();
      if (!i) {
        q.fillStyle = '#bda67b';
        q.fillRect(450, y - 22, 9, 8);
      }
    }
  } else {
    q.font = 'bold 63px Georgia';
    q.fillText('СОЛЯНОЙ ДВОР', 256, 111, 455);
    q.font = '23px Georgia';
    q.fillText('ПОВЕРЕННЫЕ ВЕСЫ', 256, 150);
    q.beginPath();
    q.moveTo(193, 44);
    q.lineTo(318, 44);
    q.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, side: THREE.DoubleSide });
}
function buildRelayYard(realm) {
  // Leave the road-facing posts clear of the southern escort lane and the wagon turning radius.
  const x0 = -12.25,
    z0 = -57.15;
  const base = ground(x0, z0),
    root = new THREE.Group(),
    solids = new Map();
  root.name = 'Соляной двор';
  root.position.set(x0, base, z0);
  const wood = new THREE.MeshStandardMaterial({ map: texture('wood'), color: 0xb39b79, roughness: 0.91 });
  const tar = new THREE.MeshStandardMaterial({ map: texture('wood'), color: 0x665e4b, roughness: 0.83 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x555955, roughness: 0.67, metalness: 0.52 });
  const canvas = new THREE.MeshStandardMaterial({
    map: texture('linen'),
    color: 0xe1c9a5,
    roughness: 1,
    side: THREE.DoubleSide,
  });
  const oxblood = canvas.clone();
  oxblood.color.setHex(0x874b36);
  const scratch = new THREE.Object3D(),
    up = new THREE.Vector3(0, 1, 0),
    box = new THREE.BoxGeometry();
  function board(mat, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    scratch.position.set(x, y, z);
    scratch.rotation.set(rx, ry, rz);
    scratch.scale.set(w, h, d);
    scratch.updateMatrix();
    if (!solids.has(mat)) solids.set(mat, []);
    solids.get(mat).push(scratch.matrix.clone());
  }
  function beam(mat, x, y, z, x1, y1, z1, w, d) {
    const dir = new THREE.Vector3(x1 - x, y1 - y, z1 - z);
    scratch.position.set((x + x1) / 2, (y + y1) / 2, (z + z1) / 2);
    scratch.scale.set(w, dir.length(), d);
    scratch.quaternion.setFromUnitVectors(up, dir.normalize());
    scratch.updateMatrix();
    if (!solids.has(mat)) solids.set(mat, []);
    solids.get(mat).push(scratch.matrix.clone());
  }
  for (const x of [-7.15, 7.15])
    for (const z of [-3.35, 3.3]) {
      const bed = ground(x0 + x, z0 + z) - base;
      board(tar, x, (3.45 + bed) / 2, z, 0.195, 3.45 - bed, 0.195);
      board(iron, x, 0.5 + bed, z, 0.207, 0.066, 0.207);
      board(iron, x, 3.07, z, 0.207, 0.048, 0.207);
      beam(wood, x, 2.32, z, x - Math.sign(x) * 1.11, 3.37, z, 0.125, 0.13);
      beam(wood, x, 2.51, z, x, 3.33, z - Math.sign(z) * 0.85, 0.095, 0.115);
      realm.bound(x0 + x, z0 + z, 0.21, 0.21);
    }
  board(wood, 0, 3.33, -3.35, 14.75, 0.22, 0.16);
  board(wood, 0, 3.33, 3.3, 14.75, 0.22, 0.16);
  for (const x of [-7.15, -4.77, -2.38, 0, 2.38, 4.77, 7.15]) {
    beam(wood, x, 3.38, -3.55, x, 4.57, -0.13, 0.105, 0.135);
    beam(wood, x, 4.57, -0.13, x, 3.38, 3.48, 0.105, 0.135);
  }
  board(wood, 0, 4.51, -0.13, 14.85, 0.15, 0.14);
  // Each pole bay has a separate stitched width. Gravity pulls the cloth between the ridge and eaves.
  const pos = [],
    uv = [],
    idx = [],
    materials = [];
  for (let bay = 0; bay < 12; bay++)
    for (const side of [-1, 1]) {
      const start = pos.length / 3;
      for (let v = 0; v <= 8; v++)
        for (let u = 0; u <= 5; u++) {
          const f = u / 5,
            g = v / 8,
            x = -7.52 + (bay + f) * (15.04 / 12);
          const along = Math.sin(Math.PI * g),
            hem = Math.sin(Math.PI * f);
          pos.push(
            x,
            4.6 - 1.22 * g - 0.3 * along - 0.112 * hem * g - 0.055 * hem * along,
            -0.13 + side * g * 3.92,
          );
          uv.push((bay + f) * 0.62, g * 2.1);
        }
      const offset = idx.length;
      for (let v = 0; v < 8; v++)
        for (let u = 0; u < 5; u++) {
          const a = start + v * 6 + u;
          idx.push(a, a + 1, a + 7, a, a + 7, a + 6);
        }
      materials.push([offset, idx.length - offset, bay === 1 || bay === 10 ? 1 : 0]);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  // Combine all ordinary canvas triangles and all painted border triangles into two draw calls.
  const tri = [];
  for (const mat of [0, 1]) {
    const off = tri.length;
    for (const [i, n, k] of materials) if (k === mat) tri.push(...idx.slice(i, i + n));
    geo.addGroup(off, tri.length - off, mat);
  }
  geo.setIndex(tri);
  geo.computeVertexNormals();
  const cloth = new THREE.Mesh(geo, [canvas, oxblood]);
  cloth.castShadow = cloth.receiveShadow = true;
  root.add(cloth);
  // The ledger rests on a sloped oak writing board. Two physical wax seals match the evidence in the book.
  const tx = relayDesk.x - x0,
    tz = relayDesk.z - z0,
    ty = ground(relayDesk.x, relayDesk.z) - base;
  board(wood, tx, 0.86 + ty, tz, 1.54, 0.1, 1);
  board(tar, tx, 0.74 + ty, tz, 1.45, 0.2, 0.84);
  for (const x of [-0.6, 0.6])
    for (const z of [-0.33, 0.33]) board(wood, tx + x, 0.39 + ty, tz + z, 0.11, 0.78, 0.11);
  realm.bound(relayDesk.x, relayDesk.z, 1.55, 1.0);
  board(tar, tx, 0.944 + ty, tz, 0.91, 0.058, 0.59, 0.14);
  const ledger = new THREE.Mesh(new THREE.PlaneGeometry(0.856, 0.539), relayPaint('ledger'));
  ledger.position.set(tx, 0.981 + ty, tz);
  ledger.rotation.x = -Math.PI / 2 + 0.14;
  root.add(ledger);
  board(iron, tx + 0.56, 0.99 + ty, tz - 0.14, 0.1, 0.17, 0.11);
  beam(wood, tx + 0.55, 1.01 + ty, tz - 0.14, tx + 0.73, 1.36 + ty, tz - 0.11, 0.019, 0.019);
  // A hand-lettered shingle hangs over the road-facing edge, clear of the cargo deck and people's heads.
  const sx = -4.63,
    sz = 3.42;
  for (const dx of [-1.04, 1.04]) board(iron, sx + dx, 2.94, sz, 0.018, 0.65, 0.018);
  board(tar, sx, 2.45, sz, 2.7, 0.87, 0.095);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.57, 0.77), relayPaint('sign'));
  sign.position.set(sx, 2.45, sz + 0.052);
  root.add(sign);
  for (const [mat, items] of solids) {
    const batch = new THREE.InstancedMesh(box, mat, items.length);
    items.forEach((m, i) => batch.setMatrixAt(i, m));
    batch.castShadow = batch.receiveShadow = true;
    root.add(batch);
  }
  realm.scene.add(root);
  realm.relayYard = root;
}

// Equipment remains where the defeated watch surrendered, even after the men leave their posts.
function drawRelayBlades(realm, g) {
  const yard = realm.relayYard;
  if (!yard) return;
  yard.userData.discards ||= new Map();
  for (const id of ['bailiff', 'watch']) {
    const a = g.relay?.staffed ? relayPerson(id) : null;
    const drop = a?.laidDown;
    let sword = yard.userData.discards.get(id);
    if (!drop) {
      if (sword) sword.visible = false;
      continue;
    }
    if (!sword) {
      sword = new THREE.Group();
      const blade = new THREE.Mesh(
        new THREE.OctahedronGeometry(1),
        new THREE.MeshStandardMaterial({ color: 0xa9b4b2, metalness: 0.74, roughness: 0.3 }),
      );
      blade.scale.set(0.037, 0.013, 0.47);
      blade.position.z = 0.4;
      sword.add(blade);
      const guard = new THREE.Mesh(
        new THREE.BoxGeometry(0.19, 0.025, 0.041),
        new THREE.MeshStandardMaterial({ color: 0x746546, metalness: 0.68, roughness: 0.52 }),
      );
      sword.add(guard);
      const grip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.023, 0.025, 0.19, 9),
        new THREE.MeshStandardMaterial({ map: texture('wood'), color: 0x594330, roughness: 0.81 }),
      );
      grip.rotation.x = Math.PI / 2;
      grip.position.z = -0.1;
      sword.add(grip);
      sword.traverse((c) => {
        if (c.isMesh) {
          c.castShadow = c.receiveShadow = true;
        }
      });
      yard.add(sword);
      yard.userData.discards.set(id, sword);
    }
    sword.visible = true;
    sword.position.set(
      wrapped(drop.x + 12.25),
      walkingSurface(drop.x, drop.z) - ground(-12.25, -56.25) + 0.045,
      wrapped(drop.z + 56.25),
    );
    sword.rotation.y = drop.angle;
  }
}

let relayParcelKit;
function dressRelayRunner(actor) {
  if (!relayParcelKit) {
    const cloth = new THREE.MeshStandardMaterial({ map: texture('linen'), color: 0x9e8c64, roughness: 0.98 });
    const tie = new THREE.MeshStandardMaterial({ color: 0x514b38, roughness: 1 });
    const shape = new THREE.SphereGeometry(1, 12, 10);
    const pos = shape.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const waist = y > 0.48 ? 1 - 0.46 * Math.exp(-Math.pow((y - 0.73) * 6, 2)) : 1;
      const fold = 1 + 0.044 * Math.sin(Math.atan2(pos.getZ(i), pos.getX(i)) * 7 + 0.6 * y);
      pos.setXYZ(i, pos.getX(i) * waist * fold, y, pos.getZ(i) * waist * fold);
    }
    shape.computeVertexNormals();
    relayParcelKit = { shape, cloth, tie, cord: new THREE.TorusGeometry(0.071, 0.007, 6, 16) };
  }
  const { shape, cloth, tie, cord } = relayParcelKit;
  const bundle = new THREE.Group();
  const bag = new THREE.Mesh(shape, cloth);
  bag.scale.set(0.155, 0.205, 0.127);
  bag.castShadow = true;
  bundle.add(bag);
  const knot = new THREE.Mesh(cord, tie);
  knot.rotation.x = Math.PI / 2;
  knot.position.y = 0.149;
  bundle.add(knot);
  bundle.position.set(-0.13, 1.03, -0.147);
  bundle.rotation.z = -0.16;
  actor.add(bundle);
  actor.updateMatrixWorld(true);
  const anchor = actor.userData.skeleton.getBoneByName('spine_01');
  if (anchor) anchor.attach(bundle);
  bundle.visible = false;
  actor.userData.fordParcel = bundle;
}
