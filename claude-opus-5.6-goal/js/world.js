// Мир: рельеф, река, дороги, столкновения, навигационная сетка и поиск пути.
import { THREE, G, clamp, lerp, sstep, noise, fbm, ridged, rng } from './core.js';
import { air, CLOUD } from './gfx.js';
import { T } from './tex.js';

export const HALF = 600, N = 601, STEP = 2;
const H = new Float32Array(N * N);
export const HMAP = H;

export const SITES = {
  palace:  { x: 330, z: -330, r: 92, b: 140, h: 24, name: 'Дворец императора' },
  village: { x: 300, z: 285,  r: 70, b: 112, h: 13, name: 'Село Корованово' },
  elf:     { x: -310, z: 300, r: 46, b: 84, h: 16, name: 'Лесное поселение' },
  fort:    { x: -330, z: -345, r: 56, b: 92, h: 66, name: 'Старый форт' },
  outpost: { x: 108, z: -200, r: 20, b: 34, name: 'Имперская застава' },
  camp:    { x: 165, z: 150, r: 17, b: 32, name: 'Лагерь разбойников' },
  tavern:  { x: 135, z: 28, r: 18, b: 32, name: 'Трактир «Джва года»' },
  ruins:   { x: -105, z: 105, r: 16, b: 30, name: 'Древние руины' },
};

export const riverX = z => 26 * Math.sin(z * 0.0085) + 9 * Math.sin(z * 0.023 + 1.3);
export const riverY = z => lerp(10.2, 5.2, (z + HALF) / (2 * HALF));

const vilW = (x, z) => sstep(50, -130, x) * sstep(30, -150, z);
export const elfW = (x, z) => sstep(10, -70, x) * sstep(-20, 60, z);

function baseH(x, z) {
  const m = vilW(x, z);
  let h = 13 + fbm(x * 0.0062, z * 0.0062, 4) * 13 + fbm(x * 0.03 + 9, z * 0.03, 3) * 1.6;
  if (m > 0) h += m * (10 + ridged(x * 0.0058 + 3, z * 0.0058, 5) * 105 - 12);
  const d = Math.max(Math.abs(x), Math.abs(z));
  h += sstep(515, 610, d + noise(x * 0.012, z * 0.012) * 22) * (46 + ridged(x * 0.011, z * 0.011, 4) * 60);
  const rd = Math.abs(x - riverX(z)), wl = riverY(z);
  h = lerp(wl + 1.5, h, sstep(8, 62, rd));
  return Math.max(h, wl + 1.2);
}

export function heightAt(x, z) {
  const fx = clamp((x + HALF) / STEP, 0, N - 1.001), fz = clamp((z + HALF) / STEP, 0, N - 1.001);
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * N + i;
  // та же диагональ, что и в меше
  return u + v <= 1 ? H[k] + (H[k + 1] - H[k]) * u + (H[k + N] - H[k]) * v
    : H[k + N + 1] + (H[k + N] - H[k + N + 1]) * (1 - u) + (H[k + 1] - H[k + N + 1]) * (1 - v);
}
export function normalAt(x, z, out = new THREE.Vector3()) {
  const e = 1.5; return out.set(heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)).normalize();
}
export const waterDepth = (x, z) => { const d = Math.abs(x - riverX(z)); return d > 14 ? 0 : Math.max(0, riverY(z) - heightAt(x, z)); };

// ---------- Дороги ----------
const ROAD_DEF = [
  [[300, 285], [306, 200], [285, 110], [270, 20], [300, -80], [330, -170], [330, -262]],
  [[300, 285], [220, 265], [120, 236], [48, 222], [0, 220], [-50, 226], [-130, 255], [-220, 292], [-310, 300]],
  [[330, -234], [262, -215], [170, -228], [60, -240], [0, -240], [-70, -230], [-160, -200], [-250, -170]],
  [[-330, -290], [-318, -235], [-250, -170], [-232, -60], [-255, 60], [-290, 170], [-306, 250], [-310, 300]],
  [[270, 20], [190, 6], [120, 2], [60, -4], [0, 0], [-70, 10], [-160, -12], [-232, -60]],
];
export const roads = [];
export const bridges = [];

