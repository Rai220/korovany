// Presentation count is measured inside the game. A 60 Hz monitor can
// still deliver 60 callbacks while the economy profile displays 30 frames.
'use strict';
const fs = require('node:fs');
const { testPage } = require('./browser.cjs');
const { observe } = require('./paired.cjs');
testPage(
  async ({ page: p, start, assert }) => {
    await start(3);
    await p.keyboard.press('t');
    const pause = () => p.keyboard.press('Escape');
    const pick = (action) => p.click('[data-action="' + action + '"]');
    const records = [];
    const capture = async (mode, length) => {
      const observation = await observe(() =>
        p.evaluate(async (length) => {
          const t0 = performance.now(),
            first = displayClock.frames,
            at = game.s.time;
          let last = first,
            calls = 0,
            triangles = 0,
            callbacks = 0;
          while (performance.now() - t0 < length) {
            await new Promise(requestAnimationFrame);
            callbacks++;
            if (last === displayClock.frames) continue;
            last = displayClock.frames;
            calls += cinema.metrics.calls;
            triangles += cinema.metrics.triangles;
          }
          const seconds = (performance.now() - t0) * 0.001;
          const target = lowDetail ? renderer.domElement : cinema.main;
          return {
            seconds,
            sim: game.s.time - at,
            frames: last - first,
            callbacks,
            scene: [target.width, target.height],
            size: window.innerWidth + 'x' + window.innerHeight,
            mode: budget.preset,
            screen: ui.screen,
            atlas: pigments.value.image.data.length + reliefMap.value.image.data.length,
            targets: cinema.metrics.targets,
            mirror: cinema.metrics.mirrorBytes,
            drawsPerSecond: Math.round(calls / seconds),
            trianglesPerSecond: Math.round(triangles / seconds),
            hz: Math.round((100 * (last - first)) / seconds) / 100,
            gl: renderer.getContext().getError(),
          };
        }, length)
      );
      records.push(observation);
      console.log(
        mode,
        observation.hz,
        'fps',
        observation.drawsPerSecond,
        'calls/s',
        observation.testCores,
        'cores +',
        observation.otherCores,
        'background'
      );
      assert.equal(observation.gl, 0);
      if (mode === 'pause') {
        assert.equal(observation.frames, 0);
        assert.equal(observation.sim, 0);
      } else {
        assert.equal(observation.screen, '');
        assert.equal(observation.mode, mode);
        assert.ok(observation.sim > 0 && observation.hz > 0);
        if (mode === 'eco') {
          assert.ok(observation.hz < 31);
          assert.equal(observation.targets, 0);
          assert.equal(observation.mirror, 0);
        }
      }
    };
    for (const mode of ['auto', 'eco', 'eco', 'auto']) {
      await pause();
      await pick('graphics');
      await pick('render-' + mode);
      await p.waitForFunction(() => materialBudget.tier === materialBudget.desired());
      await pick('back');
      await pick('back');
      await p.waitForTimeout(860);
      await capture(mode, 3200);
    }
    await pause();
    await p.waitForTimeout(260);
    await capture('pause', 2100);
    if (process.env.PROFILE) fs.writeFileSync(process.env.PROFILE, JSON.stringify(records, null, 2) + '\n');
  },
  { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }
).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
