// Moves that are not a gait: getting onto a ledge with the hands, and taking a landing.
//
// Both are built the way a person does them, from a few constraints, not from a captured clip that is
// stretched to fit (a clip made for a 1 m ledge, warped to 0.75 or 1.25 m, twists the body):
//
//  mantle   the hands go onto the edge and stay there; the body is brought up between them until the
//           arms carry it (a hop for a low ledge, a pull-up and a push for a high one); one leg is
//           swung up beside the hand; the weight goes over that foot and she stands up, the other leg
//           follows. The pelvis moves along a path through those four positions, hands and feet are
//           held on their spots by IK, so nothing slides on the ledge whatever its height.
//  landing  the legs take the fall: the pelvis goes on down at the speed she arrives with and is braked
//           over a distance that grows with that speed - a few centimetres after a hop, a deep squat
//           after a drop of a couple of metres, where the trunk folds forward and the hands go to the
//           ground in front of the feet.
import * as THREE from 'three';
import { limbThrough, setWorldQuaternion, twoBoneIK } from './ik.js';
import { clamp, smoothstep } from './legs.js';
import { Q, arm, shoulder, torso } from '../rig.js';

const UP = new THREE.Vector3(0, 1, 0);
const lerp = (a, b, k) => a + (b - a) * k;
const _m0 = new THREE.Matrix4(), _m1 = new THREE.Matrix4(), _q = new THREE.Quaternion();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();

