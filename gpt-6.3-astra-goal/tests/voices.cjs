// Exercise the user-facing dry voice browser, mute controls and story timing.
const { testPage } = require('./browser.cjs');
async function main() {
  await testPage(async ({ page: p, shot, start, assert }) => {
    const select = (a) => p.click('[data-action="' + a + '"]');
    await shot('cast-menu');
    await p.click('#cast');
    await p.waitForFunction(() => ui.booth?.bars?.length);
    await shot('cast-main');
    assert.equal(await p.locator('.faces button').count(), 21);
    const seen = [];
    const prepared = await p.evaluate(async () => {
      const a = ui.audio;
      if (!a.previewing || a.playing) throw Error('Preview not isolated');
      for (const person of ui.booth.cast) {
        for (const id of person.takes) {
          if (window.lines[id][0] !== window.lines[person.takes[0]][0]) throw Error('Wrong actor for ' + id);
          if (!(await a.prepare(id)).duration) throw Error('No sample ' + id);
        }
      }
      return a.cache.size;
    });
    assert.ok(prepared >= 54);
    for (let k = 0; k < 21; k++) {
      await select('listen-' + k);
      await p.waitForFunction(
        (k) => ui.booth.actor === k && ui.audio.playing?.buffer && ui.audio.lineCode === ui.booth.code,
        k
      );
      const state = await p.evaluate(() => [
        $('voiceName').innerText,
        ui.audio.bus.gain.value,
        ui.audio.speaking,
        ui.booth.code,
      ]);
      assert.equal(state[2], k === 0);
      assert.ok(state[1] < 0.003);
      seen.push(state[0]);
      if (k === 10) {
        await p.waitForTimeout(790);
        await shot('cast-sun');
      }
    }
    assert.equal(new Set(seen).size, 21);
    await select('listen-next');
    await p.waitForFunction(() => ui.audio.lineCode === 'hired');
    await p.locator('#level').evaluate((el) => {
      el.value = 63;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await p.waitForTimeout(250);
    assert.ok(Math.abs((await p.evaluate(() => ui.audio.dialogue.gain.value)) - 0.63) < 0.001);
    await p.keyboard.press('Escape');
    assert.ok(
      await p.evaluate(() => !ui.audio.previewing && !ui.audio.lineCode && !ui.audio.playing && !ui.screen)
    );
    await p.reload();
    await p.waitForFunction(() => $('loading').hidden && !!ui);
    assert.equal(await p.evaluate(() => ui.audio.voiceLevel), 0.63);
    await start(3);
    await p.keyboard.press('e');
    const gates = [];
    for (const code of ['intro', 'steal']) {
      await p.waitForFunction((id) => ui.audio.lineCode === id && !!ui.audio.playing, code, {
        timeout: 7600,
      });
      gates.push(
        await p.evaluate(() => [
          ui.audio.lineCode,
          ui.audio.started,
          ui.audio.playing.buffer.duration,
          $('subtitle').innerText,
        ])
      );
    }
    assert.ok(gates[1][1] >= gates[0][1] + gates[0][2]);
    assert.match(gates[0][3], /Караван из коров\? Корован!/);
    assert.match(gates[1][3], /права на корову/);
    await p.keyboard.press('Escape');
    await select('voices');
    await select('listening');
    assert.ok(await p.evaluate(() => !ui.audio.voicesOn && !ui.audio.speaking));
    await select('listen-play');
    await p.waitForFunction(() => ui.audio.voicesOn && ui.audio.playing);
    await p.keyboard.press('Escape');
    assert.equal(await p.evaluate(() => ui.screen === 'pause' && !ui.audio.playing), true);
    await select('back');
    console.log(
      'Listening room',
      seen.join(', '),
      prepared,
      'previews, mute and level recall, opening',
      JSON.stringify(gates)
    );
  });
  for (const [width, height] of [
    [390, 844],
    [844, 390],
  ]) {
    await testPage(
      async ({ page: p, shot, assert }) => {
        await shot('voices-menu-' + width);
        const fits = await p.evaluate(() =>
          Array.from($('menu').querySelectorAll('.menuLinks button')).every((el) => {
            const r = el.getBoundingClientRect();
            return (
              r.left >= 0 &&
              r.right <= innerWidth &&
              r.y >= 0 &&
              r.bottom <= innerHeight &&
              el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
            );
          })
        );
        assert.ok(fits, 'All menu buttons tappable at ' + width);
        await p.tap('#cast');
        await p.tap('[data-action=listen-6]');
        await p.waitForFunction(() => ui.audio.playing);
        await shot('voices-' + width);
        const box = await p.evaluate(() => [$('panel').clientWidth, $('panel').scrollWidth]);
        assert.ok(box[0] >= box[1] - 1);
        await p.tap('[data-action=back]');
      },
      { viewport: { width, height }, hasTouch: true, isMobile: true }
    );
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
