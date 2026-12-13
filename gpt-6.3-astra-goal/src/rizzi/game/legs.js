// Rizzi's legs: how her feet meet the ground.
//
//  joints    every joint of the leg has an anatomical range (LIMITS). The ankle is measured against
//            the shin, not against the world: a foot can lie flat on a slope only as long as the
//            ankle can bend that far. Past the range the foot stays at its limit and stands
//              - on its uphill edge across a slope (inversion / eversion run out),
//              - on the ball with the heel in the air on a steep climb (dorsiflexion runs out),
//            and the toes bend at their own joint to stay flat on the ground (push-off, steep climbs).
//  contact   the boot sole is a rigid plate with four corners (heel / ball, inner / outer) plus the
//            hinged toe cap. After the leg is solved the plate is moved up or down until its lowest
//            corner touches the surface under it, so the foot rolls heel -> sole -> ball over the
//            real ground instead of hovering or sinking in.
//  footholds while a foot swings, the place where it will land is predicted from the gait (contact
//            phases measured from the clips at load time) and the body's motion. A landing with the
//            sole across an edge, or with the toes in a riser, is moved to the nearest spot that
//            carries the whole sole; the swing path is raised over whatever lies between.
//  turning   a foot that stands on its whole sole keeps its heading in the world while the body
//            turns over it, as far as a hip turns in comfort under load (TURN_IN / TURN_OUT, much
//            less than the joint's range); once its heel is up it yields the rest on its ball.
//            A foot in the air turns, over the whole swing, to where she will face when it lands.
//            The body's turn waits for the legs (turnRoom), not the other way round.
//  support   the pelvis is carried by the feet, in world space: its height follows the supports of
//            the feet weighted by how much each one carries, and it drops when a leg cannot reach.
import * as THREE from 'three';
import { setWorldQuaternion, twoBoneIK } from './ik.js';

const RAD = Math.PI / 180;
/** Ranges of motion, degrees (weight-bearing, generous but human). */
export const LIMITS = {
  ankle: { dorsi: 36, plantar: 52, inversion: 30, eversion: 15 },
  toes: { extension: 65, flexion: 8 },
  knee: { flexion: 150 },
  hip: { flexion: 125, extension: 28, abduction: 45, adduction: 20, internal: 35, external: 48 },
};
// corners of the rigid part of the sole in the foot's rest frame, measured from the boot mesh:
// [outwards from the ankle, forwards] in metres; the sole is one ankle height below the joint
// Riding boot. The extremities of the rounded welt, incl. the rigid toe.
export const SOLE = { heelIn:[-.031,-.054],heelOut:[.031,-.054],ballIn:[-.042,.1],ballOut:[.042,.1],
  middleIn:[-.048,.046],middleOut:[.048,.046],heel:[0,-.075],tip:[0,.162],toeIn:[-.023,.146],toeOut:[.023,.146] };
const weltKeys=Object.keys(SOLE);
const HEEL_Z = -0.075, BALL_Z = 0.1, TIP_Z = 0.162;
const SWING_IN = 8;                          // deg: how far a foot in the air may be turned in against the pelvis
// How far a hip turns under load without it showing (deg, [walking or running, turning on the spot]).
// The anatomical range above is where the joint ends; in stride nobody goes near it: a foot that
// carries her stays within a few degrees of toes-in, and what the turn needs beyond that is taken
// on the ball of the foot once the heel has left the ground.
const TURN_IN = [12, 33], TURN_OUT = [30, 46];
const SET_V = 0.07, SET_A = 6;               // setting a foot down: m/s it still has at the ground, m/s2 it is braked with on the way
const KNEE_RATE = 1250;                      // deg/s: how fast the knee of a leg in the air may bend or straighten
const TOE_LEN = 0.046, TOE_H = 0.039;       // toe cap: length beyond its joint, height of the joint above the sole

const UP = new THREE.Vector3(0, 1, 0);
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
const _bl = new THREE.Vector3(), _bf = new THREE.Vector3();
const _hq = new THREE.Quaternion(), _pf = new THREE.Vector3(), _pu = new THREE.Vector3(), _po = new THREE.Vector3(), _th = new THREE.Vector3(), _hp = new THREE.Vector3();
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
const _m = new THREE.Matrix4(), _hinge = new THREE.Vector3();
export const clamp = THREE.MathUtils.clamp;
export const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
export const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const asin = (x) => Math.asin(clamp(x, -1, 1));
const wrap = (x) => x - Math.floor(x);                    // phase into [0, 1)
const wrapRel = (x) => x - Math.round(x);                 // phase difference into [-0.5, 0.5]
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Critically damped spring, exact integration (stable for any dt). Returns [position, velocity]. */
export function spring(x, v, goal, halflife, dt) {
  const y = (4 * 0.69314718056) / (halflife + 1e-5) / 2;
  const j0 = x - goal, j1 = v + j0 * y, e = Math.exp(-y * dt);
  return [e * (j0 + j1 * dt) + goal, e * (v - j1 * y * dt)];
}

const newFoot = () => ({
  anim: new THREE.Vector3(), animQ: new THREE.Quaternion(), lift: 0, planted: false, lock: new THREE.Vector3(), off: new THREE.Vector3(), off0: new THREE.Vector3(),
  adj: new THREE.Vector3(), cand: null, spot: null, plan: null, y0: 0, dy: 0, gy: 0, gyV: 0, gc: 0, gcV: 0, init: false, back: 0, ground: 0,
  n: new THREE.Vector3(0, 1, 0), stance: 1, hitN: null, tx: 0, tz: 0, stretch: 0, heel: 0, rearm: 0, seen: false, toe: 0, toeW: 0, drop: 0, heelDrop: 0, relT: 9, kneeLast: null, air: 0, kneeAng: null, hang: 0, behind: false, lowS: 0,
  ankle: { dorsi: 0, ev: 0, clipped: 0 }, gap: 0,
  hd: null, out: 0, twist: 0, yaw0: 0, lx: 0, lz: 0, sole: null, clr: 1,       // heading of the foot in the world, how far the hip has turned it from where the animation points it
});

export class Legs {
  constructor(ch) {
    this.ch = ch;
    this.feet = { left: newFoot(), right: newFoot() };
    this.supY = 0; this.supV = 0; this.supInit = false;      // height of the support under the pelvis (world)
    this.tilt = 0;                                           // forward tilt of the pelvis that keeps the hips within their extension
    this.bodyY = 0; this.fallV = 0;                          // where the pelvis support was last frame, how fast it was sinking
    this.tables = {};
  }

  /** Shift all world-space foot/pelvis anchors with a moving platform so planted feet have 0 slip. */
  shiftSupport(dx, dy, dz) {
    if (this.rootInit) { this.rootX += dx; this.rootZ += dz; }
    if (this.supInit) { this.supY += dy; this.bodyY += dy; }
    for (const f of Object.values(this.feet)) {
      if (f.planted) { f.lock.x += dx; f.lock.z += dz; }
      if (f.init) { f.gy += dy; f.gc += dy; f.y0 += dy; f.ground += dy; }
      if (f.sole !== null) f.sole += dy;
    }
  }

  /** Forget everything about the ground (teleport, leaving it). */
  reset() {
    this.supInit = false;
    this.tilt = 0;
    for (const f of Object.values(this.feet)) {
      f.planted = false; f.seen = f.init = false; f.off.set(0, 0, 0); f.adj.set(0, 0, 0); f.cand = f.plan = f.spot = null;
      f.dy = f.back = f.heel = f.toe = f.toeW = 0; f.relT = 9; f.kneeLast = null; f.hd = null; f.twist = 0; f.sole = null; f.clr = 1; f.fall = 1;
    }
  }

  // ---------------------------------------------------------------- gait tables
  /**
   * Plays every gait clip once (at load) and records where the feet are through the cycle:
   * when each foot strikes and leaves the ground and where it lands relative to the body,
   * plus how far the actor's trunk leans forward on average.
   */
  sampleGaits() {
    const ch = this.ch, A = ch.avatar, C = ch.clips;
    const N = 48;
    const inv = new THREE.Matrix4();
    const local = (name) => new THREE.Vector3().setFromMatrixPosition(A.bone(name).matrixWorld).applyMatrix4(inv);
    for (const g of ch.gaits) {
      const pos = { left: [], right: [] };
      let trunk = 0, hipsY = 0;
      for (let i = 0; i < N; i++) {
        for (const m of A.mixed) { m.node.quaternion.copy(m.q); m.node.position.copy(m.p); }
        for (const n of Object.keys(C)) C[n].action.setEffectiveWeight(n === g.name ? 1 : 0);
        g.action.time = wrap(i / N + g.strikeL) * (g.duration - 1e-4);
        A.mixer.update(0);
        for (const m of A.mixed) { m.q.copy(m.node.quaternion); m.p.copy(m.node.position); }
        A.root.updateMatrixWorld(true);
        inv.copy(A.root.matrixWorld).invert();
        for (const side of ['left', 'right']) pos[side].push(local(`${side}Foot`));
        const tr = local('neck').sub(local('hips'));
        trunk += Math.atan2(tr.z, tr.y) / N;
        hipsY += A.bone('hips').position.y / N;
      }
      const tab = { trunk, hipsY };
      for (const side of ['left', 'right']) {
        const p = pos[side];
        // a foot is on the ground while it is low and stands still in the world (it moves back at ground speed)
        const on = p.map((a, i) => {
          const b = p[(i + 1) % N], c = p[(i + N - 1) % N];
          const k = N / (2 * g.duration);
          const speed = Math.hypot((b.x - c.x) * k, (b.z - c.z) * k + g.v);
          return a.y - ch.ankleH < 0.05 && speed < 0.4 * g.v + 0.25;
        });
        let best = { len: 0, start: side === 'left' ? 0 : N / 2 };
        for (let i = 0; i < N; i++) {
          if (!on[i] || on[(i + N - 1) % N]) continue;
          let len = 0;
          while (len < N && on[(i + len) % N]) len++;
          if (len > best.len) best = { len, start: i };
        }
        // hand-keyed cycles do not pass that test (their feet do not keep to the ground speed): there the
        // foot counts as down while it is low, and it will be held on the ground by this table
        if (best.len < N * 0.12) {
          tab.keyed = true;
          best = { len: 0, start: side === 'left' ? 0 : N / 2 };
          for (let i = 0; i < N; i++) {
            const low = (j) => p[j % N].y - ch.ankleH < 0.075;
            if (!low(i) || low(i + N - 1)) continue;
            let len = 0;
            while (len < N && low(i + len)) len++;
            if (len > best.len) best = { len, start: i };
          }
          if (!best.len) best.len = Math.round(N * 0.3);
        }
        const s = p[best.start];
        tab[side] = { strike: best.start / N, off: wrap((best.start + best.len) / N), x: s.x, z: s.z };
      }
      this.tables[g.name] = tab;
    }
    for (const n of Object.keys(C)) C[n].action.setEffectiveWeight(0);
  }

