'use strict';
// JointMap and Rizzi's armour bind at the identity. Factor skinning once:
// each nonzero influence stores weight * (inverseBind * position, 1).
// At pose time only the bone-to-world transform remains. One probe set
// per geometry and LOD, shared by everyone wearing the same equipment.
const contactSamples = new WeakMap();
function poseSamples(mesh, ids) {
  let samples = contactSamples.get(ids);
  if (samples) return samples;
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  const joints = [],
    values = [],
    end = new Uint32Array(ids.length);
  const v = vec();
  for (let j = 0; j < ids.length; j++) {
    const i = ids[j];
    for (let k = 4 * i; k < 4 * i + 4; ++k) {
      const weight = skinWeight.array[k];
      if (!weight) continue;
      const slot = skinIndex.array[k];
      v.fromBufferAttribute(position, i).applyMatrix4(mesh.skeleton.boneInverses[slot]);
      joints.push(slot);
      values.push(v.x * weight, v.y * weight, v.z * weight, weight);
    }
    end[j] = joints.length;
  }
  samples = { joints: Uint8Array.from(joints), values: Float64Array.from(values), end };
  contactSamples.set(ids, samples);
  return samples;
}
function sampleContact(mesh, samples, index, point) {
  const { joints, values, end } = samples;
  const bones = mesh.skeleton.bones;
  let x = 0,
    y = 0,
    z = 0;
  for (let k = index ? end[index - 1] : 0; k < end[index]; ++k) {
    const m = bones[joints[k]].matrixWorld.elements,
      i = k * 4;
    const u = values[i],
      v = values[i + 1],
      w = values[i + 2],
      weight = values[i + 3];
    x += m[0] * u + m[4] * v + m[8] * w + m[12] * weight;
    y += m[1] * u + m[5] * v + m[9] * w + m[13] * weight;
    z += m[2] * u + m[6] * v + m[10] * w + m[14] * weight;
  }
  point.set(x, y, z);
}

