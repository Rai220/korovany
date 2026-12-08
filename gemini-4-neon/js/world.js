// 4-Zone World Generator: Neutral Human Zone, Emperor's Palace, Dense Elf Forest, Villain's Mountain Fort
window.World = (() => {
  const HALF_SIZE = 140;
  const TREE_LOD_DIST = 44; // Distance where 2D sprite trees transform into 3D trees!

  const ZONES = {
    neutral: {
      id: 'neutral',
      name: 'Зона людей (Нейтрал)',
      sky: [0.60, 0.75, 0.88],
      center: [-65, 65]
    },
    palace: {
      id: 'palace',
      name: 'Зона Императора (Дворец)',
      sky: [0.66, 0.78, 0.90],
      center: [65, 65]
    },
    elf: {
      id: 'elf',
      name: 'Зона эльфов (Густой лес)',
      sky: [0.46, 0.64, 0.56],
      center: [-65, -65]
    },
    villain: {
      id: 'villain',
      name: 'Зона Злого (Горы, старый форт)',
      sky: [0.34, 0.30, 0.36],
      center: [65, -65]
    }
  };

  function getZone(x, z) {
    if (x < 0 && z >= 0) return ZONES.neutral;
    if (x >= 0 && z >= 0) return ZONES.palace;
    if (x < 0 && z < 0) return ZONES.elf;
    return ZONES.villain;
  }

  function isRoad(x, z) {
    // Trade road loop connecting Neutral Village -> Palace -> Border Pass -> Neutral
    if (Math.abs(z - 55) < 4.5 && x > -95 && x < 72) return true;
    if (Math.abs(x - 10) < 4.5 && z > -65 && z < 60) return true;
    if (Math.abs(z + 10) < 4.0 && x > -75 && x < 70) return true;
    if (Math.abs(x + 65) < 4.0 && z > -55 && z < 60) return true;
    return false;
  }

  function getTerrainHeight(x, z) {
    // Gentle rolling hills across the world
    let h = Math.sin(x * 0.045) * Math.cos(z * 0.045) * 1.1;

    // Mountain elevation in Villain's Zone (NE: x > 0, z < 0)
    if (x > 5 && z < -5) {
      const mx = Math.min(1, (x - 5) / 45);
      const mz = Math.min(1, (-z - 5) / 45);
      const m = mx * mz;
      h += m * 6.5;
      // Extra jagged ridge near outer edges
      const edgeDist = Math.hypot(x - 65, z + 65);
      if (edgeDist > 26) {
        h += Math.min(8, (edgeDist - 26) * 0.22) * (0.65 + 0.35 * Math.sin(x * 0.15 + z * 0.12));
      } else {
        // Flatten fort plateau
        h = 6.2;
      }
    }

    // Flatten Emperor's Palace courtyard
    if (x > 35 && x < 98 && z > 35 && z < 98) {
      h = 0.4;
    }
    // Flatten Neutral Village square
    if (x > -90 && x < -40 && z > 40 && z < 90) {
      h = 0.2;
    }

    return h;
  }

  // Deterministic pseudo-random for consistent world generation
  function mulberry32(seed) {
    let a = seed;
    return () => {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function buildWorld(renderer) {
    const gl = renderer.gl;
    const { MeshBuilder } = renderer;

    // 1. Build Terrain Mesh
    const gridN = 84;
    const step = (HALF_SIZE * 2) / gridN;
    const mb = new MeshBuilder();

    function terrainColor(x, z, h) {
      if (isRoad(x, z)) return [0.56, 0.48, 0.35];
      const zone = getZone(x, z).id;
      if (zone === 'neutral') {
        return [0.32, 0.56 + (h * 0.03), 0.24];
      }
      if (zone === 'palace') {
        if (x > 40 && x < 92 && z > 40 && z < 92) return [0.72, 0.70, 0.64]; // Palace courtyard stone
        return [0.36, 0.58, 0.28];
      }
      if (zone === 'elf') {
        return [0.16, 0.38 + (h * 0.02), 0.15]; // Deep mossy forest floor
      }
      // Villain mountain zone
      if (h > 8.5) return [0.42, 0.40, 0.44];
      return [0.30, 0.27, 0.29];
    }

    for (let iz = 0; iz < gridN; iz++) {
      for (let ix = 0; ix < gridN; ix++) {
        const x0 = -HALF_SIZE + ix * step;
        const z0 = -HALF_SIZE + iz * step;
        const x1 = x0 + step;
        const z1 = z0 + step;
        const h00 = getTerrainHeight(x0, z0);
        const h10 = getTerrainHeight(x1, z0);
        const h11 = getTerrainHeight(x1, z1);
        const h01 = getTerrainHeight(x0, z1);
        const col = terrainColor((x0 + x1) * 0.5, (z0 + z1) * 0.5, (h00 + h11) * 0.5);
        mb.quad(
          [x0, h01, z1],
          [x1, h11, z1],
          [x1, h10, z0],
          [x0, h00, z0],
          col
        );
      }
    }
    const terrainMesh = mb.upload(gl);

    // 2. Static Architecture Mesh (Emperor's Palace & Villain's Mountain Old Fort) + Colliders
    const archMB = new MeshBuilder();
    const colliders = []; // { x, z, hx, hz }

    function addWall(cx, cz, sx, sy, sz, col) {
      const y = getTerrainHeight(cx, cz);
      archMB.box(cx, y + sy * 0.5, cz, sx, sy, sz, col);
      colliders.push({ x: cx, z: cz, hx: sx * 0.5 + 0.5, hz: sz * 0.5 + 0.5 });
    }

    function addTower(cx, cz, radius, height, col, roofCol) {
      const y = getTerrainHeight(cx, cz);
      archMB.cylinder(cx, y, cz, radius, radius * 0.92, height, 8, col);
      archMB.cone(cx, y + height, cz, radius * 1.25, height * 0.42, 8, roofCol);
      colliders.push({ x: cx, z: cz, hx: radius + 0.4, hz: radius + 0.4 });
    }

    // --- ZONE 2: EMPEROR'S PALACE (centered around 66, 66) ---
    const palaceStone = [0.82, 0.80, 0.74];
    const palaceGold = [0.88, 0.72, 0.25];
    const palaceRoof = [0.22, 0.36, 0.68];
    // Perimeter walls with west gate open
    addWall(66, 40, 52, 6, 2.6, palaceStone);   // North wall
    addWall(66, 92, 52, 6, 2.6, palaceStone);   // South wall
    addWall(92, 66, 2.6, 6, 52, palaceStone);   // East wall
    addWall(40, 48, 2.6, 6, 17, palaceStone);   // West wall north half
    addWall(40, 84, 2.6, 6, 17, palaceStone);   // West wall south half
    // Gate arch lintel (no collider so player can walk under)
    archMB.box(40, getTerrainHeight(40, 66) + 6.5, 66, 3.2, 2.2, 18, palaceGold);
    // 4 Corner Towers
    addTower(40, 40, 3.4, 11, palaceStone, palaceRoof);
    addTower(92, 40, 3.4, 11, palaceStone, palaceRoof);
    addTower(40, 92, 3.4, 11, palaceStone, palaceRoof);
    addTower(92, 92, 3.4, 11, palaceStone, palaceRoof);
    // Grand Palace Keep in the center-east
    addWall(74, 66, 18, 12, 22, [0.88, 0.85, 0.78]);
    archMB.cone(74, getTerrainHeight(74, 66) + 12, 66, 11, 7.5, 6, palaceGold);
    // Royal banners
    archMB.box(64, getTerrainHeight(64, 60) + 4.5, 60, 0.3, 9, 0.3, [0.5, 0.4, 0.2]);
    archMB.box(64, getTerrainHeight(64, 60) + 7.5, 60, 0.15, 2.8, 1.8, [0.18, 0.38, 0.80]);
    archMB.box(64, getTerrainHeight(64, 72) + 4.5, 72, 0.3, 9, 0.3, [0.5, 0.4, 0.2]);
    archMB.box(64, getTerrainHeight(64, 72) + 7.5, 72, 0.15, 2.8, 1.8, [0.18, 0.38, 0.80]);

    // --- ZONE 4: VILLAIN'S OLD MOUNTAIN FORT (centered around 65, -65) ---
    const fortStone = [0.28, 0.27, 0.31];
    const fortRoof = [0.46, 0.12, 0.14];
    addWall(65, -86, 42, 6.5, 2.8, fortStone);  // North wall
    addWall(86, -65, 2.8, 6.5, 42, fortStone);  // East wall
    addWall(44, -65, 2.8, 6.5, 42, fortStone);  // West wall
    addWall(52, -44, 15, 6.5, 2.8, fortStone);  // South wall west half
    addWall(78, -44, 15, 6.5, 2.8, fortStone);  // South wall east half (gate faces South!)
    // Fort corner towers (weathered old fort)
    addTower(44, -44, 3.2, 10.5, fortStone, fortRoof);
    addTower(86, -44, 3.2, 10.5, fortStone, fortRoof);
    addTower(44, -86, 3.2, 11.5, fortStone, fortRoof);
    addTower(86, -86, 3.2, 11.5, fortStone, fortRoof);
    // Dark Citadel Keep
    addWall(65, -72, 14, 10, 12, [0.22, 0.20, 0.25]);
    archMB.cone(65, getTerrainHeight(65, -72) + 10, -72, 9, 6.5, 4, fortRoof);
    // Crimson Villain banners
    archMB.box(58, getTerrainHeight(58, -55) + 4.5, -55, 0.3, 9, 0.3, [0.2, 0.2, 0.2]);
    archMB.box(58, getTerrainHeight(58, -55) + 7.5, -55, 1.8, 2.8, 0.15, [0.75, 0.12, 0.16]);
    archMB.box(72, getTerrainHeight(72, -55) + 4.5, -55, 0.3, 9, 0.3, [0.2, 0.2, 0.2]);
    archMB.box(72, getTerrainHeight(72, -55) + 7.5, -55, 1.8, 2.8, 0.15, [0.75, 0.12, 0.16]);

    const archMesh = archMB.upload(gl);

    // 3. Wooden Elf Huts ("домики деревяные") in Zone 3
    const elfHuts = [
      { x: -58, z: -56, rot: 0.3 },
      { x: -76, z: -60, rot: -0.5 },
      { x: -64, z: -78, rot: 0.9 },
      { x: -84, z: -80, rot: 0.1 },
      { x: -46, z: -72, rot: -0.9 },
      { x: -72, z: -42, rot: 0.6 },
      { x: -95, z: -50, rot: 1.2 }
    ];
    for (const h of elfHuts) {
      h.y = getTerrainHeight(h.x, h.z);
      colliders.push({ x: h.x, z: h.z, hx: 2.9, hz: 2.9 });
    }

    // 4. Human Neutral Village Houses (Zone 1: Tavern, Market, Healer, Prosthetics Workshop)
    const humanHouses = [
      { x: -75, z: 50, rot: 0.0, label: 'Лавка и Таверна' },
      { x: -55, z: 50, rot: 0.0, label: 'Лекарь и Протезы' },
      { x: -78, z: 74, rot: 3.14, label: 'Дом жителя' },
      { x: -54, z: 74, rot: 3.14, label: 'Склад корованов' },
      { x: -34, z: 62, rot: -1.57, label: 'Постоялый двор' }
    ];
    for (const h of humanHouses) {
      h.y = getTerrainHeight(h.x, h.z);
      colliders.push({ x: h.x, z: h.z, hx: 3.2, hz: 3.2 });
    }

    // 5. Dense Forest Trees (Zone 3 has a very dense forest + scattered trees in Neutral & Palace borders)
    const rng = mulberry32(133742);
    const trees = [];

    function isClearForTree(x, z) {
      if (isRoad(x, z)) return false;
      // Keep Palace & Fort interiors clear
      if (x > 34 && x < 98 && z > 34 && z < 98) return false;
      if (x > 38 && x < 92 && z < -38 && z > -92) return false;
      // Keep Neutral village square clear
      if (x > -88 && x < -42 && z > 42 && z < 84) return false;
      // Keep clear of elf huts & clearing center
      if (Math.hypot(x + 66, z + 64) < 8) return false;
      for (const h of elfHuts) {
        if (Math.hypot(x - h.x, z - h.z) < 7.5) return false;
      }
      for (const h of humanHouses) {
        if (Math.hypot(x - h.x, z - h.z) < 7.5) return false;
      }
      return true;
    }

    // Dense Wood Elf Forest (~230 trees!)
    for (let i = 0; i < 290; i++) {
      const x = -132 + rng() * 126;
      const z = -132 + rng() * 126;
      if (!isClearForTree(x, z)) continue;
      const scale = 0.85 + rng() * 0.65;
      trees.push({ x, y: getTerrainHeight(x, z), z, scale, rot: rng() * Math.PI * 2 });
    }

    // Scattered trees in Neutral & Palace outskirts
    for (let i = 0; i < 95; i++) {
      const x = -130 + rng() * 260;
      const z = 4 + rng() * 126;
      if (!isClearForTree(x, z)) continue;
      const scale = 0.8 + rng() * 0.55;
      trees.push({ x, y: getTerrainHeight(x, z), z, scale, rot: rng() * Math.PI * 2 });
    }

    // Mountain rocks in Villain's Zone
    const rocks = [];
    for (let i = 0; i < 70; i++) {
      const x = 6 + rng() * 124;
      const z = -130 + rng() * 124;
      if (x > 40 && x < 90 && z < -40 && z > -90) continue;
      if (isRoad(x, z)) continue;
      rocks.push({
        x, y: getTerrainHeight(x, z), z,
        sx: 1.2 + rng() * 2.4,
        sy: 1.0 + rng() * 2.8,
        sz: 1.2 + rng() * 2.4,
        rot: rng() * Math.PI * 2
      });
    }

    // Caravan trade route waypoints (loops around Neutral -> Palace -> Crossroads -> Elf border)
    const caravanRoutes = [
      [
        { x: -65, z: 55 },
        { x: 10, z: 55 },
        { x: 35, z: 55 },
        { x: 10, z: 55 },
        { x: 10, z: -10 },
        { x: -65, z: -10 },
        { x: -65, z: 55 }
      ],
      [
        { x: 35, z: 55 },
        { x: 10, z: 55 },
        { x: 10, z: -10 },
        { x: -65, z: -10 },
        { x: -65, z: 55 },
        { x: 10, z: 55 }
      ]
    ];

    return {
      HALF_SIZE,
      TREE_LOD_DIST,
      ZONES,
      getZone,
      getTerrainHeight,
      terrainMesh,
      archMesh,
      elfHuts,
      humanHouses,
      trees,
      rocks,
      colliders,
      caravanRoutes
    };
  }

  return {
    HALF_SIZE,
    TREE_LOD_DIST,
    ZONES,
    getZone,
    getTerrainHeight,
    buildWorld
  };
})();
