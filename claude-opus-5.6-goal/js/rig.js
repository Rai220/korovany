// Скелетные модели людей, эльфов, лошадей: геометрия, анимация, отсечение конечностей и протезы.
import { THREE, G, clamp, lerp, TAU, rng, pick, rand, sstep } from './core.js';
import { air } from './gfx.js';
import { T } from './tex.js';
const V3 = THREE.Vector3;

export let MCHAR;
export function initRigMaterial() {
  MCHAR = new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0xaab4c4, shininess: 38 });
  MCHAR.onBeforeCompile = s => {
    air(s); s.uniforms.tDet = { value: T.detail };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float mt; varying float vMt; varying vec3 vBp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMt=mt; vBp=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vMt; varying vec3 vBp; uniform sampler2D tDet; uniform vec3 uZen,uHor;').replace('#include <color_fragment>', '#include <color_fragment>\nfloat de=texture2D(tDet,vBp.xy*vec2(2.6,2.6)+vBp.z*1.7).r; float de2=texture2D(tDet,vBp.zy*.7+.3).r; diffuseColor.rgb*=mix(.72+de*.56,.9+de*.2,min(vMt*1.4,1.))*(.86+de2*.28);').replace('#include <opaque_fragment>', 'float rm=pow(1.-max(dot(normal,normalize(vViewPosition)),0.),3.); vec3 nw=(vec4(normal,0.)*viewMatrix).xyz; vec3 rf=(vec4(reflect(-normalize(vViewPosition),normal),0.)*viewMatrix).xyz; vec3 env=mix(uHor*.35,mix(uHor,uZen,clamp(rf.y,0.,1.)),smoothstep(-.25,.2,rf.y)); outgoingLight+=rm*(uSunG*.32+uZen*.28)*(.4+.6*max(nw.y+.4,0.))+env*diffuseColor.rgb*min(vMt,1.)*.85;\n#include <opaque_fragment>').replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>').replace('#include <specularmap_fragment>', 'float specularStrength = vMt;');
  };
}

// ---------- Построитель скиновой геометрии ----------
const _c = new THREE.Color();
class Skin {
  constructor() { this.parts = []; }
  add(g, col, mt, weights) { // weights(x,y,z) → [[кость,вес],...]
    if (g.index) g = g.toNonIndexed ? g : g; const p = g.attributes.position, n = p.count, c = new Float32Array(n * 3), m = new Float32Array(n), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); _c.set(typeof col === 'function' ? col(x, y, z) : col); c[i * 3] = _c.r; c[i * 3 + 1] = _c.g; c[i * 3 + 2] = _c.b; m[i] = typeof mt === 'function' ? mt(x, y, z) : mt || 0; const w = typeof weights === 'function' ? weights(x, y, z) : [[weights, 1]]; let s = 0; for (const q of w) s += q[1]; w.forEach((q, k) => { si[i * 4 + k] = q[0]; sw[i * 4 + k] = q[1] / (s || 1); }); }
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('mt', new THREE.BufferAttribute(m, 1)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); this.parts.push(g); return this;
  }
  /** Труба по точкам [x,y,z,rx,rz]; сечения перпендикулярны пути. */
  tube(pts, col, w, o = {}) {
    const S = o.seg || 12, pos = [], ix = [], t = new V3(), sd = new V3(1, 0, 0), ot = new V3(), n = pts.length;
    const ring = (p, a, b) => { for (let k = 0; k < S; k++) { const q = k / S * TAU, cx = Math.cos(q), sz = Math.sin(q), e = o.sq || 1; const u = Math.sign(cx) * Math.abs(cx) ** e, v = Math.sign(sz) * Math.abs(sz) ** e; pos.push(p[0] + sd.x * u * a + ot.x * v * b, p[1] + ot.y * v * b, p[2] + ot.z * v * b); } };
    for (let i = 0; i < n; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; t.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); ot.crossVectors(t, sd).normalize(); ring(pts[i], pts[i][3], pts[i][4] ?? pts[i][3]); if (i) for (let k = 0; k < S; k++) { const A = (i - 1) * S + k, B = (i - 1) * S + (k + 1) % S, C = A + S, D = B + S; o.inside ? ix.push(A, C, B, B, C, D) : ix.push(A, B, C, B, D, C); } }
    if (o.cap !== false) for (const [e, f] of [[0, 1], [n - 1, 0]]) { const c = pos.length / 3; pos.push(pts[e][0], pts[e][1], pts[e][2]); for (let k = 0; k < S; k++) { const A = e * S + k, B = e * S + (k + 1) % S; f ? ix.push(c, B, A) : ix.push(c, A, B); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); return this.add(g, col, o.mt, w);
  }
  ball(x, y, z, r, col, bone, o = {}) { const g = new THREE.SphereGeometry(1, o.seg || 10, o.seg2 || 8, 0, TAU, o.t0 || 0, o.t1 || Math.PI); g.scale(o.sx || r, o.sy || r, o.sz || r); if (o.rx) g.rotateX(o.rx); if (o.rz) g.rotateZ(o.rz); g.translate(x, y, z); return this.add(g, col, o.mt, bone); }
  box(w, h, d, x, y, z, col, bone, o = {}) { const g = new THREE.BoxGeometry(w, h, d); if (o.rx) g.rotateX(o.rx); if (o.rz) g.rotateZ(o.rz); if (o.ry) g.rotateY(o.ry); g.translate(x, y, z); return this.add(g, col, o.mt, bone); }
  cone(r0, r1, h, x, y, z, col, bone, o = {}) { const g = new THREE.CylinderGeometry(r1, r0, h, o.seg || 8); g.translate(0, h / 2, 0); if (o.rx) g.rotateX(o.rx); if (o.rz) g.rotateZ(o.rz); if (o.ry) g.rotateY(o.ry); g.translate(x, y, z); return this.add(g, col, o.mt, bone); }
  build() {
    let n = 0, m = 0; for (const g of this.parts) { n += g.attributes.position.count; m += g.index ? g.index.count : g.attributes.position.count; }
    const out = new THREE.BufferGeometry(), A = { position: 3, normal: 3, color: 3, mt: 1, skinIndex: 4, skinWeight: 4 }; const ix = new Uint32Array(m);
    for (const k in A) out.setAttribute(k, new THREE.BufferAttribute(k === 'skinIndex' ? new Uint16Array(n * 4) : new Float32Array(n * A[k]), A[k]));
    let o = 0, q = 0; for (const g of this.parts) { for (const k in A) out.attributes[k].array.set(g.attributes[k].array, o * A[k]); const c = g.attributes.position.count; if (g.index) for (let i = 0; i < g.index.count; i++) ix[q++] = g.index.getX(i) + o; else for (let i = 0; i < c; i++) ix[q++] = i + o; o += c; }
    out.setIndex(new THREE.BufferAttribute(ix, 1)); return out;
  }
}

// ---------- Гуманоид ----------
export const B = { hips: 0, spine: 1, chest: 2, head: 3, uaL: 4, laL: 5, haL: 6, uaR: 7, laR: 8, haR: 9, thL: 10, shL: 11, foL: 12, thR: 13, shR: 14, foR: 15, cape: 16 };
const REST = [[0, .96, 0, -1], [0, 1.06, 0, 0], [0, 1.28, 0, 1], [0, 1.53, .005, 2], [.205, 1.45, 0, 2], [.205, 1.17, 0, 4], [.205, .92, 0, 5], [-.205, 1.45, 0, 2], [-.205, 1.17, 0, 7], [-.205, .92, 0, 8], [.1, .92, 0, 0], [.1, .5, 0, 10], [.1, .09, 0, 11], [-.1, .92, 0, 0], [-.1, .5, 0, 13], [-.1, .09, 0, 14], [0, 1.44, -.12, 2]];
const bl = (y, a, b, lo, hi) => { const t = sstep(lo, hi, y); return [[a, 1 - t], [b, t]]; };