// The toes are not generally centred on an ankle. Collect the sole's
// perimeter from the actual bind-space geometry. Four corners alone miss
// the points of a boot, the sickle feet of a crawler and the wolf's toes.
const treads = new WeakMap();
function soleIndices(mesh) {
  const g = mesh.geometry;
  const ready = treads.get(g);
  if (ready) return ready;
  const v = g.attributes.position,
    skin = g.attributes.skinIndex;
  const bones = mesh.skeleton.bones;
  const samples = new Map();
  for (const j of g.index.array) {
    const y = v.getY(j);
    if (y > 0.157) continue;
    const name = bones[skin.getX(j)].name;
    if (!/^(foot|calf|claw|knee|hoof|tip|tail|hook|base)/.test(name)) continue;
    const x = v.getX(j),
      z = v.getZ(j);
    const stride = /^(foot|claw)/.test(name) ? 58 : 32;
    const cell = 4096 * Math.round(stride * x) + Math.round(stride * z);
    const old = samples.get(cell);
    if (old == null || v.getY(old) > y) samples.set(cell, j);
  }
  const ids = Uint32Array.from(samples.values());
  treads.set(g, ids);
  return ids;
}
// A single ankle sample misses ledges under the outside of a wide boot.
// Reuse sole vertices in ankle space. The predicted orientation is the
// same one used at the end of the two-link solve below.
const bootPrints = new WeakMap();
function bootElevation(m, leg, scale, bearing) {
  const geometry = m.geometry;
  let prints = bootPrints.get(geometry);
  if (!prints) {
    const { position, skinIndex } = geometry.attributes;
    prints = { '-1': [], 1: [] };
    for (const i of soleIndices(m)) {
      const slot = skinIndex.getX(i),
        name = m.skeleton.bones[slot].name;
      if (name !== 'foot1' && name !== 'foot-1') continue;
      const p = vec().fromBufferAttribute(position, i).applyMatrix4(m.skeleton.boneInverses[slot]);
      prints[name.slice(4)].push(p);
    }
    bootPrints.set(geometry, prints);
  }
  const q = leg.tilt.setFromUnitVectors(groundUp, leg.up);
  const oriented = leg.orientation.copy(q).multiply(bearing);
  const probe = leg.probe;
  let support = -Infinity;
  for (const point of prints[leg.s]) {
    probe.copy(point).applyQuaternion(oriented).multiplyScalar(scale);
    support = max(support, surface(leg.target.x + probe.x, leg.target.z + probe.z) - probe.y);
  }
  return support;
}
function soleCorrection(a, dt, lower, upper) {
  const m = a.rig.mesh,
    idx = soleIndices(m);
  if (!idx.length) return;
  const points = poseSamples(m, idx),
    point = vec();
  let push = -Infinity;
  a.root.updateMatrixWorld(true);
  for (let j = 0; j < idx.length; ++j) {
    sampleContact(m, points, j, point);
    push = max(push, surface(point.x, point.z) - point.y);
  }
  const next = clamp(push + 0.005, lower, upper);
  // Solve upwards immediately. Let the legs carry weight for an instant
  // between contacts, instead of snapping down to the next triangle.
  const last = dt ? (a.touchLift ?? next) : next;
  a.touchLift = max(next, mix(last, next, dt ? 1 - Math.exp(-25 * dt) : 1));
  a.root.position.y += a.touchLift;
}
// Retain the attack, hip twist and moving toe from the authored motion.
// Shift each ankle onto its own triangle and solve the leg in pelvis space.
function standingLegs(a, n, dt) {
  const b = a.rig.bones,
    hip = b.hip;
  const legs = (a.bankLegs ??= [-1, 1].map((s) => {
    const upper = b['thigh' + s],
      shin = b['calf' + s],
      boot = b['foot' + s];
    return {
      s,
      upper,
      shin,
      boot,
      target: vec(),
      probe: vec(),
      up: vec(0, 1, 0),
      tilt: new T.Quaternion(),
      orientation: new T.Quaternion(),
      shinAxis: shin.position.clone().normalize(),
      bootAxis: boot.position.clone().normalize(),
      alpha: shin.position.length(),
      beta: boot.position.length(),
    };
  }));
  const work = (a.bankSolve ??= {
    inverse: new T.Matrix4(),
    pivot: new T.Quaternion(),
    bearing: new T.Quaternion(),
    first: new T.Quaternion(),
    second: new T.Quaternion(),
    dip: vec(),
    front: vec(),
    knee: vec(),
    low: vec(),
  });
  // Only these two branches are needed before solving. The full skeleton
  // is propagated once the new hip and ankle transforms are known.
  const pivot = hip.getWorldQuaternion(work.pivot).invert();
  const inv = work.inverse.copy(hip.matrixWorld).invert();
  const yaw = n.yaw;
  const bearing = work.bearing.setFromAxisAngle(groundUp, yaw);
  const scale = a.root.scale.x;
  const home = a.root.position.y;
  const blend = dt ? 1 - Math.exp(-dt * 22.63) : 1;
  let sink = 0;
  for (const leg of legs) {
    const { boot, upper, alpha, beta, target } = leg;
    upper.updateWorldMatrix(false, true);
    target.setFromMatrixPosition(boot.matrixWorld);
    const x = target.x + 0.054 * scale * sin(yaw),
      z = target.z + 0.054 * scale * cos(yaw);
    const up = groundNormal(x, z, 0.181 * scale);
    up.lerp(groundUp, max(0, 0.827 - up.y)).normalize();
    leg.up.lerp(up, leg.started ? blend : 1).normalize();
    const arc = clamp((target.y - home) / scale - 0.151, 0, 0.156);
    const support = bootElevation(a.rig.mesh, leg, scale, bearing);
    const foot = Number.isFinite(support) ? support - 0.121 * scale : surface(x, z);
    const rise = clamp((foot - home) / scale, -0.356, 0.556);
    leg.rise = mix(leg.rise ?? rise, rise, blend);
    leg.started = true;
    target.y = home + (leg.rise + 0.121 + arc) * scale;
    target.applyMatrix4(inv);
    const xz = (upper.position.x - target.x) ** 2 + (upper.position.z - target.z) ** 2;
    const depth = sqrt(max(0.012, (alpha + beta - 0.003) ** 2 - xz));
    sink = max(sink, upper.position.y - target.y - depth);
  }
  sink = min(sink, 0.241);
  hip.position.y -= sink;
  const dip = work.dip.set(0, sink, 0).applyQuaternion(work.first.copy(hip.quaternion).invert());
  for (const { s, upper, shin, boot, target, tilt, alpha, beta, shinAxis, bootAxis } of legs) {
    const axis = target.add(dip).sub(upper.position);
    const span = clamp(axis.length(), abs(alpha - beta) + 0.006, alpha + beta - 0.002);
    axis.normalize();
    const front = work.front.set(0.256 * s, 0, 1);
    front.addScaledVector(axis, -front.dot(axis)).normalize();
    const along = (alpha * alpha - beta * beta + span * span) / (2 * span);
    const knee = work.knee
      .copy(axis)
      .multiplyScalar(along)
      .addScaledVector(front, sqrt(max(0, alpha * alpha - along * along)));
    const low = work.low.copy(axis).multiplyScalar(span).sub(knee);
    const q = work.first.setFromUnitVectors(shinAxis, knee.normalize());
    const k = work.second.setFromUnitVectors(bootAxis, low.normalize());
    upper.quaternion.copy(q);
    shin.quaternion.copy(q).invert().multiply(k);
    boot.quaternion.copy(k).invert().multiply(pivot).multiply(tilt).multiply(bearing);
  }
  soleCorrection(a, dt, -0.075, 0.31);
}
function stanceOnBank(a, n, dt) {
  if (n.lift > 0.06 || dist(n, camera.position) > (lowDetail ? 12 : 23)) return;
  if (n.species === 3 || a.walk) {
    if (n.species === 3) a.rig.bones['hand-1'].quaternion.identity();
    carryOnBank(a, n);
    gatherCloth(a, dt);
    return;
  }
  const beast = n.species != null;
  const scale = a.root.scale.x;
  if (beast) {
    const up = groundNormal(n.x, n.z, 0.916 * scale);
    const tilt = (a.bankUp ??= up.clone());
    tilt.lerp(up, dt ? 1 - Math.exp(-16 * dt) : 1).normalize();
    const normal = tilt.clone();
    if (normal.y < 0.656) normal.y = 0.656;
    normal.normalize();
    a.root.quaternion.premultiply(new T.Quaternion().setFromUnitVectors(groundUp, normal));
    soleCorrection(a, dt, n.species === 2 ? 0 : -0.097 * scale, 0.41 * scale);
  } else {
    standingLegs(a, n, dt);
    carryOnBank(a, n);
    gatherCloth(a, dt);
  }
}

