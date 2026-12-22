// Деревья: вблизи трёхмерные, вдали — картинки, снятые с тех же моделей. Плюс трава и камни.
import { THREE, G, rng, noise, clamp, sstep, TAU, lerp } from './core.js';
import { T } from './tex.js';
import * as W from './world.js';
import { air, AIR, CLOUD } from './gfx.js';
import { mergeGeometries } from '../vendor/three.min.js';

const V3 = THREE.Vector3;
const TYPES = [
  { n: 'spruce', leaf: 'leafPine', bark: 'bark', F: 19, r: 0.34 },
  { n: 'oak', leaf: 'leafOak', bark: 'bark', F: 14, r: 0.42 },
  { n: 'birch', leaf: 'leafBirch', bark: 'birch', F: 14, r: 0.24 },
  { n: 'dead', leaf: null, bark: 'bark', F: 10, r: 0.28 },
  { n: 'giant', leaf: 'leafOak', bark: 'bark', F: 32, r: 1.7 },
  { n: 'bush', leaf: 'leafOak', bark: 'bark', F: 3.4, r: 0 },
];
const VIEWS = 8;

function limb(a, b, r0, r1, seg = 7, vr = 1) { // усечённый конус между точками
  const d = new V3().subVectors(b, a), l = d.length(), g = new THREE.CylinderGeometry(r1, r0, l, seg, 1, true);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * vr, uv.getY(i) * l * 0.35);
  g.translate(0, l / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize())); g.translate(a.x, a.y, a.z); return g;
}
function card(c, s, rot, center, up = 0.35, w = 1) { // карточка листвы со «сферической» нормалью
  const g = new THREE.PlaneGeometry(s * w, s); g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(rot)); g.translate(c.x, c.y, c.z);
  const p = g.attributes.position, n = g.attributes.normal, v = new V3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).sub(center); v.normalize(); v.y += up; v.normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return g;
}
function shade(g, center, R) { const p = g.attributes.position, c = new Float32Array(p.count * 3), v = new V3(); for (let i = 0; i < p.count; i++) { const d = v.fromBufferAttribute(p, i).sub(center).length() / R, k = clamp(0.42 + d * 0.62, 0.4, 1.12); c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = k; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
function treeGeo(i) {
  const r = rng(700 + i * 13), bark = [], leaf = []; const e = (x, y, z) => new THREE.Euler(x, y, z, 'YXZ');
  const crown = (o, R, sy, n, sz) => { for (let k = 0; k < n; k++) { const a = r() * TAU, u = r() * 2 - 1, q = Math.pow(r(), 0.45), s = Math.sqrt(1 - u * u), p = new V3(o.x + Math.cos(a) * s * R * q, o.y + u * R * sy * q, o.z + Math.sin(a) * s * R * q); leaf.push(card(p, sz * (0.8 + r() * 0.5), e(r() * 1.2 - 0.6, r() * TAU, r() * TAU), o)); } };
  let C = new V3(0, 7, 0), R = 5;
  if (i === 0) {
    bark.push(limb(new V3(0, -0.4, 0), new V3(0, 17, 0), 0.36, 0.04, 8)); C = new V3(0, 8, 0); R = 8;
    for (let l = 0; l < 11; l++) { const t = l / 10, y = 3.5 + t * 12.2, len = (1 - t) * 4 + 0.9, n = 7 - Math.floor(t * 3); for (let k = 0; k < n; k++) { const a = k / n * TAU + l * 0.9 + r() * 0.3, d = 0.38 + t * 0.12; const g = new THREE.PlaneGeometry(len * 0.95, len * 1.25, 1, 2); const p = g.attributes.position; for (let q = 0; q < p.count; q++) { const v = p.getY(q) / (len * 1.25) + 0.5; p.setZ(q, -v * v * 0.22 * len + Math.abs(p.getX(q)) * -0.22); } g.translate(0, len * 0.6, 0); g.rotateX(Math.PI / 2 + d); g.rotateY(a); g.translate(0, y, 0); g.computeVertexNormals(); const nn = g.attributes.normal, vv = new V3(); for (let q = 0; q < nn.count; q++) { vv.set(p.getX(q), 1.6, p.getZ(q)).normalize(); nn.setXYZ(q, vv.x, vv.y, vv.z); } const c = new Float32Array(p.count * 3); for (let q = 0; q < p.count; q++) { const dd = Math.hypot(p.getX(q), p.getZ(q)) / len; c.fill(clamp(0.38 + dd * 0.7, 0, 1.1), q * 3, q * 3 + 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); leaf.push(g); } }
    leaf.push(shade(card(new V3(0, 16.9, 0), 2.6, e(0, 0, 0), C, 0.6, 0.6), C, 8), shade(card(new V3(0, 16.9, 0), 2.6, e(0, 1.57, 0), C, 0.6, 0.6), C, 8));
  } else if (i === 1 || i === 4) {
    const k = i === 4 ? 2.25 : 1, h = 4.6 * k; C = new V3(0, 8.4 * k, 0); R = 4.6 * k;
    bark.push(limb(new V3(0, -0.6, 0), new V3(0.1, h * 0.55, 0), 0.62 * k, 0.4 * k, 10, 2), limb(new V3(0.1, h * 0.55, 0), new V3(0, h * 1.35, 0.1), 0.4 * k, 0.24 * k, 8));
    for (let q = 0; q < 5; q++) { const a = q / 5 * TAU + r(); bark.push(limb(new V3(Math.cos(a) * 0.25 * k, 0.7 * k, Math.sin(a) * 0.25 * k), new V3(Math.cos(a) * 1.1 * k, -0.35, Math.sin(a) * 1.1 * k), 0.26 * k, 0.09 * k, 6)); }
    for (let b = 0; b < 8; b++) { const a = b / 8 * TAU + r() * 0.5, y = h * (0.75 + r() * 0.6), L = (2.4 + r() * 1.5) * k, m = new V3(Math.cos(a) * L * 0.55, y + L * 0.32, Math.sin(a) * L * 0.55), en = new V3(Math.cos(a) * L, y + L * (0.65 + r() * 0.3), Math.sin(a) * L); bark.push(limb(new V3(0, y, 0), m, 0.17 * k, 0.11 * k, 5), limb(m, en, 0.11 * k, 0.03 * k, 5)); crown(en, 1.9 * k, 0.75, i === 4 ? 20 : 11, 2.7 * k); }
    crown(C, 3.4 * k, 0.8, i === 4 ? 64 : 34, 3 * k); leaf.forEach(g => shade(g, C, R * 1.15));
  } else if (i === 2) {
    C = new V3(0, 7.8, 0); R = 4.4; const top = new V3(0.35, 12, 0.1); bark.push(limb(new V3(0, -0.4, 0), new V3(0.12, 6, 0), 0.22, 0.14, 8), limb(new V3(0.12, 6, 0), top, 0.14, 0.03, 6));
    for (let b = 0; b < 13; b++) { const a = b * 2.4, y = 3.8 + b * 0.62, L = 2.3 - Math.abs(b - 4) * 0.13, en = new V3(Math.cos(a) * L, y + L * 0.7, Math.sin(a) * L); bark.push(limb(new V3(0.1, y, 0), en, 0.06, 0.015, 4)); crown(en, 1.15, 0.95, 5, 1.9); crown(new V3(en.x * 1.1, en.y - 0.9, en.z * 1.1), 0.8, 1.2, 2, 1.6); }
    crown(new V3(0.3, 11.6, 0), 1.2, 1, 7, 1.8); leaf.forEach(g => shade(g, C, 5));
  } else if (i === 3) {
    const grow = (p, d, L, rad, n) => { const q = p.clone().addScaledVector(d, L); bark.push(limb(p, q, rad, rad * 0.62, 6)); if (n) for (let k = 0; k < (n > 2 ? 3 : 2); k++) grow(q, d.clone().add(new V3(r() * 1.7 - 0.85, r() * 0.5, r() * 1.7 - 0.85)).normalize(), L * (0.6 + r() * 0.2), rad * 0.6, n - 1); };
    grow(new V3(0, -0.4, 0), new V3(0.08, 1, 0.05).normalize(), 3.2, 0.32, 4);
  } else { C = new V3(0, 0.6, 0); crown(new V3(0, 0.75, 0), 1.05, 0.62, 13, 1.35); leaf.forEach(g => shade(g, C, 1.5)); bark.push(limb(new V3(0, -0.2, 0), new V3(0, 0.7, 0), 0.05, 0.03, 4)); }
  bark.forEach(g => { if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); });
  return { bark: mergeGeometries(bark), leaf: leaf.length ? mergeGeometries(leaf.map(g => g.index ? g : g)) : null };
}

const DITHER = 'float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}\n';
export const FU = { uCam: { value: new V3() }, uD0: { value: 48 }, uD1: { value: 62 }, uSun: { value: new V3(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uGnd: { value: new THREE.Color() } };
const NRM = '#ifdef DOUBLE_SIDED\nfloat faceDirection = 1.0;\n#else\nfloat faceDirection = 1.0;\n#endif\nvec3 normal = normalize( vNormal );\nvec3 nonPerturbedNormal = normal;';

// листья светятся на просвет, если смотреть против солнца
const LIT = 'vec3 vw=-normalize(vViewPosition); vec3 sv=(viewMatrix*vec4(uSunD,0.)).xyz; float tl=pow(max(dot(vw,sv),0.),3.); outgoingLight+=diffuseColor.rgb*vec3(1.05,1.1,.45)*uSunC*tl*.22;\n#include <opaque_fragment>';
function nearMat(o, wind) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, ...o });
  m.onBeforeCompile = s => {
    air(s); Object.assign(s.uniforms, { uSunC: FU.uSunC, uCam: FU.uCam, uD0: FU.uD0, uD1: FU.uD1, uT: W.U.time });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uCam; uniform float uD0,uD1,uT; varying float vFd;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 io = instanceMatrix[3].xyz; vFd = smoothstep(uD0,uD1,distance(io.xz,uCam.xz));
      ${wind ? 'float ph=uT*1.6+io.x*.3+io.z*.21; transformed.xz += vec2(sin(ph+position.y*.5),cos(ph*.8+position.x))*.012*position.y + sin(uT*3.7+position.zx*2.)*.03;' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFd; uniform vec3 uSunC;\n' + DITHER)
      .replace('#include <map_fragment>', 'if(vFd>0. && ign(gl_FragCoord.xy)<vFd) discard;\n#include <map_fragment>');
    if (wind) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', NRM).replace('#include <opaque_fragment>', LIT);
  };
  return m;
}

let trees = [], cellMap = new Map(), near = [], types = [];
const CELL = 20, key = (i, j) => i * 1000 + j;
export const treeCount = () => trees.length;

function placeTrees() {
  const r = rng(4242), S = 5.1; trees = [];
  const add = (t, x, z, s) => { const y = W.heightAt(x, z) - 0.05; trees.push({ t, x, y, z, s, rot: r() * TAU, tint: 0.82 + r() * 0.36, hue: r() }); };
  for (const g of G.giants || []) { add(4, g.x, g.z, g.s); }
  for (let z = -585; z < 585; z += S) for (let x = -585; x < 585; x += S) {
    const px = x + r() * S * 0.95, pz = z + r() * S * 0.95, q = r(), ty = r(), sz = r();
    const f = W.forestAt(px, pz), e = W.elfW(px, pz); if (q > Math.pow(f, 1.4) * 0.86 + 0.012) continue;
    if (W.roadDist(px, pz) < 4.2 || Math.abs(px - W.riverX(pz)) < 11) continue;
    const h = W.heightAt(px, pz), n = W.normalAt(px, pz); if (n.y < 0.8 || h > 78) continue;
    const pal = W.SITES.palace; if (Math.max(Math.abs(px - pal.x), Math.abs(pz - pal.z)) < 74) continue;
    const p = { x: px, z: pz }; if (W.resolve(p, 1.6, h, 3)) continue;
    let bad = false; for (const k in W.SITES) { const s = W.SITES[k]; if (Math.hypot(px - s.x, pz - s.z) < (k === 'village' ? 34 : k === 'elf' ? 27 : s.r)) bad = true; } if (bad) continue;
    const vil = px < 0 && pz < 0; let t;
    if (vil) t = ty < 0.42 ? 3 : 0; else if (e > 0.5) t = ty < 0.5 ? 0 : ty < 0.86 ? 1 : 2; else if (pz < 0) t = ty < 0.45 ? 2 : ty < 0.8 ? 1 : 0; else t = ty < 0.55 ? 1 : ty < 0.9 ? 2 : 0;
    add(t, px, pz, t === 3 ? 0.7 + sz * 0.6 : 0.78 + sz * 0.62);
    if (e > 0.3 && r() < 0.5 || r() < 0.2) { const bx = px + r() * 4 - 2, bz = pz + r() * 4 - 2; if (W.roadDist(bx, bz) > 4) add(5, bx, bz, 0.6 + r() * 0.9); }
  }
  for (const t of trees) {
    const R = TYPES[t.t].r * t.s; if (R) W.addCyl(t.x, t.z, R, t.y - 1, t.y + 7 * t.s, { thin: t.t !== 4 });
    const k = key(Math.floor((t.x + 600) / CELL), Math.floor((t.z + 600) / CELL)); let c = cellMap.get(k); if (!c) cellMap.set(k, c = []); c.push(t);
  }
}

function bakeImpostors(renderer) {
  const S = 256, w = S * VIEWS, h = S * TYPES.length;
  const mk = () => new THREE.WebGLRenderTarget(w, h, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  const A = mk(), Nn = mk(), sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  const mat = map => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { map: { value: map }, mode: { value: 0 } }, vertexShader: 'attribute vec3 color; varying vec2 vu; varying vec3 vn; varying vec3 vc; void main(){vu=uv;vc=color;vn=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform sampler2D map; uniform int mode; varying vec2 vu; varying vec3 vn; varying vec3 vc; void main(){vec4 t=texture2D(map,vu); if(t.a<.4) discard; gl_FragColor = mode==0? vec4(pow(clamp(t.rgb*vc,0.,1.),vec3(1./2.2)),1.) : vec4(normalize(vn)*.5+.5,1.);}' });
  const oldC = new THREE.Color(); renderer.getClearColor(oldC); const oa = renderer.getClearAlpha(), ot = renderer.toneMapping, ac = renderer.autoClear; renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = false;
  for (const [rt, mode] of [[A, 0], [Nn, 1]]) {
    renderer.setRenderTarget(rt); rt.scissorTest = false; rt.viewport.set(0, 0, w, h); renderer.setClearColor(0x000000, 0); renderer.clear();
    types.forEach((ty, i) => {
      sc.clear(); for (const p of ['bark', 'leaf']) if (ty.geo[p]) { const m = mat(T[TYPES[i][p]]); m.uniforms.mode.value = mode; sc.add(new THREE.Mesh(ty.geo[p], m)); }
      const F = TYPES[i].F; cam.left = -F / 2; cam.right = F / 2; cam.top = F * 0.97; cam.bottom = -F * 0.03; cam.updateProjectionMatrix();
      for (let v = 0; v < VIEWS; v++) { const a = v / VIEWS * TAU; cam.position.set(Math.sin(a) * 60, 0, Math.cos(a) * 60); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); rt.viewport.set(v * S, i * S, S, S); renderer.setRenderTarget(rt); renderer.render(sc, cam); }
    });
  }
  renderer.setRenderTarget(null); renderer.setClearColor(oldC, oa); renderer.toneMapping = ot; renderer.autoClear = ac;
  return [A.texture, Nn.texture];
}

