// Rizzi's runtime: loads the VRM and layers her motion every frame:
//   1. motion-captured idle loop (VRMA)            -> whole body
//   2. hand-authored gestures (gestures.js)        -> blended over the idle per bone
//   3. breathing, finger pose, head/eye look-at with saccades and glances, blinking
//   4. facial expressions + optional lip-sync chatter
//   5. three-vrm update: spring-bone hair physics, MToon, eye bones
import { readAsset } from './binary.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { VRMAnimationLoaderPlugin, VRMLookAtQuaternionProxy, createVRMAnimationClip } from '@pixiv/three-vrm-animation';
import { BASE_FINGERS, EXPRESSIONS, GESTURES } from './gestures.js';
import { HoloProps } from './holo.js';
import { twoBoneIK, setWorldQuaternion } from './game/ik.js';
import { Q, noise, smooth, torso } from './rig.js';

const FACE_KEYS = ['happy', 'angry', 'sad', 'relaxed', 'Surprised', 'Smile', 'Grin', 'Wink', 'Smirk', 'Seriously', 'Warm', 'Focus'];
const VISEMES = ['aa', 'ih', 'ou', 'ee', 'oh'];
const _UP = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion();
const _qId = new THREE.Quaternion();
const _qTmp = new THREE.Quaternion();
const _qPose = new THREE.Quaternion();
const _eTmp = new THREE.Euler();
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _gRight = new THREE.Vector3();
const _gUp = new THREE.Vector3();
const torsoQ = (pitch = 0, yaw = 0, roll = 0) => _qPose.setFromEuler(_eTmp.set(pitch, yaw, -roll, 'YXZ'));
const rand = (a, b) => a + Math.random() * (b - a);

/** The idle capture drifts off-centre: keep the vertical motion, re-centre the hips horizontally. */
export function recenterClip(clip) {
  for (const tr of clip.tracks) {
    if (!tr.name.endsWith('.position')) continue;
    const n = tr.values.length / 3;
    let mx = 0, mz = 0;
    for (let i = 0; i < n; i++) { mx += tr.values[i * 3]; mz += tr.values[i * 3 + 2]; }
    for (let i = 0; i < n; i++) { tr.values[i * 3] -= mx / n; tr.values[i * 3 + 2] -= mz / n; }
  }
  return clip;
}

const BUST = { stiffness: 5.5, drag: 0.7 };      // spring bones of the bust (three-vrm units)

export class Avatar {
  constructor() {
    this.root = new THREE.Group();           // faces +Z
    this.lookTarget = new THREE.Object3D();  // world-space point she looks at
    this.focus = new THREE.Vector3(0, 1.4, 3); // where her attention should be (camera / cursor)
    this.time = 0;
    this.active = [];                        // running gestures
    this.baseFace = EXPRESSIONS.smile.face;
    this.face = {};                          // smoothed expression values
    this.talking = false;
    this.followLook = true;
    this.autoGestures = true;
    this.workMode = false;                   // persistent 3D holographic terminal mode
    this.paused = false;                     // freeze motion for photo / sticker studio
    this.head = { yaw: 0, pitch: 0 };
    this.blink = { next: 1.5, t: -1, double: false, lastAt: -1 };
    this.glance = { next: 5, until: 0, off: new THREE.Vector3() };
    this.saccade = { next: 0, off: new THREE.Vector3() };
    this.nextAuto = 7;
    this.hopY = 0;
    this.holo = new HoloProps();
    this.root.add(this.holo.group);
  }

