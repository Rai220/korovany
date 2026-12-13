'use strict';
function waterwheel(binding) {
  const [w, h, d] = binding.asset.size;
  binding.add('sails', 'base', 0, h * 0.637, d * 0.231);
  binding.skin((x, y, z) => {
    const a = y / h,
      b = z / d,
      side = abs(x / w);
    const fan = abs(abs(a - 0.636) * 1.333 - side);
    return [b > 0.221 && a > 0.249 && fan < 0.168 && b < 0.281 ? 'sails' : 'base', 1];
  });
  // The scanned model has a small weld at the axle. Separate those faces
  // from the hub before it rotates to keep the stationary ladder rigid.
  for (const geo of binding.asset.meshes) {
    const id = geo.index.array,
      groups = geo.attributes.skinIndex.array;
    const tri = [];
    for (let i = 0; i < id.length; i += 3) {
      if (groups[id[i] * 4] !== groups[id[i + 1] * 4] || groups[id[i] * 4] !== groups[id[i + 2] * 4])
        continue;
      tri.push(id[i], id[i + 1], id[i + 2]);
    }
    geo.setIndex(tri);
  }
}
// The ladder belongs to the scan. Its two rails end at z=5.82, y=0
// even when the mill stands high on a stone pedestal. Turn the approach
// through a right angle on a timber landing to keep the road open.
function millLanding(wld, basework, q) {
  const deck = group(basework, 0, 0, 5.887);
  deck.updateWorldMatrix(true, false);
  const worldPoint = (a, b) => deck.localToWorld(vec(a, 0, b));
  const height = (a, b) => {
    const p = worldPoint(a, b);
    return (p.y - altitude(p.x, p.z)) / q.s;
  };
  const beam = (c, a, b, r) => clad(rod(deck, c, a, b, r, r, 6), inlay.beam);
  const board = (a, y, b, w, h, d, c = '#775439', mat = inlay.wood) =>
    clad(box(deck, c, a, y, b, w, h, d), mat);
  const wx = 0.849,
    dz = 0.646;
  // The sill overlaps the ends of both rails, also on the coarsest model.
  for (let j = -3; j <= 3; j++)
    board(0, -0.048, j * 0.207, wx * 2, 0.174, 0.201, j % 2 ? '#775538' : '#876248');
  // A wider shoe spreads each stringer across two narrow deck planks.
  for (const sign of [-1, 1]) {
    board(0.403 * sign, 0.031, -0.127, 0.288, 0.078, 0.456, '#533420', inlay.beam);
    const u = sign * (wx - 0.128);
    board(u, -0.223, 0, 0.215, 0.206, dz * 2 + 0.195, '#573928', inlay.beam);
    for (const b of [-0.511, 0.511]) {
      const span = height(u, b);
      board(u, -span * 0.5 - 0.187, b, 0.216, span + 0.272, 0.216, '#553729', inlay.beam);
      board(u, -span - 0.067, b, 0.401, 0.677, 0.421, '#756a52', inlay.sandstone);
      board(u, -span + 0.246, b, 0.473, 0.116, 0.468, '#918069', inlay.sandstone);
      board(u, -0.364, b, 0.241, 0.124, 0.247, '#352b26');
    }
    beam('#705038', [u, -0.341, -0.534], [u, -height(u, 0.493) + 0.29, 0.51], 0.071);
    beam('#64432b', [u, -0.341, 0.534], [u, -height(u, -0.493) + 0.29, -0.51], 0.067);
    board(u, 0.477, 0.594, 0.137, 1.02, 0.137, '#533c27', inlay.beam);
  }
  board(0, 0.921, 0.59, 1.658, 0.138, 0.141, '#855e3c', inlay.beam);
  board(0, 0.482, 0.59, 1.553, 0.119, 0.115, '#65472d', inlay.beam);
  const side = q.stairs ?? -1;
  board(-side * 0.724, 0.477, -0.51, 0.134, 1.02, 0.137, '#473324', inlay.beam);
  for (const y of [0.934, 0.467]) board(-side * 0.724, y, 0.048, 0.134, 0.123, 1.223, '#795537', inlay.beam);
  // Last two posts sit on the individual triangles under the ladder,
  // especially important for the high drop at the western mill.
  const to = side * 1.488;
  const bottom = max(height(to, -0.411), height(to, 0.411)) + 0.142;
  const steps = Math.ceil((bottom * q.s) / 0.293);
  for (const b of [-0.401, 0.401]) {
    beam('#614332', [side * 0.779, 0.047, b], [to, -bottom, b], 0.079);
    board(to, -bottom + 0.037, b, 0.287, 0.409, 0.327, '#6c5e49', inlay.sandstone);
  }
  for (let k = 1; k < steps; k++) {
    const u = k / steps;
    board(mix(side * 0.779, to, u), -bottom * u, 0, 0.19, 0.087, 0.809, '#907052', inlay.beam);
  }
  // Two small boxes follow the bent approach more closely than a single
  // large footprint, leaving the adjoining path navigable in both directions.
  for (const [a, b, r, up] of [
    [0, 0, 0.714, 0.97],
    [side * 1.186, 0, 0.37, 0.06],
    [0, -1.066, 0.512, 2.79],
  ]) {
    const p = worldPoint(a, b);
    wld.block(p.x, p.z, r * q.s, r * q.s, p.y - altitude(p.x, p.z) + up * q.s, 'millStep');
  }
}

