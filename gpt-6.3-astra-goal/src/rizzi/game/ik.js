// Analytic two-bone IK on three.js nodes (thigh-shin-foot or upper arm-forearm-hand).
import * as THREE from 'three';

const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
const ab = new THREE.Vector3(), ac = new THREE.Vector3(), at = new THREE.Vector3(), cb = new THREE.Vector3();
const axis0 = new THREE.Vector3(), axis1 = new THREE.Vector3();
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qp = new THREE.Quaternion();
const r0 = new THREE.Quaternion(), r1 = new THREE.Quaternion(), r2 = new THREE.Quaternion();
const clampAcos = (x) => Math.acos(Math.min(1, Math.max(-1, x)));

const rs = new THREE.Quaternion(), want = new THREE.Vector3(), acn = new THREE.Vector3();
const wT = new THREE.Vector3(), dU = new THREE.Vector3(), dL = new THREE.Vector3(), kn = new THREE.Vector3(), tg = new THREE.Vector3();
const m0 = new THREE.Matrix4(), m1 = new THREE.Matrix4(), hl = new THREE.Vector3(), dl = new THREE.Vector3(), el = new THREE.Vector3(), ew = new THREE.Vector3();
/** World rotation that puts a bone's own `long` axis on `dW` and its own joint axis `hinge` on `hW` (dW and hW at right angles). */
function aimRoll(long, hinge, dW, hW, out) {
  dl.copy(long).normalize(); hl.copy(hinge).addScaledVector(dl, -hinge.dot(dl)).normalize(); el.crossVectors(hl, dl);
  ew.crossVectors(hW, dW);
  return out.setFromRotationMatrix(m1.makeBasis(hW, dW, ew).multiply(m0.makeBasis(hl, dl, el).transpose()));
}
const smooth01 = (lo, hi, x) => { const t = Math.min(1, Math.max(0, (x - lo) / (hi - lo))); return t * t * (3 - 2 * t); };

/**
 * Rotates `upper` and `lower` so that `end` reaches `target` (world space).
 * World matrices of the chain must be up to date; they are refreshed on exit.
 * @param poleDir world direction the middle joint (knee / elbow) should point to
 * @param weight 0..1 blend between the current pose and the solved one
 * @param pole 0..1 how strongly the bend plane is turned towards poleDir. With 0 the plane the limb
 *   currently bends in is kept and poleDir only decides for a (nearly) straight limb, where that
 *   plane is undefined - without this a straight mocap leg buckles sideways when IK shortens it.
 * @param hinge the axis the middle joint bends about, in the bones' own frame (optional). With it the
 *   two bones are built from the solved triangle: each along its segment, and turned about its length
 *   so that the joint's axis lies on the bend axis. Without it the bones are swung from the pose they
 *   are in, which leaves how a nearly straight limb is turned about its own length to chance (the
 *   plane of a bend of a degree or two is noise): the thigh of a standing leg ends up turned any way.
 */