  async load(modelUrl, idleUrl) {
    const loader = new GLTFLoader();
    loader.register((p) => new VRMLoaderPlugin(p));
    loader.register((p) => new VRMAnimationLoaderPlugin(p));
    const gltf = await loader.parseAsync(readAsset(modelUrl), '');
    const vrm = gltf.userData.vrm;
    VRMUtils.removeUnnecessaryVertices(gltf.scene);
    VRMUtils.combineSkeletons(gltf.scene);
    VRMUtils.rotateVRM0(vrm);
    vrm.scene.traverse((o) => { o.frustumCulled = false; });
    this.vrm = vrm;
    this.v0 = vrm.meta?.metaVersion === '0';
    this.root.add(vrm.scene);
    vrm.lookAt.target = this.lookTarget;
    if (vrm.lookAt && !vrm.scene.children.some((o) => o instanceof VRMLookAtQuaternionProxy)) {
      const lookProxy = new VRMLookAtQuaternionProxy(vrm.lookAt);
      lookProxy.name = 'VRMLookAtQuaternionProxy';
      vrm.scene.add(lookProxy);
    }
    this.holo.attachGoggles(vrm.humanoid.getRawBoneNode('head'), this.v0);
    // the bust is set up in the model like loose hair (stiffness 0.75, drag 0.05: almost undamped) and
    // swings 40-50 degrees at a run. Under a fitted jacket it moves a little and settles at once
    for (const j of vrm.springBoneManager?.joints ?? []) {
      if (/Bust/i.test(j.bone.name)) { j.settings.stiffness = BUST.stiffness; j.settings.dragForce = BUST.drag; }
    }
    this.bones = {};
    this.mixer = new THREE.AnimationMixer(vrm.scene);
    if (idleUrl) {
      try {
        const a = await loader.parseAsync(readAsset(idleUrl), '');
        const clip = createVRMAnimationClip(a.userData.vrmAnimations[0], vrm);
        recenterClip(clip);
        this.idle = this.mixer.clipAction(clip);
        this.idle.play();
      } catch (e) {
        console.warn('idle animation failed to load, using the procedural rest pose', e);
      }
    }
    this.restHips = this.bone('hips').position.clone();
    // AnimationMixer only writes a property when its value changed, so the layers added on top
    // each frame would pile up on bones whose track is momentarily constant. Keep the clean
    // mixer output here and restore it before every mixer update.
    this.mixed = [];
    for (const name of Object.keys(vrm.humanoid.humanBones)) {
      const node = this.bone(name);
      if (node) this.mixed.push({ node, q: node.quaternion.clone(), p: node.position.clone() });
    }
    return this;
  }

  bone(name) {
    return (this.bones[name] ??= this.vrm.humanoid.getNormalizedBoneNode(name));
  }

  /** VRM1-convention quaternion -> this model's normalized bone space. */
  conv(q) {
    return this.v0 ? _q.set(-q.x, q.y, -q.z, q.w) : _q.copy(q);
  }

  blendBone(name, q, w) {
    const b = this.bone(name);
    if (b && w > 0) b.quaternion.slerp(this.conv(q), w);
  }

  addBone(name, q, w = 1) {
    const b = this.bone(name);
    if (!b) return;
    this.conv(q);
    if (w < 1) _q.slerp(_qId, 1 - w);
    b.quaternion.multiply(_q);
  }

  get currentGesture() {
    for (let i = this.active.length - 1; i >= 0; i--) {
      if (this.active[i].cut === undefined) return this.active[i].name;
    }
    return null;
  }

  play(name) {
    const g = GESTURES[name];
    if (!g) return;
    // a new gesture pushes the running ones into their fade-out
    for (const a of this.active) a.cut = Math.min(a.cut ?? Infinity, a.t);
    this.active.push({ g, t: 0, name });
    if (g.holo === 'heart') this.holo.spawnHeart();
    this.nextAuto = this.time + g.dur + rand(6, 12);
  }

  setGoggles(on) {
    if (this.holo.goggles) this.holo.goggles.visible = !!on;
  }

  setExpression(key) {
    this.baseFace = (EXPRESSIONS[key] ?? EXPRESSIONS.neutral).face;
  }

  // ------------------------------------------------------------------ frame
  update(dt) {
    const vrm = this.vrm;
    if (!vrm) return;
    if (this.paused) {
      this.holo.update(0, this.workMode);
      return;
    }
    dt = Math.min(dt, 0.05);
    this.time += dt;

    let layer = { gestureW: 0, gFace: {}, gLook: null, working: false };
    if (this.driver) this.driver(dt);          // game mode: the character controller poses the body
    else layer = this.updateBody(dt);
    this.updateLook(dt, layer.gLook);
    this.updateFace(dt, layer.gFace, layer.gestureW);
    this.holo.update(dt, layer.working || this.workMode);
    vrm.update(dt);
  }