function humanGeo(o) {
  const s = new Skin(), k = o.bulk || 1, F = o.female, sk = o.skin, mtA = o.armor === 'plate' ? 1 : o.armor === 'chain' ? .55 : .05, r = rng(o.seed || 1);
  const torsoW = (x, y) => y < 1.1 ? bl(y, 0, 1, .98, 1.12) : bl(y, 1, 2, 1.18, 1.34);
  const T = (e = 0) => [[0, .84, 0, .12 * k + e, .1 * k + e], [0, .92, 0, .162 * k + e, .118 * k + e], [0, 1.02, 0, (F ? .15 : .155) * k + e, .112 * k + e], [0, 1.12, .004, (F ? .128 : .15) * k + e, .104 * k + e], [0, 1.24, .008, (F ? .15 : .175) * k + e, .12 * k + e], [0, 1.35, .012, (F ? .168 : .196) * k + e, (F ? .138 : .13) * k + e], [0, 1.43, .002, (F ? .165 : .19) * k + e, .108 * k + e], [0, 1.49, -.004, .115 * k + e, .078 * k + e], [0, 1.52, -.002, .062 + e * .4, .06 + e * .4]];
  const front = o.tabard !== undefined ? (x, y, z) => Math.abs(x) < .085 && y < 1.42 ? (Math.abs(x) < .018 || Math.abs(y - 1.3) < .02 ? o.trim : o.tabard) : o.torso : o.torso;
  s.tube(T(), front, torsoW, { seg: 18, mt: (x, y) => o.tabard !== undefined && Math.abs(x) < .085 ? 0 : mtA });
  if (o.armor === 'plate' || o.armor === 'leather') s.tube(T(.016).slice(3, 8), o.armor === 'plate' ? o.metal : o.torso2 || o.torso, torsoW, { seg: 18, mt: o.armor === 'plate' ? 1 : .15, cap: false });
  if (o.tabard !== undefined) s.tube(T(.024).slice(3, 7).map(p => [p[0], p[1], p[2] + .008, .09, p[4] + .004]), (x, y, z) => Math.hypot(x, (y - 1.3) * 1) < .042 ? o.trim : Math.abs(x) > .07 ? o.trim : o.tabard, torsoW, { seg: 14, cap: false });
  s.tube([[0, 1.0, 0, .166 * k, .124 * k], [0, 1.05, 0, .166 * k, .124 * k]], o.belt || 0x3a2616, torsoW, { seg: 18, cap: false, mt: .2 }); s.box(.05, .045, .02, 0, 1.025, .126 * k, o.trim || 0xc9a040, 0, { mt: 1 });
  if (o.belly) s.ball(0, 1.12, .05, 1, o.torso, 1, { sx: .17 * k, sy: .16, sz: .15 * k, seg: 14 });
  // подол рубахи/кафтана
  const sl = o.skirt || .28, y1 = 1.0 - sl, fl = o.flare ?? (F ? .15 : .06); const skW = (x, y) => { const t = sstep(1, y1, y) * .85; const L = clamp(x / .22 + .5, 0, 1); return [[0, 1 - t], [10, t * L], [13, t * (1 - L)]]; };
  s.tube([[0, 1.03, 0, .165 * k, .122 * k], [0, .92, 0, .182 * k, .138 * k], [0, (1 + y1) / 2 - .04, .005, .19 * k + fl * .5, .15 * k + fl * .5], [0, y1 + .05, .01, .194 * k + fl * .95, .154 * k + fl * .95], [0, y1 + .042, .01, .195 * k + fl * .96, .155 * k + fl * .96], [0, y1, .01, .195 * k + fl, .155 * k + fl]], (x, y) => y < y1 + .046 ? (o.trim2 || o.trim || o.skirtC) : o.tabard !== undefined && Math.abs(x) < .1 ? o.tabard : o.skirtC ?? o.torso, skW, { seg: 18, cap: false, mt: o.armor === 'chain' ? .4 : 0 });
  s.tube([[0, y1 + .005, .01, .19 * k + fl, .15 * k + fl], [0, .98, 0, .1, .08]], 0x3a3028, skW, { seg: 18, cap: false, inside: true });
  for (const [sd, ua, la, ha, th, sh, fo] of [[1, 4, 5, 6, 10, 11, 12], [-1, 7, 8, 9, 13, 14, 15]]) {
    const ax = .205 * sd, aw = (x, y) => y > 1.36 ? [[2, sstep(1.36, 1.5, y) * .75], [ua, 1 - sstep(1.36, 1.5, y) * .75]] : bl(y, la, ua, 1.11, 1.22), q = k * (F ? .82 : 1), sleeve = o.sleeve ?? o.torso;
    s.tube([[ax * .8, 1.495, 0, .045 * q, .055 * q], [ax * .98, 1.465, 0, .068 * q, .07 * q], [ax * 1.03, 1.38, 0, .063 * q, .066 * q], [ax * 1.02, 1.28, 0, .055 * q, .058 * q], [ax, 1.18, 0, .046 * q, .049 * q], [ax, 1.1, 0, .049 * q, .05 * q], [ax, .98, 0, .038 * q, .04 * q], [ax, .92, 0, .032 * q, .034 * q]], (x, y) => o.bare && y < 1.3 ? sk : sleeve, aw, { seg: 10, mt: o.armor === 'chain' || o.armor === 'plate' ? .5 : 0 });
    const gc = o.gloves ?? sk; s.tube([[ax, .93, 0, .03 * q, .035 * q], [ax, .88, .004, .028 * q, .044 * q], [ax, .83, .012, .026 * q, .042 * q], [ax * .98, .79, .014, .02 * q, .03 * q]], gc, ha, { seg: 8, mt: o.armor === 'plate' ? .6 : 0 }); s.tube([[ax, .89, .035, .014, .016], [ax * .97, .85, .06, .012, .013], [ax * .95, .825, .064, .009, .01]], gc, ha, { seg: 6 });
    if (o.bracer) s.tube([[ax, 1.12, 0, .056 * q, .058 * q], [ax, .95, 0, .045 * q, .047 * q]], o.bracer, la, { seg: 10, cap: false, mt: o.armor === 'plate' ? 1 : .15 });
    if (o.pauldron) { for (let i = 0; i < 2; i++) s.ball(ax * (1.06 + i * .06), 1.455 - i * .055, 0, 1, o.pauldron, ua, { sx: .1 * k - i * .008, sy: .085, sz: .1 * k - i * .006, t1: 1.75, rz: -sd * .35, seg: 12, mt: 1 }); if (o.spikes) for (const i of [-1, 0, 1]) s.cone(.024, .002, .15, ax * 1.15, 1.51, i * .05, 0x9a948c, ua, { rz: -sd * (.6 + Math.abs(i) * .1), rx: i * .4, seg: 6, mt: 1 }); }
    const lx = .1 * sd, lw = (x, y) => y > .8 ? [[0, sstep(.82, .98, y) * .8], [th, 1 - sstep(.82, .98, y) * .8]] : bl(y, sh, th, .42, .58), lk = k * (F ? .93 : 1);
    s.tube([[lx * .9, .97, 0, .07 * lk, .085 * lk], [lx, .86, 0, .087 * lk, .095 * lk], [lx, .7, 0, .076 * lk, .082 * lk], [lx, .53, .004, .057 * lk, .061 * lk], [lx, .46, .002, .055 * lk, .058 * lk], [lx, .34, -.012, .054 * lk, .06 * lk], [lx, .18, -.005, .04 * lk, .044 * lk], [lx, .09, 0, .037 * lk, .042 * lk]], o.pants, lw, { seg: 10, mt: o.armor === 'plate' ? .3 : 0 });
    const bh = o.bootH ?? .38; s.tube([[lx, bh, -.008, .066 * lk, .072 * lk], [lx, bh - .03, -.008, .063 * lk, .069 * lk], [lx, .2, -.004, .052 * lk, .056 * lk], [lx, .1, 0, .048 * lk, .055 * lk]], o.boots, sh, { seg: 10, cap: false, mt: o.armor === 'plate' ? .9 : .12 }); s.tube([[lx, .06, -.075, .034, .045], [lx, .058, -.02, .046, .056], [lx, .05, .06, .05, .046], [lx, .036, .13, .047, .034], [lx, .03, .175, .028, .024]], o.boots, fo, { seg: 10, mt: o.armor === 'plate' ? .9 : .12 });
    if (o.knee) s.ball(lx, .5, .05, 1, o.knee, sh, { sx: .055, sy: .07, sz: .04, mt: 1 });
  }
  // голова
  s.tube([[0, 1.47, -.012, .056, .058], [0, 1.57, -.004, .05, .052]], sk, (x, y) => bl(y, 2, 3, 1.5, 1.56), { seg: 10, cap: false });
  const hw = F ? .93 : 1; s.tube([[0, 1.55, .035, .028, .034], [0, 1.566, .025, .05 * hw, .056], [0, 1.6, .012, .066 * hw, .078], [0, 1.65, .004, .075 * hw, .09], [0, 1.7, -.002, .079 * hw, .095], [0, 1.745, -.008, .076 * hw, .092], [0, 1.785, -.012, .058 * hw, .07], [0, 1.805, -.014, .028, .034]], sk, 3, { seg: 16 });
  for (const e of [1, -1]) { const ex = .03 * e; s.ball(ex, 1.685, .083, 1, 0xf4f0e8, 3, { sx: .0155, sy: .0105, sz: .009, seg: 8 }); s.ball(ex, 1.685, .0905, .0068, o.eye || 0x3a5a3a, 3, { seg: 6 }); s.box(.034, .008, .012, ex, 1.706, .089, o.brow ?? o.hair ?? 0x3a2a1a, 3, { rz: e * (o.evil ? .35 : -.06) }); if (o.ears === 'elf') s.cone(.017, .002, .115, ex * 2.55 * hw, 1.67, -.005, sk, 3, { rz: -e * 1.02, rx: -.45, seg: 6 }); else s.ball(ex * 2.6 * hw, 1.675, -.004, 1, sk, 3, { sx: .011, sy: .024, sz: .016, seg: 7 }); }
  s.cone(.017, .006, .05, 0, 1.64, .087, sk, 3, { rx: .2, seg: 6 }); s.ball(0, 1.645, .098, .0125, sk, 3, { seg: 7 }); s.box(.042, .008, .012, 0, 1.612, .083, F ? 0xa84a44 : 0x8a4a3c, 3);
  const hc = o.hair; if (hc !== undefined && o.style !== 'bald') { s.ball(0, 1.705, -.018, 1, hc, 3, { sx: .09 * hw, sy: .112, sz: .102, t1: 1.62, rx: -.42, seg: 16, seg2: 9 }); if (o.style === 'long') s.tube([[0, 1.72, -.055, .083, .055], [0, 1.6, -.07, .092, .05], [0, 1.47, -.095, .105, .04], [0, 1.33, -.115, .085, .022]], hc, (x, y) => bl(y, 2, 3, 1.45, 1.6), { seg: 12 }); if (o.style === 'long' && o.ears === 'elf') for (const e of [1, -1]) s.tube([[e * .076, 1.73, .03, .016], [e * .087, 1.6, .035, .018], [e * .09, 1.45, .07, .014], [e * .085, 1.36, .09, .005]], hc, (x, y) => bl(y, 2, 3, 1.45, 1.6), { seg: 6 }); if (o.style === 'bun') s.ball(0, 1.76, -.12, .045, hc, 3); }
  if (o.beard) { const bc = o.beardC ?? hc ?? 0x5a4030, L = o.beard; s.tube([[0, 1.625, .05, .062, .042], [0, 1.585, .055, .063, .05], [0, 1.55 - L * .3, .075, .05, .036], [0, 1.54 - L, .085, .014, .012]], bc, 3, { seg: 10 }); s.box(.06, .014, .02, 0, 1.625, .086, bc, 3); }
  const H = o.helmet;
  if (H === 'guard') { s.ball(0, 1.7, -.008, 1, o.metal, 3, { sx: .1, sy: .125, sz: .116, t1: 1.6, seg: 16, mt: 1 }); s.tube([[0, 1.695, -.008, .105, .121], [0, 1.72, -.008, .105, .121]], o.trim, 3, { seg: 16, cap: false, mt: 1 }); s.box(.016, .1, .014, 0, 1.68, .112, o.metal, 3, { mt: 1 }); s.cone(.02, .004, .1, 0, 1.815, -.008, o.trim, 3, { mt: 1 }); s.tube([[0, 1.69, -.045, .1, .085], [0, 1.58, -.05, .115, .09], [0, 1.49, -.045, .15, .11]], 0x8a8f98, (x, y) => bl(y, 2, 3, 1.5, 1.6), { seg: 14, cap: false, mt: .6 }); if (o.plume !== undefined) s.tube([[0, 1.9, .02, .012, .03], [0, 1.96, -.03, .018, .05], [0, 1.9, -.13, .02, .06], [0, 1.74, -.19, .012, .03]], o.plume, 3, { seg: 8 }); }
  if (H === 'hood') { s.ball(0, 1.7, -.018, 1, o.hoodC, 3, { sx: .108, sy: .13, sz: .124, t1: 1.9, rx: -.55, seg: 16, seg2: 10 }); s.tube([[0, 1.62, -.035, .1, .085], [0, 1.53, -.02, .13, .105], [0, 1.44, -.01, .195 * k, .14 * k]], o.hoodC, (x, y) => bl(y, 2, 3, 1.5, 1.6), { seg: 16, cap: false }); s.cone(.05, .004, .15, 0, 1.76, -.09, o.hoodC, 3, { rx: -2 }); if (o.mask) s.tube([[0, 1.645, .008, .078, .1], [0, 1.56, .02, .064, .075]], o.mask, 3, { seg: 14, cap: false }); }
  if (H === 'horned') { s.ball(0, 1.7, -.006, 1, o.metal, 3, { sx: .104, sy: .128, sz: .118, t1: 1.66, seg: 14, mt: 1 }); s.tube([[0, 1.695, .0, .1, .116], [0, 1.6, .012, .088, .1], [0, 1.555, .02, .06, .075]], (x, y, z) => z > .06 && Math.abs(Math.abs(x) - .032) < .02 && y > 1.65 ? 0x2a0505 : o.metal, 3, { seg: 18, cap: false, mt: 1 }); for (const e of [1, -1]) { s.tube([[e * .085, 1.76, 0, .026], [e * .15, 1.79, .01, .022], [e * .19, 1.86, .02, .014], [e * .185, 1.95, .03, .003]], 0xcfc4a8, 3, { seg: 8, mt: .3 }); s.ball(e * .032, 1.687, .108, .009, 0xff3020, 3, { seg: 6 }); } for (let i = -1; i < 2; i++) s.box(.007, .06, .01, i * .018, 1.605, .112, 0x120808, 3); }
  if (H === 'crown') { s.tube([[0, 1.735, -.01, .092, .106], [0, 1.775, -.01, .097, .111]], 0xe8b830, 3, { seg: 18, cap: false, mt: 1 }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; s.cone(.02, .003, .06, Math.sin(a) * .095, 1.77, -.01 + Math.cos(a) * .109, 0xe8b830, 3, { seg: 5, mt: 1 }); s.ball(Math.sin(a) * .098, 1.756, -.01 + Math.cos(a) * .112, .009, i % 2 ? 0xc02030 : 0x3060d0, 3, { seg: 6, mt: 1 }); } }
  if (H === 'evil') { s.tube([[0, 1.72, -.008, .094, .108], [0, 1.765, -.008, .1, .114]], 0x2a262c, 3, { seg: 18, cap: false, mt: 1 }); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; s.cone(.022, .002, i % 3 === 0 ? .2 : .11, Math.sin(a) * .098, 1.75, -.008 + Math.cos(a) * .112, 0x3a343c, 3, { seg: 5, mt: 1, rx: Math.cos(a) * .25, rz: -Math.sin(a) * .25 }); } }
  if (H === 'cap') { s.ball(0, 1.72, -.012, 1, o.hoodC, 3, { sx: .1, sy: .105, sz: .112, t1: 1.55, seg: 14 }); s.tube([[0, 1.71, -.012, .108, .12], [0, 1.745, -.012, .108, .12]], o.capTrim || 0x6a4a30, 3, { seg: 14, cap: false }); }
  if (H === 'straw') { s.tube([[0, 1.735, -.01, .23, .24], [0, 1.755, -.01, .1, .115], [0, 1.83, -.01, .085, .1], [0, 1.845, -.01, .03, .04]], 0xd8b868, 3, { seg: 16 }); s.tube([[0, 1.76, -.01, .103, .118], [0, 1.785, -.01, .098, .113]], 0x8a3a2a, 3, { seg: 16, cap: false }); }
  if (H === 'scarf') { s.ball(0, 1.705, -.018, 1, o.hoodC, 3, { sx: .095, sy: .118, sz: .108, t1: 1.75, rx: -.4, seg: 14 }); s.cone(.04, .004, .13, 0, 1.6, -.1, o.hoodC, 3, { rx: 2.8 }); }
  if (H === 'circlet') { s.tube([[0, 1.725, -.01, .092, .107], [0, 1.735, -.01, .092, .107]], 0xe0d8a0, 3, { seg: 18, cap: false, mt: 1 }); s.ball(0, 1.735, .1, .012, 0x50d0a0, 3, { mt: 1 }); }
  if (o.cape !== undefined) { const L = o.capeL || .5, bw = (x, y) => bl(y, 16, 2, 1.32, 1.5); s.tube([[0, 1.49, -.05, .13 * k, .07], [0, 1.42, -.1, .19 * k, .05], [0, 1.2, -.165, .2 * k, .028], [0, .9, -.2, .235 * k, .03], [0, L + .06, -.234, .275 * k, .036], [0, L + .05, -.235, .276 * k, .036], [0, L, -.24, .28 * k, .036]], (x, y) => y < L + .055 ? (o.trim || o.cape) : o.cape, bw, { seg: 14 }); }
  if (o.quiver) { s.tube([[.06, 1.12, -.17, .042], [-.07, 1.46, -.19, .048]], 0x6a4426, 2, { seg: 8 }); for (let i = 0; i < 5; i++) s.cone(.004, .004, .12, -.08 + (i % 3) * .016 - .01, 1.45, -.2 + (i % 2) * .02, 0xd8c8a0, 2, { rz: .37, seg: 4 }).box(.02, .045, .003, -.125 + (i % 3) * .016, 1.565, -.2 + (i % 2) * .02, i % 2 ? 0xc04030 : 0xe8e0d0, 2, { rz: .37 }); }
  if (o.apron) s.tube([[0, 1.36, .02, .1, .135 * k], [0, 1.1, .02, .125, .13 * k], [0, .95, .035, .135, .15 * k], [0, .72, .06, .15, .2 * k]], o.apron, (x, y) => y > .98 ? torsoW(x, y) : skW(x, y), { seg: 12, cap: false });
  if (o.collar) s.tube([[0, 1.45, -.01, .17 * k, .13], [0, 1.52, -.02, .13, .11], [0, 1.56, -.03, .14, .12]], o.collar, 2, { seg: 14, cap: false });
  if (o.pack) s.tube([[0, 1.08, -.2, .13, .09], [0, 1.25, -.22, .15, .11], [0, 1.42, -.18, .11, .08]], 0x8a6a44, 2, { seg: 10 });
  return s.build();
}

