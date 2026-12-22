// Общие утилиты и глобальный контекст игры.
import * as THREE from '../vendor/three.min.js';
export { THREE };

export const MODEL = 'Claude Opus 5.6';

/** Общий контекст: сцена, игрок, персонажи и подсистемы кладутся сюда при запуске. */
export const G = {
  time: 0, dt: 0, hour: 9, day: 1, frame: 0,
  chars: [], horses: [], wagons: [], paused: true, started: false, rain: 0, touch: false,
  settings: { quality: 'high', sens: 1, vol: 0.7, music: 0.5, fov: 70, invertY: false, gore: true },
};

export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const TAU = Math.PI * 2;
export const wrapAng = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
export const dampAng = (a, b, k, dt) => a + wrapAng(b - a) * (1 - Math.exp(-k * dt));
export const dist2 = (a, b) => { const x = a.x - b.x, z = a.z - b.z; return x * x + z * z; };
export const dist = (a, b) => Math.sqrt(dist2(a, b));

export function rng(seed) {
  let s = seed >>> 0;
  const f = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.range = (a, b) => a + (b - a) * f();
  f.int = (a, b) => Math.floor(a + (b - a + 1) * f());
  f.pick = arr => arr[Math.floor(f() * arr.length)];
  return f;
}
export const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(a + (b - a + 1) * Math.random());
export const pick = arr => arr[Math.floor(Math.random() * arr.length)];
export const chance = p => Math.random() < p;

// Градиентный шум
const P = new Uint8Array(512), GX = new Float32Array(256), GZ = new Float32Array(256);
{ const r = rng(20262); const p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255];
  for (let i = 0; i < 256; i++) { const a = r() * TAU; GX[i] = Math.cos(a); GZ[i] = Math.sin(a); } }
export function noise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, X = xi & 255, Z = zi & 255;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const a = P[P[X] + Z], b = P[P[X + 1] + Z], c = P[P[X] + Z + 1], d = P[P[X + 1] + Z + 1];
  const n00 = GX[a] * fx + GZ[a] * fz, n10 = GX[b] * (fx - 1) + GZ[b] * fz;
  const n01 = GX[c] * fx + GZ[c] * (fz - 1), n11 = GX[d] * (fx - 1) + GZ[d] * (fz - 1);
  return (n00 + (n10 - n00) * u + (n01 + (n11 - n01) * u - n00 - (n10 - n00) * u) * v) * 1.5;
}
export function fbm(x, z, o = 4) { let s = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { s += noise(x, z) * a; n += a; x = x * 2.03 + 17.1; z = z * 2.03 - 9.3; a *= 0.5; } return s / n; }
export function ridged(x, z, o = 5) { let s = 0, a = 0.5, n = 0, w = 1; for (let i = 0; i < o; i++) { let v = 1 - Math.abs(noise(x, z)); v *= v * w; w = clamp(v * 1.6, 0, 1); s += v * a; n += a; x = x * 2.07 + 31.7; z = z * 2.07 + 11.9; a *= 0.5; } return s / n; }

export const FACTIONS = {
  elf:     { name: 'Лесные эльфы',   short: 'Эльфы', go: 'идут', went: 'выступили',   color: '#6fbf58', home: 'elf' },
  guard:   { name: 'Охрана дворца',  short: 'Охрана', go: 'идёт', went: 'выступила',  color: '#5b8fe0', home: 'palace' },
  villain: { name: 'Войско злого',   short: 'Злодеи', go: 'идёт', went: 'выступило',  color: '#d0453a', home: 'fort' },
  human:   { name: 'Вольные люди',   short: 'Люди',    color: '#d9b45a', home: 'village' },
  bandit:  { name: 'Разбойники',     short: 'Разбойники', go: 'идут', went: 'выступили', color: '#a07a58', home: null },
};
export const ZONES = [
  { id: 1, name: 'Зона людей', sub: 'нейтральные земли', key: 'human' },
  { id: 2, name: 'Зона императора', sub: 'здесь стоит дворец', key: 'guard' },
  { id: 3, name: 'Зона эльфов', sub: 'густой лес', key: 'elf' },
  { id: 4, name: 'Зона злого', sub: 'горы и старый форт', key: 'villain' },
];
export const zoneAt = (x, z) => x > 0 ? (z > 0 ? ZONES[0] : ZONES[1]) : (z > 0 ? ZONES[2] : ZONES[3]);
