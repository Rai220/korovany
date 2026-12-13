const { testPage } = require('./browser.cjs');
testPage(async ({ page, start, shot, assert }) => {
  await start(3);
  await page.keyboard.press('e');
  const a = await page.evaluate(() => {
    const s = game.s,
      h = game.mount,
      site = world.marks.springs[0];
    for (let i = 0; i < 180 && dist(h, site) > 1.47; i++) {
      const u = angle(h, site) - h.yaw,
        delta = Math.atan2(sin(u), cos(u));
      ui.keys = { KeyW: abs(delta) < 0.52, KeyD: delta < -0.08, KeyA: delta > 0.08 };
      game.tick(0.044);
    }
    ui.keys = {};
    game.tick(0.05);
    if (game.prompt?.kind !== 'fly') throw Error('wind pad ' + JSON.stringify([h.x, h.z, game.prompt?.kind]));
    ui.press('Space');
    ui.keys = {};
    for (let i = 0; i < 100 && h.flight?.mode === 'rise'; i++) game.tick(0.05);
    game.tick(0.05);
    return [h.flight?.mode, h.lift, h.cows.map((q) => q.lift), game.caravans.paint.wings.count];
  });
  console.log('Updraft, leader, followers, wings', a);
  assert.equal(a[0], 'glide');
  assert.ok(a[1] > 27 && a[2].every((v) => v > 21) && a[2].length === 2 && a[3] === 2 * (1 + a[2].length));
  const overshoot = await page.evaluate(() => {
    const g = game,
      h = g.mount;
    ui.keys = { KeyA: true };
    for (let i = 0; i < 24; i++) g.tick(1 / 60);
    const heading = h.yaw;
    ui.keys = {};
    for (let i = 0; i < 30; i++) g.tick(1 / 60);
    return (abs(heading - h.yaw) * 180) / PI;
  });
  assert.ok(overshoot < 5.1, 'Air steering overshoot ' + overshoot);
  console.log('Glide after releasing A, degrees', overshoot);
  await page.keyboard.down('w');
  await page.waitForTimeout(433);
  await page.keyboard.up('w');
  await shot('flying');
  await page.keyboard.press('k');
  await page.keyboard.press('l');
  assert.ok(await page.evaluate(() => game.mount?.flight && game.mount.cows.every((v) => v.wing > 0.85)));
  await page.keyboard.press('i');
  await page.evaluate(() => {
    album.distance = 12.37;
    album.yaw = game.p.yaw + Math.PI - 0.84;
    album.elevation = 0.31;
    album.fov = 45;
    album.height = 1.26;
  });
  await page.waitForTimeout(330);
  await shot('flying-photo');
  await page.keyboard.press('i');
  await page.keyboard.press('Space');
  const result = await page.evaluate(() => {
    for (let i = 0; i < 450 && (game.mount.flight || game.mount.wing > 0.02); i++) game.tick(0.05);
    const h = game.mount;
    const landed = !h.flight && h.lift < 0.05 && !world.near(h.x, h.z, 0.52);
    for (let i = 0; i < 116; i++) game.tick(0.05);
    return [
      landed,
      h.lift,
      h.cows.map((q) => [q.lift, q.wing, dist(h, q), world.near(q.x, q.z, 0.29)]),
      game.s.flown,
    ];
  });
  console.log('Grounded and safely regrouped', result);
  assert.ok(result[0]);
  assert.ok(result[2].every(([y, w, d, collision]) => y < 0.24 && w < 0.05 && d < 17 && !collision));
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