const SKINS = [0xe8b896, 0xdba582, 0xc98f6b, 0xf0c8a8], HAIR = [0x3a2618, 0x6a4424, 0xa87838, 0x241a14, 0x8a3a1a, 0xc8a860], EH = [0xd8c070, 0xe8e0c0, 0x7a5028, 0xb06a30, 0x3a2a20];
/** Внешность по роли; v — вариант (0..2). */
export const LOOKS = {
  elf_warrior: v => ({ skin: [0xf0d0b0, 0xe8c4a0, 0xdcb890][v], hair: EH[v], style: 'long', ears: 'elf', eye: 0x3a9a5a, bulk: .92, female: v === 1, armor: 'leather', torso: 0x4a6a34, torso2: 0x6a4a2a, skirtC: 0x3f5f2e, trim: 0xb8a050, pants: 0x5a4a34, boots: 0x4a3420, bracer: 0x6a4a2a, cape: 0x2f5226, h: 1.03 }),
  elf_archer: v => ({ skin: [0xf0d0b0, 0xe8c4a0, 0xdcb890][v], hair: EH[v + 1], style: 'long', ears: 'elf', eye: 0x3a8a9a, bulk: .88, female: v === 2, armor: 'leather', torso: 0x55703a, torso2: 0x7a5a34, skirtC: 0x46622e, trim: 0x9a8a48, pants: 0x4a4230, boots: 0x4a3420, bracer: 0x7a5a34, helmet: 'hood', hoodC: 0x3a5a2a, quiver: 1, h: 1.02 }),
  elf_elder: () => ({ skin: 0xf0d8c0, hair: 0xf0f0ea, style: 'long', ears: 'elf', eye: 0x3ab0a0, bulk: .9, torso: 0xdcd8c0, skirtC: 0xdcd8c0, skirt: .85, flare: .1, trim: 0x5a8a3a, pants: 0x6a6a50, boots: 0x7a6a40, helmet: 'circlet', cape: 0x3f6a34, capeL: .18, h: 1.07 }),
  elf_civ: v => ({ skin: 0xf0d0b0, hair: EH[v], style: 'long', ears: 'elf', eye: 0x3a9a5a, bulk: .85, female: v !== 1, torso: [0x8aa060, 0xa08050, 0x6a90a0][v], skirt: v === 1 ? .3 : .72, trim: 0xd8c880, pants: 0x5a4a34, boots: 0x6a4a2a, h: .99 }),
  elf_healer: () => ({ skin: 0xf0d8c0, hair: 0xe8d8a0, style: 'long', ears: 'elf', female: true, bulk: .86, torso: 0xe8e4d4, skirt: .8, trim: 0x4aa060, pants: 0x5a4a34, boots: 0x6a4a2a, apron: 0x9ac08a, helmet: 'circlet', h: 1 }),
  spy: () => ({ skin: 0xf0d0b0, hair: 0xd8c070, style: 'long', ears: 'elf', eye: 0x3a9a5a, bulk: .9, torso: 0x7a6a54, skirt: .4, trim: 0x5a4a38, pants: 0x4a4034, boots: 0x3a2a1c, helmet: 'cap', hoodC: 0x6a5a48, h: 1.02 }),
  guard: v => ({ skin: SKINS[v], hair: HAIR[v], beard: v === 1 ? .08 : 0, armor: 'chain', torso: 0x9aa2ae, sleeve: 0x8a929e, metal: 0xb8c0cc, tabard: 0x24509e, skirtC: 0x24509e, trim: 0xe0b848, pants: 0x3a4460, boots: 0x3a2c20, gloves: 0x5a4430, helmet: 'guard', pauldron: 0xb0b8c4, bulk: 1.04, bracer: 0xa0a8b4 }),
  guard_archer: v => ({ skin: SKINS[v], hair: HAIR[v + 1], armor: 'leather', torso: 0x2f5aa8, torso2: 0x6a4a2c, trim: 0xe0b848, pants: 0x3a4460, boots: 0x3a2c20, helmet: 'cap', hoodC: 0x24509e, capTrim: 0xe0b848, quiver: 1, bracer: 0x6a4a2c }),
  guard_elite: v => ({ skin: SKINS[v], hair: HAIR[v], armor: 'plate', torso: 0xc8ccd4, metal: 0xe0e2e8, tabard: 0xa01c28, skirtC: 0xa01c28, trim: 0xf0c850, pants: 0x9aa0aa, boots: 0xb0b6c0, gloves: 0xb0b6c0, helmet: 'guard', plume: 0xc02030, pauldron: 0xf0c850, bracer: 0xd8dce4, knee: 0xd8dce4, cape: 0xa01c28, bulk: 1.08, h: 1.05 }),
  commander: () => ({ skin: 0xd8a884, hair: 0x9a9a98, beard: .1, beardC: 0xa8a8a4, armor: 'plate', torso: 0xa8b0bc, metal: 0xd0d6e0, tabard: 0x24509e, skirtC: 0x24509e, trim: 0xf0c850, pants: 0x4a5470, boots: 0x9098a4, gloves: 0x6a5038, pauldron: 0xf0c850, bracer: 0xc0c8d4, knee: 0xc0c8d4, cape: 0x24509e, bulk: 1.1, h: 1.05 }),
  emperor: () => ({ skin: 0xe8bc9a, hair: 0xe8e4da, beard: .2, beardC: 0xf0ece4, torso: 0xa01c28, skirtC: 0xa01c28, skirt: .84, flare: .1, trim: 0xf0c850, pants: 0x7a1a20, boots: 0xa07830, helmet: 'crown', cape: 0x8a1420, capeL: .12, collar: 0xf4f0e8, belly: 1, bulk: 1.1, h: 1.03 }),
  villain_soldier: v => ({ skin: [0x8a9a78, 0x7f8f86, 0x98907a][v], hair: 0x1a1614, evil: 1, eye: 0xd0a020, armor: 'plate', torso: 0x3a363c, metal: 0x4a464e, skirtC: 0x5a1a1e, trim: 0x7a3028, pants: 0x2a262a, boots: 0x2e2a2e, gloves: 0x2a2628, helmet: v === 2 ? undefined : 'horned', style: v === 2 ? 'short' : 'bald', beard: v === 2 ? .1 : 0, pauldron: 0x4a454c, spikes: 1, bracer: 0x444048, bulk: 1.12, h: 1.03 }),
  villain_archer: v => ({ skin: [0x8a9a78, 0x7f8f86, 0x98907a][v], hair: 0x1a1614, evil: 1, eye: 0xd0a020, armor: 'leather', torso: 0x3a2a2a, torso2: 0x2e2224, trim: 0x7a2a24, skirtC: 0x2a2022, pants: 0x2a262a, boots: 0x241e1e, helmet: 'hood', hoodC: 0x2a1c20, mask: 0x5a1a1e, quiver: 1, bracer: 0x3a2a2a }),
  villain_boss: () => ({ skin: 0xb8b8b0, hair: 0x0e0c10, style: 'long', beard: .12, beardC: 0x121014, evil: 1, eye: 0xff3010, armor: 'plate', torso: 0x26222a, metal: 0x36303c, skirtC: 0x4a0c14, skirt: .7, flare: .1, trim: 0xb02028, pants: 0x1e1a20, boots: 0x26222a, gloves: 0x26222a, helmet: 'evil', pauldron: 0x4a4250, spikes: 1, bracer: 0x36303c, knee: 0x4a4250, cape: 0x5a0a14, capeL: .1, collar: 0x5a0a14, bulk: 1.18, h: 1.14 }),
  villain_healer: () => ({ skin: 0x9aa088, hair: 0xb0b0a8, evil: 1, torso: 0x3a3a34, skirt: .7, trim: 0x6a7a3a, pants: 0x2a2a26, boots: 0x2a2420, apron: 0x7a3a30, helmet: 'hood', hoodC: 0x3a3a34, h: .95 }),
  villager: v => ({ skin: SKINS[v], hair: HAIR[v], beard: v === 0 ? .12 : v === 2 ? .05 : 0, torso: [0xc8b088, 0x8a5a3a, 0x5a7a8a][v], skirt: .34, trim: [0xa83a2a, 0xc8a050, 0xd8d0b8][v], pants: [0x5a4a3a, 0x4a5060, 0x6a5a40][v], boots: 0x5a4028, helmet: ['straw', 'cap', undefined][v], hoodC: 0x7a4a34, belly: v === 1 }),
  woman: v => ({ skin: SKINS[v], hair: HAIR[v + 2], style: v === 1 ? 'bun' : 'long', female: true, bulk: .9, torso: [0xe8dcc4, 0xb85a48, 0xd8c8a8][v], skirtC: [0xa03a34, 0xb85a48, 0x4a6a8a][v], skirt: .8, flare: .17, trim: [0xe8c878, 0xf0e4c8, 0xc04a3a][v], pants: 0x5a4a3a, boots: 0x5a3a28, helmet: v === 1 ? undefined : 'scarf', hoodC: [0xc8483a, 0, 0xe0d4b8][v], apron: v === 2 ? 0xe8e0cc : undefined, h: .94 }),
  merchant: v => ({ skin: SKINS[v], hair: HAIR[v], beard: .16, torso: [0x6a2a6a, 0x2a6a5a, 0xa8602a][v], skirt: .7, flare: .08, trim: 0xe8c050, pants: 0x4a3a3a, boots: 0x6a3a2a, helmet: 'cap', hoodC: [0x8a3a8a, 0x3a8a6a, 0xc07a3a][v], capTrim: 0x6a4a34, belly: 1, bulk: 1.1 }),
  smith: () => ({ skin: 0xc98f6b, hair: 0x2a1c14, beard: .14, bare: 1, torso: 0x8a7a64, skirt: .3, trim: 0x5a4a38, pants: 0x4a4038, boots: 0x3a2a1e, apron: 0x5a3c28, gloves: 0x4a3020, bulk: 1.18 }),
  healer: () => ({ skin: 0xf0c8a8, hair: 0x8a5a30, style: 'bun', female: true, bulk: .92, torso: 0xe8e8e4, skirt: .82, flare: .14, trim: 0xb82a2a, pants: 0x5a4a3a, boots: 0x5a3a28, apron: 0xffffff, helmet: 'scarf', hoodC: 0xf0f0ea, h: .95 }),
  militia: v => ({ skin: SKINS[v], hair: HAIR[v + 1], beard: v === 1 ? .1 : 0, armor: 'leather', torso: 0x9a7a4a, torso2: 0x6a4a30, skirtC: 0x9a7a4a, trim: 0xd8c070, pants: 0x4a4438, boots: 0x3a2a1e, helmet: 'cap', hoodC: 0x7a7a80, capTrim: 0x5a5a60, bracer: 0x5a4030 }),
  mercenary: v => ({ skin: SKINS[v], hair: HAIR[v], beard: .09, armor: 'chain', torso: 0x7a7672, sleeve: 0x6a5a48, metal: 0x9a9894, skirtC: 0x8a5a2a, trim: 0xb08040, pants: 0x4a3e34, boots: 0x3a2c20, helmet: v ? 'guard' : 'cap', hoodC: 0x6a6460, pauldron: v === 2 ? 0x8a8884 : undefined, bracer: 0x5a4430, bulk: 1.07 }),
  bandit: v => ({ skin: SKINS[v], hair: HAIR[v], beard: v === 1 ? .11 : 0, evil: 1, armor: 'leather', torso: [0x6a5440, 0x5a4a4a, 0x4a4a3a][v], torso2: 0x4a3626, trim: 0x8a4a2a, skirtC: 0x4a3c30, pants: 0x3e362c, boots: 0x32261c, helmet: v === 2 ? undefined : 'hood', hoodC: [0x5a4838, 0x4a3a3a][v] || 0, mask: v === 0 ? 0x8a2a20 : undefined }),
  beggar: () => ({ skin: 0xc98f6b, hair: 0x8a8478, beard: .2, beardC: 0x9a9488, torso: 0x6a5e4c, skirt: .5, trim: 0x5a4e3c, pants: 0x4a4438, boots: 0x4a3a2a, helmet: 'hood', hoodC: 0x5e5444, bulk: .92, h: .97 }),
  player_elf: () => ({ ...LOOKS.elf_archer(0), torso: 0x3f7a4a, hoodC: undefined, helmet: undefined, hair: 0xe0c878, trim: 0xe0c060, cape: 0x2a6a3a, bulk: .94 }),
  player_guard: () => ({ ...LOOKS.guard(0), helmet: undefined, hair: 0x6a4424, style: 'short', cape: 0x24509e, capeL: .55 }),
  player_villain: () => ({ ...LOOKS.villain_boss(), h: 1.06 }),
};

