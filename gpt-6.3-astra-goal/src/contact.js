'use strict';
// Ground contacts for meshes bound by JointMap. One support set is shared
// by all characters wearing the same rig. Keep the extremes in hand, foot,
// head and armour space, including isolated vertices at the ends of props.
// The settled pose is checked once against every referenced vertex.
const contactHulls = new WeakMap();
function supportHull(geometry) {
  const cache = contactHulls.get(geometry);
  if (cache) return cache;
  const { position, skinIndex, skinWeight } = geometry.attributes;
  const raw = position.array;
  const id = skinIndex?.array,
    wt = skinWeight?.array;
  const seen = new Uint8Array(position.count);
  const owner = new Uint8Array(position.count);
  const full = [];
  const bounds = [];
  // Keep a subset per joint, including the middle of a long surface.
  // A hill crest may touch a shin well before it reaches a toe.
  const cells = new Map();
  const table = geometry.index?.array;
  for (let k = 0; k < (table?.length ?? position.count); k++) {
    const j = table ? table[k] : k;
    if (seen[j]) continue;
    seen[j] = 1;
    full.push(j);
    let major = 0;
    if (id) {
      const a = j * 4;
      for (let c = 1; c < 4; c++) if (wt[a + c] > wt[a + major]) major = c;
      owner[j] = id[a + major];
    }
    const b = owner[j];
    if (!bounds[b]) bounds[b] = { score: new Float32Array(26).fill(-Infinity), pick: new Uint32Array(26) };
    const v = bounds[b];
    const x = raw[j * 3],
      y = raw[j * 3 + 1],
      z = raw[j * 3 + 2];
    let cursor = 0;
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (let dz = -1; dz <= 1; dz++) {
          if (!dx && !dy && !dz) continue;
          const d = x * dx + y * dy + z * dz;
          if (d > v.score[cursor]) {
            v.score[cursor] = d;
            v.pick[cursor] = j;
          }
          cursor++;
        }
    const key = ((b * 256 + Math.round(x * 5)) * 256 + Math.round(y * 5)) * 256 + Math.round(z * 5);
    if (!cells.has(key)) cells.set(key, j);
  }
  const hull = new Set(cells.values());
  for (const v of bounds) if (v) for (const i of v.pick) hull.add(i);
  const record = { raw, id, wt, owner, full: new Uint32Array(full), sparse: new Uint32Array(hull) };
  contactHulls.set(geometry, record);
  return record;
}
const groundUp = vec(0, 1, 0);
function groundNormal(x, z, reach = 0.47) {
  const normal = vec(
    surface(x - reach, z) - surface(x + reach, z),
    2 * reach,
    surface(x, z - reach) - surface(x, z + reach)
  ).normalize();
  // Ignore the vertical sides of bridge abutments.
  if (normal.y < 0.42) normal.y = 0.42;
  return normal.normalize();
}
class ContactShape {
  constructor(a) {
    this.actor = a;
    this.model = a.rig.mesh;
    const skeleton = this.model.skeleton;
    this.primary = supportHull(this.model.geometry);
    // Coarse topology can put a heel below the detailed sole. Use one
    // support height for the whole life of the body across camera changes.
    this.variants = a.body
      ? a.rig.asset.meshes.filter((g) => g !== this.model.geometry).map(supportHull)
      : [];
    this.matrix = new T.Matrix4();
    this.palette = new Float32Array(16 * skeleton.bones.length);
    this.fittings = [];
    this.touches = skeleton.bones.map((b) => ({ name: b.name, lift: -Infinity, point: vec() }));
    const main = this.model;
    let count = this.primary.sparse.length;
    // Include helmet crests, gauntlets, the bull's yoke and the travellers'
    // individually fitted equipment. Skip light sprites and hidden wards.
    main.traverseVisible((o) => {
      if (
        o === main ||
        !o.isMesh ||
        o.isSkinnedMesh ||
        !o.geometry?.attributes.position ||
        o.material?.opacity < 0.4 ||
        o.material?.blending === T.AdditiveBlending
      )
        return;
      let parent = o.parent;
      while (parent && !parent.isBone) parent = parent.parent;
      const bone = skeleton.bones.indexOf(parent);
      if (bone < 0) return;
      const points = supportHull(o.geometry);
      count += points.sparse.length;
      this.fittings.push({ o, bone, points });
    });
    this.cloud = new Float32Array(count * 3);
    this.part = new Uint8Array(count);
    this.count = 0;
  }
  // Reconstruct linear blend skinning directly in world coordinates.
  // JointMap binds all meshes at the identity. No geometry is rewritten.
  paletteForPose() {
    const { bones, boneInverses } = this.model.skeleton;
    this.actor.root.updateMatrixWorld(true);
    for (let i = 0; i < bones.length; i++)
      this.matrix.multiplyMatrices(bones[i].matrixWorld, boneInverses[i]).toArray(this.palette, 16 * i);
  }
  collect(src, all = false, rigid = null, tag = 0, store = false) {
    const { raw, id, wt, owner } = src;
    const ids = all ? src.full : src.sparse;
    const palette = rigid || this.palette;
    let depth = -Infinity;
    let at = this.count;
    for (let k = 0; k < ids.length; k++) {
      const i = ids[k],
        a = 3 * i;
      const x = raw[a],
        y = raw[a + 1],
        z = raw[a + 2];
      let px = 0,
        py = 0,
        pz = 0;
      if (rigid) {
        px = palette[0] * x + palette[4] * y + palette[8] * z + palette[12];
        py = palette[1] * x + palette[5] * y + palette[9] * z + palette[13];
        pz = palette[2] * x + palette[6] * y + palette[10] * z + palette[14];
      } else {
        const h = i * 4;
        for (let b = h; b < h + 4; b++) {
          const w = wt[b];
          if (w === 0) continue;
          const j = id[b] * 16;
          px += w * (palette[j] * x + palette[j + 4] * y + palette[j + 8] * z + palette[j + 12]);
          py += w * (palette[j + 1] * x + palette[j + 5] * y + palette[j + 9] * z + palette[j + 13]);
          pz += w * (palette[j + 2] * x + palette[j + 6] * y + palette[j + 10] * z + palette[j + 14]);
        }
      }
      const contact = surface(px, pz) - py;
      depth = max(depth, contact);
      if (store) {
        const joint = rigid ? tag : owner[i];
        this.cloud[3 * at] = px;
        this.cloud[3 * at + 1] = py;
        this.cloud[3 * at + 2] = pz;
        this.part[at++] = joint;
        const foot = this.touches[joint];
        if (contact > foot.lift) {
          foot.lift = contact;
          foot.point.set(px, py, pz);
        }
      }
    }
    this.count = at;
    return depth;
  }
  sample(store = false, all = false) {
    this.paletteForPose();
    if (store) for (const hit of this.touches) hit.lift = -Infinity;
    this.count = 0;
    let lift = this.collect(this.primary, all, null, 0, store);
    if (all && !store) for (const low of this.variants) lift = max(lift, this.collect(low, true));
    for (const o of this.fittings)
      if (o.o.visible) lift = max(lift, this.collect(o.points, all, o.o.matrixWorld.elements, o.bone, store));
    return lift;
  }
  // Find a low, supported position for the trunk. Tilt around its centre
  // of mass so the contact under a single shoulder cannot lift both boots.
  // The cost uses the actual terrain triangles under the new orientation.
  balance(mask, step) {
    const a = this.actor;
    const x0 = a.root.position.x,
      y0 = a.root.position.y,
      z0 = a.root.position.z;
    const cloud = this.cloud;
    const up = groundUp.clone().applyQuaternion(a.root.quaternion);
    const east = vec(up.y, -up.x, 0).normalize();
    const north = vec().crossVectors(east, up);
    const change = new T.Quaternion(),
      axis = vec(),
      test = new T.Matrix4();
    let best = Infinity;
    const chosen = new T.Quaternion();
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ]) {
      axis.copy(east).multiplyScalar(u).addScaledVector(north, v);
      if (u || v) change.setFromAxisAngle(axis.normalize(), step);
      else change.identity();
      const m = test.makeRotationFromQuaternion(change).elements;
      let top = -Infinity;
      for (let i = 0; i < this.count; ++i) {
        if (mask && !mask[this.part[i]]) continue;
        const x = cloud[3 * i] - x0,
          y = cloud[3 * i + 1] - y0,
          z = cloud[3 * i + 2] - z0;
        const a = m[0] * x + m[4] * y + m[8] * z + x0;
        const b = m[1] * x + m[5] * y + m[9] * z + y0;
        const c = m[2] * x + m[6] * y + m[10] * z + z0;
        top = max(top, surface(a, c) - b);
        if (top >= best) break;
      }
      if (top < best) {
        best = top;
        chosen.copy(change);
      }
    }
    a.root.quaternion.premultiply(chosen);
  }
}

