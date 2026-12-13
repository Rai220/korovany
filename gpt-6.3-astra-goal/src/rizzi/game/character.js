// Rizzi's pose driver from the playground. The game owns motion, contacts with
// the world and airborne velocity. The rig owns stride timing, ballistic gait,
// landing response, upper-body springs and both foot constraints.
import { readAsset } from '../binary.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMAnimationLoaderPlugin, createVRMAnimationClip } from '@pixiv/three-vrm-animation';
import { recenterClip } from '../avatar.js';
import { BASE_FINGERS } from '../gestures.js';
import { setWorldQuaternion, twoBoneIK } from './ik.js';
import { Legs, clamp, damp, smoothstep, spring } from './legs.js';
import { runningStride,contourStride } from './running.js';
import { Moves } from './moves.js';
import { arm, fingers, foot as footQ, lowerLeg, torso, upperLeg } from '../rig.js';

export const TUNING = {
  radius: 0.22, height: 1.5, crouchHeight: 1.02, float: 0.36, skin: 0.02, rideHalflife: 0.06,
  crouch: 0.72, walk: 1.15, jog: 2.9, sprint: 4.6,
  velHalflife: 0.11, airHalflife: 0.4, turnHalflife: 0.07,
  latAccel: 5.5,           // m/s^2 of sideways grip: the faster she runs, the wider she has to turn
  turnStand: 3.3,          // rad/s she can step herself round on the spot (190 deg/s) ...
  turnStride: 2.1,         // ... and while she walks: the supporting hip lets the pelvis turn only so far per step
  turnAccel: 16,           // rad/s^2: a body does not start or stop turning at once
  turnTime: 0.22,          // s: how the turn eases out as she comes to face where she is going
  turnPivot: 0.4,          // rad/s she may still turn when a supporting hip is at the end of its rotation (the foot pivots)
  bank: 0.42,              // share of the physical lean angle atan(a / g) she shows in a turn
  bankMax: 12,             // degrees
  trunkLean: [1.5, 1.6],   // upright running: forward lean of the trunk allowed, degrees = a + b * speed
  jumpPrep: 0.3,           // s of sinking and pushing off before she leaves the ground (shorter at a run)
  // (real gravity and a jump a person can make: 0.45 m. It used to be 2.2 g and a jump of a metre)
  gravity: 9.81, jumpSpeed: 2.95, coyote: 0.12,
  snap: 0.4, maxSlope: 46,
  uphillSlow: 0.9, downhillSlow: 0.3,
  rollDistance: 3.5, rollRate: 1.15, slideDuration: 0.86, climbMin: 0.42, climbMax: 1.85,       // (the highest edge she can get her hands on with a hop)
  stepMax: 0.62,           // ledges up to this height are simply stepped onto, no key needed
  autoClimb: 0.3,          // seconds of pushing against a higher ledge before she climbs it by herself
};
const GAITS = ['walk', 'walk_brisk', 'jog', 'run', 'sprint'];
const CLIPS = ['idle', ...GAITS, 'roll', 'crouch_idle', 'crouch_walk', 'slide_loop', 'dance', 'swim_idle', 'swim_fwd'];
const UP = new THREE.Vector3(0, 1, 0);
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** Under-damped rotational spring: a bone that follows its animated rotation with inertia. */
class BoneSpring {
  constructor(node, freq, zeta) {
    this.node = node;
    this.k = (2 * Math.PI * freq) ** 2;
    this.c = 2 * zeta * 2 * Math.PI * freq;
    this.q = null;
    this.w = new THREE.Vector3();
  }

  update(dt, amount) {
    const target = this.node.quaternion;
    if (!this.q || amount <= 0 || !(dt > 0)) { this.q = target.clone(); this.w.set(0, 0, 0); return; }
    const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      q1.copy(this.q).invert().premultiply(target);          // rotation still to go: target * q^-1
      if (q1.w < 0) q1.set(-q1.x, -q1.y, -q1.z, -q1.w);
      const s = Math.hypot(q1.x, q1.y, q1.z);
      const ang = 2 * Math.atan2(s, q1.w);
      if (ang > 1.1) { this.q.copy(target); this.w.set(0, 0, 0); break; }   // teleports / big pose changes
      const f = s > 1e-6 ? ang / s : 2;
      this.w.x += (this.k * q1.x * f - this.c * this.w.x) * h;
      this.w.y += (this.k * q1.y * f - this.c * this.w.y) * h;
      this.w.z += (this.k * q1.z * f - this.c * this.w.z) * h;
      const wl = this.w.length();
      if (wl > 1e-6) this.q.premultiply(q2.setFromAxisAngle(v1.copy(this.w).multiplyScalar(1 / wl), wl * h)).normalize();
    }
    if (amount >= 1) target.copy(this.q); else target.slerp(this.q, amount);
  }
}

