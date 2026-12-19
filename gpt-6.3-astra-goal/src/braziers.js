'use strict';
// Three loose masonry courses on one fixed foot. The same three
// instanced draws are used intact, in flight and after settling.
const drumShape = [
  [0.731, 0.592, 0.48, 0.566],
  [1.307, 0.578, 0.428, 0.491],
  [1.993, 0.814, 0.412, 0.431],
];
function spireStone(i) {
  return geo('belfryRelief' + i, () => {
    const p = group(),
      [, h, r, t] = drumShape[i];
    const grey = i === 0 ? '#76695b' : '#93836c';
    clad(cyl(p, grey, 0, 0, 0, r, t, h, 11), inlay.sandstone);
    for (const sign of [-1, 1]) {
      const radius = (sign > 0 ? r : t) + 0.026;
      clad(
        cyl(p, sign === 1 ? '#796953' : '#594f44', 0, sign * (h * 0.5 - 0.049), 0, radius, radius, 0.071, 11),
        inlay.sandstone
      );
    }
    if (i === 2) {
      clad(cyl(p, '#956f41', 0, 0.152, 0, 0.46, 0.508, 0.114, 11), inlay.beam);
      clad(cyl(p, '#462f22', 0, 0.315, 0, 0.482, 0.326, 0.179, 12), inlay.bark);
      cyl(p, '#211b18', 0, 0.409, 0, 0.376, 0.37, 0.034, 10);
    } else {
      for (let j = 0; j < 6; j++) {
        const g = group(p);
        g.rotation.y = (TAU * j) / 6;
        clad(box(g, '#7a6851', 0, 0, (r + t) * 0.47, 0.113, h * 0.48, 0.077, 0.104), inlay.sandstone);
      }
    }
    return bakeCraft(p).geometry;
  });
}
function ringFloor(w, x, z) {
  const r = Math.hypot(x, z - chimeHill.z);
  let y = surface(x, z);
  if (abs(r - 13.1) < 0.47) y = max(y, w.shelf + 0.095);
  if (abs(r - 13.1) < 0.83)
    for (const item of w.items) {
      if ((item.x - x) ** 2 + (item.z - z) ** 2 < 0.281) y = max(y, w.shelf + 0.46);
    }
  return y;
}
function distantDrum(i) {
  return geo('belfryDistant' + i, () => {
    const p = group(),
      [, h, r, t] = drumShape[i];
    clad(cyl(p, i ? '#93836c' : '#76695b', 0, 0, 0, r, t, h, 7), inlay.sandstone);
    if (i === 2) cyl(p, '#53392b', 0, 0.31, 0, 0.465, 0.374, 0.19, 7);
    return bakeCraft(p).geometry;
  });
}
class FireRing {
  constructor(world, shelf) {
    this.shelf = shelf;
    this.world = world;
    this.items = [];
    this.version = 0;
    this.rock = new T.Object3D();
    this.batches = drumShape.map((_, i) => {
      const m = instances(world.root, spireStone(i), craftMat, 16, true);
      m.instanceMatrix.setUsage(T.DynamicDrawUsage);
      m.frustumCulled = true;
      // Entire ring plus all possible debris trajectories.
      m.boundingSphere = new T.Sphere(vec(chimeHill.x, shelf + 1.35, chimeHill.z), 22.6);
      m.name = 'Чаши звонницы ' + (i + 1);
      return m;
    });
  }
  add(x, z, yaw) {
    const id = this.items.length,
      w = this.world;
    w.block(x, z, 0.51, 0.51, 2.7, 'pillar');
    const block = w.blocks.at(-1);
    block.top = this.shelf + 2.463;
    const flame = w.blazes.at(-1);
    flame.ring = true;
    this.items.push({ id, x, z, yaw, flame, block });
    const stand = this.rock;
    stand.rotation.set(0, yaw, 0);
    for (const [i, m] of this.batches.entries()) {
      stand.position.set(x, this.shelf + drumShape[i][0], z);
      stand.updateMatrix();
      m.setMatrixAt(id, stand.matrix);
      m.count++;
      m.instanceMatrix.needsUpdate = true;
    }
  }
  // Test the posed surface against a cylinder, not the distant end of a
  // bounding box. Only a real contact extinguishes the corresponding lamp.
  strike(view, hunt) {
    const { g, n } = hunt,
      shape = view.contactShape;
    if (!shape || !g.s.bossActive || n.lift > 1.687 || n.dead > 2.167) return;
    const pos = view.wing.body.position,
      records = (g.s.hunt.pillars ??= {});
    let ready = false;
    for (const q of this.items) {
      if (q.broken || records[q.id] || dist(pos, q) > 10.4) continue;
      if (!ready) {
        shape.sample(true);
        ready = true;
      }
      for (let j = 0; j < shape.count; j++) {
        const y = shape.cloud[j * 3 + 1] - this.shelf;
        if (y < 0.39 || y > 2.51) continue;
        const dx = shape.cloud[j * 3] - q.x,
          dz = shape.cloud[j * 3 + 2] - q.z;
        const r = 0.664 - y * 0.045;
        if (dx * dx + dz * dz >= r * r) continue;
        const away = turn(q.yaw, angle(pos, q), 1) - q.yaw;
        records[q.id] = { at: g.s.time, dir: q.yaw + clamp(away, -0.724, 0.724) * 0.428 };
        if (!ui.screen) {
          ui.audio.sample('bump', 0.366, 0.628, clamp(q.x * 0.054, -0.63, 0.63), 0.113);
          ui.audio.rustle(137, 0.47, 0.081);
        }
        g.spark(q, '#ffb34f', 8);
        earthImpact(g, { id: 785 + q.id, species: 3 }, q, 1.2);
        break;
      }
    }
  }
  start(item, record) {
    item.broken = true;
    item.flame.out = true;
    item.flame.item.visible = false;
    item.block.top = this.shelf + 0.443;
    item.block.kind = 'ledge';
    this.version++;
    const r = rng(27443 + item.id * 151);
    return drumShape.map(([h], k) => {
      const angle = record.dir + (k - 1) * 0.678 + (r() - 0.5) * 0.314;
      const distance = 1.219 + 0.756 * k + 0.37 * r();
      const x = item.x + sin(angle) * distance,
        z = item.z + cos(angle) * distance;
      const start = vec(item.x, this.shelf + h, item.z);
      const axis = vec(cos(angle), 0, -sin(angle));
      const end = new T.Quaternion().setFromUnitVectors(groundUp, groundNormal(x, z, 0.39));
      const yaw = new T.Quaternion().setFromAxisAngle(groundUp, item.yaw);
      const spin = (k === 1 ? 0.5 : 1) * PI;
      end.multiply(new T.Quaternion().setFromAxisAngle(axis, spin)).multiply(yaw);
      return {
        life: 1.473 + 0.239 * k,
        start,
        dx: x - start.x,
        dz: z - start.z,
        k,
        angle,
        yaw,
        spin,
        axis,
        end,
        up: 1.193 + 0.32 * k + 0.73 * r(),
        at: record.at,
      };
    });
  }
  // Read the lower envelope of the actual drum, including the bronze rim,
  // over the uneven hillside. Gravity gives the first contact. After it,
  // just two short, damped bounces remain. Rebuild from time after a load.
  sample(piece, t) {
    const { start, dx, dz, k, axis, spin, yaw, up } = piece;
    const obj = this.rock;
    const life = piece.life;
    const u = clamp(t / life, 0, 1),
      slide = 1 - (1 - u) ** 2;
    obj.position.set(start.x + dx * slide, 0, start.z + dz * slide);
    obj.quaternion.setFromAxisAngle(axis, (spin + 0.236) * smooth(0, 0.824, u)).multiply(yaw);
    obj.quaternion.slerp(piece.end, smooth(0.612, 1, u));
    obj.updateMatrix();
    let floorY = -Infinity;
    const v = vec(),
      points = spireStone(k).attributes.position;
    for (let j = 0; j < points.count; j += 1) {
      v.fromBufferAttribute(points, j).applyMatrix4(obj.matrix);
      floorY = max(floorY, ringFloor(this, v.x, v.z) - v.y);
    }
    const curve = start.y + up * t - 4.905 * t * t;
    return { floorY, curve, life };
  }
  move(item, piece, t) {
    const obj = this.rock;
    if (piece.impact == null) {
      for (let j = 1; j <= 43; j++) {
        const q = this.sample(piece, (j * piece.life) / 43);
        if (q.curve <= q.floorY + 0.004 || j === 43) {
          piece.impact = (j * q.life) / 43;
          break;
        }
      }
    }
    const { floorY, curve, life } = this.sample(piece, t);
    let bounce = 0;
    const age = t - piece.impact;
    for (const [start, span] of [
      [0, 0.376],
      [0.376, 0.164],
    ]) {
      const u = age - start;
      if (u > 0 && u < span) bounce = 4.905 * u * (span - u);
    }
    obj.position.y = mix(max(floorY + 0.004, curve) + bounce, floorY + 0.004, smooth(life - 0.21, life, t));
    obj.updateMatrix();
    const m = this.batches[piece.k];
    m.setMatrixAt(item.id, obj.matrix);
    m.instanceMatrix.needsUpdate = true;
    piece.rest = t >= life;
  }
  update(s) {
    const d = dist(chimeHill, camera.position);
    const far = d > (lowDetail ? 31 : 58) + (this.distant ? -2 : 2);
    if (this.distant !== far) {
      this.distant = far;
      for (let i = 0; i < 3; i++) this.batches[i].geometry = far ? distantDrum(i) : spireStone(i);
    }
    const records = s?.hunt?.pillars;
    if (!records) return;
    for (const q of this.items) {
      const drop = records[q.id];
      if (!drop) continue;
      q.pieces ??= this.start(q, drop);
      for (const part of q.pieces) if (!part.rest) this.move(q, part, clamp(s.time - drop.at, 0, 2.37));
    }
  }
}
