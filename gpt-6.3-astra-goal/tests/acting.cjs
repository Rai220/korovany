// Speech timing, body inertia and camera isolation on real decoded takes.
// Includes the first conversation in the forest and a loud innkeeper.
const { testPage } = require('./browser.cjs');
testPage(async ({ page: p, assert, start, shot }) => {
  await start(3);
  await p.keyboard.press('t');
  await p.evaluate(() => {
    const g = game;
    g.opening?.stop(g);
    const v = g.people.local(0);
    Object.assign(g.p, { x: v.x + 0.192, z: v.z + 2.04, yaw: Math.PI });
    g.place();
    world.update(g.p, g.s.time);
    ui.audio.stopSpeech();
    g.people.meet(v);
  });
  await p.waitForFunction(
    () => ui.conversation?.actor.identity.id === 16 && ui.audio.playing && ui.audio.lineCode === 'iva'
  );
  await p.waitForTimeout(411);
  await shot('acting-iva');
  const actual = await p.evaluate(async () => {
    const a = ui.conversation.actor,
      started = game.s.time;
    const samples = [];
    while (ui.audio.playing && ui.audio.ctx.currentTime - ui.audio.started < 3.83) {
      await new Promise(requestAnimationFrame);
      samples.push([clock, a.viseme.value.y, a.skull.rotation.x, a.avatar.face.morphTargetInfluences[0]]);
    }
    return { samples, paused: started === game.s.time };
  });
  const { samples } = actual;
  assert.ok(actual.paused);
  assert.ok(samples.length > 12);
  const stats = samples.slice(1).map((s, i) => {
    const prev = samples[i],
      dt = Math.max(0.00001, s[0] - prev[0]);
    return [Math.abs(s[1] - prev[1]) / dt, Math.abs(s[2] - prev[2]) / dt, Math.abs(s[3] - prev[3]) / dt];
  });
  const speeds = stats[0].map((_, i) => Math.max(...stats.map((s) => s[i])));
  assert.ok(Math.max(...samples.map((v) => v[1])) > 0.219);
  assert.ok(speeds[0] <= 5.91 && speeds[1] < 0.48 && speeds[2] < 5.03, JSON.stringify(speeds));
  console.log('Live Iva', samples.length, 'frames, maximum change per second', speeds);
  const scores = await p.evaluate(async () => {
    const voice = ui.audio;
    voice.stopSpeech();
    const takes = [
      [16, 'iva'],
      [17, 'ratmir'],
      [18, 'bron'],
      [19, 'lavr'],
      [11, 'host30'],
      [3, 'host03'],
      [5, 'host10'],
    ];
    const decoded = await Promise.all(takes.map(([, t]) => voice.prepare(t)));
    const saved = clock,
      prior = ui.conversation.actor;
    const results = [];
    for (const [i, [id, name]] of takes.entries()) {
      const buffer = decoded[i];
      if (!buffer || window.lines[name][0] !== valleyFaces[id].name) throw Error('Missing take ' + name);
      const actor = localActor(id, 0);
      const a = actor.avatar;
      const jaw = a.head.getObjectByName('Борода');
      actor.root.position.copy(prior.root.position);
      ui.conversation.actor = actor;
      const range = [];
      for (const hz of [24, 30, 60, 120]) {
        Object.assign(actor.delivery, newPerformance(id));
        const start = clock;
        const dt = 1 / hz;
        let high = 0,
          low = 1,
          opening = 0,
          head = 0,
          motion = 0,
          weight = 0,
          position = 0;
        let last = null,
          prev = null;
        // Prescribe the offset on a detached source, with no speaker output.
        voice.playing = { buffer };
        voice.lineCode = name;
        const steps = Math.ceil((buffer.duration + 0.65) * hz);
        for (let j = 0; j < steps; j++) {
          const t = j * dt;
          clock = start + t;
          voice.started = voice.ctx.currentTime - t;
          if (t > buffer.duration) voice.playing = null;
          actor.pose(0);
          actor.perform(true);
          const point = actor.skull.getWorldPosition(vec());
          const v = actor.viseme.value.y;
          const turn = actor.skull.rotation.x;
          if (j > 1) {
            opening = max(opening, abs(last - v) / dt);
            head = max(head, abs(turn - weight) / dt);
            motion = max(motion, point.distanceTo(prev) / dt);
          }
          if (j > 1 && t < buffer.duration) {
            high = max(high, v);
            low = min(low, v);
          }
          if (jaw && abs(jaw.morphTargetInfluences[0] - a.face.morphTargetInfluences[0]) > 1e-6)
            throw Error('Detached beard');
          position += v * dt;
          last = v;
          weight = turn;
          prev = point;
        }
        range.push({
          hz,
          opening,
          head,
          motion,
          span: high - low,
          mean: position / buffer.duration,
          silent: last,
        });
      }
      results.push({ name, range });
    }
    voice.playing = null;
    voice.stopSpeech();
    clock = saved;
    ui.conversation.actor = prior;
    return results;
  });
  for (const { name, range } of scores) {
    const avg = range.map((r) => r.mean);
    assert.ok(Math.max(...avg) - Math.min(...avg) < 0.035, name + ' timing');
    for (const row of range) {
      assert.ok(
        row.opening < 5.91 && row.head < 0.514 && row.motion < 0.169,
        name + ' jump ' + JSON.stringify(row)
      );
      assert.ok(row.span > 0.245 && row.silent < 0.001, name + ' range ' + JSON.stringify(row));
    }
  }
  console.log('Real mono takes at 24, 30, 60 and 120 Hz', scores.map((s) => s.name).join(' '));
  await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(() => !!ui.conversation), false);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