function buildHeights() {
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[j * N + i] = baseH(i * STEP - HALF, j * STEP - HALF);
  for (const s of Object.values(SITES)) {
    if (s.h === undefined) s.h = heightAt(s.x, s.z);
    const R = Math.ceil(s.b / STEP), ci = Math.round((s.x + HALF) / STEP), cj = Math.round((s.z + HALF) / STEP);
    for (let j = Math.max(0, cj - R); j <= Math.min(N - 1, cj + R); j++) for (let i = Math.max(0, ci - R); i <= Math.min(N - 1, ci + R); i++) {
      const x = i * STEP - HALF, z = j * STEP - HALF, d = Math.hypot(x - s.x, z - s.z);
      if (d < s.b) H[j * N + i] = lerp(s.h + (s === SITES.elf ? noise(x * 0.05, z * 0.05) * 0.8 : 0), H[j * N + i], sstep(s.r, s.b, d));
    }
  }
  const wd = new Float32Array(N * N), wh = new Float32Array(N * N);
  for (const def of ROAD_DEF) {
    const curve = new THREE.CatmullRomCurve3(def.map(p => new THREE.Vector3(p[0], 0, p[1])), false, 'centripetal');
    const n = Math.round(curve.getLength() / 2), pts = curve.getSpacedPoints(n);
    let hs = pts.map(p => heightAt(p.x, p.z));
    for (let it = 0; it < 4; it++) {
      const w = 12, out = hs.slice();
      for (let i = 1; i < hs.length - 1; i++) { const r = Math.min(w, i, hs.length - 1 - i); let s = 0; for (let k = -r; k <= r; k++) s += hs[i + k]; out[i] = s / (2 * r + 1); }
      hs = out;
    }
    for (const b of [0]) for (let i = 0; i < pts.length; i++) { const p = pts[i]; if (Math.abs(p.x - riverX(p.z)) < 60) hs[i] = Math.max(hs[i], riverY(p.z) + 1.9); }
    wd.fill(99);
    for (let q = 0; q < pts.length; q++) {
      const p = pts[q], R = 7, ci = Math.round((p.x + HALF) / STEP), cj = Math.round((p.z + HALF) / STEP);
      for (let j = Math.max(0, cj - R); j <= Math.min(N - 1, cj + R); j++) for (let i = Math.max(0, ci - R); i <= Math.min(N - 1, ci + R); i++) {
        const d = Math.hypot(i * STEP - HALF - p.x, j * STEP - HALF - p.z), k = j * N + i;
        if (d < wd[k]) { wd[k] = d; wh[k] = hs[q]; }
      }
    }
    for (let k = 0; k < N * N; k++) if (wd[k] < 13.5) H[k] = lerp(wh[k], H[k], sstep(3.2, 13.5, wd[k]));
    pts.forEach((p, i) => p.y = hs[i]);
    roads.push(pts);
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1].x - riverX(pts[i - 1].z), b = pts[i].x - riverX(pts[i].z);
      if (a * b <= 0) { const p = pts[i], q0 = pts[Math.max(0, i - 6)], q1 = pts[Math.min(pts.length - 1, i + 6)];
        bridges.push({ x: riverX(p.z), z: p.z, y: Math.max(q0.y, q1.y, p.y) + 0.12, yaw: Math.atan2(q1.x - q0.x, q1.z - q0.z) }); }
    }
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * STEP - HALF, z = j * STEP - HALF, d = Math.abs(x - riverX(z));
    if (d < 11) { const wl = riverY(z), t = d / 11; H[j * N + i] = Math.min(H[j * N + i], wl - 1.05 + 2.4 * t * t * t); }
  }
}