// Let broad carried objects tip onto a face instead of propping up a
// shoulder on their edge. The wrist can twist around its forearm and the
// forearm can settle at the elbow. Test both sides of a local minimum.
function restHands(f, step) {
  const a = f.actor,
    shape = f.shape;
  const bones = a.rig.mesh.skeleton.bones;
  const core = f.core;
  let heel = -Infinity;
  for (const [i, c] of shape.touches.entries()) if (core[i]) heel = max(heel, c.lift);
  for (const key of f.kind === 3 ? ['hand-1'] : ['wrist-1', 'wrist1']) {
    const q = a.rig.bones[key];
    if (!q) continue;
    const id = bones.indexOf(q),
      points = [];
    const origin = vec().setFromMatrixPosition(q.matrixWorld);
    let longest = 0;
    for (let i = 0; i < shape.count; i++)
      if (shape.part[i] === id) {
        const pt = vec()
          .fromArray(shape.cloud, 3 * i)
          .sub(origin);
        longest = max(longest, pt.lengthSq());
        points.push(pt);
      }
    if (longest < 0.033 || points.length < 4) continue;
    const up = groundNormal(origin.x, origin.z, 0.427);
    const fore = vec().setFromMatrixPosition(q.parent.matrixWorld).sub(origin).normalize();
    const axes = [
      fore,
      vec().crossVectors(fore, up).normalize(),
      vec(up.y, -up.x, 0).normalize(),
      vec(0, up.z, -up.y).normalize(),
    ];
    const turn = new T.Quaternion(),
      chosen = new T.Quaternion(),
      test = vec();
    let cost = Infinity;
    for (const i of [0, -1, 1, -2, 2, -3, 3, -4, 4]) {
      if (!i) turn.identity();
      else turn.setFromAxisAngle(axes[abs(i) - 1], step * Math.sign(i));
      let bottom = Infinity,
        high = -Infinity,
        sum = 0;
      for (const p of points) {
        test.copy(p).applyQuaternion(turn).add(origin);
        const gap = test.y + heel - surface(test.x, test.z);
        high = max(high, gap);
        bottom = min(bottom, gap);
        sum += gap;
      }
      const score = high * 0.63 + (sum / points.length) * 0.54 + max(0, -bottom) * 2.36;
      if (score < cost) {
        cost = score;
        chosen.copy(turn);
      }
    }
    const local = new T.Quaternion().setFromRotationMatrix(
      new T.Matrix4().extractRotation(q.parent.matrixWorld)
    );
    q.quaternion.premultiply(local.clone().invert().multiply(chosen).multiply(local));
  }
}

