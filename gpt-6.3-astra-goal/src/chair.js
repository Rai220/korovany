'use strict';
// Rizzi carries the folding seat under the saddle. It unfolds after the leg
// wound is treated and folds automatically when she mounts or goes for a swim.
function chairReady(g) {
  const p = g.p;
  return p.wounds.leg === 1 && !g.mount && !p.swimming && !p.launch && !p.gliding && !g.travelMove;
}
function wheelchair(g) {
  return chairReady(g) && !g.p.bleed && !g.p.chairFolded;
}
function buildChair(h) {
  const root = group(h.root);
  h.seat = root;
  h.wheels = [];
  root.visible = false;
  const bronze = '#cc8233',
    gold = '#ffe099',
    wood = '#583e38',
    teal = '#188793',
    ink = '#202235';
  rigid(root, 'folding-seat', (p) => {
    box(p, wood, 0, 0.482, 0, 0.508, 0.069, 0.551);
    box(p, teal, 0, 0.538, 0.024, 0.497, 0.07, 0.518);
    box(p, wood, 0, 0.731, -0.227, 0.522, 0.491, 0.057, -0.09);
    box(p, teal, 0, 0.764, -0.222, 0.455, 0.512, 0.078, -0.09);
    for (const s of [-1, 1]) {
      line3(
        p,
        gold,
        [
          [s * 0.145, 0.641, -0.287],
          [0, 0.747, -0.302],
          [s * 0.099, 0.853, -0.314],
          [0, 0.936, -0.327],
        ],
        [0.01, 0.02, 0.014, 0.01]
      );
      rod(p, bronze, [s * 0.248, 0.223, -0.071], [s * 0.248, 0.964, -0.269], 0.019);
      rod(p, bronze, [s * 0.251, 0.523, 0.135], [s * 0.251, 0.091, 0.454], 0.018);
      rod(p, bronze, [s * 0.251, 0.377, -0.036], [s * 0.251, 0.536, 0.152], 0.023);
      rod(p, bronze, [s * 0.249, 0.447, 0.221], [s * 0.249, 0.717, 0.117], 0.014);
      box(p, wood, s * 0.253, 0.717, 0.013, 0.054, 0.049, 0.349);
      box(p, teal, s * 0.253, 0.747, 0.014, 0.062, 0.022, 0.324);
      cyl(p, ink, s * 0.219, 0.097, 0.364, 0.086, 0.086, 0.048, 12).rotation.z = PI / 2;
      cyl(p, gold, s * 0.243, 0.096, 0.364, 0.051, 0.051, 0.054, 12).rotation.z = PI / 2;
    }
    box(p, ink, 0, 0.106, 0.483, 0.443, 0.031, 0.252);
    box(p, bronze, 0, 0.092, 0.496, 0.471, 0.028, 0.275);
  });
  for (const s of [-1, 1]) {
    const q = group(root, s * 0.31, 0.347, -0.047);
    h.wheels.push(q);
    rigid(q, 'fold-wheel' + s, (p) => {
      for (const [rad, thick, color, dx] of [
        [0.315, 0.033, ink, 0],
        [0.288, 0.016, bronze, 0.017],
        [0.269, 0.014, gold, 0.047],
      ]) {
        const rim = mesh(
          p,
          geo('seatRim' + rad, () => new T.TorusGeometry(rad, thick, 6, 28)),
          color,
          s * dx
        );
        rim.rotation.y = PI / 2;
      }
      for (let j = 0; j < 14; j++) {
        let a = (j * TAU) / 14;
        rod(p, bronze, [0, 0, 0], [0, 0.315 * sin(a), 0.315 * cos(a)], 0.006, 0.008, 4);
      }
      cyl(p, bronze, 0, 0, 0, 0.066, 0.066, 0.139, 12).rotation.z = PI / 2;
      rock(p, '#46f1d7', s * 0.079, 0, 0, 0.041);
    });
  }
}
function carePose(h, g, p) {
  h.seat.visible = wheelchair(g);
  if (!chairReady(g)) return;
  const a = h.avatar,
    c = h.motion;
  const { torso, upperLeg, lowerLeg, foot, arm } = RizziRig.rig;
  const roll = g.chairTurn || 0,
    drive = min(1, c.speed * 0.54),
    phase = roll * 0.664;
  const hips = a.bone('hips');
  hips.position.set(0, h.seat.visible ? 0.651 : 0.44, 0);
  a.blendBone('hips', torso(0.083), 1);
  for (const [s, k] of [
    ['left', 1],
    ['right', -1],
  ]) {
    if (h.seat.visible) {
      a.blendBone(s + 'UpperLeg', upperLeg(s, { out: 0.1, fwd: 1.48 }), 1);
      a.blendBone(s + 'LowerLeg', lowerLeg(1.283), 1);
      a.blendBone(s + 'Foot', foot(0.111), 1);
    } else {
      a.blendBone(s + 'UpperLeg', upperLeg(s, { out: 0.22, fwd: 0.39 + k * 0.46 * drive * sin(phase) }), 1);
      a.blendBone(s + 'LowerLeg', lowerLeg(1.79), 1);
      a.blendBone(s + 'Foot', foot(0.43), 1);
    }
  }
  if (h.seat.visible) {
    for (const q of h.wheels) q.rotation.x = roll;
    a.blendBone('spine', torso(0.1 + 0.148 * drive * sin(phase)), 1);
    a.blendBone('chest', torso(0.061), 1);
    a.blendBone('neck', torso(-0.066), 1);
  } else {
    a.blendBone('spine', torso(0.64), 1);
    a.blendBone('chest', torso(0.431), 1);
    a.blendBone('neck', torso(-0.381), 1);
  }
  a.root.updateMatrixWorld(true);
  for (const [s, k] of [
    ['left', 1],
    ['right', -1],
  ]) {
    if (h.seat.visible) {
      const v = 0.59 * sin(phase) * drive + 0.383;
      wrist(h, s, k * 0.326, 0.424 + 0.249 * cos(v), 0.017 + 0.281 * sin(v), 1, -0.17);
    } else wrist(h, s, 0.233 * k, 0.11, 0.537 + 0.123 * drive * cos(phase) * k, 1, 0.018);
  }
}