// ---------- Сплат-карта ----------
export const SPN = 1200; // 1 м на тексель
export const splat = new Uint8Array(SPN * SPN * 4);
export function forestAt(x, z) {
  const e = elfW(x + noise(x * 0.015, z * 0.015) * 40, z + noise(x * 0.015 + 50, z * 0.015) * 40);
  let f = e * (0.72 + 0.5 * noise(x * 0.018, z * 0.018 + 20));
  f = Math.max(f, sstep(0.18, 0.5, noise(x * 0.011 + 80, z * 0.011 - 40)) * 0.75);
  f *= 1 - vilW(x, z) * 0.75;
  for (const s of Object.values(SITES)) f *= sstep(s === SITES.elf ? 26 : s.r * 0.9, s === SITES.elf ? 46 : s.r * 1.25, Math.hypot(x - s.x, z - s.z));
  return clamp(f, 0, 1);
}
let roadD;
export const roadDist = (x, z) => { const i = clamp(Math.round(x + HALF), 0, SPN - 1), j = clamp(Math.round(z + HALF), 0, SPN - 1); return roadD[j * SPN + i]; };
function buildSplat() {
  roadD = new Float32Array(SPN * SPN).fill(99);
  for (const pts of roads) for (let q = 0; q < pts.length - 1; q++) for (let s = 0; s < 2; s++) {
    const px = lerp(pts[q].x, pts[q + 1].x, s / 2), pz = lerp(pts[q].z, pts[q + 1].z, s / 2), ci = Math.round(px + HALF), cj = Math.round(pz + HALF);
    for (let j = Math.max(0, cj - 9); j <= Math.min(SPN - 1, cj + 9); j++) for (let i = Math.max(0, ci - 9); i <= Math.min(SPN - 1, ci + 9); i++) {
      const d = Math.hypot(i - HALF - px, j - HALF - pz), k = j * SPN + i; if (d < roadD[k]) roadD[k] = d;
    }
  }
  const pal = SITES.palace, vil = SITES.village, fort = SITES.fort;
  for (let j = 0; j < SPN; j++) for (let i = 0; i < SPN; i++) {
    const x = i - HALF + 0.5, z = j - HALF + 0.5, k = j * SPN + i, d = roadD[k] + noise(x * 0.3, z * 0.3) * 0.9;
    let road = 1 - sstep(1.9, 3.4, d), cob = 0;
    const inPal = Math.max(Math.abs(x - pal.x), Math.abs(z - pal.z));
    if (inPal < 66) cob = (Math.abs(x - pal.x) < 9 + noise(x * .2, z * .2) || Math.abs(z - (pal.z + 22)) < 12 || Math.abs(x - pal.x) < 30 && z < pal.z + 30 && z > pal.z - 40) ? 1 : 0;
    const dv = Math.hypot(x - vil.x, z - vil.z); cob = Math.max(cob, 1 - sstep(20, 24, dv + noise(x * .2, z * .2) * 3));
    const df = Math.hypot(x - fort.x, z - fort.z); road = Math.max(road, (1 - sstep(38, 52, df + noise(x * .1, z * .1) * 9)) * 0.85);
    for (const key of ['outpost', 'camp', 'tavern']) { const s = SITES[key]; road = Math.max(road, (1 - sstep(6, 15, Math.hypot(x - s.x, z - s.z) + noise(x * .2, z * .2) * 5)) * 0.8); }
    { const s = SITES.elf; road = Math.max(road, (1 - sstep(3, 13, Math.hypot(x - s.x, z - s.z) + noise(x * .15, z * .15) * 7)) * 0.7); }
    const f = forestAt(x, z), h = heightAt(x, z), ny = 2 / Math.hypot(heightAt(x - 1, z) - heightAt(x + 1, z), 2, heightAt(x, z - 1) - heightAt(x, z + 1));
    let g = (1 - road) * (1 - cob) * sstep(0.72, 0.9, ny) * (1 - sstep(44, 66, h)) * (1 - vilW(x, z) * 0.7);
    g *= waterDepth(x, z) > 0 || Math.abs(x - riverX(z)) < 8 ? 0 : 1;
    splat[k * 4] = road * 255; splat[k * 4 + 1] = f * 255; splat[k * 4 + 2] = cob * 255; splat[k * 4 + 3] = g * 255;
  }
}
export const grassAt = (x, z) => splat[(clamp(Math.floor(z + HALF), 0, SPN - 1) * SPN + clamp(Math.floor(x + HALF), 0, SPN - 1)) * 4 + 3] / 255;

// ---------- Столкновения ----------
const CS = 8, CW = Math.ceil(2 * HALF / CS);
const cells = Array.from({ length: CW * CW }, () => []);
export const colliders = [];
let stamp = 0;
function insert(c, rad) {
  c.s_ = 0; c.id = colliders.length; colliders.push(c);
  const i0 = clamp(Math.floor((c.x - rad - 1 + HALF) / CS), 0, CW - 1), i1 = clamp(Math.floor((c.x + rad + 1 + HALF) / CS), 0, CW - 1);
  const j0 = clamp(Math.floor((c.z - rad - 1 + HALF) / CS), 0, CW - 1), j1 = clamp(Math.floor((c.z + rad + 1 + HALF) / CS), 0, CW - 1);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cells[j * CW + i].push(c);
  return c;
}
/** Повёрнутый параллелепипед. walk: по нему ходят, навигация его не блокирует; ghost: мешает только камере и стрелам. */
export const addBox = (x, z, hx, hz, yaw, y0, y1, o = {}) => insert({ t: 0, x, z, hx, hz, c: Math.cos(yaw), s: Math.sin(yaw), y0, y1, yb: y1, ...o }, Math.hypot(hx, hz));
export const addRamp = (x, z, hx, hz, yaw, y0, ya, yb, o = {}) => insert({ t: 0, ramp: true, x, z, hx, hz, c: Math.cos(yaw), s: Math.sin(yaw), y0, y1: ya, yb, walk: true, ...o }, Math.hypot(hx, hz));
export const addCyl = (x, z, r, y0, y1, o = {}) => insert({ t: 1, x, z, r, y0, y1, ...o }, r);
const cellAt = (x, z) => cells[clamp(Math.floor((z + HALF) / CS), 0, CW - 1) * CW + clamp(Math.floor((x + HALF) / CS), 0, CW - 1)];
const topAt = (c, lz) => c.ramp ? lerp(c.y1, c.yb, clamp((lz + c.hz) / (2 * c.hz), 0, 1)) : c.y1;
export const STEP_UP = 0.55;