  /** The gait table of the current blend, or null when she is not walking. */
  blend() {
    const ch = this.ch;
    let sum = 0;
    for (const g of ch.gaits) sum += ch.weights[g.name];
    if (sum < 0.2) return null;
    const out = { trunk: 0, share: Math.min(1, sum), keyed: 0 };
    for (const [side, nominal] of [['left', 0], ['right', 0.5]]) {
      const o = (out[side] = { strike: 0, off: 0, x: 0, z: 0 });
      for (const g of ch.gaits) {
        const k = ch.weights[g.name] / sum, t = this.tables[g.name][side];
        o.strike += k * wrapRel(t.strike - nominal); o.off += k * wrapRel(t.off - nominal - 0.6);
        o.x += k * t.x; o.z += k * t.z;
      }
      o.strike = wrap(o.strike + nominal); o.off = wrap(o.off + nominal + 0.6);
    }
    for (const g of ch.gaits) {
      out.trunk += (ch.weights[g.name] / sum) * this.tables[g.name].trunk;
      if (this.tables[g.name].keyed) out.keyed += ch.weights[g.name] / sum;
    }
    return out;
  }

  /**
   * Hand-keyed run cycles bounce twice as high as a runner does (and drop faster than the legs can
   * take up). Returns how much of the hips' height above the cycle's mean is to be taken out (metres).
   */
  bounceCut(hipsY) {
    const ch = this.ch;
    let cut = 0;
    for (const g of ch.gaits) { const t = this.tables[g.name]; if (t?.keyed) cut += Math.max(0, ch.weights[g.name]) * 0.5 * (hipsY - t.hipsY); }
    return cut;
  }

  /** Mean forward lean of the trunk in the current blend of clips (radians). */
  trunkLean() {
    const ch = this.ch;
    let lean = 0;
    for (const g of ch.gaits) lean += Math.max(0, ch.weights[g.name]) * (this.tables[g.name]?.trunk ?? 0);
    return lean;
  }

  /**
   * How far the pelvis can still turn (radians, `dir` +1 = to her left) before the hip of a foot on
   * the ground is at the end of its rotation. Infinity when no foot is on the ground.
   */
  turnRoom(dir) {
    const ch = this.ch, C = this.comfort();
    let room = Infinity;
    for (const [side, sgn] of [['left', 1], ['right', -1]]) {
      const f = this.feet[side];
      if (!f.planted || f.hd === null) continue;
      const rel = wrapPi(f.hd - ch.yaw) * sgn;                    // toes out
      // (a foot that is up on its ball does not hold the pelvis: it goes round with it)
      room = Math.min(room, Math.max(0, sgn * dir > 0 ? rel + C.in : C.out - rel) + 1.5 * this.onBall(f));
    }
    return room;
  }

  /** The rotation a hip is asked for under load, radians: less in stride than turning on the spot. */
  comfort() {
    const stand = 1 - smoothstep(0.15, 0.8, this.ch.spd);
    return { in: (TURN_IN[0] + (TURN_IN[1] - TURN_IN[0]) * stand) * RAD, out: (TURN_OUT[0] + (TURN_OUT[1] - TURN_OUT[0]) * stand) * RAD };
  }

  /** 0..1: the heel of a supporting foot has come up (the end of its stance); it can turn on its ball. */
  onBall(f) { return f.planted ? smoothstep(0.015, 0.04, f.lift) : 0; }

  /**
   * A foot that was left turned far in or out against the pelvis when she stopped (the end of a turn)
   * is not how anybody stands: returns the side of the foot that should be put straight, or null.
   */
  restless() {
    const ch = this.ch;
    let worst = null, most = 0;
    for (const [side, sgn] of [['left', 1], ['right', -1]]) {
      const f = this.feet[side];
      if (!f.planted || f.hd === null) continue;
      const rel = wrapPi(f.hd - ch.yaw) * sgn;                    // toes out
      const over = Math.max(-5 * RAD - rel, rel - 35 * RAD);
      if (over > most) { most = over; worst = side; }
    }
    return worst;
  }

  // ---------------------------------------------------------------- footholds
  /**
   * Can the whole sole stand at (x, z) pointing along (hx, hz)? Returns the support or null.
   * `slack`: extra distance to keep from edges and risers (a planned landing never hits its spot exactly).
   */
  foothold(x, z, hx, hz, sgn, rootY, tall, slack = 0) {
    const ch = this.ch;
    const a = ch.groundAt(x, rootY, z, tall + 0.1);
    if (!a || a.n.y < 0.62) return null;
    const ny = Math.max(a.n.y, 0.3);
    const over = (dx, dz) => {            // how far the surface at an offset is above the plane the ankle stands on
      const h = ch.groundAt(x + dx, rootY, z + dz, tall + 0.1);
      return h ? h.point.y - (a.point.y - (a.n.x * dx + a.n.z * dz) / ny) : -1;
    };
    const ball = over(hx * BALL_Z, hz * BALL_Z);
    if (Math.abs(ball) > 0.035) return null;                                   // the ball is on another surface
    if (over(hx * -(0.03 + slack), hz * -(0.03 + slack)) < -0.035) return null; // the ankle is right on an edge
    if (over(hx * (TIP_Z + slack), hz * (TIP_Z + slack)) > 0.03) return null;  // toes in a riser
    if (over(hx * HEEL_Z, hz * HEEL_Z) > 0.03) return null;                    // heel on a higher edge
    const lx = hz * sgn, lz = -hx * sgn;                                        // outwards
    if (over(hx * BALL_Z + lx * 0.04, hz * BALL_Z + lz * 0.04) > 0.03) return null;
    if (over(hx * BALL_Z - lx * 0.034, hz * BALL_Z - lz * 0.034) > 0.03) return null;
    if (over(hx * HEEL_Z + lx * 0.02, hz * HEEL_Z + lz * 0.02) > 0.03) return null;   // nor a heel corner under something
    if (over(hx * HEEL_Z - lx * 0.022, hz * HEEL_Z - lz * 0.022) > 0.03) return null;
    return a;
  }

  /**
   * Where the swinging foot is going to land, and how far that spot has to be moved to be a
   * foothold. Returns { ax, az: correction, b: how much of it applies now, u: swing progress,
   * x, z, y: landing point } or null when the gait says the foot is not swinging.
   */
  plan(side, f, tab, dir, tall, halfWidth) {
    const ch = this.ch, t = tab[side];
    const sgn = side === 'left' ? 1 : -1;
    const dphi = wrap(t.strike - ch.phase), swingLen = wrap(t.strike - t.off);
    const late = dphi > 0.85;                                 // the strike is due, the foot is coming down right now
    if (swingLen < 0.05 || (dphi > swingLen + 0.04 && !late)) return null;
    const u = late ? 1 : clamp(1 - dphi / swingLen, 0, 1);
    let x, z;
    if (late) { x = f.anim.x + f.off.x; z = f.anim.z + f.off.z; }
    else {
      const root = ch.predictRoot(dphi * ch.cycleTime);
      const sy = Math.sin(root.yaw), cy = Math.cos(root.yaw);
      const sx = sgn * Math.max(sgn * t.x, halfWidth), sz = t.z * ch.strideK;
      x = root.x + cy * sx + sy * sz; z = root.z - sy * sx + cy * sz;
    }
    const rootY = ch.avatar.root.position.y;
    let ax = 0, az = 0;
    const step = ch.state === 'step' ? ch.stepS : null;
    if (step) {
      // stepping onto a ledge: both feet go on top of it, clear of the edge
      const along = (x - step.start.x) * step.dir.x + (z - step.start.z) * step.dir.z;
      const need = step.edgeDist + 0.11;
      if (along < need) { ax = step.dir.x * (need - along); az = step.dir.z * (need - along); }
    } else {
      const hx = dir.x, hz = dir.z;
      const lx = hz * sgn, lz = -hx * sgn;
      // (the sole is tested the way the foot will point, toes out and all - not the way she is going)
      const fx = f.fwd ? f.fwd.x : hx, fz = f.fwd ? f.fwd.z : hz;
      const at = (c) => this.foothold(x + hx * c[0] + lx * c[1], z + hz * c[0] + lz * c[1], fx, fz, sgn, rootY, tall, 0.025);
      // the earlier choice is kept while it holds. Late in the swing only corrections the foot can still
      // make are considered, and if there is none it stays with what it had
      // (going up, the next tread is a better place than the one she is leaving)
      let pick = f.cand && at(f.cand) ? f.cand : null;
      if (!pick) {
        const list = ch.grade > 0.2 ? CANDIDATES_UP : CANDIDATES;
        const reach = 0.04 + 0.9 * (late ? 0 : dphi * ch.cycleTime);
        const from = f.cand ?? [0, 0];
        for (const c of list) { if (Math.hypot(c[0] - from[0], c[1] - from[1]) <= reach && at(c)) { pick = c; break; } }
        if (!pick) pick = f.cand;
      }
      f.cand = pick;
      if (pick) { ax = hx * pick[0] + lx * pick[1]; az = hz * pick[0] + lz * pick[1]; }
    }
    x += ax; z += az;
    const g = ch.groundAt(x, rootY, z, tall + 0.1);
    return { ax, az, b: smoothstep(0.1, 0.8, u), u, x, z, y: g ? g.point.y : null };
  }

