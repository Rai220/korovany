// Reproduce the return toward the imperial gate after taking the fort.
// Both actors previously held still while the crest obscured the target.
const { testPage } = require('./browser.cjs');
testPage(async ({ page, assert, shot }) => {
  const result = await page.evaluate(() => {
    ui.audio.on = false;
    ui.start(1);
    const g = game,
      { p, s } = g;
    s.raid = 0;
    s.stage = 4;
    s.nextEvent = 9999;
    const x = 47.068762502328184,
      z = -13.228893995631124,
      yaw = -2.7603300669897766;
    Object.assign(p, { x, z, yaw, range: true, lift: 0, vy: 0 });
    const n = g.spawn({ x: x + 14.59 * sin(yaw), z: z + 14.59 * cos(yaw) }, 0, 'ambush', 1);
    s.yaw = yaw;
    const hill = [world.clear(n, p, 0.04), world.clear(p, n, 0.04)];
    const path = world.clear(p, g.commander, 0.46);
    let change = 0,
      contact = null;
    const before = n.hp;
    for (let i = 0; i < 320 && n.hp && !ui.screen; i++) {
      const seen = world.clear(n, p, 0.04);
      ui.keys = seen ? { KeyJ: true } : { KeyW: true };
      s.yaw = angle(p, seen ? n : g.commander);
      g.tick(0.05);
      if (n.hp < before && contact == null) contact = +s.time.toFixed(2);
      change = max(change, dist(p, { x, z }));
    }
    const remaining = n.hp;
    ui.keys = {};
    // Continue walking by the same route back to the commander.
    for (let i = 0; i < 391 && dist(g.commander, p) > 2.67 && !ui.screen; i++) {
      s.yaw = angle(p, g.commander);
      ui.keys = { KeyW: true };
      g.tick(0.05);
    }
    ui.keys = {};
    ui.screen = 'inspect';
    return {
      hill,
      path,
      contact,
      remaining,
      change,
      walked: dist(p, { x, z }),
      reached: g.prompt?.kind,
      role: g.role,
    };
  });
  console.log('Crest on return to gate', JSON.stringify(result));
  assert.deepEqual(result.hill, [false, false]);
  assert.ok(result.path && result.contact > 0 && result.remaining === 0 && result.change > 1);
  assert.equal(result.reached, 'talk');
  await shot('homecoming');
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