const lookCache = new Map();
function lookGeo(name, v) { const k = name + v; let e = lookCache.get(k); if (!e) { const o = LOOKS[name](v); lookCache.set(k, e = { geo: humanGeo({ ...o, seed: v + 3 }), h: o.h || 1, limbs: {}, skin: o.skin }); } return e; }

// ---------- Оружие и предметы в руках ----------
const itemCache = new Map();
function itemGeo(kind) {
  let g = itemCache.get(kind); if (g) return g; const s = new Skin(), M = 0xd0d6e0, W = 0x6a4628, Go = 0xe0b040;
  const blade = (L, w, col, o = {}) => { s.tube([[0, 0, .1, w, .007], [0, 0, .1 + L * .8, w * .8, .006], [0, 0, .1 + L, .002, .002]].map(p => [p[0], p[1], p[2], p[4], p[3]]), col, 0, { seg: 4, mt: 1 }); s.tube([[0, 0, -.1, .014], [0, 0, .08, .013]], o.grip || W, 0, { seg: 7 }); s.box(.03, .2 * (o.guard || 1), .03, 0, 0, .09, o.gc || Go, 0, { mt: 1 }); s.ball(0, 0, -.12, .022, o.gc || Go, 0, { mt: 1 }); };
  switch (kind) {
    case 'sword': blade(.78, .03, M); break; case 'elfsword': blade(.86, .026, 0xd8f0e0, { gc: 0x9ac060, guard: .8 }); s.tube([[0, .03, .12, .004], [0, .045, .22, .004], [0, .02, .32, .004]], 0x9ac060, 0, { seg: 5, mt: 1 }); break;
    case 'royal': blade(.9, .034, 0xf0f2ff, { gc: 0xffd050, guard: 1.2, grip: 0xa01c28 }); s.ball(0, 0, .09, .024, 0xc02030, 0, { mt: 1 }); break;
    case 'black': blade(1.02, .042, 0x4a4454, { gc: 0x8a1a20, guard: 1.3, grip: 0x1a1418 }); for (let i = 0; i < 5; i++) s.cone(.014, .001, .06, 0, .035, .2 + i * .13, 0x3a3444, 0, { rx: .5, seg: 4, mt: 1 }).cone(.014, .001, .06, 0, -.035, .2 + i * .13, 0x3a3444, 0, { rx: 2.64, seg: 4, mt: 1 }); break;
    case 'dagger': blade(.32, .02, M, { guard: .6 }); break;
    case 'axe': s.tube([[0, 0, -.2, .016], [0, 0, .62, .014]], W, 0, { seg: 7 }); s.box(.02, .1, .13, 0, .0, .54, 0x8a8f98, 0, { mt: 1 }); s.tube([[0, -.02, .54, .014, .06], [0, -.12, .54, .008, .1], [0, -.17, .54, .002, .14]], M, 0, { seg: 4, mt: 1 }); break;
    case 'mace': s.tube([[0, 0, -.18, .016], [0, 0, .52, .015]], 0x4a3a34, 0, { seg: 7 }); s.ball(0, 0, .58, .065, 0x6a6670, 0, { mt: 1 }); for (let i = 0; i < 9; i++) { const a = i * 2.4, u = (i / 8) * 2 - 1, q = Math.sqrt(1 - u * u * .9); s.ball(Math.cos(a) * q * .07, Math.sin(a) * q * .07, .58 + u * .06, .018, 0x9a96a0, 0, { mt: 1, seg: 5 }); } break;
    case 'spear': s.tube([[0, 0, -.75, .015], [0, 0, 1.05, .014]], W, 0, { seg: 7 }); s.tube([[0, 0, 1.03, .02, .02], [0, 0, 1.12, .008, .036], [0, 0, 1.36, .001, .001]], M, 0, { seg: 4, mt: 1 }); break;
    case 'hammer': s.tube([[0, 0, -.1, .014], [0, 0, .3, .013]], W, 0, { seg: 6 }); s.box(.05, .14, .06, 0, 0, .3, 0x6a6d74, 0, { mt: 1 }); break;
    case 'bow': case 'elfbow': { const c = kind === 'bow' ? W : 0x8aa050, R = kind === 'bow' ? .62 : .72, p = []; for (let i = -8; i <= 8; i++) { const t = i / 8; p.push([0, -.02 + t * t * .24 - Math.max(0, Math.abs(t) - .8) * .5, t * R, .017 - Math.abs(t) * .009]); } s.tube(p, c, 0, { seg: 6 }); s.tube([[0, -.02, -.07, .021], [0, -.02, .07, .021]], 0x3a2418, 0, { seg: 7 }); break; }
    case 'shield': s.ball(.05, -.1, 0, 1, (x, y, z) => { const r = Math.hypot(y + .1, z); return r > .245 ? 0xd8b048 : Math.abs(y + .1) < .03 || Math.abs(z) < .03 ? 0xd8b048 : 0x24509e; }, 0, { sx: .07, sy: .29, sz: .29, seg: 24, seg2: 16, mt: .5 }); s.ball(.12, -.1, 0, .045, 0xe0c060, 0, { mt: 1 }); break;
    case 'eshield': s.ball(.05, -.1, 0, 1, (x, y, z) => Math.abs(z) < .02 || Math.hypot(y + .1, z * 1.6) > .31 ? 0xc8d890 : 0x4a7a3a, 0, { sx: .06, sy: .36, sz: .22, seg: 22, seg2: 16, mt: .3 }); break;
    case 'vshield': s.ball(.05, -.1, 0, 1, (x, y, z) => Math.hypot(y + .1, z) > .27 ? 0x6a6068 : 0x3a1418, 0, { sx: .07, sy: .34, sz: .28, seg: 8, seg2: 6, mt: .7 }); for (let i = 0; i < 5; i++) { const a = i * 1.256; s.cone(.03, .002, .13, .09, -.1 + Math.cos(a) * .17, Math.sin(a) * .15, 0x8a848c, 0, { rz: -1.57, seg: 5, mt: 1 }); } break;
    case 'arrow': s.tube([[0, 0, -.38, .006], [0, 0, .36, .006]], 0xc8a878, 0, { seg: 4 }); s.cone(.018, .001, .07, 0, 0, .35, 0xb0b6c0, 0, { rx: Math.PI / 2, seg: 4, mt: 1 }); for (let i = 0; i < 3; i++) s.box(.003, .04, .1, Math.sin(i * 2.09) * .018, Math.cos(i * 2.09) * .018, -.33, 0xd8483a, 0, { rz: -i * 2.09 }); break;
    case 'hook': s.tube([[0, .02, 0, .05], [0, -.14, 0, .042]], 0x7a5030, 0, { seg: 9 }); s.tube([[0, -.13, 0, .045], [0, -.17, 0, .04]], 0xa0a4ac, 0, { seg: 9, mt: 1 }); s.tube([[0, -.17, 0, .013], [0, -.24, 0, .013], [0, -.29, .03, .012], [0, -.29, .075, .011], [0, -.24, .1, .003]], 0xc8ccd4, 0, { seg: 6, mt: 1 }); break;
    case 'mecharm': s.tube([[0, .03, 0, .055], [0, -.06, 0, .05], [0, -.2, 0, .036], [0, -.25, 0, .04]], (x, y) => Math.abs(y + .06) < .02 || y < -.22 ? 0xe0b040 : 0x9aa0ac, 0, { seg: 10, mt: 1 }); for (const e of [-1, 1]) s.tube([[e * .04, 0, .02, .009], [e * .03, -.22, .02, .008]], 0xc07a30, 0, { seg: 5, mt: 1 }); s.box(.05, .08, .07, 0, -.3, .01, 0x8a909c, 0, { mt: 1 }); for (let i = 0; i < 4; i++) s.box(.012, .08, .012, -.0, -.36, -.02 + i * .02, 0xb0b6c2, 0, { mt: 1 }); break;
    case 'pegleg': s.tube([[0, .06, 0, .075], [0, -.02, 0, .07], [0, -.08, 0, .04], [0, -.3, 0, .032], [0, -.485, 0, .028]], 0x9a6a3c, 0, { seg: 9 }); s.tube([[0, -.02, 0, .077], [0, .01, 0, .078]], 0x5a4030, 0, { seg: 9, cap: false }); s.tube([[0, -.46, 0, .034], [0, -.495, 0, .036]], 0x7a7d84, 0, { seg: 9, mt: 1 }); break;
    case 'mechleg': s.tube([[0, .06, 0, .075], [0, -.05, 0, .066], [0, -.2, -.01, .058], [0, -.38, 0, .04]], (x, y) => Math.abs(y + .05) < .02 ? 0xe0b040 : 0x9aa0ac, 0, { seg: 10, mt: 1 }); for (const e of [-1, 1]) s.tube([[e * .055, .03, 0, .012], [e * .045, -.38, 0, .01]], 0xc07a30, 0, { seg: 6, mt: 1 }); s.box(.09, .05, .24, 0, -.465, .045, 0x8a909c, 0, { mt: 1 }); s.ball(0, -.41, 0, .05, 0xe0b040, 0, { mt: 1 }); break;
    case 'stump': s.ball(0, 0, 0, 1, 0x8a1010, 0, { sx: .05, sy: .035, sz: .05, mt: .6 }); s.ball(0, -.02, 0, 1, 0xe8dcc8, 0, { sx: .018, sy: .03, sz: .018 }); break;
    case 'bandage': s.tube([[0, .06, 0, .06, .062], [0, 0, 0, .06, .062], [0, -.045, 0, .04, .042]], (x, y) => y < -.02 ? 0xb05a4a : 0xece4d2, 0, { seg: 9 }); break;
    case 'patch': s.ball(0, 0, 0, 1, 0x141010, 0, { sx: .022, sy: .02, sz: .012 }); break; case 'badeye': s.ball(0, 0, 0, 1, 0x7a0808, 0, { sx: .02, sy: .018, sz: .012, mt: .8 }); s.box(.01, .06, .006, 0, -.035, 0, 0x8a0c0c, 0, { mt: .5 }); break; case 'glasseye': s.ball(0, 0, 0, .017, 0xe0b040, 0, { mt: 1 }); s.ball(0, 0, .008, .012, 0x60e0f0, 0, { mt: 1 }); break;
    case 'chair': { for (const e of [-1, 1]) { const g = new THREE.TorusGeometry(.33, .022, 6, 26); g.rotateY(Math.PI / 2); g.translate(e * .3, .34, -.05); s.add(g, 0x6a4628, .1, 0); for (let i = 0; i < 6; i++) s.box(.016, .64, .02, e * .3, .34, -.05, 0x8a6038, 0, { rx: 0 }), s.parts.at(-1).translate(0, -.34, .05).rotateX(i * Math.PI / 6).translate(0, .34, -.05); s.ball(e * .3, .34, -.05, .04, 0xa0a4ac, 0, { mt: 1 }); const g2 = new THREE.TorusGeometry(.1, .015, 6, 14); g2.rotateY(Math.PI / 2); g2.translate(e * .22, .11, .38); s.add(g2, 0x6a4628, .1, 0); s.tube([[e * .22, .11, .38, .014], [e * .22, .48, .3, .016]], 0x7a5030, 0, { seg: 6 }); s.box(.05, .04, .42, e * .25, .72, .05, 0x8a6038, 0); s.tube([[e * .25, .5, .22, .014], [e * .25, .72, .22, .014]], 0x7a5030, 0, { seg: 5 }); } s.box(.48, .06, .5, 0, .5, .04, 0x8a3a30, 0); for (const e of [-.23, .23]) s.box(.045, .68, .05, e, .84, -.24, 0x4e321c, 0, { rx: -.12 }); for (const [y, z] of [[.6, -.21], [.84, -.24], [1.12, -.275]]) s.box(.48, .07, .045, 0, y, z, 0x5e3d22, 0, { rx: -.12 }); for (let i = -2; i <= 2; i++) s.box(.045, .5, .025, i * .082, .86, -.243, 0x6e4a2c, 0, { rx: -.12 }); s.box(.4, .34, .035, 0, .76, -.2, 0x6e2a24, 0, { rx: -.12 }); s.box(.42, .03, .16, 0, .14, .5, 0x7a5030, 0); break; }
  }
  g = s.build(); g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight'); itemCache.set(kind, g); return g;
}
export function itemMesh(kind) { const m = new THREE.Mesh(itemGeo(kind), MCHAR); m.castShadow = true; return m; }

