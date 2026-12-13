'use strict';
// Bank rock is separate from the terrain height field. Rasterise the top of
// its actual triangles once. A single box around the waterfall would also
// seal the pool, the shallow fords and the ledges at the sides.
let bankSills;
function formSills(w) {
  if (!bankSills) {
    bankSills = [];
    for (const fall of w.river.cascades) {
      const size = 0.381;
      const radius = fall.half + 10.691;
      const span = Math.ceil((2 * radius) / size) + 1;
      const cells = new Float32Array(span * span).fill(-1e4);
      const x0 = fall.origin.x - radius,
        z0 = fall.origin.z - radius;
      const project = (geometry, transform) => {
        const index = geometry.index?.array,
          points = geometry.attributes.position;
        const p = vec(),
          verts = new Float32Array(points.count * 3);
        for (let k = 0; k < points.count; k++) {
          p.fromBufferAttribute(points, k);
          if (transform) p.applyMatrix4(transform);
          verts[k * 3] = (p.x - x0) / size;
          verts[k * 3 + 1] = p.y;
          verts[k * 3 + 2] = (p.z - z0) / size;
        }
        for (let k = 0, n = index ? index.length : points.count; k < n; k += 3) {
          const a = (index ? index[k] : k) * 3,
            b = (index ? index[k + 1] : k + 1) * 3,
            c = (index ? index[k + 2] : k + 2) * 3;
          const x = verts[a],
            z = verts[a + 2],
            y = verts[a + 1];
          const dx = verts[b] - x,
            dz = verts[b + 2] - z;
          const ex = verts[c] - x,
            ez = verts[c + 2] - z;
          const det = dx * ez - ex * dz;
          if (abs(det) < 0.00001) continue;
          const x1 = max(0, Math.ceil(x + min(0, dx, ex)));
          const x2 = min(span - 1, floor(x + max(0, dx, ex)));
          const z1 = max(0, Math.ceil(z + min(0, dz, ez)));
          const z2 = min(span - 1, floor(z + max(0, dz, ez)));
          for (let j = z1; j <= z2; j++)
            for (let i = x1; i <= x2; i++) {
              const u = ((i - x) * ez - (j - z) * ex) / det;
              const v = ((j - z) * dx - (i - x) * dz) / det;
              if (u < -0.0001 || v < -0.0001 || u + v > 1.0001) continue;
              const height = y + u * (verts[b + 1] - y) + v * (verts[c + 1] - y);
              const key = j * span + i;
              if (height > cells[key]) cells[key] = height;
            }
        }
      };
      project(fall.shell.geometry);
      for (const [mesh, matrix] of fall.banks) project(mesh, matrix);
      // Exclude submerged detail and any cell already inside the ground.
      // Merge horizontal runs with similar height for the existing grid.
      for (let j = 0; j < span; j++) {
        const z = z0 + j * size;
        let level = -1e4,
          start = -1;
        for (let i = 0; i <= span; i++) {
          const x = x0 + i * size;
          let h = i === span ? -1e4 : cells[j * span + i];
          if (h > -100) {
            const floorY = altitude(x, z),
              water = waterInfo(x, z);
            if (
              h < max(floorY + 0.403, water.d < 0.1 ? water.level - 0.42 : floorY) ||
              road(x, z) < 2.127 ||
              w.doors.some((q) => dist(q, { x, z }) < 2.18)
            )
              h = -1e4;
          }
          if (start >= 0 && abs(h - level) > 0.192) {
            const width = (i - start) * size;
            const center = x0 + 0.5 * (i - 1 + start) * size;
            bankSills.push([center, z, 0.5 * width, 0.5 * size, level - altitude(center, z)]);
            start = -1;
          }
          if (start < 0 && h > -100) {
            level = h;
            start = i;
          }
        }
      }
    }
  }
  for (const v of w.river.cascades) {
    delete v.banks;
    // The stone behind the jets is partly underwater. Its face must
    // stop a swimmer from travelling vertically up the falling stream.
    const axis = v.falling.geometry.attributes.chute;
    const dx = axis.getX(0),
      dz = axis.getY(0);
    const x = v.origin.x - 0.811 * dx,
      z = v.origin.z - 0.811 * dz;
    const height = v.origin.y + 0.915 * v.H + 0.17;
    w.block(x, z, dx ? 0.897 : v.half, dz ? 0.897 : v.half, height - altitude(x, z), 'sill');
  }
  for (const box of bankSills) w.block(...box, 'bank');
}
