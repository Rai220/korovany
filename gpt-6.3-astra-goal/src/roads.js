'use strict';
// Shared road geometry for the route map, the painted path and the elevation
// constraints. At a junction, split both routes at the same survey point.
const smithyShelf = 22.15;
const trailLinks = [
  [
    [-21, -48],
    [-34, -46.64],
    [-35.23, -46.6],
    [-37.73, -44.21],
    [-43.22, -43.31],
    [-48, -43.36],
  ],
  [
    [-21, 48],
    [-34, 46.68],
    [-40, 46.24],
    [-44, 46.37],
    [-48, 46.37],
  ],
  [
    [21, -48],
    [29.34, -38.57],
    [44.92, -38.57],
    [48, -42.446],
  ],
  [
    [21, 48],
    [29.34, 38.57],
    [44.92, 38.57],
    [48, 42.446],
  ],
  [
    [56, 77],
    [56, 89.56],
  ],
  [
    [-22, -22],
    [-18.4, -23.1],
    [-14.5, -26.76],
  ],
  [
    [-80, -56],
    [-83.56, -56],
  ],
].map((row) => row.map(([x, z]) => ({ x, z })));
const branches = trailLinks.flatMap((row) =>
  row.slice(1).map((b, j) => {
    const a = row[j],
      dx = b.x - a.x,
      dz = b.z - a.z;
    return {
      a,
      b,
      dx,
      dz,
      len: dx * dx + dz * dz,
      x0: min(a.x, b.x) - 7,
      z0: min(a.z, b.z) - 7,
      x1: max(a.x, b.x) + 7,
      z1: max(a.z, b.z) + 7,
    };
  })
);
function connectorDistance(x, z) {
  let d2 = 1e6;
  if (abs(x) > 91 || abs(z) > 99) return 1e3;
  for (const s of branches) {
    if (x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) continue;
    const u = clamp(((x - s.a.x) * s.dx + (z - s.a.z) * s.dz) / s.len, 0, 1);
    const a = x - s.a.x - s.dx * u,
      b = z - s.a.z - s.dz * u;
    d2 = min(d2, a * a + b * b);
  }
  return sqrt(d2);
}
// Linear middle with rounded crest and toe. A full-length smoothstep
// raises the steepest grade by 50%, enough to close the eastern pass.
function roadEase(t, bend = 0.146) {
  t = clamp(t, 0, 1);
  const v = 1 / (1 - bend);
  if (t < bend) return (0.5 * v * t * t) / bend;
  if (t > 1 - bend) return 1 - (0.5 * v * (1 - t) * (1 - t)) / bend;
  return v * (t - 0.5 * bend);
}
function postHeight({ x, z }) {
  const f = zoneAt(x, z),
    a = abs(x),
    b = abs(z);
  if (!a && !b) return 0.541;
  if (a === 48) return [3.1, 7.2, 11.9, 4.25][f];
  if (a === 28) return [3.43, 6.91, 9.04, 4.47][f];
  if (a === 69) return [4.48, 7.69, 11.84, 4.95][f];
  if (a === 81) return 2.947;
  if (a === 21 && b === 48) return [7.74, 9.38, 9.61, 6.49][f];
  if (a === 21 && b === 38) return [6.71, 8, 8.61, 5.33][f];
  if (b === 77) return [10.28, 10.63, 14.61, 8.61][f];
  if (b === 65) return [9.18, 10, 13.91, 7.1][f];
  return [6.01, 8.74, 12.87, 5.94][f];
}
function gradedPaths() {
  const seen = new Map();
  const add = (a, b) => {
    if (a.x === b.x && abs(a.x) === 21 && min(abs(a.z), abs(b.z)) < 48 && max(abs(a.z), abs(b.z)) > 48) {
      const mid = { x: a.x, z: Math.sign(a.z) * 48 };
      add(a, mid);
      add(mid, b);
      return;
    }
    const id = [a.x + ',' + a.z, b.x + ',' + b.z].sort().join(':');
    if (seen.has(id)) return;
    const dx = b.x - a.x,
      dz = b.z - a.z;
    seen.set(id, {
      a,
      b,
      dx,
      dz,
      d: dx * dx + dz * dz,
      ya: postHeight(a),
      yb: postHeight(b),
      cross: a.z * b.z < 0,
      diag: (!a.x && !a.z) || (!b.x && !b.z),
    });
  };
  for (const lane of lanes) for (let i = 0; i < lane.length; i++) add(lane[i], lane[(i + 1) % lane.length]);
  return [...seen.values()];
}
const mainDeck = (z) => 0.395 + 0.283 * (1 - (clamp(z, -9.36, 9.36) / 9.36) ** 2);
const brookDeck = (x) => 9.86 + 0.36 * (1 - (clamp(x - brookX(-48), -5.92, 5.92) / 5.92) ** 2);
function deckMargin(x, z) {
  const a = abs(x);
  return max(abs(z) - 9.36, min(a - 6.53, abs(a - 48) - 2.387, abs(a - 81) - 2.24));
}
function brookMargin(x, z) {
  return max(abs(z + 48) - 2.15, abs(x - brookX(-48)) - 5.92);
}
function roadSurface(x, z) {
  const b = abs(z),
    a = abs(x);
  if (b < 12.36) {
    const d = deckMargin(x, z);
    if (d <= 0) return mainDeck(z);
    if (d < 2.97 && (b > 8.13 || (a < 9.5 && b > 3.17))) {
      const side = a < 23 ? 0 : a < 65 ? 48 : 81;
      const span = side === 0 ? 6.53 : side === 48 ? 2.387 : 2.24;
      const tx = Math.sign(x) * clamp(a, side - span, side + span),
        tz = clamp(z, -9.36, 9.36);
      // Fade out only the small height discrepancy at the seam. Fading
      // the whole moving ramp would amplify its steepest derivative.
      const lip = mainDeck(tz) - altitude(tx, tz);
      const blend = side === 0 ? smooth(3.17, 4.1, b) : smooth(8.13, 8.68, b);
      return altitude(x, z) + lip * blend * (1 - smooth(0, 2.97, d));
    }
  }
  if (abs(z + 48) < 5.13) {
    const d = brookMargin(x, z);
    if (d <= 0) return brookDeck(x);
    const mid = brookX(-48);
    if (d < 2.97 && abs(x - mid) > 4.84) {
      const tx = clamp(x, mid - 5.92, mid + 5.92),
        tz = clamp(z, -50.15, -45.85);
      const lip = brookDeck(tx) - altitude(tx, tz);
      return altitude(x, z) + lip * smooth(4.84, 5.86, abs(x - mid)) * (1 - smooth(0, 2.97, d));
    }
  }
  return altitude(x, z);
}
function shapeApproaches() {
  const ridge = brookX(-48);
  for (let z = -87; z <= 96; z++)
    for (let x = -91; x <= 91; x++) {
      const i = x + FIELD + (z + FIELD) * SIDE;
      const a = abs(x),
        b = abs(z),
        f = zoneAt(x, z);
      const ay = [3.1, 7.2, 11.9, 4.25][f];
      let h = relief[i];
      if (a > 15 && a < 32 && abs(b - 48) < 8) {
        const source = postHeight({ x: Math.sign(x) * 21, z: Math.sign(z) * 48 });
        const target = mix(source, ay, roadEase((a - 21) / 8.67, 0.212));
        const u = (1 - smooth(2.43, 7.9, abs(b - 48))) * smooth(15, 20.95, a) * (1 - smooth(29, 32, a));
        h = mix(h, target, u);
      }
      if (b >= 4 && b <= 10 && a >= 4 && a <= 10) {
        // The four diagonals leave the sides of the wide bridge.
        const u = (1 - smooth(6.78, 9.9, a)) * (1 - smooth(7.6, 10, b));
        if (a >= 6 || b >= 8) h = mix(h, mainDeck(z) - 0.019, u);
      }
      if (b >= 8 && b <= 11 && deckMargin(x, z) < 1.54) {
        const strength = (1 - smooth(0.31, 1.54, max(0, deckMargin(x, z)))) * (1 - smooth(9, 11, b));
        h = mix(h, 0.396, strength);
      }
      if (abs(z + 48) < 3.73 && abs(x - ridge) < 8.74 && abs(x - ridge) > 4.74)
        h = mix(h, 9.86, (1 - smooth(6.36, 8.74, abs(x - ridge))) * (1 - smooth(2.14, 3.7, abs(z + 48))));
      if (x > -23 && x < -9 && z < -18 && z > -32) {
        const w = (1 - smooth(1.884, 4.348, connectorDistance(x, z))) * smooth(-23, -19, x);
        h = mix(h, mix(2.784, 3.86, smooth(-22, -15, x)), w);
      }
      if (abs(x - 56) < 8.61 && z >= 77 && z < 97) {
        const k = (1 - smooth(2.46, 8.61, abs(x - 56))) * (1 - smooth(93, 97, z));
        h = mix(h, mix(14.61, smithyShelf, roadEase((z - 77) / 12.33, 0.132)), k);
      }
      if (abs(x - hayloft.x) < 8 && abs(z - hayloft.z) < 7) {
        const margin = max(abs(x - hayloft.x) - 5.19, abs(z - hayloft.z) - 3.99);
        h = mix(h, hayloft.y, 1 - smooth(0.28, 2.51, margin));
      }
      relief[i] = h;
    }
}