const BONESETS = { armL: [5, 6], armR: [8, 9], legL: [11, 12], legR: [14, 15], head: [3] };
export class Rig {
  constructor(look, v = 0, scale = 1) {
    const e = this.look = lookGeo(look, v); this.group = new THREE.Group(); this.bones = REST.map(r => new THREE.Bone());
    REST.forEach((r, i) => { const b = this.bones[i], p = r[3]; if (p >= 0) { this.bones[p].add(b); b.position.set(r[0] - REST[p][0], r[1] - REST[p][1], r[2] - REST[p][2]); } else b.position.set(r[0], r[1], r[2]); b.rotation.order = 'YXZ'; });
    this.mesh = new THREE.SkinnedMesh(e.geo, MCHAR); this.mesh.castShadow = this.mesh.receiveShadow = true; this.group.add(this.mesh); this.mesh.add(this.bones[0]); this.group.updateMatrixWorld(true); this.mesh.bind(new THREE.Skeleton(this.bones)); this.mesh.boundingSphere = new THREE.Sphere(new V3(0, .9, 0), 1.7);
    this.scale = e.h * scale; this.group.scale.setScalar(this.scale); this.cur = new Float32Array(51); this.hy = .96; this.ph = Math.random() * 6; this.pro = {}; this.ext = {}; this.sev = {}; this.seed = Math.random(); this.first = true;
  }
  _att(key, parent, kind, x = 0, y = 0, z = 0, rx = 0) { if (this.ext[key]) { this.ext[key].removeFromParent(); this.ext[key] = null; } if (!kind) return null; const m = itemMesh(kind); m.position.set(x, y, z); m.rotation.x = rx; parent.add(m); return this.ext[key] = m; }
  /** Кисть, пригодная для оружия (живая или протез). */
  hand(side) { return this.pro['arm' + side]?.hand || this.bones[side === 'L' ? B.haL : B.haR]; }
  setWeapon(kind, side = 'R') { this.wside = side; this._att('weapon', this.hand(side), kind, side === 'L' ? .0 : 0, -.06, .02); }
  setOff(kind) { const bow = kind && kind.includes('bow'); if (bow) this._att('off', this.hand('L'), kind, 0, -.07, .02); else this._att('off', this.pro.armL?.root || this.bones[B.laL], kind, .03, -.04, 0); this._att('nock', this.hand('L'), bow ? 'arrow' : null, 0, -.3, .03, Math.PI / 2); if (this.ext.nock) this.ext.nock.visible = false; }
  sever(part) {
    if (this.sev[part]) return null; this.sev[part] = true;
    if (part.startsWith('eye')) { this.eye(part, 'badeye'); return null; }
    const set = BONESETS[part], bone = this.bones[set[0]]; this.group.updateMatrixWorld(true); const m = new THREE.Mesh(this.limbGeo(part), MCHAR); m.castShadow = true; bone.matrixWorld.decompose(m.position, m.quaternion, m.scale);
    bone.scale.setScalar(.0001); if (part !== 'head') this._att('st' + part, bone.parent, 'stump', bone.position.x, bone.position.y + .015, bone.position.z); else this._att('sthead', this.bones[B.chest], 'stump', 0, .27, 0); return m;
  }
  eye(part, kind) { this._att(part, this.bones[B.head], kind, part === 'eyeL' ? .03 : -.03, .155, .09); }
  heal(part) { if (part.startsWith('eye')) this.eye(part, 'patch'); else { const b = this.bones[BONESETS[part][0]]; this._att('st' + part, b.parent, 'bandage', b.position.x, b.position.y + .03, 0); } }
  prosthesis(part, kind) {
    if (part.startsWith('eye')) { this.eye(part, kind); return; }
    const b = this.bones[BONESETS[part][0]], old = this.pro[part]; if (old) old.root.removeFromParent(); this._att('st' + part, null, null);
    const root = new THREE.Group(); root.position.copy(b.position); root.rotation.order = 'YXZ'; b.parent.add(root); root.add(itemMesh(kind)); const hand = new THREE.Group(); hand.position.set(0, -.25, 0); hand.rotation.order = 'YXZ'; root.add(hand); this.pro[part] = { root, hand, kind, bi: BONESETS[part][0] };
  }
  limbGeo(part) {
    const L = this.look.limbs; if (L[part]) return L[part]; const g = this.look.geo, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, set = new Set(BONESETS[part]), org = REST[BONESETS[part][0]], ix = g.index, pos = [], nor = [], col = [], mt = [];
    const inS = i => { let b = 0, w = -1; for (let k = 0; k < 4; k++) { const q = sw.array[i * 4 + k]; if (q > w) { w = q; b = si.array[i * 4 + k]; } } return set.has(b); };
    for (let i = 0; i < ix.count; i += 3) { const t = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; if (!t.every(inS)) continue; for (const v of t) { pos.push(g.attributes.position.getX(v) - org[0], g.attributes.position.getY(v) - org[1], g.attributes.position.getZ(v) - org[2]); for (let k = 0; k < 3; k++) { nor.push(g.attributes.normal.array[v * 3 + k]); col.push(g.attributes.color.array[v * 3 + k]); } mt.push(g.attributes.mt.array[v]); } }
    const cap = new THREE.SphereGeometry(.045, 8, 6).toNonIndexed(), q = cap.attributes.position; _c.set(0x7a0a0a); for (let i = 0; i < q.count; i++) { pos.push(q.getX(i), q.getY(i) * .5 + (part === 'head' ? .02 : -.02), q.getZ(i)); nor.push(cap.attributes.normal.getX(i), cap.attributes.normal.getY(i), cap.attributes.normal.getZ(i)); col.push(_c.r, _c.g, _c.b); mt.push(.6); }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); o.setAttribute('mt', new THREE.Float32BufferAttribute(mt, 1)); return L[part] = o;
  }
  chair(on) { this._att('chair', this.group, on ? 'chair' : null); }
  pos(bone, out = new V3()) { return out.setFromMatrixPosition(this.bones[bone].matrixWorld); }
  dispose() { this.mesh.skeleton.dispose(); this.group.removeFromParent(); }
}

