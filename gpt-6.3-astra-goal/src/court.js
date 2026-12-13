'use strict';
// A raised circular yard set into the slope. The retaining wall runs
// all the way to the lowest point around the rim, including the riverbed.
function raiseCourt(w, c) {
  const root = group(w.root, c.x, c.y, c.z),
    p = group(root),
    rand = rng(7711 + c.f * 923);
  const pale = c.f === 1,
    forest = c.f === 0;
  const floorColor = forest ? '#938e78' : pale ? '#555e68' : '#71675e';
  const stone = forest ? '#7c7665' : pale ? '#aaa28d' : '#655f5e';
  const dark = pale ? '#645952' : '#3d3937',
    bronze = forest ? '#90714b' : '#b18952',
    trim = '#dcc590';
  const radius = 11.77,
    limit = 8.576;
  let low = c.y;
  for (let i = 0; i < 96; i++) {
    const a = (TAU * i) / 96;
    low = min(low, altitude(c.x + 13 * sin(a), c.z + 13 * cos(a)));
  }
  const depth = c.y - low + 1.96;
  clad(cyl(p, stone, 0, -0.5 * depth - 0.077, 0, radius, 13.51, depth, 72), inlay.sandstone);
  const surfaceLayer = group(root);
  clad(cyl(surfaceLayer, floorColor, 0, -0.129, 0, radius + 0.143, radius + 0.127, 0.246, 96), inlay.marble);
  const deck = bakeCraft(surfaceLayer, 'hall');
  deck.material = courtStone();
  const point = (r, a, h) => [r * sin(a), h, r * cos(a)];
  function inlayArc(r, b, gap, mat, y, slices = 96, offset = 0, arc = TAU) {
    for (let i = 0; i < slices; i++) {
      const a = offset + (arc * i) / slices + gap,
        z = offset + (arc * (i + 1)) / slices - gap;
      quad(p, mat, point(r, a, y), point(r - b, a, y), point(r - b, z, y), point(r, z, y));
    }
  }
  for (const r of [1.187, 3.451, 6.637, 8.878]) {
    inlayArc(r, 0.092, 0.0003, dark, 0.001);
    inlayArc(r - 0.022, 0.027, 0.001, bronze, 0.003);
  }
  inlayArc(9.149, 0.167, 0.004, bronze, 0.003, 88);
  inlayArc(9.47, 0.146, 0.001, dark, 0.004, 72);
  inlayArc(3.292, 0.081, 0.012, bronze, 0.003, 48);
  inlayArc(1.073, 0.113, 0.011, bronze, 0.003, 32);
  for (let i = 0; i < 16; i++) {
    const a = (i * TAU) / 16,
      tip = i % 2 ? 2.188 : 3.041;
    const L = point(1.42, a - 0.073, 0.007),
      R = point(1.42, a + 0.073, 0.007);
    const A = point(1.16, a, 0.007),
      B = point(tip, a, 0.007);
    quad(p, i % 2 ? dark : bronze, A, L, B, R);
    const S = point(1.537, a, 0.012);
    quad(
      p,
      i % 2 ? bronze : dark,
      point(1.337, a, 0.012),
      point(1.526, a - 0.027, 0.012),
      point(tip - 0.263, a, 0.012),
      S
    );
    if (i % 2 === 0) {
      const arm = group(p);
      arm.rotation.y = a;
      box(arm, dark, 0, 0.001, 5.044, 0.051, 0.003, 2.997);
      for (const s of [-1, 1]) {
        const gem = box(arm, bronze, s * 0.131, 0.005, 4.38, 0.041, 0.004, 1.317);
        gem.rotation.y = -s * 0.184;
      }
    }
  }
  // Chips, leaves and broken seams soften the stamped centre.
  for (let i = 0; i < 375; i++) {
    const a = TAU * rand(),
      r = 1.18 + 9.819 * sqrt(rand()),
      k = (0.009 + rand() * 0.052) * (r < 7 ? 0.83 : 1.39);
    const leaf = forest || rand() < 0.29;
    const h = leaf ? 0.013 : 0.014 + k * 0.19;
    const shape = rock(
      p,
      leaf ? (rand() > 0.39 ? '#955328' : '#b88e34') : rand() > 0.63 ? dark : '#827967',
      r * sin(a),
      h,
      r * cos(a),
      k * 0.517,
      k * (leaf ? 0.11 : 0.51),
      k
    );
    shape.rotation.set(0.095 * rand(), rand() * TAU, 0.29 * rand());
  }
  const base = (obj, col, ...args) => clad(box(obj, col, ...args), inlay.sandstone);
  for (let j = 0; j < 48; j++) {
    const angle = (j * TAU) / 48;
    const wall = group(p, sin(angle) * 11.711, 0, cos(angle) * 11.711);
    wall.rotation.y = angle;
    base(wall, stone, 0, 0.143, 0, 1.529, 0.547, 0.676);
    base(wall, dark, 0, 0.422, -0.01, 1.537, 0.074, 0.724);
    if (j % 3) base(wall, stone, 0, 0.462, 0, 1.479, 0.132, 0.782);
    if (j % 6 === 0) {
      const h = j % 12 === 0 ? (forest ? 3.24 : 4.491) : 0.836;
      base(wall, stone, 0, h / 2, 0, 1.194, h, 1.162);
      for (const y of [0.32, h - 0.117, h + 0.023]) {
        base(wall, y === h - 0.117 ? dark : stone, 0, y, 0, 1.364, 0.181, 1.327);
      }
      if (j % 12 === 0) {
        const cloth = group(wall, 0, 0, -0.748);
        cloth.rotation.y = PI;
        banner(cloth, c.f, 0, h - 0.376, 0, 1.226, min(3.36, h - 0.68));
        clad(cyl(wall, bronze, 0, h + 0.532, 0, 0.066, 0.38, 0.831, 8), inlay.weave);
      }
    }
  }
  for (let j = 0; j < 6; j++) {
    const angle = ((j + 0.38) * TAU) / 6,
      x = 10.247 * sin(angle),
      z = 10.247 * cos(angle);
    const pillar = group(p, x, 0, z);
    pillar.rotation.y = angle;
    for (const [y, r, h, col] of [
      [0.063, 0.576, 0.147, stone],
      [0.195, 0.467, 0.172, dark],
      [0.579, 0.328, 0.699, stone],
      [0.901, 0.431, 0.139, dark],
    ]) {
      clad(cyl(pillar, col, 0, y, 0, r, r, h, 8), inlay.sandstone);
    }
    cyl(pillar, '#2b2421', 0, 1.112, 0, 0.521, 0.236, 0.328, 13);
    cyl(pillar, bronze, 0, 1.221, 0, 0.504, 0.487, 0.047, 13);
    for (let i = 0; i < 8; i++) {
      const rad = (i * TAU) / 8;
      rod(pillar, dark, point(0.281, rad, 0.993), point(0.543, rad, 1.468), 0.045, 0.024, 6);
    }
    const height = 0.99 + rand() * 0.61;
    kindle(root, x, 1.219, z, 0.816, height, 'twig', 2.4 * j);
    shine(root, x, 1.396, z, '#ff9c43', 2.76, 0.302);
  }
  root.rotation.y = c.yaw - PI + 0.928;
  bakeCraft(p, 'hall');
  // Restrict both fighters to the clear rock inside the trimmed border.
  w.court = { x: c.x, z: c.z, y: c.y, limit, radius, root, foot: low - 1.917 };
  return w.court;
}

