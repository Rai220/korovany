const { testPage } = require('./browser.cjs');
testPage(async ({ page: p, start, assert, shot }) => {
  const key = (k) => p.keyboard.press(k),
    action = (k) => p.click('[data-action="' + k + '"]');
  await start(3);
  await key('e');
  await key('Tab');
  await action('page-6');
  await p.waitForSelector('[data-action=hear-intro]');
  assert.equal(await p.locator('.memories button').count(), 2);
  assert.equal(await p.locator('[data-action=hear-win]').count(), 0);
  await action('hear-intro');
  await p.waitForFunction(() => ui.audio.playing && ui.audio.previewing && ui.audio.lineCode === 'intro');
  await action('hear-steal');
  await p.waitForFunction(() => ui.audio.playing && ui.audio.lineCode === 'steal');
  await shot('journal-voices');
  await action('hear-steal');
  assert.ok(await p.evaluate(() => !ui.audio.playing && !ui.audio.pending));
  await action('page-0');
  assert.ok(await p.evaluate(() => !ui.audio.previewing && !ui.listeningBack));
  await key('Tab');
  await key('v');
  await p.waitForFunction(() => game.s.voiceLog.call0 != null);
  await key('k');
  await key('l');
  await key('Tab');
  await action('page-6');
  assert.equal(await p.locator('.memory').count(), 3);
  await action('hear-call0');
  await p.waitForFunction(() => ui.audio.lineCode === 'call0' && ui.audio.playing);
  await key('Escape');
  assert.ok(await p.evaluate(() => !ui.audio.previewing && !ui.audio.playing && !ui.audio.pending));
  await key('Escape');
  await action('voices');
  await action('back');
  await key('Tab');
  await action('page-6');
  assert.equal(await p.locator('.memory:disabled').count(), 3);
  console.log(
    'Journal replay, interruption, mute and persistence',
    await p.evaluate(() => Object.keys(game.s.voiceLog))
  );
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