// ---------- Анимация ----------
const P = new Float32Array(51), set = (b, x, y = 0, z = 0) => { P[b * 3] = x; P[b * 3 + 1] = y; P[b * 3 + 2] = z; }, add = (b, x, y = 0, z = 0) => { P[b * 3] += x; P[b * 3 + 1] += y; P[b * 3 + 2] += z; };
// ключи: t, [плечо xyz, предплечье x, кисть x, грудь y, поясница x]
const SW = {
  over: [[0, -.35, 0, -.1, -.5, .2, 0, 0], [.4, -2.75, -.1, -.15, -.9, -.2, -.3, -.14], [.54, -.95, .15, 0, -.12, 1.15, .3, .4], [.7, -.55, .25, 0, -.15, 1.1, .3, .34], [1, -.35, 0, -.1, -.5, .2, 0, 0]],
  right: [[0, -.35, 0, -.1, -.5, .2, 0, 0], [.4, -1.35, -1.35, 0, -.6, .8, -.65, .02], [.55, -1.4, .3, 0, -.1, 1.4, .45, .12], [.7, -1.25, .95, 0, -.35, 1.3, .7, .1], [1, -.35, 0, -.1, -.5, .2, 0, 0]],
  left: [[0, -.35, 0, -.1, -.5, .2, 0, 0], [.4, -1.35, 1.05, 0, -.9, .8, .7, .02], [.55, -1.4, -.3, 0, -.1, 1.4, -.35, .12], [.7, -1.25, -1.05, 0, -.2, 1.3, -.6, .1], [1, -.35, 0, -.1, -.5, .2, 0, 0]],
  low: [[0, -.35, 0, -.1, -.5, .2, 0, 0], [.4, -.95, -1.35, 0, -.5, .9, -.7, .4], [.55, -.8, .3, 0, -.05, 1.4, .5, .72], [.7, -.7, .9, 0, -.2, 1.3, .75, .62], [1, -.35, 0, -.1, -.5, .2, 0, 0]],
  thrust: [[0, -.35, 0, -.1, -.5, .2, 0, 0], [.4, .55, -.15, -.15, -2.0, 1.4, -.55, -.05], [.54, -1.5, .12, 0, -.05, 1.5, .5, .26], [.7, -1.35, .12, 0, -.2, 1.45, .4, .2], [1, -.35, 0, -.1, -.5, .2, 0, 0]],
};
const sk = new Float32Array(7);
function sample(K, t) { let i = 1; while (i < K.length - 1 && t > K[i][0]) i++; const a = K[i - 1], b = K[i], u = clamp((t - a[0]) / (b[0] - a[0]), 0, 1), e = i === 2 ? u * u * (3 - 2 * u) : u * (2 - u); for (let k = 0; k < 7; k++) sk[k] = lerp(a[k + 1], b[k + 1], e); return sk; }

