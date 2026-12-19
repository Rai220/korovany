const { testPage } = require('./browser.cjs');
(async () => {
  await testPage(async ({ page: p, shot, start, assert }) => {
    const key = (k) => p.keyboard.press(k);
    await key('ArrowDown');
    assert.equal(await p.evaluate(() => menuView.id), 0);
    await key('ArrowUp');
    await start();
    await p.waitForFunction(() => ui.audio.speaking && rizzi.avatar.talking);
    await shot('booted');
    assert.ok(await p.evaluate(() => game.p.f === 3 && game.prompt?.kind === 'ride'));
    await p.click('#prompt');
    await p.waitForTimeout(700);
    assert.equal(await p.evaluate(() => game.mount?.id), 0);
    await p.keyboard.down('w');
    await p.waitForFunction(() => game.prompt?.kind === 'cash');
    await p.keyboard.up('w');
    await key('e');
    assert.equal(await p.evaluate(() => game.s.sold), 1);
    await key('c');
    await shot('commands');
    await p.click('[data-action=herdIndex]');
    await shot('allCows');
    assert.equal(await p.locator('.records article').count(), 12);
    await p.click('[data-action=markHerd-3]');
    assert.equal(await p.evaluate(() => game.focus.id), 3);
    await key('m');
    await p.click('[data-action=locate]');
    await p.locator('#atlas').click({ position: { x: 73, y: 161 } });
    assert.ok(await p.evaluate(() => game.focus && !ui.screen));
    await key('Tab');
    await p.click('[data-action=page-4]');
    await p.click('[data-action=saddle-0]');
    assert.ok(await p.evaluate(() => game.s.perks.speed));
    await key('Tab');
    await key('k');
    const balance = await p.evaluate(() => game.p.gold);
    await key('l');
    assert.equal(await p.evaluate(() => game.p.gold), balance);
    await p.keyboard.down('w');
    await p.waitForTimeout(430);
    await p.keyboard.up('w');
    await key('Space');
    await p.waitForFunction(() => game.p.vy > 1);
    await key('Space');
    await p.waitForFunction(() => game.p.gliding, null, { timeout: 2500 });
    await p.waitForFunction(() => !game.p.gliding);
    await key('b');
    await p.waitForFunction(() => rizzi.motion.weights.dance > 0.9);
    await key('b');
    await key('i');
    const before = await p.evaluate(() => game.s.time);
    await p.selectOption('#emote', 'wave');
    await p.waitForTimeout(660);
    await shot('portraitUI');
    const download = p.waitForEvent('download', { timeout: 12000 });
    await p.click('#photoSnap');
    const target = await download;
    // Operates on the PNG bytes in either a standalone launch or the
    // shared local engine, without relying on a browser-side file path.
    const data = await require('node:stream/consumers').buffer(await target.createReadStream());
    assert.equal(data.readUInt32BE(0), 0x89504e47);
    assert.ok(data.readUInt32BE(16) >= 2400);
    assert.equal(before, await p.evaluate(() => game.s.time));
    await key('i');
    await p.mouse.click(630, 398);
    await p.waitForTimeout(165);
    const around = await p.evaluate(() => game.s.yaw);
    if (await p.evaluate(() => !!document.pointerLockElement)) await p.mouse.move(664, 422);
    else {
      await p.mouse.down();
      await p.mouse.move(664, 422);
      await p.mouse.up();
    }
    await p.waitForTimeout(170);
    const mouse = await p.evaluate(() => [game.s.yaw, !!document.pointerLockElement]);
    assert.notEqual(mouse[0], around);
    await p.evaluate(() => ui.open('pause'));
    await p.click('[data-action=quality]');
    await p.click('[data-action=back]');
    const pad = await p.evaluate(() => {
      const driver = new Controller();
      const send = (which, axes = [0, 0, 0, 0]) => {
        const st = {
          connected: true,
          mapping: 'standard',
          axes,
          buttons: Array.from({ length: 16 }, (_, k) => ({ pressed: which === k, value: +(which === k) })),
        };
        driver.update(st, 1 / 30);
      };
      const gun = game.p.range;
      send(14);
      send(-1);
      const swapped = gun !== game.p.range;
      send(0, [0.81, -0.86, 0.74, 0.48]);
      const axis = ui.axis,
        moving = game.p.vy > 0;
      send(-1);
      send(8);
      const mapped = ui.screen;
      send(-1);
      send(1);
      driver.update(null, 0.01);
      return [swapped, axis.x, -axis.y, moving, mapped, ui.screen];
    });
    assert.ok(pad[0] && pad[1] > 0.65 && pad[2] > 0.65 && pad[3] && pad[4] === 'map' && pad[5] === '');
    console.log('Keyboard, pointer, chart, shop, dance, glider, photo PNG, simulated controller', mouse, pad);
    console.log(
      'Voice tracks decoded and non-silent',
      await p.evaluate(async () => {
        const a = ui.audio;
        for (const code of Object.keys(window.lines)) {
          await a.speak(code);
          const v = a.playing?.buffer.getChannelData(0);
          if (!v || !v.some((n) => Math.abs(n) > 0.07)) throw Error('missing ' + code);
        }
        a.stopSpeech();
        // A bounded LRU contains only the most recent decodes.
        const decoded = Object.keys(window.lines).length;
        const capacity = budget.lean ? 10 : lowDetail ? 22 : 64;
        if (a.cache.size > capacity) throw Error('Voice buffer cache exceeded budget');
        return { decoded, resident: a.cache.size, capacity };
      })
    );
  });
  await testPage(
    async ({ page: p, shot, start, assert }) => {
      await shot('phone-menu');
      await p.tap('#start');
      await p.waitForFunction(() => game && game.s.time > 0.36);
      await shot('phone-hud');
      await p.tap('[data-key=KeyE]');
      await p.waitForTimeout(590);
      assert.equal(await p.evaluate(() => game.mount?.id), 0);
      await p.tap('[data-key=KeyQ]');
      assert.ok(await p.evaluate(() => game.mount.wedge));
      await p.tap('[data-key=KeyC]');
      await p.waitForTimeout(140);
      await shot('phone-drive');
      await p.tap('[data-action=rideOff]');
      await p.tap('#moreActs');
      await p.tap('[data-action=quick-B]');
      assert.ok(await p.evaluate(() => game.p.dance));
      await p.setViewportSize({ width: 844, height: 390 });
      await p.waitForTimeout(380);
      await shot('phone-land');
      const stick = await p.locator('#stick').boundingBox();
      const startPos = await p.evaluate(() => [game.p.x, game.p.z]);
      const cd = await p.context().newCDPSession(p);
      const at = (type, x, y) =>
        cd.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 0 }],
        });
      await at('touchStart', stick.x + stick.width / 2, stick.y + stick.height / 2);
      await at('touchMove', stick.x + stick.width / 2, stick.y + 2);
      await p.waitForTimeout(820);
      await at('touchEnd');
      await p.waitForTimeout(160);
      const end = await p.evaluate(() => [game.p.x, game.p.z]);
      assert.ok(Math.hypot(startPos[0] - end[0], startPos[1] - end[1]) > 0.31);
      console.log('Touch mount, formation, dismount, action palette, stick', startPos, end);
    },
    { hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } }
  );
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