export function twoBoneIK(upper, lower, end, target, poleDir, weight = 1, pole = 0, hinge = null) {
  if (weight <= 0) return;
  a.setFromMatrixPosition(upper.matrixWorld);
  b.setFromMatrixPosition(lower.matrixWorld);
  c.setFromMatrixPosition(end.matrixWorld);
  ab.subVectors(b, a); ac.subVectors(c, a); at.subVectors(target, a); cb.subVectors(b, c);
  const lab = ab.length(), lcb = cb.length();
  const lat = Math.min(Math.max(at.length(), 1e-4), (lab + lcb) * 0.999);
  acn.copy(ac).normalize();
  const acAb0 = clampAcos(acn.dot(ab.clone().normalize()));
  const baBc0 = clampAcos(ab.clone().negate().normalize().dot(cb.clone().negate().normalize()));
  const acAb1 = clampAcos((lcb * lcb - lab * lab - lat * lat) / (-2 * lab * lat));
  const baBc1 = clampAcos((lat * lat - lab * lab - lcb * lcb) / (-2 * lab * lcb));
  // bend axis: the one the limb has now, and the one the pole direction asks for
  axis0.crossVectors(ac, ab);
  const bent = axis0.length() / Math.max(ac.length() * lab, 1e-9);     // sine of the angle at the root joint
  want.crossVectors(ac, poleDir);
  if (want.lengthSq() < 1e-10) want.copy(axis0); else want.normalize();
  if (bent < 1e-5) axis0.copy(want); else axis0.normalize();
  // how much of the current plane to trust: nothing for a straight limb or one bending the wrong way
  const trust = axis0.dot(want) < 0.1 ? 0 : smooth01(0.04, 0.3, bent) * (1 - pole);
  want.lerp(axis0, trust);
  want.addScaledVector(acn, -want.dot(acn)).normalize();               // keep it perpendicular to the limb
  rs.setFromUnitVectors(axis0, want);                                  // swivel about the root-end line
  axis1.crossVectors(ac, at);
  const acAt = clampAcos(acn.dot(at.clone().normalize()));
  if (axis1.lengthSq() < 1e-12) axis1.copy(want); else axis1.normalize();
  r0.setFromAxisAngle(want, acAb1 - acAb0);    // open / close the angle at the root joint
  r1.setFromAxisAngle(want, baBc1 - baBc0);    // bend the middle joint
  r2.setFromAxisAngle(axis1, acAt);            // swing the whole limb onto the target
  upper.getWorldQuaternion(qa);
  lower.getWorldQuaternion(qb);
  let newA, newB;
  if (hinge) {
    wT.copy(want).applyQuaternion(r2);                                 // the bend axis of the solved limb
    tg.copy(at).normalize();
    wT.addScaledVector(tg, -wT.dot(tg)).normalize();
    dU.copy(tg).applyAxisAngle(wT, acAb1);                             // root -> middle joint
    kn.copy(a).addScaledVector(dU, lab);
    dL.copy(a).addScaledVector(tg, lat).sub(kn).normalize();           // middle joint -> end
    newA = aimRoll(lower.position, hinge, dU, wT, new THREE.Quaternion());
    newB = aimRoll(end.position, hinge, dL, wT, new THREE.Quaternion());
  } else {
    newA = r2.clone().multiply(r0).multiply(rs).multiply(qa);
    newB = r2.clone().multiply(r0).multiply(r1).multiply(rs).multiply(qb);
  }
  upper.parent.getWorldQuaternion(qp);
  const la = qp.invert().multiply(newA);
  const lb = newA.clone().invert().multiply(newB);
  if (weight < 1) { upper.quaternion.slerp(la, weight); lower.quaternion.slerp(lb, weight); } else { upper.quaternion.copy(la); lower.quaternion.copy(lb); }
  upper.updateWorldMatrix(false, true);
}

const lU = new THREE.Vector3(), lL = new THREE.Vector3(), lK = new THREE.Vector3(), lW = new THREE.Vector3(), lA = new THREE.Vector3();
/**
 * Poses a two-bone limb through two points: the upper bone points at `mid` (knee / elbow), the lower
 * one from there at `tip`; both are turned about their length so that the joint's own axis (`hinge`,
 * in the bones' frame) is the axis the limb bends about. `axis` (world) says which way it bends when
 * it is straight. For limbs that are led by their middle joint (a knee put down on a ledge).
 */
export function limbThrough(upper, lower, end, mid, tip, hinge, axis, weight = 1) {
  if (weight <= 0) return;
  lA.setFromMatrixPosition(upper.matrixWorld);
  const lab = lK.setFromMatrixPosition(lower.matrixWorld).distanceTo(lA);
  lU.subVectors(mid, lA).normalize();
  lK.copy(lA).addScaledVector(lU, lab);
  lL.subVectors(tip, lK).normalize();
  lW.crossVectors(lL, lU);                                             // = (root -> tip) x (root -> mid), up to scale
  if (lW.lengthSq() < 1e-6) lW.copy(axis);
  lW.normalize();
  const wU = lW.clone().addScaledVector(lU, -lW.dot(lU)).normalize(), wL = lW.clone().addScaledVector(lL, -lW.dot(lL)).normalize();
  const newA = aimRoll(lower.position, hinge, lU, wU, new THREE.Quaternion());
  const newB = aimRoll(end.position, hinge, lL, wL, new THREE.Quaternion());
  upper.parent.getWorldQuaternion(qp);
  const la = qp.invert().multiply(newA);
  const lb = newA.clone().invert().multiply(newB);
  if (weight < 1) { upper.quaternion.slerp(la, weight); lower.quaternion.slerp(lb, weight); } else { upper.quaternion.copy(la); lower.quaternion.copy(lb); }
  upper.updateWorldMatrix(false, true);
}

const qw = new THREE.Quaternion(), qd = new THREE.Quaternion();
/** Sets the world rotation of a node (parent matrices must be current). */
export function setWorldQuaternion(node, worldQ) {
  node.parent.getWorldQuaternion(qw);
  node.quaternion.copy(qw.invert().multiply(worldQ));
  node.updateWorldMatrix(false, true);
}

/** Pre-rotates a node in world space by `delta` scaled with `weight`. */
export function rotateWorld(node, delta, weight = 1) {
  node.getWorldQuaternion(qd);
  const d = weight < 1 ? new THREE.Quaternion().slerp(delta, weight) : delta;
  setWorldQuaternion(node, d.clone().multiply(qd));
}
