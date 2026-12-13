const { testPage } = require('./browser.cjs');
testPage(async ({ page: p, start, assert }) => {
  await start(3);
  const data = await p.evaluate(async () => {
    const s = ui.audio,
      a = s.fields;
    await a.ready;
    if (Object.keys(a.tracks).length !== 6 || Object.keys(a.calls).length !== 5)
      throw Error('Field sounds missing');
    for (const [key, { node }] of Object.entries(a.tracks)) {
      if (!node.loop || node.loopStart <= 0.09 || node.loopEnd >= node.buffer.duration - 0.09)
        throw Error('Unsafe loop boundary ' + key);
    }
    const trace = [],
      wait = (t) => new Promise((resolve) => setTimeout(resolve, t));
    s.stopSpeech();
    game.opening?.stop(game);
    const sample = async (key, conditions) => {
      ui.screen = 'check';
      a.checkTime = 0;
      Object.assign(game.s.weather, conditions);
      a.update(false, game.s.weather, key === 'river' ? 1 : 0);
      await wait(290);
      const gain = Object.fromEntries(Object.entries(a.tracks).map(([k, e]) => [k, e.gain.value]));
      if (!(gain[key] > 0.009)) throw Error('Silent ' + key + ' ' + JSON.stringify(gain));
      trace.push([key, Number(gain[key].toFixed(3))]);
    };
    await sample('morning', { hour: 12, rain: 0 });
    await sample('night', { hour: 23, rain: 0 });
    await sample('rain', { hour: 16, rain: 1 });
    await sample('river', { hour: 10, rain: 0 });
    Object.assign(game.p, { x: game.tales.fires[0].x, z: game.tales.fires[0].z });
    await sample('fire', { hour: 12, rain: 0 });
    ui.screen = '';
    s.toggle();
    await wait(340);
    const muted = s.bus.gain.value;
    s.toggle();
    return { trace, muted };
  });
  assert.ok(data.muted < 0.001);
  console.log('Acoustic zones, seamless loops, master mute', data);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
