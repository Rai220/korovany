// The two seats per site must both keep the fire and face on screen.
// Cast against the dressed buildings too, since a mill's outer supports and
// a tower's overhang can be wider than their ground-level colliders.
const { testPage } = require('./browser.cjs');
testPage(async ({ page: p, start, shot, assert }) => {
  await start(3);
  await p.keyboard.press('t');
  const all = await p.evaluate(() => {
    const g = game,
      s = g.s;
    const check = (ok, msg) => {
      if (!ok) throw Error(msg);
    };
    if (ui.audio.on) ui.audio.toggle();
    g.s.raid = 999;
    for (const e of g.s.entities) if (g.hostile(e)) e.dead = true;
    const sites = g.tales.fires;
    s.weather.hour = 18.9;
    const log = [];
    for (const side of [1, -1])
      for (const v of sites) {
        const at = { x: v.x, z: v.z + 1.85 * side };
        const target = side > 0 ? PI : 0;
        const start = { x: -23.7, z: 29.1 };
        const path = world.path(start, at);
        check(!world.near(at.x, at.z, 0.351), 'blocked log ' + v.id);
        check(path.length && dist(path.at(-1), at) < 2.15, 'no path to camp ' + v.id);
        Object.assign(g.p, { ...at, vy: 0, lift: 0, yaw: target, health: 88 });
        s.pitch = 0.127;
        s.yaw = target;
        g.place(1 / 60);
        g.updateCamera(0);
        g.interact();
        check(ui.screen === 'camp', 'camp action unavailable ' + v.id);
        ui.perform('sit');
        const hand = () => rizzi.root.worldToLocal(rizzi.avatar.bone('leftHand').getWorldPosition(vec()));
        let first;
        for (let i = 0; i < 78; i++) {
          g.tick(1 / 30);
          if (i === 40) first = hand();
        }
        check(g.travelMove?.param.phase === 'idle' && g.restView.weight === 1, 'not seated ' + v.id);
        check(g.p.health > 93, 'rest should heal');
        check(!rizzi.lamp.body.visible, 'lantern should be stowed');
        const moved = hand().distanceTo(first);
        check(moved > 0.129 && moved < 0.39, 'hand reach ' + moved);
        const q = vec(v.x, v.y + 0.847, v.z).project(camera);
        const r = rizzi.likeness.head.localToWorld(vec(0, 0.072, 0.074)).project(camera);
        check(
          Math.max(abs(q.x), abs(q.y), abs(r.x), abs(r.y)) < 0.789 && q.x * r.x < -0.05,
          'composition ' + v.id
        );
        check($('hud').classList.contains('campView') && g.prompt?.kind === 'stand', 'no exit');
        scene.updateMatrixWorld(true);
        const buildings = world.views.filter((a) => a.obj.visible && dist(a, v) < 24).map((a) => a.obj);
        const ray = new T.Raycaster();
        for (const point of [q, r, vec(0, 0, 0)]) {
          ray.setFromCamera(new T.Vector2(point.x, point.y), camera);
          ray.far = 3.03;
          const hits = ray.intersectObjects(buildings, false);
          check(!hits.length, 'blocked by ' + hits[0]?.object.name + ' ' + v.id + ' side ' + side);
        }
        const snapshot = camera.position.clone();
        ui.keys.ArrowLeft = true;
        for (let i = 0; i < 8; i++) g.tick(1 / 30);
        ui.keys = {};
        check(snapshot.distanceTo(camera.position) > 1.65, 'rest cannot orbit');
        log.push([v.id, side, +moved.toFixed(3), +q.x.toFixed(2), +r.x.toFixed(2)]);
        g.interact();
        for (let i = 0; i < 33; i++) g.tick(1 / 30);
        check(!g.travelMove && !g.restView && Math.abs(camera.fov - 52) < 0.3, 'failed to return camera');
      }
    return log;
  });
  assert.equal(all.length, 12);
  console.log('Camp, side, wrist displacement (m), fire and face in clip space', JSON.stringify(all));
  await p.evaluate(() => {
    const v = game.tales.fires[0];
    Object.assign(game.p, { x: v.x, z: v.z + 1.614, yaw: PI });
    game.s.yaw = PI;
    game.s.weather.hour = 19.4;
    game.p.health = game.p.maxHp;
    game.place(1 / 60);
  });
  await p.keyboard.press('e');
  await p.click('[data-action=sit]');
  await p.waitForFunction(() => game.restView?.weight === 1);
  await shot('gathering');
  await p.click('#prompt');
  await p.waitForFunction(() => !game.travelMove && !game.restView);
  assert.equal(await p.locator('#hud.campView').count(), 0);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
