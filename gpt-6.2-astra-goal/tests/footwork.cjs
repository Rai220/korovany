'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

async function checkFootwork(
  browser,
  url = process.env.GAME_URL || pathToFileURL(path.resolve(__dirname, '../index.html')).href,
) {
  const p = await browser.newPage({ viewport: { width: 960, height: 580 } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  try {
    await p.goto(url);
    await p.click('#begin:enabled');
    await p.waitForFunction(() => active && world.renderer.info.render.frame > 0, null, { timeout: 120000 });
    await p.evaluate(() => {
      cancelAnimationFrame(frame);
      window.requestAnimationFrame = () => 0;
      closeModal();
      keys.clear();
      scoreStop();
      realmVoice.stop();
      Object.assign(game, {
        x: -39,
        z: -50,
        yaw: -Math.PI / 2,
        pitch: 0,
        actors: [],
        air: 0,
        vy: 0,
        encounter: 300,
      });
      Object.assign(game.wagon, { x: 52, z: 50 });
      // The meadow by this stretch of road also triggers the first horse hunt.
      // This fixture needs the player in control throughout the locomotion sequence.
      game.horseRange ||= newHorseRange(game);
      Object.assign(game.horseRange, { witnessed: true, flight: null, cooldown: 999 });
      riderStride.delete(game);
      prefs.camera = 'shoulder';
      world.display(game, gameTime, 0, 0, null);
      window.tickBody = (steps) => {
        const samples = [];
        for (let i = 0; i < steps; i++) {
          const dt = 1 / 60;
          gameTime += dt;
          step(dt);
          const gait = riderStride.get(game);
          frameHeroCamera(world, game, gameTime, 0);
          const hero = world.fieldHero;
          const feet = hero.userData.strideFeet || [];
          samples.push({
            speed: gait.speed,
            wetness: countryFront(game).wetness,
            state: hero.userData.state,
            rate: hero.userData.action.timeScale,
            land: gait.land,
            y: game.air,
            loaded: feet.filter((f) => f.planted).length,
            gap: Math.min(
              ...['l', 'r'].map((side) => {
                const v = hero.userData.skeleton
                  .getBoneByName('ball_' + side)
                  .getWorldPosition(new THREE.Vector3());
                return v.y - walkingSurface(v.x, v.z);
              }),
            ),
            x: game.x,
            z: game.z,
          });
        }
        return samples;
      };
    });
    await p.keyboard.down('w');
    const acceleration = await p.evaluate(() => tickBody(32));
    assert(acceleration[0].speed < 1 && acceleration[4].speed > acceleration[0].speed);
    assert(acceleration.at(-1).speed > 5 && acceleration.at(-1).state === 'run');
    await p.keyboard.down('x');
    const walk = await p.evaluate(() => tickBody(160));
    assert(walk.at(-1).speed > 1.4 && walk.at(-1).speed < 1.5 && walk.at(-1).state === 'walk');
    const planted = walk.slice(35).filter((s) => s.loaded > 0 && Math.abs(s.gap) < 0.1);
    assert(planted.length > 18, 'Support foot missed the trail: ' + planted.length);
    await p.keyboard.up('x');
    await p.keyboard.down('Shift');
    const fast = await p.evaluate(() => tickBody(28));
    const sprint = fast.at(-1);
    const expectedSpeed = 9 * (1 - 0.12 * sprint.wetness);
    assert(Math.abs(sprint.speed - expectedSpeed) < 0.06 && sprint.state === 'run',
      JSON.stringify({ speed: sprint.speed, expectedSpeed, state: sprint.state }));
    await p.keyboard.up('w');
    await p.keyboard.up('Shift');
    const stop = await p.evaluate(() => tickBody(32));
    const coast = stop.at(-1).x - fast.at(-1).x;
    assert(coast > 0.12 && coast < 0.95 && stop.at(-1).speed < 0.04 && stop.at(-1).state === 'idle');
    await p.keyboard.press('Space');
    const jump = await p.evaluate(() => tickBody(105));
    assert(jump.some((s) => s.y > 0.65 && s.state === 'jump'));
    assert(jump.some((s) => s.land > 0.06 && s.y === 0));
    assert(jump.at(-1).land < 0.01);
    const blocked = await p.evaluate(() => {
      game.actors = [];
      actor('guard', 'neutral', game.x + 1.18, game.z, 'watch-post');
      for (let i = 0; i < 75; i++) advanceFootwork(game, 1, 0, 5.4, 1 / 60);
      frameHeroCamera(world, game, gameTime + 1.25, 0);
      return { speed: riderStride.get(game).speed, pose: world.fieldHero.userData.state };
    });
    assert(blocked.speed < 0.02 && blocked.pose === 'idle', JSON.stringify(blocked));
    assert.deepEqual(errors, []);
    console.log(
      'Footwork',
      JSON.stringify({
        start: acceleration[0].speed,
        walk: walk.at(-1).speed,
        sprint: fast.at(-1).speed,
        planted: planted.length,
        coast,
        landing: Math.max(...jump.map((s) => s.land)),
        blocked,
      }),
    );
  } finally {
    await p.close();
  }
}
module.exports = checkFootwork;
if (require.main === module)
  (async () => {
    const { chromium } = require('playwright');
    const b = await chromium.launch({
      executablePath: process.env.BROWSER_EXECUTABLE,
      args: ['--enable-unsafe-swiftshader'],
    });
    try {
      await checkFootwork(b);
    } finally {
      await b.close();
    }
  })().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
