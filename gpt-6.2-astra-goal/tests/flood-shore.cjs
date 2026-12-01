'use strict';
const assert = require('node:assert/strict'),
  path = require('node:path'),
  { pathToFileURL } = require('node:url');
async function checkCampaignEntry(
  browser,
  url = process.env.GAME_URL || pathToFileURL(path.resolve(__dirname, '../index.html')).href,
) {
  const p = await browser.newPage({ viewport: { width: 1140, height: 660 } });
  p.setDefaultTimeout(150000);
  const errors = [];
  p.on('pageerror', (e) => {
    errors.push(e.message);
    console.error('Game exception', e.message);
  });
  p.on('console', (m) => {
    if (m.type() === 'error' && /webglprogram|shader error/i.test(m.text())) errors.push(m.text());
  });
  try {
    await p.addInitScript(() => {
      localStorage.setItem(
        'korovany.goal.preferences',
        JSON.stringify({ quality: 'balanced', sound: false }),
      );
      HTMLCanvasElement.prototype.requestPointerLock = () => Promise.resolve();
    });
    await p.goto(url, { timeout: 120000 });
    await p.locator('#factions button').nth(1).click();
    await p.locator('#begin:enabled').click();
    await p.waitForFunction(
      () => active && world?.renderer.info.render.frame > 0 && $('entry-loading').hidden,
    );
    await p.keyboard.press('k');
    const old = await p.evaluate(() => {
      const s = JSON.parse(localStorage.getItem(saveKey()));
      return {
        side: s.side,
        coins: s.coins,
        seed: s.aiSeed,
        phase: s.story.phase,
        old: !s.floodRecord && !s.floodVoyage,
      };
    });
    assert(old.old && old.side === 1);
    await p.reload();
    await p.locator('#resume:visible:enabled').click();
    await p.waitForFunction(() => active && game?.side === 1 && $('entry-loading').hidden);
    await p.keyboard.press('j');
    await p.locator('[data-journal-tab="flood"]').click();
    await p.locator('#flood-journal-launch').click();
    await p.locator('#flood-castoff').click();
    await p.waitForFunction(
      () => floodRun?.briefed && floodRun.view.renderer.info.render.frame > 0 && $('entry-loading').hidden,
    );
    const start = await p.evaluate(() => ({
      pose: [floodRun.boat.x, floodRun.boat.z],
      time: floodRun.boat.time,
      same: game.aiSeed,
      phase: game.story.phase,
      coins: game.coins,
      speaker: $('flood-who').textContent,
      gl: world.renderer.getContext().getParameter(7938),
      ua: navigator.userAgent,
    }));
    assert.equal(start.same, old.seed);
    assert.equal(start.phase, old.phase);
    assert.equal(start.coins, old.coins);
    assert.match(start.speaker, /стражник/);
    await p.keyboard.down('w');
    await p.waitForFunction(
      ({ pose }) => Math.hypot(floodRun.boat.x - pose[0], floodRun.boat.z - pose[1]) > 2.5,
      start,
      { timeout: 105000, polling: 120 },
    );
    await p.keyboard.up('w');
    await p.keyboard.press('v');
    const low = await p.evaluate(() => floodRun.view.camera.position.y);
    await p.waitForFunction(
      (y) => floodRun.view.cameraMode === 'bow' && floodRun.view.camera.position.y < 2.25,
      null,
      { timeout: 30000, polling: 100 },
    );
    if (process.env.FLOOD_SHOTS)
      await p.screenshot({
        path: path.join(process.env.FLOOD_SHOTS, 'bow-on-river.jpg'),
        type: 'jpeg',
        quality: 89,
      });
    await p.keyboard.press('k');
    await p.reload();
    // The chapter card also uses the newest campaign save when a voyage is already under way.
    await p.locator('#flood-entry:enabled').click();
    await p.waitForFunction(() => floodRun?.briefed && $('entry-loading').hidden);
    const resumed = await p.evaluate(() => ({
      seed: game.aiSeed,
      coins: game.coins,
      camera: floodRun.view.cameraMode,
      clock: floodRun.boat.time,
      at: [floodRun.boat.x, floodRun.boat.z],
      hasDialog: $('dialog').open,
    }));
    assert.equal(resumed.seed, old.seed);
    assert.equal(resumed.coins, old.coins);
    assert.equal(resumed.camera, 'bow');
    assert(!resumed.hasDialog);
    assert(
      resumed.clock > start.time &&
        Math.hypot(resumed.at[0] - start.pose[0], resumed.at[1] - start.pose[1]) > 2,
    );
    assert.deepEqual(errors, []);
    console.log(
      'PASS browser campaign save → journal → actual W rowing and V bow camera → saved game via chapter card',
      JSON.stringify({ start, resumed, initialCamera: low }),
    );
  } finally {
    await p.close();
  }
}
module.exports = checkCampaignEntry;
if (require.main === module)
  (async () => {
    const { chromium } = require('playwright'),
      b = await chromium.launch({
        executablePath: process.env.BROWSER_EXECUTABLE,
        args: ['--enable-unsafe-swiftshader'],
      });
    try {
      await checkCampaignEntry(b);
    } finally {
      await b.close();
    }
  })().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