/** Poses of the jump (VRM1 convention): `lead` is the leg that goes forward. Legs stay in line, arms stay quiet. */
function airPoses(lead) {
  const trail = lead === 'left' ? 'right' : 'left';
  const rise = {
    spine: torso(-0.05), chest: torso(-0.07), upperChest: torso(-0.04), neck: torso(0.03), head: torso(0.04),
    ...arm(lead, { down: 1.12, fwd: -0.3, twist: 0.1, bend: 0.4 }),             // arm on the leading-leg side swings back
    ...arm(trail, { down: 1.12, fwd: 0.28, twist: 0.1, bend: 0.75 }),           // the other one comes forward, like in a stride
    [`${lead}UpperLeg`]: upperLeg(lead, { fwd: 0.8 }), [`${lead}LowerLeg`]: lowerLeg(1.2), [`${lead}Foot`]: footQ(0.35),
    [`${trail}UpperLeg`]: upperLeg(trail, { fwd: -0.28 }), [`${trail}LowerLeg`]: lowerLeg(0.5), [`${trail}Foot`]: footQ(0.6),
  };
  const fall = {
    spine: torso(0.05), chest: torso(0.04), upperChest: torso(0.02), neck: torso(0.02), head: torso(0.06),
    ...arm(lead, { down: 0.82, fwd: 0.05, twist: 0.1, bend: 0.35 }),            // arms open a little for balance
    ...arm(trail, { down: 0.82, fwd: 0.12, twist: 0.1, bend: 0.4 }),
    [`${lead}UpperLeg`]: upperLeg(lead, { fwd: 0.34 }), [`${lead}LowerLeg`]: lowerLeg(0.42), [`${lead}Foot`]: footQ(0.1),
    [`${trail}UpperLeg`]: upperLeg(trail, { fwd: 0.06 }), [`${trail}LowerLeg`]: lowerLeg(0.3), [`${trail}Foot`]: footQ(0.28),
  };
  return { rise, fall };
}
const AIR = { left: airPoses('left'), right: airPoses('right') };
const both = (f) => ({ ...f('left'), ...f('right') });
// a jump from standing: both legs together. Up with the arms, a slight tuck at the top, then the legs
// reach for the ground - nearly straight, toes first - so that they are there when she arrives
const HOP = {
  rise: { spine: torso(-0.06), chest: torso(-0.06), upperChest: torso(-0.03), neck: torso(0.02), head: torso(0.02),
    ...both((s) => ({ ...arm(s, { down: 0.3, yaw: 1.25, twist: 0.1, bend: 0.45 }), [`${s}UpperLeg`]: upperLeg(s, { fwd: 0.08 }), [`${s}LowerLeg`]: lowerLeg(0.22), [`${s}Foot`]: footQ(0.7) })) },
  top: { spine: torso(0.06), chest: torso(0.05), upperChest: torso(0.02), neck: torso(0.02), head: torso(0.04),
    ...both((s) => ({ ...arm(s, { down: 0.55, yaw: 1.15, twist: 0.1, bend: 0.55 }), [`${s}UpperLeg`]: upperLeg(s, { fwd: 0.55 }), [`${s}LowerLeg`]: lowerLeg(0.95), [`${s}Foot`]: footQ(0.35) })) },
  fall: { spine: torso(0.07), chest: torso(0.05), upperChest: torso(0.02), neck: torso(0.02), head: torso(0.06),
    ...both((s) => ({ ...arm(s, { down: 0.95, yaw: 0.9, twist: 0.1, bend: 0.4 }), [`${s}UpperLeg`]: upperLeg(s, { fwd: 0.2 }), [`${s}LowerLeg`]: lowerLeg(0.32), [`${s}Foot`]: footQ(0.5) })) },
};
// a long way down: the arms go out and up for balance, the legs hang ready, a little apart and bent
const DROP = { spine: torso(0.1), chest: torso(0.06), upperChest: torso(0.03), neck: torso(0.04), head: torso(0.12),
  ...both((s) => ({ ...arm(s, { down: 0.3, yaw: 0.55, twist: 0.1, bend: 0.55 }), [`${s}UpperLeg`]: upperLeg(s, { fwd: 0.42, out: 0.08 }), [`${s}LowerLeg`]: lowerLeg(0.6), [`${s}Foot`]: footQ(0.3) })) };
// ... and the moment before she lands: legs nearly straight under her, toes down, arms coming forward
const REACH = { spine: torso(0.08), chest: torso(0.05), upperChest: torso(0.02), neck: torso(0.02), head: torso(0.08),
  ...both((s) => ({ ...arm(s, { down: 0.85, yaw: 0.9, twist: 0.1, bend: 0.45 }), [`${s}UpperLeg`]: upperLeg(s, { fwd: 0.2, out: 0.05 }), [`${s}LowerLeg`]: lowerLeg(0.32), [`${s}Foot`]: footQ(0.55) })) };
// before the jump: sink, lean forward, arms swing back (the legs bend because the pelvis is lowered)
const PREP = {
  spine: torso(0.2), chest: torso(0.1), upperChest: torso(0.04), neck: torso(-0.08), head: torso(-0.1),
  ...arm('left', { down: 1.18, fwd: -0.62, twist: 0.1, bend: 0.3 }), ...arm('right', { down: 1.18, fwd: -0.62, twist: 0.1, bend: 0.3 }),
};
// the push-off itself: legs fully extended, toes pointed, arms swing forward and up to carry her
const PUSH = {
  spine: torso(-0.06), chest: torso(-0.08), upperChest: torso(-0.04), neck: torso(0.02), head: torso(0.02),
  ...arm('left', { down: 0.92, fwd: 0.62, twist: 0.1, bend: 0.65 }), ...arm('right', { down: 0.92, fwd: 0.62, twist: 0.1, bend: 0.65 }),
  leftUpperLeg: upperLeg('left', { fwd: 0.04 }), leftLowerLeg: lowerLeg(0.06), leftFoot: footQ(0.75),
  rightUpperLeg: upperLeg('right', { fwd: 0.04 }), rightLowerLeg: lowerLeg(0.06), rightFoot: footQ(0.75),
};
// cross-section of the clothed body (rest pose, measured from the mesh): [height, half-width, half-depth, centre z]
const BODY = [[0.6, 0.092, 0.047, -0.002], [0.66, 0.111, 0.057, 0], [0.72, 0.121, 0.062, 0.001], [0.78, 0.13, 0.066, 0.003], [0.84, 0.131, 0.072, -0.002],
  [0.9, 0.12, 0.079, 0.002], [0.96, 0.107, 0.078, 0.022], [1.02, 0.105, 0.081, 0.023], [1.08, 0.093, 0.075, 0.029], [1.14, 0.099, 0.088, 0.032],
  [1.2, 0.103, 0.085, 0.024], [1.26, 0.082, 0.061, -0.002]];
