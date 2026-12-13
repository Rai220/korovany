// Independent vertex read-back after armature deformation. Neither the
// contact hull nor the solver's correction values are used for this check.
const { testPage } = require('./browser.cjs');
const fs = require('node:fs');
testPage(async ({ page, start, assert }) => {
  await start(2);
  const result = await page.evaluate(require('./surface-readback.cjs'));
  const { rays, total, live, nearest, lowestLive, deepestRay, bad, records } = result;
  const variants = new Set(records.map((r) => r.key + (r.big ? ' boss' : '')));
  const worst = records.toSorted((a, b) => b.torso - a.torso).slice(0, 5);
  const levels = records.map((r) => Math.min(...r.rep));
  console.log(
    'Defeated bodies',
    records.length,
    'variants',
    variants.size,
    'posed vertices',
    total,
    'standing',
    live,
    'rays',
    rays
  );
  console.log(
    'Clearance, rendered floor, standing and levels (m)',
    nearest,
    deepestRay,
    lowestLive,
    Math.min(...levels),
    'motion drift',
    Math.max(...records.map((q) => q.shift))
  );
  console.log('Detail extremes', JSON.stringify(worst));
  console.log('Violations', bad.length, JSON.stringify(bad.slice(0, 8)));
  if (process.env.FALL_REPORT)
    fs.writeFileSync(process.env.FALL_REPORT, JSON.stringify(result, null, 2) + '\n');
  assert.equal(variants.size, 18);
  assert.equal(records.length, 108);
  assert.equal(bad.length, 0);
  assert.ok(records.every((q) => q.shift < 0.0002 && q.under === 0));
  assert.ok(nearest > -0.008 && deepestRay > -0.008 && lowestLive > -0.02);
  assert.ok(Math.min(...levels) > -0.016);
  assert.ok(records.every((q) => q.torso < 0.17 * (q.big ? 1.9 : 1)));
  const locations = await page.evaluate(() => {
    ui.audio.on = false;
    ui.start(2);
    ui.screen = 'hold';
    const g = game;
    const touch = (x, z) => {
      Object.assign(g.p, { x: x + 0.58, z: z + 1.66, lift: 0, yaw: PI });
      camera.position.set(x + 3, surface(x, z) + 2, z);
      const n = g.spawn({ x, z }, 1, 'garrison');
      Object.assign(n, { x, z, yaw: 0, hp: 30, lift: 0 });
      g.place(1 / 60);
      g.damage(n, 450, false, g.p);
      for (let i = 0; i < 55; i++) {
        n.dead += 1 / 30;
        g.s.time += 1 / 30;
        g.place(1 / 30);
      }
      const a = g.actors.get(n),
        v = vec();
      a.root.updateMatrixWorld(true);
      let gap = Infinity;
      const m = a.rig.mesh;
      for (const j of new Set(m.geometry.index.array)) {
        m.getVertexPosition(j, v).applyMatrix4(m.matrixWorld);
        gap = min(gap, v.y - surface(v.x, v.z));
      }
      return gap;
    };
    const stream = { x: 18, z: riverZ(18) };
    const wet = touch(stream.x, stream.z);
    const rings = world.tracks.rings.length;
    const d = world.doors.find((u) => u.kind === 'castle');
    Object.assign(g.p, { x: d.x, z: d.z, lift: 0, vy: 0 });
    enterRoom(g, d);
    if (!inside) throw Error('No interior');
    const stone = touch(0, -8.76);
    return { wet, rings, stone };
  });
  console.log('Water impact and interior stairs', locations);
  assert.ok(locations.wet > -0.008 && locations.stone > -0.008 && locations.rings > 0);
  const saved = await page.evaluate(() => {
    ui.start(2);
    ui.screen = '';
    const g = game,
      p = g.p;
    Object.assign(p, { x: 48, z: 20.27, yaw: 0 });
    const n = g.spawn({ x: 48, z: 21.94 }, 4, 'ambush');
    g.place(1 / 60);
    g.damage(n, 911, false, p);
    let seen = 0;
    for (let j = 0; j < 130; j++) {
      clock += 1 / 60;
      g.tick(1 / 60);
      if (g.actors.get(n).fallen?.struck) seen++;
    }
    const before = g.actors.get(n).root.position.clone(),
      id = n.id;
    if (!g.save()) throw Error('No camp checkpoint');
    const q = roleSave(2);
    ui.start(2, q);
    const other = game.s.entities.find((o) => o.id === id);
    game.place(1 / 60);
    const actor = game.actors.get(other);
    const movement = actor.root.position.distanceTo(before);
    const dust = world.tracks.dust.length;
    const gold = game.p.gold;
    game.findPrompt();
    const kind = game.prompt?.kind;
    game.interact();
    const extra = game.p.gold - gold;
    let disposed = 0;
    actor.contact.geometry.addEventListener('dispose', () => disposed++);
    other.dead = 16.01;
    game.updateUnits(1 / 60);
    return { movement, dust, extra, kind, disposed, seen, cleared: !game.actors.has(other) };
  });
  console.log('Reload, search and scene release', saved);
  assert.ok(saved.movement < 0.0003 && saved.seen > 0 && saved.dust === 0);
  assert.ok(saved.kind === 'search' && saved.extra === 9 && saved.disposed === 1 && saved.cleared);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