/** Выталкивает круг радиуса r из препятствий; возвращает true, если был контакт. */
export function resolve(p, r, feet, height) {
  let hit = false;
  const list = cellAt(p.x, p.z);
  for (let i = 0; i < list.length; i++) {
    const c = list[i]; if (c.ghost || c.off || feet + height < c.y0) continue;
    const dx = p.x - c.x, dz = p.z - c.z;
    if (c.t === 1) {
      if (feet > c.y1 - STEP_UP) continue;
      const R = c.r + r, d2 = dx * dx + dz * dz;
      if (d2 < R * R) { const d = Math.sqrt(d2) || 0.001; p.x = c.x + dx / d * R; p.z = c.z + dz / d * R; hit = true; }
    } else {
      const lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c;
      if (Math.abs(lx) >= c.hx + r || Math.abs(lz) >= c.hz + r) continue;
      if (feet > topAt(c, lz) - STEP_UP) continue;
      const qx = clamp(lx, -c.hx, c.hx), qz = clamp(lz, -c.hz, c.hz);
      let ox = lx - qx, oz = lz - qz, nx, nz; const d2 = ox * ox + oz * oz;
      if (d2 > 1e-8) { if (d2 >= r * r) continue; const d = Math.sqrt(d2), k = r / d; nx = qx + ox * k; nz = qz + oz * k; }
      else { const px = c.hx - Math.abs(lx), pz = c.hz - Math.abs(lz); if (px < pz) { nx = Math.sign(lx || 1) * (c.hx + r); nz = lz; } else { nx = lx; nz = Math.sign(lz || 1) * (c.hz + r); } }
      p.x = c.x + nx * c.c + nz * c.s; p.z = c.z - nx * c.s + nz * c.c; hit = true;
    }
  }
  return hit;
}
/** Высота опоры под точкой с учётом крыш, мостов и лестниц. */
export function groundAt(x, z, feet) {
  let h = heightAt(x, z);
  const list = cellAt(x, z);
  for (let i = 0; i < list.length; i++) {
    const c = list[i]; if (c.ghost || c.off) continue;
    const dx = x - c.x, dz = z - c.z; let top;
    if (c.t === 1) { if (dx * dx + dz * dz > c.r * c.r) continue; top = c.y1; }
    else { const lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c; if (Math.abs(lx) > c.hx || Math.abs(lz) > c.hz) continue; top = topAt(c, lz); }
    if (top <= feet + STEP_UP && top > h) h = top;
  }
  return h;
}
/** Луч по препятствиям и рельефу. Возвращает расстояние либо maxD, если пусто. */
export function raycast(o, d, maxD, terrain = true, skipThin = false) {
  let best = maxD; stamp++;
  for (let s = 0; ; s += 4) {
    const t = Math.min(s, maxD), list = cellAt(o.x + d.x * t, o.z + d.z * t);
    for (let i = 0; i < list.length; i++) {
      const c = list[i]; if (c.s_ === stamp || c.off) continue; c.s_ = stamp;
      if (skipThin && c.thin) continue;
      const dx = o.x - c.x, dz = o.z - c.z; let t0 = 0, t1 = best;
      if (Math.abs(d.y) > 1e-6) { let a = (c.y0 - o.y) / d.y, b = (Math.max(c.y1, c.yb || 0) - o.y) / d.y; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); }
      else if (o.y < c.y0 || o.y > c.y1) continue;
      if (t0 > t1) continue;
      if (c.t === 1) {
        const A = d.x * d.x + d.z * d.z, B = dx * d.x + dz * d.z, C = dx * dx + dz * dz - c.r * c.r, D = B * B - A * C;
        if (A < 1e-8) { if (C > 0) continue; } else { if (D < 0) continue; const q = Math.sqrt(D); t0 = Math.max(t0, (-B - q) / A); t1 = Math.min(t1, (-B + q) / A); }
      } else {
        const lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c, vx = d.x * c.c - d.z * c.s, vz = d.x * c.s + d.z * c.c;
        if (Math.abs(vx) > 1e-6) { let a = (-c.hx - lx) / vx, b = (c.hx - lx) / vx; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); } else if (Math.abs(lx) > c.hx) continue;
        if (Math.abs(vz) > 1e-6) { let a = (-c.hz - lz) / vz, b = (c.hz - lz) / vz; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); } else if (Math.abs(lz) > c.hz) continue;
      }
      if (t0 <= t1 && t0 < best && t1 > 0) best = t0;
    }
    if (s >= maxD) break;
  }
  if (terrain) { const st = maxD > 12 ? 1.5 : 0.4; for (let t = st; t < best; t += st) if (o.y + d.y * t < heightAt(o.x + d.x * t, o.z + d.z * t)) { best = Math.max(0, t - st * 0.5); break; } }
  return best;
}
const _o = new THREE.Vector3(), _d = new THREE.Vector3();
export function losClear(a, b, ha = 1.6, hb = 1.3) {
  _o.set(a.x, a.y + ha, a.z); _d.set(b.x - a.x, b.y + hb - a.y - ha, b.z - a.z); const l = _d.length(); _d.multiplyScalar(1 / (l || 1));
  return raycast(_o, _d, l, true, true) >= l - 0.3;
}

