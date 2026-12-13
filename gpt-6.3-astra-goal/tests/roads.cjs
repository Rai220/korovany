const { testPage } = require('./browser.cjs');
testPage(async ({ page, start, assert }) => {
  await start(3);
  const res = await page.evaluate(() => {
    ui.audio.toggle();
    const g = game,
      s = g.s,
      k = g.caravans;
    const all = new Set(),
      traffic = { peak: 0, cows: 0, maxCluster: 0, peakStart: 0, stops: 0, closest: 1e5, samples: 0 };
    const dt = 1 / 30;
    for (let i = 0; i < 21600; i++) {
      s.time += dt;
      k.tick(dt);
      if (i % 15) continue;
      const present = k.live;
      if (present.length !== 4 || new Set(present.map((h) => h.road)).size !== 4)
        throw Error('duplicate or missing circuit');
      traffic.peak = max(traffic.peak, present.length);
      traffic.cows = max(
        traffic.cows,
        present.reduce((a, b) => a + 1 + b.cows.length, 0)
      );
      traffic.peakStart = max(traffic.peakStart, present.filter((h) => dist(h, g.p) < 30).length);
      const roads = new Set(present.flatMap((h) => [h.tag, ...h.cows.map((q) => q.tag)]));
      for (const h of present) {
        if (!h.active || h.cows.length + 1 !== herdSize(h)) throw Error('bad size ' + h.id);
        all.add(h.id);
        traffic.maxCluster = max(traffic.maxCluster, present.filter((v) => dist(h, v) < 28).length);
        for (const other of present) if (h !== other) traffic.closest = min(traffic.closest, dist(h, other));
      }
      for (const h of s.herds.filter((h) => !h.active)) {
        if ([h, ...h.cows].some((q) => roads.has(q.tag))) throw Error('reserve tag on road ' + h.id);
        if (k.find(h)?.h === h) throw Error('inactive pack was interactive');
      }
      traffic.samples++;
    }
    traffic.seen = all.size;
    traffic.shifts = s.shiftCount;
    // Then independently require that all 12 can traverse every waypoint
    // on their circuit continuously, in three shifts of four.
    ui.start(0);
    const sim = game;
    Object.assign(sim.p, { x: 104, z: 83 });
    sim.s.nextShift = Infinity;
    const entry = sim.s.herds.map((h) => ({
      id: h.id,
      turns: new Set(),
      stuck: 0,
      held: 0,
      bad: 0,
      lag: 0,
      far: 0,
      last: 0,
      maxHeight: 0,
    }));
    const started = performance.now();
    for (let batch = 0; batch < 3; batch++) {
      for (let j = 0; j < 4; j++) {
        const h = sim.s.herds[batch * 4 + j];
        if (!h.active && !sim.caravans.changeShift(h)) throw Error('cannot call ' + h.id);
      }
      sim.s.nextShift = Infinity;
      if (!sim.caravans.live.every((q) => floor(q.id / 4) === batch)) throw Error('wrong group ' + batch);
      for (let i = 0; i < 8400; i++) {
        sim.s.time += dt;
        sim.caravans.tick(dt);
        if (i % 15 !== 0) continue;
        for (const h of sim.caravans.live) {
          const rec = entry[h.id];
          rec.turns.add(h.next);
          if (h.travel - rec.last < 0.05 && h.wait <= 0) rec.held += 0.5;
          else rec.held = 0;
          rec.stuck = max(rec.stuck, rec.held);
          rec.last = h.travel;
          for (const q of [h, ...h.cows]) {
            const y = surface(q.x, q.z) + q.lift;
            if (!Number.isFinite(y + q.x + q.z + q.yaw + q.stride)) rec.bad++;
            if (world.near(q.x, q.z, 0.29)) rec.bad++;
            if (dist(h, q) > 19) rec.lag++;
            rec.far = max(rec.far, dist(q, h));
            rec.maxHeight = max(rec.maxHeight, q.lift);
          }
        }
      }
    }
    return {
      traffic,
      ms: Math.round(performance.now() - started),
      herds: entry.map((a, i) => [
        i,
        a.turns.size,
        lanes[sim.s.herds[i].road].length,
        Math.round(a.last),
        a.stuck,
        a.bad,
        a.lag,
        +a.far.toFixed(2),
        +a.maxHeight.toFixed(2),
      ]),
    };
  });
  console.log('12 minutes of live dispatch', res.traffic);
  assert.equal(res.traffic.seen, 12);
  assert.equal(res.traffic.samples, 1440);
  assert.ok(res.traffic.shifts >= 10);
  assert.ok(res.traffic.cows <= 16 && res.traffic.peak <= 4);
  assert.ok(
    res.traffic.peakStart <= 2 && res.traffic.maxCluster <= 2 && res.traffic.closest > 12,
    'traffic dispersed'
  );
  console.log(
    '3 x 280 seconds at 30Hz in',
    res.ms,
    'ms. ID, nodes reached/total, metres, stopped outside waits, collisions, lag, max span, max lift'
  );
  for (const v of res.herds) console.log(v.join(' '));
  for (const [id, n, total, distance, stuck, bad, lag, far, lift] of res.herds) {
    assert.equal(n, total, 'entire route ' + id);
    assert.ok(distance > 175 && stuck < 5, 'continuous travel ' + id);
    assert.ok(bad === 0 && lag === 0 && lift < 0.38, 'collision and follower bounds ' + id);
  }
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
