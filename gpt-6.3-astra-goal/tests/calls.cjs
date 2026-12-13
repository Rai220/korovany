// Use a normal first hijack and real hotkeys. For the other eleven powers
// move the matching herd and a target into a common controlled pasture.
const { testPage } = require('./browser.cjs');
testPage(async ({ page: p, start, assert, shot }) => {
  await start(3);
  await p.keyboard.press('e');
  await p.waitForFunction(() => game.mount?.id === 0);
  await p.click('#riderCall [data-gift]');
  const sprint = await p.evaluate(() => {
    const g = game,
      h = g.mount;
    ui.keys = { KeyW: true, ShiftLeft: true };
    for (let k = 0; k < 22; k++) g.tick(1 / 45);
    ui.keys = {};
    return [h.pace, h.speed, giftLive(g, 0), useHerdCall(g)];
  });
  assert.ok(sprint[0] === 100 && sprint[1] > 11.1 && sprint[2] && !sprint[3]);
  await shot('call-wind');
  const outcomes = await p.evaluate(() => {
    const report = [];
    const test = (ok, why) => {
      if (!ok) throw Error(why);
    };
    ui.audio.toggle();
    const g = game,
      s = g.s;
    const home = { x: -34, z: 28 };
    const foe = g.spawn({ x: home.x - 1.06, z: home.z }, 4, 'bandit', 4);
    for (let id = 1; id < 12; id++) {
      const h = s.herds[id];
      g.caravans.leave(true);
      if (!h.active) {
        // Move the fixture away from the previous pack before requesting a
        // dispatch. The in-game mechanics forbid despawning a visible herd.
        Object.assign(g.p, { x: -112, z: 84, lift: 0, vy: 0 });
        ui.perform('markHerd-' + h.id);
        if (!h.active || !g.caravans.live.includes(h) || g.caravans.live.length !== 4)
          throw Error('dispatch ' + h.id);
        ui.close();
      }
      Object.assign(h, home, { yaw: 0 });
      lineUp(h, true);
      g.p.stealth = true;
      g.caravans.hijack(h, h);
      test(g.mount === h, 'wrong mount');
      Object.assign(foe, { hp: 330, stun: 0 });
      if (id === 3) {
        g.p.health = 15;
        g.p.bleed = 10;
      }
      if (id === 4) Object.assign(g.tales.flowers[0], home);
      if (id === 7) Object.assign(s.calves[0], home);
      const before = [s.herbs, g.caravans.price(h, pens[3]), h.pace];
      ui.audio.stopSpeech();
      ui.press('KeyV');
      delete ui.keys.KeyV;
      test(ui.audio.lineCode === 'call' + id, 'wrong reaction for ' + id);
      test(h.charm?.ready > s.time, cowName(h) + ' did not activate');
      test(!useHerdCall(g), 'cooldown bypassed');
      advanceHerdCall(g);
      g.placeHerds();
      switch (id) {
        case 1: {
          const hp = g.p.health;
          for (let n = 0; n < 3; n++) {
            g.immune = 0;
            g.damage(g.p, 8);
            test(g.p.health === hp, 'shield hit ' + n);
          }
          g.immune = 0;
          g.damage(g.p, 8);
          test(g.p.health === hp - 8, 'shield should expire');
          break;
        }
        case 2:
          test(foe.stun > 4, 'ice');
          break;
        case 3:
          test(g.p.health === 70 && !g.p.bleed, 'healing');
          break;
        case 4:
          test(s.herbs > before[0] && s.forage[g.tales.flowers[0].id] > s.time, 'missing herbs');
          break;
        case 5:
          test(foe.hp < 330 && s.weather.season === 3, 'storm');
          break;
        case 6:
          test(foe.stun > 0 && h.charm.drops.length > 0, 'sticky tracks');
          break;
        case 7:
          test(s.calves[0].rescued, 'calves');
          break;
        case 8:
          test(g.p.resonance === 100 && s.weather.season === 0, 'morning');
          break;
        case 9:
          test(h.flight && !s.skyKeys, 'free takeoff');
          break;
        case 10:
          test(h.rush > 0 && h.chargeCD < 2 && h.pace === 100, 'horns');
          break;
        case 11:
          test(g.caravans.price(h, pens[3]) === before[1] + 50, 'reward');
          break;
      }
      report.push(cowName(h) + ' · ' + calls[id].name);
    }
    test(s.heardCalls === 4095, 'discovery record');
    g.save();
    ui.reload();
    test(game.s.heardCalls === 4095 && giftLive(game, 11), 'power state lost');
    return report;
  });
  assert.equal(outcomes.length, 11);
  await shot('call-crown');
  await p.keyboard.press('c');
  await shot('call-control');
  await p.click('[data-action=useCall]');
  assert.equal(await p.evaluate(() => ui.screen), '');
  console.log('12 calls, effect, cooldown, save and actions', sprint, outcomes);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
