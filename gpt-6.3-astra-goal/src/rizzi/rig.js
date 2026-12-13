// Pose helpers. Everything here is written in the VRM 1.0 convention
// (character looks along +Z, her left arm points along +X in the T-pose);
// Avatar converts to VRM 0.x on the fly when needed.
import * as THREE from 'three';

export const Q = (x = 0, y = 0, z = 0, order = 'XYZ') => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, order));
export const mul = (...qs) => {
  const r = qs[0].clone();
  for (let i = 1; i < qs.length; i++) r.multiply(qs[i]);
  return r;
};
const S = { left: 1, right: -1 };

/** Upper arm. down: lower the arm from the T-pose, fwd: swing a hanging arm forward,
 *  yaw: bring a raised arm forward, twist: roll around the arm's own axis.
 *  Rotations about X are mirror-symmetric, so the same twist value gives mirrored left/right poses. */
export const upperArm = (side, { down = 0, fwd = 0, yaw = 0, twist = 0 } = {}) =>
  mul(Q(-fwd, 0, 0), Q(0, -S[side] * yaw, 0), Q(0, 0, -S[side] * down), Q(twist, 0, 0));
/** Elbow: bend (hinge), twist (forearm roll). */
export const lowerArm = (side, { bend = 0, twist = 0 } = {}) => mul(Q(0, -S[side] * bend, 0), Q(twist, 0, 0));
/** Wrist: flex towards the palm, dev: sideways towards the thumb, twist. */
export const hand = (side, { flex = 0, dev = 0, twist = 0 } = {}) => mul(Q(twist, 0, 0), Q(0, -S[side] * dev, 0), Q(0, 0, -S[side] * flex));
/** Whole arm from one flat parameter object (the format tools/pose_solve.mjs prints). */
export const arm = (side, p) => ({
  [`${side}Shoulder`]: shoulder(side, { up: p.sh ?? 0 }),
  [`${side}UpperArm`]: upperArm(side, p),
  [`${side}LowerArm`]: lowerArm(side, { bend: p.bend, twist: p.ftwist }),
  [`${side}Hand`]: hand(side, { flex: p.flex, dev: p.dev, twist: p.htwist }),
});
export const shoulder = (side, { up = 0, fwd = 0 } = {}) => Q(0, -S[side] * fwd, S[side] * up);
export const upperLeg = (side, { fwd = 0, out = 0, twist = 0 } = {}) => mul(Q(-fwd, 0, 0), Q(0, 0, S[side] * out), Q(0, S[side] * twist, 0));
export const lowerLeg = (bend = 0) => Q(bend, 0, 0);
export const foot = (pitch = 0, roll = 0) => Q(pitch, 0, roll);
/** Torso / head: pitch (+ = lean forward / nod down), yaw (+ = turn to her left), roll (+ = tilt to her left). */
export const torso = (pitch = 0, yaw = 0, roll = 0) => Q(pitch, yaw, -roll, 'YXZ');

const FINGERS = ['Index', 'Middle', 'Ring', 'Little'];
/** Finger curls for one hand. spec: number (all four fingers) or {Index, Middle, Ring, Little, Thumb, spread}. */
export function fingers(side, spec) {
  const out = {};
  const s = S[side];
  const get = (f) => (typeof spec === 'number' ? spec : spec[f] ?? spec.all ?? 0);
  FINGERS.forEach((f, i) => {
    const c = get(f);
    const spread = (typeof spec === 'object' && spec.spread ? spec.spread : 0) * (i - 1.2) * 0.12;
    out[`${side}${f}Proximal`] = mul(Q(0, s * spread, 0), Q(0, 0, -s * c * 0.95));
    out[`${side}${f}Intermediate`] = Q(0, 0, -s * c * 1.15);
    out[`${side}${f}Distal`] = Q(0, 0, -s * c * 0.8);
  });
  const t = typeof spec === 'number' ? spec * 0.6 : spec.Thumb ?? (spec.all ?? 0) * 0.6;
  // VRM0 files name the thumb bones Proximal/Intermediate/Distal; three-vrm maps them to Metacarpal/Proximal/Distal
  out[`${side}ThumbMetacarpal`] = Q(0, s * t * 0.45, 0);
  out[`${side}ThumbProximal`] = Q(0, s * t * 0.55, 0);
  out[`${side}ThumbDistal`] = Q(0, s * t * 0.7, 0);
  return out;
}

export const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
export const lerp = (a, b, t) => a + (b - a) * t;

/** Smooth 1D value noise (deterministic), roughly in [-1, 1]. */
export function noise(t, seed = 0) {
  const h = (n) => {
    const s = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
    return (s - Math.floor(s)) * 2 - 1;
  };
  const i = Math.floor(t);
  const f = t - i;
  return lerp(h(i), h(i + 1), f * f * (3 - 2 * f));
}