const ARM_GAP = 0.008;      // air between the hand and the clothes when it passes the hip
function bodyAt(y) {
  if (y <= BODY[0][0] || y >= BODY[BODY.length - 1][0]) return null;
  let i = 0;
  while (BODY[i + 1][0] < y) i++;
  const k = (y - BODY[i][0]) / (BODY[i + 1][0] - BODY[i][0]);
  return [1, 2, 3].map((c) => BODY[i][c] + (BODY[i + 1][c] - BODY[i][c]) * k);
}

export class Character {
  constructor(avatar, heightAt) {
    this.avatar = avatar;
    this.heightAt = heightAt;
    this.input = { move: new THREE.Vector3(), sprint: false, walk: false, crouch: false, jump: false, roll: false, slide: false, dance: false, interact: false };
    this.state = 'ground';
    this.vel = new THREE.Vector3();
    this.acc = new THREE.Vector3();    // horizontal acceleration (state of the velocity spring)
    this.yaw = 0;
    this.yawRate = 0;
    this.turnErr = 0;              // how far she still has to turn to face where she wants to go (radians, + = to her left)
    this.turnWant = 0;             // how fast she is trying to turn (rad/s): sets the pace of the steps that take her round
    this.twist = 0; this.twistV = 0;   // the trunk turned into the turn ahead of the pelvis
    this.spd = 0; this.spdA = 0;   // speed along the heading and its rate (state of the speed spring)
    this.prep = null;              // crouch before a jump
    this.crouch = 0;
    this.crouchW = 0;              // 0..1 blend into crouch locomotion
    this.pushW2 = 0;               // 0..1 blend into hands-on pushing against dynamic crates/balls
    this.pushHit = null;
    this.dancing = false;
    this.beamW = 0;                // 0..1 balancing on a narrow beam
    this.carried = null;           // { item, t, pickPos } currently carried dynamic object
    this.throwAnim = null;         // { t, dur } two-arm follow-through after throwing
    this.waterDepth = 0;
    this.wadeT = 0;
    this.sfxEvents = [];           // fine-grained audio/FX cues ({ type, ... })
    this.speed = 0;                // horizontal speed actually achieved
    this.grade = 0;                // slope of the ground ahead (rise / run), smoothed
    this.strideK = 1;              // stride length factor (shorter steps on grades)
    this.tread = 0;                // depth of the treads of the stairs she is on (0 = no stairs)
    this.treadT = 0;
    this.airW = 0;                 // weight of the jump pose
    this.prepW = 0;                // weight of the wind-up before a jump
    this.armPush = { left: 0, right: 0 };
    this.lead = 'left';            // leg that leads the jump
    this.probeT = 0;
    this.runWeight = 0;
    this.phase = 0;                // gait phase 0..1, 0 = left foot strike
    this.weights = {};             // current animation weights
    this.times = {};               // clip times of one-shots
    this.airTime = 0;
    this.sinceGround = 0;
    this.squat = 0;                // metres the pelvis is down: sinking before a jump, taking a landing
    this.prepSq = 0;
    this.hop = 0;                  // 1 = the jump was made from standing (both legs together), 0 = out of a run
    this.ikW = 1;
    this.pelvis = 0; this.pelvisV = 0;       // suspension: offset of the pelvis from its animated height
    this.dip = 0; this.dipV = 0;             // extra compression from landing impacts
    this.reach = 0;
    this.visV = 0;
    this.legs = new Legs(this);
    this.moves = new Moves(this);
    this.feet = this.legs.feet;
    this.cycleTime = 1;            // seconds per gait cycle right now
    this.lean = { roll: 0, pitch: 0, rollV: 0, pitchV: 0 };
    this.straighten = 0;           // how much of the actors' forward lean is being taken out (radians)
    this.debug = { feet: [], ledge: null };
    this.events = [];              // 'jump' | 'land' | 'roll' | 'climb' (for sound / HUD)
    this._move = new THREE.Vector3(); this._a = new THREE.Vector3(); this._facing = new THREE.Vector3();
    this.flatPath = true;
    avatar.driver = dt => this.animate(dt);
  }

  async load() {
    const vrm = this.avatar.vrm;
    const hipsY = vrm.humanoid.normalizedRestPose.hips.position[1];
    this.manifest = window.RizziData.manifest;
    this.scale = hipsY / this.manifest.hipsHeight;
    const loader = new GLTFLoader();
    loader.register((p) => new VRMAnimationLoaderPlugin(p));
    this.clips = {};
    await Promise.all(CLIPS.map(async (name) => {
      // idle: the long motion-captured loop of the viewer (weight shifts, breathing)
      const info = name === 'idle' ? { file: 'idle_loop.vrma', loop: true, fingers: false } : this.manifest.clips[name];
      const g = await loader.parseAsync(readAsset(info.file), '');
      const clip = createVRMAnimationClip(g.userData.vrmAnimations[0], vrm);
      if (name === 'idle') recenterClip(clip);
      const action = this.avatar.mixer.clipAction(clip);
      action.play();
      action.setEffectiveWeight(0);
      const duration = info.duration ?? clip.duration;
      const v = (info.speed ?? 0) * (hipsY / (info.hipsHeight ?? this.manifest.hipsHeight));   // natural ground speed on this body
      this.clips[name] = { ...info, duration, action, v, stride: v * duration, gait: GAITS.includes(name), name };
      this.weights[name] = 0;
      this.times[name] = 0;
    }));
    this.weights.idle = 1;
    this.gaits = GAITS.map((n) => this.clips[n]).sort((a, b) => a.v - b.v);
    const rest = vrm.humanoid.normalizedRestPose;
    // ankle height above the sole in the rest pose (hips -> upper leg -> lower leg -> foot)
    this.ankleH = ['hips', 'leftUpperLeg', 'leftLowerLeg', 'leftFoot'].reduce((y, b) => y + rest[b].position[1], 0);
    const len = (b) => Math.hypot(...rest[b].position);
    this.thighLen = len('leftLowerLeg');
    this.legLen = len('leftLowerLeg') + len('leftFoot');
    const A = this.avatar;
    // secondary motion: bones that carry mass and should not follow the keyframes rigidly
    const S = (n, f, z) => new BoneSpring(A.bone(n), f, z);
    this.springs = [
      S('chest', 9, 0.8), S('neck', 8, 0.8), S('head', 7, 0.75),
      S('leftUpperArm', 6.5, 0.6), S('rightUpperArm', 6.5, 0.6), S('leftLowerArm', 6, 0.55), S('rightLowerArm', 6, 0.55),
      S('leftHand', 5, 0.5), S('rightHand', 5, 0.5),
    ];
    this.fingerBones = Object.entries(BASE_FINGERS).map(([n, q]) => ({ node: A.bone(n), q: A.conv(q).clone() })).filter((f) => f.node);
    const grip = { Index: 0.51, Middle: 0.6, Ring: 0.65, Little: 0.69, Thumb: 0.36 };
    this.runFingers = Object.entries({ ...fingers('left', grip), ...fingers('right', grip) })
      .map(([n, q]) => ({ node: A.bone(n), q: A.conv(q).clone() })).filter(f => f.node);
    this.v0sign = A.v0 ? -1 : 1;
    this.legs.sampleGaits();
    this.moves.measure();
    return this;
  }