  // ---------------------------------------------------------------- ankle
  /**
   * Mocap ankles are noisy: toes turned in, soles rolled sideways, toes pointing into the floor.
   * Rebuild the foot orientation from heading / pitch / roll with anatomical limits; the closer
   * the foot is to the ground, the flatter it is asked to be.
   */
  cleanAnkle(f, side, sgn, fwdB, leftB, tab) {
    const ch = this.ch, s = ch.v0sign, dt = this.dt;
    const fw = v1.set(0, 0, s).applyQuaternion(f.animQ);
    const up = v2.set(0, 1, 0).applyQuaternion(f.animQ);
    const k = f.stance;
    const h = Math.hypot(fw.x, fw.z);
    // heading relative to the body, + = toes out
    let yaw = h > 0.35 ? Math.atan2((fw.x * leftB.x + fw.z * leftB.z) * sgn, fw.x * fwdB.x + fw.z * fwdB.z) : f.yaw ?? 0.1;
    yaw = clamp(yaw,.037,.213);
    f.yaw = yaw;
    let pitch = Math.asin(clamp(fw.y, -1, 1));                 // + = toes up
    pitch = clamp(pitch * (1 - 0.4 * k), -0.3 - (1 - k) * 1.2, 0.5);
    // (the sideways roll of the sole is read against the heading the animation gives the foot)
    const headA = v3.copy(fwdB).multiplyScalar(Math.cos(yaw)).addScaledVector(leftB, sgn * Math.sin(yaw));
    let roll = Math.asin(clamp(up.dot(_bl.crossVectors(UP, headA)), -1, 1)) * (1 - (0.55 + 0.45 * k));
    roll = clamp(roll, -0.2, 0.2);

    if (ch.contour||ch.run) {
      const r = ch.contour||ch.run;
      pitch += (r[side].pitch - pitch) * r.weight;
      yaw += (.082 - yaw) * r.weight;
      roll *= 1 - r.weight;
    }
    // --- where the foot points, in the world. A foot on the ground does not turn with the body: it
    //     stays as it was put down and the pelvis turns over it, as far as the hip joint rotates. Past
    //     that the foot has to pivot. A foot in the air turns to where she will be facing when it lands,
    //     and a little further into the turn, so that the hip is in the middle of its range at mid-stance
    const H = LIMITS.hip, C = this.comfort();
    // (how far the animation itself turns the foot out is noisy in the captured cycles: it is followed
    //  smoothly, and not at all while the foot stands)
    if (f.hd === null) { f.out = yaw; f.hd = ch.yaw + sgn * yaw; }
    if (!f.planted) f.out += (yaw - f.out) * damp(8, dt);
    const natural = ch.yaw + sgn * f.out;
    if (!f.planted) {
      let tLand = 0, tMid = 0;
      if (tab) {
        const t = tab[side], dphi = wrap(t.strike - ch.phase), swing = wrap(t.strike - t.off);
        if (dphi <= swing + 0.04) tLand = dphi * ch.cycleTime;
        tMid = wrap(t.off - t.strike) * ch.cycleTime * 0.45;
      }
      // (a foot is set down softly: it is still on its way down for a moment after the captured one has landed)
      tLand = Math.max(tLand, f.air / 0.22);
      const yawLand = ch.predictYaw(tLand);
      // (turned out it may lead a long way - the open step into a turn; turned in only a little, or the
      //  knee of the swinging leg would cross the supporting one)
      const open = C.out - 4 * RAD;
      const rel = clamp(wrapPi(ch.predictYaw(tLand + tMid) - yawLand) * sgn + f.out, -SWING_IN * RAD, open);
      const goal = ch.yaw + sgn * clamp(wrapPi(yawLand + sgn * rel - ch.yaw) * sgn, -SWING_IN * RAD, open);
      // (it turns while it is off the ground, not while its sole is still on it, and it takes the whole
      //  swing to come round: a leg that is flicked to its new heading at lift-off throws the knee out)
      const free = smoothstep(0.004, 0.03, Math.max(f.lift, f.air));
      const tau = tLand > 0 ? clamp(tLand * 0.45, 0.05, 0.16) : 0.1;
      const fast = 5 + 3 * (1 - smoothstep(0.15, 0.8, ch.spd));          // (stepping round on the spot the feet turn further per step)
      f.hd += clamp(wrapPi(goal - f.hd) * (1 - Math.exp(-dt / tau)), -fast * dt, fast * dt) * free;
    }
    {
      let rel = wrapPi(f.hd - ch.yaw) * sgn;
      // a supporting foot whose heel is up yields where the hip is asked for more than it turns in
      // comfort: it goes round on its ball with the pelvis
      const ball = this.onBall(f);
      if (ball > 0) { const lim = clamp(rel, -C.in, C.out); rel += clamp((lim - rel) * damp(22 * ball, dt), -5 * dt, 5 * dt); }
      const hd = ch.yaw + sgn * clamp(rel, -H.internal * RAD, H.external * RAD);
      // (a foot that turns on the ground does it on its ball: the heel swings round, the ball stays)
      if (f.planted && Math.abs(wrapPi(hd - f.hd)) > 1e-5) {
        f.lock.x += (Math.sin(f.hd) - Math.sin(hd)) * BALL_Z; f.lock.z += (Math.cos(f.hd) - Math.cos(hd)) * BALL_Z;
      }
      f.hd = hd;
    }
    f.twist = wrapPi(f.hd - natural);
    const head = v3.set(Math.sin(f.hd), 0, Math.cos(f.hd));
    const side0 = new THREE.Vector3().crossVectors(UP, head);  // to her left
    const fwd = head.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(UP, Math.sin(pitch));
    const up0 = new THREE.Vector3().crossVectors(fwd, side0).normalize();
    const left0 = new THREE.Vector3().crossVectors(up0, fwd);
    const upN = up0.multiplyScalar(Math.cos(roll)).addScaledVector(left0, Math.sin(roll));
    const leftN = new THREE.Vector3().crossVectors(upN, fwd).normalize();
    this.basisQ(leftN, upN, fwd, f.animQ);
    f.fwd = (f.fwd ?? new THREE.Vector3()).copy(head);
  }

  basisQ(left, up, fwd, out) {
    const s = this.ch.v0sign;
    return out.setFromRotationMatrix(_m.makeBasis(_bl.copy(left).multiplyScalar(s), up, _bf.copy(fwd).multiplyScalar(s)));
  }

  /**
   * The ankle joint: the foot's orientation is limited against the shin (`shin` points from the knee
   * to the ankle). Returns the closest orientation the joint can reach; f.ankle gets the angles.
   */
  clampAnkle(q, shin, sgn, f, out) {
    const s = this.ch.v0sign, L = LIMITS.ankle;
    const upN = new THREE.Vector3().copy(shin).negate();
    const fwd = new THREE.Vector3(), left = new THREE.Vector3();
    out.copy(q);
    f.ankle.rollOver = f.ankle.dorsiOver = 0;
    for (let i = 0; i < 3; i++) {
      fwd.set(0, 0, s).applyQuaternion(out); left.set(s, 0, 0).applyQuaternion(out);
      const roll = asin(left.dot(upN));                         // + = her left edge of the foot towards the shin
      const dorsi = asin(fwd.dot(upN) / Math.max(Math.cos(roll), 0.2));   // + = toes towards the shin
      // eversion = the outer edge comes up: + roll for the left foot, - roll for the right one
      const rollC = sgn > 0 ? clamp(roll, -L.inversion * RAD, L.eversion * RAD) : clamp(roll, -L.eversion * RAD, L.inversion * RAD);
      const dorsiC = clamp(dorsi, -L.plantar * RAD, L.dorsi * RAD);
      f.ankle.dorsi = dorsiC; f.ankle.ev = sgn * rollC;
      if (i === 0) { f.ankle.rollOver = roll - rollC; f.ankle.dorsiOver = dorsi - dorsiC; }
      if (Math.abs(roll - rollC) < 1e-4 && Math.abs(dorsi - dorsiC) < 1e-4) break;
      // turn the foot back about its own axes, so that it keeps pointing where it pointed
      out.premultiply(q1.setFromAxisAngle(left, dorsi - dorsiC));
      fwd.set(0, 0, s).applyQuaternion(out);
      out.premultiply(q1.setFromAxisAngle(fwd, rollC - roll));
    }
    return out;
  }