function buildFar(scene, renderer) {
  const [A, Nn] = bakeImpostors(renderer), g = new THREE.InstancedBufferGeometry(), n = trees.length;
  g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const a = new Float32Array(n * 4), b = new Float32Array(n * 4);
  trees.forEach((t, i) => { a.set([t.x, t.y, t.z, TYPES[t.t].F * t.s], i * 4); b.set([t.rot, t.t, t.tint, t.hue], i * 4); });
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...FU, ...AIR, tA: { value: A }, tN: { value: Nn } },
    vertexShader: `attribute vec4 iA; attribute vec4 iB; uniform vec3 uCam; uniform float uD0,uD1; varying vec2 vU; varying float vFd; varying float vTi; varying vec3 vR; varying vec3 vB; varying float vH; varying float vCl;
    ${CLOUD}
    #include <fog_pars_vertex>
    void main(){ vec2 d=uCam.xz-iA.xz; float L=length(d); vFd=smoothstep(uD0,uD1,L); vec2 q=d/max(L,.01); vR=vec3(q.y,0.,-q.x); vB=vec3(q.x,0.,q.y);
      float az=atan(q.x,q.y)-iB.x; float v=mod(floor(az/6.2831853*${VIEWS}.+.5)+${VIEWS * 4}.,${VIEWS}.);
      vec3 p=iA.xyz+vR*position.x*iA.w+vec3(0.,(position.y*1.-.03)*iA.w,0.); if(vFd<=0. || (iB.y>4.5 && L>190.)) p=vec3(0.,-9999.,0.);
      vU=vec2((v+clamp(position.x+.5,.004,.996))/${VIEWS}.,(iB.y+clamp(position.y,.004,.996))/${TYPES.length}.); vTi=iB.z; vH=iB.w; vCl=cloudSh(iA.xz);
      vec4 mvPosition=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
    }`,
    fragmentShader: `uniform sampler2D tA,tN; uniform vec3 uSun,uSunC,uSky,uGnd; varying vec2 vU; varying float vFd,vTi,vH,vCl; varying vec3 vR,vB;
    #include <common>
    #include <fog_pars_fragment>
    ${DITHER}
    void main(){ if(ign(gl_FragCoord.xy)>=vFd) discard; vec4 t=texture2D(tA,vU); if(t.a<.42) discard; vec3 c=pow(t.rgb/t.a,vec3(2.2)); vec4 nt=texture2D(tN,vU); vec3 nn=nt.xyz/max(nt.a,.01)*2.-1.; vec3 n=normalize(vR*nn.x+vec3(0.,1.,0.)*nn.y+vB*nn.z);
      c*=vTi*mix(vec3(1.),vec3(1.18,1.02,.72),vH*.55);
      vec3 l=uSunC*max(dot(n,uSun),0.)*.85+mix(uGnd,uSky,n.y*.5+.5); float tl=pow(max(dot(vFogW/max(vFogDepth,.01),uSunD),0.),3.); gl_FragColor=vec4(c*l*RECIPROCAL_PI*vCl+c*vec3(1.05,1.1,.45)*uSunC*tl*.2,1.);
      #include <fog_fragment>
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; scene.add(mesh); G.farTrees = mesh;
}

export function buildFlora(scene, renderer) {
  placeTrees();
  types = TYPES.map((ty, i) => ({ geo: treeGeo(i) }));
  const CAP = [900, 900, 500, 260, 14, 1000];
  TYPES.forEach((ty, i) => {
    const e = { n: 0, meshes: [] };
    for (const p of ['bark', 'leaf']) if (types[i].geo[p]) {
      const mt = p === 'bark' ? nearMat({ map: T[ty.bark], normalMap: ty.bark === 'bark' ? T.barkN : null }) : nearMat({ map: T[ty.leaf], alphaTest: 0.42, side: THREE.DoubleSide }, true);
      const m = new THREE.InstancedMesh(types[i].geo[p], mt, CAP[i]); m.frustumCulled = false; m.castShadow = i !== 5; m.receiveShadow = true; m.count = 0; m.setColorAt(0, new THREE.Color(1, 1, 1)); scene.add(m); e.meshes.push(m);
    }
    e.cap = CAP[i]; near.push(e);
  });
  buildFar(scene, renderer); buildGrass(scene); buildRocks(scene);
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new V3(), _p = new V3(), _c = new THREE.Color(), UP = new V3(0, 1, 0); let lx = 1e9, lz = 1e9;
let lyaw = 9; const _f = new V3();
/** Ближние деревья: только те, что в кадре или рядом (рядом нужны для теней). */
export function updateFlora(cam, force) {
  FU.uCam.value.copy(cam); G.camera.getWorldDirection(_f); const fl = Math.hypot(_f.x, _f.z), yaw = fl > .3 ? Math.atan2(_f.x, _f.z) : lyaw;
  if (!force && Math.hypot(cam.x - lx, cam.z - lz) < 3 && Math.abs(Math.atan2(Math.sin(yaw - lyaw), Math.cos(yaw - lyaw))) < .1) return; lx = cam.x; lz = cam.z; lyaw = yaw;
  const D = FU.uD1.value + 4, D2 = D * D, R = Math.ceil(D / CELL), ci = Math.floor((cam.x + 600) / CELL), cj = Math.floor((cam.z + 600) / CELL), fx = Math.sin(yaw), fz = Math.cos(yaw), hv = Math.atan(Math.tan(G.camera.fov * .00873) * G.camera.aspect) + .32, cs = Math.abs(_f.y) > .75 ? -2 : Math.cos(Math.min(hv, 3));
  for (const e of near) e.n = 0;
  for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) {
    const c = cellMap.get(key(i, j)); if (!c) continue;
    for (const t of c) { const dx = t.x - cam.x, dz = t.z - cam.z, d2 = dx * dx + dz * dz; if (d2 > D2) continue; if (d2 > 500 && t.t !== 4 && (dx * fx + dz * fz) < cs * Math.sqrt(d2)) continue; const e = near[t.t]; if (e.n >= e.cap) continue;
      if (!t.m) { _m.compose(_p.set(t.x, t.y, t.z), _q.setFromAxisAngle(UP, t.rot), _s.setScalar(t.s)); t.m = new Float32Array(_m.elements); t.c = [t.tint * (1 + .1 * t.hue), t.tint * (1 + .01 * t.hue), t.tint * (1 - .15 * t.hue)]; }
      for (const m of e.meshes) { m.instanceMatrix.array.set(t.m, e.n * 16); m.instanceColor.array.set(t.c, e.n * 3); } e.n++; }
  }
  for (const e of near) for (const m of e.meshes) { m.count = e.n; m.visible = e.n > 0; if (!e.n) continue; for (const [at, k] of [[m.instanceMatrix, 16], [m.instanceColor, 3]]) { at.clearUpdateRanges(); at.addUpdateRange(0, e.n * k); at.needsUpdate = true; } }
}
export function setTreeDistance(d) { FU.uD0.value = d * 0.76; FU.uD1.value = d; lx = 1e9; }

// ---------- Трава, цветы и папоротник ----------
const LAY = []; let gq = 1;
export function setGrass(frac) { gq = frac; for (const l of LAY) { l.g.instanceCount = Math.floor(l.n * frac); l.m.visible = frac > 0; } }
function buildGrass(scene) {
  const ht = new THREE.DataTexture(W.HMAP, W.N, W.N, THREE.RedFormat, THREE.FloatType); ht.needsUpdate = true; const tuft = (w, h, n) => mergeGeometries(Array.from({ length: n }, (_, i) => { const p = new THREE.PlaneGeometry(w, h); p.translate(0, h * .44, 0); p.rotateY(i * Math.PI / n); return p; }));
  // dens: выражение плотности по карте sp (g — лес, a — трава)
  const layer = (map, base, N, LL, dens, tint, size) => {
    const g = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const k of ['position', 'uv', 'normal']) g.setAttribute(k, base.attributes[k]);
    const r = rng(5 + N), o = new Float32Array(N * 4); for (let i = 0; i < N * 4; i++) o[i] = r(); g.setAttribute('iO', new THREE.InstancedBufferAttribute(o, 4)); g.instanceCount = N;
    const m = new THREE.MeshLambertMaterial({ map, alphaTest: .36, side: THREE.DoubleSide });
    m.customProgramCacheKey = () => 'grass' + N;
    m.onBeforeCompile = s => {
      air(s); Object.assign(s.uniforms, { uCam: FU.uCam, uSunC: FU.uSunC, uT: W.U.time, tH: { value: ht }, tS: { value: G.splatTex } });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 iO; uniform vec3 uCam; uniform float uT; uniform sampler2D tH; uniform sampler2D tS; varying vec3 vTint; varying float vGy; const float LL=${LL.toFixed(1)};
      ${CLOUD}
      float wv0(vec2 p){return smoothstep(50.,-130.,p.x)*smoothstep(30.,-150.,p.y);}
      float hAt(vec2 p){ vec2 f=clamp((p+600.)/2.,0.,599.9); ivec2 i=ivec2(f); vec2 u=f-vec2(i); return mix(mix(texelFetch(tH,i,0).r,texelFetch(tH,i+ivec2(1,0),0).r,u.x),mix(texelFetch(tH,i+ivec2(0,1),0).r,texelFetch(tH,i+ivec2(1,1),0).r,u.x),u.y);}`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=vec3(0.,1.,0.);')
        .replace('#include <begin_vertex>', `
      vec2 wp = mod(iO.xy*LL-uCam.xz,LL)-LL*.5+uCam.xz; vec4 sp=texture2D(tS,(wp+600.)/1200.); float dd=distance(wp,uCam.xz); float cl=cn(wp*.09)*.7+cn(wp*.31)*.3;
      float k = step(iO.z*.95+.03,${dens})*(.65+iO.w*.75)*(1.-smoothstep(LL*.36,LL*.49,dd))*${size.toFixed(2)};
      float a=iO.w*40.; mat2 rr=mat2(cos(a),-sin(a),sin(a),cos(a)); vec3 q=position; q.xz=rr*q.xz; q*=vec3(k,k*(.75+iO.z*.6),k);
      float gust=cn(wp*.05-vec2(uT*.7,uT*.3)); float w=(sin(uT*2.+wp.x*.35+wp.y*.27)*.07+gust*.22)+sin(uT*4.3+wp.x)*.03; float by=max(position.y,0.); q.x+=w*by*k*1.5; q.z+=w*by*k*.7;
      vec2 aw=wp-uCam.xz; vec3 transformed=vec3(wp.x+q.x,(k>0.?hAt(wp):-999.)+q.y,wp.y+q.z); vGy=uv.y;
      float wv=smoothstep(50.,-130.,wp.x)*smoothstep(30.,-150.,wp.y), we=smoothstep(10.,-70.,wp.x)*smoothstep(-20.,60.,wp.y), wh=smoothstep(-20.,60.,wp.x)*smoothstep(-30.,80.,wp.y);
      vTint=${tint}; vTint*=(.8+iO.z*.4)*cloudSh(wp);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint; varying float vGy; uniform vec3 uSunC;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb*=vTint*(.42+.75*vGy);').replace('#include <normal_fragment_begin>', NRM).replace('#include <opaque_fragment>', LIT.replace('*.22', '*.3*vGy'));
    };
    const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.receiveShadow = true; scene.add(me); LAY.push({ g, m: me, n: N });
  };
  const GT = 'mix(mix(mix(vec3(.9,1.,.66),vec3(1.12,1.04,.62),wh),vec3(.66,.9,.56),we),vec3(1.05,.9,.72),wv)';
  layer(T.blade, tuft(1, .5, 3), 30000, 70, 'sp.a*mix(1.,.72,sp.g)*(.55+cl*.8)', GT, 1);
  layer(T.flowers, tuft(.8, .62, 2), 5200, 76, 'sp.a*(1.-sp.g*.7)*smoothstep(.56,.72,cl)*(1.-wv0(wp))*.85', 'vec3(1.05)', .7);
  layer(T.fern, tuft(1.5, .9, 2), 4200, 76, 'smoothstep(.25,.6,sp.g)*sp.a*smoothstep(.42,.6,cl)*(1.-wv0(wp))', 'mix(vec3(.95,1.05,.8),vec3(.75,.95,.7),we)', 1);
}

// ---------- Камни ----------
function buildRocks(scene) {
  const r = rng(99), mats = new THREE.MeshLambertMaterial({ map: T.rock, vertexColors: true });
  for (let v = 0; v < 3; v++) {
    const [g, small] = [3, 1].map(det => { const g = new THREE.IcosahedronGeometry(1, det), p = g.attributes.position, c = new Float32Array(p.count * 3), q = new V3();
    for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); const k = 0.82 + noise(q.x * 1.3 + v * 9, q.y * 1.3 + q.z * 1.7) * 0.42; q.multiplyScalar(k); q.y *= 0.72; const f = Math.round(q.y * 5) / 5; q.y = lerp(q.y, f, 0.5); p.setXYZ(i, q.x, q.y, q.z); c.fill(0.72 + q.y * 0.35, i * 3, i * 3 + 3); }
    g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; });
    const list = [];
    for (let k = 0; k < 2600 && list.length < 230; k++) { const x = r.range(-570, 570), z = r.range(-570, 570), vil = x < 30 && z < 0; if (!vil && r() < 0.72) continue; if (W.roadDist(x, z) < 6) continue; const h = W.heightAt(x, z), s = Math.pow(r(), 3) * 3.2 + 0.35, pp = { x, z }; let bad = false; for (const q of Object.values(W.SITES)) if (Math.hypot(x - q.x, z - q.z) < q.r + 6) bad = true; if (bad || W.resolve(pp, s, h, 2)) continue; list.push([x, h, z, s, r() * TAU]); if (s > 0.8) W.addCyl(x, z, s * 0.85, h - 2, h + s * 0.62); }
    // по участкам 200×200 м: вне кадра и вне тени камни не рисуются; мелочь тени не даёт
    const cells = new Map(); for (const o of list) { const k = Math.floor(o[0] / 200) * 100 + Math.floor(o[2] / 200) + (o[3] > .9 ? .5 : 0); (cells.get(k) || cells.set(k, []).get(k)).push(o); }
    for (const [k, L] of cells) { const m = new THREE.InstancedMesh(k % 1 ? g : small, mats, L.length); L.forEach(([x, h, z, s, a], i) => m.setMatrixAt(i, _m.compose(_p.set(x, h + s * 0.08, z), _q.setFromAxisAngle(UP, a), _s.set(s * (0.9 + (a % 0.4)), s, s)))); m.castShadow = !!(k % 1); m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m); }
  }
}