// The controller walks the deck, but the renderer also draws both ground
// triangles beneath it. Clip the entire cells crossing the edge (including
// their outside vertices) so no bank can protrude through the planks.
// Preserve the channel below the spans and ease the cut into each ramp.
function fitAbutments(clip = false) {
  const fit = (x, z, margin, deck) => {
    if (margin >= (clip ? 0.83 : 2.85)) return;
    const i = x + FIELD + (z + FIELD) * SIDE;
    const high = deck - 0.043;
    relief[i] = mix(min(relief[i], high), relief[i], smooth(0.83, 2.85, margin));
  };
  for (let z = -12; z <= 12; z++) for (let x = -87; x <= 87; x++) fit(x, z, deckMargin(x, z), mainDeck(z));
  for (let z = -53; z <= -43; z++) for (let x = -14; x <= 5; x++) fit(x, z, brookMargin(x, z), brookDeck(x));
}

// Limit the grade of both triangles, including crossfall and inside
// corners. Move the shoulders preferentially. River beds, the bell yard,
// bridge decks and the built-up parts of the market squares are pinned.
function settleRoadbeds() {
  const edits = [],
    mobile = new Float32Array(relief.length),
    prior = relief.slice();
  for (let z = -90; z < 102; z++)
    for (let x = -95; x <= 95; x++) {
      const i = (z + FIELD) * SIDE + x + FIELD;
      const a = abs(x),
        b = abs(z);
      const track = road(x, z);
      const apron =
        (deckMargin(x, z) < 1.18 && b > 8) ||
        (a < 9 && a > 4 && b > 4 && b < 10) ||
        (brookMargin(x, z) < 1.2 && abs(x - brookX(-48)) > 4.7);
      const protectedArea =
        (bridge(x, z) && !apron) ||
        (passBridge(x, z) && !apron) ||
        Math.hypot(x, z - 69) < 14.38 ||
        (a >= 30 && abs(b - 48) < 7.1 && a < 65) ||
        Math.hypot(x - 56, z - 92) < 2.44;
      const grade = track < 2.17 ? 0.743 : mix(0.743, 0.884, smooth(2.17, 5.86, track));
      if (protectedArea || (!apron && waterInfo(x, z).d < -0.23)) continue;
      mobile[i] = apron ? 0.053 : 0.198 + 0.802 * smooth(0.02, 3.82, track);
      if (track < 5.87 || apron) edits.push(i, grade);
    }
  const correct = (i, x, z, limit) => {
    const dx = relief[x] - relief[i],
      dz = relief[z] - relief[i];
    const slope2 = dx * dx + dz * dz;
    if (slope2 <= limit * limit) return;
    if (!mobile[x] || !mobile[z]) return;
    const length = sqrt(slope2);
    const sum = dx + dz;
    const scale =
      ((length - limit) * length * 0.853) /
      (mobile[i] * sum * sum + mobile[x] * dx * dx + mobile[z] * dz * dz);
    relief[i] += scale * mobile[i] * sum;
    relief[x] -= scale * mobile[x] * dx;
    relief[z] -= scale * mobile[z] * dz;
  };
  for (let sweep = 0; sweep < 28; sweep++) {
    for (let j = 0; j < edits.length; j += 2) {
      const p = sweep % 2 ? edits.length - 2 - j : j;
      const i = edits[p],
        target = edits[p + 1];
      correct(i, i + 1, i + SIDE, target);
      correct(i, i - 1, i - SIDE, target);
    }
    fitAbutments(true);
  }
  // Retain the natural mountain beyond the cut. A hard edge on the
  // relaxation stencil would push material into a cliff at the shoulder.
  for (let i = 0; i < relief.length; i++)
    if (relief[i] !== prior[i]) {
      const x = (i % SIDE) - FIELD,
        z = floor(i / SIDE) - FIELD;
      const distance = road(x, z);
      relief[i] = mix(relief[i], prior[i], smooth(4.251, 6.16, distance));
    }
}