/** Обновляет позу. s — состояние персонажа (см. actors.js). */
export function animate(rig, s, dt) {
  P.fill(0); let hy = .96, hx = 0, hz = 0, rate = 16; const t = G.time + rig.seed * 9, sp = s.animSpeed || 0, br = Math.sin(t * 1.7) * .022, H = rig.wside === 'L' ? -1 : 1;
  const uw = H > 0 ? B.uaR : B.uaL, lw = H > 0 ? B.laR : B.laL, hw = H > 0 ? B.haR : B.haL, uo = H > 0 ? B.uaL : B.uaR, lo = H > 0 ? B.laL : B.laR;
  if (s.dead) {
    const d = clamp(s.deadT / .75, 0, 1), e = d * d * (2 - d), q = rig.seed, k = Math.floor(q * 3.99); rate = 11; hy = lerp(.92, .15, e);
    const f = k < 2 ? -1 : 1; set(0, f * 1.52 * e, 0, (q - .5) * .5 * e); set(1, .12 * f * e); set(2, .1 * e, (q * 7 % 1 - .5) * .8 * e); set(3, -.2 * f * e, (q * 13 % 1 - .5) * 1.5 * e);
    set(4, (-.4 - q) * e * (f < 0 ? .3 : 1), 0, (.5 + (q * 5 % 1) * 1.1) * e); set(7, (.2 - (q * 3 % 1)) * e, 0, -(.4 + (q * 11 % 1) * 1.1) * e); set(5, -(q * 17 % 1) * .8 * e); set(8, -(q * 19 % 1) * 1.1 * e); const l1 = (q * 23 % 1) * .45, l2 = (q * 29 % 1) * .3; set(10, (f < 0 ? -l1 : .06) * e, 0, .16 * e); set(13, (f < 0 ? -l2 : .06) * e, 0, -.22 * e); set(11, (f < 0 ? l1 * 2.1 : l1 * .3) * e); set(14, (f < 0 ? l2 * 2.1 : l2 * .3) * e); hz = -f * -.0;
  } else {
    const run = clamp((sp - 2.2) / 3.2, 0, 1), mv = clamp(sp / 1.4, 0, 1); rig.ph += dt * (sp < .1 ? 0 : (3.6 + sp * 1.55)) * (s.back ? -1 : 1); const c = Math.sin(rig.ph), c2 = Math.cos(rig.ph), st = s.stance || 'stand';
    set(1, .03 + br + run * .16, 0, 0); set(2, br, c * .1 * mv, 0); set(3, -run * .12 + (s.lookX || 0), s.lookY || 0, 0);
    set(4, c * (.42 + run * .5) * mv - .03, 0, .13); set(7, -c * (.42 + run * .5) * mv - .03, 0, -.13); set(5, -.16 - run * 1.15 * mv); set(8, -.16 - run * 1.15 * mv);
    if (st === 'crawl') { rate = 9; hy = .2; const w = Math.sin(rig.ph * .8), a = mv; set(0, 1.42, w * .12 * a, w * .1 * a); set(1, -.08); set(2, -.22, w * .1 * a); set(3, -.95); set(4, -2.55 + w * .55 * a, 0, .3); set(7, -2.55 - w * .55 * a, 0, -.3); set(5, -.55 + w * .35 * a); set(8, -.55 - w * .35 * a); set(10, .05 + w * .3 * a, 0, .18); set(13, .05 - w * .3 * a, 0, -.18); set(11, .25 + Math.max(0, w) * .5 * a); set(14, .25 + Math.max(0, -w) * .5 * a); }
    else if (st === 'chair' || st === 'sit') { hy = st === 'chair' ? .63 : .56; set(0, 0); set(1, .02 + br); set(10, -1.5, 0, .07); set(13, -1.5, 0, -.07); set(11, 1.35); set(14, 1.35); if (st === 'chair' && mv > .05) { set(4, .15 + c * .6, 0, .3); set(7, .15 + c * .6, 0, -.3); set(5, -.9 - c * .3); set(8, -.9 - c * .3); } else { set(4, -.45, 0, .16); set(7, -.45, 0, -.16); set(5, -.95); set(8, -.95); } }
    else if (st === 'ride') { hy = .96; set(1, .08 + Math.sin(rig.ph * 1.2) * .05 * mv); set(10, -1.0, 0, .52); set(13, -1.0, 0, -.52); set(11, 1.15); set(14, 1.15); set(4, -.55, 0, .1); set(7, -.55, 0, -.1); set(5, -.75); set(8, -.75); }
    else if (!s.onGround && s.airT > .12) { set(10, -.75); set(11, 1.0); set(13, -.1); set(14, .6); add(4, -.5, 0, .5); add(7, -.5, 0, -.5); }
    else {
      const am = (.36 + run * .5) * mv, kn = (.42 + run * 1.0) * mv; set(10, -c * am - run * .12, 0, .02); set(13, c * am - run * .12, 0, -.02); set(11, .06 + Math.max(0, c2) * kn + run * .15); set(14, .06 + Math.max(0, -c2) * kn + run * .15); set(12, -.05 + c * .2 * mv); set(15, -.05 - c * .2 * mv); hy = .955 - Math.abs(c) * .03 * mv * (1 + run) + Math.abs(c2) * .02 * run; P[1] = -c * .07 * mv; if (s.side) { P[1] += s.side * .5; P[7] -= s.side * .45; }
      if (s.crouch) { hy -= .3; add(10, -.85); add(13, -.85); add(11, 1.4); add(14, 1.4); add(1, .4); add(3, -.35); }
      if (s.limp) { hy -= Math.max(0, c) * .06; add(1, .06, 0, c * .06); }
      if (rig.sev.legL && !rig.pro.legL || rig.sev.legR && !rig.pro.legR) { hy = .5; add(1, .3); }
    }
    if (s.anim === 'work') { const w = (t * 1.1) % 1; sample(SW.over, w); set(uw, sk[0] * .75, 0, -.1); P[lw * 3] = sk[3]; P[hw * 3] = .3; add(1, sk[6] * .6 + .1); } else if (s.anim === 'talk') { set(B.uaR, -.55 + Math.sin(t * 2.3) * .2, 0, -.15); P[B.laR * 3] = -1.2 + Math.sin(t * 3.1) * .3; add(3, Math.sin(t * 1.9) * .06, Math.sin(t * 1.1) * .1); } else if (s.anim === 'beg') { set(B.uaR, -.8, .2, 0); P[B.laR * 3] = -.7; add(1, .25); } else if (s.anim === 'pray') { set(4, -.7, -.5, 0); set(7, -.7, .5, 0); P[15] = P[24] = -1.3; }
    if (s.armed && !s.action && s.anim === undefined && st !== 'crawl' && !(s.bow)) { add(uw, -.25); P[lw * 3] = Math.min(P[lw * 3], -.5); P[hw * 3] = .25; if (s.combat) { set(uw, -.55 - c * .1 * mv, .1 * H, -.12 * H); P[lw * 3] = -1.0; P[hw * 3] = .15; set(uo, -.5, -.3 * H, .1 * H); P[lo * 3] = -1.1; P[lo * 3 + 1] = -.5 * H; add(1, .06); if (st === 'stand') { hy -= .04; add(10, -.14); add(13, -.14); add(11, .22); add(14, .22); } } }
    if (s.blocking) { if (s.shield) { set(B.uaL, -.75, 0, .05); P[B.laL * 3] = -1.35; P[B.laL * 3 + 1] = -1.25; } else { set(uw, -1.15, .55 * H, 0); P[lw * 3] = -.95; P[hw * 3] = -.2; P[hw * 3 + 2] = .9 * H; } add(1, .08); rate = 24; }
    if (s.bow && (s.draw > 0)) { const d = clamp(s.draw, 0, 1), pi = -(s.aimPitch || 0); rate = 22; P[2 * 3 + 1] = -.95; P[3 * 3 + 1] = .9; P[3 * 3] = pi * .5; set(B.uaL, -1.5 + pi, .95, 0); set(B.laL, -.04); set(B.uaR, -1.45 + pi * .6, lerp(1.0, -.75, d), 0); set(B.laR, -.1, 0, lerp(.5, 2.25, d)); if (rig.ext.nock) rig.ext.nock.visible = true; } else { if (rig.ext.nock) rig.ext.nock.visible = false; if (s.bow && !s.action) { P[B.laL * 3] = Math.min(P[B.laL * 3], -.45); } }
    if (s.action) {
      const a = s.action, T = clamp(a.t / a.dur, 0, 1); rate = 34;
      if (a.type === 'kick') { const e = Math.sin(T * Math.PI); set(B.thR, -1.5 * e); set(B.shR, 1.3 * Math.sin(T * Math.PI * 2 > Math.PI ? 0 : T * TAU)); add(1, -.25 * e); } else if (SW[a.type]) { sample(SW[a.type], T); set(uw, sk[0], sk[1] * H, sk[2] * H); set(lw, sk[3]); set(hw, sk[4]); P[7] = sk[5] * H; P[10] = -sk[5] * .7 * H; add(1, sk[6]); if (st === 'stand' && mv < .3) { add(10, -.25 * Math.sin(T * 3.14)); add(13, .2 * Math.sin(T * 3.14)); hy -= a.type === 'low' ? .12 * Math.sin(T * 3.14) : .03; } if (st === 'crawl') P[0] = 1.15; }
    }
    if (s.stagger > 0) { const e = Math.min(1, s.stagger * 3); add(1, -.35 * e * (s.hitDir || 1)); add(2, 0, .3 * e * (rig.seed > .5 ? 1 : -1)); add(3, -.3 * e); }
    if (s.downed) { hy = .52; set(10, -.5); set(11, 1.9); set(13, .3); set(14, 1.4); add(1, .5); set(3, .4); set(4, -.5, 0, .1); set(7, -.7, 0, -.1); }
  }
  const k = rig.first ? 1 : 1 - Math.exp(-rate * dt), C = rig.cur; rig.first = false; for (let i = 0; i < 51; i++) C[i] += (P[i] - C[i]) * k; rig.hy += (hy - rig.hy) * k;
  for (let i = 0; i < 16; i++) rig.bones[i].rotation.set(C[i * 3], C[i * 3 + 1], C[i * 3 + 2]);
  rig.bones[16].rotation.x = s.dead ? 0 : .06 + clamp(sp, 0, 9) * .11 + Math.sin(t * 2.2 + sp) * .035 * (1 + sp * .2) + Math.max(0, C[3]) * -.4 - (s.stance === 'chair' || s.stance === 'sit' ? .35 : 0);
  rig.bones[0].position.set(hx, rig.hy, hz);
  for (const q in rig.pro) { const p = rig.pro[q], i = p.bi; p.root.rotation.set(C[i * 3], C[i * 3 + 1], C[i * 3 + 2]); p.hand.rotation.set(C[i * 3 + 3], C[i * 3 + 4], C[i * 3 + 5]); }
}