  /** Viewer mode body: mocap idle + gestures + breathing. */
  updateBody(dt) {
    const t = this.time;
    // 1. idle mocap (or a plain relaxed stance when the clip is missing)
    for (const m of this.mixed) { m.node.quaternion.copy(m.q); m.node.position.copy(m.p); }
    this.mixer.update(dt);
    for (const m of this.mixed) { m.q.copy(m.node.quaternion); m.p.copy(m.node.position); }
    if (!this.idle) this.restPose();
    for (const [n, q] of Object.entries(BASE_FINGERS)) this.bone(n)?.quaternion.copy(this.conv(q));

    // 2. gestures
    this.hopY = 0;
    let gestureW = 0;
    let working = false;
    const gFace = {};
    let gLook = null;
    const pins = [];
    if (this.workMode && !this.active.length) {
      this.active.push({ g: GESTURES.work, t: 0.6, name: 'work', loopWork: true });
    }
    this.active = this.active.filter((a) => {
      a.t += dt;
      const g = a.g;
      if (a.loopWork) {
        if (!this.workMode && a.cut === undefined) a.cut = a.t;
        else if (this.workMode && a.cut === undefined && a.t > g.dur - 0.8) a.t -= 2.4;
      }
      const tin = g.in ?? 0.4;
      const tout = 0.55;
      const end = a.cut !== undefined ? a.cut + tout : g.dur;
      const w = smooth(a.t / tin) * smooth((end - a.t) / tout);
      if (a.t >= end) return false;
      if (g.holo === 'work' && w > 0.15) working = true;
      for (const [n, q] of Object.entries(g.pose)) this.blendBone(n, q, w);
      if (g.shift) {
        const s = this.v0 ? -1 : 1;
        this.bone('hips').position.add(_v.set(g.shift[0] * s, g.shift[1], g.shift[2] * s).multiplyScalar(w));
      }
      if (g.pin) pins.push({ g, w });
      let dynLook = null;
      g.extra?.(a.loopWork ? a.t : Math.min(a.t, g.dur), {
        set: (n, q) => this.blendBone(n, q, w),
        add: (n, q) => this.addBone(n, q, w),
        hop: (h) => { this.hopY += h * w; },
        tapHolo: (pi, u, v) => { if (w > 0.5) this.holo.triggerTap(pi, u, v); },
        lookAt: (lx, ly) => { dynLook = [lx, ly]; },
      });
      for (const [k, v] of Object.entries(g.face ?? {})) gFace[k] = Math.max(gFace[k] ?? 0, v * w);
      if (dynLook) gLook = { off: dynLook, w };
      else if (g.look) gLook = { off: g.look, w };
      gestureW = Math.max(gestureW, w);
      return true;
    });
    if (this.autoGestures && !this.workMode && !this.active.length && t > this.nextAuto) {
      const pool = ['hip', 'nod', 'think', 'wave', 'smirk', 'hairpin', 'hip', 'nod'];
      this.play(pool[Math.floor(Math.random() * pool.length)]);
    }

    // 3a. breathing
    const br = Math.sin((t * 2 * Math.PI) / 3.8);
    this.addBone('chest', _qPose.setFromEuler(_eTmp.set(-0.012 * br, 0, 0, 'XYZ')));
    this.addBone('upperChest', _qPose.setFromEuler(_eTmp.set(-0.014 * br, 0, 0, 'XYZ')));
    this.addBone('leftShoulder', _qPose.setFromEuler(_eTmp.set(0, 0, 0.012 * br, 'XYZ')));
    this.addBone('rightShoulder', _qPose.setFromEuler(_eTmp.set(0, 0, -0.012 * br, 'XYZ')));
    this.bone('hips').position.y += this.hopY;

    // 3b. contact pins: keep a hand on a point of the body while everything else keeps moving
    if (pins.length) {
      this.root.updateMatrixWorld(true);
      for (const { g, w } of pins) this.applyPin(g, w);
    }
    return { gestureW, gFace, gLook, working };
  }

  applyPin(g, w) {
    const { side, bone, offset } = g.pin;
    const s = this.v0 ? -1 : 1;
    const anchor = this.bone(bone);
    const target = anchor.localToWorld(new THREE.Vector3(offset[0] * s, offset[1], offset[2] * s));
    const [upper, lower, hand] = [`${side}UpperArm`, `${side}LowerArm`, `${side}Hand`].map((n) => this.bone(n));
    twoBoneIK(upper, lower, hand, target, _v.set(0, -0.6, -1).applyQuaternion(this.root.getWorldQuaternion(new THREE.Quaternion())), w);
    // hand orientation relative to the anchor, as authored in the gesture pose
    const rel = new THREE.Quaternion();
    for (const n of [`${side}Shoulder`, `${side}UpperArm`, `${side}LowerArm`, `${side}Hand`]) rel.multiply(g.pose[n] ?? Q());
    const want = anchor.getWorldQuaternion(new THREE.Quaternion()).multiply(this.conv(rel).clone());
    const cur = hand.getWorldQuaternion(new THREE.Quaternion());
    setWorldQuaternion(hand, cur.slerp(want, w));
  }