  // ---------------------------------------------------------------- frame
  /** Plant the feet on the real surface under them. */
  update(dt, w) {
    const ch = this.ch, A = ch.avatar;
    this.dt = dt;
    const rootY = A.root.position.y;
    const fwdB = new THREE.Vector3(Math.sin(ch.yaw), 0, Math.cos(ch.yaw));           // body forward
    const leftB = new THREE.Vector3(fwdB.z, 0, -fwdB.x);                             // body left
    const stepping = ch.state === 'step';                     // (the legs keep working while the body waits for the foot)
    const moving = ch.speed > 0.3 || stepping;
    const dir = stepping ? ch.stepS.dir.clone() : moving ? new THREE.Vector3(ch.vel.x, 0, ch.vel.z).normalize() : fwdB.clone();
    const hips = A.bone('hips');
    // feet keep at least this far from the midline (narrowed smoothly when balancing on a narrow beam)
    // Give the boots room both at rest and as they pass one another.
    const jog=smoothstep(.26,3.3,ch.speed);
    const pivot=smoothstep(.56,2.6,Math.abs(ch.yawRate))*(1-jog);
    const halfWidth=(.108-.026*jog+.014*Math.abs(ch.bankGrade||0)+.019*(ch.fighting||0)+.041*pivot)*(1-.28*(ch.beamW||0));
    const tall = stepping ? 0.85 : 0.55;                       // how high a surface a foot may go for
    const tab = moving ? this.blend() : null;
    const gait = tab ?? this.blend() ?? this.tables[ch.gaits[0].name];        // timing of the steps, also when she steps on the spot
    const run = ch.contour||ch.run;
    if (run && tab) {
      for (const side of ['left', 'right']) {
        const t = tab[side], strike = run.strike + (side === 'left' ? 0 : 0.5);
        t.strike = wrap(t.strike + wrapRel(strike - t.strike) * run.weight);
        t.off = wrap(t.off + wrapRel(strike + run.duration - t.off) * run.weight);
        t.z += (run.front - t.z) * run.weight;
        t.x += ((side === 'left' ? halfWidth : -halfWidth) - t.x) * run.weight;
      }
    }
    // how the root itself moved (the feet are judged in its frame, so that turning does not count as sliding)
    const rp = A.root.position;
    const rvx = this.rootInit ? (rp.x - this.rootX) / dt : 0, rvz = this.rootInit ? (rp.z - this.rootZ) / dt : 0;
    this.rootX = rp.x; this.rootZ = rp.z; this.rootInit = true;
    ch.debug.feet.length = 0;

    for (const side of ['left', 'right']) {
      const f = this.feet[side];
      const foot = A.bone(`${side}Foot`);
      f.landed = false;
      const px = f.anim.x, pz = f.anim.z;
      f.anim.setFromMatrixPosition(foot.matrixWorld);
      // a foot handed over by a scripted move (the end of a climb) stands where it was put
      if (f.adopt) {
        const a = f.adopt, sg = side === 'left' ? 1 : -1;
        f.adopt = null;
        f.planted = true; f.landed = false; f.byTable = false; f.rearm = 0; f.since = 0; f.yaw0 = ch.yaw;
        f.lock.set(a.x, 0, a.z); f.off.set(a.x - f.anim.x, 0, a.z - f.anim.z); f.off0 = (f.off0 ?? new THREE.Vector3()).copy(f.off);
        f.hd = a.hd; f.out = clamp(wrapPi(a.hd - ch.yaw) * sg, 0, 0.4);
      }
      if (ch.strideK < 0.999) {                             // shorter steps: pull the foot towards the body along the path
        const a = (f.anim.x - A.root.position.x) * dir.x + (f.anim.z - A.root.position.z) * dir.z;
        f.anim.x -= dir.x * a * (1 - ch.strideK); f.anim.z -= dir.z * a * (1 - ch.strideK);
      }
      const sgn = side === 'left' ? 1 : -1;
      if (run) {
        const step = run[side];
        const goal = v1.copy(rp).addScaledVector(fwdB, step.z).addScaledVector(leftB,step.x??(sgn*halfWidth));
        goal.y += ch.ankleH + step.lift;
        f.anim.lerp(goal, run.weight);
      }
      const lat = ((f.anim.x - A.root.position.x) * leftB.x + (f.anim.z - A.root.position.z) * leftB.z) * sgn;
      const spread=ch.contour?Math.min(.079,halfWidth):halfWidth;
      if(lat<spread){f.anim.x+=leftB.x*sgn*(spread-lat);f.anim.z+=leftB.z*sgn*(spread-lat);}
      f.lift = Math.max(0, f.anim.y - rootY - ch.ankleH);
      f.stance = 1 - smoothstep(0.02, 0.1, f.lift);
      // how high the foot is actually carried. The captured walker lifts her feet high (18 cm) and brings
      // them down at 1 m/s right to the floor, which reads as stamping: at a walk the top of the lift is
      // halved, and the foot is set down the slower the nearer it is to the ground (it lands at ~0.1 m/s)
      {
        const walking = 1 - smoothstep(1.6, 2.6, ch.speed);
        let air = f.lift;
        if (air > 0.07) air = 0.07 + (air - 0.07) * (1 - 0.5 * walking);
        if (f.seen && air < f.air) air = Math.max(air, f.air - (0.07 + 5.5 * f.air) * (1 + 4 * (1 - walking)) * dt);
        f.air = run ? air + (f.lift - air) * run.weight : air;
      }
      foot.getWorldQuaternion(f.animQ);
      this.cleanAnkle(f, side, sgn, fwdB, leftB, gait);
      // toes pointing down hang below the level of the ankle's sole: that much more room they need
      const pitchY = v1.set(0, 0, ch.v0sign).applyQuaternion(f.animQ).y;
      f.drop = Math.max(0, -pitchY) * TIP_Z * (1 - f.stance);
      f.heelDrop = Math.max(0, pitchY) * -HEEL_Z;              // (and with the toes up, the heel hangs below it)
      // how fast the animation moves this foot over the ground (a supporting foot stands still in the world)
      // (measured in her own frame plus the way she travels: a foot under a turning body is not sliding)
      const lx = (f.anim.x - rp.x) * leftB.x + (f.anim.z - rp.z) * leftB.z, lz = (f.anim.x - rp.x) * fwdB.x + (f.anim.z - rp.z) * fwdB.z;
      const slip = f.seen && dt > 0 ? Math.hypot((leftB.x * (lx - f.lx) + fwdB.x * (lz - f.lz)) / dt + rvx, (leftB.z * (lx - f.lx) + fwdB.z * (lz - f.lz)) / dt + rvz) : 0;
      f.lx = lx; f.lz = lz;
      f.seen = true;

      // --- where the foot goes: the animated spot, or the spot it is locked to while it supports her
      if (f.planted) f.off.set(f.lock.x - f.anim.x, 0, f.lock.z - f.anim.z);
      else f.off.multiplyScalar(Math.exp(-dt / 0.07));
      // a swinging foot is steered to a spot that can carry it
      f.plan = !f.planted && tab && !this.noPlan && !ch.contour ? this.plan(side, f, tab, dir, tall, halfWidth) : null;
      const k = damp(16, dt);
      f.adj.x += ((f.plan ? f.plan.ax * f.plan.b : 0) - f.adj.x) * k; f.adj.z += ((f.plan ? f.plan.az * f.plan.b : 0) - f.adj.z) * k;
      let tx=f.anim.x+f.off.x+f.adj.x,tz=f.anim.z+f.off.z+f.adj.z;
      if(ch.contour&&ch.contour.weight>.72&&!f.planted) {
        tx=f.anim.x;tz=f.anim.z;
      }
      f.relT = f.planted ? 0 : f.relT + dt;
      if (!f.planted && moving && !ch.contour && f.relT < 0.3) {
        // a foot leaves the ground forwards: for a moment after lift-off it may not be behind where it stood
        const b = clamp((f.lock.x - tx) * dir.x + (f.lock.z - tz) * dir.z, 0, 0.12) * (1 - smoothstep(0.12, 0.3, f.relT));
        tx += dir.x * b; tz += dir.z * b;
      }
      if (!f.planted) {
        // a foot may not pass through a riser or a kerb: it is held back until its sole is above the
        // step (it climbs first, then moves forward), and it is set down clear of the next riser
        let back = 0, freeze = false;
        if (moving && f.init && Math.abs(ch.grade)<.148) {
          // (looked at from well above: a wall holds a foot back as a step does - feet do not go into walls either)
          const g1 = (d) => ch.groundAt(tx + dir.x * d, rootY, tz + dir.z * d, 1.25)?.point.y ?? null;
          // highest surface under the front half of the sole (ball and toes) when the ankle is at offset d
          // (the sole is as wide as it is: an edge may run obliquely to her path)
          const gs = (d, o) => ch.groundAt(tx + dir.x * d + dir.z * sgn * o, rootY, tz + dir.z * d - dir.x * sgn * o, 1.25)?.point.y ?? null;
          const g = (d) => { let m = null; for (const y of [g1(d), g1(d - 0.1), gs(d - 0.105, 0.037), gs(d - 0.105, -0.031)]) if (y !== null && (m === null || y > m)) m = y; return m; };
          const h0 = ch.groundAt(tx, rootY, tz, tall + 0.1), gt = g(0.2);
          const g0 = h0 ? h0.point.y : null;
          const sole = Math.max(f.gy + f.air, f.gc) - f.drop;         // where the front of the sole is right now
          // rise that the slope under the foot explains is fine; only a step in front of the toes counts
          const slope = h0 ? (-(h0.n.x * dir.x + h0.n.z * dir.z) / Math.max(h0.n.y, 0.3)) * 0.2 : 0;
          if (g0 !== null && gt !== null && gt - g0 - Math.max(slope, 0) > 0.06 && gt > sole + 0.015) {
            back = 0.2;
            for (const bk of [0.04, 0.08, 0.12, 0.16]) { const a1 = g(0.2 - bk); if (a1 !== null && a1 <= sole + 0.015) { back = bk; break; } }
          }
          // the corners of the ball of the foot exactly where they are and are about to be: the corner of a
          // slab can lie between the samples above. While one of them would go under it, the foot waits
          if (f.fwd && g0 !== null) {
            for (const o of [0.037, -0.031]) for (const d of [0, 0.05]) {
              const y = ch.groundAt(tx + f.fwd.x * BALL_Z + f.fwd.z * sgn * o + dir.x * d, rootY, tz + f.fwd.z * BALL_Z - f.fwd.x * sgn * o + dir.z * d, 1.25)?.point.y ?? null;
              if (y !== null && y - g0 > 0.06 && y > sole + 0.015) freeze = true;
            }
            for (const d of [0, 0.05]) {                       // ... and the tip of the toes
              const y = ch.groundAt(tx + f.fwd.x * TIP_Z + dir.x * d, rootY, tz + f.fwd.z * TIP_Z + dir.z * d, 1.25)?.point.y ?? null;
              if (y !== null && y - g0 > 0.06 && y > sole + 0.015) freeze = true;
            }
          }
        }
        // (held back by no more than it was about to advance - a foot is stopped, never pulled backwards -
        //  and let go at a speed a leg can follow)
        const adv = Math.max(0, (f.anim.x - px) * dir.x + (f.anim.z - pz) * dir.z) + 0.004;
        f.back = back > f.back || freeze ? Math.min(Math.max(back, freeze ? 0.2 : 0), f.back + adv) : Math.max(back, f.back - 1.8 * dt);
        tx -= dir.x * f.back; tz -= dir.z * f.back;
      }
      // --- foot lock: once the foot has landed it stays on that spot until it lifts off
      // (how far the animation has moved the foot away since it was put down - the shift it was put down with does not count)
      if(ch.stance?.strength>.002){
        const {strength,advance,side:extra}=ch.stance;
        const left=sgn===1;
        const focus=left?-.168-advance*.74:.173+advance*.88;
        const lane=sgn*(.162+extra);
        const aimX=rp.x+fwdB.x*focus+leftB.x*lane;
        const aimZ=rp.z+fwdB.z*focus+leftB.z*lane;
        tx+=(aimX-tx)*strength; tz+=(aimZ-tz)*strength;
        const lift=left?ch.stance.trail:ch.stance.lead;
        f.air+=(lift-f.air)*strength;
        f.lift+=(lift-f.lift)*strength;
        f.stance=1-smoothstep(.008,.068,f.lift);
        if(f.planted&&strength>.78)f.lock.set(tx,0,tz);
      }
      const distanceFromCentre=((tx-rp.x)*leftB.x+(tz-rp.z)*leftB.z)*sgn;
      const limit=ch.contour ? .074 : halfWidth*.86;
      if(distanceFromCentre<limit){
        tx+=(limit-distanceFromCentre)*leftB.x*sgn;
        tz+=(limit-distanceFromCentre)*leftB.z*sgn;
      }
      const drift = Math.hypot(f.lock.x - f.anim.x - f.off0.x, f.lock.z - f.anim.z - f.off0.z);
      // (after a release the foot has to swing, or wait a moment, before it may lock again)
      f.rearm = f.lift > 0.035 ? 0 : Math.max(0, f.rearm - dt);
      f.since = (f.since ?? 0) + dt;
      // (a foot that is still held back on its way up to a planned foothold has not arrived yet)
      // (with shortened steps the animated foot of a standing leg still creeps forward: that is not sliding)
      // (nor has one that is still short of the higher surface it is going to stand on: put down there, at
      //  the foot of it, its toes would be inside the step)
      //  (or where there is no floor under it at all: the side of a slab)
      const short = f.plan && f.plan.y !== null && !f.planted && Math.hypot(f.plan.x - tx, f.plan.z - tz) < 0.3;
      const below = short ? ch.groundAt(tx, rootY, tz, tall + 0.1) : null;
      const arriving = f.plan && f.plan.y !== null && ((f.back > 0.03 && f.plan.y > f.gy + 0.03) || (short && (!below || f.plan.y > below.point.y + 0.06)));
      // where the clip itself does not hold the foot still (keyed cycles), the gait table says when it is down
      // Lock the ankle only on the flat part of stance. As the heel
      // rises the ankle moves forward around the stationary ball.
      const timed = run && run.weight > 0.8;
      const byTable = timed ? run[side].flat : tab && tab.keyed > 0.3 && wrap(ch.phase - tab[side].strike) < wrap(tab[side].off - tab[side].strike);
      if (f.planted && f.byTable && !byTable) { f.planted = false; f.rearm = 0.3; f.y0 = f.gy; }
      if (!f.planted && f.rearm <= 0 && !arriving && (byTable ? f.lift < 0.09 : !timed && f.lift < 0.025 && slip < Math.max(0.25, 0.3 * ch.speed) + (1 - ch.strideK) * ch.speed)) {
        f.planted = true; f.landed = true; f.since = 0; f.byTable = !!byTable; f.yaw0 = ch.yaw; f.lock.set(tx, 0, tz); f.off.set(tx - f.anim.x, 0, tz - f.anim.z); f.off0.copy(f.off); f.adj.set(0, 0, 0); f.back = 0; f.candLast = f.cand; f.cand = f.spot = null;
      } else if (f.planted && (f.lift > (f.byTable ? 0.12 : 0.05) || drift > (stepping || f.byTable ? 0.5 : 0.13 + Math.min(0.2, 0.3 * Math.abs(wrapPi(ch.yaw - f.yaw0)))) || f.stretch > 0.25)) { f.planted = false; f.rearm = f.byTable ? 0.12 : 0.3; f.y0 = f.gy; }       // (a leg that is merely too short lets the foot hang, see legIK)

      // --- the surface under the foot, and ahead of a swinging foot (it has to clear what is coming)
      const lo = rootY - 0.55, hi = rootY + tall;
      const hit = ch.groundAt(tx, rootY, tz, tall + 0.1);
      const under = hit ? clamp(hit.point.y, lo, hi) : rootY;
      if (f.landed && ch.sfxEvents && (ch.speed > 0.14 || Math.abs(ch.yawRate) > 0.25) && ch.sfxEvents.length < 32) {
        ch.sfxEvents.push({ type: 'step', side, speed: ch.speed, crouch: ch.crouchW ?? 0, x: tx, y: under, z: tz });
      }
      // (a foot that is still on its way to its foothold clears what it passes over, however low the animation carries it)
      const swing = Math.max(1 - f.stance, !f.planted && (f.back > 0.02 || (f.plan && f.plan.u < 0.97)) ? 1 : 0) * (moving ? 1 : 0);
      let ahead = under;
      if (swing > 0.02 && Math.abs(ch.grade)<.16) {
        // (what stands higher than a foot can step is a wall, not something to lift the foot over:
        //  each thing she sees is judged by itself)
        const see = (x, z, less = 0) => {
          const h = ch.groundAt(x, rootY, z, tall + 0.1);
          if (!h) return;
          const y = clamp(h.point.y, lo, hi);
          if (y - under <= tall - 0.1) ahead = Math.max(ahead, y - less);
        };
        // (looked at from where the foot is heading, not from where it is being held back: while it
        //  waits in front of something, it goes on rising until it clears it)
        const ox = tx + dir.x * f.back, oz = tz + dir.z * f.back;
        // (and no further than the foot still has to go: what lies beyond the spot it is coming down on
        //  is not in its way. Going up a slope everything ahead is higher than where the foot is - looked
        //  at regardless, the slope itself was an obstacle to clear, and the foot was carried 10-20 cm
        //  above its landing spot until the last moment and then dropped onto it)
        const rest = f.plan ? Math.max(0, (f.plan.x - ox) * dir.x + (f.plan.z - oz) * dir.z) + 0.02 : 1;
        f.rest = rest;
        for (const d of [0.1, 0.2, 0.2 + Math.min(slip * 0.03, 0.1)]) see(ox + dir.x * Math.min(d, rest), oz + dir.z * Math.min(d, rest));
        // ... under its own toes, wherever they point (an edge may run obliquely to her path),
        // now and where they will be in a moment, and under both sides of the ball of the foot
        if (f.fwd) {
          for (const d of [0, 0.08, 0.16]) see(ox + f.fwd.x * TIP_Z + dir.x * Math.min(d, rest), oz + f.fwd.z * TIP_Z + dir.z * Math.min(d, rest));
          for (const o of [0.037, -0.031]) for (const d of [0, 0.06]) see(ox + f.fwd.x * BALL_Z + f.fwd.z * sgn * o + dir.x * Math.min(d, rest), oz + f.fwd.z * BALL_Z - f.fwd.x * sgn * o + dir.z * Math.min(d, rest));
        }
        if (f.plan) {
          // ... and everything between here and the landing spot; what is further away may be climbed on the way
          const ex = f.plan.x - tx, ez = f.plan.z - tz, dist = Math.hypot(ex, ez);
          if (dist > 0.12 && dist < 0.9) for (const k of [0.4, 0.75, 1]) see(tx + ex * k, tz + ez * k, Math.max(0, dist * k - 0.2) * 1.1);
        }
      }
      // smoothed in world space: a supporting foot must not move when the body above it rises or sinks.
      // gy: the level the foot's lift is measured from - the support under a standing foot, the line
      //     from where it left the ground to where it will land for a swinging one;
      // gc: the height the sole has to clear on its way (step ahead)
      let base = under;
      if (f.planted || !f.init) f.y0 = under;
      else if (!f.plan || f.plan.y === null || (f.stance > 0.5 && f.plan.u < 0.4)) { if (f.stance > 0.5) f.y0 = under; }
      else {
        const yl = clamp(f.plan.y, lo, hi);
        base = f.y0 + (yl - f.y0) * smoothstep(0.05, 0.85, f.plan.u);
      }
      // what the heel is still over counts too: stepping off an edge, the foot stays above it until the heel has passed
      let behind = under;
      if (!f.planted && f.fwd && f.lift > 0.015) {
        for (const o of [0.016, -0.02]) {
          const h = ch.groundAt(tx + f.fwd.x * HEEL_Z + f.fwd.z * sgn * o, rootY, tz + f.fwd.z * HEEL_Z - f.fwd.x * sgn * o, tall + 0.1);
          if (h && h.point.y - under < tall - 0.1 && h.point.y > under + 0.02) behind = Math.max(behind, clamp(h.point.y, lo, hi) + f.heelDrop + 0.012);
        }
      }
      // (a foot that passes over something higher than the line it swings along keeps a margin above it)
      // (the margin comes and goes with what there is to clear, not at a threshold)
      const clear = Math.max(base, behind, under + (ahead - under) * swing) + (0.05 + f.drop) * swing * Math.max(smoothstep(0.02, 0.06, ahead - under), smoothstep(0.015, 0.04, under - base));
      if (!f.init) { f.gy = f.y0 = under; f.gc = clear; f.gyV = f.gcV = 0; f.init = true; }
      [f.gy, f.gyV] = spring(f.gy, f.gyV, base, base > f.gy ? 0.03 : 0.045, dt);
      {
        const g0 = f.gc;
        [f.gc, f.gcV] = spring(f.gc, f.gcV, clear, clear > f.gc ? 0.038 : 0.05, dt);
        if (f.gc < g0 - 2.0 * dt) { f.gc = g0 - 2.0 * dt; f.gcV = -2.0; }             // a foot is set down, not dropped,
        if (f.gc > g0 + 2.6 * dt) { f.gc = g0 + 2.6 * dt; f.gcV = 2.6; }              // and lifted, not snatched up
      }
      const incline=Math.max(ch.contour?.weight||0,smoothstep(.039,.21,Math.abs(ch.grade)));
      f.gy+=(under-f.gy)*incline;
      f.gc+=(under-f.gc)*incline;
      f.dy = f.gy - rootY;
      f.ground = hit ? hit.point.y : rootY;
      f.hitN = hit ? hit.n : null;
      f.tx = tx; f.tz = tz;
    }

    // --- pelvis: the body is carried by the leg that is on the ground and under it. The support
    //     height lives in world space, so the body rises only as its weight moves onto a higher foot.
    const L = this.feet.left, R = this.feet.right;
    const cx = A.root.position.x, cz = A.root.position.z;
    const carry = (f) => (0.12 + f.stance) / (0.1 + Math.hypot(f.tx - cx, f.tz - cz));
    const wl = carry(L), wr = carry(R);
    const supGoal = (wl * L.gy + wr * R.gy) / (wl + wr);
    if (!this.supInit) { this.supY = rootY; this.supV = 0; this.supInit = true; this.bodyY = rootY - ch.reach; this.fallV = 0; }
    [this.supY, this.supV] = spring(this.supY, this.supV, supGoal, supGoal < this.supY ? 0.11 : 0.085, dt);     // let down more gently than pushed up
    const hiking=smoothstep(.05,.414,Math.abs(ch.grade));
    this.supY+=hiking*.624*(rootY-this.supY);
    this.supY=clamp(this.supY,rootY-.156,rootY+.156);
    ch.pelvis = this.supY - rootY;
    [ch.dip, ch.dipV] = spring(ch.dip, ch.dipV, ch.crouch, ch.crouch < -0.01 ? 0.045 : 0.09, dt);
    ch.dip = clamp(ch.dip, -0.32, 0.04);
    const squat = clamp(ch.squat ?? 0, -0.56, 0.05);            // sinking before a jump, taking a landing (character.js)

    // a foot that cannot reach its target pulls the pelvis down
    const targets = {};
    let need = 0;
    hips.position.y += (ch.pelvis + ch.dip + squat) * w;
    // in a squat the trunk folds forward and the pelvis goes back: the weight stays over the feet
    if (ch.squatPitch > 1e-3) {
      hips.position.z -= ch.v0sign * ch.squatBack * w;
      hips.quaternion.multiply(q1.setFromAxisAngle(v1.set(1, 0, 0), ch.v0sign * ch.squatPitch * w));
    }
    hips.updateWorldMatrix(false, true);
    for (const side of ['left', 'right']) {
      const f = this.feet[side];
      // the animated lift over the real ground, or just enough to clear the step ahead, whichever is higher
      let sole = Math.max(f.gy + f.air, f.gc, (f.hitN ? f.ground : -Infinity) - 0.02);
      // however it got up there (carried over a riser, held above a slope that came up under it), a foot
      // is put down the way a leg lowers it: the nearer the ground, the slower, braked all the way down
      // and not at the last moment. Without this a foot that had cleared a step fell the last 5-10 cm
      // at 1-2 m/s and stopped dead on the tread - a stamp at every step of a climb
      // (how high the sole really is: its lowest corner over the surface under it, from the last solve)
      const h = f.clr < 0.5 ? Math.max(0, f.clr) : Math.max(0, (f.sole ?? sole) - (f.hitN ? f.ground : f.gy));
      f.fall = (SET_V + Math.sqrt(2 * SET_A * h)) * (1 + 0.5 * smoothstep(1.6, 2.6, ch.speed) + 20 * smoothstep(3.1, 4.0, ch.speed)) * dt;     // how far it may come down in this frame (a runner's foot comes down harder)
      if (f.sole !== null && sole < f.sole) sole = Math.max(sole, f.sole - f.fall);
      if((Math.abs(ch.grade)>.11||ch.contour?.weight>.45)&&moving)sole=Math.max(f.gy+f.air,f.gc);
      f.fall -= Math.max(0, (f.sole ?? sole) - sole);
      f.sole = sole;
      const y = sole + ch.ankleH;
      const target = (targets[side] = new THREE.Vector3(f.tx, y, f.tz));
      const hip = v1.setFromMatrixPosition(A.bone(`${side}UpperLeg`).matrixWorld);
      const r = Math.hypot(target.x - hip.x, target.z - hip.z), max = ch.legLen * 0.997;
      f.stretch = r < max ? Math.max(0, (hip.y - target.y) - Math.sqrt(max * max - r * r)) : 0.2;
      // a trailing leg that is too short for the step goes up on its toes before it drags the pelvis down
      const behind = (target.x - hip.x) * dir.x + (target.z - hip.z) * dir.z < -0.04;
      const heel = moving && behind ? Math.min(f.stretch, 0.075) : 0;
      f.behind = behind;
      f.heel += (heel - f.heel) * damp(heel > f.heel ? 30 : 12, dt);
      // During flight the swinging leg has no external support. Let IK
      // shorten its reach instead of pulling the pelvis off the parabola.
      const support = (0.25 + 0.75 * f.stance) * (f.planted ? 1 : 1 - (run?.weight ?? 0));
      need = Math.max(need, (f.stretch - f.heel) * support);
    }
    ch.reach += (clamp(need, 0, 0.3) - ch.reach) * damp(need > ch.reach ? 40 : 10, dt);
    // the supporting leg lets the body down no faster than it can hold it, and nothing sinks faster than it
    // would fall: the descent of the pelvis (support going down + reaching down) is limited in speed and in
    // acceleration. Until the body has come down, the foot that reaches for the lower ground hangs in the air
    {
      const y = this.supY - ch.reach;
      const vMax = Math.max(Math.max(0,-ch.grade)*ch.speed+.337,Math.min(1.247, this.fallV + 9.81 * dt));
      const yMin = this.bodyY - vMax * dt;
      if (y < yMin) ch.reach = Math.max(ch.reach - (yMin - y), -0.3);
      ch.reach=Math.max(-.034,ch.reach);
      const yNow = this.supY - ch.reach;
      this.fallV = dt > 0 ? Math.max(0, (this.bodyY - yNow) / dt) : 0;
      this.bodyY = yNow;
    }
    if (ch.reach > 1e-4) { hips.position.y -= ch.reach * w; hips.updateWorldMatrix(false, true); }

    // a thigh cannot go further back than the hip joint lets it: past that the pelvis tips forward with
    // the leg and the lower back takes it up (the trunk stays where it was). The angle each thigh is
    // about to take follows from its target (law of cosines), so the pelvis is tilted before the legs are solved
    {
      const hq = hips.getWorldQuaternion(q1);
      const pf = v2.set(0, 0, ch.v0sign).applyQuaternion(hq).clone(), pu = v3.set(0, 1, 0).applyQuaternion(hq).clone();
      let excess = -1;
      for (const side of ['left', 'right']) {
        const d = v1.copy(targets[side]).sub(v2.setFromMatrixPosition(A.bone(`${side}UpperLeg`).matrixWorld));
        const len = this.softLen(d.length()), a = ch.thighLen, b = ch.legLen - ch.thighLen;
        const hipAngle = Math.acos(clamp((a * a + len * len - b * b) / (2 * a * len), -1, 1));     // thigh ahead of the hip-ankle line
        excess = Math.max(excess, -(Math.atan2(d.dot(pf), -d.dot(pu)) + hipAngle) - (LIMITS.hip.extension - 2.5) * RAD);
      }
      const goal = clamp(excess, 0, 0.35);
      this.tilt = goal > this.tilt ? goal : this.tilt + (goal - this.tilt) * damp(14, dt);        // given back more slowly than taken
      if (this.tilt > 1e-3) {
        const d = q1.setFromAxisAngle(v1.set(1, 0, 0), this.tilt * ch.v0sign * w);                 // about the pelvis' own lateral axis
        hips.quaternion.multiply(d);
        q2.copy(d).invert();
        for (const n of ['leftUpperLeg', 'rightUpperLeg', 'spine']) A.bone(n).quaternion.premultiply(q2);
        hips.updateWorldMatrix(false, true);
      }
    }

    for (const side of ['left', 'right']) { this.feet[side].hang = 0; this.solve(side, targets[side], fwdB, w, dt); }

  }

