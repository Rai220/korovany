const { testPage } = require('./browser.cjs');
testPage(async ({ page: p, assert, start }) => {
  await start(3);
  await p.waitForFunction(() => ui.audio.tunes && Object.keys(ui.audio.foley || {}).length === 19);
  const score = await p.evaluate(async () => {
    const a = ui.audio,
      g = game,
      s = game.s,
      w = s.weather;
    g.opening?.stop(g);
    a.stopSpeech();
    const info = (t) => {
      const x = t.getChannelData(0),
        y = t.getChannelData(1);
      let peak = 0,
        energy = 0,
        width = 0;
      for (let i = 0; i < x.length; i += 113) {
        peak = max(peak, abs(x[i]), abs(y[i]));
        energy += x[i] ** 2;
        width += abs(x[i] - y[i]);
      }
      return [
        t.numberOfChannels,
        +t.duration.toFixed(3),
        +peak.toFixed(4),
        +sqrt(energy / (x.length / 113)).toFixed(4),
        +width.toFixed(2),
      ];
    };
    const list = Object.fromEntries(Object.entries(a.tunes).map(([k, t]) => [k, info(t)]));
    const ids = [],
      tracks = [];
    const swap = () => {
      a.music();
      ids.push(a.track.key);
      tracks.push(a.track.src);
    };
    w.hour = 12;
    swap();
    w.hour = 0;
    swap();
    a.combatEnd = a.ctx.currentTime + 1;
    swap();
    s.nightRide = { route: [1, 2, 3], began: false, index: 0, left: 105 };
    swap();
    a.music();
    const same = a.track.src === tracks.at(-1);
    delete s.nightRide;
    a.combatEnd = 0;
    w.hour = 11;
    swap();
    a.line('intro');
    const wait = (t) => new Promise((resolve) => setTimeout(resolve, t));
    await wait(777);
    const duck = a.score.gain.value;
    const dry = [a.dialogue.channelCount, a.playing?.playbackRate.value];
    a.stopSpeech();
    await wait(622);
    const normal = a.score.gain.value;
    const effects = Object.entries(a.foley).map(([id, b]) => [
      id,
      b.duration,
      b.getChannelData(0).some((v) => abs(v) > 0.01),
    ]);
    return { list, effects, dry, ids, same, duck, normal, offset: a.track.offset };
  });
  console.log(score.list, score.ids, score.effects.length, score.dry, score.duck, score.normal);
  assert.equal(score.effects.length, 19);
  assert.ok(score.effects.every(([, len, v]) => len > 0.03 && v));
  assert.ok(Object.values(score.list).length === 4);
  assert.deepEqual(score.ids, ['meadow', 'echo', 'charge', 'watch', 'meadow']);
  assert.deepEqual(score.dry, [1, 1]);
  for (const [k, [channels, duration, peak, rms, width]] of Object.entries(score.list)) {
    assert.ok(
      channels === 2 && duration >= 50 && peak < 1 && rms > 0.031 && width > 1,
      k + ' degraded audio'
    );
  }
  assert.ok(score.same && score.duck < 0.44 && score.normal > 0.58);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