  get position() { return this.avatar.root.position.clone(); }

  teleport(x, y, z, yaw = 0) {
    this.avatar.root.position.set(x,y,z);
    this.avatar.root.rotation.set(0,yaw,0);
    this.airW = this.airTime = this.speed = 0;
    this.lean.roll = this.lean.pitch = 0;
    this.avatar.vrm.springBoneManager?.reset();
    this.vel.set(0, 0, 0); this.acc.set(0, 0, 0);
    this.spd = this.spdA = 0; this.prep = null;
    this.yaw = yaw; this.yawRate = 0; this.turnErr = this.turnWant = 0; this.twist = this.twistV = 0;
    this.visY = y; this.visV = 0;
    this.state = 'ground';
    this.pelvis = this.pelvisV = this.dip = this.dipV = this.reach = 0;
    this.squat = this.prepSq = 0;
    this.crouchW = 0; this.pushW2 = 0; this.pushHit = null; this.dancing = false;
    this.beamW = 0; this.throwAnim = null; this.waterDepth = 0;
    this.moves.reset();
    this.runWeight = 0;
    this.grade = this.bankGrade = this.fighting = 0; this.travelYaw=yaw;this.strideN=1;this.trailWeight=0;this.contour=null;this.stance=null;
    this.legs.reset();
    for (const s of this.springs ?? []) s.q = null;
  }

  // Ground probes use the same surface as the terrain and bridge meshes.
  groundAt(x, y, z, up = 0.62, down = 0.65) {
    const f = this.heightAt, h = f(x,z,y);
    if (h > y + up || h < y - down) return null;
    const x1 = f(x+.05, z, h), z1 = f(x, z+.05, h);
    const n = new THREE.Vector3(clamp(h-x1,-.05,.05), .05, clamp(h-z1,-.05,.05)).normalize();
    return {point:{x,y:h,z}, n, t:y+up-h};
  }

  ray(origin, dir, max) {
    return this.groundAt(origin.x, origin.y, origin.z, 0, max);
  }

  /** Where she will be facing `t` seconds from now: she goes on turning until she faces where she is going. */
  predictYaw(t) {
    if (this.state !== 'ground') return this.yaw;
    const d = this.yawRate * t, e = this.turnErr;
    return this.yaw + (d * e > 0 ? Math.sign(d) * Math.min(Math.abs(d), Math.abs(e)) : 0);
  }

  /** Where the body will be `t` seconds from now (for choosing where a swinging foot lands). */
  predictRoot(t) {
    const p = this.avatar.root.position;
    const yaw = this.predictYaw(t), mid = (this.travelYaw ?? this.yaw)+(yaw-this.yaw)*.5;             // along the arc she is turning on
    return { x: p.x + Math.sin(mid) * this.speed * t, z: p.z + Math.cos(mid) * this.speed * t, yaw };
  }

  /** Blend weights of idle and the gait clips for a ground speed. */
  gaitWeights(v) {
    const w = { idle: 0 };
    const G = this.gaits;
    for (const g of G) w[g.name] = 0;
    if (v <= G[0].v) { w[G[0].name] = smoothstep(0.06, G[0].v * 0.8, v); w.idle = 1 - w[G[0].name]; return w; }
    for (let i = 0; i + 1 < G.length; i++) {
      if (v <= G[i + 1].v) { const k = (v - G[i].v) / (G[i + 1].v - G[i].v); w[G[i].name] = 1 - k; w[G[i + 1].name] = k; return w; }
    }
    w[G[G.length - 1].name] = 1;
    return w;
  }

