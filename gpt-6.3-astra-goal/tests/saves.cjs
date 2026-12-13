const { testPage } = require('./browser.cjs');
testPage(async ({ page, start, assert, shot }) => {
  await page.evaluate(() => localStorage.setItem('korovany.gpt-6.3-astra.v1', 'private legacy slot'));
  await start(3);
  // Both manual -> auto and auto -> manual must work if the clock is frozen.
  await page.evaluate(() => {
    ui.start(3);
    const real = Date.now,
      stamp = Date.now();
    try {
      Date.now = () => stamp;
      for (const [manual, gold] of [
        [false, 130],
        [true, 131],
        [false, 132],
      ]) {
        game.p.gold = gold;
        if (!game.save(manual) || roleSave(3).hero.gold !== gold) throw Error('same-ms save ordering failed');
      }
    } finally {
      Date.now = real;
    }
  });
  const slots = await page.evaluate(() => {
    if (ui.audio.on) ui.audio.toggle();
    const report = [];
    for (const f of [3, 0, 2, 1]) {
      ui.start(f);
      if (f === 3) game.interact();
      game.tick(0.073);
      if (!game.save()) throw Error('manual slot missing');
      const gold = game.p.gold;
      game.p.gold += 1;
      game.tick(0.05);
      if (!game.save(false)) throw Error('auto slot missing');
      const manual = loadSave(slotName(f, true)),
        automatic = loadSave(slotName(f, false));
      report.push([
        f,
        manual.hero.f,
        automatic.hero.f,
        manual.hero.gold === gold,
        automatic.hero.gold === gold + 1,
        manual.mounted,
      ]);
    }
    ui.menu();
    return report;
  });
  assert.ok(slots.every(([r, m, s, a, b]) => r === s && r === m && a && b));
  await page.click('#archive');
  assert.equal(await page.locator('.saveGrid .entry').count(), 8);
  await shot('saves');
  await page.click('[data-action="restore-3-1"]');
  await page.waitForFunction(() => game && $('loading').hidden);
  assert.deepEqual(await page.evaluate(() => [game.role, game.mount?.id, game.p.gold]), [3, 0, 28]);
  await page.reload();
  await page.waitForFunction(() => ui && document.getElementById('loading').hidden);
  await page.click('#resume');
  await page.waitForFunction(() => game && $('loading').hidden);
  assert.equal(await page.evaluate(() => game.mount?.id), 0);
  const checks = await page.evaluate(() => {
    const ok = (v, k) => {
      if (!v) throw Error(k);
    };
    const p = game.p;
    game.caravans.leave();
    p.nextInjury = 1;
    p.gold = 178;
    game.wound();
    ok(p.wounds.leg === 1 && p.bleed, 'leg');
    game.medicine();
    game.tick(0.1);
    ok(wheelchair(game) && rizzi.seat.visible, 'wheelchair');
    game.save();
    ui.reload();
    ok(wheelchair(game), 'restore chair');
    game.buy(3);
    game.tick(0.1);
    ok(!wheelchair(game) && !rizzi.seat.visible && game.p.wounds.leg === 2, 'prosthetic leg');
    game.wound();
    ui.draw();
    ok(!$('blind').hidden, 'eye');
    game.buy(4);
    ui.draw();
    ok($('blind').hidden, 'prosthetic eye');
    game.wound();
    game.tick(0.1);
    ok(game.p.wounds.arm === 1 && game.p.bleed > 0, 'arm');
    game.buy(2);
    game.tick(0.1);
    ok(game.p.wounds.arm === 2 && !game.p.bleed, 'prosthetic hand');
    game.immune = 0;
    game.damage(game.p, 500);
    game.tick(0.033);
    ok(ui.screen === 'death', 'death screen');
    ui.perform('revive');
    game.tick(0.05);
    ok(!ui.screen && game.p.health > 0, 'revival');
    ok(loadSave(slotName(0, true))?.hero.f === 0, 'other faction');
    const before = localStorage.getItem(SAVE_KEY);
    localStorage.setItem(SAVE_KEY, '{}');
    ok(loadSave() === null, 'invalid save accepted');
    localStorage.setItem(SAVE_KEY, before);
    const method = Storage.prototype.setItem;
    let refused;
    try {
      Storage.prototype.setItem = () => {
        throw Error('deny');
      };
      refused = !game.save();
    } finally {
      Storage.prototype.setItem = method;
    }
    ok(refused && localStorage.getItem(SAVE_KEY) === before, 'storage rollback');
    return [refused, localStorage.getItem('korovany.gpt-6.3-astra.v1'), localStorage.length];
  });
  console.log('Manual and autosave pairs', slots, 'wounds, recovery, invalid storage, original key', checks);
  assert.equal(checks[1], 'private legacy slot');
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
