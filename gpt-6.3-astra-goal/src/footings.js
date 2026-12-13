'use strict';
// Preserve the actual contact with the terrain at ALL three distances.
// A low-resolution hillside can pass below a tree even when the adjacent
// patches join perfectly. Insert the support into the coarse triangulation
// itself so the model never needs a height correction during an LOD swap.
function footholds(w) {
  const n = (FIELD * 2) / 22,
    groups = Array.from({ length: w.land.length }, () => []);
  const pins = [];
  const insert = (x, z, source) => {
    x = Math.fround(x);
    z = Math.fround(z);
    if (abs(x) > FIELD || abs(z) > FIELD) return;
    const k = min(n - 1, floor((x + FIELD) / 22)) + n * min(n - 1, floor((z + FIELD) / 22));
    const point = { x, z, y: Math.fround(altitude(x, z)), source };
    groups[k].push(point);
    pins.push(point);
  };
  for (const t of w.grove.list) insert(t.x, t.z, 'tree');
  const v = vec();
  for (const { members, a } of w.stones.groups.values()) {
    const pos = a.meshes.at(-1).attributes.position;
    for (const rock of members) {
      // Use a real vertex of the reduced shape. On a cliff face this can
      // be several metres away from the model's origin.
      let bottom = Infinity,
        tx = rock.x,
        tz = rock.z;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(rock.model);
        if (abs(v.x) > FIELD || abs(v.z) > FIELD) continue;
        const delta = v.y - altitude(v.x, v.z);
        if (delta < bottom) {
          bottom = delta;
          tx = v.x;
          tz = v.z;
        }
      }
      insert(tx, tz, a.key);
      if (rock.r > 2.02) insert(rock.x, rock.z, 'centre');
    }
  }
  for (const [i, list] of groups.entries()) supportPatch(w, w.land[i], list);
  w.supportPins = pins.length;
}
function supportPatch(w, tile, points) {
  const g = tile.geometry,
    u = tile.userData;
  u.supports = points;
  if (!points.length) {
    u.mid = w.mids;
    u.low = w.far;
    return;
  }
  const p = g.attributes.position;
  const x0 = p.getX(0),
    z0 = p.getZ(0),
    count = p.count;
  const append = [];
  for (const q of points) {
    const x = q.x - x0,
      z = q.z - z0;
    q.index = -1;
    // The full-resolution outer edge is already present in every LOD.
    if (x <= 0 || z <= 0 || x >= 22 || z >= 22) continue;
    const i = floor(x),
      j = floor(z),
      a = i + j * 23;
    const b = x - i,
      c = z - j;
    if (!b && !c) q.index = a;
    else {
      q.index = count + append.length;
      append.push(
        b + c <= 1 ? [a, a + 1, a + 23, 1 - b - c, b, c] : [a + 24, a + 1, a + 23, b + c - 1, 1 - c, 1 - b]
      );
    }
  }
  // Interpolate slope masks, vertex colours and normals from the same
  // triangle used by the height queries and by the full terrain.
  for (const [name, attr] of Object.entries(g.attributes)) {
    const size = attr.itemSize,
      src = attr.array,
      dst = new Float32Array(size * (count + append.length));
    dst.set(src);
    let j = src.length;
    for (const [a, b, c, s, t, r] of append)
      for (let i = 0; i < size; i++) {
        dst[j++] = src[a * size + i] * s + src[b * size + i] * t + src[c * size + i] * r;
      }
    g.setAttribute(name, new T.BufferAttribute(dst, size));
  }
  const pos = g.attributes.position;
  const active = [];
  for (const q of points) {
    if (q.index < 0) continue;
    if (q.index >= count) pos.setXYZ(q.index, q.x, q.y, q.z);
    if (!active.some((t) => t.x === q.x && t.z === q.z)) active.push(q);
  }
  const refine = (indices) => {
    const faces = Array.from(indices.array);
    const cross = (a, b, q) =>
      (pos.getX(b) - pos.getX(a)) * (q.z - pos.getZ(a)) - (pos.getZ(b) - pos.getZ(a)) * (q.x - pos.getX(a));
    for (const q of active) {
      const end = faces.length,
        k = q.index;
      for (let i = 0; i < end; i += 3) {
        const a = faces[i],
          b = faces[i + 1],
          c = faces[i + 2];
        if (k === a || k === b || k === c) continue;
        const left = cross(a, b, q);
        if (left > 0) continue;
        const front = cross(b, c, q);
        if (front > 0) continue;
        const right = cross(c, a, q);
        if (right > 0) continue;
        // If the site falls on an interior edge, split both faces on
        // that edge. Keep exact winding and skip the zero-area half.
        if (!left) {
          faces[i + 1] = k;
          faces.push(k, b, c);
        } else if (!front) {
          faces[i + 2] = k;
          faces.push(a, k, c);
        } else if (!right) {
          faces[i + 2] = k;
          faces.push(k, b, c);
        } else {
          faces[i + 2] = k;
          faces.push(k, b, c, a, k, c);
          break;
        }
      }
    }
    return new T.Uint16BufferAttribute(faces, 1);
  };
  u.mid = refine(w.mids);
  u.low = refine(w.far);
}

// Saves predating the garden pillars and the stone plinths could have
// stopped in a space that is now solid. Test only the new volumes. A rider
// and the lead animal have a single reference position, including in flight.
function restoreFooting(s) {
  const p = s.hero,
    mount = s.herds[s.mounted];
  if (p.launch || p.gliding || mount?.flight) return;
  const x = p.x,
    z = p.z,
    margin = mount ? 0.71 : 0.381;
  const height = walkingSurface(x, z) + (p.lift || 0);
  const occupied = world
    .around(x, z)
    .some(
      (b) =>
        (b.kind === 'mill' ||
          b.kind === 'crag' ||
          b.kind === 'ruin' ||
          b.kind === 'bank' ||
          b.kind === 'sill') &&
        abs(b.x - x) < b.w + margin &&
        abs(b.z - z) < b.d + margin &&
        height < b.top + 0.015
    );
  if (!occupied) return;
  let spot,
    best = Infinity;
  for (let j = 1; j <= 46; j++) {
    const r = 0.288 * j;
    if (r >= best) break;
    for (let k = 0; k < 48; k++) {
      const a = (TAU * k) / 48;
      const u = x + r * sin(a),
        v = z + r * cos(a);
      if (abs(u) >= EDGE || abs(v) >= EDGE || world.near(u, v, margin + 0.127)) continue;
      const y = walkingSurface(u, v),
        wet = waterDepth(u, v);
      const slope =
        Math.hypot(surface(u - 0.16, v) - surface(u + 0.16, v), surface(u, v - 0.16) - surface(u, v + 0.16)) /
        0.32;
      const cost = r + min(2.4, wet) * 0.74 + max(0, slope - 0.57) * 3.76 + 0.092 * abs(height - y);
      if (cost < best) {
        spot = { x: u, z: v };
        best = cost;
      }
    }
  }
  if (!spot) return;
  Object.assign(p, spot, { lift: 0, vy: 0 });
  if (mount) {
    Object.assign(mount, spot, { speed: 0 });
    lineUp(mount, true);
  }
}
