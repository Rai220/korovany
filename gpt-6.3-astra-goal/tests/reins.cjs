const { testPage } = require('./browser.cjs');
testPage(async ({ page, start, assert, shot }) => {
  await start(3);
  await page.keyboard.press('e');
  await page.waitForFunction(() => game.mount && ui.audio.foley?.hoof2);
  const results = await page.evaluate(async () => {
    const g = game,
      h = g.mount,
      C = g.caravans,
      s = g.s;
    ui.screen = 'measure';
    ui.audio.stopSpeech();
    const home = JSON.parse(JSON.stringify(h)),
      time = s.time;
    function measure(rain, mode, hz = 60) {
      Object.assign(h, JSON.parse(JSON.stringify(home)), { speed: 0, heading: 0, rush: 0, face: null });
      s.time = time;
      s.yaw = home.yaw;
      s.weather.rain = rain;
      g.orbitUntil = C.lookUntil = C.soundAt = C.reverseAt = C.followUntil = 0;
      const play = ui.audio.play;
      const notes = [];
      ui.audio.play = (name, strength = 1) => {
        if (['hoof', 'splash'].includes(name)) notes.push({ time: s.time - time, name, strength });
      };
      const dt = 1 / hz;
      let turn = 0,
        y = 0,
        drive = 0,
        stop = null,
        brake = 0,
        pressed = 0,
        ring = 0;
      let high = 0,
        low = 10,
        first = false;
      const late = Math.round(hz * 1.5);
      for (let i = 0; i < 3 * hz; i++) {
        const t = i * dt;
        ui.keys = {
          KeyW: mode !== 'pivot' && (t < 1.5 || mode === 'turn' || mode === 'look' || mode === 'aim'),
          KeyA: (mode === 'pivot' || mode === 'turn') && t >= 0.8 && t < 1.5,
          KeyS: (mode === 'brake' || mode === 'rush') && t >= 1.5,
          KeyF: mode === 'aim',
        };
        if (mode === 'rush' && i === late - 9) C.charge();
        if ((mode === 'look' || mode === 'aim') && i === late) {
          s.yaw = h.yaw + 0.68;
          g.orbitUntil = s.time + 1.83;
          guideMount(g, 1);
        }
        if (i === late) {
          y = h.yaw;
          drive = h.drive;
          pressed = h.speed;
        }
        s.time += dt;
        C.tick(dt);
        if (!first && h.speed > 5.77) first = t + dt;
        if (i >= late && stop === null && h.speed < 0.1) {
          stop = t + dt - 1.5;
          brake = h.drive - drive;
        }
        if (i >= hz * 0.48 && i < late) {
          const bob = h.seatY - walkingSurface(h.x, h.z) - h.lift - ungulates[livestockKind(h)][2] - 0.145;
          high = max(high, bob);
          low = min(low, bob);
        }
        if (i >= late && dist(h, h.cows[0]) < 1.37) ring++;
      }
      const total = ((y - home.yaw) * 180) / PI;
      turn = ((h.yaw - y) * 180) / PI;
      ui.audio.play = play;
      return {
        rain,
        mode,
        hz,
        pressed,
        first,
        stop,
        brake,
        total,
        turn,
        after: h.drive - drive,
        notes,
        ring,
        bob: high - low,
        rush: h.rush,
      };
    }
    const controls = [0, 0.9].flatMap((r) =>
      ['coast', 'brake', 'turn', 'pivot', 'look', 'aim', 'rush'].map((k) => measure(r, k))
    );
    const cadence = [30, 45, 60, 120].map((hz) => measure(0, 'turn', hz));
    const before = world.move;
    let blocked;
    try {
      world.move = () => {};
      blocked = measure(0, 'coast');
    } finally {
      world.move = before;
    }
    ui.keys = {};
    // Render the actual sample twice, matching the previous mixer and
    // the current filter. Compare at the same point upstream of the bus.
    const level = async (old) => {
      const buffer = ui.audio.foley.hoof1;
      const c = new OfflineAudioContext(1, Math.ceil(buffer.length * 1.51), buffer.sampleRate);
      const sound = Object.create(Sound.prototype);
      Object.assign(sound, {
        on: true,
        ctx: c,
        effects: c.destination,
        foley: { hoof0: buffer, hoof1: buffer, hoof2: buffer },
        lastFoley: {},
      });
      if (old) sound.sample('hoof1', 0.403, 0.898);
      else {
        const raw = ui.audio.hooves;
        const f = (sound.hooves = c.createBiquadFilter());
        f.type = raw.type;
        f.frequency.value = raw.frequency.value;
        f.Q.value = raw.Q.value;
        f.connect(c.destination);
        const rnd = Math.random;
        try {
          Math.random = () => 0.51295;
          sound.play('hoof', 1);
        } finally {
          Math.random = rnd;
        }
      }
      const pcm = (await c.startRendering()).getChannelData(0);
      return sqrt(pcm.reduce((acc, v) => acc + v * v, 0) / pcm.length);
    };
    const old = await level(true),
      now = await level(false);
    return { controls, cadence, levelDB: 20 * Math.log10(now / old), blocked: blocked.notes.length };
  });
  assert.ok(results.levelDB < -9 && results.levelDB > -28, 'Audible, quieter hoof on hard ground');
  assert.equal(results.blocked, 0, 'No phantom steps at a fence');
  for (const x of results.controls) {
    const msg = JSON.stringify(x);
    if (x.mode === 'coast') {
      assert.ok(x.first <= 0.334 && x.pressed > 6.34 && x.stop < 0.38 && x.after < 0.5, msg);
      assert.ok(x.bob < 0.037 && x.notes.length >= 4 && x.notes.length <= 7, msg);
    }
    if (x.mode === 'brake') assert.ok(x.stop < 0.26 && x.brake < 0.31 && x.after > 2.2 && x.ring === 0, msg);
    if (x.mode === 'turn' || x.mode === 'pivot') assert.ok(x.total > 90 && x.turn < 3.21, msg);
    if (x.mode === 'look') assert.ok(x.turn > 35 && x.turn < 41, msg);
    if (x.mode === 'aim') assert.ok(Math.abs(x.turn) < 0.1, msg);
    if (x.mode === 'rush') assert.ok(!x.rush && x.pressed > 12 && x.stop < 0.36, msg);
  }
  const angles = results.cadence.map((x) => x.total + x.turn);
  assert.ok(Math.max(...angles) - Math.min(...angles) < 3.2, JSON.stringify(angles));
  console.log(
    'Coast, turn overshoot, braking (dry, wet)',
    results.controls
      .filter((x) => ['turn', 'brake', 'coast'].includes(x.mode))
      .map((x) => [x.mode, x.rain, x.after, x.turn, x.brake])
  );
  console.log('Filtered hoof RMS delta, dB', results.levelDB, 'turn across refresh rates', angles);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
