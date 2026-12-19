// Capture the main road scenes without moving any actors or the camera
// by hand. The frozen browser clock lets us photograph the grapnel in flight.
const { testPage } = require('./browser.cjs');
testPage(
  async ({ page: p, assert, shot }) => {
    await shot('menu');
    await p.click('#chase');
    await p.evaluate(async () => {
      const el = new Image();
      el.src = 'assets/saga/ambush.webp';
      await el.decode();
    });
    await p.waitForTimeout(80);
    await shot('offer');
    await p.click('[data-action=raid-1-0]');
    await p.waitForFunction(() => game?.saga?.run);
    await p.waitForFunction(() => game.saga.run.age > 0.55);
    await shot('ambush');
    // Hold the frame scheduler at a known position. Only the page under
    // inspection sees this instrumentation and the game still draws itself.
    await p.evaluate(() => {
      ui.audio.stopSpeech();
      if (ui.audio.on) ui.audio.toggle();
      displayClock.present = () => {};
      ui.press('KeyE');
      delete ui.keys.KeyE;
      ui.keys.KeyW = true;
    });
    const advance = async (d, key = null, n = 0) => {
      const out = await p.evaluate(
        ({ d, key, n }) => {
          const g = game;
          let guard = 0;
          const step = () => {
            clock += 1 / 60;
            g.tick(1 / 60);
          };
          while (!ui.screen && g.saga.run?.d < d && guard++ < 360) step();
          if (key) {
            ui.press(key);
            delete ui.keys[key];
          }
          for (let k = 0; k < n; k++) step();
          drawScene();
          const r = g.saga.run;
          return [
            r?.d,
            r?.load,
            r?.gates,
            g.s.entities.filter((v) => v.raider && !v.dead).length,
            renderer.getContext().getError(),
          ];
        },
        { d, key, n }
      );
      console.log('Road', JSON.stringify(out));
      assert.ok(out[0] >= d && out[4] === 0);
    };
    await advance(5);
    await shot('road');
    await advance(6, 'KeyJ', 9);
    await shot('chain');
    await advance(9);
    await shot('smash');
    await advance(24);
    await shot('wolf');
    await advance(27);
    await shot('danger');
    await advance(28, 'KeyJ', 10);
    await shot('catch');
    await advance(31);
    await shot('fall');
    await advance(31, 'Space', 27);
    await shot('jump');
    assert.deepEqual(await p.evaluate(() => game.saga.run.gates), ['hook', 'jump']);
    await advance(39);
    await shot('escape');
    await p.evaluate(() => {
      ui.open('pause');
    });
    await p.click('[data-action=menu]');
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [844, 390],
      [1024, 768],
    ]) {
      await p.setViewportSize({ width, height });
      await p.click('#chase');
      const box = await p.evaluate(() => [$('panel').clientWidth, $('panel').scrollWidth]);
      assert.ok(box[1] <= box[0] + 1, 'ambush panel overflow ' + width + ' ' + box);
      await shot('board-' + width);
      await p.keyboard.press('Escape');
    }
  },
  { viewport: { width: 1600, height: 900 } }
);