  restPose() {
    const h = this.vrm.humanoid;
    h.resetNormalizedPose();
    const t = this.time;
    const sway = noise(t * 0.25, 3) * 0.02;
    this.blendBone('leftUpperArm', Q(0, 0, -1.25 + 0.02 * Math.sin(t * 0.9)), 1);
    this.blendBone('rightUpperArm', Q(0, 0, 1.25 - 0.02 * Math.sin(t * 0.9 + 1)), 1);
    this.blendBone('leftLowerArm', Q(0, -0.25, 0), 1);
    this.blendBone('rightLowerArm', Q(0, 0.25, 0), 1);
    this.blendBone('spine', torso(0.01, sway, sway * 0.6), 1);
    this.blendBone('hips', torso(0, 0, -sway * 0.8), 1);
  }

  updateLook(dt, gLook) {
    const t = this.time;
    const headNode = this.vrm.humanoid.getRawBoneNode('head');
    headNode.getWorldPosition(_v);
    const goal = _v2;
    this.root.getWorldQuaternion(_qTmp);
    if (this.followLook) goal.copy(this.focus);
    else goal.set(0, 0, 2).applyQuaternion(_qTmp).add(_v); // straight ahead
    // gaze-perpendicular basis so sideways glances and saccades work at any heading / camera orbit
    _v3.subVectors(goal, _v);
    const dist = Math.max(0.6, _v3.length());
    _gRight.crossVectors(_UP, _v3);
    if (_gRight.lengthSq() < 1e-6) _gRight.set(1, 0, 0).applyQuaternion(_qTmp);
    else _gRight.normalize();
    _gUp.crossVectors(_v3, _gRight);
    if (_gUp.lengthSq() < 1e-6) _gUp.copy(_UP);
    else _gUp.normalize();
    // occasional glance away, like a person whose attention drifts for a moment
    if (t > this.glance.next) {
      this.glance.until = t + rand(0.5, 1.3);
      this.glance.next = t + rand(4.5, 10);
      this.glance.off.set(rand(-0.9, 0.9), rand(-0.15, 0.35), 0);
    }
    if (t < this.glance.until) {
      goal.addScaledVector(_gRight, this.glance.off.x * dist * 0.5).addScaledVector(_gUp, this.glance.off.y * dist * 0.5);
    }
    if (gLook) {
      goal.addScaledVector(_gRight, gLook.off[0] * dist * 0.6 * gLook.w).addScaledVector(_gUp, gLook.off[1] * dist * 0.6 * gLook.w);
    }
    // micro-saccades of the eyes
    if (t > this.saccade.next) {
      this.saccade.next = t + rand(0.25, 1.6);
      this.saccade.off.set(rand(-1, 1), rand(-0.6, 0.6), 0).multiplyScalar(0.028 * dist);
    }
    // head follows the eyes, slower and only part of the way; when target goes behind her, relax forward (no owl neck)
    const local = this.root.worldToLocal(_v3.copy(goal)).sub(this.root.worldToLocal(_v4.copy(_v)));
    const frontFactor = smooth((local.z + 0.35) / 0.65);
    const rawYaw = Math.atan2(local.x, Math.max(0.15, local.z)) * frontFactor;
    const rawPitch = Math.atan2(local.y, Math.max(0.2, Math.hypot(local.x, local.z))) * frontFactor;
    const yaw = THREE.MathUtils.clamp(rawYaw, -1.05, 1.05) * 0.55;
    const pitch = THREE.MathUtils.clamp(rawPitch, -0.52, 0.62) * 0.5;
    // gaze-shift blink: humans reflexively blink on large attention shifts, preventing a glassy robotic stare
    if (Math.hypot(yaw - this.head.yaw, pitch - this.head.pitch) > 0.22 && this.blink.t < 0 && t - this.blink.lastAt > 0.48) {
      this.blink.t = 0;
    }
    const k = 1 - Math.exp(-dt * 4.5);
    this.head.yaw += (yaw - this.head.yaw) * k;
    this.head.pitch += (pitch - this.head.pitch) * k;
    const nz = noise(t * 0.35, 11) * 0.02;
    this.addBone('neck', torsoQ(-this.head.pitch * 0.35, this.head.yaw * 0.4, nz));
    this.addBone('head', torsoQ(-this.head.pitch * 0.65, this.head.yaw * 0.6, this.head.yaw * -0.08 + nz));
    this.addBone('upperChest', torsoQ(0, this.head.yaw * 0.12, 0));

    // clamp eye target within a comfortable human ocular cone around her head heading so pupils never roll into sclera corners
    const headFwdYaw = this.head.yaw;
    const headFwdPitch = this.head.pitch;
    const eyeYaw = THREE.MathUtils.clamp(rawYaw - headFwdYaw, -0.34, 0.34) + headFwdYaw;
    const eyePitch = THREE.MathUtils.clamp(rawPitch - headFwdPitch, -0.24, 0.26) + headFwdPitch;
    const dEye = Math.max(0.8, dist);
    _v4.set(
      Math.sin(eyeYaw) * Math.cos(eyePitch) * dEye,
      Math.sin(eyePitch) * dEye,
      Math.cos(eyeYaw) * Math.cos(eyePitch) * dEye,
    );
    const eyeGoal = this.root.localToWorld(_v4.add(this.root.worldToLocal(_v3.copy(_v))))
      .addScaledVector(_gRight, this.saccade.off.x)
      .addScaledVector(_gUp, this.saccade.off.y);
    if (!this._eyeInit) { this.lookTarget.position.copy(eyeGoal); this._eyeInit = true; }
    this.lookTarget.position.lerp(eyeGoal, 1 - Math.exp(-dt * 18));
    this.lookTarget.updateMatrixWorld();
  }

