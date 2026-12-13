const { testPage } = require('./browser.cjs');
async function exercise(touch) {
  const viewport = touch ? { width: 390, height: 844 } : { width: 1280, height: 800 };
  await testPage(
    async ({ start, page: p, assert, shot }) => {
      const key = (k) => p.keyboard.press(k);
      const click = (id) => (touch ? p.tap('[data-action=' + id + ']') : p.click('[data-action=' + id + ']'));
      const saves = () =>
        p.evaluate(() =>
          Object.fromEntries(
            Object.entries(localStorage).filter(([k]) => k.startsWith(SAVE_KEY) && !k.includes('mix'))
          )
        );
      await start(3);
      await key('e');
      await key('k');
      await key('Escape');
      await click('menu');
      const orig = await saves();
      assert.ok(Object.keys(orig).length >= 3);
      await key('d');
      await p.waitForSelector('[data-action=rehearse]');
      await p.evaluate(async () => {
        await Promise.all([...$('panel').querySelectorAll('img')].map((q) => q.decode()));
        const image = new Image();
        image.src = 'assets/arena/hunt.jpg';
        await image.decode();
        await new Promise(requestAnimationFrame);
      });
      await shot(touch ? 'practice-select-touch' : 'practice-select');
      await click('rehearse');
      await p.waitForFunction(
        () => game?.s.practice && game.s.bossActive && game.hunt?.n.mode === 'arrive' && game.mount
      );
      await key('k');
      await key('l');
      await p.waitForTimeout(544);
      assert.ok(
        await p.evaluate(
          () => game?.s.practice && !stateValid(game.s) && !game.save() && game.hunt.n.hp === 819
        )
      );
      await key('Escape');
      await shot(touch ? 'practice-pause-touch' : 'practice-pause');
      await click('rehearse');
      await p.waitForFunction(() => !ui.screen && game.s.practice && game.hunt.n.age < 0.613);
      const result = await p.evaluate(() => {
        const g = game;
        if (ui.audio.on) ui.audio.toggle();
        const tap = (k) => {
          ui.press(k);
          delete ui.keys[k];
        };
        const list = [];
        for (let i = 0; i < 3097 && !ui.screen; i++) {
          const p = g.p,
            h = g.mount,
            n = g.hunt.n,
            m = n.mode;
          ui.keys = {};
          if (m !== list.at(-1)) list.push(m);
          if (!n.dead) {
            if (p.health < 64 && p.potions) tap('KeyH');
            if (m === 'shower') {
              if (n.delay < 0.261 && n.delay > 0.186 && !g.dodge) {
                ui.keys.KeyD = true;
                tap('KeyX');
              }
            } else if (g.hunt.window()) {
              if (p.resonance >= 50) tap('KeyZ');
              else {
                if (!p.range) tap('Digit2');
                ui.keys.KeyJ = true;
              }
            } else if (m === 'fall') {
              if (h && n.clock < 0.081) tap('KeyT');
              if (!h && p.range) tap('Digit1');
            } else if (['down', 'lunge', 'claw'].includes(m)) {
              if (h) {
                if (n.rammed) {
                  if (h.speed > 1.8) ui.keys.KeyS = true;
                  else tap('KeyE');
                } else if (!h.rush && n.clock > 0.141 && h.chargeCD <= 0) {
                  if (cos(angle(h, n) - h.yaw) > 0.975) tap('KeyX');
                  else tap('KeyT');
                }
              } else if (m === 'lunge' && n.delay < 0.263 && !g.dodge) tap('KeyX');
              else if (g.prompt?.kind === 'execute') tap('KeyE');
              else if (dist(n, p) > 2.41) {
                ui.keys.KeyW = true;
                if (!world.clear(g.p, n, 0.363)) ui.keys.KeyD = true;
              } else ui.keys.KeyJ = true;
            }
          }
          clock += 1 / 45;
          g.tick(1 / 45);
        }
        return [ui.screen, g.s.won, g.s.hunt.slain, g.hunt.n.rams, list];
      });
      console.log(viewport, result);
      assert.deepEqual(result.slice(0, 3), ['victory', true, true]);
      assert.ok(result[3] > 0 && result[4].includes('shower'));
      await shot(touch ? 'practice-victory-touch' : 'practice-victory');
      await click('rehearse');
      await p.waitForFunction(() => !ui.screen && game.hunt.n.hp === 819);
      const state = await p.evaluate(() => {
        let g = game;
        for (let i = 0; i < 800 && !ui.screen; i++) {
          clock += 0.05;
          g.tick(0.05);
        }
        return [ui.screen, game.s.won];
      });
      assert.deepEqual(state, ['death', false]);
      await click('menu');
      assert.deepEqual(await saves(), orig);
    },
    { viewport, isMobile: touch, hasTouch: touch }
  );
}
(async () => {
  await exercise(false);
  await exercise(true);
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
