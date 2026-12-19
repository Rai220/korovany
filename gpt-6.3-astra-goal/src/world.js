'use strict';
function atBase(i, dx, dz) {
  const f = factions[i];
  return { x: f.x + dx, z: f.z - Math.sign(f.z) * dz };
}
function site(p) {
  const a = abs(p.x) - 48,
    b = 48 - abs(p.z);
  return a > -21 && a < 21 && b > -24 && b < 18;
}
function instances(p, geometry, material, count, cast) {
  let m = new T.InstancedMesh(geometry, material, max(1, count));
  m.frustumCulled = false;
  m.castShadow = cast;
  m.receiveShadow = cast;
  m.count = 0;
  p.add(m);
  return m;
}
function lamp(g, x, z, f) {
  const p = group(g, x, 0, z);
  cyl(p, '#493126', 0, 1.421, 0, 0.072, 0.114, 2.877);
  cyl(p, '#986239', 0, 2.66, 0, 0.251, 0.179, 0.15, 6);
  cyl(p, '#242325', 0, 2.762, 0, 0.207, 0.146, 0.113, 10);
  cyl(p, '#413835', 0, 2.799, 0, 0.24, 0.233, 0.046, 13);
  cyl(p, '#4a4244', 0, 3.497, 0, 0.023, 0.342, 0.249, 6);
  for (let j = 0; j < 4; j++)
    cyl(p, '#3c352a', 0.167 * (j % 2 ? 1 : -1), 3.076, 0.167 * (j < 2 ? 1 : -1), 0.017, 0.021, 0.641);
}

