'use strict';

function northernHarborBoat() {
  const boat = new THREE.Group();
  const hull = new THREE.MeshStandardMaterial({ color: 0x4b372a, roughness: 0.79, side: THREE.DoubleSide });
  const boards = new THREE.MeshStandardMaterial({ color: 0x9b7047, roughness: 0.85 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x413b37, metalness: 0.67, roughness: 0.53 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.031, 6, 14), iron);
  ring.position.set(0, 0.53, 3.05);
  boat.add(ring);
  const sections = [
    [-3.18, 0.07, 0.6],
    [-2.62, 0.67, 0.5],
    [-1.5, 1, 0.42],
    [0, 1.1, 0.4],
    [1.58, 0.94, 0.45],
    [2.62, 0.57, 0.6],
    [3.22, 0.035, 0.82],
  ];
  const sides = [],
    faces = [];
  for (const [z, w, y] of sections) {
    sides.push(
      [-w, y, z],
      [-w * 0.8, -0.06, z],
      [-w * 0.24, -0.34, z],
      [w * 0.24, -0.34, z],
      [w * 0.8, -0.06, z],
      [w, y, z],
    );
  }
  for (let i = 1; i < sections.length; i++)
    for (let j = 0; j < 5; j++) {
      const a = (i - 1) * 6 + j,
        b = a + 6;
      faces.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(sides.flat(), 3));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  boat.add(new THREE.Mesh(geo, hull));
  const beam = (a, b, r, mat) => {
    const delta = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, delta.length(), 7), mat);
    mesh.position.set(...a).addScaledVector(delta, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
    boat.add(mesh);
  };
  for (let i = 1; i < sections.length; i++) {
    for (const side of [-1, 1]) {
      const a = sections[i - 1],
        b = sections[i];
      beam([side * a[1], a[2], a[0]], [side * b[1], b[2], b[0]], 0.052, boards);
      beam([side * 0.85 * a[1], 0.04, a[0]], [side * 0.85 * b[1], 0.04, b[0]], 0.026, boards);
    }
  }
  for (const z of [-1.6, -0.42, 0.84, 1.8]) {
    const width = 2.01 - 0.13 * Math.abs(z);
    const plank = new THREE.Mesh(new THREE.BoxGeometry(width, 0.09, 0.32), boards);
    plank.position.set(0, 0.235, z);
    boat.add(plank);
  }
  boat.rotation.y = 0.21;
  return boat;
}
function createNorthernProps(view) {
  const objects = new THREE.Group();
  const boat = northernHarborBoat();
  objects.add(boat);
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.14, 7.8, 9),
    new THREE.MeshStandardMaterial({ color: 0x554537, roughness: 0.83 }),
  );
  mast.position.set(24, marchFloor(24, -251) + 3.9, -251);
  objects.add(mast);
  const positions = [],
    triangles = [];
  for (let i = 0; i <= 10; i++) {
    const u = i / 10;
    positions.push(u * 2.5, 0, 0, u * 2.5, -1.28 * (1 - 0.24 * u), 0);
    if (i) {
      const a = 2 * i;
      triangles.push(a - 2, a - 1, a, a, a - 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  const cloth = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ color: 0xb13424, roughness: 0.96, side: THREE.DoubleSide }),
  );
  cloth.frustumCulled = false;
  cloth.position.copy(mast.position);
  cloth.position.y += 3.55;
  objects.add(cloth);
  view.scene.add(objects);
  return { boat, cloth, people: new Map() };
}
function drawFrontierPeople(realm, state, t) {
  const view = realm.marchView,
    m = state.march;
  if (!m || !view) return;
  drawNorthernHands(view, state, t);
  if (m.z > -165 && !view.northStory) return;
  const seen = (view.northStory ||= createNorthernProps(view));
  const n = state.northernRoad;
  const afloat = !!n?.sealed;
  const atFord = afloat && n.mooring === 'ford';
  const berth = atFord ? [25, -537] : afloat ? [-156.5, -665.5] : [-143.3, -665.5];
  seen.boat.position.set(
    berth[0],
    afloat ? marchWater + 0.12 + Math.sin(t * 1.4) * 0.048 : marchGround(...berth) + 0.2,
    berth[1],
  );
  seen.boat.rotation.z = afloat ? 0.035 * Math.sin(t * 1.07) : -0.34;
  seen.boat.visible = Math.hypot(m.x - berth[0], m.z - berth[1]) < 185;
  const flag = seen.cloth;
  flag.visible = n?.riderEnd === 'post' && Math.hypot(m.x - 24, m.z + 251) < 170;
  if (flag.visible) {
    const attr = flag.geometry.attributes.position;
    for (let i = 0; i < attr.count; i++) {
      const u = (i >> 1) / 10;
      attr.setZ(i, Math.sin(7 * u - 3 * t) * 0.29 * u + Math.sin(13 * u - 4.6 * t) * 0.06 * u);
    }
    attr.needsUpdate = true;
  }
  function place(speaker, x, z, pose, angle, rate = 1) {
    let actor = seen.people.get(speaker);
    const visible = Math.hypot(m.x - x, m.z - z) < 75;
    if (!visible && !actor) return;
    if (!actor) {
      actor = appearance(...northCast[speaker], true);
      actor.userData.voiceNames = [speaker];
      view.scene.add(actor);
      seen.people.set(speaker, actor);
    }
    actor.visible = visible;
    if (!visible) return;
    const facePlayer = pose === 'idle' && Math.hypot(m.x - x, m.z - z) < 5.8;
    actor.rotation.y = facePlayer ? Math.atan2(m.x - x, m.z - z) : angle;
    actor.position.set(x, marchFloor(x, z), z);
    poseCharacter(actor, pose, t + (speaker.length % 4) * 0.09, rate);
  }
  const p = farlandSites;
  place('Заставщик Нестор', p.post.x - 1, p.post.z - 0.5, 'idle', 0.3);
  place('Смолокур Клим', p.kiln.x + 1.15, p.kiln.z - 0.36, 'idle', -0.8);
  place('Лодочница Мила', p.haven.x - 0.92, p.haven.z - 0.64, 'idle', 0.62);
  const rider = 'Табунщица Варя';
  if (n?.guide) {
    const f = n.guide;
    place(
      rider,
      f.x,
      f.z,
      (f.speed || 0) > 0.12 ? 'walk' : 'idle',
      f.yaw,
      Math.min(1.55, Math.max(0.8, (f.speed || 0) / 2.7)),
    );
  } else if (n?.riderEnd) {
    const s = p[n.riderEnd];
    place(rider, s.x + 1.85, s.z + 0.77, 'idle', -1.1);
  } else if (n?.rider === 'ford') {
    place(rider, p.ford.x + 1.3, p.ford.z + 1, 'sit', -1.5);
  } else if (seen.people.has(rider)) seen.people.get(rider).visible = false;
}
