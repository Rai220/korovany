'use strict';
const T = THREE,
  PI = Math.PI,
  TAU = PI * 2,
  { sin, cos, abs, min, max, sqrt, floor, pow } = Math;
const $ = (id) => document.getElementById(id),
  clamp = (v, a, b) => min(b, max(a, v)),
  mix = (a, b, t) => a + (b - a) * t,
  vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z),
  dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
  angle = (a, b) => Math.atan2(b.x - a.x, b.z - a.z),
  turn = (a, b, t) => a + Math.atan2(sin(b - a), cos(b - a)) * t,
  smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
function rng(seed) {
  return () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function canvas(w, h) {
  let c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
function group(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  if (parent) parent.add(g);
  g.position.set(x, y, z);
  return g;
}
const mats = new Map(),
  geometries = new Map();
function mat(c) {
  if (c?.isMaterial) return c;
  if (!mats.has(c))
    mats.set(c, new T.MeshLambertMaterial({ color: c, side: T.DoubleSide, flatShading: true }));
  return mats.get(c);
}
function geo(key, create) {
  if (!geometries.has(key)) {
    const g = create();
    g.userData.shared = true;
    geometries.set(key, g);
  }
  return geometries.get(key);
}
function mesh(parent, g, c, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(g, mat(c));
  if (parent) parent.add(m);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}
function box(p, c, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
  const m = mesh(
    p,
    geo('box', () => new T.BoxGeometry(1, 1, 1)),
    c,
    x,
    y,
    z
  );
  m.scale.set(w, h, d);
  m.rotation.set(rx, ry, rz);
  return m;
}
function rock(p, c, x, y, z, w, h = w, d = w, sub = 0) {
  const m = mesh(
    p,
    geo('rock' + sub, () => new T.DodecahedronGeometry(1, sub)),
    c,
    x,
    y,
    z
  );
  m.scale.set(w, h, d);
  return m;
}
function cyl(p, c, x, y, z, top, bot, h, n = 8, depth = 1) {
  let r = max(top, bot) || 1,
    a = top / r,
    b = bot / r;
  const m = mesh(
    p,
    geo('cy' + [a, b, n], () => new T.CylinderGeometry(a, b, 1, n, 1)),
    c,
    x,
    y,
    z
  );
  m.scale.set(r, h, r * depth);
  return m;
}
function rod(p, c, a, b, r, s = r, n = 6) {
  let u = vec(...a),
    v = vec(...b),
    mid = u.clone().lerp(v, 0.5);
  const m = cyl(p, c, ...mid, s, r, max(0.0001, u.distanceTo(v)), n);
  m.quaternion.setFromUnitVectors(vec(0, 1, 0), v.sub(u).normalize());
  return m;
}
function line3(p, c, pts, r, n = 6) {
  for (let i = 1; i < pts.length; i++)
    rod(p, c, pts[i - 1], pts[i], Array.isArray(r) ? r[i - 1] : r, Array.isArray(r) ? r[i] : r, n);
}
function faces(p, c, arr) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(arr.flat(), 3));
  g.computeVertexNormals();
  return mesh(p, g, c);
}
function quad(p, c, a, b, d, e) {
  return faces(p, c, [a, b, d, a, d, e]);
}
// Rings can be offset to sculpt cloth, helmets and uneven tree trunks.
function lathe(p, c, rings, n = 10, phase = 0) {
  const pts = rings.map(([y, w, d = w, x = 0, z = 0]) =>
    Array.from({ length: n }, (_, i) => [
      x + w * sin((TAU * i) / n + phase),
      y,
      z + d * cos((TAU * i) / n + phase),
    ])
  );
  const a = [];
  for (let j = 1; j < pts.length; j++)
    for (let i = 0; i < n; i++) {
      const k = (i + 1) % n,
        l = pts[j - 1],
        u = pts[j];
      a.push(l[i], l[k], u[i], l[k], u[k], u[i]);
    }
  for (let i = 2; i < n; i++)
    a.push(pts[0][0], pts[0][i], pts[0][i - 1], pts.at(-1)[0], pts.at(-1)[i - 1], pts.at(-1)[i]);
  return faces(p, c, a);
}
// Bake rigid subassemblies once. One draw call per moving part, with vertex colours.
const vertexMat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, flatShading: true });
const edgeLight = { value: 1 };
vertexMat.onBeforeCompile = (shader) => {
  shader.uniforms.edgeLight = edgeLight;
  shader.uniforms.sunStrength = climate.light;
  shader.fragmentShader =
    'uniform float edgeLight, sunStrength;\n' +
    shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
    vec3 edgeNormal=normalize(normal);
    // Copper lanterns and amber panes stay visible after sunset.
    vec3 glowTone=vec3(1.,.491,.081);
    float hearth=1.-smoothstep(.03,.155,length(vColor.rgb-glowTone));
    outgoingLight+=vec3(1.,.431,.069)*hearth*(1.-sunStrength)*1.721;
    float edge=pow(1.-clamp(edgeNormal.z,0.,1.),2.65);
    float sunward=max(0.,dot(edgeNormal,normalize(vec3(-1.,.48,.04))));
    outgoingLight+=edgeLight*edge*(vec3(1.,.51,.098)*sunward*1.12+vec3(.019,.053,.066));
    #include <opaque_fragment>
  `
    );
};
function bake(p, material = vertexMat) {
  p.updateWorldMatrix(true, true);
  const inverse = p.matrixWorld.clone().invert(),
    v = vec(),
    m = new T.Matrix4(),
    pos = [],
    colors = [],
    ornaments = [],
    finishes = material === craftMat || material.userData.finishes ? [] : null;
  p.traverse((o) => {
    if (o.userData.hanging) {
      const item = o.userData.hanging;
      m.multiplyMatrices(inverse, o.matrixWorld);
      item.applyMatrix4(m);
      ornaments.push(item);
    }
    if (!o.isMesh) return;
    m.multiplyMatrices(inverse, o.matrixWorld);
    let g = o.geometry,
      idx = g.index,
      attr = g.attributes.position,
      col = g.attributes.color;
    const color = o.material.color;
    for (let i = 0; i < (idx ? idx.count : attr.count); i++) {
      const j = idx ? idx.getX(i) : i;
      v.fromBufferAttribute(attr, j).applyMatrix4(m);
      pos.push(v.x, v.y, v.z);
      if (finishes) finishes.push(o.userData.finish || 0);
      if (col) colors.push(col.getX(j) * color.r, col.getY(j) * color.g, col.getZ(j) * color.b);
      else colors.push(color.r, color.g, color.b);
    }
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  if (finishes) g.setAttribute('finishCode', new T.Uint8BufferAttribute(finishes, 1));
  g.computeVertexNormals();
  p.clear();
  const result = mesh(p, g, material);
  for (const item of ornaments) p.add(item);
  return result;
}
function disposeTree(p) {
  p.traverse((o) => {
    if (o.geometry && !o.geometry.userData.shared) {
      // The GPU release must also see the optional welded index buffer
      // when the most recent frame was on the non-indexed full mesh.
      const alt = spareIndices.get(o.geometry);
      if (alt) o.geometry.index = alt;
      o.geometry.dispose();
    }
    if (o.isInstancedMesh) o.dispose();
    if (o.userData.bespoke) o.skeleton?.dispose();
    if (o.material?.userData?.dispose) {
      o.material.map?.dispose();
      o.material.dispose();
    }
  });
  p.removeFromParent();
}
function shade(color, f) {
  return new T.Color(color).multiplyScalar(f).getHex();
}
function gradientBlob() {
  let c = canvas(64, 64),
    ctx = c.getContext('2d'),
    gr = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, '#fff');
  gr.addColorStop(0.25, '#fffb');
  gr.addColorStop(1, '#fff0');
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, 64, 64);
  return new T.CanvasTexture(c);
}
const blob = gradientBlob(),
  shadowMat = new T.MeshBasicMaterial({
    map: blob,
    transparent: true,
    opacity: 0.66,
    color: 0x1d1514,
    depthWrite: false,
  });
function shadow(p, w, d = w) {
  const m = mesh(
    p,
    geo('plane', () => new T.PlaneGeometry(1, 1)),
    shadowMat
  );
  m.rotation.x = -PI / 2;
  m.scale.set(w, d, 1);
  m.castShadow = m.receiveShadow = false;
  return m;
}
const factions = [
  {
    name: 'Лесная разведчица',
    desc: 'Защищайте лес и грабьте корованы',
    home: 'Серебролесье',
    color: '#79d695',
    tint: '#214f3a',
    crest: '#166048',
    x: -48,
    z: -48,
  },
  {
    name: 'Страж дворца',
    desc: 'Отразите натиск Чёрного форта',
    home: 'Дворец Солнца',
    color: '#8cc7ff',
    tint: '#243f60',
    crest: '#214e86',
    x: 48,
    z: -48,
  },
  {
    name: 'Владычица форта',
    desc: 'Соберите войско и возьмите дворец',
    home: 'Чёрный форт',
    color: '#ff8b76',
    tint: '#5a2a2a',
    crest: '#812639',
    x: 48,
    z: 48,
  },
  {
    name: 'Вольная наездница',
    desc: 'Спасите корован и убейте дракона Углекрыла',
    home: 'Вольный торг',
    crest: '#146774',
    tint: '#125c63',
    color: '#ffcf76',
    x: -48,
    z: 48,
  },
];
let renderer,
  scene,
  camera,
  clock = 0,
  menuView,
  world,
  game,
  ui;
let lowDetail = false,
  softwareGraphics = false;
let W = innerWidth,
  H = innerHeight;
function resize() {
  W = innerWidth;
  H = innerHeight;
  const economy = !!world && lowDetail;
  paintDetail.value = economy ? 0 : 1;
  renderer.shadowMap.enabled = !economy;
  renderer.setPixelRatio(
    min(
      devicePixelRatio,
      economy ? 1 : 1.75,
      Math.sqrt(
        (economy ? (softwareGraphics ? 538000 * max(0.762, budget.ratio) ** 2 : 975000) : 3100000) / (W * H)
      )
    )
  );
  renderer.setSize(W, H, false);
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
  if (menuView) menuView.resize();
}
function initRenderer() {
  renderer = new T.WebGLRenderer({
    canvas: $('scene'),
    alpha: true,
    antialias: false,
    powerPreference: 'high-performance',
  });
  const gl = renderer.getContext(),
    debug = gl.getExtension('WEBGL_debug_renderer_info');
  const adapter = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : '';
  softwareGraphics = lowDetail = /swiftshader|llvmpipe|software rasterizer/i.test(adapter);
  renderer.shadowMap.type = T.PCFShadowMap;
  scene = new T.Scene();
  camera = new T.PerspectiveCamera(44, W / H, 0.062, 883);
  resize();
  addEventListener('resize', resize);
}
