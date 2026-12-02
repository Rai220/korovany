'use strict';

// A probe carries the proposed displacement. Its signed clearance orders positions even
// inside a collider: an outgoing step can then undo an overlap without teleporting.
function walkContactBlocks(now, before, radius, nx, nz, contact) {
  if (now >= radius) return false;
  if (!contact) return true;
  if (before < radius && now > before + 1e-8 && nx * contact.dx + nz * contact.dz >= -1e-10) return false;
  const length = Math.hypot(nx, nz);
  contact.nx = length ? nx / length : 0;
  contact.nz = length ? nz / length : 0;
  contact.hit = before > radius ? (before - radius) / Math.max(1e-8, before - now) : 0;
  return true;
}

function walkBoxDistance(x, z, hx, hz) {
  const ax = Math.abs(x) - hx,
    az = Math.abs(z) - hz;
  return Math.hypot(Math.max(0, ax), Math.max(0, az)) + Math.min(0, Math.max(ax, az));
}

function walkBoxBlocks(x, z, hx, hz, radius, contact) {
  const ax = Math.abs(x) - hx,
    az = Math.abs(z) - hz;
  if (ax >= radius || az >= radius) return false;
  const now = walkBoxDistance(x, z, hx, hz);
  if (now >= radius || !contact) return now < radius;
  const ox = x - contact.dx,
    oz = z - contact.dz;
  const bx = Math.abs(ox) - hx,
    bz = Math.abs(oz) - hz;
  const inside = bx <= 0 && bz <= 0;
  const nx = (Math.sign(ox) || Math.sign(contact.dx) || 1) * (inside ? Number(bx >= bz) : Math.max(0, bx));
  const nz = (Math.sign(oz) || Math.sign(contact.dz) || 1) * (inside ? Number(bz > bx) : Math.max(0, bz));
  return walkContactBlocks(now, walkBoxDistance(ox, oz, hx, hz), radius, nx, nz, contact);
}

function walkDiscBlocks(x, z, radius, contact) {
  if (x * x + z * z >= radius * radius) return false;
  if (!contact) return true;
  const ox = x - contact.dx,
    oz = z - contact.dz;
  return walkContactBlocks(Math.hypot(x, z), Math.hypot(ox, oz), radius, ox, oz, contact);
}

// For a rotated convex load, a harness or a fence segment, sample its actual footprint
// only after a hit. The gradient points away from the obstacle at the player's boot.
function walkFieldBlocks(x, z, r, clearance, contact) {
  const now = clearance(x, z);
  if (now >= r || !contact) return now < r;
  const ox = x - contact.dx,
    oz = z - contact.dz;
  const nx = clearance(ox + 0.01, oz) - clearance(ox - 0.01, oz);
  const nz = clearance(ox, oz + 0.01) - clearance(ox, oz - 0.01);
  return walkContactBlocks(now, clearance(ox, oz), r, nx, nz, contact);
}

// A boot samples a fixed length of slope, including at the first tiny step of a
// sprint. A per-frame height tolerance would let sufficiently small steps climb any wall.
function walkGradeAllows(x, z, nx, nz, floor, grade, lip, limitDescent, contact) {
  const dx = nx - x,
    dz = nz - z,
    length = Math.hypot(dx, dz);
  if (length < 1e-8) return true;
  const span = Math.max(0.28, length),
    reach = (0.5 * (span - length)) / length;
  const rise = floor(nx + dx * reach, nz + dz * reach) - floor(x - dx * reach, z - dz * reach);
  const change = limitDescent ? Math.abs(rise) : rise;
  if (change <= grade * span + lip) return true;
  if (contact) {
    const gx = floor(nx - 0.11, nz) - floor(nx + 0.11, nz);
    const gz = floor(nx, nz - 0.11) - floor(nx, nz + 0.11);
    const g = Math.hypot(gx, gz);
    if (g) {
      contact.nx = (Math.sign(rise) * gx) / g;
      contact.nz = (Math.sign(rise) * gz) / g;
      // A push into a steep face should stop. Only a grazing approach can carry the boot
      // along its contour; otherwise the solver would invent a lateral climb.
      if ((contact.nx * dx + contact.nz * dz) / length < -0.58) {
        contact.nx = -dx / length;
        contact.nz = -dz / length;
      }
      contact.hit = 0;
    }
  }
  return false;
}

function walkSlideStep(p, dx, dz, allowed, c) {
  function take(sx, sz) {
    if (Math.abs(sx) + Math.abs(sz) < 1e-9) return false;
    c.dx = sx;
    c.dz = sz;
    c.nx = c.nz = c.hit = 0;
    if (!allowed(p.x + sx, p.z + sz, c)) return false;
    p.x += sx;
    p.z += sz;
    return true;
  }
  if (take(dx, dz)) return;
  const { nx, nz } = c;
  if (!nx && !nz) {
    take(dx, 0);
    take(0, dz);
    return;
  }
  // First advance to contact. Spend the rest of this very step on its tangent.
  const fraction = Math.min(0.995, Math.max(0, c.hit - 0.001));
  const consumed = fraction > 0.001 && take(dx * fraction, dz * fraction) ? fraction : 0;
  const dot = Math.min(0, dx * nx + dz * nz);
  take((dx - dot * nx) * (1 - consumed), (dz - dot * nz) * (1 - consumed));
}
