// Optional viewport check. Use real touch events at the camp and on return
// to the trail, including a simulated orientation change while seated.
const { testPage } = require('./browser.cjs');
testPage(
  async ({ page: p, start, shot, assert }) => {
    await start(3);
    await p.evaluate(() => {
      game.opening?.stop(game);
      ui.audio.stopSpeech();
      const v = game.tales.fires[0];
      Object.assign(game.p, { x: v.x, z: v.z + 1.84, lift: 0, vy: 0, yaw: PI });
      game.s.yaw = PI;
      game.s.pitch = 0.109;
      game.s.weather.hour = 19.24;
      game.updateCamera(0);
      game.findPrompt();
      ui.draw();
    });
    await p.tap('[data-key=KeyE]');
    await p.waitForFunction(() => ui.screen === 'camp');
    await shot('touch-log');
    await p.tap('[data-action=sit]');
    await p.waitForFunction(() => game.restView?.weight === 1);
    for (const [width, height] of [
      [390, 844],
      [844, 390],
      [320, 568],
      [1280, 720],
      [390, 844],
    ]) {
      await p.setViewportSize({ width, height });
      await p.waitForFunction((w) => W === w, width);
      await p.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      const state = await p.evaluate(() => {
        const button = $('prompt'),
          b = button.getBoundingClientRect();
        const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
        const fire = game.restView.fire;
        const head = rizzi.likeness.head.localToWorld(vec(0, 0.068, 0.047)).project(camera);
        const flame = vec(fire.x, fire.y + 0.881, fire.z).project(camera);
        return {
          reachable: button.contains(hit) && b.x >= 0 && b.right <= W && b.y >= 0 && b.bottom <= H,
          rect: [b.x, b.y, b.width, b.height].map(Math.round),
          projected: [head.x, head.y, flame.x, flame.y].map((n) => +n.toFixed(3)),
          label: button.textContent,
        };
      });
      assert.ok(state.reachable && state.label.includes('Встать'), JSON.stringify(state));
      assert.ok(
        state.projected.every((n) => Math.abs(n) < 0.89) && state.projected[0] * state.projected[2] < 0
      );
      console.log(width, height, JSON.stringify(state));
      await shot('touch-rest-' + width);
    }
    await p.tap('#prompt');
    await p.waitForFunction(() => !game.travelMove && !game.restView);
    assert.ok(await p.locator('[data-key=KeyE]').isVisible());
    await shot('touch-back');
    console.log('Touch exit to trail passed');
  },
  { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