function village(world, i) {
  let f = factions[i],
    p = group(world.root, f.x, altitude(f.x, f.z), f.z),
    g = group(p);
  g.scale.z = -Math.sign(f.z);
  const stage = group(world.root, f.x, p.position.y, f.z);
  stage.scale.z = g.scale.z;
  const block = (x, z, w, d, h, kind = 'wall') => {
    let b = atBase(i, x, z);
    world.block(b.x, b.z, w / 2, d / 2, h, kind);
  };
  if (i === 1 || i === 2) {
    citadel(world, stage, g, i);
    block(0, -2.52, 26.78, 5.03, 8);
    block(0, -10.5, 15.57, 12.27, 14);
    for (let s of [-1, 1]) {
      dwelling(world, stage, g, i, s * 15.968, 4, (-s * PI) / 2, 5.031, 3.83);
      block(s * 15.968, 4, 4.1, 5.044, 5.5);
      for (let j = 0; j < 2; j++) {
        box(g, '#74412d', s * (12.6 + j * 0.13), 0.62, 1.2 + 1.074 * j, 1.174, 1.24, 1.015);
      }
      block(s * 12.79, 1.746, 1.4, 2.31, 1.33);
    }
  } else {
    dwelling(world, stage, g, i, 0, -3.364, 0, 7.83, 6.479);
    block(0, -3.343, 7.963, 6.786, 6);
    if (i === 0) {
      world.villageTrees.push({ ...atBase(i, 0, -9.223), s: 2.71, k: 4 });
      block(0, -9.223, 2.267, 2.267, 26);
    }
    for (let s of [-1, 1]) {
      dwelling(world, stage, g, i, s * 9.053, -2.494, 0, 5.328, 4.55, i ? 0 : 1.74);
      block(s * 9.053, -2.494, 5.694, 4.66, 6.92);
      if (i === 0) block(s * 9.053, 0.816, 1.284, 2.57, 1.76);
      dwelling(world, stage, g, i, s * 16, 6, (-s * PI) / 2, 6, 4);
      block(s * 16, 6, 4.22, 6.205, 5.95);
      if (!i) {
        for (let j = 0; j < 4; j++) {
          let x = s * (5.11 + j * 4.263),
            z = -5.966 - (j % 2) * 1.946;
          world.villageTrees.push({ ...atBase(i, x, z), s: 1.43 + 0.24 * j, k: j % 2 });
          block(x, z, 1.21, 1.21, 18);
        }
      } else {
        stall(world, stage, g, 1, s * 7.149, 14.21, PI);
        block(s * 7.149, 14.21, 4.121, 2.626, 3);
      }
    }
  }
  for (let s of [-1, 1]) {
    for (let z of [3.184, 13.52]) {
      lamp(g, s * 3.232, z, i);
      beacon(world, stage, s * 3.232, 2.808, z, 0.78);
      block(s * 3.232, z, 0.236, 0.236, 3.51);
    }
    for (let j = 0; j < 5; j++) {
      let x = s * (10.213 + j * 1.96),
        z = 11.125;
      cyl(g, '#68412e', x, 0.693, z, 0.101, 0.136, 1.436, 6);
      if (j < 4) for (let h of [0.57, 1.051]) box(g, '#925736', x + s * 0.979, h, z, 2.012, 0.144, 0.139);
    }
    block(s * 14.074, 11.125, 8.11, 0.249, 1.076, 'vault');
  }
  stall(world, stage, g, i, 6.173, 7.476);
  block(6.173, 7.476, 4.216, 2.715, 3.12);
  const shop = atBase(i, 6.173, 7.58),
    merchant = localActor(20 + i, i);
  merchant.root.position.set(shop.x, p.position.y, shop.z);
  merchant.root.rotation.y = f.z > 0 ? PI : 0;
  world.root.add(merchant.root);
  world.merchants.push(merchant);
  const flag = group(g, -2.285, 0, 1.674);
  cyl(flag, '#604128', 0, 2.432, 0, 0.055, 0.085, 4.904, 7);
  rock(flag, '#ffca56', 0, 4.931, 0, 0.137, 0.242, 0.137);
  banner(flag, i, 0, 4.671, 0.11, 1.174, 2.061);
  block(-2.285, 1.674, 0.23, 0.23, 5);
  if (i === 3) facade(world, stage, 'cart', -6.041, 0.024, 6.91, 1.837, 1.751, 3.371, 1.38, '#c6ae92', 0.743);
  else facade(world, stage, 'well', -6.135, -0.19, 6.926, 2.748, 3.154, 2.362, 0, '#d8c2a7', 0.861);
  for (const x of [-9.212, 9.28]) {
    const item = group(stage, x, 0, 6.39);
    facade(world, item, 'crate', 0, 0.028, 0, 1.621, 0.92, 0.963, 0.146, '#d5b897', 0.66);
    facade(world, item, 'crate', -0.209, 0.933, -0.01, 0.793, 0.553, 0.746, -0.127, '#e3d0a4', 0.52);
    facade(world, item, 'keg', 1.271, 0, 0.114, 0.86, 1.156, 0.788, 0.307, '#e6d4bd', 0.63);
  }
  block(-6, 6.93, 3.017, 2.05, 1.19, 'ledge');
  villageDetails(g, i, rng(303 + i));
  for (let x of [-9.212, 9.28]) block(x + 0.35, 6.38, 1.47, 0.78, 1.22);
  if (i === 2) for (let s of [-1, 1]) block(s * 17.3, -11.54, 7.87, 14.332, 8.26);
  const district = bakeCraft(p);
  world.towns.push({ ...f, near: p, stage, district });
  const npc = atBase(i, 6.17, 9.318),
    point = atBase(i, 0, 2.054);
  world.shops.push({ ...npc, f: i });
  world.flags.push({ ...point, f: i });
}
function undergrowth(world, r) {
  const p = world.root;
  for (let j = 0; j < 360; j++) {
    let x = r() * 320 - 160,
      z = r() * 320 - 160,
      i = zoneAt(x, z);
    if (
      keepClear(x, z) ||
      waterInfo(x, z).d < 0.863 ||
      site({ x, z }) ||
      road(x, z) < 3.7 ||
      world.near(x, z, 1)
    )
      continue;
    let y = altitude(x, z),
      w = 0.3 + r() * (i === 2 ? 3.5 : 1.27);
    // Rounded loose stones belong on shoulders, not bolted to steep
    // cliffs. Sink the uphill side of a slab into the existing slope.
    const rockAngle = r() * TAU;
    const dx = altitude(x - 0.72, z) - altitude(x + 0.72, z),
      dz = altitude(x, z - 0.72) - altitude(x, z + 0.72);
    const steep = smooth(0.69, 1.71, Math.hypot(dx, dz) / 1.44);
    if (steep > 0.01) {
      const cliff = steep > 0.417;
      world.stones.plant(
        cliff ? 'granite' : 'ledge',
        x,
        y - w * (0.42 + 0.51 * steep),
        z,
        w * 1.832,
        w * (1.29 + 0.39 * steep),
        w * (1.62 - 1.01 * steep),
        Math.atan2(dx, dz),
        0.075 + 0.117 * steep,
        0.191 * sin(rockAngle)
      );
    } else {
      const key = j % 3 === 0 ? 'ledge' : j % 3 === 1 ? 'scree' : 'moss';
      world.stones.plant(
        key,
        x,
        y - 0.325 * w,
        z,
        w * 1.89,
        w * 1.13,
        w * 1.78,
        rockAngle,
        0,
        0.231 * sin(j * 0.987)
      );
    }
    if (w > 1.26) world.block(x, z, 0.704 * w, 0.687 * w, w * 0.732, 'stone');
  }
  world.meadows = new Meadows(p);
  world.ao = landscapeShadows(world);
}
class World {
  constructor(farm = false) {
    const r = rng(20260214);
    sculptLand();
    this.root = group(scene);
    this.grid = new Map();
    this.blocks = [];
    this.flags = [];
    this.shops = [];
    this.merchants = [];
    this.towns = [];
    this.views = [];
    this.blazes = [];
    this.villageTrees = [];
    this.dome = sky(this.root, r);
    scene.fog = new T.FogExp2(0xffeabd, 0.0125);
    this.ambient = new T.HemisphereLight(0xfff4ea, 0xc1b3b6, 1.47);
    this.root.add(this.ambient);
    this.drops = shower(this.root);
    let sun = new T.DirectionalLight(0xffe1a7, 2.36);
    this.sun = sun;
    sun.castShadow = true;
    sun.shadow.mapSize.set(1536, 1536);
    Object.assign(sun.shadow.camera, { left: -21, right: 21, top: 21, bottom: -21, near: 0.5, far: 95 });
    sun.shadow.bias = -0.00032;
    sun.shadow.normalBias = 0.024;
    this.root.add(sun, sun.target);
    this.stones = new Outcrops(this.root);
    this.land = terrain(this.root, r);
    this.river = riverScene(this);
    for (let i = 0; i < 4; i++) village(this, i);
    this.doors = doorsForValley(this);
    this.marks = new Landmarks(this);
    this.grove = new Grove(this.root, this, r);
    undergrowth(this, r);
    hillside(this);
    if (farm) this.barn = new SouthBarn(this);
    this.stones.build();
    this.lightChart = mapValleyLight(this);
    formSills(this);

    this.air = atmosphere(this);
    this.life = new Wildlife(this);
    this.tracks = new Tracks(this.root);
    this.access = new Uint8Array(GRID * GRID);
    this.grades = new Float32Array(GRID * GRID);
    for (let z = -EDGE; z <= EDGE; z++)
      for (let x = -EDGE; x <= EDGE; x++) {
        const idx = (z + EDGE) * GRID + x + EDGE;
        this.access[idx] = +!this.near(x, z, 0.52);
        this.grades[idx] = walkingSurface(x, z);
      }
    // A legal centre-to-centre step can still cut a corner across the
    // steeper half of a triangle. Reserve a boot's width around steep edges.
    this.risky = new Uint8Array(GRID * GRID);
    for (let z = 1; z < GRID - 1; z++)
      for (let x = 1; x < GRID - 1; x++) {
        const j = z * GRID + x,
          y = this.grades[j];
        const east = this.grades[j + 1] - y,
          north = this.grades[j + GRID] - y;
        const west = this.grades[j - 1] - y,
          south = this.grades[j - GRID] - y;
        if (max(east * east + north * north, west * west + south * south) > 0.754) this.risky[j] = 1;
      }
    this.prev = new Int32Array(GRID * GRID);
    this.queue = new Int32Array(GRID * GRID);
    camera.fov = 52;
    camera.updateProjectionMatrix();
  }
  block(x, z, w, d, h, kind) {
    const b = { x, z, w, d, top: kind === 'rail' ? outdoorSurface(x, z) + 0.953 : altitude(x, z) + h, kind };
    this.blocks.push(b);
    for (let j = floor((z - d - 1) / 5); j <= floor((z + d + 1) / 5); j++)
      for (let i = floor((x - w - 1) / 5); i <= floor((x + w + 1) / 5); i++) {
        let k = j * 100 + i;
        if (!this.grid.has(k)) this.grid.set(k, []);
        this.grid.get(k).push(b);
      }
  }
  around(x, z) {
    return this.grid.get(floor(x / 5) + floor(z / 5) * 100) || [];
  }
  near(x, z, r = 0.37, y = -99, cameraProbe = false, actor = null) {
    if (this.court) return false;
    return this.around(x, z).some(
      (b) =>
        abs(b.x - x) < b.w + r &&
        abs(b.z - z) < b.d + r &&
        b.top > y &&
        (!cameraProbe || (b.kind !== 'tree' && !(b.kind === 'bellPost' && game?.hunt && onTheHill(game)))) &&
        (!actor ||
          (b.kind !== 'sill' && b.kind !== 'bank') ||
          walkingSurface(actor.x, actor.z) + (actor.lift || 0) + 0.024 < b.top)
    );
  }
  support(p) {
    if (this.court) return 0;
    const y = surface(p.x, p.z),
      margin = p.cows ? 0.56 : 0.36;
    let top = 0;
    for (const b of this.around(p.x, p.z))
      if (
        abs(p.x - b.x) < b.w + margin &&
        abs(p.z - b.z) < b.d + margin &&
        b.top - y < (p.lift || 0) + 0.39 &&
        b.kind !== 'tree' &&
        b.kind !== 'crag' &&
        b.kind !== 'ruin'
      )
        top = max(top, b.top - y);
    if (p.lift > 1) {
      const feet = walkingSurface(p.x, p.z),
        high = this.marks.heightAt(p.x, p.z, feet + p.lift);
      if (high != null) top = max(top, high - feet);
    }
    return top;
  }
  move(p, dx, dz, r = 0.363) {
    if (this.court) {
      const c = this.court,
        x = p.x + dx - c.x,
        z = p.z + dz - c.z;
      const t = c.limit / max(c.limit, Math.hypot(x, z));
      p.x = c.x + x * t;
      p.z = c.z + z * t;
      return;
    }
    const y = (p.lift || 0) > 0.01 ? surface(p.x, p.z) + p.lift + 0.015 : -1e4;
    let x = clamp(p.x + dx, -EDGE, EDGE),
      z = clamp(p.z + dz, -EDGE, EDGE);
    if (!this.near(x, p.z, r, y, false, p)) p.x = x;
    if (!this.near(p.x, z, r, y, false, p)) p.z = z;
  }
  clear(a, b, r = 0.2) {
    if (this.court) return true;
    const len = dist(a, b),
      walking = r > 0.22 && this.grades;
    // Sight queries share the same blockers as travel, but a ridge can
    // obscure a target even with no building or tree between them.
    const trace = !walking && !inside && len > 1.4;
    const from = trace ? walkingSurface(a.x, a.z) + (a.lift || 0) : 0;
    const to = trace ? walkingSurface(b.x, b.z) + (b.lift || 0) : 0;
    const steps = Math.ceil(len / (walking ? 0.173 : trace ? 0.348 : 0.51));
    let prev = walking ? walkingSurface(a.x, a.z) : 0;
    for (let i = 1; i <= steps; i++) {
      const x = mix(a.x, b.x, i / steps),
        z = mix(a.z, b.z, i / steps);
      if (i < steps && this.near(x, z, r)) return false;
      if (trace && i < steps && surface(x, z) > mix(from, to, i / steps) + 1.007) return false;
      if (walking) {
        const h = walkingSurface(x, z);
        // A shortcut can cross both facets of a cell. The mean rise of
        // those facets can be legal even when one is a wall. Check the
        // directional derivative in every crossed steep cell as well.
        const ix = clamp(floor(x), -EDGE, EDGE - 1),
          iz = clamp(floor(z), -EDGE, EDGE - 1);
        let k = (iz + EDGE) * GRID + ix + EDGE,
          sign = 1;
        if (x - ix + z - iz > 1) {
          k += GRID + 1;
          sign = -1;
        }
        const gx = sign * (this.grades[k + sign] - this.grades[k]);
        const gz = sign * (this.grades[k + sign * GRID] - this.grades[k]);
        if (gx * gx + gz * gz > 1.406 || gx * (b.x - a.x) + gz * (b.z - a.z) > 0.891 * len) return false;
        if (h - prev > 0.902 * (len / steps) + 0.00004 || prev - h > 1.077 * (len / steps) + 0.0001)
          return false;
        prev = h;
      }
    }
    return true;
  }
  // Breadth-first routing over a 1 m walkability grid, used only if sight is blocked.
  path(a, b, allowEdges = false) {
    const ix = (v) => clamp(Math.round(v), -EDGE, EDGE) + EDGE;
    const index = (p) => ix(p.z) * GRID + ix(p.x);
    let start = index(a),
      target = index(b),
      q = this.queue,
      prev = this.prev;
    let head = 0,
      tail = 1,
      best = start,
      dBest = 1e8;
    prev.fill(-1);
    q[0] = start;
    prev[start] = start;
    while (head < tail) {
      const u = q[head++],
        x = u % GRID,
        z = floor(u / GRID),
        d = (x - EDGE - b.x) ** 2 + (z - EDGE - b.z) ** 2;
      if (d < dBest) {
        best = u;
        dBest = d;
      }
      if (u === target || d < 1) break;
      for (let v of [x < GRID - 1 ? u + 1 : -1, x > 0 ? u - 1 : -1, u + GRID, u - GRID]) {
        if (
          this.access[v] &&
          prev[v] === -1 &&
          (!this.risky || allowEdges || !this.risky[v] || d < 2.22) &&
          (!this.grades ||
            (this.grades[v] - this.grades[u] <= uphillLimit && this.grades[u] - this.grades[v] < 1.28))
        ) {
          prev[v] = u;
          q[tail++] = v;
        }
      }
    }
    if (this.risky && dBest > 6.25 && !allowEdges) return this.path(a, b, true);
    let route = [];
    for (let u = best; u !== start && u >= 0 && route.length < GRID * GRID; u = prev[u])
      route.push({ x: (u % GRID) - EDGE, z: floor(u / GRID) - EDGE });
    route.reverse();
    return route;
  }
  update(pos, t) {
    setFieldQuality(this, lowDetail);
    gradeMeshes(this, pos);
    updateSkies(this, pos, t, this.state?.weather);
    gradePeaks(this);
    this.marks.update(t, this.state);
    this.fireRing.update(this.state);
    this.river.update(t, pos);
    this.air.update(pos, t);
    this.barn?.sample(t, this.state, pos);
    this.life.update(t, pos);
    this.tracks.update(t);
    this.grove.update(camera.position, pos);
    pressGround(this, pos);
    this.meadows.update(pos);
    this.stones.update();
    for (const a of this.merchants) {
      a.root.visible = dist(pos, a.root.position) < (lowDetail ? 28 : 62);
      if (!a.root.visible) continue;
      a.pose(0);
      const d = dist(pos, a.root.position);
      if (d < 7) {
        const angleToPlayer = turn(a.root.rotation.y, angle(a.root.position, pos), 1) - a.root.rotation.y;
        const interest = (1 - smooth(3.6, 7, d)) * (1 - smooth(1.084, 1.767, abs(angleToPlayer)));
        a.skull.rotation.y += clamp(angleToPlayer, -0.687, 0.687) * interest;
        a.rig.bones.chest.rotation.y += clamp(angleToPlayer, -0.274, 0.274) * interest;
        a.skull.rotation.x += interest * (sin(3.73 * t) * 0.057 - (game?.mount ? 0.241 : 0.044));
        a.greet(interest * (0.316 + 0.216 * sin(t * 1.612)));
      }
    }
  }
  dispose() {
    this.court = null;
    game?.flyby?.dispose();
    game?.hunt?.view.dispose();
    for (const a of this.bellPosts || []) a.glass.dispose();
    rizzi.root.removeFromParent();
    game?.caravans?.paint.dispose();
    this.river.dispose();
    setFieldQuality(this, false);
    this.qualityMaterials?.forEach((v) => v.dispose());
    this.normalLand?.dispose();
    this.fastCrag?.dispose();
    this.liteLand?.dispose();
    this.ao.dispose();
    this.lightChart.dispose();
    if (leanSky.value === this.cachedShade) leanSky.value = null;
    this.cachedShade?.dispose();
    this.meadows.dispose();
    this.air.dispose();
    this.life.dispose();
    this.tracks.dispose();
    this.sun.shadow.dispose();
    releaseGlows(this.root);
    disposeTree(this.root);
    scene.fog = null;
  }
}