  /** Corner of the sole in world space for a foot at `p` with axes left / up / fwd. */
  corner(key, p, left, up, fwd, sgn, out) {
    const c = SOLE[key];
    return out.copy(p).addScaledVector(left, c[0] * sgn).addScaledVector(up, -this.ch.ankleH).addScaledVector(fwd, c[1]);
  }

  /** How long the leg gets when asked for a hip-to-ankle distance `d`: the last centimetres come softly. */
  softLen(d) {
    const soft = this.ch.legLen * 0.962, max = this.ch.legLen * 0.999;
    return d <= soft ? d : soft + (max - soft) * (1 - Math.exp(-(d - soft) / (max - soft)));
  }

  /**
   * Two-bone IK of a leg, then the hip joint: the thigh may not leave its range against the pelvis
   * (flexion / extension, abduction / adduction). A thigh at its limit stays there, and the foot
   * ends up as near to its target as the leg can then bring it.
   */
  legIK(side, target, knee, w, pole) {
    const ch = this.ch, A = ch.avatar, L = LIMITS.hip;
    const sgn = side === 'left' ? 1 : -1;
    const [upper, lower, foot] = [`${side}UpperLeg`, `${side}LowerLeg`, `${side}Foot`].map((n) => A.bone(n));
    // a foot the leg cannot bring down yet hangs above its spot (it is not dragged towards the hip).
    // The last centimetres of reach come softly: a leg does not snap straight, and a straight leg does
    // not buckle the moment the hip comes down a little (near full extension the knee angle is very
    // sensitive to the length of the leg)
    {
      const hip = _hp.setFromMatrixPosition(upper.matrixWorld);
      const d = hip.distanceTo(target), len = this.softLen(d);
      const r = Math.hypot(target.x - hip.x, target.z - hip.z);
      const yMin = len < d && r < len ? hip.y - Math.sqrt(len * len - r * r) : target.y;
      if (yMin > target.y) { this.feet[side].hang = Math.max(this.feet[side].hang, yMin - target.y); target.y = yMin; }
      // a leg in the air bends and straightens no faster than a knee does: when the foot is asked to come
      // in or go out faster than that, it follows along the line from the hip as fast as the knee allows
      const f = this.feet[side];
      if (!f.planted && f.kneeLast !== null && w > 0.9) {
        const a = ch.thighLen, b = ch.legLen - a, d2 = Math.min(hip.distanceTo(target), ch.legLen * 0.999);
        const flex = Math.PI - Math.acos(clamp((a * a + b * b - d2 * d2) / (2 * a * b), -1, 1));
        const m = KNEE_RATE * RAD * this.dt;
        const flexC = clamp(flex, f.kneeLast - m, f.kneeLast + m);
        if (flexC !== flex) {
          const k = Math.sqrt(a * a + b * b + 2 * a * b * Math.cos(flexC)) / Math.max(d2, 1e-4);
          target.set(hip.x + (target.x - hip.x) * k, hip.y + (target.y - hip.y) * k, hip.z + (target.z - hip.z) * k);
        }
      }
    }
    twoBoneIK(upper, lower, foot, target, knee, w, pole, _hinge.set(-ch.v0sign, 0, 0));
    const hq = A.bone('hips').getWorldQuaternion(_hq);
    const pf = _pf.set(0, 0, ch.v0sign).applyQuaternion(hq), pu = _pu.set(0, 1, 0).applyQuaternion(hq);
    const out = _po.set(ch.v0sign * sgn, 0, 0).applyQuaternion(hq);
    const th = _th.setFromMatrixPosition(lower.matrixWorld).sub(_hp.setFromMatrixPosition(upper.matrixWorld)).normalize();
    const abd = asin(th.dot(out)), flex = Math.atan2(th.dot(pf), -th.dot(pu));
    const abdC = clamp(abd, -L.adduction * RAD, L.abduction * RAD);
    const flexC = clamp(flex, -(L.extension + 1) * RAD, L.flexion * RAD);     // (extension is normally taken up by the pelvis tilt before it gets here)
    this.feet[side].hip = { flex: flexC, abd: abdC, clipped: abd !== abdC || flex !== flexC };
    if (abd === abdC && flex === flexC) return;
    const want = _hp.copy(out).multiplyScalar(Math.sin(abdC)).addScaledVector(pf, Math.cos(abdC) * Math.sin(flexC)).addScaledVector(pu, -Math.cos(abdC) * Math.cos(flexC));
    setWorldQuaternion(upper, q2.setFromUnitVectors(th, want).multiply(upper.getWorldQuaternion(_hq)));
  }