// Find protrusions attached to the palms. On an ascent the tip of carried
// equipment can hit the bank before the toes. Correct the hand and elbow
// without changing the position of the fighter or its combat query.
const handClouds = new WeakMap();
function heldContacts(a) {
  const { mesh: m, bones } = a.rig;
  const g = m.geometry;
  if (!handClouds.has(g)) {
    const p = g.attributes.position,
      index = g.attributes.skinIndex;
    const bySide = [];
    for (const s of [-1, 1]) {
      const key = bones['hand' + s] ? 'hand' + s : 'wrist' + s;
      const slot = m.skeleton.bones.indexOf(bones[key]);
      if (slot < 0) continue;
      const initial = vec().setFromMatrixPosition(m.skeleton.boneInverses[slot]).negate();
      const cells = new Map();
      const pt = vec();
      let radius = 0;
      for (const j of g.index.array) {
        if (index.getX(j) !== slot) continue;
        pt.fromBufferAttribute(p, j);
        const d = pt.distanceToSquared(initial);
        if (d < 0.004) continue;
        const tag = (Math.round(pt.x * 13) * 128 + Math.round(pt.z * 13)) * 128 + Math.round(pt.y * 13);
        const prev = cells.get(tag);
        if (prev == null || p.getY(prev) > pt.y) cells.set(tag, j);
        radius = max(radius, d);
      }
      const held = key === 'wrist-1' && ['queen', 'rogue'].includes(a.rig.asset.key);
      if (cells.size || held)
        bySide.push({
          key,
          held,
          radius: held ? 1.197 : sqrt(radius),
          ids: Uint32Array.from(cells.values()),
        });
    }
    handClouds.set(g, bySide);
  }
  return handClouds.get(g);
}
function carryOnBank(a, n) {
  const m = a.rig.mesh;
  const sockets = heldContacts(a);
  if (!sockets.length) return;
  const point = vec(),
    tip = vec(),
    joint = vec(),
    axis = vec();
  const elbow = new T.Quaternion(),
    rot = new T.Quaternion();
  a.root.updateMatrixWorld(true);
  for (const hand of sockets) {
    const b = a.rig.bones[hand.key];
    for (let iter = 0; iter < 3; iter++) {
      joint.setFromMatrixPosition(b.matrixWorld);
      const space = joint.y - surface(joint.x, joint.z);
      if (space > hand.radius * 1.84 * a.root.scale.x + 0.219) break;
      let top = -Infinity;
      const points = poseSamples(m, hand.ids);
      for (let i = 0; i < hand.ids.length; ++i) {
        sampleContact(m, points, i, point);
        const need = surface(point.x, point.z) - point.y + 0.053;
        if (need > top) {
          top = need;
          tip.copy(point);
        }
      }
      if (hand.held)
        for (const obj of b.children)
          if (obj.visible && obj.isMesh) {
            const topEdge = obj.geometry.attributes.position;
            for (let j = 0; j < topEdge.count; j++) {
              point.fromBufferAttribute(topEdge, j).applyMatrix4(obj.matrixWorld);
              const need = surface(point.x, point.z) - point.y + 0.023;
              if (need > top) {
                top = need;
                tip.copy(point);
              }
            }
          }
      if (top < 0.001) break;
      // Damped least-squares contact. At an almost vertical blade the
      // wrist has no leverage. Share the correction continuously with
      // elbow and shoulder instead of snapping to a different joint.
      const normal = groundNormal(tip.x, tip.z, 0.169);
      const links = hand.key.startsWith('wrist') ? 3 : 2;
      let weight = 0.003;
      let pivot = b;
      for (let k = 0; k < links; k++, pivot = pivot.parent) {
        joint.setFromMatrixPosition(pivot.matrixWorld);
        axis.crossVectors(point.subVectors(tip, joint), normal);
        weight += axis.lengthSq() * (k === 0 ? 1 : k === 1 ? 0.48 : 0.23);
      }
      pivot = b;
      let topJoint = b;
      for (let k = 0; k < links; k++, pivot = pivot.parent) {
        joint.setFromMatrixPosition(pivot.matrixWorld);
        axis.crossVectors(point.subVectors(tip, joint), normal);
        const leverage = axis.length();
        if (leverage < 0.0001) continue;
        pivot.parent.getWorldQuaternion(elbow).invert();
        const step = min(
          0.352,
          (1.08 * top * normal.y * leverage * (k === 0 ? 1 : k === 1 ? 0.48 : 0.23)) / weight
        );
        axis.multiplyScalar(1 / leverage).applyQuaternion(elbow);
        pivot.quaternion.premultiply(rot.setFromAxisAngle(axis, step));
        topJoint = pivot;
      }
      topJoint.updateMatrixWorld(true);
    }
  }
}

