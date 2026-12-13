// Exercise the player controller along every distinct leg of every trade
// road. Test both directions, the centre and either side with no jumping.
// A second, fine grid of slopes covers the shoulders and both bridge lips.
const { testPage } = require('./browser.cjs');
testPage(async ({ page, start, assert }) => {
  await start(3);
  await page.keyboard.press('t');
  const result = await page.evaluate(() => {
    if (ui.audio.on) ui.audio.toggle();
    const g = game,
      p = g.p;
    g.opening?.stop(g);
    const pairs = new Map();
    const add = (a, b, source) => {
      const key = [a.x + ',' + a.z, b.x + ',' + b.z].sort().join(':');
      if (!pairs.has(key)) pairs.set(key, { a, b, key, source });
    };
    for (const lane of lanes)
      for (let i = 0; i < lane.length; i++) add(lane[i], lane[(i + 1) % lane.length], 'lane');
    for (const row of trailLinks) for (let i = 1; i < row.length; i++) add(row[i - 1], row[i], 'connector');
    for (const x of [-48, 48]) for (const s of [-1, 1]) add({ x, z: 28 * s }, { x, z: 46.76 * s }, 'gate');
    for (const x of [-81, -48, 0, 48, 81]) add({ x, z: -10 }, { x, z: 10 }, 'bridge');
    const failures = [],
      probes = [],
      segments = [];
    let sweeps = 0,
      metres = 0,
      frames = 0,
      worst = 0,
      goes = 0,
      motion = 0;
    const length = Array.from(pairs.values()).reduce((n, q) => n + dist(q.a, q.b), 0);
    const deg = (r) => (Math.atan(r) * 180) / PI;
    for (const { a, b, key, source } of pairs.values()) {
      const len = dist(a, b),
        ux = (b.x - a.x) / len,
        uz = (b.z - a.z) / len;
      let grade = 0;
      for (const offset of [-1.46, -0.81, 0, 0.81, 1.46]) {
        const samples = Math.ceil(len / 0.025),
          step = len / samples;
        let h = walkingSurface(a.x - uz * offset, a.z + ux * offset);
        for (let i = 1; i <= samples; i++) {
          const x = a.x + ux * step * i - uz * offset,
            z = a.z + uz * step * i + ux * offset;
          const y = walkingSurface(x, z),
            rise = abs(y - h) / step;
          grade = max(grade, rise);
          if (rise >= uphillLimit && probes.length < 6) probes.push({ key, x, z, offset, rise });
          h = y;
          sweeps++;
        }
      }
      worst = max(worst, grade);
      for (const sign of [1, -1])
        for (const offset of [-0.81, 0, 0.81]) {
          const from = sign > 0 ? a : b,
            to = sign > 0 ? b : a,
            yaw = angle(from, to);
          const dest = { x: to.x - uz * offset, z: to.z + ux * offset };
          const step = 1 / 60;
          Object.assign(p, {
            x: from.x - uz * offset,
            z: from.z + ux * offset,
            lift: 0,
            vy: 0,
            yaw,
            stam: 100,
            gliding: false,
            swimming: false,
          });
          g.s.yaw = yaw;
          g.scree = null;
          ui.keys = { KeyW: true, ShiftLeft: true };
          let blocked = 0,
            slipped = 0,
            idle = 0,
            speed = 0,
            advance = 0,
            steps = 0;
          while (dist(p, dest) > 0.086 && steps < Math.ceil((len / 0.691 + 1) / step)) {
            const x = p.x,
              z = p.z;
            g.s.time += step;
            g.updatePlayer(step);
            const m = Math.hypot(p.x - x, p.z - z);
            advance += m;
            speed = max(speed, m / step);
            if (g.slopeStop) blocked++;
            if (g.scree) slipped++;
            if (m < 0.00003) idle++;
            else idle = 0;
            ++steps;
            if (idle > 8 || slipped > 1 || blocked > 4) break;
          }
          if (dist(p, dest) > 0.09 || blocked || slipped || p.swimming || p.lift > 0.29) {
            failures.push({
              key,
              sign,
              offset,
              x: +p.x.toFixed(3),
              z: +p.z.toFixed(3),
              left: +dist(p, dest).toFixed(2),
              blocked,
              slipped,
              obstacle: world.near(p.x + 0.042 * ux * sign, p.z + 0.042 * uz * sign, 0.363),
            });
          }
          metres += advance;
          frames += steps;
          goes++;
          motion = max(motion, speed);
        }
      segments.push({ key, source, maxAngle: +deg(grade).toFixed(2) });
    }
    ui.keys = {};
    ui.screen = 'inspect';
    return {
      length: Math.round(length),
      segments: segments.length,
      lanes: segments.filter((q) => q.source === 'lane').length,
      goes,
      metres: Math.round(metres),
      steps: frames,
      motion: +motion.toFixed(3),
      sweeps,
      worst: +deg(worst).toFixed(3),
      probes,
      failures,
      steepest: segments.sort((a, b) => b.maxAngle - a.maxAngle).slice(0, 4),
    };
  });
  console.log('Roads on foot', JSON.stringify(result));
  assert.equal(result.segments, 82);
  assert.equal(result.goes, 492);
  assert.deepEqual(result.probes, []);
  assert.ok(result.worst < 41 && result.motion > 4.45);
  assert.deepEqual(result.failures, []);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