  updateFace(dt, gFace, gestureW) {
    const em = this.vrm.expressionManager;
    if (!em) return;
    const t = this.time;
    const want = {};
    for (const k of FACE_KEYS) want[k] = (this.baseFace[k] ?? 0) * (1 - gestureW) + (gFace[k] ?? 0);
    // talking: syllable-like mouth shapes
    for (const v of VISEMES) want[v] = 0;
    if (this.talking && this.speechPose) {
      for (const name of VISEMES) want[name] = this.speechPose[name] || 0;
      for (const key of ['Smile','Grin','happy','Smirk','Warm','Focus']) want[key] *= 0.5;
    } else if (this.talking) {
      const syll = Math.max(0, Math.sin(t * 13) * 0.5 + 0.5) * (0.55 + 0.45 * noise(t * 2.2, 5));
      const pick = Math.floor((noise(t * 3.1, 9) * 0.5 + 0.5) * VISEMES.length) % VISEMES.length;
      want[VISEMES[pick]] = Math.max(0, syll) * (noise(t * 0.7, 2) > -0.55 ? 1 : 0);
      for (const k of ['Smile', 'Grin', 'happy', 'Smirk', 'Warm', 'Focus']) want[k] *= 0.42;
    }
    const k = 1 - Math.exp(-dt * 11);
    for (const [name, v] of Object.entries(want)) {
      const cur = this.face[name] ?? 0;
      const rate = VISEMES.includes(name) ? 1 - Math.exp(-dt * 26) : k;
      this.face[name] = cur + (v - cur) * rate;
      em.setValue(name, this.face[name]);
    }
    // blinking: skipped while eyes are smiling shut, and capped on half-lidded expressions so eyelids never fold through each other
    const eyesBusy = (this.face.happy ?? 0) + (this.face.Wink ?? 0) + (this.face.Warm ?? 0) > 0.42;
    const blinkCap = Math.max(0, 1 - 0.25 * (this.face.Seriously ?? 0));
    const b = this.blink;
    let blink = 0;
    if (b.t < 0 && t > b.next && !eyesBusy) b.t = 0;
    if (b.t >= 0) {
      b.t += dt;
      const close = 0.065, open = 0.115;
      blink = (b.t < close ? b.t / close : Math.max(0, 1 - (b.t - close) / open)) * blinkCap;
      if (b.t > close + open) {
        b.t = -1;
        b.lastAt = t;
        b.next = t + (!b.double && Math.random() < 0.18 ? 0.12 : rand(2.0, 5.6));
        b.double = b.next - t < 0.2;
      }
    }
    em.setValue('blink', eyesBusy ? 0 : blink);
  }
}