// ---------- Лошадь ----------
const HB = [[0, 1.12, 0, -1], [0, 1.3, .52, 0], [0, 1.88, .92, 1], [0, 1.28, -.62, 0], [.15, 1.02, .46, 0], [.15, .56, .46, 4], [-.15, 1.02, .46, 0], [-.15, .56, .46, 6], [.16, 1.05, -.5, 0], [.16, .58, -.54, 8], [-.16, 1.05, -.5, 0], [-.16, .58, -.54, 10]]; const hgeo = {};
function horseGeo(col, mane, cart) {
  const s = new Skin(); s.tube([[0, 1.12, -.74, .1, .12], [0, 1.14, -.66, .22, .24], [0, 1.13, -.46, .275, .3], [0, 1.08, -.1, .27, .29], [0, 1.07, .2, .265, .3], [0, 1.12, .48, .23, .3], [0, 1.18, .64, .15, .2], [0, 1.2, .7, .06, .1]].map(p => [p[0], p[1], p[2], p[3], p[4]]), col, 0, { seg: 16 });
  const nw = (x, y, z) => { const t = sstep(1.15, 1.4, y + z * .2); return y > 1.75 && z > .8 ? [[2, 1]] : [[0, 1 - t], [1, t]]; }; s.tube([[0, 1.12, .42, .19, .27], [0, 1.36, .62, .135, .22], [0, 1.6, .76, .1, .165], [0, 1.8, .87, .088, .13], [0, 1.92, .92, .07, .1]], col, nw, { seg: 12 }); s.tube([[0, 1.95, .86, .06, .07], [0, 1.92, .96, .088, .12], [0, 1.82, 1.1, .078, .1], [0, 1.68, 1.26, .056, .068], [0, 1.6, 1.36, .056, .062], [0, 1.565, 1.4, .035, .04]], (x, y, z) => z > 1.28 ? mane : col, 2, { seg: 12 });
  for (const e of [1, -1]) { s.cone(.03, .004, .13, e * .05, 1.99, .89, col, 2, { rz: -e * .2, seg: 6 }); s.ball(e * .074, 1.86, 1.03, .018, 0x100c0a, 2, { mt: 1, seg: 7 }); } s.tube([[0, 2.04, .88, .02, .05], [0, 1.86, .74, .024, .07], [0, 1.6, .58, .024, .08], [0, 1.4, .42, .02, .05]], mane, (x, y) => y > 1.9 ? [[2, 1]] : [[1, 1]], { seg: 8 });
  s.tube([[0, 1.3, -.68, .035], [0, 1.2, -.84, .06], [0, .9, -.9, .07], [0, .62, -.88, .02]], mane, 3, { seg: 8 });
  for (const [x, z, a, b, bk] of [[.15, .46, 4, 5, 0], [-.15, .46, 6, 7, 0], [.16, -.5, 8, 9, 1], [-.16, -.5, 10, 11, 1]]) { const w = (X, y) => y > .9 ? [[0, sstep(.95, 1.2, y)], [a, 1 - sstep(.95, 1.2, y)]] : bl(y, b, a, .5, .62), k = -bk * .05; s.tube([[x * .9, 1.18, z, .1, .15 + bk * .04], [x, .98, z, .092, .13 + bk * .03], [x, .76, z + k * .4, .062, .078], [x, .57, z + k, .05, .056], [x, .4, z + k, .036, .04], [x, .17, z + k, .034, .038], [x, .11, z + .015 + k, .042, .05]], (X, y) => y < .2 ? 0xe8dcc8 : y < .45 ? mane : col, w, { seg: 9 }); s.tube([[x, .12, z + .015 + k, .045, .05], [x, 0, z + .035 + k, .06, .072]], 0x2a201a, b, { seg: 9 }); }
  if (cart) { s.tube([[0, 1.36, .5, .02], [0, 1.3, .5, .27, .05], [0, 1.0, .56, .25, .05], [0, .86, .6, .02]], 0x4a2c18, 0, { seg: 12 }); } else { s.tube([[0, 1.375, -.3, .2, .1], [0, 1.4, -.12, .2, .05], [0, 1.39, .05, .19, .05], [0, 1.42, .16, .1, .09]], 0x6a3418, 0, { seg: 12 }); s.tube([[0, 1.36, -.4, .285, .02], [0, 1.36, .22, .285, .02]], 0x9a2a24, 0, { seg: 12 }); for (const e of [1, -1]) { s.box(.02, .4, .05, e * .285, 1.12, 0, 0x4a2c18, 0); s.box(.03, .03, .13, e * .3, .88, 0, 0xa0a4ac, 0, { mt: 1 }); } } s.tube([[0, 1.78, 1.155, .085, .09], [0, 1.76, 1.17, .086, .09]], 0x3a2214, 2, { seg: 10, cap: false }); return s.build();
}
const HC = [[0x7a4a28, 0x1e1410], [0x9a9894, 0x5a5854], [0x2e2420, 0x14100e], [0xb07a44, 0xe8dcc0]];
export class HorseRig {
  constructor(v = 0, cart = false) { const k = v + (cart ? 'c' : ''); this.group = new THREE.Group(); this.bones = HB.map(() => new THREE.Bone()); HB.forEach((r, i) => { const b = this.bones[i], p = r[3]; if (p >= 0) { this.bones[p].add(b); b.position.set(r[0] - HB[p][0], r[1] - HB[p][1], r[2] - HB[p][2]); } else b.position.set(r[0], r[1], r[2]); }); this.mesh = new THREE.SkinnedMesh(hgeo[k] ||= horseGeo(...HC[v % 4], cart), MCHAR); this.mesh.castShadow = this.mesh.receiveShadow = true; this.group.add(this.mesh); this.mesh.add(this.bones[0]); this.group.updateMatrixWorld(true); this.mesh.bind(new THREE.Skeleton(this.bones)); this.mesh.boundingSphere = new THREE.Sphere(new V3(0, 1, .2), 1.8); this.ph = rand(6); this.t = rand(9); }
  update(sp, dt, dead) {
    const b = this.bones; this.t += dt; if (dead) { this.d = Math.min(1, (this.d || 0) + dt * 1.6); const e = this.d * this.d; b[0].rotation.z = 1.5 * e; b[0].position.y = lerp(1.12, .3, e); for (let i = 4; i < 12; i++) b[i].rotation.x = (i % 2 ? .4 : -.3) * e; b[1].rotation.x = .5 * e; return; }
    this.ph += dt * (sp < .05 ? 0 : 2.4 + sp * 1.02); const run = clamp((sp - 3.5) / 4, 0, 1), m = clamp(sp / 1.2, 0, 1), A = (.34 + run * .45) * m, o = [0, lerp(Math.PI, .5, run), lerp(Math.PI * 1.5, Math.PI, run), lerp(Math.PI * .5, Math.PI + .5, run)];
    [4, 6, 8, 10].forEach((i, k) => { const p = this.ph + o[k]; b[i].rotation.x = Math.sin(p) * A; b[i + 1].rotation.x = (k < 2 ? 1 : .8) * Math.max(0, -Math.cos(p)) * (.7 + run * .6) * m; });
    b[0].position.y = 1.12 + Math.sin(this.ph * (run > .5 ? 1 : 2)) * (.015 + run * .06) * m; b[0].rotation.x = Math.sin(this.ph + .8) * .06 * run; const gr = m < .1 ? sstep(.35, .7, Math.sin(this.t * .22)) : 0; b[1].rotation.x = gr * 1.15 + run * .3 + Math.sin(this.ph) * .06 * m; b[2].rotation.x = gr * -.1 - run * .15 + Math.sin(this.t * .8) * .03; b[3].rotation.set(-.1 - run * .7, 0, Math.sin(this.t * 1.9) * .16);
  }
}
// ---------- Повозка корована ----------
let wagonG, wheelG;
export function wagonMesh(col = 0xe8dcc0) {
  const g = new THREE.Group(); if (!wheelG) { const s = new Skin(), t = new THREE.TorusGeometry(.52, .05, 6, 24); t.rotateY(Math.PI / 2); s.add(t, 0x6a4628, 0, 0); for (let i = 0; i < 5; i++) { s.box(.05, 1.02, .05, 0, 0, 0, 0x7a5430, 0); s.parts.at(-1).rotateX(i * Math.PI / 5); } const c = new THREE.CylinderGeometry(.1, .1, .22, 10); c.rotateZ(Math.PI / 2); s.add(c, 0x4a3a30, .3, 0); wheelG = s.build(); }
  const s = new Skin(); s.box(1.7, .14, 3.3, 0, .82, 0, 0x8a6038, 0); for (const e of [1, -1]) { s.box(.09, .62, 3.3, e * .85, 1.15, 0, 0x9a6c40, 0, { rz: -e * .1 }); for (let i = -1; i <= 1; i++) s.box(.12, .8, .1, e * .9, 1.12, i * 1.3, 0x6a4628, 0, { rz: -e * .1 }); s.tube([[e * .42, .7, 1.5, .04], [e * .42, .95, 3.5, .035]], 0x7a5430, 0, { seg: 7 }); } s.box(1.7, .55, .09, 0, 1.12, -1.65, 0x9a6c40, 0); s.box(1.7, .08, .5, 0, 1.3, 1.5, 0x7a5030, 0); for (const z of [-1, 1]) s.box(1.9, .1, .1, 0, .55, z, 0x5a3c22, 0);
  const cg = new THREE.CylinderGeometry(.98, .98, 2.7, 16, 6, true, -Math.PI / 2, Math.PI); cg.rotateX(-Math.PI / 2); cg.scale(.96, 1.12, 1); cg.translate(0, 1.42, -.3); const p = cg.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + Math.cos((p.getZ(i) + .3) * 7) * .025; p.setX(i, p.getX(i) * k); p.setY(i, 1.42 + (p.getY(i) - 1.42) * k); } cg.computeVertexNormals(); const inner = cg.clone(); inner.scale(.985, .99, 1); const ii = inner.index.array; for (let i = 0; i < ii.length; i += 3) { const q = ii[i]; ii[i] = ii[i + 1]; ii[i + 1] = q; } const nn = inner.attributes.normal; for (let i = 0; i < nn.count; i++) nn.setXYZ(i, -nn.getX(i), -nn.getY(i), -nn.getZ(i)); s.add(cg, (x, y, z) => Math.abs(Math.round((z + .3) / .9) * .9 - z - .3) < .1 ? 0xb89a68 : col, 0, 0); s.add(inner, 0x8a7a5c, 0, 0);
  const r = rng(5); for (let i = 0; i < 9; i++) { const x = r.range(-.5, .5), z = r.range(-1.4, .6), q = r.range(.3, .5); i % 3 === 0 ? s.ball(x, 1.1, z, 1, 0xc0a070, 0, { sx: q * .6, sy: q * .7, sz: q * .6 }) : i % 3 === 1 ? s.box(q, q, q, x, .9 + q / 2, z, 0xa87a48, 0, { ry: r() * 2 }) : s.ball(x, 1.05, z, 1, 0xa83a3a, 0, { sx: .16, sy: .16, sz: .4 }); }
  const m = new THREE.Mesh(s.build(), MCHAR); m.castShadow = m.receiveShadow = true; g.add(m); g.userData.wheels = []; for (const x of [-1, 1]) for (const z of [-1, 1]) { const w = new THREE.Mesh(wheelG, MCHAR); w.position.set(x * 1.02, .57, z); w.castShadow = true; g.add(w); g.userData.wheels.push(w); } return g;
}
