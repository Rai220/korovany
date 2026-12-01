'use strict';

// The river stage owns its meshes and render target. Textures, costume geometry and animations are shared
// with the campaign, so a journey can be entered and left without replacing its WebGL context.
class FloodScene {
  constructor(world, game) {
    this.renderer = world.renderer;
    this.game = game;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x9eaaa9, 0.0056);
    this.scene.background = this.scene.fog.color;
    this.camera = new THREE.PerspectiveCamera(61, 1, 0.12, 460);
    this.mirror = new THREE.PerspectiveCamera();
    this.aim = new THREE.Vector3();
    this.size = new THREE.Vector2();
    this.frameTime = -10;
    this.rows = new Map();
    this.materials = new Set();
    this.geometries = new Set();
    this.people = [];
    this.paddles = [];
    this.passengers = new Map();
    this.landing = new Map();
    this.wakeTrail = [];
    this.stateCopied = false;
    this.driftwood = [];
    this.seed = 0x39b17;
    this.boxGeo = this.own(new THREE.BoxGeometry(1, 1, 1));
    this.poleGeo = this.own(new THREE.CylinderGeometry(1, 1.06, 1, 8));
    this.setupMaterials();
    this.makeDaylight();
    this.makeGround();
    this.makeTrees();
    this.makeWillows();
    this.makeParish();
    this.makeOutcrops();
    for (const site of FloodSim.sites) this.buildSite(site);
    this.makeHazards();
    this.flush(this.scene);
    this.makeSkiff();
    this.makeWater();
    this.makeRain();
  }

  random() {
    this.seed = (1664525 * this.seed + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  own(geometry) {
    this.geometries.add(geometry);
    return geometry;
  }

  material(material) {
    this.materials.add(material);
    return material;
  }

  setupMaterials() {
    const surface = (color, map, roughness, props = {}) =>
      this.material(
        new THREE.MeshStandardMaterial({ color, map: map ? texture(map) : null, roughness, ...props }),
      );
    this.m = {
      timber: surface(0xaf9581, 'wood', 0.72),
      pitch: surface(0x65544a, 'wood', 0.58),
      oak: surface(0xd9b88d, 'wood', 0.66),
      red: surface(0x986059, 'wood', 0.66),
      chalk: surface(0xc4b9a8, 'lime', 0.85),
      stone: surface(0xadaca2, 'stone', 0.77),
      roof: surface(0x82939a, 'slate', 0.59),
      thatch: surface(0xbbaa85, 'thatch', 0.81),
      iron: surface(0x3e4648, null, 0.48, { metalness: 0.51 }),
      copper: surface(0x7e715b, null, 0.62, { metalness: 0.25 }),
      brass: surface(0x625340, null, 0.72, { metalness: 0.15 }),
      linen: surface(0xc7b298, 'linen', 0.87, { side: THREE.DoubleSide }),
      flag: surface(0xa34835, 'linen', 0.81, { side: THREE.DoubleSide }),
      teal: surface(0x3b5f60, 'linen', 0.73, { side: THREE.DoubleSide }),
      lamp: this.material(new THREE.MeshBasicMaterial({ color: 0xffb565 })),
    };
    this.sunDirection = new THREE.Vector3(-0.53, 0.38, -0.755).normalize();
    this.glowMap = new THREE.CanvasTexture(
      (() => {
        const c = document.createElement('canvas');
        c.width = c.height = 64;
        const ctx = c.getContext('2d'),
          g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
        g.addColorStop(0, 'rgba(255,226,161,.83)');
        g.addColorStop(0.18, 'rgba(253,175,91,.41)');
        g.addColorStop(0.51, 'rgba(250,131,62,.14)');
        g.addColorStop(1, 'rgba(251,139,75,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 64, 64);
        return c;
      })(),
    );
    this.glowMat = this.material(
      new THREE.SpriteMaterial({
        map: this.glowMap,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
  }

  makeDaylight() {
    const proxy = { scene: this.scene };
    const material = this.material(createCountrySky(proxy, true));
    this.air = proxy.airUniforms;
    this.air.sunny.value.copy(this.sunDirection);
    this.air.lightDirection.value.copy(this.sunDirection);
    this.air.keyTint.value.set(0xffdda9);
    this.air.moon.value.set(0.49, -0.48, 0.71);
    this.air.daylight.value = 0.93;
    this.air.twilight.value = 0.6;
    this.air.wet.value = 0.4;
    this.sky = new THREE.Mesh(this.own(new THREE.SphereGeometry(310, 48, 22)), material);
    this.sky.renderOrder = -100;
    this.scene.add(this.sky);
    const key = new THREE.DirectionalLight(0xffe3b9, 2.15);
    key.position.copy(this.sunDirection).multiplyScalar(100);
    this.scene.add(key, new THREE.HemisphereLight(0xedf1fb, 0x93846a, 1.72));
  }

  // Positive distances measure dry ground. The visible water line follows the collision banks.
  shore(x, z) {
    const b = FloodSim.banks(z);
    let d = Math.max(b.left - x, x - b.right, z - FloodSim.bounds.maxZ, FloodSim.bounds.minZ - z);
    if (b.islandLeft != null && b.islandRight != null)
      d = Math.max(d, Math.min(x - b.islandLeft, b.islandRight - x));
    return d;
  }

  altitude(x, z) {
    const d = this.shore(x, z);
    if (d < 0) return Math.max(-4.1, d * 0.58) - 0.045;
    const undulate = Math.sin(z * 0.092 + x * 0.063) * 0.52 + Math.sin(z * 0.19 - x * 0.13) * 0.21;
    const high = Math.max(0, Math.abs(x) - 37);
    const outcrop = Math.abs(Math.sin(x * 0.045 + z * 0.033) + 0.46 * Math.cos(z * 0.091 - x * 0.038));
    const head = Math.max(0, Math.abs(z) - 90);
    const crags =
      (Math.abs(Math.sin(x * 0.082 + z * 0.043 + 0.38 * Math.sin(z * 0.11))) * 2.1 +
        Math.abs(Math.sin(z * 0.073 - x * 0.087)) * 1.4 +
        Math.sin(x * 0.34 + z * 0.18) * 0.48) *
      THREE.MathUtils.smoothstep(d, 5, 17);
    return (
      d * (0.16 + Math.min(0.072, d * 0.012)) +
      undulate * Math.min(1, d * 0.23) +
      crags +
      Math.min(15, high * 0.29) * outcrop +
      head * (0.22 + 0.24 * Math.sin(x * 0.073 + z * 0.046))
    );
  }

  makeGround() {
    const edgeX = 115,
      edgeZ = 145,
      nx = 150,
      nz = 184;
    const positions = [],
      uv = [],
      colors = [],
      index = [];
    const mud = new THREE.Color(0x847c66),
      grass = new THREE.Color(0x738362),
      ridge = new THREE.Color(0x878b7e);
    for (let j = 0; j <= nz; j++)
      for (let i = 0; i <= nx; i++) {
        const x = ((2 * i) / nx - 1) * edgeX,
          z = ((2 * j) / nz - 1) * edgeZ;
        const y = this.altitude(x, z),
          d = this.shore(x, z);
        const mix = THREE.MathUtils.smoothstep(d, 0.1, 3.1);
        const directionalFurrow = 0.045 * Math.sin(x * 0.93 + z * 0.28) * Math.min(1, Math.max(0, d * 0.5));
        positions.push(x, y + directionalFurrow, z);
        uv.push(x * 0.3, z * 0.3);
        const tint = mud
          .clone()
          .lerp(grass, mix)
          .lerp(ridge, THREE.MathUtils.smoothstep(y, 9, 30));
        tint.multiplyScalar(
          0.94 + 0.06 * Math.sin(z * 0.27 + x * 0.32) + 0.035 * Math.sin(x * 0.71 - z * 0.49),
        );
        colors.push(tint.r, tint.g, tint.b);
        if (i < nx && j < nz) {
          const a = j * (nx + 1) + i;
          index.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
        }
      }
    const g = this.own(geometry(positions, uv, index));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const mat = this.material(
      new THREE.MeshStandardMaterial({ map: texture('scree'), vertexColors: true, roughness: 0.84 }),
    );
    this.scene.add(new THREE.Mesh(g, mat));
  }

  // Static village members, trunks and shrubs sharing a material are drawn together.
  place(geo, mat, p, s = [1, 1, 1], e = [0, 0, 0]) {
    let entries = this.rows.get(geo);
    if (!entries) this.rows.set(geo, (entries = new Map()));
    let rows = entries.get(mat);
    if (!rows) entries.set(mat, (rows = []));
    const o = new THREE.Object3D();
    o.position.set(...p);
    o.scale.set(...s);
    if (e.isQuaternion) o.quaternion.copy(e);
    else o.rotation.set(...e);
    o.updateMatrix();
    if (this.local) o.matrix.premultiply(this.local);
    rows.push(o.matrix);
  }

  flush(group) {
    for (const [geo, entries] of this.rows)
      for (const [mat, rows] of entries) {
        const mesh = new THREE.InstancedMesh(geo, mat, rows.length);
        for (let i = 0; i < rows.length; i++) mesh.setMatrixAt(i, rows[i]);
        group.add(mesh);
      }
    this.rows.clear();
  }

  makeWillows() {
    const m = this.m;
    const maps = {};
    for (const key of ['tree', 'spray']) {
      maps[key] = new THREE.TextureLoader().load(floodWillowMaps[key]);
      maps[key].colorSpace = THREE.SRGBColorSpace;
      maps[key].anisotropy = 4;
    }
    this.willowTextures = Object.values(maps);
    const green = (mat) =>
      this.material(
        new THREE.MeshLambertMaterial({
          map: mat,
          emissiveMap: mat,
          emissive: 0xd1ddc1,
          emissiveIntensity: 0.28,
          side: THREE.DoubleSide,
          alphaTest: 0.22,
          color: 0xe0e6d0,
        }),
      );
    const canopy = green(maps.tree),
      cluster = green(maps.spray);
    // A shallow curve gives light and silhouette to the photographed outer curtain as the boat turns.
    const portrait = [],
      uv = [],
      tri = [];
    for (let j = 0; j <= 5; j++)
      for (let i = 0; i <= 6; i++) {
        const u = i / 6,
          v = j / 5;
        portrait.push(u - 0.5, v, (0.1 + 0.09 * v) * Math.cos((u - 0.5) * Math.PI));
        uv.push(u, v);
        if (i < 6 && j < 5) {
          const a = j * 7 + i;
          tri.push(a, a + 1, a + 7, a + 1, a + 8, a + 7);
        }
      }
    const plate = this.own(geometry(portrait, uv, tri));
    const p = [],
      v = [],
      ix = [];
    for (let j = 0; j <= 5; j++)
      for (let i = 0; i <= 3; i++) {
        const u = i / 3,
          h = j / 5;
        p.push(
          (u - 0.5) * (0.62 + 0.38 * Math.sin(Math.PI * h)) + 0.09 * h,
          h,
          (1 - h) * (0.21 + 0.16 * Math.sin(u * Math.PI)),
        );
        v.push(u, h);
        if (i < 3 && j < 5) {
          const a = j * 4 + i;
          ix.push(a, a + 1, a + 4, a + 1, a + 5, a + 4);
        }
      }
    const spray = this.own(geometry(p, v, ix));
    const willowWood = this.material(projectedMaterial('bark', 0x9d8f77, 0.7));
    const points = [];
    for (let z = -73, j = 0; z < 79; z += 8.7, j++) {
      const b = FloodSim.banks(z);
      for (const side of [-1, 1]) {
        const bank = side < 0 ? b.left : b.right;
        if ((j % 4 === 1 && side < 0) || (j % 4 === 2 && side > 0)) continue;
        points.push([
          bank + side * (1.1 + this.random() * 1.1),
          z + 1.3 * Math.sin(j * 3 + side),
          6.4 + this.random() * 3.6,
        ]);
      }
      if (b.islandLeft != null && b.islandRight - b.islandLeft > 7 && j % 3 === 1)
        points.push([b.islandLeft + 1.4, z, 5.6 + this.random() * 1.8]);
    }
    for (let i = 0; i < 160; i++) {
      const x = (this.random() - 0.5) * 170,
        z = (this.random() - 0.5) * 208,
        d = this.shore(x, z);
      if (d > 4 && d < 24) points.push([x, z, 5.1 + this.random() * 5.3]);
    }
    for (const [x, z, h] of points) {
      if (
        FloodSim.sites.some((s) => Math.hypot(s.buildX - x, s.buildZ - z) < 9) ||
        Math.hypot(x + 1, z - 21) < 6.6
      )
        continue;
      const y = this.altitude(x, z) - 0.1,
        a = this.random() * 6.28,
        w = h * (0.9 + this.random() * 0.21);
      for (let i = 0; i < 3; i++) {
        const yaw = a + (i * Math.PI) / 3;
        this.place(plate, canopy, [x, y, z], [w * (i % 2 === 0 ? 1 : -1), h, w], [0, yaw, 0]);
      }
      if (this.shore(x, z) > 4.0) continue;
      const bx = x + h * 0.055,
        bz = z - h * 0.061;
      this.beam(willowWood, [x, y - 0.13, z], [bx, y + h * 0.31, bz], h * 0.052, true);
      for (let i = 0; i < 7; i++) {
        const yaw = a + i * 2.4,
          r = h * (0.25 + 0.07 * Math.sin(i * 2.1)),
          hy = h * (0.61 + 0.11 * Math.sin(i * 1.7));
        const ex = bx + r * Math.cos(yaw),
          ez = bz + r * Math.sin(yaw);
        this.beam(willowWood, [bx, y + h * 0.25, bz], [ex, y + hy, ez], h * 0.021, true);
        for (let k = 0; k < 3; k++) {
          const dx = (k - 1) * Math.cos(yaw + 1.57) * h * 0.12,
            dz = (k - 1) * Math.sin(yaw + 1.57) * h * 0.12;
          const length = h * (0.41 + this.random() * 0.14);
          this.place(
            spray,
            cluster,
            [ex + dx, y + hy - length, ez + dz],
            [h * 0.28, length, h * 0.22],
            [0, yaw + (k - 1) * 0.68, -0.08 * Math.sin(i)],
          );
        }
      }
    }
  }

  makeOutcrops() {
    const rocks = [];
    for (let k = 0; k < 4; k++) {
      const p = [],
        uv = [],
        ix = [],
        segments = 8;
      for (let j = 0; j < 4; j++)
        for (let i = 0; i <= segments; i++) {
          const a = (i / segments) * Math.PI * 2,
            b = i % segments,
            rim =
              [0.9, 1, 0.83, 0.6][j] * (1 + 0.1 * Math.sin(b * 1.7 + k * 2) + 0.1 * Math.cos(b * 2.71 + k));
          const d = 0.05 * j + 0.08 * Math.sin(k * 5);
          p.push(
            Math.cos(a) * rim + d,
            [-0.28, 0.08, 0.38, 0.55][j] + 0.05 * Math.sin(b * 2.8 + k) + 0.05 * Math.cos(a) * j,
            Math.sin(a) * rim,
          );
          uv.push(i * 0.38, j * 0.45);
          if (j < 3 && i < segments) {
            const q = j * (segments + 1) + i;
            ix.push(q, q + segments + 1, q + 1, q + 1, q + segments + 1, q + segments + 2);
          }
        }
      const tip = p.length / 3;
      p.push(0.21, 0.59, -0.06);
      uv.push(0.9, 0.9);
      for (let j = 0; j < segments; j++) {
        const a = 3 * (segments + 1) + j;
        ix.push(a, tip, a + 1);
      }
      rocks.push(this.own(geometry(p, uv, ix)));
    }
    const mats = [
      this.material(projectedMaterial('fieldstone', 0x9e9a88, 0.51)),
      this.material(projectedMaterial('slate', 0x899592, 0.68)),
      this.material(projectedMaterial('scree', 0xa99b86, 0.78)),
    ];
    for (let j = 0; j < 140; j++) {
      const z = (this.random() - 0.5) * 153,
        side = this.random() < 0.5 ? -1 : 1,
        b = FloodSim.banks(z);
      const r = 0.52 + 2.3 * this.random(),
        x = (side < 0 ? b.left : b.right) + side * (r * 0.66 + 0.5 + this.random() * 5.5);
      if (
        FloodSim.sites.some(
          (s) => Math.hypot(s.x - x, s.z - z) < 8 || Math.hypot(s.buildX - x, s.buildZ - z) < 7,
        )
      )
        continue;
      this.place(
        rocks[j % 4],
        mats[j % 3],
        [x, this.altitude(x, z) + 0.08, z],
        [r * 0.78, r * (0.65 + this.random() * 0.64), r * 1.24],
        [0.06, this.random() * 0.5 + side * 0.39, 0.18 * side],
      );
    }
  }

  makeSignalCloth() {
    const p = [],
      uv = [],
      ix = [];
    for (let j = 0; j <= 5; j++)
      for (let i = 0; i <= 12; i++) {
        p.push(i / 12, -j / 5, 0);
        uv.push(i / 12, j / 5);
        if (i < 12 && j < 5) {
          const a = j * 13 + i;
          ix.push(a, a + 1, a + 13, a + 1, a + 14, a + 13);
        }
      }
    const ge = this.own(geometry(p, uv, ix));
    ge.computeBoundingSphere();
    ge.boundingSphere.radius = 2.4;
    const cloth = this.material(
      new THREE.MeshStandardMaterial({
        map: texture('linen'),
        color: 0xea4930,
        roughness: 0.63,
        side: THREE.DoubleSide,
        emissive: 0xb83c29,
        emissiveIntensity: 0.26,
      }),
    );
    this.signal = new THREE.Mesh(ge, cloth);
    this.scene.add(this.signal);
  }

  makeTrees() {
    const fir = this.own(trailGeometry('fir_tree_01', 'far'));
    const firLeaves = this.material(trailFoliage('fir_tree_01', '.0034', 0.15));
    const closeFir = this.own(trailGeometry('fir_tree_01', 'near'));
    const structural = this.own(trailGeometry('fir_tree_01', 'wood'));
    const birchKit = birchCrown(false);
    const birch = this.own(birchKit.crown);
    birchKit.wood.dispose();
    const soft = this.material(foliageMaterial('birch-spray'));
    soft.vertexColors = true;
    soft.alphaTest = 0.34;
    const limbs = this.own(marchTreeWood(false));
    const bark = this.material(new THREE.MeshLambertMaterial({ vertexColors: true }));
    const trunk = this.own(birchTrunkGeometry());
    const trunkMat = this.material(
      new THREE.MeshStandardMaterial({ map: texture('bark'), color: 0xbac0b5, roughness: 0.83 }),
    );
    const fern = this.own(trailGeometry('fern_02', 'near')),
      green = this.material(trailFoliage('fern_02', '.035', 0.28));
    for (let i = 0; i < 1700; i++) {
      const x = (this.random() - 0.5) * 210,
        z = (this.random() - 0.5) * 246,
        d = this.shore(x, z);
      if (
        d < 1.7 ||
        Math.hypot(x + 1, z - 21) < 6.1 ||
        this.altitude(x, z) > 31 ||
        FloodSim.sites.some((s) => Math.hypot(x - s.buildX, z - s.buildZ) < 9)
      )
        continue;
      const h = 4.3 + this.random() * 8.2,
        a = this.random() * 6.28,
        wide = h * (1.08 + this.random() * 0.46),
        y = this.altitude(x, z) - 0.12;
      if (d < 3 || (this.random() < 0.3 && d < 14)) {
        this.place(birch, soft, [x, y, z], [wide, h, wide], [0, a, 0]);
        this.place(limbs, bark, [x, y, z], [wide, h, wide], [0, a, 0]);
        this.place(trunk, trunkMat, [x, y + h * 0.36, z], [wide * 0.023, h * 0.72, wide * 0.023], [0, a, 0]);
      } else {
        this.place(d < 15 ? closeFir : fir, firLeaves, [x, y, z], [wide, h, wide], [0, a, 0]);
        if (d < 15) this.place(structural, this.m.pitch, [x, y, z], [wide, h, wide], [0, a, 0]);
      }
    }
    for (let i = 0; i < 1400; i++) {
      const z = (this.random() - 0.5) * 171,
        b = FloodSim.banks(z);
      const x = this.random() < 0.5 ? b.left - this.random() * 3 : b.right + this.random() * 3;
      if (FloodSim.sites.some((s) => Math.hypot(x - s.x, z - s.z) < 6)) continue;
      const k = 0.36 + this.random() * 0.74;
      this.place(fern, green, [x, this.altitude(x, z) - 0.06, z], [k, k, k], [0, this.random() * 6.28, 0]);
    }
  }

  block(m, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    this.place(this.boxGeo, m, [x, y, z], [w, h, d], [rx, ry, rz]);
  }

  beam(m, from, to, radius, round = false) {
    const p = new THREE.Vector3(...from),
      q = new THREE.Vector3(...to),
      axis = q.clone().sub(p);
    const rotation = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      axis.clone().normalize(),
    );
    p.lerp(q, 0.5);
    this.place(round ? this.poleGeo : this.boxGeo, m, p.toArray(), [radius, axis.length(), radius], rotation);
  }

  lamp(x, y, z, k = 1) {
    this.block(this.m.pitch, x, y - k * 0.26, z, k * 0.36, k * 0.08, k * 0.32);
    this.block(this.m.lamp, x, y, z, k * 0.25, k * 0.46, k * 0.24);
    this.block(this.m.iron, x, y + k * 0.27, z, k * 0.37, k * 0.09, k * 0.35);
    for (const s of [-1, 1])
      this.beam(
        this.m.iron,
        [x + s * k * 0.12, y - k * 0.22, z + k * 0.13],
        [x + s * k * 0.12, y + k * 0.22, z + k * 0.13],
        k * 0.022,
      );
    const lamp = new THREE.Sprite(this.glowMat);
    lamp.position.set(x, y, z);
    if (this.local) lamp.position.applyMatrix4(this.local);
    lamp.scale.setScalar(2.9 * k);
    this.scene.add(lamp);
  }

  flag(x, y, z, k, material) {
    const shape = [],
      uv = [],
      ix = [];
    for (let i = 0; i <= 7; i++) {
      const u = i / 7,
        v = 0.16 * Math.sin(u * 8.8) * u;
      for (let j = 0; j < 2; j++) {
        shape.push(u * k * 1.8, v * k - j * (1 - 0.64 * u) * k * 0.71 + u * 0.05 * k, u * 0.23 * k);
        uv.push(u, j);
      }
      if (i < 7) {
        const a = i * 2;
        ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    this.place(this.own(geometry(shape, uv, ix)), material, [x, y, z]);
  }

  buildSite(s) {
    const m = this.m,
      home = s.id === 'home',
      mill = s.id === 'mill',
      loft = s.id === 'loft';
    const bx = s.buildX,
      bz = s.buildZ,
      yaw = Math.atan2(s.x - bx, s.z - bz);
    const transform = new THREE.Matrix4().makeRotationY(yaw);
    transform.setPosition(bx, 0, bz);
    this.local = transform;
    const width = home ? 5.8 : mill ? 5.3 : loft ? 4.0 : 4.6;
    const depth = home ? 6.4 : mill ? 5.8 : 4.15;
    const ref = Math.max(0.1, this.altitude(bx, bz));
    const floor = home ? Math.max(0.84, Math.min(2.4, ref + 0.15)) : -0.55;
    const high = home ? 3.45 : mill ? 4.75 : loft ? 3.68 : 2.72;
    const eave = floor + high,
      ridgeH = eave + width * 0.43,
      face = depth * 0.5;
    this.block(m.stone, 0, (floor - 1) * 0.5, 0, width + 0.18, floor + 1.02, depth + 0.13);
    this.block(m.chalk, 0, floor + high * 0.5, 0, width, high, depth);
    const g = [-width / 2, eave, 0, width / 2, eave, 0, 0, ridgeH, 0];
    const gable = this.own(geometry(g, [0, 0, 1, 0, 0.5, 1], [0, 1, 2, 2, 1, 0]));
    for (const sign of [-1, 1]) {
      this.place(gable, m.chalk, [0, 0, sign * face]);
      this.block(m.pitch, 0, eave - 0.07, sign * (face + 0.045), width + 0.22, 0.16, 0.16);
      this.block(m.timber, 0, (eave + ridgeH) / 2, sign * (face + 0.045), 0.15, ridgeH - eave, 0.13);
      for (const x of [-1, 0, 1])
        this.block(
          m.pitch,
          x * (width / 2 - 0.12),
          floor + high / 2,
          sign * (face + 0.05),
          0.16,
          high + 0.1,
          0.15,
        );
      for (const k of [-1, 1]) {
        this.beam(
          m.timber,
          [k * 0.14, floor + 0.18, sign * (face + 0.07)],
          [k * (width / 2 - 0.18), eave - 0.18, sign * (face + 0.07)],
          0.095,
        );
        this.beam(
          m.timber,
          [k * 0.08, ridgeH - 0.13, sign * (face + 0.07)],
          [k * (width / 2 - 0.09), eave, sign * (face + 0.07)],
          0.13,
        );
      }
      this.block(m.pitch, sign * (width * 0.5 + 0.05), floor + high * 0.47, 0, 0.13, 0.17, depth);
      for (const z of [-1, 0, 1])
        this.block(
          m.timber,
          sign * (width / 2 + 0.05),
          floor + high / 2,
          z * (face - 0.12),
          0.13,
          high,
          0.14,
        );
    }
    // Shingled slopes have raised rafters, a substantial fascia and a weathered ridge cap.
    const rise = ridgeH - eave,
      angle = Math.atan2(rise, width / 2),
      edge = width / 2 + 0.36;
    for (const side of [-1, 1]) {
      this.block(
        home || mill ? m.roof : m.thatch,
        side * edge * 0.5,
        ridgeH - edge * 0.5 * Math.tan(angle),
        0,
        edge / Math.cos(angle),
        0.16,
        depth + 0.78,
        0,
        0,
        -side * angle,
      );
      this.block(m.pitch, side * edge, eave - 0.27, 0, 0.13, 0.24, depth + 0.86);
      for (const sign of [-1, 1])
        this.beam(
          m.oak,
          [0, ridgeH + 0.067, sign * (face + 0.37)],
          [side * edge, eave - 0.23, sign * (face + 0.37)],
          0.13,
        );
    }
    this.block(m.pitch, 0, ridgeH + 0.075, 0, 0.2, 0.16, depth + 0.94);
    this.block(m.stone, -width * 0.26, ridgeH - 0.12, -depth * 0.23, 0.55, 1.94, 0.62);
    this.block(m.pitch, -width * 0.26, ridgeH + 0.9, -depth * 0.23, 0.67, 0.12, 0.74);
    this.block(m.oak, 0, floor + 0.79, face + 0.1, 0.85, 1.61, 0.11);
    this.block(m.iron, -0.24, floor + 0.83, face + 0.17, 0.09, 0.09, 0.06);
    for (const side of [-1, 1]) {
      const x = side * width * 0.305,
        y = eave - 0.68;
      this.block(m.pitch, x, y, face + 0.13, 0.76, 0.76, 0.15);
      this.block(m.lamp, x, y, face + 0.208, 0.55, 0.58, 0.025);
      this.block(m.pitch, x, y, face + 0.24, 0.052, 0.65, 0.05);
      this.block(m.pitch, x, y, face + 0.24, 0.62, 0.056, 0.05);
    }
    const reach = Math.hypot(s.x - bx, s.z - bz);
    // Landing stages stop short of the actual mooring footprint. Roof survivors can be seen from the river.
    const dockEnd = Math.max(face + 0.38, reach - 1.38),
      dockWidth = home ? 2.35 : 1.65,
      dockY = 0.36;
    for (let z = face + 0.14; z < dockEnd; z += 0.24) this.block(m.oak, 0, dockY, z, dockWidth, 0.1, 0.215);
    for (const side of [-1, 1]) {
      this.beam(
        m.pitch,
        [side * dockWidth * 0.43, dockY - 0.12, face - 0.25],
        [side * dockWidth * 0.43, dockY - 0.12, dockEnd],
        0.14,
      );
      this.beam(
        m.pitch,
        [side * dockWidth * 0.44, -1.1, dockEnd - 0.12],
        [side * dockWidth * 0.44, 0.75, dockEnd - 0.12],
        0.095,
        true,
      );
    }
    const lightX = home ? 2.25 : 1.21;
    this.beam(
      m.pitch,
      [lightX, -0.4, dockEnd - 0.35],
      [lightX, home ? 5.3 : 2.9, dockEnd - 0.35],
      0.072,
      true,
    );
    this.flag(
      lightX,
      home ? 5.2 : 2.82,
      dockEnd - 0.35,
      home ? 1.0 : 0.72,
      home ? m.flag : mill ? m.teal : m.linen,
    );
    this.lamp(lightX + 0.22, home ? 2.2 : 1.86, dockEnd - 0.35, 0.84);
    if (home) {
      for (let i = 0; i < 5; i++)
        this.block(m.timber, 0, dockY + i * 0.135, face + 0.92 - i * 0.23, 1.48, 0.15, 0.27);
      this.lamp(-width * 0.42, eave + 0.07, face + 0.23, 1.3);
    }
    const pick = new THREE.Vector3(
      0,
      home ? dockY + 0.07 : eave + 0.14,
      home ? dockEnd - 0.45 : face + 1.01,
    ).applyMatrix4(transform);
    if (!home && !mill) {
      // The surviving roof ledge sits beside a narrow boarding ladder.
      this.block(m.pitch, 0, eave, face + 0.69, 2.25, 0.16, 1.45);
      for (let n = -4; n <= 4; n++)
        this.block(m.oak, n * 0.241, eave + 0.075, face + 0.71, 0.221, 0.045, 1.41);
      for (const side of [-1, 1]) {
        this.beam(
          m.timber,
          [side * 0.9, eave - 1.22, face + 0.03],
          [side * 0.9, eave - 0.09, face + 1.29],
          0.14,
        );
        this.block(m.pitch, side * 1.05, eave + 0.37, face + 0.09, 0.095, 0.73, 0.09);
        this.block(m.oak, side * 1.05, eave + 0.64, face + 0.47, 0.073, 0.08, 0.83);
      }
      for (const x of [-0.33, 0.33])
        this.beam(m.oak, [x, 0.04, face + 1.85], [x, eave + 0.31, face + 1.29], 0.071);
      for (let y = 0.22; y < eave + 0.2; y += 0.35)
        this.block(m.timber, 0, y, face + 1.85 - (0.56 * y) / eave, 0.72, 0.076, 0.09);
      this.landing.set(s.id, pick);
      if (loft) {
        this.lamp(-1.05, eave + 0.97, face + 1.03, 1.19);
        for (let n = 0; n < 7; n++) {
          const ox = (-1 + (n % 3)) * 1.01 + 0.11 * (n % 2),
            oz = face + 0.58 - 0.98 * (n % 2);
          const by = n < 3 ? 0 : 0.39 * Math.floor(n / 3);
          this.block(m.thatch, ox, 0.5 + by, oz, 0.92, 0.6, 0.69, 0, Math.sin(n) * 0.13, 0.06 * (n % 2));
          this.block(m.pitch, ox, 0.505 + by, oz, 0.049, 0.62, 0.73, 0, Math.sin(n) * 0.13);
        }
      }
    }
    // Patches of wet clapboard, uneven shingle courses and drained window sills break up the large walls.
    for (const side of [-1, 1]) {
      for (let n = 0; n < Math.floor(high / 0.24); n++) {
        const yy = floor + 0.14 + n * 0.24;
        if (yy > eave - 0.17) break;
        const wobble = 0.008 * Math.sin(n * 4.3 + side);
        this.block(
          n % 4 === 0 ? m.pitch : m.timber,
          side * (width * 0.5 + 0.062),
          yy,
          0,
          0.05,
          0.045 + wobble,
          depth + 0.12,
        );
        if (n % 2 === 1) this.block(m.timber, 0, yy, -face - 0.06, width, 0.036, 0.08);
      }
      for (let n = 0; n < 8; n++) {
        const u = (n + 0.42) / 8,
          sx = side * edge * u,
          sy = ridgeH - edge * u * Math.tan(angle) + 0.075;
        this.block(
          n % 3 === 0 ? m.pitch : home || mill ? m.roof : m.timber,
          sx,
          sy,
          0,
          0.077,
          0.064,
          depth + 0.75,
          0,
          0,
          -side * angle,
        );
      }
      this.block(m.timber, side * width * 0.31, eave - 1.08, face + 0.18, 0.86, 0.08, 0.24, 0.06);
    }
    if (s.id === 'roof') {
      // A dyer’s red lengths soaked through on the racks identify her house from the other bank.
      for (let i = 0; i < 3; i++) {
        const x = -width * 0.35 + i * 0.64;
        this.block(
          i === 1 ? m.teal : m.flag,
          x,
          eave - 0.5,
          face + 0.35,
          0.56,
          1.22,
          0.045,
          0.14,
          0,
          0.06 * Math.sin(i),
        );
      }
      for (const side of [-1, 1]) {
        const x = side * (width * 0.5 + 0.4);
        this.beam(
          m.pitch,
          [side * width * 0.5, eave - 0.31, -face + 0.5],
          [x, eave + 0.06, -face + 0.5],
          0.076,
        );
        this.beam(
          m.pitch,
          [side * width * 0.5, eave - 0.31, face - 0.22],
          [x, eave + 0.06, face - 0.22],
          0.076,
        );
        this.beam(m.pitch, [x, eave + 0.06, -face + 0.49], [x, eave + 0.06, face - 0.2], 0.043);
        for (let k = 0; k < 4; k++)
          this.block(
            k === 2 ? m.teal : m.flag,
            x,
            eave - 0.46,
            -face + 0.82 + k * 0.68,
            0.064,
            1.05,
            0.56,
            0.055 * Math.sin(k),
            0,
            side * 0.05,
          );
      }
    }
    if (mill) {
      this.block(m.pitch, -0.9, 0.6, face + 0.46, 1.67, 0.11, 1.28);
      this.landing.set(s.id, new THREE.Vector3(-0.9, 0.71, face + 0.45).applyMatrix4(transform));
      this.makeMillWheel(transform, width * 0.5 + 0.48, eave * 0.44, -0.12);
    }
    if (home) {
      this.homeLanding = pick;
      this.homeFacing = yaw;
      // A whitewashed bell tower marks high ground from both arms of the river.
      const tx = width * 0.61,
        tz = -depth * 0.61,
        base = Math.max(floor, 0.65);
      this.block(m.stone, tx, base + 2.32, tz, 1.75, 4.65, 1.69);
      for (const side of [-1, 1])
        for (const sideZ of [-1, 1])
          this.block(m.pitch, tx + side * 0.68, base + 5.28, tz + sideZ * 0.66, 0.15, 1.42, 0.16);
      this.place(
        this.own(new THREE.ConeGeometry(1.58, 1.52, 4)),
        m.roof,
        [tx, base + 6.68, tz],
        [1, 1, 1],
        [0, Math.PI * 0.25, 0],
      );
      this.place(this.poleGeo, m.copper, [tx, base + 5.12, tz], [0.28, 0.5, 0.28]);
      this.lamp(tx, base + 4.42, tz + 0.92, 1.28);
    }
    this.local = null;
  }

  makeMillWheel(transform, x, y, z) {
    const T = THREE,
      wheel = new T.Group();
    const inner = 1.58,
      outer = 1.86;
    const ring = this.own(new T.TorusGeometry(inner + 0.075, 0.095, 6, 38));
    for (const dx of [-0.31, 0.31]) {
      const rim = new T.Mesh(ring, this.m.pitch);
      rim.position.x = dx;
      rim.rotation.y = Math.PI / 2;
      wheel.add(rim);
    }
    const previous = this.rows;
    this.rows = new Map();
    this.local = null;
    for (let k = 0; k < 20; k++) {
      const a = k * Math.PI * 0.1,
        c = Math.cos(a),
        s = Math.sin(a);
      this.block(this.m.timber, 0, c * outer, s * outer, 0.82, 0.13, 0.41, a, 0, 0);
      if (k % 2 === 0)
        for (const dx of [-0.29, 0.29]) this.beam(this.m.oak, [dx, 0, 0], [dx, c * inner, s * inner], 0.11);
    }
    this.flush(wheel);
    this.rows = previous;
    this.local = transform;
    const mount = new T.Group();
    mount.applyMatrix4(transform);
    wheel.position.set(x, y, z);
    mount.add(wheel);
    this.scene.add(mount);
    this.wheel = wheel;
  }

  makeHazards() {
    const rockGeo = this.own(new THREE.IcosahedronGeometry(1, 1));
    const pos = rockGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i),
        z = pos.getZ(i);
      const f = 0.89 + 0.12 * Math.sin(x * 18.5 + y * 23.5 + z * 16.2);
      pos.setXYZ(i, x * f, y * f, z * f);
    }
    rockGeo.computeVertexNormals();
    for (const [index, h] of FloodSim.obstacles.entries()) {
      if (['house', 'mill', 'pier', 'roof', 'loft', 'home', 'dock'].includes(h.kind)) continue;
      const r = h.r;
      if (h.kind === 'log') {
        const previous = this.rows;
        this.rows = new Map();
        const log = new THREE.Group(),
          end = h.length * 0.5;
        this.beam(this.m.pitch, [-end, -0.08, 0], [end, 0.09, 0], h.r * 0.5, true);
        this.beam(this.m.timber, [end * 0.2, 0.04, 0], [end * 0.62, 0.56, h.r * 0.52], h.r * 0.18, true);
        this.beam(this.m.pitch, [-end * 0.55, -0.01, 0], [-end * 0.83, 0.31, -h.r], h.r * 0.16, true);
        this.flush(log);
        this.rows = previous;
        this.scene.add(log);
        this.driftwood.push({ h, log });
        continue;
      }
      if (['snag', 'timber', 'tree', 'pile', 'post'].includes(h.kind)) {
        const ax = 0.72 + index * 0.21,
          c = Math.cos(ax),
          s = Math.sin(ax);
        this.beam(
          this.m.pitch,
          [h.x - r * c, -0.08, h.z - r * s],
          [h.x + r * c, 0.53, h.z + r * s],
          Math.min(r * 0.29, 0.28),
          true,
        );
        this.beam(
          this.m.pitch,
          [h.x, 0.22, h.z],
          [h.x - r * 0.43, 0.86, h.z + r * 0.36],
          Math.min(r * 0.13, 0.11),
          true,
        );
      } else
        this.place(
          rockGeo,
          this.m.stone,
          [h.x, -r * 0.16, h.z],
          [r, r * 0.57, r * 0.91],
          [0, index * 2.2, 0.12],
        );
    }
  }

  person(kind, tag, identity, group) {
    const model = appearance(kind, tag, true, identity);
    this.people.push(model);
    group.add(model);
    return model;
  }

  makeSkiff() {
    const m = this.m;
    const maker = { scene: this.scene };
    marchBoat(maker, { materials: m });
    this.boat = maker.ferryBoat;
    this.boat.rotation.y = 0;
    this.boat.position.set(0, 0, 0);
    const hull = this.boat.children[0];
    hull.position.z = 0;
    hull.scale.set(0.88, 1, 0.82);
    hull.traverse((o) => {
      if (o.isMesh) {
        this.own(o.geometry);
        if (!Array.isArray(o.material)) this.material(o.material);
      }
    });
    // The thwart and thole pins are fixed; each oar turns independently around its actual wooden pin.
    for (const sign of [-1, 1]) {
      this.block(m.oak, sign * 0.837, 0.343, 0.27, 0.22, 0.09, 0.34);
      this.beam(m.iron, [sign * 0.843, 0.36, 0.17], [sign * 0.843, 0.55, 0.17], 0.025, true);
      this.beam(m.iron, [sign * 0.843, 0.36, 0.34], [sign * 0.843, 0.55, 0.34], 0.025, true);
      const pivot = new THREE.Group();
      const fixed = this.rows;
      this.rows = new Map();
      this.beam(m.oak, [-sign * 0.68, 0, 0], [sign * 1.26, -0.01, 0], 0.037, true);
      this.beam(m.pitch, [-sign * 0.7, 0.001, 0], [-sign * 0.51, 0.001, 0], 0.04, true);
      this.beam(m.timber, [sign * 1.15, 0, 0], [sign * 1.87, -0.017, 0], 0.052, true);
      // The spoon blade widens toward the tip and cups across its face.
      const vertices = [],
        uv = [],
        idx = [];
      for (let i = 0; i <= 6; i++)
        for (let k = 0; k < 3; k++) {
          const u = i / 6,
            half = (0.03 + 0.125 * Math.sin(Math.PI * u ** 0.83) + 0.041 * u) * (i === 6 ? 0.69 : 1);
          vertices.push(
            sign * (1.11 + u * 0.87),
            -0.028 - 0.035 * u * u + 0.026 * Math.abs(k - 1),
            (k - 1) * half,
          );
          uv.push(u, k * 0.5);
          if (i < 6 && k < 2) {
            const a = i * 3 + k;
            idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3);
          }
        }
      const paddleMesh = new THREE.Mesh(
        this.own(geometry(vertices, uv, idx)),
        this.material(
          new THREE.MeshStandardMaterial({
            map: texture('wood'),
            color: 0xa17b58,
            roughness: 0.58,
            side: THREE.DoubleSide,
          }),
        ),
      );
      this.flush(pivot);
      this.rows = fixed;
      pivot.add(paddleMesh);
      pivot.position.set(sign * 0.842, 0.431, 0.253);
      this.boat.add(pivot);
      this.paddles.push({ sign, pivot, handle: new THREE.Vector3(-sign * 0.61, 0, 0) });
    }
    this.flush(this.boat);
    this.makeSignalCloth();
    this.rower = this.person(['elf', 'guard', 'regent'][this.game.side] || 'elf', 'hero', null, this.boat);
    this.rower.position.z = 0.27;
    this.seat(this.rower, 0.27, 0.29);
    const sk = this.rower.userData.skeleton;
    this.armRig = ['l', 'r'].map((side) => {
      const upper = sk.getBoneByName('upperarm_' + side),
        lower = sk.getBoneByName('lowerarm_' + side),
        tip = sk.getBoneByName('hand_' + side);
      const sign = Math.sign(this.boat.worldToLocal(upper.getWorldPosition(new THREE.Vector3())).x) || 1;
      return { upper, lower, tip, sign, paddle: this.paddles.find((p) => p.sign === sign) };
    });
    const mat = this.m;
    const crate = new THREE.Group();
    this.block(mat.oak, 0, 0.23, 0, 0.7, 0.44, 0.53);
    for (const sign of [-1, 1]) {
      this.block(mat.iron, sign * 0.22, 0.23, 0, 0.043, 0.45, 0.55);
      this.block(mat.iron, sign * 0.22, 0.462, 0, 0.045, 0.024, 0.56);
      this.block(mat.pitch, 0, 0.32, sign * 0.267, 0.7, 0.048, 0.025);
    }
    this.block(mat.linen, 0, 0.467, 0, 0.18, 0.02, 0.27);
    this.block(mat.red, 0, 0.477, 0, 0.048, 0.014, 0.18);
    this.block(mat.red, 0, 0.48, 0, 0.14, 0.014, 0.041);
    this.flush(crate);
    this.scene.add(crate);
    for (const site of FloodSim.sites) {
      if (site.id === 'home') continue;
      const mesh = site.id === 'mill' ? crate : this.person('merchant', 'flood-' + site.id, null, this.scene);
      let seated = null;
      if (site.id !== 'mill') {
        this.seat(mesh, 0, 0.29);
        seated = mesh.position.clone();
      }
      mesh.position.copy(this.landing.get(site.id));
      mesh.rotation.y = Math.atan2(site.faceX, site.faceZ);
      this.passengers.set(site.id, { mesh, site, seated, where: 'shore', transfer: null });
    }
    this.keeper = this.person('merchant', 'flood-home', null, this.scene);
    this.keeper.position.copy(this.homeLanding);
    this.keeper.position.x += 0.58;
    this.keeper.rotation.y = this.homeFacing;
    const rope = new THREE.CatmullRomCurve3(
      Array.from({ length: 74 }, (_, i) => {
        const u = i / 73,
          a = u * Math.PI * 7;
        return new THREE.Vector3(
          0.22 + (0.18 - 0.08 * u) * Math.cos(a),
          0.303 + 0.007 * u,
          0.99 + (0.19 - 0.08 * u) * Math.sin(a),
        );
      }),
    );
    this.boat.add(new THREE.Mesh(this.own(new THREE.TubeGeometry(rope, 77, 0.016, 5, false)), m.oak));
  }

  seat(model, z, y) {
    // The baked sitting clip includes the height of the original seat. Align the pelvis to our thwart.
    poseCharacter(model, 'drive', 0);
    const hip = model.userData.skeleton.getBoneByName('pelvis');
    model.updateWorldMatrix(true, true);
    const p = model.worldToLocal(hip.getWorldPosition(new THREE.Vector3()));
    model.position.set(0, y - p.y + 0.085, z - p.z);
  }

  makeWater() {
    const vert = [],
      uv = [],
      ix = [],
      coast = [],
      flow = [];
    const nx = 96,
      nz = 156;
    for (let j = 0; j <= nz; j++)
      for (let i = 0; i <= nx; i++) {
        const x = ((2 * i) / nx - 1) * 45,
          z = ((2 * j) / nz - 1) * 87;
        const current = FloodSim.current(x, z, 0);
        vert.push(x, 0, z);
        uv.push(x, z);
        coast.push(-this.shore(x, z));
        flow.push(current.x, current.z);
        if (i < nx && j < nz) {
          const a = j * (nx + 1) + i;
          ix.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
        }
      }
    const plane = this.own(geometry(vert, uv, ix));
    plane.setAttribute('depthShore', new THREE.Float32BufferAttribute(coast, 1));
    plane.setAttribute('localFlow', new THREE.Float32BufferAttribute(flow, 2));
    this.reflection = new THREE.WebGLRenderTarget(600, 346, {
      depthBuffer: true,
      stencilBuffer: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
    this.reflection.texture.colorSpace = THREE.LinearSRGBColorSpace;
    const historyLength = 13,
      sterns = [];
    this.waterUniforms = {
      clock: { value: 0 },
      hull: { value: new THREE.Vector4() },
      sun: { value: this.sunDirection },
      refMap: { value: this.reflection.texture },
      reflectiveVP: { value: new THREE.Matrix4() },
      haze: { value: this.scene.fog.color },
      stroke: { value: 0 },
      submerged: { value: 0 },
      load: { value: 0 },
      wetFront: { value: 0 },
      eddies: { value: Array.from({ length: 8 }, () => new THREE.Vector4(999, 999, 99, 0)) },
      sterns: { value: Array.from({ length: historyLength }, () => new THREE.Vector4(999, 999, 99, 0)) },
      snags: {
        value: FloodSim.obstacles
          .filter((o) => ['rock', 'pile', 'snag'].includes(o.kind))
          .slice(0, 4)
          .map((o) => new THREE.Vector3(o.x, o.z, o.r)),
      },
    };
    this.traceStern = (s, t) => {
      const speed = FloodSim.speed(s);
      if (sterns.length && (t < sterns[0].t || t - sterns[0].t > 12)) sterns.length = 0;
      if (!s.moored && speed > 0.72 && (!sterns.length || t - sterns[0].t > 0.34)) {
        sterns.unshift({ x: s.x - 1.66 * Math.sin(s.yaw), z: s.z + 1.66 * Math.cos(s.yaw), t, speed });
        if (sterns.length > historyLength) sterns.pop();
      }
      const list = this.waterUniforms.sterns.value;
      for (let i = 0; i < list.length; i++) {
        const p = sterns[i],
          age = p ? t - p.t : 99;
        if (p && age < 7) list[i].set(p.x, p.z + age * 0.2, age, Math.min(1, p.speed * 0.22));
        else list[i].set(999, 999, 99, 0);
      }
    };
    const material = this.material(
      new THREE.ShaderMaterial({
        uniforms: this.waterUniforms,
        transparent: true,
        depthWrite: false,
        vertexShader: `
        varying vec3 riverPoint; varying float shore; varying vec2 flow;
        attribute float depthShore; attribute vec2 localFlow;
        uniform float clock,wetFront; uniform mat4 reflectiveVP; varying vec4 mirrored;
        void main(){
          vec3 pos=position;
          float surge=sin(dot(pos.xz,vec2(.79,.53))-clock*1.82);
          float crossSea=sin(dot(pos.xz,vec2(-.56,.87))-clock*1.47);
          float riffle=sin(dot(pos.xz,vec2(.31,1.39))-clock*2.27+surge*.6);
          pos.y+=wetFront*.16+.042*surge+.031*crossSea+.023*riffle;
          shore=depthShore;flow=localFlow;riverPoint=pos;
          mirrored=reflectiveVP*vec4(pos,1.);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
        }`,
        fragmentShader: `
        varying vec3 riverPoint; varying float shore; varying vec2 flow; varying vec4 mirrored;
        uniform float clock,load,wetFront; uniform vec4 hull,eddies[8],sterns[13];
        uniform vec3 sun,haze,snags[4]; uniform mat4 reflectiveVP; uniform sampler2D refMap;
        float h21(vec2 p){
          vec3 a=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
          a+=dot(a,a.yzx+19.19); return fract((a.x+a.y)*a.z);
        }
        float grain(vec2 p){
          vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+1.),f.x),f.y);
        }
        // One falling drop creates a short-lived packet of capillary waves in its own world-space cell.
        vec2 drops(vec2 p,float t){
          vec2 cell=floor(p),local=fract(p)-.5;
          float seed=h21(cell);
          vec2 center=(vec2(h21(cell+4.1),h21(cell+9.2))-.5)*.26;
          vec2 radial=local-center;float r=length(radial),age=fract(t*(.64+.41*seed)+seed*18.);
          float u=r-.035-age*.40;
          float envelope=exp(-abs(u)*26.)*(1.-age)*smoothstep(.01,.09,age);
          return radial/max(r,.018)*cos(u*67.)*envelope;
        }
        void main(){
          vec2 p=riverPoint.xz,delta=p-hull.xy;
          vec2 fwd=vec2(sin(hull.z),-cos(hull.z));
          float along=dot(delta,fwd),across=dot(delta,vec2(-fwd.y,fwd.x));
          float width=(.688+.08*load)*pow(max(0.,1.-pow(abs(along)/2.26,1.82)),.79);
          if(abs(across)<width&&abs(along)<2.25)discard;
          float d=length(cameraPosition-riverPoint);
          float nearDetail=1.-smoothstep(17.,66.,d);
          vec2 vflow=vec2(flow.x*.75,.38+.67*flow.y)*(1.+wetFront*.64);
          // Advection uses two short, crossfaded phases. Adjacent streamlines can move at different speeds
          // for the whole voyage without stretching a patch of water into a hundred-metre stripe.
          float cycle=clock*.16, u0=fract(cycle),u1=fract(cycle+.5), w=abs(u0*2.-1.);
          vec2 drift=mix(vec2(-.12,.36),vflow,.84);
          vec2 a=p-drift*u0*6.25,b=p-drift*u1*6.25+vec2(17.2,-11.5);
          float broad=mix(grain(a*.24),grain(b*.24),w);
          float broken=mix(grain(a*vec2(1.18,.65)+broad*2.),grain(b*vec2(1.18,.65)+broad*2.),w);
          float chop=.61+.51*smoothstep(.24,.77,broken)+.19*flow.y;
          vec2 slope=vec2(.79,.53)*.042*cos(dot(p,vec2(.79,.53))-clock*1.82)
                    +vec2(-.56,.87)*.031*cos(dot(p,vec2(-.56,.87))-clock*1.47)
                    +vec2(.31,1.39)*.023*cos(dot(p,vec2(.31,1.39))-clock*2.27);
          vec2 distorted=p+vec2(broad*2.9,broken*.43);
          slope+=chop*(vec2(.63,.79)*.119*cos(dot(distorted,vec2(2.7,3.5))-clock*3.74)
                      +vec2(-.83,.56)*.084*cos(dot(distorted,vec2(-3.75,2.55))-clock*3.1));
          float small=mix(grain(a*4.3+broken),grain(b*4.3+broken),w);
          slope+=nearDetail*chop*(vec2(.33,.94)*.052*cos(dot(distorted,vec2(5.2,11.8))-clock*6.7+small*2.8)
                               +vec2(.91,-.41)*.042*cos(dot(p,vec2(10.4,-5.7))-clock*4.7+broad*8.));
          if(nearDetail>.015){
            slope+=nearDetail*(drops(p*1.97,clock)*.071+drops(p.yx*2.71+8.2,clock*.91).yx*.041);
          }

          float distWake=99., wakeAge=99., wakeStrength=0.;vec2 wakeSide=vec2(0.);
          for(int i=0;i<12;i++){
            vec4 q=sterns[i],r=sterns[i+1];
            if(r.w<=0.)break;
            vec2 segment=r.xy-q.xy,relative=p-q.xy;
            float f=clamp(dot(relative,segment)/max(dot(segment,segment),.002),0.,1.);
            vec2 lateral=relative-segment*f;float h=length(lateral);
            if(h<distWake){distWake=h;wakeAge=mix(q.z,r.z,f);wakeStrength=mix(q.w,r.w,f);wakeSide=lateral/max(h,.06);}
          }
          float aged=wakeStrength*exp(-wakeAge*.47);
          float front=distWake-(.34+.88*wakeAge);
          float wakeRidge=exp(-abs(front)*4.5)*aged;
          slope+=wakeSide*cos(front*12.-wakeAge*1.8)*wakeRidge*.34;
          float aerated=exp(-distWake*distWake/(.24+wakeAge*.31))*aged;
          for(int i=0;i<8;i++){
            vec2 r=p-eddies[i].xy;float age=eddies[i].z;
            float rr=length(r),v=rr-(.10+age*.52);
            float strength=exp(-abs(v)*9.-age*1.18)*eddies[i].w;
            slope+=r/max(rr,.025)*cos(v*22.)*strength*.135;
            aerated+=exp(-rr*rr/(.07+.11*age)-2.95*age)*eddies[i].w*.39;
          }
          float turbulence=0.;
          for(int i=0;i<4;i++){
            vec2 q=p-snags[i].xy;float tail=max(q.y,0.),r=snags[i].z;
            float jet=abs(abs(q.x+.32*sin(tail*1.96-clock*1.9))-r-tail*.16);
            turbulence+=exp(-jet*3.1-tail*.59)*smoothstep(-.04,.47,tail);
          }
          slope+=turbulence*vec2(.09*cos(p.y*6.1-clock*3.7),.14*sin(p.x*7.+p.y*4.-clock*5.));
          vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
          vec3 view=normalize(cameraPosition-riverPoint);
          float nv=clamp(dot(n,view),.018,1.);
          float facing=clamp(view.y,.018,1.);

          // Project a world-space perturbation with the same camera as the reflection.
          // This follows the helm instead of dragging reflections sideways in screen space.
          vec2 unwarped=mirrored.xy/max(mirrored.w,.01)*.5+.5;
          vec4 bend=reflectiveVP*vec4(riverPoint+vec3(n.x,0.,n.z)*clamp(d*.063,.40,2.7),1.);
          vec2 warped=bend.xy/max(bend.w,.01)*.5+.5;
          vec2 refuv=unwarped+clamp(warped-unwarped,vec2(-.047),vec2(.047));
          vec2 valid=smoothstep(vec2(.002),vec2(.048),min(refuv,1.-refuv));
          float coverage=valid.x*valid.y*step(.02,mirrored.w);
          refuv=clamp(refuv,vec2(.007),vec2(.993));
          vec2 blur=vec2(.0016,.0026)*(1.2+1.4*(1.-nearDetail));
          vec3 reflection=texture2D(refMap,refuv).rgb*.52+
            (texture2D(refMap,refuv+blur).rgb+texture2D(refMap,refuv-blur).rgb)*.24;
          vec3 overcast=mix(haze*.74,vec3(.35,.43,.46),clamp(reflect(-view,n).y,.0,1.));
          reflection=mix(overcast,reflection,coverage);
          float fres=.023+.94*pow(1.-nv,4.6);
          // Roughness broadens and limits the grazing-angle lobe in the far field.
          fres=mix(fres,.028+.84*pow(1.-facing,4.45),.18+.20*(1.-nearDetail));
          vec3 deep=mix(vec3(.022,.075,.074),vec3(.055,.100,.081),broad);
          vec3 shoal=mix(vec3(.12,.14,.092),vec3(.17,.163,.105),broken);
          float shallows=exp(-max(0.,shore)*.47);
          vec3 scattered=mix(deep,shoal,shallows*.84)*(.87+.12*broad+.14*clamp(dot(n,sun),0.,1.));
          vec3 color=mix(scattered,reflection,clamp(fres,.022,.86));
          vec3 halfway=normalize(sun+view);float nh=max(dot(n,halfway),0.);
          float sunlight=(.23*pow(nh,48.)+.63*pow(nh,190.))*(.34+.66*small);
          color+=vec3(.97,.75,.49)*sunlight;

          // Bubbles collect in convergent tongues and behind solid objects. Away from
          // those zones even the sharply lit crests reflect light without turning white.
          float flecks=mix(grain(a*vec2(5.6,3.9)),grain(b*vec2(5.6,3.9)),w);
          float colony=smoothstep(.48,.77,.48*small+.52*flecks);
          float bankFroth=exp(-abs(shore-.11-broken*.33)*3.9)*smoothstep(.45,.70,broken);
          float foam=colony*(bankFroth*.31 + wakeRidge*.82 + aerated*1.31 + turbulence*.72);
          color=mix(color,vec3(.57,.64,.55),min(.80,foam));
          color=mix(color,haze,1.-exp(-d*d*.000022));
          // In the shoals the opaque terrain drawn below the transparent surface supplies
          // the actual bed and submerged foundations. Suspended silt hides them in midstream.
          float alpha=mix(.98,1.,min(1.,fres*2.))-shallows*.40*(1.-fres);
          gl_FragColor=vec4(color,clamp(alpha,.58,1.));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      }),
    );
    this.water = new THREE.Mesh(plane, material);
    this.water.renderOrder = -1;
    this.scene.add(this.water);
  }

  makeParish() {
    const m = this.m;
    const y = this.altitude(-1, 21);
    this.local = new THREE.Matrix4().makeRotationY(0.21);
    this.local.setPosition(-1, y, 21);
    this.block(m.stone, 0, 0.65, 0, 5.2, 1.35, 7.4);
    this.block(m.chalk, 0, 2.19, 0, 4.7, 2.58, 7.1);
    for (const sign of [-1, 1]) {
      this.block(m.roof, sign * 1.31, 4.19, 0, 3.08, 0.19, 7.65, 0, 0, -sign * 0.55);
      for (const z of [-2.42, 0, 2.42]) {
        this.block(m.stone, sign * 2.42, 1.6, z, 0.48, 2.9, 0.43, -0.04 * sign);
        this.block(m.pitch, sign * 2.366, 2.47, z + 0.65, 0.025, 0.88, 0.39);
      }
    }
    const tz = 2.71;
    this.block(m.stone, 0, 3.22, tz, 2.55, 6.44, 2.67);
    for (const a of [-1, 1])
      for (const b of [-1, 1]) this.block(m.timber, a * 0.94, 7.01, tz + b * 0.99, 0.2, 1.29, 0.2);
    this.block(m.pitch, 0, 7.68, tz, 2.53, 0.2, 2.58);
    this.place(
      this.own(new THREE.ConeGeometry(1.95, 4.05, 4)),
      m.roof,
      [0, 9.73, tz],
      [1, 1, 1],
      [0, Math.PI * 0.25, 0],
    );
    this.place(this.own(new THREE.SphereGeometry(0.17, 9, 7)), m.copper, [0, 11.91, tz]);
    this.beam(m.iron, [0, 11.87, tz], [0, 12.64, tz], 0.045, true);
    this.flag(0, 12.56, tz, 0.37, m.flag);
    this.local = null;
    // Canted fences, exposed gates and drying racks frame the high-water line on the inhabited bank.
    for (const side of [-1, 1]) {
      let prev = null;
      for (let k = 0; k < 28; k++) {
        const z = -56 + k * 4.45,
          b = FloodSim.banks(z),
          x = (side < 0 ? b.left : b.right) + side * (1.76 + 0.86 * Math.sin(k * 0.74));
        if (FloodSim.sites.some((s) => Math.hypot(s.buildX - x, s.buildZ - z) < 8)) {
          prev = null;
          continue;
        }
        const bed = this.altitude(x, z),
          tilt = 0.14 * Math.sin(k * 2 + side);
        this.beam(m.pitch, [x, bed - 0.15, z], [x + tilt, bed + 1.0, z + 0.08], 0.096);
        if (prev && k % 9 !== 0)
          for (const h of [0.34, 0.77])
            this.beam(m.timber, [prev[0], prev[1] + h, prev[2]], [x + tilt * h, bed + h, z], 0.073);
        prev = [x, bed, z];
      }
    }
  }

  makeRain() {
    const n = 195,
      arr = new Float32Array(n * 6);
    this.drops = Array.from({ length: n }, () => [
      (this.random() - 0.5) * 30,
      this.random() * 12,
      (this.random() - 0.5) * 28,
    ]);
    const geo = this.own(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3).setUsage(THREE.DynamicDrawUsage));
    this.rain = new THREE.LineSegments(
      geo,
      this.material(
        new THREE.LineBasicMaterial({ color: 0xc7d4d3, transparent: true, opacity: 0.24, depthWrite: false }),
      ),
    );
    this.rain.frustumCulled = false;
    this.scene.add(this.rain);
  }

  renderRain(t) {
    const camera = this.camera,
      arr = this.rain.geometry.attributes.position,
      len = this.drops.length;
    for (let i = 0; i < len; i++) {
      const d = this.drops[i],
        age = (t * (0.65 + 0.02 * (i % 5)) + d[1] / 12) % 1;
      const x = camera.position.x + d[0] + age * 1.9,
        y = camera.position.y + 7 - age * 12,
        z = camera.position.z + d[2] + age * 0.28;
      arr.setXYZ(i * 2, x, y, z);
      arr.setXYZ(i * 2 + 1, x + 0.035, y - 0.21, z + 0.005);
    }
    arr.needsUpdate = true;
  }

  animateCrew(s, t, dt) {
    const boat = this.boat,
      travel = FloodSim.speed(s),
      active = s.phase === 'active';
    const effort = active ? Math.min(1, Math.max(Math.abs(s.throttle), Math.abs(s.steer) * 0.77)) : 0;
    this.effort =
      (this.effort || 0) + (effort - (this.effort || 0)) * (1 - Math.exp(-Math.max(dt, 0.015) * 6.8));
    poseCharacter(this.rower, 'drive', t);
    const stroke = s.stroke || 0,
      pulse = this.effort;
    this.rower.rotation.x = 0.095 * Math.sin(stroke + 0.4) * pulse - 0.029;
    for (const arm of this.armRig) {
      const { paddle, sign } = arm;
      const mode =
        s.throttle < -0.12
          ? -1
          : Math.abs(s.throttle) < 0.21 && Math.abs(s.steer) > 0.12
            ? sign * -Math.sign(s.steer)
            : 1;
      const amount = pulse * Math.max(0.18, 1 + sign * s.steer * 0.46);
      const phase = stroke + (mode < 0 ? Math.PI : 0);
      paddle.pivot.rotation.order = 'YXZ';
      paddle.pivot.rotation.y = sign * (0.1 + 0.54 * amount * Math.sin(phase));
      paddle.pivot.rotation.z = sign * (-0.04 - 0.23 * amount * Math.cos(phase));
      paddle.pivot.rotation.x = 0.1 + 0.54 * amount * (0.5 - 0.5 * Math.cos(phase));
      paddle.pivot.updateWorldMatrix(true, false);
      const hand = paddle.pivot.localToWorld(paddle.handle.clone());
      const elbow = boat.localToWorld(new THREE.Vector3(sign * 0.53, 0.69, 0.55));
      this.rower.updateWorldMatrix(true, true);
      poseTwoBoneChain(arm.upper, arm.lower, arm.tip, hand, elbow);
      if (amount > 0.16 && Math.sin(phase) >= 0 && (paddle.previousSin ?? 1) < 0 && !s.moored) {
        const dip = paddle.pivot.localToWorld(new THREE.Vector3(sign * 1.73, -0.06, 0));
        this.wakeTrail.push({ x: dip.x, z: dip.z, t, power: 0.68 });
      }
      paddle.previousSin = Math.sin(phase);
    }
    if (s.hits !== (this.lastHits ?? s.hits)) {
      this.wakeTrail.push({
        x: s.x + Math.sin(s.yaw) * 1.62,
        z: s.z - Math.cos(s.yaw) * 1.62,
        t,
        power: 1.2,
      });
    }
    this.lastHits = s.hits;
    if (travel > 0.9 && !s.moored && t - (this.lastWake || 0) > 0.65) {
      const stern = boat.localToWorld(new THREE.Vector3(0, 0, 1.93));
      this.wakeTrail.push({ x: stern.x, z: stern.z, t, power: 0.32 });
      this.lastWake = t;
    }
    this.wakeTrail = this.wakeTrail.filter((p) => t - p.t < 3.5).slice(-8);
    for (let i = 0; i < 8; i++) {
      const p = this.wakeTrail[i],
        q = this.waterUniforms.eddies.value[i];
      if (p) q.set(p.x, p.z + (t - p.t) * 0.42, t - p.t, p.power);
      else q.set(999, 999, 99, 0);
    }
    this.boat.updateWorldMatrix(true, true);
    for (const [id, p] of this.passengers) {
      const item = id === 'mill',
        slot = s.cargo.indexOf(id),
        done = s.delivered.indexOf(id);
      const where = slot !== -1 ? 'boat' : done !== -1 ? 'home' : 'shore';
      if (!item) poseCharacter(p.mesh, where === 'boat' ? 'drive' : 'idle', t, 0.72);
      if (where !== p.where) {
        p.transfer = this.stateCopied
          ? { from: p.mesh.position.clone(), yaw: p.mesh.rotation.y, start: t }
          : null;
        p.where = where;
      }
      let dst, angle;
      if (where === 'boat') {
        const pos = slot === 0 ? -1.04 : 1.31;
        dst = item ? new THREE.Vector3(0, 0.31, pos) : p.seated.clone().add(new THREE.Vector3(0, 0, pos));
        boat.localToWorld(dst);
        angle = boat.rotation.y;
      } else if (where === 'home') {
        dst = this.homeLanding.clone();
        dst.x += [-0.63, -0.13, 0.31][['roof', 'loft', 'mill'].indexOf(id)];
        dst.z += item ? 1.0 : 1.05 + (id === 'roof' ? 0 : 0.72);
        angle = this.homeFacing;
      } else {
        dst = this.landing.get(id).clone();
        angle = Math.atan2(p.site.faceX, p.site.faceZ);
      }
      if (p.transfer) {
        const u = Math.min(1, (t - p.transfer.start) / 0.9),
          e = u * u * (3 - 2 * u);
        dst.lerp(p.transfer.from, 1 - e);
        dst.y += Math.sin(u * Math.PI) * (item ? 0.42 : 0.22);
        angle =
          p.transfer.yaw + Math.atan2(Math.sin(angle - p.transfer.yaw), Math.cos(angle - p.transfer.yaw)) * e;
        if (u >= 1) p.transfer = null;
      }
      p.mesh.position.copy(dst);
      p.mesh.rotation.y = angle;
      if (id === 'roof') this.signal.visible = where === 'shore';
      if (!item && where === 'shore') {
        const sk = p.mesh.userData.skeleton,
          side = id === 'roof' ? 'r' : 'l';
        const hand = sk.getBoneByName('hand_' + side),
          shoulder = sk.getBoneByName('upperarm_' + side),
          lower = sk.getBoneByName('lowerarm_' + side);
        const sign = side === 'r' ? -1 : 1;
        const wave = 0.5 + 0.5 * Math.sin(t * 1.3 + (side === 'r' ? 0 : 1.2));
        const target = p.mesh.localToWorld(
          new THREE.Vector3(sign * (0.4 + 0.17 * wave), 1.77 + 0.23 * wave, 0.22),
        );
        const hint = p.mesh.localToWorld(new THREE.Vector3(sign * 0.69, 1.5, 0.13));
        poseTwoBoneChain(shoulder, lower, hand, target, hint);
        if (id === 'roof') {
          const grip = hand.getWorldPosition(new THREE.Vector3());
          this.signal.position.copy(grip);
          this.signal.rotation.y = -1.07;
          const vertices = this.signal.geometry.attributes.position;
          for (let j = 0; j <= 5; j++)
            for (let i = 0; i <= 12; i++) {
              const u = i / 12,
                v = j / 5,
                flutter = Math.sin(t * 4.35 - 7 * u + 1.4 * v);
              vertices.setXYZ(
                j * 13 + i,
                1.72 * u + 0.045 * flutter * u,
                0.29 * Math.sin(Math.PI * u) -
                  v * 0.8 * Math.min(1, 0.05 + 5 * u) -
                  u * 0.32 +
                  0.13 * flutter * u,
                0.24 * u + 0.24 * u * flutter + 0.07 * u * Math.sin(t * 7.4 - 11 * u + v * 2.5),
              );
            }
          vertices.needsUpdate = true;
          this.signal.geometry.computeVertexNormals();
        }
      }
    }
    poseCharacter(this.keeper, 'idle', t * 0.79);
    this.stateCopied = true;
  }

  draw(s, dt = 0) {
    const t = s.time || 0,
      renderer = this.renderer,
      camera = this.camera,
      boat = this.boat;
    renderer.getSize(this.size);
    const aspect = this.size.x / Math.max(1, this.size.y);
    if (camera.aspect !== aspect) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    }
    const level = FloodSim.waterLevel(t),
      load = (FloodSim.draft(s) - 0.19) / 0.145;
    const wave = 0.024 * Math.sin(t * 2.06 + s.x * 0.79) + 0.021 * Math.sin(t * 1.57 + s.z * 0.74);
    const motion = typeof prefs === 'undefined' || prefs.motion !== false;
    const impact =
      motion && s.hits ? Math.min(1, s.impactPower || 0.7) * Math.exp(-Math.max(0, t - s.lastImpact) * 4) : 0;
    boat.position.set(s.x, 0.03 + level * 0.16 - load * 0.103 + wave, s.z);
    boat.rotation.order = 'YXZ';
    boat.rotation.y = -s.yaw;
    boat.rotation.x =
      0.012 * Math.cos(t * 1.8 + s.z * 0.33) + (motion ? 0.019 * Math.sin(s.stroke) * this.effort || 0 : 0);
    boat.rotation.z =
      0.021 * Math.sin(t * 1.38 + s.x * 0.5) +
      s.turn * FloodSim.speed(s) * 0.013 +
      impact * 0.15 * Math.sin(t * 21);
    for (const { h, log } of this.driftwood) {
      const pose = FloodSim.obstacleAt(h, t);
      log.position.set(pose.x, 0.02 + 0.071 * Math.sin(t * 2.1 + pose.x), pose.z);
      log.rotation.set(0.033 * Math.sin(t * 1.4), Math.PI / 2 - pose.yaw, 0.044 * Math.cos(t * 1.2));
    }
    if (this.wheel) this.wheel.rotation.x = -t * (0.44 + level * 0.15);
    this.animateCrew(s, t, Math.max(0, dt));
    this.air.wind.value = t + 730;
    if (typeof windClock !== 'undefined') windClock.value = t + 730;
    const forward = new THREE.Vector3(Math.sin(s.yaw), 0, -Math.cos(s.yaw)),
      right = new THREE.Vector3(-forward.z, 0, forward.x);
    const back = aspect < 0.92 ? 7.4 : 6.55;
    const height = aspect < 0.92 ? 3.59 : 2.83;
    const wanted = new THREE.Vector3(s.x, height + level * 0.16, s.z)
      .addScaledVector(forward, -back)
      .addScaledVector(right, 0.73);
    const raised = Math.max(0, this.altitude(wanted.x, wanted.z) + 0.7 - wanted.y);
    wanted.y += raised;
    const focal = new THREE.Vector3(s.x, 1.45 + level * 0.16, s.z).addScaledVector(forward, 8.55);
    for (const site of FloodSim.sites) {
      if (Math.hypot(wanted.x - site.buildX, wanted.z - site.buildZ) < 3.95) {
        wanted.addScaledVector(right, 4.35);
        wanted.addScaledVector(forward, 1.2);
        wanted.y += 0.56;
        break;
      }
    }
    const bow = this.cameraMode === 'bow',
      fov = bow ? 72 : 61;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
      this.cameraReady = false;
    }
    if (bow) {
      wanted.copy(boat.localToWorld(new THREE.Vector3(0.28, 1.44, -0.3)));
      focal.copy(wanted).addScaledVector(forward, 19);
      focal.y -= 1.1;
    }
    const blend = this.cameraReady && dt > 0 ? 1 - Math.exp(-dt * 11.5) : 1;
    camera.position.lerp(wanted, blend);
    this.aim.lerp(focal, blend);
    camera.lookAt(this.aim);
    camera.updateMatrixWorld(true);
    this.cameraReady = true;
    this.sky.position.copy(camera.position);
    this.renderRain(t);
    const u = this.waterUniforms;
    u.clock.value = t;
    u.hull.value.set(s.x, s.z, s.yaw, FloodSim.speed(s));
    u.wetFront.value = level;
    u.load.value = load;
    // Mirror only the air side of the surface; submerged terrain must not become a reflected skyline.
    this.traceStern(s, t);
    const low = typeof prefs !== 'undefined' && prefs.quality === 'light';
    if (t < this.frameTime || t - this.frameTime > (low ? 0.23 : 0.1) || this.frameTime < 0) {
      const mirror = this.mirror,
        height = level * 0.16;
      mirror.copy(camera);
      mirror.position.y = 2 * height - camera.position.y;
      const to = this.aim.clone();
      to.y = 2 * height - to.y;
      mirror.up.set(0, -1, 0);
      mirror.lookAt(to);
      mirror.updateMatrixWorld(true);
      const clip = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(height - 0.075)).applyMatrix4(
        mirror.matrixWorldInverse,
      );
      const c = new THREE.Vector4(clip.normal.x, clip.normal.y, clip.normal.z, clip.constant);
      const q = new THREE.Vector4(Math.sign(c.x) || 1, Math.sign(c.y) || 1, 1, 1).applyMatrix4(
        mirror.projectionMatrixInverse,
      );
      const dot = c.dot(q);
      if (Math.abs(dot) > 1e-4) {
        c.multiplyScalar(2 / dot);
        const m = mirror.projectionMatrix.elements;
        m[2] = c.x - m[3];
        m[6] = c.y - m[7];
        m[10] = c.z - m[11];
        m[14] = c.w - m[15];
        mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
      }
      u.reflectiveVP.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
      const prev = renderer.getRenderTarget(),
        skyPosition = this.sky.position.clone();
      try {
        this.water.visible = false;
        this.rain.visible = false;
        this.sky.position.copy(mirror.position);
        renderer.setRenderTarget(this.reflection);
        renderer.render(this.scene, mirror);
      } finally {
        renderer.setRenderTarget(prev);
        this.water.visible = true;
        this.rain.visible = true;
        this.sky.position.copy(skyPosition);
      }
      this.frameTime = t;
    }
    renderer.render(this.scene, camera);
  }

  dispose() {
    for (const person of this.people) releaseCharacter(person);
    this.scene.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
    });
    for (const geo of this.geometries) geo.dispose();
    for (const mat of this.materials) mat.dispose();
    this.willowTextures.forEach((map) => map.dispose());
    this.glowMap.dispose();
    this.reflection.dispose();
    this.scene.clear();
  }
}
