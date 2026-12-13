// Measure the actual browser Web Audio graph and speaker scheduling. No
// requests to speech services or microphone access are needed.
const { testPage } = require('./browser.cjs');
const script = require('../tools/dubbing.json');
testPage(async ({ page, start, assert }) => {
  const bank = await page.evaluate(() =>
    Object.fromEntries(Object.entries(window.lines).map(([k, v]) => [k, v.slice(0, 2)]))
  );
  assert.deepEqual(
    bank,
    Object.fromEntries(Object.entries(script.lines).map(([k, v]) => [k, [v.actor, v.text]]))
  );
  assert.deepEqual(
    [...new Set(Object.values(bank).map((v) => v[0]))].sort(),
    Object.keys(script.cast).sort()
  );
  await start(3);
  const out = await page.evaluate(async () => {
    const a = ui.audio,
      ctx = a.ctx;
    a.stopSpeech();
    const expected = Object.keys(window.lines),
      report = {};
    for (const code of expected) {
      const b = await a.prepare(code),
        x = b.getChannelData(0);
      let peak = 0,
        active = 0;
      for (const y of x) {
        if (!Number.isFinite(y)) throw Error('bad sample ' + code);
        peak = Math.max(peak, Math.abs(y));
        if (Math.abs(y) > 0.017) active++;
      }
      if (
        b.numberOfChannels !== 1 ||
        active < 500 ||
        peak < 0.054 ||
        peak >= 1 ||
        Math.abs(b.duration - window.lines[code][2]) > 0.131
      )
        throw Error('bad take ' + JSON.stringify([code, b.numberOfChannels, active, b.duration, peak]));
      report[code] = [b.duration, peak];
    }
    // Record every source start and stop. Looping music and effects are
    // never connected to the dialogue bus.
    const events = [];
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const original = ctx.createBufferSource.bind(ctx);
    ctx.createBufferSource = function () {
      const node = original(),
        start = node.start.bind(node),
        stop = node.stop.bind(node);
      let e = null;
      node.start = (t = ctx.currentTime, ...rest) => {
        if (node === a.playing) {
          e = { name: a.lineCode, t, end: t + node.buffer.duration, rate: node.playbackRate.value };
          events.push(e);
        }
        return start(t, ...rest);
      };
      node.stop = (t = ctx.currentTime) => {
        if (e) e.end = Math.min(t, e.end);
        return stop(t);
      };
      return node;
    };
    let voiced = 0,
      peakMouth = 0;
    a.line('charge');
    await wait(63);
    a.line('charge');
    a.line('horn');
    for (let i = 0; i < 164 && events.length < 2; i++) {
      const mouth = a.mouth();
      if (mouth) peakMouth = Math.max(peakMouth, ...Object.values(mouth));
      if (mouth && Object.values(mouth).some((v) => v > 0.032)) voiced++;
      await wait(24);
    }
    await wait(112);
    a.line('boss');
    await wait(235);
    const mouthSpoke = rizzi.avatar.talking;
    a.line('win');
    await wait(169);
    a.stopSpeech();
    await wait(226);
    const muted = !a.playing && !a.pending && !a.speaking && !rizzi.avatar.talking;
    ctx.createBufferSource = original;
    return {
      events,
      mouthSpoke,
      voiced,
      peakMouth,
      muted,
      channels: a.dialogue.channelCount,
      samples: expected.length,
      range: [
        Math.min(...Object.values(report).map((r) => r[0])),
        Math.max(...Object.values(report).map((r) => r[0])),
      ],
      maxPeak: Math.max(...Object.values(report).map((r) => r[1])),
      music: a.track?.key,
    };
  });
  console.log('Speech playback', JSON.stringify(out));
  assert.equal(out.channels, 1);
  assert.equal(out.samples, Object.keys(script.lines).length);
  assert.ok(out.samples >= 129);
  assert.deepEqual(
    out.events.map((e) => e.name),
    ['charge', 'horn', 'boss', 'win']
  );
  assert.ok(out.events.every((e, i) => e.rate === 1 && (i === 0 || e.t >= out.events[i - 1].end)));
  assert.ok(out.muted && out.mouthSpoke && out.voiced >= 4 && out.peakMouth > 0.07);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
