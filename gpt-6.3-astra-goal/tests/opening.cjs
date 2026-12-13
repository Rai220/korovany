const { testPage } = require('./browser.cjs');
async function firstLook(width, height, phone = false) {
  await testPage(
    async ({ page: p, shot, assert, start }) => {
      await start(3);
      // The normal game is already live underneath the opening shot.
      const check = async () => {
        const s = await p.evaluate(() => {
          const a = rizzi.avatar,
            b = $('prompt').getBoundingClientRect(),
            point = a.vrm.humanoid.getRawBoneNode('head').getWorldPosition(vec()).project(camera);
          return {
            motion: !!game.opening,
            voice: a.talking,
            visible: rizzi.root.visible,
            head: [point.x, point.y],
            mouth: a.face.aa + a.face.oh,
            action: game.prompt?.kind,
            button: $('prompt').contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)),
          };
        });
        assert.ok(s.motion && s.voice && s.visible && s.button && s.action === 'ride', JSON.stringify(s));
        assert.ok(s.head.every((v) => Number.isFinite(v) && Math.abs(v) < 0.7));
        return s;
      };
      await p.waitForFunction(() => game.opening?.time > 1.09);
      const a = await check();
      await shot('opening-think-' + width);
      await p.waitForFunction(() => game.opening?.time > 2.457);
      const b = await check();
      await shot('opening-shrug-' + width);
      if (phone) await p.tap('#prompt');
      else await p.waitForFunction(() => !game.opening && ui.audio.lineCode !== 'intro');
      assert.ok(await p.evaluate(() => !game.opening && !document.body.classList.contains('firstLook')));
      if (!phone) await p.keyboard.press('e');
      assert.equal(await p.evaluate(() => game.mount?.id), 0);
      await p.waitForFunction(() => ui.audio.lineCode === 'steal');
      await shot('opening-onward-' + width);
      await p.keyboard.press('k');
      await p.keyboard.press('l');
      assert.ok(await p.evaluate(() => !game.opening && game.mount?.id === 0));
      console.log(width, height, 'visible face, prompt, controls and resume', a.head, b.head);
    },
    { viewport: { width, height }, isMobile: phone, hasTouch: phone }
  );
}
(async () => {
  await firstLook(1440, 900);
  await firstLook(390, 844, true);
  await testPage(async ({ page: p, start, assert }) => {
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await start(3);
    assert.ok(await p.evaluate(() => !game.opening && game.prompt?.kind === 'ride'));
    await p.keyboard.press('w');
    await p.keyboard.press('e');
    assert.equal(await p.evaluate(() => game.mount?.id), 0);
  });
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