// Skew the soft contact at the feet with the earth instead of intersecting
// a horizontal plane with a slope. The main directional light remains
// responsible for the long, cast shadow.
function heelShade(patch, x, z, width = 0.415) {
  const m = patch.userData;
  if (m.heelX != null && abs(m.heelX - x) + abs(m.heelZ - z) < 0.039) return;
  m.heelX = x;
  m.heelZ = z;
  const up = groundNormal(x, z, width);
  patch.quaternion.setFromUnitVectors(groundUp, up);
  patch.rotateX(-PI / 2);
}
const fallenShade = new T.MeshBasicMaterial({
  color: 0x160f0b,
  transparent: true,
  depthWrite: false,
  vertexColors: true,
  side: T.DoubleSide,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -1,
});
fallenShade.forceSinglePass = true;
// A soft footprint built from the real contacts of this pose. Instead of
// a rectangular decal spanning thin air the mesh samples the bank, ramp
// or bridge under every corner. The last frame is reused while at rest.
function landingShade(f, lift) {
  const map = f.actor.contact;
  if (!map.geometry.userData.shared) map.geometry.dispose();
  const n = 22;
  const mesh = new T.PlaneGeometry(1, 1, n, n);
  const positions = mesh.attributes.position;
  const colors = new Float32Array(positions.count * 4).fill(1);
  mesh.setAttribute('color', new T.BufferAttribute(colors, 4));
  map.quaternion.identity();
  map.scale.setScalar(1);
  map.material = fallenShade;
  map.geometry = mesh;
  const d = f.size;
  const spots = [];
  let radius = 1.42 * d;
  for (const hit of f.shape.touches) {
    if (!Number.isFinite(hit.lift)) continue;
    const gap = max(0, lift - hit.lift) / d;
    if (gap > 0.47) continue;
    const dx = hit.point.x - f.end.x,
      dz = hit.point.z - f.end.z;
    const width = (/chest|hip|base|spine|trunk|abdomen/.test(hit.name) ? 0.57 : 0.31) * d;
    const extent = width * 1.32;
    radius = max(radius, max(abs(dx), abs(dz)) + extent);
    spots.push({ dx, dz, w: 1 / (extent * extent), strength: 0.476 / (1 + 4 * gap) });
  }
  const ink = new Float32Array(positions.count);
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i) * radius * 2,
      z = positions.getY(i) * radius * 2;
    let value = 0;
    for (const s of spots) {
      const r = ((x - s.dx) ** 2 + (z - s.dz) ** 2) * s.w;
      if (r < 1) value += s.strength * (1 - r) ** 3;
    }
    ink[i] = 0.823 * (1 - Math.exp(-value));
    positions.setXYZ(i, x, 0, z);
  }
  mesh.boundingSphere = new T.Sphere(vec(), radius * 2.26);
  f.shade = { ink, radius };
}
function placeLandingShade(f, phase) {
  const { actor: a, shade } = f;
  const mesh = a.contact.geometry,
    pt = mesh.attributes.position,
    rgba = mesh.attributes.color;
  const root = a.root.position;
  const y = surface(root.x, root.z);
  a.contact.position.set(root.x, y, root.z);
  const k = smooth(0.217, 0.991, phase);
  for (let i = 0; i < pt.count; i++) {
    const x = pt.getX(i),
      z = pt.getZ(i);
    pt.setY(i, surface(x + root.x, z + root.z) - y + 0.019);
    const r = clamp(1 - (x * x + z * z) / (0.91 * f.size * f.size), 0, 1);
    rgba.setW(i, mix(0.31 * r * r, shade.ink[i], k));
  }
  pt.needsUpdate = rgba.needsUpdate = true;
}

