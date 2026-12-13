// A shared physical check for foot, saddle, deep water and the bridges.
// Exercise time integration and persistence, not just the overlay.
const { testPage } = require('./browser.cjs');
testPage(async ({ start, page: p, shot, assert }) => {
  await start(3);
  await p.keyboard.press('t');
  const out = await p.evaluate(() => {
    const g = game,
      s = g.s,
      h = g.p,
      v = g.tales.fires[0];
    ui.audio.on = false;
    g.opening?.stop(g);
    const check = (b, why) => {
      if (!b) throw Error(why);
    };
    const reset = (q, lift = 0) => {
      clearBurn(g);
      ui.keys = {};
      Object.assign(h, {
        x: q.x,
        z: q.z,
        lift,
        vy: 0,
        dance: false,
        swimming: false,
        gliding: false,
        bleed: 0,
        burning: 0,
        stam: 100,
        health: h.maxHp,
      });
      g.dodge = g.sliding = g.cool = g.duel.stepCD = 0;
      g.immune = 4;
      g.guard = true;
      s.weather.rain = 0;
    };
    const run = (dt, n) => {
      for (let i = 0; i < n; i++) {
        s.time += dt;
        burnStep(g, dt);
      }
    };
    reset(v);
    const sites = g.tales.fires.map((q) => {
      const core = exposure(g, q),
        seat = exposure(g, { x: q.x, z: q.z + 1.683 });
      check(core > 19 && !seat, 'Camp or seat ' + q.id);
      return [core, seat];
    });
    const hit = [];
    for (const hz of [20, 30, 45, 60, 120]) {
      reset(v);
      const prev = h.hits;
      run(1 / hz, hz);
      check(h.hits === prev && !h.bleed, 'A fire must not produce blade wounds');
      check(h.burning > 2, 'No persistent burn');
      hit.push(h.maxHp - h.health);
    }
    check(max(...hit) - min(...hit) < 0.0001, 'Frame dependent burn');
    reset(v, 2.65);
    run(0.02, 50);
    check(h.health === h.maxHp, 'Hit in the air');
    reset(v);
    run(1 / 60, 32);
    h.x += 1.38;
    const left = h.health;
    run(0.02, 17);
    check(h.health < left, 'Burn immediately stopped');
    g.duel.draw = 1;
    h.range = false;
    g.roll();
    const after = h.health;
    run(0.02, 34);
    check(g.dodge > 0 && !g.quick && h.health === after && !h.burning, 'Roll did not extinguish');
    reset(v);
    run(0.02, 32);
    s.weather.rain = 0.99;
    h.x += 1.84;
    run(0.02, 7);
    check(h.burning === 0, 'Rain');
    reset(v);
    run(0.02, 32);
    Object.assign(h, { x: 18, z: riverZ(18) });
    run(0.02, 1);
    check(h.burning === 0, 'Swim to extinguish');
    reset(v);
    h.health = 0.1;
    run(0.02, 1);
    check(h.health === 0, 'Lethal exposure');
    g.respawn();
    check(h.health === h.maxHp && !h.burning && !h.swimming, 'Death reset');
    const n = g.spawn({ x: v.x + 0.06, z: v.z }, 4, 'bandit');
    const full = n.hp;
    reset({ x: v.x + 3, z: v.z });
    g.nextHeat = 0;
    run(1 / 30, 16);
    check(n.hp < full, 'Hostiles ignore fire');
    n.hp = 0;
    const barn = { x: hayloft.x + 0.24, z: hayloft.z };
    reset(barn);
    dateFire(s, 7.7);
    const hot = exposure(g, h),
      bell = exposure(g, world.barn.clue);
    check(hot > 22, 'Sheltered floor still cold');
    check(!bell, 'Bell pickup is not safe');
    dateFire(s, 35);
    check(!exposure(g, h), 'Cold timber still burns');
    // Enter the water on the same input tick, without relying on a cached
    // swimming flag. A double press must not open a glider underwater.
    for (const z of [riverZ(18), riverZ(18) + riverWidth(18) - 0.5]) {
      reset({ x: 18, z });
      check(waterDepth(h.x, h.z) > 0.17, 'Not water');
      g.jump();
      g.jump();
      check(!h.gliding && !g.wantGlide && h.vy === 0 && h.lift === 0 && h.stam === 100, 'Water jump');
      if (waterDepth(h.x, h.z) > 1) {
        g.roll();
        check(!g.dodge && !g.sliding, 'Underwater roll');
        g.updatePlayer(1 / 60);
        check(h.swimming, 'Swim state');
      }
    }
    reset({ x: 18, z: riverZ(18) }, 0.501);
    g.jump();
    check(!h.gliding, 'Glider used while submerged');
    reset({ x: 18, z: riverZ(18) }, 3.41);
    g.jump();
    check(h.gliding, 'No gliding high over river');
    for (const x of [0, 48, -48, 81, -81]) {
      reset({ x, z: 0 });
      g.jump();
      check(h.vy > 6 && h.stam < 100, 'Bridge ' + x);
    }
    reset({ x: 18, z: riverZ(18) });
    s.yaw = 0;
    ui.keys.KeyW = true;
    for (let i = 0; i < 326 && waterDepth(h.x, h.z) > 0.01; i++) g.updatePlayer(1 / 60);
    ui.keys = {};
    check(!h.swimming && waterDepth(h.x, h.z) < 0.027, 'Cannot walk ashore');
    g.jump();
    check(h.vy > 6, 'Cannot jump after leaving river');
    // A submerged last sliver of the bank on the route from the Roots
    // crypt to the Forge used to stop W at every one of these rates.
    const ford = { x: -0.5136265938654823, z: -11.548780893077183 };
    const gate = { x: 5, z: -8 };
    const heading = angle(ford, gate);
    const shore = [];
    for (const hz of [30, 45, 60, 90, 120])
      for (const lateral of [-0.12, 0, 0.12])
        for (const back of [0, 0.054, 0.25, 0.64]) {
          reset({
            x: ford.x + cos(heading) * lateral - sin(heading) * back,
            z: ford.z - sin(heading) * lateral - cos(heading) * back,
          });
          const start = waterDepth(h.x, h.z);
          check(start > 0.04, 'dry starting point');
          g.guard = false;
          g.scree = null;
          g.jump();
          check(h.vy === 0 && h.lift === 0, 'shallow bank jump');
          ui.keys = { KeyW: true, ShiftLeft: true };
          let pos = 0,
            stops = 0;
          const step = 1 / hz;
          for (; pos < hz * 5 && dist(h, gate) > 0.49; pos++) {
            s.yaw = angle(h, gate);
            s.time += step;
            g.updatePlayer(step);
            if (g.slopeStop) stops++;
            check(h.vy <= 0 && !h.gliding && h.lift < 0.032, 'lift on wet exit');
          }
          if (dist(h, gate) > 0.49 || waterDepth(h.x, h.z) > 0.01)
            throw Error('Ford ' + JSON.stringify({ hz, lateral, back, x: h.x, z: h.z, start, stops }));
          shore.push([hz, pos / hz, stops]);
        }
    ui.keys = {};
    const herd = g.caravans.live[0];
    g.caravans.hijack(herd, herd);
    Object.assign(herd, { x: 18, z: riverZ(18), lift: 0, vy: 0, pace: 100 });
    g.jump();
    g.caravans.jump();
    check(!herd.flight && !herd.vy && herd.pace === 100, 'Water launch on leader');
    Object.assign(herd, { x: v.x, z: v.z });
    reset(v);
    run(1 / 60, 32);
    check(h.health < h.maxHp && h.burning > 0, 'Fire ignored in saddle');
    g.caravans.leave(true);
    reset(v);
    s.yaw = -PI * 0.31;
    s.pitch = 0.13;
    g.immune = 3;
    for (let i = 0; i < 32; i++) g.tick(1 / 60);
    check(h.burning > 0 && h.health < h.maxHp, 'No integrated damage');
    ui.screen = 'inspect';
    drawScene();
    return {
      shore: [shore.length, max(...shore.map((v) => v[1])), max(...shore.map((v) => v[2]))],
      sites,
      hit,
      hot,
      bell,
      visible: g.cinders?.visible,
      label: $('injury').innerText,
    };
  });
  console.log('Camp and seat, damage at 5 refresh rates, barn, clue', out);
  assert.ok(out.visible && out.label.includes('Горите'));
  await shot('embers-contact');
  const room = await p.evaluate(() => {
    ui.screen = '';
    clearBurn(game);
    const d = world.doors.find((q) => q.id === '3-0');
    enterRoom(game, d);
    const h = inside.hearth?.position;
    if (!h) throw Error('Missing fireplace');
    const p = game.p;
    // Approach the fireplace on the accessible side of the firebox.
    Object.assign(p, { x: h.x, z: h.z + 0.546, lift: 0, vy: 0 });
    const before = p.health;
    for (let i = 0; i < 28; i++) game.tick(0.02);
    const result = [before - p.health, p.burning, world.near(p.x, p.z, 0.27)];
    drawScene();
    leaveRoom(game);
    drawScene();
    return result;
  });
  console.log('Chamber fireplace', room);
  assert.ok(room[0] > 1 && room[1] > 0);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