function harvestMill(wld, v) {
  const base = outdoorSurface(v.x, v.z);
  // Lift the complete machine, including axle and wheelhouse. The
  // lowest tip must also clear a mounted rider on the uphill side.
  const rise = max(0.57, (3.24 - 1.641 * v.s) / v.s);
  const pad = group(wld.root, v.x, base - 0.47 * v.s, v.z);
  pad.rotation.y = v.t;
  pad.scale.setScalar(v.s);
  const root = group(pad, 0, rise, 0);
  const wind = rigSurface('wheelhouse', waterwheel);
  const node = wind.mesh;
  root.add(node);
  const asset = masonry(wind.asset, '#d2bca3');
  const [w, h, d] = asset.size;
  node.scale.set(10.01 / w, 13.316 / h, 11.816 / d);
  const basework = group(root);
  const hub = group(basework, 0, 13.316 * 0.637, 11.816 * 0.228);
  const spindle = clad(cyl(hub, '#433025', 0, 0, -0.281, 0.172, 0.19, 1.017, 16), inlay.wood);
  spindle.rotation.x = PI / 2;
  wld.views.push({
    obj: node,
    base: basework,
    asset,
    x: v.x,
    y: base + (5 + rise) * v.s,
    z: v.z,
    span: 1.191,
  });
  const plinth = (u, y, z, a, b, d, color = '#746955') =>
    clad(box(basework, color, u, y, z, a, b, d), inlay.sandstone);
  const foot = rise + 1.18;
  plinth(0, -foot * 0.5, 0, 3.94, foot + 0.311, 3.919);
  plinth(0, -0.094, 0, 4.273, 0.374, 4.163, '#867967');
  plinth(0, -0.319, 0, 4.101, 0.163, 3.982, '#555244');
  for (let i = 0; i < 4; i++) {
    const side = group(basework);
    side.rotation.y = i * PI * 0.5;
    for (let k of [-1, 1]) {
      clad(box(side, '#595443', k * 1.61, -foot * 0.5, 1.953, 0.37, foot, 0.381), inlay.sandstone);
      clad(box(side, '#81735d', k * 1.61, -0.42, 1.953, 0.494, 0.163, 0.455), inlay.sandstone);
    }
    const height = rise - 0.627;
    if (height > 0.768) {
      clad(box(side, '#171a16', 0, -height * 0.54 - 0.116, 1.967, 0.942, height, 0.08), inlay.wood);
      for (let j = 0; j < 6; j++)
        clad(
          box(side, '#483122', (j - 2.5) * 0.132, -height * 0.54 - 0.126, 2.015, 0.115, height * 0.89, 0.071),
          inlay.wood
        );
      for (let j of [0.29, 0.71])
        clad(box(side, '#29241f', 0, -height * j - 0.112, 2.062, 0.961, 0.151, 0.05), inlay.beam);
    }
  }
  for (const s of [-1, 1]) {
    for (const k of [-1, 1]) {
      const p = group(basework, 1.566 * s, 0.164, 1.494 * k);
      clad(box(p, '#6f6760', 0, 0, 0, 1.16, 0.992, 1.026), inlay.sandstone);
      clad(box(p, '#817865', 0, 0.523, 0, 1.21, 0.145, 1.146), inlay.sandstone);
    }
  }
  for (let side of [-1, 1]) {
    clad(
      rod(basework, '#644633', [side * 1.683, 0.487, 1.446], [side * 1.654, 3.661, -1.408], 0.154),
      inlay.beam
    );
    clad(
      rod(basework, '#593820', [side * 1.711, 0.487, -1.421], [side * 1.722, 3.69, 1.415], 0.118),
      inlay.beam
    );
  }
  millLanding(wld, basework, v);
  const sill = bakeCraft(basework);
  sill.name = 'Мостки мельницы';
  wld.block(v.x, v.z, 2.28 * v.s, 2.28 * v.s, (13.09 + rise) * v.s, 'mill');
  return wind.bones.sails;
}
function votive(wld, q, idx) {
  const h = altitude(q.x, q.z),
    root = group(wld.root, q.x, h + 0.041, q.z),
    wheel = group(root);
  const r = rng(idx * 233 + 52);
  for (let j = 0; j < 24; j++) {
    const a = (TAU * j) / 24,
      g = group(wheel);
    g.rotation.y = a;
    const y = altitude(q.x + 1.91 * sin(a), q.z + 1.91 * cos(a)) - h;
    const m = clad(
      box(g, j % 3 === 1 ? '#766452' : '#6b675c', 0, y - 0.052, 1.943, 0.493, 0.212 + r() * 0.107, 0.361),
      inlay.sandstone
    );
    m.rotation.z = (r() - 0.5) * 0.25;
    if (j % 3 === 1) {
      const p = group(g, 0, y, 1.931);
      for (let s of [-1, 1])
        clad(rod(p, '#967147', [0, 0.136, -0.076], [0.076 * s, 0.136, 0.066], 0.016), inlay.weave);
    }
  }
  bakeCraft(wheel, 'outcrop');
  for (let side of [-1, 1]) {
    const base = group(root, side * 1.821, 0, -1.261);
    base.rotation.y = side * 0.577;
    const s = group(base);
    clad(cyl(s, '#51372a', 0, 0.986, 0, 0.059, 0.097, 2.767, 11), inlay.beam);
    for (let t = 0; t < 4; t++) cyl(s, '#856645', 0, 1.819 + t * 0.122, 0, 0.094, 0.094, 0.061, 12);
    clad(rod(s, '#725933', [-0.058, 2.299, 0], [0.945, 2.299, 0], 0.026), inlay.wood);
    const w = 0.169;
    for (let j = 0; j < 5; j++) {
      const x = 0.072 + j * w;
      clad(
        quad(
          s,
          j === 0 || j === 4 ? '#ac8136' : '#c3af8b',
          [x, 2.306, 0],
          [x + w, 2.306, 0],
          [x + w, 2.011, 0.319],
          [x, 2.009, 0.317]
        ),
        inlay.weave
      );
      clad(
        quad(
          s,
          j === 0 || j === 4 ? '#ac8136' : '#c3af8b',
          [x, 2.009, 0.317],
          [x + w, 2.011, 0.319],
          [x + w, 1.777, 0.561],
          [x, 1.689, 0.556]
        ),
        inlay.weave
      );
    }
    bakeCraft(s);
    facade(wld, base, 'moss', 0, -0.253, 0, 0.763, 0.564, 0.711, 1.6, '#e4ddd7', 0.47);
  }
  // Dust and dry leaves rise at the centre. The swirl is legible without
  // thick glowing tubes crossing the screen.
  const count = 132,
    geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(Array.from({ length: count * 3 }, r), 3));
  const mat = new T.ShaderMaterial({
    uniforms: { t: climate.time, wind: climate.wind, day: climate.light, palm: { value: rapids } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
    uniform float t,day,wind;
    varying vec3 flight;
    void main(){
      float h=fract(position.y+t*(.171+position.z*.124));
      float angle=position.x*6.283+h*6.765+.817*sin(h*3.04);
      float r=(1.-h*.69)*(.534+position.z*1.31)+.263*sin(5.*h+position.x*7.614);
      vec3 p=vec3(r*sin(angle)+wind*h*h*.74, h*(3.861+position.x*2.883),r*cos(angle));
      vec4 v=modelViewMatrix*vec4(p,1.);
      flight=vec3(h,angle+7.8*t,position.x);
      gl_Position=projectionMatrix*v;
      gl_PointSize=clamp(mix(28.,668.,step(.882,position.x))*projectionMatrix[1][1]/max(.3,-v.z),1.13,177.);
    }`,
    fragmentShader: `
    varying vec3 flight;
    uniform sampler2D palm; uniform float day;
    void main(){
       vec2 p=gl_PointCoord-.5;
       float c=cos(flight.y),s=sin(flight.y);
       vec2 l=mat2(c,-s,s,c)*p;
       float fade=sin(3.1415*flight.x);
       float fog=step(.882,flight.z);
       float alpha=1.-smoothstep(.147,.47,length(l*vec2(1.,mix(2.414,1.167,fog))));
       float grain=texture2D(palm,p*.471+vec2(flight.y*.011,flight.z)).a;
       vec3 color=mix(vec3(.762,.42,.097),vec3(.726,.814,.744),fog);
       color*=.428+.768*day;
       gl_FragColor=vec4(color,fade*alpha*mix(.926,.207*grain,fog));
       #include <colorspace_fragment>
    }`,
  });
  mat.userData.dispose = true;
  const vane = new T.Points(geometry, mat);
  vane.frustumCulled = false;
  root.add(vane);
  return { x: q.x, z: q.z, turn: angle(q, { x: q.x + q.dx, z: q.z + q.dz }), vane, isle: idx };
}
// Continuous, jointed stone below each high garden. The bottom ring follows
// the bank or riverbed while the upper ring meets the existing landing.
function raiseCrag(w, parent, x, y, z, id) {
  const r = rng(317153 + id * 187),
    rockwork = group(parent);
  const setback = id === 0 ? 5.857 : 0,
    baseZ = z + setback;
  const footY = altitude(x, baseZ);
  const footShift = id === 0 ? 1.08 : id === 3 ? -0.43 : 0;
  const radius = [3.415, 4.68, 4.78, 4.53][id];
  const piers = group(rockwork, 0, 0, 0);
  function outcrop(x0, z0, R, top, lateral, base, steps, facets, seed) {
    const vertex = [],
      faces = [],
      tint = [];
    const height = y + top - base;
    const wall = new T.Color(['#707774', '#78796b', '#69615b', '#69716e'][id]);
    const moss = new T.Color('#60663b');
    const shear = 0.324 * r();
    for (let j = 0; j <= steps; j++) {
      const t = j / steps;
      const line = 1 + 0.091 * sin(t * 15.3 + seed) + 0.35 * pow(1 - t, 4);
      const column = R * line * (steps < 10 ? 0.92 + 0.32 * (1 - t) : 0.889 + 0.496 * smooth(0.743, 1, t));
      const edge = j === 0 || j === steps;
      for (let k = 0; k < facets; k++) {
        const phi = (k / facets) * TAU + seed,
          theta = phi + shear * t + 0.027 * sin(t * 18.3);
        const seam =
          sin(phi * 5 + 0.54 * seed) + 0.511 * cos(phi * 9 - 0.711 * t) + 0.441 * sin(phi * 17 + t * 0.31);
        const reach = column * (1 + 0.148 * seam + 0.152 * (r() - 0.5));
        const dx = x0 + reach * sin(theta) + lateral * (1 - t) - 0.29 * sin(t * 7 + seed);
        const dz = z0 + reach * cos(theta) + 0.218 * cos(t * 9) + setback * (1 - smooth(0.12, 0.921, t));
        let level = base - y + t * height + (edge ? 0 : (r() - 0.5) * 0.5 + sin(phi * 2 + t * 1.62) * 0.374);
        if (j === 0) level = min(level, altitude(x + dx, z + dz) - 1.13 - y);
        if (j === steps && steps < 10) level += sin(phi + seed * 5) * 0.519;
        vertex.push(dx, level, dz);
        const local = wall.clone().lerp(moss, 0.48 * smooth(0.56, 0.997, t) * (0.43 + 0.32 * seam));
        const light =
          (0.728 + 0.234 * r() + 0.189 * seam + 0.139 * sin(j * 1.771 + seed)) *
          (0.661 + 0.402 * smooth(-0.27, 0.33, t));
        local.multiplyScalar(clamp(light, 0.316, 1.25));
        tint.push(...local.toArray());
        if (j > 0) {
          const a = (j - 1) * facets + k,
            b = (j - 1) * facets + ((k + 1) % facets);
          faces.push(a, b, b + facets, a, b + facets, a + facets);
        }
      }
    }
    const last = steps * facets;
    for (let k = 1; k < facets - 1; k++) faces.push(last, last + k, last + k + 1);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(vertex, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(tint, 3));
    g.setIndex(faces);
    clad(mesh(piers, g, '#ffffff'), inlay.cliff);
  }
  outcrop(0, 0, radius, -1.389, footShift, footY - 2.57, 24, 43, 0.813 * id);
  for (let k = 0; k < 14; k++) {
    const a = k * 2.4 + 0.014 * id,
      reach = radius * (0.746 + 0.091 * r());
    const base = footY - 1.89,
      level = mix(base - y, -1.02, 0.367 + 0.612 * r());
    outcrop(
      sin(a) * reach,
      cos(a) * reach,
      1.194 + 0.652 * r(),
      level,
      footShift,
      base,
      8,
      12,
      2.19 * k + id
    );
  }
  // Keep the bridge under the first terrace clear and leave the gliding
  // approach over each ridge open. No collision box rises above the turf.
  const baseX = x + footShift,
    wallRadius = radius * 0.905;
  // Offset the rock on the bank so the channel and the bridge stay open.
  w.block(baseX, baseZ, wallRadius, wallRadius, y - altitude(baseX, baseZ) - 0.216, 'crag');
  for (const sign of [-1, 1]) {
    const bx = baseX + sign * wallRadius * 0.91;
    w.block(bx, baseZ, wallRadius * 0.247, wallRadius * 0.68, y - altitude(bx, baseZ) - 0.28, 'crag');
    const bz = baseZ + sign * wallRadius * 0.94;
    w.block(baseX, bz, wallRadius * 0.711, wallRadius * 0.271, y - altitude(baseX, bz) - 0.28, 'crag');
  }
  const rock = bakeCraft(rockwork, 'outcrop');
  rock.name = 'Уступ ' + id;
  return rock;
}

function gardenPeak(wld, v, i, r) {
  const x = v.x + v.dx,
    y = v.y,
    z = v.z + v.dz,
    R = 6.39;
  const root = group(wld.root, x, y, z),
    rubble = group(root);
  clad(
    lathe(
      rubble,
      '#514b46',
      [
        [-8.802, 0.819, 1.27, 0.81, 0.414],
        [-6.376, 3.616, 3.277, 1.243, -0.514],
        [-3.019, 5.135, 5.464, -0.517],
        [-0.144, 6.318, 6.393],
      ],
      17
    ),
    inlay.cliff
  );
  clad(cyl(rubble, '#607447', 0, -0.331, 0, R - 0.087, R + 0.178, 0.641, 38), inlay.grass);
  const crag = raiseCrag(wld, root, x, y, z, i);
  rimGrowth(root, R, r);
  for (let j = 0; j < 19; j++) {
    const a = (j * TAU) / 19,
      s = 4.76 + r() * 0.826;
    const xx = sin(a) * s,
      zz = cos(a) * s;
    const rise = 2.826 + 4.512 * r();
    const m = facade(
      wld,
      root,
      j % 3 === 0 ? 'moss' : 'ledge',
      xx,
      -rise + 0.341,
      zz,
      3.56,
      rise,
      3.474,
      a,
      '#a4abad',
      0.676
    );
    m.rotation.x = 0.111;
    if (j % 3 === 1) {
      const p = group(rubble, xx, 0, zz);
      p.rotation.y = a;
      for (let k = 0; k < 5; k++) {
        const h = 2.861 + 3.284 * r(),
          q = -1.314 + r() * 2.611;
        line3(
          p,
          '#392b1e',
          [
            [q, 0.021, 0.338],
            [q, -0.31, 1.638],
            [q - 0.263, -h * 0.517, 1.731],
            [q + 0.216, -h, 1.613],
          ],
          [0.084, 0.057, 0.024, 0.008]
        );
      }
    }
  }
  bakeCraft(rubble, 'outcrop');
  facade(wld, root, 'bridge', -0.592, -0.27, -2.662, 10.458, 6.359, 5.563, 0.268, '#ada08c', 1.241);
  const tree = forestKit(root, i % 2 ? 1 : 0, 1),
    tmp = new T.Object3D();
  tmp.position.set(3.146, -0.041, -1.894);
  tmp.scale.setScalar(0.723);
  tmp.updateMatrix();
  for (const m of tree.slice(0, 2)) {
    m.frustumCulled = true;
    m.count = 1;
    m.setMatrixAt(0, tmp.matrix);
    m.instanceMatrix.needsUpdate = true;
  }
  const chip = group(root, 0, 1.273, 1.266);
  const stone = group(chip);
  clad(
    lathe(
      stone,
      '#a77b39',
      [
        [-0.37, 0.288],
        [-0.319, 0.27],
        [-0.243, 0.192],
        [0.187, 0.142],
        [0.233, 0.069],
      ],
      23
    ),
    dye.gilt
  );
  for (let k = 0; k < 3; k++)
    clad(
      cyl(stone, '#e3b55d', 0, -0.295 + k * 0.171, 0, 0.288 - k * 0.06, 0.292 - k * 0.06, 0.041, 19),
      dye.gilt
    );
  const loop = mesh(
    stone,
    geo('bellGrip', () => new T.TorusGeometry(0.093, 0.029, 8, 19)),
    '#946538',
    0,
    0.276,
    0
  );
  loop.rotation.x = 0.083;
  tailored(stone, dye.gilt);
  const ray = shine(root, 0, 1.331, 1.274, '#fcb558', 1.981, 0.424);
  return { root, x, y, z, r: R, id: i, chip, ray, crag, title: v.title };
}