  // ---------------------------------------------------------------- animation
  animate(dt) {
    const A = this.avatar, C = this.clips;
    if (!C) return;
    dt = Math.min(Math.max(dt, 0), 1 / 30);
    if (!Number.isFinite(this.speed)) this.speed = 0;
    if (!Number.isFinite(this.phase)) this.phase = 0;
    const want = {};
    for (const n of CLIPS) want[n] = 0;
    let fade = 8;

    // locomotion blend by ground speed (a step onto a ledge is taken at a walk, whatever the body's speed is)
    const stepping = this.state === 'step';
    const v = stepping ? Math.max(this.speed, this.gaits[0].v) : this.speed;
    // turning on the spot is done with steps as well: the walk comes in with the rate of the turn
    // ... and when she has stopped with a foot left turned in or out, she puts it straight with one more step
    const idle = this.state === 'ground' && v < 0.3 && this.turnWant < 0.3;
    const askew = idle ? this.legs.restless() : null;
    this.squaring = idle && (!!askew || (this.squaring && !(this.feet.left.planted && this.feet.right.planted)));
    const turnRate = this.state === 'ground' ? Math.max(Math.abs(this.yawRate), this.turnWant, this.squaring ? 2.6 : 0) : 0;
    const loco = this.gaitWeights(stepping ? this.gaits[0].v : Math.max(v, Math.min(turnRate * 0.6, this.gaits[0].v)));

    if (this.state === 'ground' || this.state === 'step') {
      Object.assign(want, loco);
      if (this.state === 'ground' && this.crouchW > 0.005) {
        const cw = this.crouchW;
        const moveW = smoothstep(0.06, TUNING.crouch * 0.85, Math.max(v, Math.min(turnRate * 0.45, TUNING.crouch)));
        for (const k of Object.keys(loco)) want[k] *= 1 - cw;
        want.crouch_idle = cw * (1 - moveW);
        want.crouch_walk = cw * moveW;
      } else if (this.state === 'ground' && this.dancing) {
        for (const k of Object.keys(loco)) want[k] = 0;
        want.dance = 1;
      }
    } else if (this.state === 'air') {
      // in the air the body is posed procedurally (see AIR); the base under it is her relaxed stance
      if (!this.jumped && this.airTime < 0.15) Object.assign(want, loco); else want.idle = 1;
      fade = 14;
    } else if (this.state === 'roll') {
      want.roll = 1; this.times.roll = Math.min(C.roll.duration - 0.01, this.rollS.t); fade = 20;
    } else if (this.state === 'slide') {
      want.slide_loop = 1; this.times.slide_loop = (this.slideS.t * 1.1) % C.slide_loop.duration; fade = 18;
    } else if (this.state === 'swim') {
      const sw = smoothstep(0.12, 1.1, this.speed);
      want.swim_idle = 1 - sw;
      want.swim_fwd = sw;
      fade = 10;
    } else if (this.state === 'riding' || this.state === 'climb' || this.state === 'vault' || this.state === 'sit') {
      want.idle = 1; fade = 14;            // posed by moves.js over her relaxed stance
    }

    // gait phase: all walk/run clips advance together, one stride of the blend per stride on the ground
    let stride = 0, wsum = 0;
    for (const g of this.gaits) { stride += loco[g.name] * g.stride; wsum += loco[g.name]; }
    stride = wsum > 1e-3 ? stride / wsum : this.gaits[0].stride;
    // Fade out before stairs or sharp braking. Keep the same phase clock
    // for the torso, the planned landing points and both support impulses.
    const effort = smoothstep(2.85, 4.6, v);
    const running = this.state === 'ground' && !this.tread && this.flatPath && !this.dancing && !this.carried;
    const level = 1 - smoothstep(.281,.519,Math.abs(this.grade));
    const goalRun = running ? smoothstep(2, 2.75, v) * level * (1 - this.beamW) : 0;
    this.runWeight += (goalRun - this.runWeight) * damp(12, dt);
    const rw = this.state === 'ground' ? smoothstep(0.02, 0.98, this.runWeight) : 0;
    stride += (Math.max(2, v) * (0.68 - 0.08 * effort) - stride) * rw;
    // on stairs and slopes people take shorter steps: the stride shrinks (and the cadence rises) with the grade
    // ... and on a flight of stairs the step is as long as a tread is deep (or two treads at a run)
    let kGoal = this.state === 'ground' ? 1 / (1 + .812 * Math.abs(this.grade) + .251*Math.abs(this.bankGrade||0)) : 1;
    if (this.state === 'ground' && this.tread) {
      const step = stride / 2;
      let best = null;
      for (const n of [1, 2, 3]) { const k = (this.tread * n) / step; if (k >= 0.42 && k <= 1.12 && (best === null || Math.abs(k - kGoal) < Math.abs(best - kGoal))) best = k; }
      if (best !== null) kGoal = best;
    }
    this.strideN = (this.strideN ?? 1) + (kGoal - (this.strideN ?? 1)) * damp(5, dt);
    this.cycleTime = Math.max(stride * this.strideN, 0.2) / Math.max(v, 0.3);
    // On a continuous grade, shorten stride without forcing a second
    // set of steps through the swing before either ankle can be planted.
    const minCycle=.566+.162*(1-smoothstep(1.7,3.36,v));
    this.cycleTime=Math.max(this.cycleTime,minCycle);
    const bearing=(this.travelYaw??this.yaw)-this.yaw;
    const along=Math.cos(bearing),sideways=Math.sin(bearing);
    const reverse=smoothstep(.79,.06,along);
    const slopeW=smoothstep(.081,.305,Math.max(Math.abs(this.grade),Math.abs(this.bankGrade||0)*.63));
    const aim=this.state==='ground'&&!this.dancing&&!this.tread ? Math.max(reverse,slopeW)*smoothstep(.17,.67,v) : 0;
    this.trailWeight=(this.trailWeight||0)+(aim-(this.trailWeight||0))*damp(21,dt);
    const adapt=this.state==='ground'?smoothstep(.017,.969,this.trailWeight):0;
    const footCycle=clamp(.981-.22*smoothstep(.68,1.71,v)-.155*smoothstep(1.73,3.01,v)-.093*Math.abs(this.grade)-.202*Math.abs(sideways),.554,1.094);
    this.cycleTime+=(footCycle-this.cycleTime)*adapt;
    this.strideK = this.strideN;
    // turning takes steps of its own: a step for every 65 degrees or so, however slowly she moves. Then
    // the steps are as long as the ground she covers in that time (none at all when she turns on the spot)
    const cycTurn = this.state === 'ground' && turnRate > 0.3 ? clamp(2.3 / turnRate, 0.68, 1.4) : Infinity;
    if (cycTurn < this.cycleTime) { this.cycleTime = cycTurn; this.strideK = clamp((v * cycTurn) / stride, 0.02, this.strideN); }
    if (stepping) { this.phase = this.stepS.phase % 1; this.cycleTime = this.stepS.cycle; }       // the step sets the pace of the legs
    else if (this.state === 'ground' && v < 0.06 && this.weights.idle > 0.9) {
      // standing: the gait waits at the moment a foot is about to leave the ground, so that walking off
      // begins with a real step of that foot (alternating), not with a shuffle from somewhere mid-stride
      const t = this.legs.tables[this.gaits[0].name];
      if (!this.standing) { this.standing = true; this.startFoot = this.startFoot === 'right' ? 'left' : 'right'; }
      if (Math.abs(this.turnErr) > 0.4) this.startFoot = this.turnErr > 0 ? 'left' : 'right';     // the foot on the side she turns to steps first
      else if (askew) this.startFoot = askew;
      this.phase = (t[this.startFoot].off + 0.985) % 1;
    } else { this.standing = false; this.phase = (this.phase + dt / this.cycleTime) % 1; }
    this.times.idle = (this.times.idle + dt) % C.idle.duration;
    this.times.crouch_idle = (this.times.crouch_idle + dt) % C.crouch_idle.duration;
    this.times.dance = (this.times.dance + dt) % C.dance.duration;
    this.times.swim_idle = (this.times.swim_idle + dt) % C.swim_idle.duration;
    this.times.swim_fwd = (this.times.swim_fwd + dt * (0.75 + 0.55 * (this.speed / 1.5))) % C.swim_fwd.duration;

    // cross-fade and apply
    let sum = 0;
    for (const n of CLIPS) { this.weights[n] += (want[n] - this.weights[n]) * damp(fade, dt); sum += this.weights[n]; }
    for (const m of A.mixed) { m.node.quaternion.copy(m.q); m.node.position.copy(m.p); }
    let noFingers = 0;
    for (const n of CLIPS) {
      const c = C[n];
      c.action.setEffectiveWeight(this.weights[n] / sum);
      c.action.time = c.gait || n === 'crouch_walk' ? ((this.phase + (c.strikeL ?? 0)) % 1) * (c.duration - 1e-4) : this.times[n];
      if (c.fingers === false) noFingers += this.weights[n] / sum;
    }
    A.mixer.update(0);
    for (const m of A.mixed) { m.q.copy(m.node.quaternion); m.p.copy(m.node.position); }
    this.run = rw ? runningStride(this.phase, clamp(this.cycleTime, 0.54, 0.72), Math.max(v, 2), effort, TUNING.gravity, this.ankleH, rw) : null;
    this.contour=adapt>.004?contourStride(this,adapt,sideways,along):null;
    const pelvis = A.bone('hips').position;
    pelvis.y -= this.legs.bounceCut(pelvis.y);
    const gradeCompression=smoothstep(.036,.791,Math.abs(this.grade))*.073;
    if(this.state==='ground')pelvis.y-=gradeCompression+(.028*(this.fighting||0));
    if (this.run) {
      const neutral = A.vrm.humanoid.normalizedRestPose.hips.position[1];
      pelvis.y += (neutral - 0.046 - 0.008 * effort - gradeCompression + this.run.dy - pelvis.y) * rw;
      pelvis.x *= 1 - 0.58 * rw;
      pelvis.z *= 1 - 0.7 * rw;
      // The keyed sprint has the chin tucked about 17 degrees below the horizon.
      const lookUp = rw * this.weights.sprint * 0.24;
      A.addBone('neck', torso(-lookUp * 0.4));
      A.addBone('head', torso(-lookUp * 0.6));
      // Shoulder leads the elbow. The forward hand comes in toward the
      // sternum and the returning elbow stays close to the jacket.
      for (const [side, sign] of [['left', 1], ['right', -1]]) {
        const drive = -sign * Math.cos(2 * Math.PI * (this.phase - 0.025));
        const pose = arm(side, { down: 1.35, fwd: -0.10 + 0.36 * effort + drive * (0.48 + 0.06 * effort),
          twist: -0.08 - drive * 0.18, bend: 1.52 + 0.23 * drive, ftwist: 0.22 });
        for (const [n, q] of Object.entries(pose)) A.blendBone(n, q, rw * (0.68 + 0.14 * effort));
      }
    }
    // body mocap has no finger data: relaxed hands for that share of the blend
    if (noFingers > 0.01) for (const f of this.fingerBones) f.node.quaternion.slerp(f.q, Math.min(1, noFingers));

    if (rw) for (const f of this.runFingers) f.node.quaternion.slerp(f.q, rw * 0.85);

    // the actors of the running takes lean far forward; she runs upright. The surplus is taken out
    // mostly at the pelvis (the thighs keep their direction; if that asks more extension of a hip than
    // it has, legs.js tips the pelvis back forward for that moment), the head keeps its gaze
    {
      const T = TUNING;
      const allowed = ((T.trunkLean[0] + T.trunkLean[1] * this.speed) * Math.PI) / 180;
      const goal = this.state === 'ground' || this.state === 'step' || this.state === 'air' ? Math.max(0, this.legs.trunkLean() - allowed) : 0;
      this.straighten += (goal - this.straighten) * damp(6, dt);
      const c = this.straighten;
      if (c > 1e-3) {
        const hipsQ = q1.copy(A.conv(torso(-c * 0.8)));
        A.bone('hips').quaternion.multiply(hipsQ);
        q2.copy(hipsQ).invert();
        A.bone('leftUpperLeg').quaternion.premultiply(q2); A.bone('rightUpperLeg').quaternion.premultiply(q2);
        A.addBone('spine', torso(-c * 0.15));
        A.addBone('chest', torso(-c * 0.1));
        A.addBone('neck', torso(c * 0.35));
        A.addBone('head', torso(c * 0.45));
      }
    }

    if(this.contour){
      const neutral=A.vrm.humanoid.normalizedRestPose.hips.position[1];
      const depth=.048+.051*(this.fighting||0)+.043*Math.abs(sideways)+gradeCompression;
      pelvis.y+=(neutral-depth+.0145*Math.cos(this.phase*4*Math.PI)-pelvis.y)*adapt;
      pelvis.x*=1-.6*adapt;
      pelvis.z*=1-.61*adapt;
    }
    if(this.stance?.strength>.001){
      const w=this.stance.strength;
      const y=A.vrm.humanoid.normalizedRestPose.hips.position[1]-.061-this.stance.depth;
      pelvis.y+=(y-pelvis.y)*w;
      pelvis.z*=1-.8*w;
    }
    // jump: out of a run one knee leads, from standing both legs go together; she comes down with
    // the legs reaching for the ground. A long fall opens the arms, and just before the ground the
    // legs straighten under her (they must be there when she arrives, to give way then)
    const airGoal = this.state === 'air' && (this.jumped || this.airTime > 0.12) ? 1 : 0;
    this.airW += (airGoal - this.airW) * damp(airGoal ? 16 : 11, dt);
    if (this.airW > 0.005) {
      const { rise, fall } = AIR[this.lead];
      const up = smoothstep(-1.8, 1.8, this.vel.y);
      const off = this.jumped ? smoothstep(0.03, 0.2, this.airTime) : 1;       // 0 = still pushing off
      const hop = this.jumped ? this.hop : 1;
      const tuck = this.jumped ? clamp(1 - Math.abs(this.vel.y) / 2.2, 0, 1) : 0;
      const drop = smoothstep(3.0, 5.0, -this.vel.y);
      // how long until she lands
      let reach = 0;
      if (this.vel.y < -1) {
        const p = A.root.position, hit = this.ray({ x: p.x, y: p.y + 0.3, z: p.z }, { x: 0, y: -1, z: 0 }, 3);
        if (hit) reach = 1 - smoothstep(0.1, 0.28, (hit.t - 0.3) / -this.vel.y);
      }
      for (const n of Object.keys(rise)) {
        q1.copy(fall[n]).slerp(rise[n], up);
        if (hop > 0.01 && HOP.rise[n]) {
          q2.copy(HOP.fall[n]).slerp(HOP.rise[n], up);
          if (tuck > 0) q2.slerp(HOP.top[n], tuck * 0.8);
          q1.slerp(q2, hop);
        }
        if (drop > 0 && DROP[n]) q1.slerp(DROP[n], drop);
        if (reach > 0 && REACH[n]) q1.slerp(REACH[n], reach);
        if (off < 1 && PUSH[n]) q1.copy(q2.copy(PUSH[n]).slerp(q1, off));
        A.blendBone(n, q1, this.airW);
      }
    }
    // take-off: the pelvis sinks while the arms swing back, then the legs push her up and the arms come
    // forward - she is already rising when her feet leave the ground
    let prepGoal = 0, pushGoal = 0, sq = 0;
    if (this.prep) {
      const u = this.prep.t / this.prep.dur;
      prepGoal = u < 0.62 ? smoothstep(0, 0.5, u) : 1 - smoothstep(0.62, 0.95, u);
      pushGoal = smoothstep(0.62, 1, u);
      sq = -this.prep.depth * (u < 0.62 ? smoothstep(0, 0.62, u) : 1 - 1.15 * ((u - 0.62) / 0.38) ** 2);
    }
    this.prepW += (prepGoal - this.prepW) * damp(prepGoal > this.prepW ? 26 : 18, dt);
    this.pushW = (this.pushW ?? 0) + (pushGoal - (this.pushW ?? 0)) * damp(30, dt);
    this.prepSq += (sq - this.prepSq) * damp(this.prep ? 45 : 14, dt);
    this.crouch = this.pushW2 > 0.01 && this.pushHit ? -0.14 * this.pushW2 * clamp((0.92 - this.pushHit.topY) / 0.36, 0, 1) : 0;
    if (this.prepW > 0.005) for (const n of Object.keys(PREP)) A.blendBone(n, PREP[n], this.prepW * 0.9);
    if (this.pushW > 0.005 && this.state === 'ground') for (const n of Object.keys(PUSH)) if (!/Leg|Foot/.test(n)) A.blendBone(n, PUSH[n], this.pushW * 0.8);
    // landing: the legs give way under her, the trunk folds over the knees
    const landSq = this.state === 'ground' ? this.moves.landing(dt) : 0;
    this.squat = this.prepSq + landSq;
    this.squatPitch = this.squatBack = 0;
    if (landSq < -0.005) this.moves.squatPose(landSq);

    // secondary motion (follow-through) and inertial lean
    const loose = this.state === 'ground' || this.state === 'air' || this.state === 'step' ? 1 : 0;
    // a turn starts at the top: eyes and head first (see play.js / avatar.focus), then the shoulders,
    // the pelvis follows as the legs step it round. The trunk is wound up towards where she is going
    {
      const goal = this.state === 'ground' ? clamp(this.turnErr * 0.25 + this.yawRate * 0.03, -0.22, 0.22) : 0;
      [this.twist, this.twistV] = spring(this.twist, this.twistV, goal, 0.09, dt);
      if (Math.abs(this.twist) > 1e-3) {
        A.addBone('spine', torso(0, this.twist * 0.3, 0));
        A.addBone('chest', torso(0, this.twist * 0.35, 0));
        A.addBone('upperChest', torso(0, this.twist * 0.35, 0));
      }
    }
    for (const s of this.springs) s.update(dt, loose);
    if (Math.abs(this.lean.roll) + Math.abs(this.lean.pitch) > 1e-4) {
      A.addBone('hips', torso(this.lean.pitch * 0.25, 0, 0));
      A.addBone('spine', torso(this.lean.pitch * 0.45, 0, this.lean.roll * 0.2));
      A.addBone('chest', torso(this.lean.pitch * 0.3, 0, this.lean.roll * 0.15));
      A.addBone('head', torso(-this.lean.pitch * 0.5, this.yawRate * 0.02, -this.lean.roll * 0.8));   // the head stays level and looks into the turn
    }
    if (this.pushW2 > 0.005 && this.pushHit) {
      const pw = this.pushW2, lowK = clamp((0.95 - this.pushHit.topY) / 0.4, 0, 1);
      const leanP = 0.18 + 0.18 * lowK;
      A.addBone('spine', torso(leanP * 0.55 * pw, 0, 0));
      A.addBone('chest', torso(leanP * 0.45 * pw, 0, 0));
      A.addBone('head', torso(-leanP * 0.65 * pw, 0, 0));
    }
    // balance beam: arms open gently outwards with subtle counter-balance sway
    if (this.beamW > 0.01 && !this.carried) {
      const bw = this.beamW, sw = Math.sin(A.time * 2.8) * 0.06;
      for (const [sd, sgn] of [['left', 1], ['right', -1]]) {
        const pose = arm(sd, { down: 0.58 + sgn * sw, fwd: 0.14, yaw: 0.18, twist: 0.08, bend: 0.35 });
        for (const [n, q] of Object.entries(pose)) A.blendBone(n, q, bw * 0.68);
      }
    }
    // throwing follow-through
    if (this.throwAnim) {
      const u = this.throwAnim.t / this.throwAnim.dur;
      const tw = Math.sin(Math.PI * clamp(u, 0, 1)) * 0.85;
      for (const sd of ['left', 'right']) {
        const pose = arm(sd, { down: 0.72, fwd: 1.05, yaw: 0.15, twist: 0.1, bend: 0.25 });
        for (const [n, q] of Object.entries(pose)) A.blendBone(n, q, tw);
      }
    }

    A.root.updateMatrixWorld(true);
    if (loose && !this.carried) this.armClearance(dt);
    // feet are planted only while she stands on something; the moment she leaves the ground the legs
    // belong to the jump / roll / slide / vault / sit / swim / climb and the suspension state is forgotten
    if ((this.state === 'ground' && !this.dancing) || this.state === 'step') {
      this.ikW += (1 - this.ikW) * damp(18, dt);
      this.legs.update(dt, this.ikW);
    } else {
      this.ikW = 0;
      this.pelvis = this.pelvisV = this.reach = 0;
      this.legs.reset();
    }
    if (this.state === 'ground') {
      this.moves.squatHands();
    }
    if (this.state === 'climb') this.moves.mantlePose();
    if (this.state === 'vault') this.moves.vaultPose();
    if (this.state === 'sit') this.moves.sitPose();
    if (this.state === 'swim') {
      const sw = this.weights.swim_fwd ?? 0;
      // Swim_Fwd_Loop is already horizontal: keep legs submerged slightly below hips and lift head to look forward above water
      A.bone('hips').position.y += 0.14 * sw;
      A.addBone('hips', torso(-0.36 * sw, 0, 0));
      A.addBone('spine', torso(-0.08 * sw, 0, 0));
      A.addBone('chest', torso(-0.12 * sw, 0, 0));
      A.addBone('neck', torso(-0.26 * sw, 0, 0));
      A.addBone('head', torso(-0.32 * sw, 0, 0));
    }
  }

