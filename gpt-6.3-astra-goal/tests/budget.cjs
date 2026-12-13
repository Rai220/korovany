// Verify hysteresis deterministically, separately from the real RAF test.
const { testPage } = require('./browser.cjs');
testPage(async ({ page: p, start, assert, shot }) => {
  await start(3);
  await p.keyboard.press('t');
  await p.keyboard.press('F3');
  const result = await p.evaluate(() => {
    const drive = (ms, work, n) => {
      for (let j = 0; j < n; j++) budget.measure(ms, work);
    };
    const out = {};
    budget.choose(0);
    drive(16.66, 5.12, 140);
    drive(100, 70, 1);
    drive(16.66, 4, 75);
    out.steady = budget.step;
    const label = $('performanceReadout');
    out.active = label && !label.hidden;
    budget.resetSamples();
    budget.automatic = false;
    drive(400, 2, 100);
    out.slow = [
      budget.samples.length,
      label.querySelector('b').textContent,
      label.querySelector('span').textContent,
    ];
    budget.resetSamples();
    drive(1000 / 60, 4, 66);
    out.fast = label.querySelector('b').textContent;
    budget.automatic = true;
    budget.clear();
    const report = () => {
      drawScene();
      return [budget.step, budget.ratio, cinema.main.width, renderer.domElement.width, $('hud').offsetWidth];
    };
    out.high = report();
    drive(34, 13.2, 123);
    out.low = report();
    ui.open('pause');
    ui.perform('resolution');
    out.locked = report();
    ui.perform('resolution');
    ui.close();
    budget.choose(3);
    drive(16.6, 4.1, 80);
    out.delay = budget.step;
    drive(16.6, 4.1, 1401);
    out.after = report();
    const w = game.s.weather;
    Object.assign(w, { season: 3, rain: 0.99, wet: 0.02, wind: 1.14 });
    for (let i = 0; i < 90; i++) weatherStep(game, 0.1);
    const peak = w.wet;
    Object.assign(w, { season: 4, rain: 0.019, left: 130 });
    weatherStep(game, 0.01);
    const residue = w.wet;
    for (let j = 0; j < 300; j++) weatherStep(game, 0.1);
    out.dry = [peak, residue, w.wet];
    const previous = { low: lowDetail, cpu: softwareGraphics, auto: budget.automatic, step: budget.step };
    try {
      softwareGraphics = lowDetail = budget.automatic = true;
      budget.choose(0);
      resize();
      const before = renderer.domElement.width,
        hud = $('hud').offsetWidth;
      drive(55, 21, 119);
      const during = renderer.domElement.width;
      drive(22.1, 11.1, 901);
      out.fallback = [before, during, renderer.domElement.width, hud, $('hud').offsetWidth];
    } finally {
      lowDetail = previous.low;
      softwareGraphics = previous.cpu;
      budget.automatic = previous.auto;
      budget.choose(previous.step);
      resize();
    }
    return out;
  });
  console.log('Forced sustained pressure, full resolution lock, recovery, drying', result);
  assert.ok(
    result.fallback[1] < result.fallback[0] * 0.79 && result.fallback[1] > result.fallback[0] * 0.751
  );
  assert.equal(result.fallback[0], result.fallback[2]);
  assert.equal(result.fallback[3], result.fallback[4]);
  assert.equal(result.steady, 0);
  assert.ok(result.active);
  assert.deepEqual(result.slow, [90, '2,5 FPS', 'P95 400,0 мс']);
  assert.equal(result.fast, '60,0 FPS');
  assert.ok(result.low[0] >= 3 && result.low[2] < result.high[2] * 0.74);
  assert.deepEqual(result.low.slice(3), result.high.slice(3));
  assert.deepEqual(result.locked, result.high);
  assert.equal(result.delay, 3);
  assert.deepEqual(result.after, result.high);
  assert.ok(result.dry[0] > 0.8 && result.dry[1] > 0.795 && result.dry[2] < 0.422);
  await p.waitForTimeout(777);
  await shot('timetable');
  await p.keyboard.press('F3');
  assert.equal(await p.locator('#performanceReadout').isVisible(), false);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