// A long appendage must yield before it can lever the whole trunk off the
// floor. Apply a local angular impulse along the contact normal. Corrections
// are computed from the current pose, so replay and dropped frames agree.
function foldAgainstEarth(shape, sockets, passes = 3) {
  const delta = vec(),
    axis = vec(),
    parent = new T.Quaternion(),
    bend = new T.Quaternion(),
    space = new T.Matrix4();
  for (let j = 0; j < passes; j++) {
    if (shape.sample(true) < 0.003) break;
    let changed = false;
    for (const { joint, tags, strength, limit } of sockets) {
      let value = 0,
        hit;
      for (const id of tags) {
        const contact = shape.touches[id];
        if (contact.lift > value) {
          hit = contact.point;
          value = contact.lift;
        }
      }
      if (!hit || value < 0.004) continue;
      delta.setFromMatrixPosition(joint.matrixWorld).sub(hit).negate();
      const n = groundNormal(hit.x, hit.z, 0.205);
      axis.crossVectors(delta, n);
      const arm = axis.length();
      if (arm < 0.047) continue;
      parent.setFromRotationMatrix(space.extractRotation(joint.parent.matrixWorld)).invert();
      const angle = min(limit, Math.atan2((value + 0.009) * n.y, arm) * strength);
      bend.setFromAxisAngle(
        axis
          .multiplyScalar(1 / arm)
          .applyQuaternion(parent)
          .normalize(),
        angle
      );
      joint.quaternion.premultiply(bend);
      changed = true;
    }
    if (!changed) break;
  }
}
function groundHinges(shape, records) {
  const bones = shape.model.skeleton.bones;
  return records
    .map(([name, strength, limit, ...keys]) => ({
      joint: shape.actor.rig.bones[name],
      strength,
      limit,
      tags: bones.map((b, i) => (keys.includes(b.name) ? i : -1)).filter((i) => i >= 0),
    }))
    .filter((q) => q.joint && q.tags.length);
}
