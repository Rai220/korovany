const { testPage } = require('./browser.cjs');
testPage(async ({ page: p, start, assert, shot, errors }) => {
  const loaded = await p.evaluate(
    () => performance.getEntriesByType('resource').filter((e) => e.name.endsWith('.mp4')).length
  );
  assert.equal(loaded, 0, 'Video was fetched during game load');
  await p.click('#cast');
  await p.click('[data-action="listen-play"]');
  await p.waitForFunction(() => !!ui.audio.playing);
  await p.keyboard.press('Escape');
  await p.click('#trailer');
  const seek = async (playthrough, sec, duration, width) => {
    await p.waitForFunction(
      (size) => $('preview')?.videoWidth === size && $('preview').readyState >= 2,
      width,
      { timeout: 15000 }
    );
    await p.evaluate((sec) => {
      const v = $('preview');
      v.pause();
      v.currentTime = sec;
    }, sec);
    await p.waitForFunction(() => !$('preview').seeking && $('preview').readyState >= 2);
    const state = await p.evaluate(() => {
      const v = $('preview'),
        cues = Array.from(v.textTracks[0]?.cues || []),
        tags = document.querySelectorAll('video');
      return {
        players: tags.length,
        time: v.currentTime,
        duration: v.duration,
        src: v.getAttribute('src'),
        paused: ui.audio.ctx?.state === 'suspended' && !ui.audio.playing,
        visible: v.videoWidth > 0,
        captions: cues.length,
        mode: v.textTracks[0]?.mode,
        link: $('clipFile').getAttribute('href'),
        order: cues.every((v, i) => i === 0 || v.startTime > cues[i - 1].endTime),
      };
    });
    assert.equal(state.players, 1);
    assert.equal(state.src, state.link);
    assert.ok(state.paused && state.visible && state.order);
    assert.ok(Math.abs(state.duration - duration) < 0.08);
    assert.equal(
      state.captions,
      state.src === 'media/raid.mp4' ? 1 : state.src === 'media/valley.mp4' ? 4 : playthrough ? 0 : 11
    );
    assert.equal(state.mode, playthrough ? 'disabled' : 'hidden');
    assert.ok(Math.abs(state.time - sec) < 0.08);
    return state;
  };
  const report = [await seek(false, 5.632, 24, 1920)];
  await shot('film-attack');
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [844, 390],
    [1280, 800],
  ]) {
    await p.setViewportSize({ width, height });
    const sizes = await p.evaluate(() => {
      const buttons = [...document.querySelectorAll('.reelChoices button')];
      return {
        n: buttons.length,
        over: buttons
          .filter((b) => {
            const r = b.getBoundingClientRect();
            return (
              b.scrollWidth > b.clientWidth + 1 ||
              !b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
            );
          })
          .map((b) => b.textContent),
      };
    });
    assert.deepEqual(sizes, { n: 9, over: [] }, width + ' ' + JSON.stringify(sizes));
    if (width <= 390) await shot('film-attack-' + width);
  }
  await p.click('[data-action=show-reel]');
  report.push(await seek(false, 5.32, 55, 1920));
  await shot('theatre');
  await p.click('[data-action=show-play]');
  report.push(await seek(true, 13.7, 40.2, 1600));
  await shot('first-ride');
  await p.click('[data-action=show-fire]');
  report.push(await seek(true, 6.26, 21, 1920));
  await shot('film-fire');
  await p.click('[data-action=show-duel]');
  report.push(await seek(true, 9.46, 26, 1920));
  await shot('film-duel');
  await p.click('[data-action=show-match]');
  report.push(await seek(true, 30.15, 39, 1920));
  await shot('film-comparison');
  await p.click('[data-action=show-hunt]');
  report.push(await seek(false, 33.56, 67, 1920));
  await shot('film-hunt');
  await p.click('[data-action=show-valley]');
  report.push(await seek(false, 1.966, 46, 1920));
  await shot('film-voices');
  await p.click('[data-action=show-ground]');
  report.push(await seek(true, 2.51, 35, 1920));
  await shot('film-ground');
  await p.click('[data-action=show-reel]');
  report.push(await seek(false, 19.83, 55, 1920));
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => !$('preview') && ui.audio.ctx.state === 'running');
  await start(3);
  await p.waitForFunction(() => ui.audio.speaking && ui.audio.track?.key === 'meadow');
  // Chromium cancels in-flight byte ranges when the player changes file.
  // Decode, duration and seek of all nine files were required above.
  for (let i = errors.length - 1; i >= 0; i--) {
    if (
      /^Request failed .*\/media\/(?:first-ride|korovany|hearth|duel|comparison|raid|hunt|valley|ground)\.mp4$/.test(
        errors[i]
      )
    )
      errors.splice(i, 1);
  }
  console.log('Video files, captions and audio isolation', report);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
