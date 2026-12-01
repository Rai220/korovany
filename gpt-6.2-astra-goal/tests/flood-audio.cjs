'use strict';
const assert = require('node:assert/strict');
module.exports = async function floodAudio(browser, url) {
  const p = await browser.newPage({ viewport: { width: 880, height: 560 } });
  try {
    p.setDefaultTimeout(120000);
    await p.addInitScript(() => {
      localStorage.setItem(
        'korovany.goal.preferences',
        JSON.stringify({ sound: true, music: 0.9, effects: 0.8, voice: 1, quality: 'light' }),
      );
      const NativeAudio = window.Audio;
      window.floodElements = [];
      window.Audio = new Proxy(NativeAudio, {
        construct(target, args) {
          const media = new target(...args);
          window.floodElements.push(media);
          return media;
        },
      });
    });
    await p.goto(url, { timeout: 120000 });
    await p.locator('#flood-entry:enabled').click();
    await p.locator('#flood-castoff').click();
    await p.waitForFunction(
      () => {
        const sources = floodElements.filter(
          (m) => m.currentSrc.includes('/assets/flood/sound/') && m.currentTime > 0.02 && !m.paused,
        );
        return (
          sources.some((m) => m.currentSrc.includes('/intro-elf.mp3')) &&
          sources.some((m) => m.currentSrc.includes('/against-the-current.mp3'))
        );
      },
      null,
      { timeout: 120000, polling: 80 },
    );
    await p.waitForFunction(() => !realmVoice.active, null, { polling: 80, timeout: 20000 });
    // Reach the usual music target via the same gain slew as the ordinary loop, then start
    // a real shore call while keeping a stable read of the media clock/duck on a software GPU.
    const data = await p.evaluate(() => {
      const music = floodElements.find((m) => m.currentSrc.includes('against-the-current.mp3'));
      for (let i = 0; i < 80; i++) FloodSound.update(0.04, { speed: 2.5, rowing: 1 });
      const bed = music.volume;
      const ln = FloodSound.say('roof-call');
      return { bed, under: music.volume, line: ln, clock: music.currentTime, state: audioCtx.state };
    });
    assert(data.bed > 0.38 && data.under < data.bed * 0.45);
    assert(data.line.text.includes('ткань'));
    assert.equal(data.state, 'running');
    await p.waitForFunction(() => realmVoice.active && realmVoice.playhead > 0.08, null, { polling: 80 });
    const state = await p.evaluate(() => {
      const music = floodElements.find((m) => m.currentSrc.includes('against-the-current.mp3'));
      FloodSound.pause(true);
      const frozen = music.paused && !realmVoice.active;
      FloodSound.pause(false);
      prefs.music = 0;
      prefs.effects = 0;
      FloodSound.update(0.1);
      const muted = music.paused;
      FloodSound.stop();
      return {
        frozen,
        muted,
        musicCleared: !music.getAttribute('src'),
        words: FloodSound.line('loft-thanks').text,
      };
    });
    assert(state.frozen && state.muted && state.musicCleared && state.words.includes('коса'));
    console.log(
      'PASS original music and role speech play on native media clocks, duck, pause, mixer and release',
      JSON.stringify({ data, state }),
    );
  } finally {
    await p.close();
  }
};

if (require.main === module)
  (async () => {
    const { chromium } = require('playwright');
    const b = await chromium.launch({
      executablePath: process.env.BROWSER_EXECUTABLE,
      args: ['--enable-unsafe-swiftshader'],
    });
    const url =
      process.env.GAME_URL ||
      require('node:url').pathToFileURL(require('node:path').resolve(__dirname, '../index.html')).href;
    try {
      await module.exports(b, url);
    } finally {
      await b.close();
    }
  })().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
