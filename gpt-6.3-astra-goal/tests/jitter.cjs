// CPU-only motion regression. Node 22.8+; no installed packages, browser,
// network or WebGL. Pass an earlier copy of the game to compare the same
// avatar and gait at the same sequence of presentation timestamps.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');

const sequences = [
  [16.6, 16.7, 16.7],
  [16.2, 17.4, 14.1, 18.2, 16.9, 17.3, 16.6, 16.7, 15.3, 18.4],
];
const courses = [
  [4.6, 0],
  [1.8, 0.55],
  [1.8, -0.55],
];

async function run(dir) {
  const ctx = vm.createContext(vm.constants.DONT_CONTEXTIFY);
  // Restrict GLTFLoader to the embedded VRM. Textures, UI and audio are
  // irrelevant to these measurements of actual skinned armour vertices.
  Object.assign(ctx, {
    window: ctx,
    self: ctx,
    console,
    URL,
    Blob,
    Request,
    Headers,
    TextDecoder,
    atob,
    performance,
    AbortController,
    AbortSignal,
    Response,
    navigator: { userAgent: 'Node.js' },
    innerWidth: 1280,
    innerHeight: 720,
    fetch(url, options) {
      assert.ok(String(url.url ?? url).startsWith('blob:'), 'External request');
      return fetch(url, options);
    },
    createImageBitmap: async () => ({ width: 1, height: 1, close() {} }),
    ProgressEvent: class {},
    document: {
      getElementById: () => null,
      createElement: () => ({
        getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }),
      }),
    },
    // Time is descriptive. It is never a pass/fail criterion on a loaded host.
    cpuMicros: () => {
      const { user, system } = (process.threadCpuUsage ?? process.cpuUsage)();
      return user + system;
    },
  });
  vm.runInContext('let seed=41583; Math.random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);', ctx);
  const files = [
    'assets/three',
    'assets/rizzi',
    'src/core',
    'src/materials',
    'src/land',
    'src/roads',
    'src/actors',
    'src/stance',
    'src/hero',
    'src/tailor',
    'src/regalia',
    'src/fencing',
    'src/drape',
    'src/traversal',
    'src/stride',
    'src/chair',
    'src/hunt',
  ];
  let avatarHash;
  for (const name of files) {
    const filename = path.join(dir, name + '.js');
    const source = fs.readFileSync(filename, 'utf8');
    if (name === 'assets/rizzi') avatarHash = createHash('sha256').update(source).digest('hex');
    vm.runInContext(source, ctx, { filename });
  }
  const measure = await vm.runInContext('(' + setup.toString() + ')()', ctx);
  const rows = [];
  for (const times of sequences)
    for (const [speed, grade] of courses) rows.push(measure(times, speed, grade));
  return { avatarHash, rows };
}