  /**
   * Arms may not pass through the body. The actor the gaits were captured from is built differently
   * (her hips are wider than her shoulders), so the hanging arms would swing through the hips and the
   * jacket. Wrist, knuckles and forearm are tested against the measured cross-section of the clothed
   * body; an arm that gets inside is swung outwards by IK just far enough to clear it.
   */
  armClearance(dt) {
    const A = this.avatar;
    const hips = A.bone('hips');
    const hipsY = A.vrm.humanoid.normalizedRestPose.hips.position[1];
    const hq = hips.getWorldQuaternion(new THREE.Quaternion());
    for (const side of ['left', 'right']) {
      const sgn = side === 'left' ? 1 : -1;
      const [upper, lower, hand, knuckle] = [`${side}UpperArm`, `${side}LowerArm`, `${side}Hand`, `${side}MiddleProximal`].map((n) => A.bone(n));
      const w = new THREE.Vector3().setFromMatrixPosition(hand.matrixWorld);
      const e = v2.setFromMatrixPosition(lower.matrixWorld);
      const k = knuckle ? v3.setFromMatrixPosition(knuckle.matrixWorld) : w;
      let push = 0;
      // [point, radius of the limb there, how much the wrist has to move to move this point by 1]
      for (const [p, r, lever] of [[w, 0.03, 1], [k, 0.02, 0.9], [v1.copy(w).lerp(k, 0.5), 0.026, 0.95], [new THREE.Vector3().copy(w).lerp(e, 0.45), 0.036, 1.3]]) {
        const l = hips.worldToLocal(p.clone());
        const body = bodyAt(l.y + hipsY);
        if (!body) continue;
        const x = l.x * this.v0sign * sgn;                              // outwards from the midline
        const zz = (l.z * this.v0sign - body[2]) / (body[1] + r + ARM_GAP);
        if (Math.abs(zz) >= 1) continue;
        const need = (body[0] + r + ARM_GAP) * Math.sqrt(1 - zz * zz);
        if (x < need) push = Math.max(push, (need - x) * lever);
      }
      // (taken at once, given back quickly too: an arm that stays out after it has passed the hip looks spread)
      push = Math.min(push, 0.16);
      this.armPush[side] += (push - this.armPush[side]) * damp(push > this.armPush[side] ? 32 : 22, dt);
      if (this.armPush[side] < 0.002) continue;
      const out = v1.set(this.v0sign * sgn, 0, 0).applyQuaternion(hq);
      const target = w.clone().addScaledVector(out, this.armPush[side]);
      const handQ = hand.getWorldQuaternion(new THREE.Quaternion());
      const elbow = v3.set(this.v0sign * sgn * 0.35, -0.3, -this.v0sign).applyQuaternion(hq);      // elbows point back and a little out
      twoBoneIK(upper, lower, hand, target, elbow, 1, 0);
      setWorldQuaternion(hand, handQ);
    }
  }
}