const clothTaps = new WeakMap();
function gatherCloth(a, dt) {
  const model = a.rig.asset.key;
  const b = a.rig.bones;
  const joint = b.hem || (model === 'ash' || model === 'iron' ? b.cape : null);
  if (!joint) return;
  const m = a.rig.mesh,
    g = m.geometry;
  let taps = clothTaps.get(g);
  if (!taps) {
    const hook = m.skeleton.bones.indexOf(joint);
    const h = g.attributes.skinIndex,
      v = g.attributes.position;
    const list = new Map();
    for (const j of g.index.array) {
      if (h.getX(j) !== hook || v.getY(j) > 0.738) continue;
      const tile = Math.round(v.getX(j) * 15) * 256 + Math.round(v.getZ(j) * 15);
      const old = list.get(tile);
      if (old == null || v.getY(old) > v.getY(j)) list.set(tile, j);
    }
    taps = Uint32Array.from(list.values());
    clothTaps.set(g, taps);
  }
  const at = vec();
  let fold = 0;
  const points = poseSamples(m, taps);
  for (let iter = 0; iter < 2; iter++) {
    joint.updateWorldMatrix(true, true);
    let correction = 0;
    const anchor = joint.matrixWorld.elements[13];
    for (let j = 0; j < taps.length; ++j) {
      sampleContact(m, points, j, at);
      const stretch = surface(at.x, at.z) + 0.037 - at.y;
      if (stretch > 0) correction = max(correction, stretch / max(0.176, anchor - at.y));
    }
    if (correction < 0.002) break;
    fold = clamp(fold + correction, 0, 0.583);
    joint.scale.y = 1 - fold;
  }
  const lift = dt ? max(fold, mix(a.skirting ?? fold, fold, 1 - Math.exp(-dt * 13))) : fold;
  a.skirting = lift;
  joint.scale.y = 1 - lift;
}