// ---------- Навигация ----------
export const NC = 3, NW = 400;
const nav = new Uint8Array(NW * NW);
const ni = x => clamp(Math.floor((x + HALF) / NC), 0, NW - 1);
const nx = i => i * NC - HALF + NC / 2;
export function buildNav() {
  for (let j = 0; j < NW; j++) for (let i = 0; i < NW; i++) {
    const x = nx(i), z = nx(j);
    if (Math.abs(x) > 575 || Math.abs(z) > 575) { nav[j * NW + i] = 0; continue; }
    const dh = Math.max(Math.abs(heightAt(x + 1.5, z) - heightAt(x - 1.5, z)), Math.abs(heightAt(x, z + 1.5) - heightAt(x, z - 1.5))) / 3;
    let c = dh > 0.95 ? 0 : dh > 0.6 ? 9 : dh > 0.35 ? 5 : 3;
    if (c && roadDist(x, z) < 3.5) c = 2;
    if (c && waterDepth(x, z) > 0.35) c = 14;
    nav[j * NW + i] = c;
  }
  for (const c of colliders) {
    if (c.ghost || c.walk) continue;
    const R = (c.t === 1 ? c.r : Math.hypot(c.hx, c.hz)) + 1; if (c.t === 1 && c.r < 0.9) continue;
    for (let j = ni(c.z - R); j <= ni(c.z + R); j++) for (let i = ni(c.x - R); i <= ni(c.x + R); i++) {
      const x = nx(i), z = nx(j), g = heightAt(x, z);
      if (c.y1 < g + 0.7 || c.y0 > g + 1.8) continue;
      const dx = x - c.x, dz = z - c.z, m = 0.75;
      const inside = c.t === 1 ? Math.hypot(dx, dz) < c.r + m : Math.abs(dx * c.c - dz * c.s) < c.hx + m && Math.abs(dx * c.s + dz * c.c) < c.hz + m;
      if (inside) nav[j * NW + i] = 0;
    }
  }
  for (const b of bridges) for (let t = -14; t <= 14; t += 1) for (let s = -1.4; s <= 1.4; s += 1.4) nav[ni(b.z + Math.cos(b.yaw) * t - Math.sin(b.yaw) * s) * NW + ni(b.x + Math.sin(b.yaw) * t + Math.cos(b.yaw) * s)] = 2;
}
export const navFree = (x, z) => nav[ni(z) * NW + ni(x)] > 0;
export function navLine(ax, az, bx, bz) {
  const l = Math.hypot(bx - ax, bz - az), n = Math.ceil(l / 1.2);
  for (let i = 0; i <= n; i++) { const t = i / (n || 1), c = nav[ni(az + (bz - az) * t) * NW + ni(ax + (bx - ax) * t)]; if (c === 0 || c === 14) return false; }
  return true;
}
export function nearestFree(x, z, R = 8) {
  const ci = ni(x), cj = ni(z); if (nav[cj * NW + ci]) return cj * NW + ci;
  let best = -1, bd = 1e9;
  for (let j = Math.max(0, cj - R); j <= Math.min(NW - 1, cj + R); j++) for (let i = Math.max(0, ci - R); i <= Math.min(NW - 1, ci + R); i++) if (nav[j * NW + i]) { const d = (i - ci) ** 2 + (j - cj) ** 2; if (d < bd) { bd = d; best = j * NW + i; } }
  return best;
}
export function freeSpot(x, z, r = 4) { for (let i = 0; i < 14; i++) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * r, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (navFree(px, pz)) return { x: px, z: pz }; } const k = nearestFree(x, z, 12); return k < 0 ? { x, z } : { x: nx(k % NW), z: nx((k / NW) | 0) }; }