// Runs in an isolated realm with the game's actual avatar, VRMA animation
// clips, IK, action layer, equipment and armour. Replace only the decorative
// assets and environmental effects not used for the measured contacts.
async function setup() {
  world = { around: () => [], marks: { heightAt: () => null }, support: () => 0 };
  camera = { position: vec() };
  ui = { audio: { mouth: () => null } };
  Object.assign(globalThis, {
    bindLikeness(h) {
      h.likeness = { apply() {} };
      h.resetHair = h.combMotion = () => {};
    },
    commission: armour,
    winterScarf(h) {
      h.scarfBind = new T.Quaternion(0, 1, 0, 0);
      h.scarfJoint = new T.Quaternion();
      h.fabric = () => {};
    },
    travelLamp() {},
    moveLamp() {},
    footSound() {},
  });
  await prepareHero();
  const avatar = rizzi.avatar,
    body = rizzi.armour,
    feet = rizzi.motion.feet;
  const raw = (name) => avatar.vrm.humanoid.getRawBoneNode(name);
  const head = raw('head');
  const soles = ['leftFoot', 'rightFoot'].map((name) => {
    const slot = body.skeleton.bones.indexOf(raw(name)),
      ids = new Map();
    const a = body.geometry.attributes;
    for (let i = 0; i < a.position.count; i++) {
      if (a.position.getY(i) >= 0.015 || a.skinIndex.getX(i) !== slot) continue;
      ids.set(
        vec()
          .fromBufferAttribute(a.position, i)
          .toArray()
          .map((f) => f.toFixed(4))
          .join(','),
        i
      );
    }
    return [...ids.values()];
  });
  const p = { lift: 0, vy: 0, yaw: 0, wounds: { leg: 0, arm: 0 } };
  const actor = { speed: 0 };
  const g = {
    p,
    duel: { draw: 0, t: 0 },
    s: { time: 0, yaw: 0, pitch: 0 },
    actors: new Map([[p, actor]]),
    dodge: 0,
    sliding: 0,
    attackTime: 0,
  };
  const drive = avatar.driver;
  let solves = 0,
    elapsed = 0;
  avatar.driver = (dt) => {
    solves++;
    elapsed += dt;
    drive(dt);
  };
  return (intervals, speed, grade) => {
    // Straight planar surfaces well away from the road and river masks.
    relief = Float32Array.from({ length: SIDE * SIDE }, (_, i) => 8 + grade * (floor(i / SIDE) - FIELD - 38));
    p.x = 40;
    p.z = 38;
    resetHero(p);
    actor.speed = 0;
    for (let j = 0; j < 37; j++) animateHero(g, 1 / 60);
    actor.speed = speed;
    solves = elapsed = 0;
    let prior = null,
      mode = 0,
      held = 0,
      cost = 0,
      time = 0;
    const depth = [],
      gaps = [],
      bob = [],
      drift = [],
      steps = [];
    const frames = 210;
    for (let i = 0; i < frames; i++) {
      const dt = intervals[i % intervals.length] / 1000;
      time += dt;
      g.s.time += dt;
      clock += dt;
      p.z += dt * speed;
      const start = cpuMicros();
      animateHero(g, dt);
      rizzi.root.updateMatrixWorld(true);
      cost += cpuMicros() - start;
      if (i < 32) continue;
      const planted = [feet.left.planted, feet.right.planted];
      const support = +planted[0] + 2 * planted[1];
      if (support) held++;
      if (support && support !== mode) {
        if (support !== 3) steps.push(support);
        mode = support;
      }
      bob.push(head.getWorldPosition(vec()).y - surface(p.x, p.z));
      const positions = soles.map((ids, k) =>
        ids.map((index, j) => {
          const v = body.getVertexPosition(index, vec()).applyMatrix4(body.matrixWorld);
          const gap = v.y - surface(v.x, v.z);
          const prev = prior?.[k][j];
          if (prev && prev.held && planted[k] && gap < 0.015 && prev.gap < 0.015)
            drift.push(v.distanceTo(prev.v) / dt);
          return { v, gap, held: planted[k] };
        })
      );
      gaps.push(min(...positions[0].map((q) => q.v.x)) - max(...positions[1].map((q) => q.v.x)));
      depth.push(min(...positions.flat().map((q) => q.gap)));
      prior = positions;
    }
    const quant = (a, f) => a.toSorted((x, y) => x - y)[floor((a.length - 1) * f)];
    const round = (x) => +x.toFixed(6);
    return {
      speed,
      grade,
      frames,
      solves,
      seconds: round(time),
      solvedSeconds: round(elapsed),
      points: soles.map((q) => q.length),
      cpuUsPerFrame: round(cost / frames),
      headBob: round(max(...bob) - min(...bob)),
      contact: round(held / bob.length),
      gap: round(min(...gaps)),
      depth: round(min(...depth)),
      air: round(quant(depth, 0.9)),
      slip: round(quant(drift, 0.5)),
      steps: steps.join(''),
    };
  };
}

(async () => {
  const base = process.argv[2] ? await run(path.resolve(process.argv[2])) : null;
  const current = await run(path.resolve(__dirname, '..'));
  if (base) assert.equal(base.avatarHash, current.avatarHash);
  for (const [i, row] of current.rows.entries()) {
    const old = base?.rows[i];
    console.log(
      row.speed,
      row.grade,
      'solves',
      old?.solves ?? '-',
      '->',
      row.solves,
      'gap',
      row.gap,
      'depth',
      row.depth,
      'slip',
      row.slip,
      'contacts',
      row.steps
    );
    const msg = JSON.stringify(row);
    assert.equal(row.solves, row.frames, msg);
    assert.equal(row.solvedSeconds, row.seconds, msg);
    assert.ok(
      row.points.every((n) => n === 67) && row.gap > 0.052 && row.depth > -0.026 && row.headBob < 0.129,
      msg
    );
    assert.ok(row.slip < 0.149 && row.steps.length >= 6 && !/(11|22)/.test(row.steps), msg);
    if (row.grade) assert.ok(row.contact > 0.413 && row.air < 0.042, msg);
    if (old) {
      assert.equal(row.steps, old.steps, msg);
      assert.ok(
        row.headBob <= old.headBob + 0.004 && row.gap >= old.gap - 0.004 && row.depth >= old.depth - 0.004,
        msg
      );
    }
  }
  if (process.env.PROFILE)
    fs.writeFileSync(
      process.env.PROFILE,
      JSON.stringify({ node: process.version, sequences, base, current }, null, 2) + '\n'
    );
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
