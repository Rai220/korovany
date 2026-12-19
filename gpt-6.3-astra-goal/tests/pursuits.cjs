// Full gameplay runs use the same input path as keyboard/controller. No
// position edits, enemy deletions, path changes or free gear on these runs.
const { testPage } = require('./browser.cjs');
testPage(async ({ page, start, shot, assert }) => {
  const click = (k) => page.click('[data-action="' + k + '"]');
  await start(3);
  await page.keyboard.press('e');
  await page.waitForFunction(() => game.mount && game.saga.first());
  await page.waitForTimeout(670);
  await shot('toll');
  const play = await page.evaluate(() => {
    if (ui.audio.on) ui.audio.toggle();
    const step = (n = 1) => {
      for (let k = 0; k < n; k++) {
        clock += 0.05;
        game.tick(0.05);
      }
    };
    const tap = (k) => {
      ui.press(k);
      delete ui.keys[k];
    };
    const check = (v, why) => {
      if (!v)
        throw Error(
          why +
            ' ' +
            JSON.stringify({
              x: game.p.x,
              z: game.p.z,
              h: game.mount?.id,
              age: game.saga.run?.age,
              screen: ui.screen,
              phase: game.saga.run?.phase,
              goal: game.objective().name,
              prompt: game.prompt?.kind,
              run: game.saga.run,
            })
        );
    };
    const show = () =>
      Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.startsWith(SAVE_KEY)));
    const results = [];
    ui.keys.KeyW = true;
    step(5);
    tap('KeyJ');
    step(4);
    check(game.saga.book.toll === 'hook' && game.saga.throw && game.saga.view.chain?.visible, 'hook');
    for (let k = 0; k < 100 && game.prompt?.kind !== 'cash'; k++) step();
    ui.keys = {};
    tap('KeyE');
    step(25);
    check(
      game.s.sold === 1 && game.saga.book.delivered && game.objective().where === world.barn.gate,
      'first delivery'
    );
    check(game.saga.available(), 'offer');
    const begin = (i, j) => {
      tap('Digit6');
      check(ui.screen === 'raids', 'journal');
      ui.perform('raid-' + i + '-' + j);
      step(3);
      check(!ui.screen && game.prompt?.kind === 'takeRaid', 'step onto road');
      tap('KeyE');
      check(game.mount?.id === game.saga.run.herd, 'hijack');
      ui.keys.KeyW = true;
    };
    function follow(aggressive = true, save = false) {
      let saved = false;
      for (let f = 0; f < 1270; f++) {
        const q = game.saga;
        if (!q.run || ui.screen) break;
        if (game.prompt?.kind === 'deliverRaid') {
          tap('KeyE');
          break;
        }
        if (save && !saved && q.run.d > 10 && game.s.entities.some((n) => n.raider && !n.dead)) {
          const was = JSON.stringify(q.run);
          const gold = game.p.gold;
          tap('KeyK');
          tap('KeyL');
          check(JSON.stringify(game.saga.run) === was && game.p.gold === gold, 'resume chase');
          saved = true;
          ui.keys.KeyW = true;
          continue;
        }
        if (aggressive) {
          const gate = q.gateAhead();
          if (gate?.a.kind === 'fire' && gate.delta < 4.18) tap('Space');
          if (q.target() && q.cool <= 0) tap('KeyJ');
        }
        step();
      }
      ui.keys = {};
      check(!game.saga.run && ui.screen === 'plunder' && (!save || saved), 'resolution');
      const r = game.saga.book.result;
      check(r.win === aggressive, 'chase result');
      if (aggressive) {
        check(r.load === 100, 'all cargo accounted for');
        check(
          r.gates.length > 0 && r.gates.every((mode) => ['hook', 'jump'].includes(mode)),
          'clear the road'
        );
      }
      check(!game.s.entities.some((n) => n.raider) && game.caravans.live.length === 4, 'roster on return');
      results.push([r.index, r.road, r.load, r.kills, r.gates.join(','), r.age.toFixed(1), r.reason]);
    }
    begin(1, 0);
    follow(false);
    check(!game.saga.book.choices.length, 'no reward after loss');
    ui.perform('back');
    step(2);
    check(game.saga.available(), 'retry');
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 2; j++) {
        begin(i, j);
        follow(true, i === 1 && j === 1);
        const r = game.saga.book.result;
        if (!j) {
          if (!i) {
            ui.start(3, roleSave(3));
            check(ui.screen === 'plunder' && !game.saga.book.result.settled, 'unsold loot restored');
            tap('Escape');
            check(ui.screen === 'plunder', 'reward input cannot be skipped');
          }
          const prev = game.p.gold,
            power = game.p.power;
          ui.perform(i === 2 ? 'raid-gold' : 'raid-gift');
          check(game.saga.book.choices[i] === (i === 2 ? 'gold' : 'gift'), 'bad ending');
          check(i !== 1 || game.p.power === power + 5, 'smith');
          check(i !== 2 || game.p.gold === prev + r.value, 'payment');
          const gold = game.p.gold;
          ui.perform('raid-gold');
          check(gold === game.p.gold, 'duplicate');
        } else check(r.settled && r.repeat, 'repeat safeguard');
        ui.perform('back');
        step(4);
      }
    }
    check(game.saga.ending() === 'sagaMercy' && game.saga.book.records.length === 6, 'ending');
    tap('KeyK');
    tap('KeyL');
    check(game.saga.ending() === 'sagaMercy', 'settlements lost');
    ui.menu();
    return { results, saved: JSON.stringify(show()) };
  });
  console.log('Story and six routes', play.results);
  await page.click('#chase');
  await shot('ride-table');
  await click('raid-2-1');
  await page.waitForFunction(() => game?.saga?.run?.phase === 'steal');
  await page.keyboard.press('e');
  await page.waitForFunction(() => !!game?.mount);
  await page.keyboard.down('w');
  await page.waitForFunction(() => game.saga.run?.d > 18, null, { timeout: 12000 });
  await page.keyboard.up('w');
  await shot('riders');
  const isolated = await page.evaluate(() => {
    const state = () =>
      JSON.stringify(
        Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.startsWith(SAVE_KEY)))
      );
    if (game.save()) throw Error('practice altered save');
    ui.press('KeyK');
    ui.press('KeyL');
    ui.menu();
    return state();
  });
  assert.equal(play.saved === isolated, true, 'trial must not change campaign');
  const fixtures = await page.evaluate(() => {
    const tap = (k) => {
      ui.press(k);
      delete ui.keys[k];
    };
    ui.start(3, roleSave(3));
    const g = game;
    const base = g.caravans.live.slice(0, 3);
    for (const h of base) h.owned = true;
    g.s.lastHerd = base[0].id;
    g.s.skyKeys = 1;
    g.saga.start(0, 0);
    tap('KeyE');
    tap('Space');
    g.tick(0.05);
    tap('Space');
    const noFly = !g.mount.flight;
    const r = g.saga.run;
    r.load = 0;
    g.saga.end(true);
    const noCargo = !!g.saga.run;
    g.tick(0.05);
    ui.perform('back');
    const held = base.every((h) => h.owned) && g.s.lastHerd === base[0].id;
    g.saga.book.choices = ['gold', 'gift', 'gold'];
    const ending = g.saga.ending();
    return { held, noFly, noCargo, ending };
  });
  assert.deepEqual(fixtures, { held: true, noFly: true, noCargo: true, ending: 'sagaGold' });
  console.log('Practice storage, simultaneous expiry, herd ownership, sky keys and endings', fixtures);
});