const gs = new Float32Array(NW * NW), par = new Int32Array(NW * NW), st = new Int32Array(NW * NW); let run = 0;
const heapK = new Int32Array(NW * NW * 2), heapF = new Float32Array(NW * NW * 2); let hn = 0;
function push(k, f) { let i = hn++; while (i > 0) { const p = (i - 1) >> 1; if (heapF[p] <= f) break; heapF[i] = heapF[p]; heapK[i] = heapK[p]; i = p; } heapF[i] = f; heapK[i] = k; }
function pop() { const k = heapK[0], f = heapF[--hn], kk = heapK[hn]; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= hn) break; if (c + 1 < hn && heapF[c + 1] < heapF[c]) c++; if (heapF[c] >= f) break; heapF[i] = heapF[c]; heapK[i] = heapK[c]; i = c; } heapF[i] = f; heapK[i] = kk; return k; }
/** A* по сетке 3 м. Возвращает массив точек {x,z} или null. */
export function findPath(ax, az, bx, bz) {
  const s = nearestFree(ax, az), e = nearestFree(bx, bz); if (s < 0 || e < 0) return null;
  run++; hn = 0; const ei = e % NW, ej = (e / NW) | 0;
  const hh = k => { const dx = Math.abs(k % NW - ei), dz = Math.abs(((k / NW) | 0) - ej); return (dx + dz - 0.586 * Math.min(dx, dz)) * 2.4; };
  gs[s] = 0; par[s] = -1; st[s] = run * 2; push(s, hh(s)); let found = false;
  while (hn) {
    const k = pop(); if (st[k] === run * 2 + 1) continue; st[k] = run * 2 + 1;
    if (k === e) { found = true; break; }
    const i = k % NW, j = (k / NW) | 0;
    for (let q = 0; q < 8; q++) {
      const di = q < 3 ? -1 : q < 5 ? 0 : 1, dj = q < 3 ? q - 1 : q < 5 ? (q - 3) * 2 - 1 : q - 6, a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= NW || b >= NW) continue;
      const m = b * NW + a, c = nav[m]; if (!c || st[m] === run * 2 + 1) continue;
      if (di && dj && (!nav[j * NW + a] || !nav[b * NW + i])) continue;
      const g = gs[k] + c * (di && dj ? 1.414 : 1);
      if (st[m] !== run * 2 || g < gs[m]) { gs[m] = g; par[m] = k; st[m] = run * 2; push(m, g + hh(m)); }
    }
  }
  if (!found) return null;
  const raw = []; for (let k = e; k >= 0; k = par[k]) raw.push({ x: nx(k % NW), z: nx((k / NW) | 0) }); raw.reverse();
  if (navFree(bx, bz)) raw[raw.length - 1] = { x: bx, z: bz };
  const out = [raw[0]]; let a = 0;
  while (a < raw.length - 1) { let b = Math.min(raw.length - 1, a + 10); while (b > a + 1 && !navLine(raw[a].x, raw[a].z, raw[b].x, raw[b].z)) b--; out.push(raw[b]); a = b; }
  return out;
}
/** Маршрут по дорогам: части [номер дороги, точка начала, точка конца]. */
export function roadRoute(parts) {
  const out = [];
  for (const [r, a, b] of parts) {
    const pts = roads[r], near = p => { let bi = 0, bd = 1e9; pts.forEach((q, i) => { const d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2; if (d < bd) { bd = d; bi = i; } }); return bi; };
    const i = near(a), j = near(b); if (i < j) for (let k = i; k <= j; k += 2) out.push({ x: pts[k].x, z: pts[k].z }); else for (let k = i; k >= j; k -= 2) out.push({ x: pts[k].x, z: pts[k].z });
  }
  return out;
}

