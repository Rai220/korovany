const { testPage } = require('./browser.cjs');
async function exercise(width, height, all) {
  await testPage(
    async ({ page: p, start, assert, shot }) => {
      await start(3);
      const houses = await p.evaluate(() => world.doors.filter((d) => d.kind !== 'dungeon').map((d) => d.id));
      const seen = [];
      for (const id of all ? houses : ['1-0', '3-0']) {
        const opened = await p.evaluate((id) => {
          const g = game,
            hero = g.p;
          if (inside) leaveRoom(g);
          const d = world.doors.find((d) => d.id === id);
          Object.assign(hero, { x: d.x, z: d.z, yaw: d.turn + PI });
          g.interact();
          if (!inside) throw Error('Unable to enter ' + id);
          const q = inside.objects.find((o) => o.kind === 'host'),
            v = world.path(hero, q).at(-1);
          if (!q || !v) throw Error('missing host at ' + id);
          Object.assign(hero, { x: v.x, z: v.z });
          ui.audio.stopSpeech();
          g.place();
          world.update(hero, g.s.time);
          g.interact();
          const talk = ui.conversation;
          if (!talk) throw Error('no conversation in ' + id + ' ' + ui.screen);
          return { time: g.s.time, name: q.data, code: talk.code, actor: talk.actor.identity.name };
        }, id);
        assert.equal(opened.actor, opened.name);
        await p.waitForFunction(
          (q) =>
            ui.audio.playing && window.lines[ui.audio.lineCode][0] === q.name && ui.audio.lineCode === q.code,
          opened
        );
        await p.waitForTimeout(470);
        await shot('talk-' + width + '-' + id);
        const checks = await p.evaluate(({ time }) => {
          const talk = ui.conversation,
            r = talk.actor.skull.getWorldPosition(vec()).project(camera);
          const bounds = $('panel').getBoundingClientRect(),
            x = ((1 + r.x) * innerWidth) / 2,
            y = ((1 - r.y) * innerHeight) / 2;
          const shown =
            x > 0 && y > 0 && x < innerWidth && y < innerHeight && (x < bounds.left || y < bounds.top);
          const visibleButton = Array.from($('panel').querySelectorAll('button')).every((b) => {
            const f = b.getBoundingClientRect();
            return b.contains(document.elementFromPoint(f.x + 0.5 * f.width, f.y + 0.5 * f.height));
          });
          return {
            still: time === game.s.time,
            shown,
            visibleButton,
            active: talk.actor.root.visible,
            frame: [x, y, bounds.left, bounds.top],
          };
        }, opened);
        assert.ok(checks.still && checks.shown && checks.active, JSON.stringify([id, checks]));
        if (all) assert.ok(checks.visibleButton, 'inaccessible option in ' + id);
        if (id === '1-0') {
          const before = await p.evaluate(() => ui.audio.epoch);
          await p.click('.repeatLine');
          await p.waitForFunction((before) => ui.audio.playing && ui.audio.epoch > before, before);
        }
        if (id === '3-0') {
          const expression = await p.evaluate(async () => {
            let range = [1, 0];
            for (let j = 0; j < 22; j++) {
              await new Promise((resolve) => requestAnimationFrame(resolve));
              const v = ui.conversation.actor.viseme.value.y;
              range = [min(range[0], v), max(range[1], v)];
            }
            return range[1] - range[0];
          });
          assert.ok(expression > 0.13, 'Mouth did not follow speech ' + expression);
        }
        seen.push(opened.name);
        if (id === '3-4' && all) {
          await p.click('[data-action=hire]');
          const check = await p.evaluate(() => {
            leaveRoom(game);
            const n = game.fighters.find((n) => n.id === game.s.companion.id);
            const name = game.actors.get(n)?.identity.name;
            game.save();
            ui.reload();
            return [
              name,
              game.actors.get(game.fighters.find((n) => n.id === game.s.companion.id))?.identity.name,
            ];
          });
          assert.deepEqual(check, ['Федя', 'Федя']);
        } else await p.keyboard.press('Escape');
        const state = await p.evaluate(
          () =>
            !ui.screen &&
            !ui.conversation &&
            !camera.view?.enabled &&
            !document.body.classList.contains('speakingScene')
        );
        assert.ok(state, 'Camera not released in ' + id);
      }
      console.log(width + 'x' + height, seen.join(', '));
      assert.equal(new Set(seen).size, all ? 16 : 2);
    },
    { viewport: { width, height }, isMobile: !all, hasTouch: !all }
  );
}
(async () => {
  await exercise(1280, 800, true);
  await exercise(390, 844, false);
  await exercise(844, 390, false);
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