function villageDetails(p, f, r) {
  const a = group(p),
    green = f === 2 ? ['#684226', '#713726', '#8a552e'] : ['#46652f', '#7a962f', '#5b833b'];
  const flower =
    f === 0
      ? ['#cfb4e6', '#fff8c8', '#ffb01a']
      : f === 2
        ? ['#ff682b', '#e68b36', '#a13e2e']
        : ['#ffdf5b', '#fff9cd', '#d85d28'];
  function planter(x, z, span) {
    for (let j = 0; j < span * 23; j++) {
      let px = x + span * (r() - 0.5),
        pz = z + (r() - 0.5) * 0.73,
        h = 0.195 + r() * 0.407;
      for (let k = 0; k < 6; k++) {
        const angle = (TAU * k) / 6,
          v = sin(angle),
          u = cos(angle),
          s = 0.12 + r() * 0.41;
        quad(
          a,
          green[k % 3],
          [px, 0, pz],
          [px + s * v * 0.55 - u * 0.067, h * 0.5, pz + s * u * 0.55 - v * 0.054],
          [px + s * v, h * 0.696, pz + s * u],
          [px + s * v * 0.55 + u * 0.067, h * 0.54, pz + s * u * 0.55 + v * 0.054]
        );
      }
      if (j % 4 === 0) {
        rod(a, green[0], [px, 0, pz], [px, h, pz], 0.016, 0.009, 4);
        for (let k = 0; k < 4; k++) {
          let v = sin((k * PI) / 2 + 0.41),
            u = cos((k * PI) / 2 + 0.41);
          faces(a, flower[j % 3], [
            [px, h - 0.039, pz],
            [px + 0.103 * v + 0.063 * u, h + 0.034, pz + 0.084 * u - 0.059 * v],
            [px + 0.1 * v - 0.062 * u, h + 0.034, pz + 0.084 * u + 0.057 * v],
          ]);
        }
      }
    }
  }
  for (let s of [-1, 1]) {
    planter(s * 3.39, 13.6, 1.085);
    planter(s * 3.38, 3.1, 1.1);
    planter(s * 7.326, f === 0 ? 1.14 : 0.621, 3.41);
    planter(s * 13.428, 11.105, 5.41);
    for (let i = 0; i < 18; i++) {
      const x = s * (2.89 + r() * 0.59),
        z = 12.88 + r() * 1.352,
        h = 0.083 + r() * 0.105;
      rock(a, '#817665', x, 0.011, z, h, h * 0.87, h * 0.96);
    }
  }
  // Broken pavers on the steps and at the mouth of each square.
  const col = f === 2 ? '#675b56' : f === 1 ? '#847969' : '#6c5c4d';
  for (let j = 0; j < 98; j++) {
    const z = r() * 13.875,
      x = (r() - 0.5) * (z > 5 ? 8 : 4.34);
    if (z > 2.21 && r() < 0.653) continue;
    const h = 0.086 + r() * 0.163;
    let m = cyl(a, shade(col, 0.865 + r() * 0.311), x, 0.002, z, h, h + 0.042, 0.033, 6, r() * 0.27 + 0.53);
    m.rotation.y = r() * PI * 0.23;
  }
}
function atmosphere(world) {
  const r = rng(20190),
    p = world.root;
  const beacons = [];
  for (let i = 0; i < 4; i++)
    for (let s of [-1, 1])
      for (let z of [3.184, 13.52]) {
        const v = atBase(i, s * 3.232, z);
        beacons.push(v.x, altitude(v.x, v.z) + 2.969, v.z);
      }
  function points(coords, size, color, opacity) {
    const b = new T.BufferGeometry();
    b.setAttribute('position', new T.Float32BufferAttribute(coords, 3));
    const m = new T.PointsMaterial({
      color,
      map: blob,
      size,
      transparent: true,
      opacity,
      blending: T.AdditiveBlending,
      depthWrite: false,
    });
    const o = new T.Points(b, m);
    o.frustumCulled = false;
    p.add(o);
    return o;
  }
  const lamps = points(beacons, 1.044, '#ff913b', 0.66);
  const dust = Float32Array.from({ length: 67 * 3 }, r),
    floating = points(new Float32Array(dust.length), 0.036, '#ffe2a6', 0.483);
  const vapour = points(new Float32Array(22 * 3), 1.56, '#ebe6cd', 0.248);
  const pos = floating.geometry.attributes.position,
    smoke = vapour.geometry.attributes.position;
  return {
    update(q, t) {
      lamps.material.opacity = 0.561 - climate.light.value * 0.441 + sin(t * 7) * 0.093 + 0.048 * sin(t * 17);
      const y = surface(q.x, q.z);
      for (let j = 0; j < dust.length; j += 3) {
        let x = dust[j] * 32,
          z = dust[j + 1] * 32,
          k = dust[j + 2];
        x = ((x + sin(k * 14 + t * 0.51) - q.x + 160) % 32) - 16 + q.x;
        z = ((z + sin(k * 7 + t * 0.379) - q.z + 160) % 32) - 16 + q.z;
        pos.setXYZ(j / 3, x, y + 0.19 + k * 4.439 + 0.448 * cos(k + t * 1.21 + j), z);
      }
      pos.needsUpdate = true;
      let f = zoneAt(q.x, q.z),
        b = atBase(f, 2.27, -4.342);
      vapour.visible = f === 3;
      if (f === 3) {
        for (let i = 0; i < 22; i++) {
          let a = (t * 0.245 + i * 0.076) % 1;
          smoke.setXYZ(i, b.x - a * a * 3 + 0.33 * a * sin(i * 7), 5.76 + a * 4.77, b.z + sin(t + i) * 0.148);
        }
        smoke.needsUpdate = true;
      }
    },
    dispose() {
      for (let o of [lamps, floating, vapour]) o.material.dispose();
    },
  };
}