// Keep the wearing and rain response local to the arena floor. The same
// slate seams darken when saturated and break up the reflected sky.
function courtStone() {
  const mat = craftMat.clone();
  mat.userData.dispose = true;
  mat.userData.court = true;
  mat.onBeforeCompile = (s) => {
    craftMat.onBeforeCompile(s);
    s.uniforms.droplets = climate.time;
    s.uniforms.waterFilm = climate.wet;
    s.uniforms.vaultSky = { value: skyLibrary[2] };
    s.uniforms.spinLight = climate.light;
    s.fragmentShader =
      `
      uniform sampler2D vaultSky;
      uniform float droplets,waterFilm,spinLight;
    ` +
      s.fragmentShader
        .replace(
          'bump.xy*=show*distFade*.827;',
          `
      bump.xy*=.77;
      vec2 tile=vCraft.xz*vec2(.587,.841);
      vec2 fracture=facet(vCraft.xz*.379,12.).xy;
      vec2 floorUV=tile+fracture*.011;
      floorUV.x+=.5*mod(floor(floorUV.y),2.);
      vec2 joint=abs(fract(floorUV+.5)-.5);
      float crack=1.-smoothstep(.003,.011,min(joint.x,joint.y));
      vec2 pattern=floor(floorUV);
      float stain=fract(sin(dot(pattern,vec2(32.835,19.337)))*4569.221);
      vec3 bed=albedo(vCraft.xz*.116,12.);
      float puddle=smoothstep(.067,.25,bed.r*.66+v*.586+.17*waterFilm-.39*crack)*waterFilm;
      float abrasion=.864+.163*stain+.14*fracture.x;
      diffuseColor.rgb*=abrasion*(1.-.671*crack)*mix(vec3(.998),vec3(.468,.526,.571),puddle);
      bump.xy+=fracture*.216;
      if(waterFilm>.024){
        vec2 cell=fract(vCraft.xz*2.59);
        vec2 idx=floor(vCraft.xz*2.59);
        float cycle=fract(dot(vec2(.684,.194),sin(idx*15.317)));
        float phase=fract(droplets*.636+cycle);
        vec2 vRain=cell-.5-.241*vec2(sin(cycle*83.),cos(cycle*22.));
        float wave=length(vRain)-phase*.317;
        bump.xy+=vRain*(1.-phase)*exp(-317.*wave*wave)*sin(wave*96.)*puddle;
      }
    `
        )
        .replace(
          'roughnessFactor=clamp(.884-.25*v-.29*dampness,.313,.96);',
          `
      roughnessFactor=clamp(.876-.18*v-.53*puddle+.239*crack,.14,.98);
    `
        )
        .replace(
          '#include <opaque_fragment>',
          `
      if(puddle>.008){
        vec3 delta=reflect(-normalize(vViewPosition),normal);
        vec3 direction=inverseTransformDirection(delta,viewMatrix);
        vec2 skyV=vec2(.5+.159*atan(direction.x,direction.z),max(.523,.5+.318*asin(clamp(direction.y,-1.,1.))));
        vec3 veil=texture2D(vaultSky,skyV,2.3).rgb;
        float graze=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
        outgoingLight+=veil*vec3(.241,.352,.451)*(.064+.687*graze)*puddle*spinLight;
      }
      #include <opaque_fragment>
    `
        );
  };
  return mat;
}
