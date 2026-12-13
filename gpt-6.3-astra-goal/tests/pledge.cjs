const { testPage } = require('./browser.cjs');
async function meeting(touch) {
  const viewport = touch ? { width: 390, height: 844 } : { width: 1280, height: 800 };
  await testPage(
    async ({ page: p, assert, start, shot }) => {
      await start(3);
      const tap = async (key) =>
        touch ? p.tap('[data-key=Key' + key + ']') : p.keyboard.press(key.toLowerCase());
      await p.keyboard.press('t');
      const frame = await p.evaluate(() => {
        const g = game,
          s = g.s;
        g.opening?.stop(g);
        s.sold = 1;
        s.raid = s.nextEvent = g.tales.nestTimer = 1e5;
        dateFire(s, 15.5);
        const q = world.barn.clue;
        Object.assign(g.p, { x: q.x - 1.09, z: q.z - 0.09, yaw: PI / 2, lift: 0, vy: 0 });
        s.yaw = PI / 2;
        g.place();
        g.updateCamera(0);
        world.update(g.p, s.time);
        g.findPrompt();
        ui.draw();
        return [g.prompt?.kind, g.p.potions, g.p.resonance];
      });
      assert.equal(frame[0], 'cinder');
      await tap('E');
      await p.waitForFunction(() => game.inspection?.active > 0.93 && rizzi.token?.visible);
      const grip = await p.evaluate(() => {
        const value = armaturePoint(rizzi, 'rightHand').distanceTo(rizzi.token.position);
        const hold = game.inspection.active;
        return [value, hold, game.s.byre.bell, game.objective().where === game.people.local(0)];
      });
      assert.ok(grip[0] < 0.113 && grip[2] && grip[3], JSON.stringify(grip));
      assert.equal(await p.evaluate(() => game.p.health), 110, 'The bell at the threshold must be safe');
      // Step back through the door. The sides of the aisle still burn.
      await p.keyboard.down('s');
      await p.waitForFunction(() => !game.inspection);
      await p.keyboard.up('s');
      await p.evaluate(() => {
        const g = game,
          q = g.people.local(0);
        Object.assign(g.p, { x: q.x + 0.376, z: q.z + 1.989, yaw: PI, lift: 0, vy: 0 });
        g.s.yaw = PI;
        g.place();
        g.updateCamera(0);
        g.placeHerds();
        world.update(g.p, g.s.time);
        g.findPrompt();
        ui.draw();
      });
      await tap('E');
      await p.waitForFunction(
        () =>
          ui.screen === 'resident' &&
          ui.conversation?.code === 'ashOath' &&
          ui.audio.playing &&
          ui.audio.lineCode === 'ashOath'
      );
      await p.waitForTimeout(571);
      const portrait = await p.evaluate(() => {
        const a = ui.conversation.actor,
          eye = a.avatar.head.localToWorld(vec(0, 0.063, 0.087)).project(camera);
        const x = (eye.x + 1) * innerWidth * 0.5,
          y = (1 - eye.y) * innerHeight * 0.5;
        const panel = $('panel').getBoundingClientRect();
        const button = document.querySelector('[data-action="oath"]'),
          at = button.getBoundingClientRect();
        const z = a.avatar.stone
          .getWorldPosition(vec())
          .distanceTo(a.rig.bones['wrist-1'].getWorldPosition(vec()));
        return {
          x,
          y,
          z,
          clear: x >= 0 && x < innerWidth && y > 0 && y < innerHeight && (x < panel.left || y < panel.top),
          canTap: button.contains(document.elementFromPoint(at.x + at.width * 0.5, at.y + at.height * 0.5)),
        };
      });
      assert.ok(portrait.canTap && portrait.clear && Number.isFinite(portrait.z), JSON.stringify(portrait));
      await shot(touch ? 'oath-phone' : 'oath-desktop');
      if (touch) await p.tap('[data-action=oath]');
      else await tap('E');
      await p.waitForFunction(() => game.s.hunt.oath && !ui.screen);
      await p.waitForFunction(() => ui.audio.lineCode === 'ashCall' && !!ui.audio.playing);
      const state = await p.evaluate(() => {
        const g = game,
          s = g.s;
        const result = [
          s.voiceLog.ashOath != null,
          g.p.potions,
          g.objective().where?.id,
          loadSave()?.hunt?.oath,
          g.p.health,
          !!rizzi.token?.visible,
        ];
        ui.perform('oath');
        result.push(g.p.potions);
        return result;
      });
      assert.deepEqual(state, [true, frame[1] + 2, 'echo', true, 110, true, frame[1] + 2]);
      console.log('Bell, Iva and the first target', viewport, portrait, state);
      await p.keyboard.press('k');
      await p.keyboard.press('l');
      await p.waitForFunction(() => game.s.hunt.oath && game.s.byre?.bell && rizzi.token?.visible);
      const loaded = await p.evaluate(() => [game.objective().where?.id, game.p.potions, !!game.inspection]);
      assert.deepEqual(loaded, ['echo', frame[1] + 2, false]);
    },
    { viewport, isMobile: touch, hasTouch: touch }
  );
}
(async () => {
  await meeting(false);
  await meeting(true);
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
