// WEBGL_lose_context simulates a browser reclaiming the graphics device.
// The campaign, CPU assets, inventory, and frame loop should survive.
const { testPage } = require('./browser.cjs');
testPage(async ({ page, start, assert, shot }) => {
  await start(3);
  await page.keyboard.press('e');
  await page.waitForFunction(() => game.mount?.id === 0 && cinema.main);
  await page.keyboard.down('w');
  await page.waitForTimeout(500);
  await page.keyboard.up('w');
  const before = await page.evaluate(() => {
    ui.open('pause');
    const gl = renderer.getContext(),
      emulate = gl.getExtension('WEBGL_lose_context');
    if (!emulate) throw Error('No context loss simulation');
    window.testDevice = emulate;
    const position = [game.p.x, game.p.z, game.p.rideMeters, game.mount.id];
    emulate.loseContext();
    return position;
  });
  await page.waitForFunction(() => displayClock.lost);
  await page.waitForTimeout(120);
  await page.evaluate(() => testDevice.restoreContext());
  await page.waitForFunction(() => !displayClock.lost && cinema?.metrics.frames > 0);
  assert.deepEqual(await page.evaluate(() => [game.p.x, game.p.z, game.p.rideMeters, game.mount.id]), before);
  await page.keyboard.press('Escape');
  await page.keyboard.down('w');
  await page.waitForFunction((d) => game.p.rideMeters > d + 0.65, before[2]);
  await page.keyboard.up('w');
  const after = await page.evaluate(() => {
    drawScene();
    const gl = renderer.getContext();
    const bytes = new Uint8Array(128 * 128 * 4);
    gl.readPixels(360, 290, 128, 128, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    const colors = new Set();
    for (let i = 0; i < bytes.length; i += 4) colors.add(bytes[i] * 256 + bytes[i + 1]);
    return {
      gl: gl.getError(),
      colors: colors.size,
      mounted: game.mount.id,
      meters: game.p.rideMeters,
      rays: cinema.metrics.traced,
      frames: cinema.metrics.frames,
    };
  });
  await shot('restored');
  const second = await page.evaluate(() => {
    ui.start(2);
    game.tick(1 / 60);
    drawScene();
    return { gl: renderer.getContext().getError(), role: game.role };
  });
  assert.deepEqual(second, { gl: 0, role: 2 });
  console.log('After WebGL restore', JSON.stringify({ before, after }));
  assert.ok(after.colors > 200 && after.gl === 0 && after.mounted === 0 && after.frames > 1);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