/** Smooth path through keys [{ t, v: [...] }] (cubic Hermite, at rest at both ends). */
function track(keys, t) {
  const n = keys.length;
  if (t <= keys[0].t) return keys[0].v.slice();
  if (t >= keys[n - 1].t) return keys[n - 1].v.slice();
  let i = 0;
  while (keys[i + 1].t < t) i++;
  const k0 = keys[i], k1 = keys[i + 1], h = k1.t - k0.t, u = (t - k0.t) / h;
  const tan = (j) => (j === 0 || j === n - 1 ? keys[0].v.map(() => 0) : keys[j].v.map((x, c) => (keys[j + 1].v[c] - keys[j - 1].v[c]) / (keys[j + 1].t - keys[j - 1].t)));
  const m0 = tan(i), m1 = tan(i + 1), u2 = u * u, u3 = u2 * u;
  return k0.v.map((p0, c) => (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * h * m0[c] + (-2 * u3 + 3 * u2) * k1.v[c] + (u3 - u2) * h * m1[c]);
}

export class Moves {
  constructor(ch) {
    this.ch = ch;
    this.land = null;       // the landing being absorbed: { t, v, depth, down, hold, up, hands, stop }
    this.mantle = null;     // the climb in progress
    this.vault = null;      // speed-vault over a thin barrier
    this.sit = null;        // height-adaptive sitting on a ledge or bench
  }

  /** Lengths of the body, from the rest pose (call once the model is there). */
  measure() {
    const rest = this.ch.avatar.vrm.humanoid.normalizedRestPose;
    const p = (n) => rest[n]?.position ?? [0, 0, 0];
    this.hipY = p('hips')[1];
    let y = 0, x = 0;
    for (const b of ['spine', 'chest', 'upperChest', 'leftShoulder', 'leftUpperArm']) { y += p(b)[1]; x += p(b)[0]; }
    this.torso = y;                                              // shoulder joints above the hips
    this.shoulderX = Math.abs(x);
    this.arm = Math.hypot(...p('leftLowerArm')) + Math.hypot(...p('leftHand'));   // shoulder to wrist
    this.hipJoint = this.hipY + p('leftUpperLeg')[1];            // hip joints above the soles
    this.hipX = Math.abs(p('leftUpperLeg')[0]);
  }

  reset() { this.land = null; this.mantle = null; this.vault = null; this.sit = null; }

  // ---------------------------------------------------------------- hands
  /**
   * Puts a hand flat on a point (the wrist a palm's thickness above it), fingers along `fwd`.
   * The arm is built from the solved triangle with the elbow as a hinge (no bone is left turned about
   * its own length), the forearm turns with the hand as a forearm does, and the wrist bends no
   * further than a wrist goes.
   */
  placeHand(side, point, fwd, elbow, w) {
    if (w <= 0.001) return;
    const ch = this.ch, A = ch.avatar, s = ch.v0sign, sgn = side === 'left' ? 1 : -1;
    const [upper, lower, hand] = [`${side}UpperArm`, `${side}LowerArm`, `${side}Hand`].map((n) => A.bone(n));
    // (an arm is never locked dead straight: reaching for something a little too far it keeps a slight
    //  bend, so the elbow does not snap the moment the hand gets there)
    const spot = point;
    {
      const sh = new THREE.Vector3().setFromMatrixPosition(upper.matrixWorld);
      const d = sh.distanceTo(point), max = this.arm * 0.985;
      if (d > max) point = sh.clone().addScaledVector(point.clone().sub(sh), max / d);
    }
    twoBoneIK(upper, lower, hand, point, elbow, w, 1, _a.set(0, sgn, 0));
    // in the rest pose the fingers of a hand point along its arm (her left / right) and the palm faces down
    const fl = _a.set(s * sgn, 0, 0), el = _b.crossVectors(fl, UP);
    const f = _c.copy(fwd).setY(0).normalize();
    const want = new THREE.Quaternion().setFromRotationMatrix(_m1.makeBasis(f, UP, new THREE.Vector3().crossVectors(f, UP)).multiply(_m0.makeBasis(fl, UP, el).transpose()));
    // the wrist: a hand flat on the ledge under a forearm that comes from below or stands above it is
    // bent 90 degrees, which is as far as it goes. Past that the palm comes off: the hand follows the forearm
    const wristP = new THREE.Vector3().setFromMatrixPosition(hand.matrixWorld);
    const fore = new THREE.Vector3().subVectors(wristP, _c.setFromMatrixPosition(lower.matrixWorld)).normalize();
    const fingers = new THREE.Vector3().copy(fwd).setY(0).normalize();
    const bend = Math.acos(clamp(fingers.dot(fore), -1, 1));
    const MAXW = 1.5;
    if (bend > MAXW) {
      const ax = new THREE.Vector3().crossVectors(fingers, fore).normalize();
      want.premultiply(new THREE.Quaternion().setFromAxisAngle(ax, bend - MAXW));
    }
    // (a hand that does not get all the way down touches with its fingers: it points down at the spot)
    const high = wristP.y - (spot.y - 0.035);                       // the wrist above the surface (3.5 cm when the palm lies on it)
    const short = smoothstep(0.045, 0.07, high);
    if (short > 0) want.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3().crossVectors(fingers, UP).normalize(), -Math.asin(clamp((high - 0.012) / 0.15, 0, 0.95)) * short));
    // the forearm turns with the hand: most of what the hand is turned about the forearm's length is
    // taken by the forearm itself (pronation), not wrung out of the wrist
    const fq = lower.getWorldQuaternion(new THREE.Quaternion());
    const rel = want.clone().multiply(fq.clone().invert());
    if (rel.w < 0) rel.set(-rel.x, -rel.y, -rel.z, -rel.w);
    const d = rel.x * fore.x + rel.y * fore.y + rel.z * fore.z;
    let ang = 2 * Math.atan2(d, rel.w);
    if (ang > Math.PI) ang -= 2 * Math.PI;
    setWorldQuaternion(lower, new THREE.Quaternion().setFromAxisAngle(fore, clamp(ang, -1.4, 1.4) * 0.75 * w).multiply(fq));
    lower.updateWorldMatrix(false, true);
    const cur = hand.getWorldQuaternion(new THREE.Quaternion());
    setWorldQuaternion(hand, cur.slerp(want, w));
  }

  // ---------------------------------------------------------------- landing
  /** She has come down at `v` m/s (called at the moment of contact). */
  startLanding(v, speed) {
    if (v < 1.2) { this.land = null; return; }
    // how far the pelvis travels while the legs brake it: with the square of the speed (the energy),
    // as deep as a squat goes. Running out of a small jump the legs give less: the next step takes the rest
    const running = smoothstep(1.5, 3, speed) * (1 - smoothstep(3.6, 4.6, v));
    const hands = smoothstep(5.6, 6.5, v);
    const depth = clamp(0.011 * v * v + 0.03, 0.06, 0.5 + 0.05 * hands) * (1 - 0.4 * running);
    this.land = {
      t: 0, v, depth, hands,
      down: clamp((2 * depth) / v, 0.07, 0.2) * 1.1,            // (braked evenly, it arrives with the speed of the fall)
      hold: 0.04 + 0.2 * smoothstep(0.25, 0.5, depth) + 0.12 * hands,
      up: 0.2 + 1.1 * depth,
      stop: smoothstep(3.6, 5.2, v),                             // a hard landing stops her: nobody runs out of a 2 m drop
    };
  }

  /** Advances the landing; returns how far the pelvis is down now (metres, <= 0). */
  landing(dt) {
    const L = this.land;
    if (!L) return 0;
    L.t += dt;
    const t = L.t;
    if (t >= L.down + L.hold + L.up) { this.land = null; return 0; }
    const k = t < L.down ? 1 - (1 - t / L.down) ** 2 : 1 - smoothstep(0, 1, (t - L.down - L.hold) / L.up);
    L.k = k;
    return -L.depth * k;
  }

  /** How much of her speed she keeps while she takes a landing (1 = all of it). */
  landSlow() {
    const L = this.land;
    if (!L) return 1;
    return 1 - L.stop * (1 - smoothstep(L.down + L.hold + 0.45 * L.up, L.down + L.hold + L.up, L.t));
  }

  /** The trunk folds over the knees as she goes down (before the legs are solved). `sq` = metres down. */
  squatPose(sq) {
    const ch = this.ch, A = ch.avatar, L = this.land;
    const s = clamp(-sq / 0.5, 0, 1.1);
    ch.squatPitch = ch.squatBack = 0;
    if (s < 0.01) return;
    const f = s * (0.75 + 0.5 * (L ? L.hands : 0));
    // (the pelvis itself is tipped and moved back by the leg solver, once it has read where the feet are:
    //  done here, the legs would swing back with it and the solver would take that for a step)
    ch.squatPitch = 0.5 * f;
    ch.squatBack = 0.11 * s;
    A.addBone('spine', torso(0.2 * f));
    A.addBone('chest', torso(0.16 * f));
    A.addBone('upperChest', torso(0.1 * f));
    A.addBone('neck', torso(-0.2 * f));
    A.addBone('head', torso(-0.32 * f));
    // arms: forward for balance, hands on their way to the ground in a hard landing
    const w = smoothstep(0.08, 0.4, s);
    for (const side of ['left', 'right']) {
      const pose = arm(side, { down: 1.05 - 0.25 * s, fwd: 0.35 + 0.75 * s, twist: 0.1, bend: 0.55 - 0.2 * s });
      for (const [n, q] of Object.entries(pose)) A.blendBone(n, q, w * 0.9);
    }
  }

  /** Hands onto the ground in front of the feet (after the legs are solved). */
  squatHands() {
    const L = this.land;
    if (!L || L.hands < 0.01) return;
    const ch = this.ch, A = ch.avatar;
    const w = L.hands * smoothstep(L.down * 0.45, L.down + 0.02, L.t) * (1 - smoothstep(0.05 * L.up, 0.38 * L.up, L.t - L.down - L.hold));
    if (w < 0.005) return;
    const fwd = new THREE.Vector3(Math.sin(ch.yaw), 0, Math.cos(ch.yaw)), left = new THREE.Vector3(fwd.z, 0, -fwd.x);
    const root = A.root.position;
    for (const side of ['left', 'right']) {
      const sgn = side === 'left' ? 1 : -1;
      const sh = new THREE.Vector3().setFromMatrixPosition(A.bone(`${side}UpperArm`).matrixWorld);
      // under the shoulders and a little ahead of them, wherever the ground is there
      const along = clamp((sh.x - root.x) * fwd.x + (sh.z - root.z) * fwd.z + 0.1, 0.3, 0.55);
      const p = new THREE.Vector3().copy(root).addScaledVector(fwd, along).addScaledVector(left, sgn * 0.2);
      const g = ch.groundAt(p.x, root.y + 0.4, p.z, 0.2, 1.0);
      p.y = (g ? g.point.y : root.y) + 0.035;
      const elbow = new THREE.Vector3().copy(left).multiplyScalar(sgn * 0.8).addScaledVector(fwd, -0.5).addScaledVector(UP, 0.3);
      this.placeHand(side, p, new THREE.Vector3().copy(fwd).addScaledVector(left, -sgn * 0.25), elbow, w);
    }
  }

  // ---------------------------------------------------------------- mantle
  // How a person gets onto something at or above the height of the hips. With the arms straight the
  // hips are no higher than the edge, and from there neither a foot nor a knee can be brought up in
  // front (the hip does not fold that far, a knee does not bend backwards, and the shin would have to
  // go through the ledge). What people do is throw a leg up sideways:
  //   1 the hands go onto the edge; for a high ledge she sinks, jumps and hangs
  //   2 the arms bring her up until they carry her, straight, the hips at the height of the edge
  //   3 the pelvis tips (the trunk leans over to the other side) and one leg is swung out and up:
  //     its knee lands on the ledge beside the hand, the shin back over the edge
  //   4 she rolls forward and across onto that knee until she kneels on it; the hands let go
  //   5 the other foot is brought up and put down in front; she stands up from the half-kneel
  // The hip of the leg that is thrown up is opened sideways, as far as a flexed hip opens, with the
  // tip of the pelvis making up the rest; no thigh is turned about its length, nothing bends backwards.
  // Coordinates of the frame: [along the way in, height above where she started, towards the side of
  // the leading knee].
  /** Starts the climb onto `ledge` (from findLedge). */
  startMantle(ledge, forceLead = null) {
    const ch = this.ch;
    const start = ch.position;
    const dir = ledge.normal.clone().negate(), left = new THREE.Vector3(dir.z, 0, -dir.x);
    const e = Math.max(0.05, ledge.edgeDist), h = ledge.top - start.y;
    const H0 = this.hipY, Lt = this.torso, thigh = ch.thighLen;
    const air = ch.state === 'air';
    // choose which leg to throw up: avoid throwing a knee into a side wall or off a narrow corner
    const sideClear = (sgn) => {
      const topHit = ch.ray(
        { x: start.x + dir.x * (e + 0.18) + left.x * sgn * 0.36, y: ledge.top + 0.5, z: start.z + dir.z * (e + 0.18) + left.z * sgn * 0.36 },
        { x: 0, y: -1, z: 0 },
        0.75,
      );
      if (!topHit || Math.abs(topHit.point.y - ledge.top) > 0.12) return false;
      const sideWall = ch.ray(
        { x: start.x + dir.x * (e + 0.1) + left.x * sgn * 0.05, y: ledge.top + 0.32, z: start.z + dir.z * (e + 0.1) + left.z * sgn * 0.05 },
        { x: left.x * sgn, y: 0, z: left.z * sgn },
        0.4,
      );
      return !sideWall;
    };
    let lead = forceLead;
    if (!lead) {
      const okL = sideClear(1), okR = sideClear(-1);
      if (okL !== okR) lead = okL ? 'left' : 'right';
      else {
        lead = this.nextLead ?? 'right';
        this.nextLead = lead === 'right' ? 'left' : 'right';
      }
    }
    const ls = lead === 'left' ? 1 : -1;                          // the side of the knee that goes up, and its sign (her left = +)
    // room on top: how far in she can stand
    let room = 0.2;
    for (const d of [0.7, 0.6, 0.5, 0.4, 0.3]) {
      const hit = ch.ray({ x: start.x + dir.x * (e + d), y: ledge.top + 0.5, z: start.z + dir.z * (e + d) }, { x: 0, y: -1, z: 0 }, 0.8);
      if (hit && Math.abs(hit.point.y - ledge.top) < 0.1) { room = d; break; }
    }
    const a1 = clamp(e - 0.3, -0.15, e);
    const wind = air ? 0 : 0.17 * smoothstep(0.8, 1.2, h);                       // she sinks before she jumps for a high one
    // carried by the arms: shoulders over the hands, the trunk leaning in over the ledge
    const lean2 = 0.4, y2 = Math.max(h + 0.42 - Lt * Math.cos(lean2), H0 - 0.08), a2 = e + 0.03 - Lt * Math.sin(lean2);
    const dj = this.hipY - this.hipJoint, hx = this.hipX;         // the hip joints: this far below the pelvis, this far to the side
    // the leg is thrown up: the pelvis tipped by `tip`, its high side towards the leg
    const tip = 0.84, y3 = y2, a3 = e - 0.07;
    const hip3 = [a3, y3 + hx * Math.sin(tip) - dj * Math.cos(tip), hx * Math.cos(tip) + dj * Math.sin(tip)];
    // the knee on the ledge, just inside the edge: a thigh's length from that hip, out to the side
    const kA = e + 0.17, kY = h + 0.065;
    const knee = [kA, kY, hip3[2] + Math.sqrt(Math.max(thigh * thigh - (kA - hip3[0]) ** 2 - (kY - hip3[1]) ** 2, 0.02))];
    // rolling onto it: the hip joint goes round the knee, from beside it to above it
    const v0 = new THREE.Vector3(hip3[0] - knee[0], hip3[1] - knee[1], hip3[2] - knee[2]).normalize(), v1 = new THREE.Vector3(-0.08, 1, 0).normalize();
    const q01 = new THREE.Quaternion().setFromUnitVectors(v0, v1);
    const roll = (k, tp) => {
      const v = v0.clone().applyQuaternion(new THREE.Quaternion().slerp(q01, k)).multiplyScalar(thigh);
      return [knee[0] + v.x, knee[1] + v.y - hx * Math.sin(tp) + dj * Math.cos(tp), knee[2] + v.z - hx * Math.cos(tp) - dj * Math.sin(tp)];
    };
    const r1 = roll(0.4, 0.5), r2 = roll(0.75, 0.18), r3 = roll(1, 0);
    const a4 = Math.min(knee[0] + 0.2, e + room - 0.08), l4 = r3[2];
    const T1 = air ? 0.14 : 0.22 + 0.25 * clamp((e - 0.3) / 0.6, 0, 1);
    const T2 = T1 + 0.3 + 0.5 * clamp((h - 0.75) / 1.05, 0, 1);
    const T3 = T2 + 0.5, T3b = T3 + 0.7, T4 = T3b + 0.7;
    this.mantle = {
      t: 0, start, dir, left, yaw: Math.atan2(dir.x, dir.z), ledge, e, h, air, a1, a4, l4, lead, ls, knee,
      T1, T2, T3, T3b, T4, dur: T4,
      // the pelvis: [along, height, lean of the trunk, towards the knee, tip]
      keys: [
        { t: 0, v: [0, H0, 0, 0, 0] },
        { t: T1, v: [a1, H0 - wind, 0.12, 0, 0] },
        { t: T2, v: [a2, y2, lean2, 0, 0] },
        { t: T2 + 0.1, v: [a2, y2, lean2 + 0.01, 0, 0.03] },       // (she arrives on her arms and is there, before the leg goes: no overshoot)
        { t: T3, v: [a3, y3, 0.45, 0, tip] },
        { t: lerp(T3, T3b, 0.4), v: [r1[0], r1[1], 0.55, r1[2], 0.5] },
        { t: lerp(T3, T3b, 0.75), v: [r2[0], r2[1], 0.45, r2[2], 0.18] },
        { t: T3b, v: [r3[0], r3[1], 0.25, r3[2], 0] },
        { t: T4, v: [a4, h + H0, 0, l4, 0] },
      ],
    };
    return this.mantle;
  }

  /** Where the root is `t` seconds into the climb (the root is under the pelvis). */
  mantleRoot(t) {
    const M = this.mantle, k = track(M.keys, t);
    return new THREE.Vector3().copy(M.start).addScaledVector(M.dir, k[0]).addScaledVector(M.left, M.ls * k[3]).setY(M.start.y + k[1] - this.hipY);
  }

  /** World position of a point of the frame of the climb. */
  mantlePoint(p) {
    const M = this.mantle;
    return new THREE.Vector3().copy(M.start).addScaledVector(M.dir, p[0]).addScaledVector(M.left, M.ls * p[2]).setY(M.start.y + p[1]);
  }

  /** A world position in the frame of the climb. */
  mantleLocal(w) {
    const M = this.mantle, d = _a.copy(w).sub(M.start);
    return [d.dot(M.dir), d.y, d.dot(M.left) * M.ls];
  }

  /** Knee of a leg that reaches from `hip` to `foot`, bending towards `pole` (all in the frame). */
  kneeFor(hip, foot, pole) {
    const ch = this.ch, a = ch.thighLen, b = ch.legLen - a;
    const d = new THREE.Vector3(foot[0] - hip[0], foot[1] - hip[1], foot[2] - hip[2]);
    const len = clamp(d.length(), Math.abs(a - b) + 0.02, (a + b) * 0.995);
    d.normalize();
    const p = new THREE.Vector3(...pole).addScaledVector(d, -d.dot(new THREE.Vector3(...pole))).normalize();
    const c = (a * a + len * len - b * b) / (2 * a * len), sn = Math.sqrt(Math.max(0, 1 - c * c));
    const k = d.clone().multiplyScalar(a * c).addScaledVector(p, a * sn);
    return { knee: [hip[0] + k.x, hip[1] + k.y, hip[2] + k.z], foot: [hip[0] + d.x * len, hip[1] + d.y * len, hip[2] + d.z * len] };
  }

  /**
   * Where a leg is `t` seconds into the climb, given where its hip joint is (frame coordinates):
   * { knee, foot (ankle), flat: 1 = the sole stands on something, toes: how far the toes point down }.
   */
  mantleLeg(side, t, hip) {
    const M = this.mantle, ch = this.ch, aH = ch.ankleH, b = ch.legLen - ch.thighLen;
    const lead = side === M.lead;
    const lat = hip[2] + (lead ? 0.016 : -0.016);                // her feet under her hips
    const top = M.h + aH;
    // --- standing at the wall, then hanging from the hands: the leg as long as it goes under the hip,
    //     toes against the wall
    const yHang = hip[1] - 0.74, yDown = M.air ? yHang : Math.max(aH, yHang);
    const lift = M.air ? 1 : smoothstep(0, 0.12, yDown - aH);
    const [u0, u1] = lead ? [0.4, 0.95] : [0.05, 0.6];
    const su = smoothstep(u0 * M.T1, u1 * M.T1, t);
    const yStep = Math.abs(M.a1) > 0.06 && !M.air ? 0.05 * Math.sin(Math.PI * su) : 0;
    const hangFoot = [lerp(M.a1 * su, Math.min(hip[0] + 0.04, M.e - 0.17), lift), yDown + yStep * (1 - lift), lat];
    const hang = { ...this.kneeFor(hip, hangFoot, [1, 0.1, lead ? 0.1 : -0.1]), flat: 1 - lift, toes: 0.6 * lift };
    if (lead) {
      if (t <= M.T2) return hang;
      const K = M.knee;
      // thrown up: the knee on the ledge, the shin back over the edge and down a little, the foot outside
      const fThrow = [K[0] - b * 0.87, K[1] - b * 0.46, K[2] + b * 0.12];
      // kneeling: the shin flat behind the knee, the foot off the edge, toes down
      const fKneel = [K[0] - b * 0.995, M.h + aH + 0.01, K[2]];
      if (t < M.T3) {
        // --- the leg is swung out and up: sideways and up past the edge first, then in over it
        const u = clamp((t - M.T2) / (M.T3 - M.T2), 0, 1);
        const ky = smoothstep(0, 0.62, u), kl = smoothstep(0, 0.8, u), ka = smoothstep(0.42, 1, u), fu = smoothstep(0, 0.8, u);
        return {
          knee: [lerp(hang.knee[0], K[0], ka), lerp(hang.knee[1], K[1] + 0.05 * Math.sin(Math.PI * u), ky), lerp(hang.knee[2], K[2], kl)],
          foot: [lerp(hang.foot[0], fThrow[0], smoothstep(0, 0.55, u)), lerp(hang.foot[1], fThrow[1], fu), lerp(hang.foot[2], fThrow[2] + 0.1 * Math.sin(Math.PI * u), kl)], flat: 0, toes: 0.5,
        };
      }
      if (t < M.T3b) {
        // --- she rolls onto the knee: it stays where it is, the shin lies down behind it
        const fu = smoothstep(0.1, 0.9, (t - M.T3) / (M.T3b - M.T3));
        return { knee: K, foot: [lerp(fThrow[0], fKneel[0], fu), lerp(fThrow[1], fKneel[1], fu), lerp(fThrow[2], fKneel[2], fu)], flat: 0, toes: 0.5 };
      }
      // --- standing up: the knee leaves the ledge, the foot comes forward beside the other one
      const u = clamp((t - M.T3b - 0.08) / (M.T4 - M.T3b - 0.16), 0, 1);
      const f1 = [M.a4 - 0.03, top, M.l4 + 0.1];
      const fu = smoothstep(0.15, 1, u);
      const foot = [lerp(fKneel[0], f1[0], fu), lerp(fKneel[1], f1[1], fu) + 0.05 * Math.sin(Math.PI * fu), lerp(fKneel[2], f1[2], fu)];
      const ik = this.kneeFor(hip, foot, [1, 0.25, 0.12]);
      const ku = smoothstep(0, 0.35, u);
      return { knee: [lerp(K[0], ik.knee[0], ku), lerp(K[1], ik.knee[1], ku), lerp(K[2], ik.knee[2], ku)], foot: ku < 1 ? foot : ik.foot, flat: smoothstep(0.75, 1, u), toes: 0.5 * (1 - smoothstep(0.3, 0.8, u)) };
    }
    // --- the other leg hangs until she is over her knee, then its foot is brought up and put down in front
    const tA = lerp(M.T3, M.T3b, 0.55), tB = lerp(M.T3b, M.T4, 0.35);
    const u = clamp((t - tA) / (tB - tA), 0, 1);
    if (u <= 0) return hang;
    const f1 = [M.a4 + 0.05, top, M.l4 - 0.1];
    const y = lerp(hangFoot[1], top + 0.1, smoothstep(0, 0.5, u)) - 0.1 * smoothstep(0.72, 1, u);
    const foot = [lerp(hangFoot[0], f1[0], smoothstep(0.42, 1, u)), y, lerp(hangFoot[2], f1[2], u)];
    return { ...this.kneeFor(hip, foot, [1, 0.5 * (1 - u), -0.1]), flat: smoothstep(0.8, 1, u), toes: 0.6 * (1 - smoothstep(0.2, 0.75, u)) };
  }

  /** Poses the body for the climb: trunk, then hands and legs onto their spots. Call after the clips are applied. */
  mantlePose() {
    const M = this.mantle, ch = this.ch, A = ch.avatar, s = ch.v0sign;
    const t = M.t, k = track(M.keys, t), lean = k[2];
    const blend = smoothstep(0, 0.12, t);
    A.bone('hips').position.y = lerp(A.bone('hips').position.y, this.hipY, blend);
    // (the pelvis tips with its high side towards the leg that is thrown up; the spine bends back so
    //  that the shoulders stay over the hands)
    const tip = -M.ls * k[4];
    A.addBone('hips', torso(0.45 * lean, 0, tip));
    A.addBone('spine', torso(0.25 * lean, 0, -0.5 * tip));
    A.addBone('chest', torso(0.2 * lean, 0, -0.45 * tip));
    A.addBone('upperChest', torso(0.1 * lean));
    A.addBone('neck', torso(-0.2 * lean));
    A.addBone('head', torso(-0.3 * lean));
    A.root.updateMatrixWorld(true);

    // --- legs: through the knee and the ankle the stage asks for; the knee is a hinge
    const rightW = new THREE.Vector3().copy(M.left).negate();
    for (const side of ['left', 'right']) {
      const sgn = side === 'left' ? 1 : -1;
      const [upper, lower, foot] = [`${side}UpperLeg`, `${side}LowerLeg`, `${side}Foot`].map((n) => A.bone(n));
      const hipW = new THREE.Vector3().setFromMatrixPosition(upper.matrixWorld);
      const L = this.mantleLeg(side, t, this.mantleLocal(hipW));
      const kneeW = this.mantlePoint(L.knee), footW = this.mantlePoint(L.foot);
      limbThrough(upper, lower, foot, kneeW, footW, _b.set(-s, 0, 0), rightW, blend);
      // the foot follows from the lower leg: its toes point to the front of the shin, down a little when
      // it hangs; when it stands, the sole is flat and points where the knee points
      const K = new THREE.Vector3().setFromMatrixPosition(lower.matrixWorld), F = new THREE.Vector3().setFromMatrixPosition(foot.matrixWorld);
      const shin = new THREE.Vector3().subVectors(F, K).normalize();
      const axis = new THREE.Vector3().crossVectors(new THREE.Vector3().subVectors(F, hipW), new THREE.Vector3().subVectors(K, hipW));
      if (axis.lengthSq() < 1e-8) axis.copy(rightW);
      axis.normalize();
      const front = new THREE.Vector3().crossVectors(axis, shin).normalize(), leftV = axis.clone().negate();
      const fwdR = front.clone().multiplyScalar(Math.cos(L.toes)).addScaledVector(shin, Math.sin(L.toes)).normalize();
      const qR = ch.legs.basisQ(leftV, new THREE.Vector3().crossVectors(fwdR, leftV).normalize(), fwdR, new THREE.Quaternion());
      let q = qR;
      if (L.flat > 0.001) {
        const head = front.clone().setY(0);
        if (head.lengthSq() < 0.04) head.copy(M.dir);
        head.normalize().applyAxisAngle(UP, sgn * 0.1);
        const lf = new THREE.Vector3().crossVectors(UP, head).normalize();
        q = qR.clone().slerp(ch.legs.basisQ(lf, UP, head, new THREE.Quaternion()), L.flat);
      }
      setWorldQuaternion(foot, foot.getWorldQuaternion(new THREE.Quaternion()).slerp(q, blend));
    }

    // --- hands: onto the edge as she arrives. The one on the far side lets go first, as she rolls
    //     away from it; the one beside the knee is in the way of the leg that is thrown up - it is
    //     lifted and put down again further in while the leg comes, and when she rolls onto the knee
    //     it goes onto that knee (people push themselves up on it), until she stands
    const R = M.T3b - M.T3, S = M.T4 - M.T3b;
    for (const side of ['left', 'right']) {
      const sgn = side === 'left' ? 1 : -1, mine = side === M.lead;
      // (a hand is on something or it is let go: once it has pushed off, the arm is hers again and hangs
      //  as it hangs - held out flat over nothing it looked as if it were holding on to the air)
      const wh = smoothstep(0.25 * M.T1, M.T1, t) * (mine ? 1 - smoothstep(M.T3b + 0.25 * S, M.T3b + 0.6 * S, t) : 1 - smoothstep(M.T3 + 0.1 * R, M.T3 + 0.34 * R, t));
      const hu = mine ? smoothstep(M.T2 + 0.2 * (M.T3 - M.T2), M.T2 + 0.62 * (M.T3 - M.T2), t) : 0;
      const p = this.mantlePoint([M.e + 0.02 + 0.25 * hu, M.h + 0.035 + 0.07 * Math.sin(Math.PI * hu), sgn * M.ls * (0.24 - 0.13 * hu)]);
      let fwd = new THREE.Vector3().copy(M.dir).addScaledVector(M.left, -sgn * 0.25);
      const ku = mine ? smoothstep(M.T3 + 0.1 * R, M.T3 + 0.5 * R, t) : 0;
      if (ku > 0) {
        // on top of the thigh, just above the knee
        const Kn = new THREE.Vector3().setFromMatrixPosition(A.bone(`${side}LowerLeg`).matrixWorld), Hp = new THREE.Vector3().setFromMatrixPosition(A.bone(`${side}UpperLeg`).matrixWorld);
        const d = Hp.sub(Kn).normalize(), n = new THREE.Vector3().copy(M.dir).addScaledVector(UP, 0.9);
        n.addScaledVector(d, -n.dot(d)).normalize();
        const onKnee = Kn.clone().addScaledVector(d, 0.12).addScaledVector(n, 0.090);
        p.lerp(onKnee, ku).addScaledVector(UP, 0.06 * Math.sin(Math.PI * ku));
      }
      // (a free arm hangs a little away from the body while the knees come up past it, as arms do when
      //  somebody gets up off a knee: a hand's width, no more)
      const away = (1 - wh) * smoothstep(M.T3 + 0.3 * R, M.T3b, t) * (1 - smoothstep(M.T3b + 0.55 * S, M.T4, t));
      if (away > 0.01) {
        const ua = A.bone(`${side}UpperArm`);
        ua.quaternion.premultiply(_q.copy(A.conv(Q(0, 0, sgn * 0.16 * away))));
        ua.updateWorldMatrix(false, true);
      }
      // the shoulders come up to the ears when she hangs from her hands or stands on them
      const sh = _a.setFromMatrixPosition(A.bone(`${side}UpperArm`).matrixWorld).clone();
      A.addBone(`${side}Shoulder`, shoulder(side, { up: 0.3 * wh * (1 - ku) * smoothstep(0.1, 0.4, Math.abs(p.y - sh.y)) }));
      A.bone(`${side}Shoulder`).updateWorldMatrix(false, true);
      // elbows: down and out while she hangs under her hands, back and out once she is over them
      const over = smoothstep(-0.22, 0.3, sh.y - p.y);
      const elbow = new THREE.Vector3().copy(M.left).multiplyScalar(sgn * (0.55 - 0.3 * hu + 0.4 * ku)).addScaledVector(M.dir, lerp(0.15, -0.9, over)).addScaledVector(UP, lerp(-0.8, 0.15, over) + 0.5 * hu * (1 - ku));
      this.placeHand(side, p, fwd, elbow, wh);
    }
  }

  /** Where the feet stand when the climb is over (for the leg solver to take over without a jump). */
  mantleFeet() {
    const M = this.mantle, ch = this.ch, A = ch.avatar, out = {};
    for (const side of ['left', 'right']) {
      const sgn = side === 'left' ? 1 : -1;
      const p = new THREE.Vector3().setFromMatrixPosition(A.bone(`${side}Foot`).matrixWorld);
      out[side] = { x: p.x, z: p.z, hd: M.yaw + sgn * 0.1 };
    }
    return out;
  }

  // ---------------------------------------------------------------- speed-vault (parkour)
  /** One-handed speed-vault over a thin barrier while running, preserving forward momentum. */
  startVault(barrier) {
    const ch = this.ch;
    const start = ch.position;
    const dir = barrier.normal.clone().negate(), left = new THREE.Vector3(dir.z, 0, -dir.x);
    const e = Math.max(0.1, barrier.edgeDist), h = barrier.top - start.y;
    const farH = barrier.farY - start.y;
    const handSide = this.nextVaultHand ?? 'left';
    this.nextVaultHand = handSide === 'left' ? 'right' : 'left';
    const hs = handSide === 'left' ? 1 : -1;    // planted hand side (+1 = her left); legs swing to -hs
    const total = e + barrier.depth + 0.62;
    const dur = clamp(total / Math.max(ch.spd, 2.45), 0.52, 0.72);
    const H0 = this.hipY;
    this.vault = {
      t: 0, dur, start, dir, left, yaw: Math.atan2(dir.x, dir.z), e, h, farH, depth: barrier.depth, total,
      handSide, hs, H0, exitSpeed: Math.max(ch.spd * 0.94, 2.45),
    };
    return this.vault;
  }

  vaultRoot(t) {
    const V = this.vault, u = clamp(t / V.dur, 0, 1);
    const along = V.total * u;
    const plat = smoothstep(0.05, 0.22, u) * (1 - smoothstep(0.68, 0.90, u));
    // Lift pelvis cleanly above the barrier while forward/side torso tilt keeps the support shoulder within arm reach
    const peakRootLift = Math.max(0.18, V.h - 0.62);
    const lift = lerp(0, V.farH, smoothstep(0.55, 1.0, u)) + peakRootLift * plat;
    const lat = -V.hs * 0.22 * plat;
    return new THREE.Vector3().copy(V.start).addScaledVector(V.dir, along).addScaledVector(V.left, lat).setY(V.start.y + lift);
  }

  vaultPose() {
    const V = this.vault, ch = this.ch, A = ch.avatar, s = ch.v0sign;
    const u = clamp(V.t / V.dur, 0, 1);
    const plat = smoothstep(0.05, 0.22, u) * (1 - smoothstep(0.68, 0.92, u));
    A.bone('hips').position.y = lerp(A.bone('hips').position.y, V.H0, plat);
    // Athletic speed-vault tilt: pelvis rolls away from planted hand while torso leans forward over the barrier
    const hipRoll = V.hs * 0.64 * plat;
    const pitch = 0.46 * plat;
    A.addBone('hips', torso(pitch * 0.65, -V.hs * 0.18 * plat, -hipRoll));
    A.addBone('spine', torso(pitch * 0.25, 0, hipRoll * 0.18));
    A.addBone('chest', torso(pitch * 0.15, 0, hipRoll * 0.12));
    A.addBone('head', torso(-pitch * 0.70, V.hs * 0.12 * plat, hipRoll * 0.45));
    // free arm opens out for balance
    const freeSide = V.handSide === 'left' ? 'right' : 'left';
    const freePose = arm(freeSide, { down: 0.42, fwd: 0.35, yaw: 0.45, twist: 0.1, bend: 0.55 });
    for (const [n, q] of Object.entries(freePose)) A.blendBone(n, q, plat * 0.88);
    A.root.updateMatrixWorld(true);

    // Swing & tuck both legs high and sideways above the barrier top across the entire crossing plateau
    const rightW = new THREE.Vector3().copy(V.left).negate();
    for (const side of ['left', 'right']) {
      const sgn = side === 'left' ? 1 : -1;
      const isLead = sgn === -V.hs;
      const [upper, lower, foot] = [`${side}UpperLeg`, `${side}LowerLeg`, `${side}Foot`].map((n) => A.bone(n));
      const hipW = new THREE.Vector3().setFromMatrixPosition(upper.matrixWorld);
      const whip = lerp(-0.14, 0.22, smoothstep(0.25, 0.72, u));
      const stride = smoothstep(0.66, 1.0, u) * (isLead ? 0.24 : -0.16);
      const clearY = V.start.y + V.h + 0.24 + (isLead ? 0.06 : 0.02);
      const groundAnkleY = V.start.y + V.farH * smoothstep(0.55, 1.0, u) + ch.ankleH;
      const footW = new THREE.Vector3().copy(hipW)
        .addScaledVector(V.dir, whip * plat + stride * (1 - plat * 0.5))
        .addScaledVector(V.left, -V.hs * 0.30 * plat + sgn * 0.06 * (1 - plat))
        .setY(lerp(groundAnkleY, clearY, plat));
      const kneeY = Math.max(lerp(hipW.y, footW.y, 0.5), V.start.y + V.h + 0.28 * plat);
      const kneeW = new THREE.Vector3().copy(hipW).lerp(footW, 0.50)
        .addScaledVector(V.dir, 0.22 * (0.3 + 0.7 * plat))
        .addScaledVector(V.left, -V.hs * 0.22 * plat)
        .setY(kneeY);
      limbThrough(upper, lower, foot, kneeW, footW, _b.set(-s, 0, 0), rightW, plat);
    }

    // support hand plants firmly on the centre of the barrier top during u in [0.18, 0.54] with zero slip
    const wh = smoothstep(0.06, 0.18, u) * (1 - smoothstep(0.54, 0.74, u));
    if (wh > 0.01) {
      const handPt = new THREE.Vector3().copy(V.start)
        .addScaledVector(V.dir, V.e + V.depth * 0.45)
        .addScaledVector(V.left, V.hs * 0.10)
        .setY(V.start.y + V.h + 0.035);
      const elbow = new THREE.Vector3().copy(V.left).multiplyScalar(V.hs * 0.55).addScaledVector(V.dir, -0.45).addScaledVector(UP, 0.25);
      this.placeHand(V.handSide, handPt, V.dir, elbow, wh);
    }
  }

  // ---------------------------------------------------------------- sitting on any ledge / bench
  /** Smooth height-adaptive sit on a flat ledge or bench (0.38 - 0.72 m above the floor in front of it). */
  startSit(seat) {
    const ch = this.ch;
    const floorY = seat.floorY;
    const edge = seat.edge; // point on the front top edge of the seat
    const out = seat.outDir; // unit horizontal normal pointing outward from the seat
    const left = new THREE.Vector3(out.z, 0, -out.x);
    this.sit = {
      t: 0, phase: 'down', durDown: 0.52, durUp: 0.44,
      startPos: ch.position.clone(),
      edge, out, left, floorY, topY: seat.topY, h: seat.topY - floorY,
      yaw: Math.atan2(out.x, out.z),
      standPos: new THREE.Vector3(edge.x + out.x * 0.28, floorY, edge.z + out.z * 0.28),
      seatRoot: new THREE.Vector3(edge.x - out.x * 0.11, floorY, edge.z - out.z * 0.11),
    };
    return this.sit;
  }

  beginStandUp() {
    if (this.sit && this.sit.phase !== 'up') {
      this.sit.phase = 'up';
      this.sit.t = 0;
    }
  }

  sitRoot() {
    const S = this.sit;
    const k = S.phase === 'down' ? smoothstep(0, 1, S.t / S.durDown) : S.phase === 'idle' ? 1 : 1 - smoothstep(0, 1, S.t / S.durUp);
    const from = S.phase === 'down' ? S.startPos : S.standPos;
    return new THREE.Vector3().lerpVectors(from, S.seatRoot, k);
  }

  sitPose() {
    const S = this.sit, ch = this.ch, A = ch.avatar, s = ch.v0sign;
    const k = S.phase === 'down' ? smoothstep(0, 1, S.t / S.durDown) : S.phase === 'idle' ? 1 : 1 - smoothstep(0, 1, S.t / S.durUp);
    const trans = Math.sin(Math.PI * k); // forward trunk counter-balance while sitting down / standing up
    const seatPelvisY = S.h + 0.085;
    const hips = A.bone('hips');
    hips.position.y = lerp(hips.position.y, seatPelvisY, k);

    const breathe = S.phase === 'idle' ? Math.sin(S.t * 1.7) * 0.015 : 0;
    const sway = S.phase === 'idle' ? Math.sin(S.t * 0.85) * 0.022 : 0;
    A.addBone('hips', torso(-0.08 * k + 0.18 * trans, 0, sway * 0.5));
    A.addBone('spine', torso(0.06 * k + 0.22 * trans + breathe, 0, sway * 0.5));
    A.addBone('chest', torso(0.04 * k + 0.12 * trans + breathe, 0, 0));
    A.addBone('neck', torso(-0.14 * trans, 0, -sway * 0.4));
    A.addBone('head', torso(-0.18 * trans, 0, -sway * 0.6));
    A.root.updateMatrixWorld(true);

    // plant both feet cleanly on the floor in front of the seat via exact knee-hinge IK
    const rightW = new THREE.Vector3().copy(S.left).negate();
    for (const side of ['left', 'right']) {
      const sgn = side === 'left' ? 1 : -1;
      const [upper, lower, foot] = [`${side}UpperLeg`, `${side}LowerLeg`, `${side}Foot`].map((n) => A.bone(n));
      const hipW = new THREE.Vector3().setFromMatrixPosition(upper.matrixWorld);
      const legSwing = S.phase === 'idle' ? Math.sin(S.t * 1.35 + sgn * 1.5) * 0.015 : 0;
      const footGoal = new THREE.Vector3(
        S.edge.x + S.out.x * (0.24 + legSwing) + S.left.x * sgn * 0.095,
        S.floorY + ch.ankleH,
        S.edge.z + S.out.z * (0.24 + legSwing) + S.left.z * sgn * 0.095,
      );
      // compute anatomical knee position bending forward over the foot
      const dVec = new THREE.Vector3().subVectors(footGoal, hipW);
      const len = clamp(dVec.length(), Math.abs(ch.thighLen - (ch.legLen - ch.thighLen)) + 0.02, ch.legLen * 0.992);
      dVec.normalize();
      const pole = new THREE.Vector3().copy(S.out).addScaledVector(UP, 0.35).addScaledVector(S.left, sgn * 0.08);
      pole.addScaledVector(dVec, -pole.dot(dVec)).normalize();
      const a = ch.thighLen, b = ch.legLen - a;
      const cosA = clamp((a * a + len * len - b * b) / (2 * a * len), -1, 1);
      const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
      const kneeW = new THREE.Vector3().copy(hipW).addScaledVector(dVec, a * cosA).addScaledVector(pole, a * sinA);
      const footClamped = new THREE.Vector3().copy(hipW).addScaledVector(dVec, len);
      limbThrough(upper, lower, foot, kneeW, footClamped, _b.set(-s, 0, 0), rightW, k);
      // flat sole on the floor
      const headF = new THREE.Vector3().copy(S.out).applyAxisAngle(UP, sgn * 0.08);
      const leftF = new THREE.Vector3().crossVectors(UP, headF).normalize();
      const flatQ = ch.legs.basisQ(leftF, UP, headF, new THREE.Quaternion());
      setWorldQuaternion(foot, foot.getWorldQuaternion(new THREE.Quaternion()).slerp(flatQ, k));
    }

    // hands rest naturally on the seat surface beside her hips (pushing her up during transitions)
    const wh = smoothstep(0.22, 0.85, k);
    if (wh > 0.01) {
      for (const side of ['left', 'right']) {
        const sgn = side === 'left' ? 1 : -1;
        const handPt = new THREE.Vector3(
          S.edge.x - S.out.x * 0.07 + S.left.x * sgn * 0.21,
          S.topY + 0.035,
          S.edge.z - S.out.z * 0.07 + S.left.z * sgn * 0.21,
        );
        const elbow = new THREE.Vector3().copy(S.left).multiplyScalar(sgn * 0.45).addScaledVector(S.out, -0.65).addScaledVector(UP, 0.2);
        const fDir = new THREE.Vector3().copy(S.out).addScaledVector(S.left, sgn * 0.25);
        this.placeHand(side, handPt, fDir, elbow, wh * 0.92);
      }
    }
  }
}
