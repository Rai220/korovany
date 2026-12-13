// Run the complete game loop from the Black Fort spawn, with irregular
// presentation intervals, the maximum party, and both orders. Pose tests
// measure the rendered joints rather than AI intentions.
const { testPage } = require('./browser.cjs');
testPage(async ({ page, start, assert }) => {
  await start(2);
  const report = await page.evaluate(() => {
    ui.audio.on = false;
    ui.start(2);
    const g = game,
      p = g.p;
    g.reinforce(6);
    const rows = g.fighters.map((n) => ({ n, actor: g.actors.get(n) }));
    const delays = [33.9, 16, 18.9, 61.02, 9.9, 17.8, 19.5, 12.2, 17.7, 79.9, 21, 27.22, 10.5];
    const stages = [
      ['gather', 3, {}],
      ['leave', 4, { KeyS: true }],
      ['road', 3.7, { KeyS: true, ShiftLeft: true }],
      ['still', 1.61, {}],
      ['hold', 2.38, { KeyS: true }],
      ['follow', 4, { KeyS: true }],
      ['bridge', 2.81, {}],
      ['turn', 2.29, { KeyW: true }],
      ['stop', 3, {}],
    ];
    const records = [];
    let frame = 0;
    const clean = (n) => +n.toFixed(3);
    for (const [name, duration, keys] of stages) {
      if (name === 'hold' || name === 'follow') g.issue(name);
      ui.keys = { ...keys };
      let samples = 0,
        spin = 0,
        knee = 0,
        hip = 0,
        toggles = 0,
        maxShift = 0;
      for (const q of rows) {
        q.changes = 0;
        q.idle = 0;
      }
      for (let at = 0; at < duration; ) {
        const dt = delays[frame++ % delays.length] * 0.001;
        at += dt;
        clock += dt;
        g.tick(dt);
        if (ui.screen) throw Error('Interrupted ' + ui.screen);
        for (const q of rows) {
          const { actor: a, n } = q,
            b = a.rig.bones;
          if (!a.root.visible || n.dead || !a.walk) throw Error('Companion lost on ' + name);
          const yaw = a.root.rotation.y,
            pitch = b.thigh1.rotation.x,
            bend = b.calf1.rotation.x,
            idle = a.speed < 0.041;
          if (q.last) {
            spin = max(spin, abs(turn(q.last.yaw, yaw, 1) - q.last.yaw) / dt);
            knee = max(knee, abs(bend - q.last.bend) / dt);
            hip = max(hip, abs(pitch - q.last.pitch) / dt);
            maxShift = max(maxShift, dist(n, q.last) / dt);
            if (at > 0.43) {
              if (idle) q.idle++;
              if (q.last.idle !== idle) q.changes++;
              toggles = max(toggles, q.changes);
            }
          }
          q.last = { yaw, bend, pitch, idle, x: n.x, z: n.z };
        }
        if (at > 0.43) samples++;
      }
      records.push({
        name,
        z: clean(p.z),
        samples,
        idles: rows.map((q) => q.idle),
        toggles,
        spin: clean(spin),
        knee: clean(knee),
        hip: clean(hip),
        speed: clean(max(...rows.map((q) => q.actor.speed))),
        shift: clean(maxShift),
        distance: clean(max(...rows.map((q) => dist(q.n, p)))),
      });
    }
    ui.keys = {};
    ui.screen = 'hold';
    return { participants: rows.length, delays, frame, records };
  });
  console.log('Fort march and reversal with irregular frame intervals', JSON.stringify(report));
  assert.equal(report.participants, 6);
  for (const q of report.records) {
    assert.ok(
      q.spin < 8.1 && q.knee < 12.3 && q.hip < 12.2 && q.shift < 10.5,
      'Abrupt turn or jump ' + JSON.stringify(q)
    );
    assert.ok(q.toggles < 3, 'Rapid pose switches ' + q.name);
    if (['leave', 'road', 'follow', 'turn'].includes(q.name))
      assert.deepEqual(q.idles, [0, 0, 0, 0, 0, 0], q.name);
    if (['still', 'bridge', 'stop'].includes(q.name)) assert.ok(q.speed < 0.018 && q.distance < 7.5, q.name);
  }
  assert.ok(report.records[6].z < 12 && report.records[8].z > 14);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