// ---------- Меши ----------
export const U = { time: { value: 0 }, night: { value: 0 } };
function terrainMaterial() {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const sp = new THREE.DataTexture(splat, SPN, SPN); sp.magFilter = sp.minFilter = THREE.LinearFilter; sp.needsUpdate = true;
  G.splatTex = sp;
  m.onBeforeCompile = s => {
    air(s); Object.assign(s.uniforms, { tForest: { value: T.forest }, tSplat: { value: sp }, tGrass: { value: T.grass }, tDirt: { value: T.dirt }, tRock: { value: T.rock }, tCob: { value: T.cobble } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position; vN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW; varying vec3 vN; uniform sampler2D tSplat,tGrass,tDirt,tRock,tCob,tForest; float hBump; uniform float uWet;
${CLOUD}`)
      .replace('#include <map_fragment>', `
      vec4 sp = texture2D(tSplat, (vW.xz+600.)/1200.); vec3 n=normalize(vN);
      vec3 g1=texture2D(tGrass,vW.xz*.23).rgb, g2=texture2D(tGrass,vW.xz*.031+.3).rgb; float mac=texture2D(tDirt,vW.xz*.0041).r;
      vec3 d1=texture2D(tDirt,vW.xz*.2).rgb; vec3 d2=texture2D(tDirt,vW.zx*vec2(.043,-.043)+.4).rgb; float far=smoothstep(12.,70.,length(vViewPosition)); d1=mix(d1,d2*1.05,.35+far*.5); g1=mix(g1,g2,far*.6);
      vec3 rk = abs(n.x)>abs(n.z) ? texture2D(tRock,vW.zy*.085).rgb : texture2D(tRock,vW.xy*.085).rgb; rk=mix(rk,texture2D(tRock,vW.xz*.085).rgb,smoothstep(.55,.85,n.y)); vec3 rk2 = abs(n.x)>abs(n.z) ? texture2D(tRock,vW.zy*vec2(.021,.029)+.2).rgb : texture2D(tRock,vW.xy*vec2(.021,.029)+.2).rgb; rk=mix(rk*(.45+1.1*rk2),rk2,far*.55); if(far<.98){ float rd=dot(abs(n.x)>abs(n.z)?texture2D(tRock,vW.zy*.43).rgb:texture2D(tRock,vW.xy*.43).rgb,vec3(.34)); rk*=mix(clamp(1.+(rd-.2)*2.6,.55,1.6),1.,far); } rk*=.86+.28*sin(vW.y*.9+rk2.r*9.)*(1.-n.y);
      float wv = smoothstep(50.,-130.,vW.x)*smoothstep(30.,-150.,vW.z), we=smoothstep(10.,-70.,vW.x)*smoothstep(-20.,60.,vW.z), wh=smoothstep(-20.,60.,vW.x)*smoothstep(-30.,80.,vW.z);
      vec3 gt = mix(vec3(.68,.80,.45), vec3(.86,.85,.47), wh*(.35+mac)); gt=mix(gt,vec3(.47,.60,.35),we); gt=mix(gt,vec3(.66,.60,.42),wv*.9);
      vec3 col = g1*(.55+.9*g2)*gt*1.75*(.72+.62*mac);
      vec3 fl=mix(texture2D(tForest,vW.xz*.17).rgb,texture2D(tForest,vW.zx*.041).rgb,.3+far*.45); float fk=smoothstep(.12,.62,sp.g+(g1.g-.4)*.5); col = mix(col, fl*mix(vec3(.95,.98,.8),vec3(.8,.74,.7),wv)*(.75+.6*mac), fk*.92);
      float slope = smoothstep(.86,.70,n.y+(g1.g-.5)*.16);
      vec3 rc = rk*mix(vec3(.95,.92,.86),vec3(.74,.69,.70),wv);
      col = mix(col, rc, max(slope, smoothstep(40.,70.,vW.y+(rk.g-.5)*26.)*.85));
      float rd = smoothstep(.30,.62,sp.r+(d1.g-.5)*.55); col=mix(col,d1*mix(vec3(1.02,.80,.55),vec3(.62,.55,.52),wv),rd*(1.-slope*.6));
      col = mix(col, mix(texture2D(tCob,vW.xz*.27).rgb,texture2D(tCob,vW.xz*.05).rgb,far*.4)*(.8+.4*mac)*vec3(1.05,.98,.88), smoothstep(.35,.6,sp.b));
      float snow = smoothstep(74.,94.,vW.y+(rk.r-.5)*22.+(mac-.5)*24.)*smoothstep(.5,.74,n.y); col=mix(col,vec3(.93,.95,1.),snow);
      hBump=dot(col,vec3(.4,.5,.1)); col*=1.-uWet*.35; col*=cloudSh(vW.xz); diffuseColor.rgb = col;`)
      .replace('#include <normal_fragment_maps>', `{ float bf=1.-smoothstep(4.,26.,length(vViewPosition)); if(bf>.01){ vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition); vec3 r1=cross(dy,normal),r2=cross(normal,dx); float dt=dot(dx,r1); vec3 gr=sign(dt)*(dFdx(hBump)*r1+dFdy(hBump)*r2)*.11*bf; normal=normalize(abs(dt)*normal-gr); } }`);
  };
  return m;
}
export function buildTerrain(scene) {
  buildHeights(); buildSplat();
  const root = new THREE.Group(), CH = 12, Q = 50, V = Q + 1;
  const NX = new Float32Array(N * N * 3), n = new THREE.Vector3();
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = H[j * N + Math.max(0, i - 1)], b = H[j * N + Math.min(N - 1, i + 1)], c = H[Math.max(0, j - 1) * N + i], d = H[Math.min(N - 1, j + 1) * N + i];
    n.set(a - b, 2 * STEP, c - d).normalize(); n.toArray(NX, (j * N + i) * 3);
  }
  const idx = [1, 2, 5].map(s => {
    const o = []; const at = (i, j) => j * V + i, sk = V * V;
    for (let j = 0; j < Q; j += s) for (let i = 0; i < Q; i += s) { const a = at(i, j), b = at(i + s, j), c = at(i, j + s), d = at(i + s, j + s); o.push(a, c, b, b, c, d); }
    for (let i = 0; i < Q; i += s) { // юбки по краям прячут стыки уровней
      const q = (a, b, sa, sb) => o.push(a, b, sa, b, sb, sa, b, a, sa, b, sa, sb);
      q(at(i, 0), at(i + s, 0), sk + i, sk + i + s); q(at(i, Q), at(i + s, Q), sk + V + i, sk + V + i + s);
      q(at(0, i), at(0, i + s), sk + 2 * V + i, sk + 2 * V + i + s); q(at(Q, i), at(Q, i + s), sk + 3 * V + i, sk + 3 * V + i + s);
    }
    return new THREE.BufferAttribute(new Uint16Array(o), 1);
  });
  const mat = terrainMaterial(); G.chunks = [];
  for (let cj = 0; cj < CH; cj++) for (let ci = 0; ci < CH; ci++) {
    const pos = new Float32Array((V * V + 4 * V) * 3), nor = new Float32Array((V * V + 4 * V) * 3); let lo = 1e9, hi = -1e9;
    const put = (k, i, j, dy) => { const gi = ci * Q + i, gj = cj * Q + j, g = gj * N + gi, y = H[g] - dy; pos[k * 3] = gi * STEP - HALF; pos[k * 3 + 1] = y; pos[k * 3 + 2] = gj * STEP - HALF; nor[k * 3] = NX[g * 3]; nor[k * 3 + 1] = NX[g * 3 + 1]; nor[k * 3 + 2] = NX[g * 3 + 2]; lo = Math.min(lo, y); hi = Math.max(hi, y); };
    for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) put(j * V + i, i, j, 0);
    for (let i = 0; i < V; i++) { put(V * V + i, i, 0, 5); put(V * V + V + i, i, Q, 5); put(V * V + 2 * V + i, 0, i, 5); put(V * V + 3 * V + i, Q, i, 5); }
    const pa = new THREE.BufferAttribute(pos, 3), na = new THREE.BufferAttribute(nor, 3);
    const cx = (ci + .5) * 100 - HALF, cz = (cj + .5) * 100 - HALF, sph = new THREE.Sphere(new THREE.Vector3(cx, (lo + hi) / 2, cz), Math.hypot(71, (hi - lo) / 2));
    const geos = idx.map(ix => { const g = new THREE.BufferGeometry(); g.setAttribute('position', pa); g.setAttribute('normal', na); g.setIndex(ix); g.boundingSphere = sph; return g; });
    const m = new THREE.Mesh(geos[2], mat); m.receiveShadow = true; m.matrixAutoUpdate = false; m.userData = { geos, cx, cz }; root.add(m); G.chunks.push(m);
  }
  scene.add(root);
  // далёкие горы за границей мира
  const ring = []; const ri = [], R = 420;
  for (let k = 0; k < 3; k++) for (let i = 0; i <= R; i++) { const a = i / R * Math.PI * 2, r = 760 + k * 170, hh = 40 + ridged(Math.cos(a) * 4 + k * 9, Math.sin(a) * 4, 6) * (120 + k * 80); ring.push(Math.cos(a) * r, -30, Math.sin(a) * r, Math.cos(a) * (r + 40), hh, Math.sin(a) * (r + 40)); }
  for (let k = 0; k < 3; k++) for (let i = 0; i < R; i++) { const a = (k * (R + 1) + i) * 2; ri.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(ring, 3)); rg.setIndex(ri); rg.computeVertexNormals();
  const rm = new THREE.Mesh(rg, new THREE.MeshLambertMaterial({ color: 0x5a6a6c, side: THREE.DoubleSide })); rm.frustumCulled = false; scene.add(rm);
  buildWater(scene);
}
export function updateTerrainLOD(cam) {
  for (const m of G.chunks) { const u = m.userData, d = Math.max(Math.abs(cam.x - u.cx), Math.abs(cam.z - u.cz)); m.geometry = u.geos[d < 110 ? 0 : d < 230 ? 1 : 2]; }
}
function buildWater(scene) {
  const p = [], u = [], ix = []; let k = 0;
  for (let z = -HALF; z <= HALF; z += 6, k++) { const x = riverX(z), y = riverY(z); for (let q = -2; q <= 2; q++) { p.push(x + q * 5.6, y, z); u.push(q * 0.7, z * 0.12); } if (k) for (let q = 0; q < 4; q++) { const a = (k - 1) * 5 + q, b = k * 5 + q; ix.push(a, b, a + 1, a + 1, b, b + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals();
  const m = new THREE.MeshPhongMaterial({ color: 0x2f6470, specular: 0xbfd8e0, shininess: 90, transparent: true, opacity: 0.8, normalMap: T.waterN, normalScale: new THREE.Vector2(0.55, 0.55) });
  m.onBeforeCompile = s => { air(s); s.uniforms.uT = U.time; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uT;')
    .replace('#include <normal_fragment_maps>', 'vec3 mapN = texture2D(normalMap, vNormalMapUv+vec2(0.,-uT*.09)).xyz+texture2D(normalMap, vNormalMapUv*1.7+vec2(uT*.02,-uT*.13)).xyz-1.; mapN.xy*=normalScale; normal=normalize(tbn*mapN); vec3 vd=normalize(vViewPosition); float fr=.04+.96*pow(1.-abs(dot(normal,vd)),4.); vec3 rw=(vec4(reflect(-vd,normal),0.)*viewMatrix).xyz; rw.y=abs(rw.y); vec3 skyc=mix(uHor,uZen,pow(smoothstep(0.,.6,rw.y),.6)); float sr=max(dot(rw,uSunD),0.); wGlow=skyc*fr*.95+uSunG*(pow(sr,220.)*5.+pow(sr,24.)*.35); float ed=smoothstep(.62,1.,abs(vEdge)); float fo=ed*smoothstep(.45,.75,mapN.x*.5+.5+ed*.3); diffuseColor.rgb=mix(mix(vec3(.05,.2,.2),vec3(.18,.42,.36),ed),vec3(.85,.92,.9),fo*.65); diffuseColor.rgb*=1.-fr*.7; diffuseColor.a=mix(mix(.82,.45,ed),1.,max(fr,fo*.6));')
    .replace('uniform float uT;', 'uniform float uT; uniform vec3 uZen,uHor; vec3 wGlow; varying float vEdge;').replace('#include <opaque_fragment>', 'outgoingLight+=wGlow;\n#include <opaque_fragment>'); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vEdge;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge=uv.x/1.4;'); };
  const w = new THREE.Mesh(g, m); w.receiveShadow = true; w.frustumCulled = false; scene.add(w);
}