  /** Leg IK, ankle within its range, sole on the surface, toes. */
  solve(side, target, fwdB, w, dt) {
    const ch = this.ch, A = ch.avatar, f = this.feet[side], s = ch.v0sign;
    const sgn = side === 'left' ? 1 : -1;
    const [upper, lower, foot, toes] = [`${side}UpperLeg`, `${side}LowerLeg`, `${side}Foot`, `${side}Toes`].map((n) => A.bone(n));
    // the knee points where the body and the foot point, not wherever a straight mocap leg happens to buckle.
    // The more the ground changes the length of the leg, the less the captured bend plane is worth:
    // a leg shortened on a slope bends over its own toes, a little outwards, never across the other leg
    const hipP = v1.setFromMatrixPosition(upper.matrixWorld).clone();
    const kneeP = v2.setFromMatrixPosition(lower.matrixWorld).clone(), ankP = v3.setFromMatrixPosition(foot.matrixWorld).clone();
    const out = new THREE.Vector3(fwdB.z, 0, -fwdB.x).multiplyScalar(sgn);
    // where this leg's own knee points in the animation, remembered while the leg is bent enough to tell
    // (each leg of a captured walk has its own habit; the knee of a straightening leg must not swing
    //  over to some other direction as its bend plane becomes undefined)
    {
      const ha = new THREE.Vector3().subVectors(ankP, hipP), hk = new THREE.Vector3().subVectors(kneeP, hipP);
      const perp = hk.addScaledVector(ha, -hk.dot(ha) / Math.max(ha.lengthSq(), 1e-6));
      if (perp.length() > 0.04) {
        const ang = clamp(Math.atan2(perp.dot(out), perp.dot(fwdB)), 0, 0.4);
        f.kneeAng = f.kneeAng === null ? ang : f.kneeAng + (ang - f.kneeAng) * damp(6, dt);
      }
    }
    const own = fwdB.clone().multiplyScalar(Math.cos(f.kneeAng ?? 0.1)).addScaledVector(out, Math.sin(f.kneeAng ?? 0.1));
    // a knee is a hinge: when the hip has turned the foot away from where the animation points it, the
    // knee has turned with it
    // (turned inwards it follows less: the rest is taken up below the knee, and the knees stay clear of each other)
    if (Math.abs(f.twist) > 1e-3) own.applyAxisAngle(UP, f.twist * (f.twist * sgn < 0 ? 0.6 : 0.85));
    // a leg that carries her and is shortened by the ground (a slope, a step) bends over its own toes, a
    // little outwards, and the captured bend plane counts for less; a leg in the air keeps its own way
    const change = Math.abs(hipP.distanceTo(ankP) - hipP.distanceTo(target));
    const loaded = f.planted ? 1 : 0;
    f.load = (f.load ?? loaded) + (loaded - (f.load ?? loaded)) * damp(10, dt);
    const bow = smoothstep(0.015, 0.07, change) * f.load;
    const pole = 0.55 + 0.45 * Math.max(bow, ch.run?.weight ?? 0, smoothstep(0.08, 0.4, Math.abs(f.twist)));
    f.pole = (f.pole ?? pole) + (pole - (f.pole ?? pole)) * damp(10, dt);
    f.bow = (f.bow ?? bow) + (bow - (f.bow ?? bow)) * damp(10, dt);
    const k = (f.pole - 0.55) / 0.45;
    // (the knee of a leg turned by the hip goes with its foot; only a leg shortened by the ground bows outwards)
    const knee = own.multiplyScalar(1 - 0.5 * k).addScaledVector(f.fwd, 0.5 * k).addScaledVector(out, 0.25 * Math.min(k, f.bow));
    if(ch.run && !ch.contour)knee.lerp(f.fwd,ch.run.weight*.9);
    if(ch.contour)knee.lerp(fwdB.clone().addScaledVector(out,.234),ch.contour.weight*.74);
    this.legIK(side, target, knee, w, f.pole);
    setWorldQuaternion(foot, f.animQ);                    // the ankle keeps its (cleaned) animated orientation as the starting point

    // --- the surface under the sole, from the contact under the ankle and under heel and toes
    const P = new THREE.Vector3().setFromMatrixPosition(foot.matrixWorld);
    const fw0 = v1.set(0, 0, s).applyQuaternion(f.animQ).clone(), up0 = v2.set(0, 1, 0).applyQuaternion(f.animQ).clone();
    const heel = new THREE.Vector3().copy(P).addScaledVector(up0, -ch.ankleH).addScaledVector(fw0, HEEL_Z);
    const toe = new THREE.Vector3().copy(P).addScaledVector(up0, -ch.ankleH).addScaledVector(fw0, TIP_Z);
    const hHeel = ch.groundAt(heel.x, heel.y, heel.z, 0.3, 0.4), hToe = ch.groundAt(toe.x, toe.y, toe.z, 0.3, 0.4);
    const n = v2.copy(UP);
    const flat = v1.subVectors(toe, heel).setY(0);
    const len = flat.length();
    flat.multiplyScalar(1 / Math.max(len, 1e-4));
    const head = flat.clone();
    if (f.hitN) {
      const sideV = v3.crossVectors(UP, head);
      const cn = f.hitN;
      let slopeF = -(cn.x * head.x + cn.z * head.z) / Math.max(cn.y, 0.3);            // from the normal under the ankle
      const slopeS = -(cn.x * sideV.x + cn.z * sideV.z) / Math.max(cn.y, 0.3);
      if (hHeel && hToe) {
        const s2 = (hToe.point.y - hHeel.point.y) / Math.max(len, 0.05);             // from heel and toe contacts
        const mid = hHeel.point.y + (hToe.point.y - hHeel.point.y) * 0.3;
        if (Math.abs(s2) < 0.9 && Math.abs(mid - f.ground) < 0.045) slopeF = s2;     // one continuous surface, not a step edge
      }
      n.set(0, 1, 0).addScaledVector(head, -slopeF).addScaledVector(sideV, -slopeS).normalize();
    }
    f.n.lerp(n, damp(16, dt)).normalize();
    const align = (f.planted ? 1 : 1 - smoothstep(0.05, 0.22, f.lift)) * w;
    const want = q2.setFromUnitVectors(UP, f.n).multiply(f.animQ);
    const wantQ = f.animQ.clone().slerp(want, align);
    if (f.heel > 0.002) {                                   // heel up, toes stay down (the contact pass below lifts the ankle)
      wantQ.premultiply(q1.setFromAxisAngle(v3.crossVectors(UP, head), Math.min(f.heel / 0.14, 0.7) * w));
    }

    // (what a supporting foot was let down by, to stand on its ball or edge, fades out after lift-off)
    let lowered = 0;                                   // let down so far this frame
    const lowMax = f.lowS + 1.0 * dt;                  // it comes down at a speed, not at once
    if (!f.planted) {
      f.lowS *= Math.exp(-dt / 0.045);
      if (f.lowS > 5e-4) {
        // (never below what the foot has to clear)
        target.y = Math.max(target.y - f.lowS, Math.max(f.gc, (f.hitN ? f.ground : -Infinity) - 0.02) + ch.ankleH);
        this.legIK(side, target, knee, 1, f.pole); setWorldQuaternion(foot, f.animQ);
      }
    }

    // --- what the ankle can do, then the sole onto the surface: lowest corner touches
    const footQ = new THREE.Quaternion();
    const left = new THREE.Vector3(), up = new THREE.Vector3(), fwd = new THREE.Vector3(), c = new THREE.Vector3();
    let ballGap = 1;
    const riser = 0.07;
    // On a ramp the heel rises around the loaded toes. Keeping the
    // ankle still instead drags the leather over the ground as it turns.
    const rocking=f.planted && ch.contour?.weight>.74 && Math.abs(ch.grade)>.153 && Math.abs(ch.yawRate)<.56;
    if(!rocking||f.landed)f.stake=null;
    const pivot=f.stakeZ??(ch.grade>0?TIP_Z:HEEL_Z);
    for (let pass = 0; pass < (rocking?3:2); pass++) {
      const K = v1.setFromMatrixPosition(lower.matrixWorld);
      P.setFromMatrixPosition(foot.matrixWorld);
      this.clampAnkle(wantQ, v2.subVectors(P, K).normalize(), sgn, f, footQ);
      left.set(s, 0, 0).applyQuaternion(footQ); up.set(0, 1, 0).applyQuaternion(footQ); fwd.set(0, 0, s).applyQuaternion(footQ);
      let moved=false;
      if(rocking&&f.stake){
        const under=c.copy(P).addScaledVector(up,-ch.ankleH).addScaledVector(fwd,pivot);
        const x=clamp(f.stake.x-under.x,-.031,.031), z=clamp(f.stake.z-under.z,-.031,.031);
        if(x*x+z*z>.00000053){
          target.x+=x*.84;target.z+=z*.84;
          moved=true;
        }
      }
      let low = 1;
      ballGap = 1;
      for(const key of weltKeys) {
        this.corner(key, P, left, up, fwd, sgn, c);
        const h = ch.groundAt(c.x, c.y, c.z, 0.3, 0.4);
        if (!h) continue;
        // a surface far above the plane the foot stands on is a riser next to the foot, not floor under it
        const plane = f.hitN ? f.ground - (f.hitN.x * (c.x - f.tx) + f.hitN.z * (c.z - f.tz)) / Math.max(f.hitN.y, 0.3) : f.ground;
        if (h.point.y - plane > riser) continue;
        const gap = c.y - h.point.y;
        if (gap < low) low = gap;
        if (key[0] === 'b' && gap < ballGap) ballGap = gap;
      }
      // the toe cap bends only under load: while the ball is off the ground it is part of the rigid sole
      const loaded = f.planted || f.stance > 0.3;
      if (ballGap > 0.02 || !loaded) {
        c.copy(P).addScaledVector(up, -ch.ankleH).addScaledVector(fwd, TIP_Z);
        const h = ch.groundAt(c.x, c.y, c.z, 0.3, 0.4);
        const plane = f.hitN ? f.ground - (f.hitN.x * (c.x - f.tx) + f.hitN.z * (c.z - f.tz)) / Math.max(f.hitN.y, 0.3) : f.ground;
        if (h && h.point.y - plane <= riser && c.y - h.point.y < low) low = c.y - h.point.y;
      }
      let dy = 0;
      if (low < -0.002) dy = Math.min(-low, 0.14);
      // a supporting foot stands on what it has: the raised heel or the edge comes down to the ground
      // (only the lift the animation gave it - a foot that is still on its way down over a step comes down in its own time)
      // (and at the pace a foot is set down at: what is left of this frame's descent)
      else if (f.planted && low > 0.003 && low < 1) dy = -Math.max(0, Math.min(low, Math.min(f.lift + 0.004, lowMax) - lowered, target.y - f.ground - 0.035, Math.max(0, (f.fall ?? 1) - lowered))) * w;
      f.clr = low + dy;
      if (!moved && Math.abs(dy) < 0.002) break;
      if (dy < 0) lowered -= dy;
      target.y += dy; ballGap -= dy;
      this.legIK(side, target, knee, 1, f.pole);
    }
    // (the last solve may have moved the shin: the ankle is limited against it once more)
    P.setFromMatrixPosition(foot.matrixWorld);
    this.clampAnkle(wantQ, v2.subVectors(P, v1.setFromMatrixPosition(lower.matrixWorld)).normalize(), sgn, f, footQ);
    left.set(s, 0, 0).applyQuaternion(footQ); up.set(0, 1, 0).applyQuaternion(footQ); fwd.set(0, 0, s).applyQuaternion(footQ);
    setWorldQuaternion(foot, footQ);
    if(rocking&&!f.stake){
      f.stakeZ=ch.grade>0?TIP_Z:HEEL_Z;
      f.stake=P.clone().addScaledVector(up,-ch.ankleH).addScaledVector(fwd,f.stakeZ);
    }
    if (f.planted) f.lowS = lowered;
    {
      const a = ch.thighLen, b = ch.legLen - a, d = Math.min(v1.setFromMatrixPosition(upper.matrixWorld).distanceTo(P.setFromMatrixPosition(foot.matrixWorld)), ch.legLen);
      f.kneeLast = Math.PI - Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1));
    }
    f.gap = ballGap;

    // --- toes: hinged at the ball, they stay on the ground while the heel rises behind them
    if (toes) {
      P.setFromMatrixPosition(foot.matrixWorld);
      const J = v1.setFromMatrixPosition(toes.matrixWorld);
      const soleJ = v2.copy(J).addScaledVector(up, -TOE_H);
      const tip = v3.copy(soleJ).addScaledVector(fwd, TOE_LEN);
      const h = ch.groundAt(tip.x, Math.max(tip.y, soleJ.y), tip.z, 0.3, 0.4);
      let ext = 0;
      if (h && h.point.y - soleJ.y < 0.03) {
        ext = clamp(Math.atan2(h.point.y - soleJ.y, TOE_LEN) - asin(fwd.y), -LIMITS.toes.flexion * RAD, LIMITS.toes.extension * RAD);
      }
      f.toeW += ((f.planted || f.stance > 0.3 ? 1 - smoothstep(0.012, 0.045, ballGap) : 0) * w - f.toeW) * damp(30, dt);
      const toeGoal = ext * f.toeW;
      f.toe += clamp((toeGoal - f.toe) * damp(50, dt), -14 * dt, 14 * dt);       // toes follow the ground within a few frames, at most 800 deg/s
      // toes that cannot bend any further carry the foot: it is lifted until their tip is out of the ground
      if (h) {
        const a = asin(fwd.y) + f.toe;
        // The sole offset rotates with the toe cap, not the rigid boot.
        const toeUpY = up.y * Math.cos(f.toe) - fwd.y * Math.sin(f.toe);
        const dig = h.point.y - (J.y - toeUpY * TOE_H + Math.sin(a) * TOE_LEN);
        const plane = f.hitN ? f.ground - (f.hitN.x * (tip.x - f.tx) + f.hitN.z * (tip.z - f.tz)) / Math.max(f.hitN.y, 0.3) : f.ground;
        if (dig > 0.004 && h.point.y - plane <= 0.07) {
          target.y += Math.min(dig, 0.12);
          this.legIK(side, target, knee, 1, f.pole);
          P.setFromMatrixPosition(foot.matrixWorld);
          this.clampAnkle(wantQ, v2.subVectors(P, v1.setFromMatrixPosition(lower.matrixWorld)).normalize(), sgn, f, footQ);
          left.set(s, 0, 0).applyQuaternion(footQ);
          setWorldQuaternion(foot, footQ);
        }
      }
      setWorldQuaternion(toes, q1.setFromAxisAngle(left, -f.toe).multiply(footQ));
    }
    ch.debug.feet.push({ side, target: target.clone(), ground: f.ground, normal: f.n.clone(), lift: f.lift, planted: f.planted, plan: f.plan });
  }
}

// corrections of a landing spot that are tried in order: [along the path, outwards] in metres
const CANDIDATES = [[0, 0], [0.05, 0], [-0.05, 0], [0.1, 0], [-0.1, 0], [0, 0.05], [0.15, 0], [-0.15, 0], [0.08, 0.05], [-0.08, 0.05], [0, 0.09], [0, -0.035],
  [0.2, 0], [-0.2, 0], [0.15, 0.07], [-0.15, 0.07], [0.1, -0.035], [-0.1, -0.035], [0.25, 0], [-0.25, 0]];
const cost = (c, up) => Math.abs(c[0]) - (c[0] > 0 ? up : 0) + Math.abs(c[1]) * 1.2;
const CANDIDATES_UP = [...CANDIDATES].sort((a, b) => cost(a, 0.06) - cost(b, 0.06));
