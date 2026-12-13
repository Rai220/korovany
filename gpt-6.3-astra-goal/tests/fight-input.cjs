// Verify the actual touch targets, the simultaneous modifier mapping and
// the physical control events. A keyboard-only input simulation would miss
// clipping, hidden buttons, and a stale pointer capture after a rematch.
const { testPage } = require('./browser.cjs');
testPage(
  async ({ page: p, shot, assert }) => {
    const touch = (key) => p.tap('[data-key="' + key + '"]');
    await p.tap('#trials');
    await p.tap('[data-action=bout-1]');
    await p.waitForFunction(() => game?.trial?.index === 1 && game.duel.draw === 1);
    await touch('Heavy');
    await p.waitForFunction(() => game.duel.events.heavy >= 1);
    assert.ok(await p.evaluate(() => !ui.keys.Heavy && !ui.keys.KeyJ));
    await p.tap('#pause');
    await p.tap('[data-action=bout-1]');
    await p.waitForFunction(() => game.duel.draw >= 0.9);
    await touch('KeyX');
    await p.waitForFunction(() => game.quick);
    const guard = await p.evaluate(() => {
      const driver = new Controller();
      const axis = {
        connected: true,
        mapping: 'standard',
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })),
      };
      const press = (...keys) => {
        for (const [i, q] of axis.buttons.entries()) q.pressed = keys.includes(i);
        driver.update(axis, 0.016);
      };
      const fresh = () => {
        game.trial.again(game);
        for (let i = 0; i < 41; i++) game.tick(1 / 60);
      };
      fresh();
      press(2, 7);
      game.tick(1 / 60);
      const action = game.duel.move;
      press();
      game.tick(1 / 60);
      const held = !!(ui.keys.KeyJ || ui.keys.ShiftLeft || ui.keys.Heavy);
      fresh();
      press(6);
      game.tick(1 / 60);
      const defending = game.guard;
      press();
      game.tick(1 / 60);
      const tap = game.guard;
      press(1);
      game.tick(1 / 60);
      const quick = game.quick;
      press();
      fresh();
      return { action, held, defending, tap, quick };
    });
    assert.deepEqual(guard, { action: 'cleave', held: false, defending: true, tap: true, quick: true });
    await touch('KeyF');
    assert.ok(await p.evaluate(() => game.guard || game.duel.guardTap > game.s.time));
    const portrait = await p.evaluate(() => {
      // Stop time after the real controls test to inspect every layout.
      ui.screen = 'layout';
      return game.trial.stage.title;
    });
    assert.equal(portrait, 'Ильва Двуликая');
    for (const [width, height] of [
      [390, 844],
      [844, 390],
      [320, 568],
      [1024, 768],
    ]) {
      await p.setViewportSize({ width, height });
      await p.waitForTimeout(145);
      const targets = await p.evaluate(() => {
        ui.draw();
        const buttons = [...$('tb').querySelectorAll('button')].filter((q) => q.offsetWidth);
        const covers = [];
        for (const q of buttons) {
          const a = q.getBoundingClientRect();
          const top = document.elementFromPoint(a.x + a.width / 2, a.y + a.height / 2);
          if (
            a.x < 0 ||
            a.right > W + 0.5 ||
            a.y < -0.1 ||
            a.bottom > H + 0.5 ||
            top?.closest('button') !== q
          )
            covers.push([q.dataset.key, a.x, a.y, top?.tagName]);
        }
        const a = $('boutTime').getBoundingClientRect(),
          b = $('pause').getBoundingClientRect();
        if (a.x < b.right && a.right > b.x && a.y < b.bottom && a.bottom > b.y) covers.push('pause');
        return { keys: buttons.map((q) => q.dataset.key), covers };
      });
      assert.deepEqual(targets.covers, [], JSON.stringify([width, targets]));
      assert.equal(targets.keys.length, 9);
      for (const k of ['KeyF', 'KeyJ', 'KeyX', 'KeyE', 'Heavy']) assert.ok(targets.keys.includes(k));
      await shot('trial-touch-' + width);
    }
    console.log('Touch, simultaneous RT + X, LT, B, four sizes', guard);
  },
  { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
