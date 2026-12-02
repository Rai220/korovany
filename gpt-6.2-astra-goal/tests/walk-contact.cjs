'use strict';
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');

// This same scenario runs against the page's live controller or a DOM-free copy of the
// shipped simulation, elevation survey, forest, shipping roads and collision index.
function walkContactCases() {
  const p = game;
  p.actors = [];
  p.wagon = p.hunts = p.march = null;
  p.inside = p.delivery = null;
  p.air = p.vy = p.yaw = 0;
  p.leg = 'whole';
  freight = null;
  const radius = bodyRadius(p);
  const npc = (x, z) => ({ x, z, hp: 90, team: 'hostile', kind: 'guard' });

  // At rest it takes several frames for the normal locomotor to reach running speed.
  function road(fps) {
    p.x = -32;
    p.z = -50;
    p.yaw = -Math.PI / 2;
    riderStride.delete(p);
    const speeds = [];
    for (let i = 0; i < fps; i++) speeds.push(advanceFootwork(p, 1, 0, 9, 1 / fps).speed);
    return { distance: p.x + 32, first: speeds[0], last: speeds.at(-1) };
  }
  const run30 = road(30),
    run120 = road(120);

  // Two convex corners leave 82 cm for a 74-cm character on an otherwise level road.
  world.bound(-4, -50, 1, 1);
  world.bound(-2.42, -48.42, 1, 1);
  p.x = -4.63;
  p.z = -47.79;
  p.yaw = -Math.PI / 4;
  riderStride.delete(p);
  let cutCorner = false;
  for (let i = 0; i < 56; i++) {
    advanceFootwork(p, 1, 0, 5.4, 1 / 60);
    for (const [cx, cz] of [
      [-4, -50],
      [-2.42, -48.42],
    ]) {
      const gap = Math.hypot(Math.max(0, Math.abs(p.x - cx) - 0.5), Math.max(0, Math.abs(p.z - cz) - 0.5));
      if (gap < radius - 1e-6) cutCorner = true;
    }
  }
  const narrowDistance = Math.hypot(p.x + 4.63, p.z + 47.79);

  p.x = -22;
  p.z = -50;
  const guard = npc(-21.93, -50);
  p.actors = [guard];
  const pushedIn = move(p, 0.032, 0) + move(p, 0.17, 0);
  // A small overlap must admit every departing microstep, even before the boot
  // clears the guard completely. No search for a replacement spawn position.
  let shortest = Infinity;
  for (let i = 0; i < 65; i++) shortest = Math.min(shortest, move(p, -0.021, 0));
  const escaped = p.actors[0].x - p.x;

  p.x = -16.32;
  p.z = -51.29;
  p.actors = [npc(-16, -50)];
  let guardGap = Infinity;
  for (let i = 0; i < 40; i++) {
    move(p, 0, 0.075);
    guardGap = Math.min(guardGap, Math.hypot(p.x + 16, p.z + 50));
  }
  const pastGuard = p.z + 50;
  p.actors = [];
  p.x = 143.94;
  p.z = -50;
  move(p, 0.24, 0);
  const wrappedRoad = p.x;

  // A steep mountain face stops an uphill step, leaving the downhill way open.
  let cliff;
  for (let x = 58; x < 123 && !cliff; x += 1.1)
    for (let z = 64; z < 121; z += 1.1) {
      if (rockUplift(x, z) < 1 || !world.free(x, z, 0.6) || !world.free(x + 0.4, z, 0.6)) continue;
      const rise = ground(x + 0.35, z) - ground(x, z);
      if (rise > 0.65 && Math.abs(ground(x + 0.2, z + 0.1) - ground(x + 0.2, z - 0.1)) < 0.12) {
        cliff = { x, z };
        break;
      }
    }
  let up, down, cliffSteps;
  if (cliff) {
    cliffSteps = [0.001, 0.009, 0.05, 0.18].map((d) => canClimbStep(cliff.x, cliff.z, cliff.x + d, cliff.z));
    Object.assign(p, cliff);
    move(p, 0.32, 0);
    up = p.x - cliff.x;
    Object.assign(p, { x: cliff.x + 0.32, z: cliff.z });
    move(p, -0.32, 0);
    down = cliff.x + 0.32 - p.x;
  }

  // Test against the actual oblique northern span and its two 75-mm rails.
  const length = Math.hypot(40, 27),
    ex = 40 / length,
    ez = -27 / length,
    sx = -ez,
    sz = ex;
  const pt = (u, v) => ({ x: 92 + ex * u + sx * v, z: -291 + ez * u + sz * v });
  const savedRails = farlandRails.length;
  for (const side of [-1, 1]) {
    const a = pt(0, 2.04 * side),
      b = pt(length, 2.04 * side);
    farlandRails.push([a.x, a.z, b.x, b.z]);
  }
  const north = (p.march = pt(5, 1.45));
  let railClear = Infinity,
    onDeck = true;
  for (let i = 0; i < 90; i++) {
    // Walk due east. At this heading the right boot reaches the rail and must slide
    // along it even though the input has no component on the Z axis.
    marchMove(north, 0.085, 0);
    const { v } = farlandSpan(north.x, north.z);
    railClear = Math.min(railClear, 2.04 - Math.abs(v) - 0.075);
    onDeck &&= marchDeck(north.x, north.z) !== null;
  }
  const spanTravel = farlandSpan(north.x, north.z).u - 5;
  farlandRails.length = savedRails;
  const lake = (p.march = { x: -29, z: 5 });
  for (let i = 0; i < 100; i++) marchMove(lake, 0.14, 0);
  return {
    run30,
    run120,
    cutCorner,
    narrowDistance,
    pushedIn,
    shortest,
    escaped,
    guardGap,
    pastGuard,
    wrappedRoad,
    cliff,
    up,
    down,
    cliffSteps,
    spanTravel,
    railClear,
    onDeck,
    lakeDistance: lake.x + 29,
  };
}
function check(r) {
  assert.ok(
    r.run30.first < 1.2 && r.run120.first < 0.4 && r.run30.last > 7 && r.run120.last > 7,
    JSON.stringify(r),
  );
  assert.ok(r.run30.distance > 6 && Math.abs(r.run30.distance - r.run120.distance) < 0.17, JSON.stringify(r));
  assert.ok(!r.cutCorner && r.narrowDistance > 4.25, JSON.stringify(r));
  assert.ok(r.pushedIn < 0.001 && r.shortest > 0.02 && r.escaped > 1.4, JSON.stringify(r));
  assert.ok(r.guardGap >= 0.74 - 1e-6 && r.pastGuard > 1.12, JSON.stringify(r));
  assert.ok(Math.abs(r.wrappedRoad + 143.82) < 1e-5, JSON.stringify(r));
  assert.ok(r.cliff && r.up < 0.12 && r.down > 0.3 && r.cliffSteps.every((pass) => !pass), JSON.stringify(r));
  assert.ok(
    r.spanTravel > 5.5 && r.railClear >= 0.37 - 1e-6 && r.onDeck && r.lakeDistance > 13.95,
    JSON.stringify(r),
  );
  console.log(JSON.stringify(r));
}
module.exports = async function checkWalkContact(browser, url = process.env.GAME_URL) {
  const page = await browser.newPage({ viewport: { width: 960, height: 580 } });
  page.setDefaultTimeout(180000);
  page.on('pageerror', (error) => console.error('Walk fixture:', error));
  try {
    await page.goto(url);
    await page.locator('#begin:enabled').click();
    await page.waitForFunction(() => active && world && world.renderer.info.render.frame > 0);
    await page.evaluate(() => {
      cancelAnimationFrame(frame);
      closeModal();
    });
    const start = await page.evaluate(() => {
      keys.clear();
      realmVoice.stop();
      scoreStop();
      game.actors = [];
      game.horseRange ||= newHorseRange(game);
      Object.assign(game.horseRange, { witnessed: true, flight: null, cooldown: 999 });
      const fx = -Math.sin(game.yaw),
        fz = -Math.cos(game.yaw);
      // Retain the campaign camera's bearing. Choose a clear three-metre stretch
      // of the paved road at that bearing before introducing the one contact.
      const startX = [-11, -17, 4, 11].find((x) =>
        Array.from({ length: 13 }, (_, i) =>
          livingFree(x + fx * i * 0.25, -50 + fz * i * 0.25, 0.48, game),
        ).every(Boolean),
      );
      if (startX === undefined) throw Error('No clear stretch of road for the keyboard walk');
      Object.assign(game, { x: startX, z: -50, air: 0, vy: 0, leg: 'whole' });
      riderStride.delete(game);
      const guard = actor(
        'guard',
        'neutral',
        startX + fx * 0.32 - fz * 0.38,
        game.z + fz * 0.32 + fx * 0.38,
        'walk-post',
      );
      return { x: game.x, z: game.z, yaw: game.yaw, fx, fz, id: guard.id, gap: distance(guard, game) };
    });
    await page.keyboard.down('w');
    const keyboard = await page.evaluate((start) => {
      const guard = game.actors.find((a) => a.id === start.id);
      let gap = start.gap,
        closest = gap,
        deepened = false;
      const forwardKey = keys.has('KeyW') && !keys.has('KeyS') && !keys.has('KeyA') && !keys.has('KeyD');
      for (let i = 0; i < 42; i++) {
        gameTime += 1 / 60;
        step(1 / 60);
        const next = distance(guard, game);
        if (gap < 2 * bodyRadius(game) && next < gap - 1e-5) deepened = true;
        gap = next;
        closest = Math.min(closest, gap);
      }
      return {
        forwardKey,
        deepened,
        closest,
        gap,
        advance: wrapped(game.x - start.x) * start.fx + wrapped(game.z - start.z) * start.fz,
        turn: angles(game.yaw - start.yaw),
        guardDrift: Math.hypot(
          wrapped(guard.x - start.x) - start.fx * 0.32 + start.fz * 0.38,
          wrapped(guard.z - start.z) - start.fz * 0.32 - start.fx * 0.38,
        ),
      };
    }, start);
    await page.keyboard.up('w');
    assert.ok(
      start.gap < 0.55 &&
        keyboard.forwardKey &&
        !keyboard.deepened &&
        keyboard.gap > 0.74 &&
        keyboard.advance > 2.3 &&
        Math.abs(keyboard.turn) < 1e-7 &&
        keyboard.guardDrift < 0.001,
      JSON.stringify(keyboard),
    );
    console.log('Forward key on the campaign road', JSON.stringify(keyboard));
    check(await page.evaluate(walkContactCases));
  } finally {
    await page.close();
  }
};
if (require.main === module) {
  const vm = require('node:vm'),
    dir = resolve(__dirname, '..'),
    context = vm.createContext({ console, atob });
  vm.runInContext('class InteriorRealm {}', context);
  for (const fn of [
    'vendor/three.min.js',
    'assets/environment/surveys.js',
    'walk-contact.js',
    'world.js',
    'county.js',
    'landscape.js',
    'traffic.js',
    'footwork.js',
    'hunts.js',
    'lake-march.js',
    'farlands.js',
    'lake-landscape.js',
  ]) {
    vm.runInContext(readFileSync(resolve(dir, fn), 'utf8'), context, { filename: fn });
  }
  vm.runInContext(
    `const clamp=THREE.MathUtils.clamp; const countryFront=()=>({wetness:.3});
    let freight=null; const game={}; const world=Object.create(RealmGeometry.prototype);
    world.obstacles=[];world.obstacleCells=new Map();`,
    context,
  );
  check(vm.runInContext('(' + walkContactCases.toString() + ')()', context));
}
