// Both attempts start from prepared campaign saves beside the fort.
// The infiltration, lock, release, and return to the road use game inputs.
// The alarm branch isolates reinforcement, death and loot handling through
// the game's damage API. A third scene tests the mounted dragon assist.
const { testPage } = require('./browser.cjs');
testPage(async ({ page, start, assert }) => {
  await start(3);
  const data = await page.evaluate(() => {
    ui.audio.on = false;
    const ensure = (ok, message) => {
      if (!ok)
        throw Error(
          message +
            ' ' +
            JSON.stringify({
              p: [game.p.x, game.p.z, game.p.lift, game.p.health],
              screen: ui.screen,
              kind: game.prompt?.label,
              job: game.objective().name,
              post: game.s.stockade,
              guards: game.stockade.guards.map((n) => [n.stock, n.x, n.z, n.hp]),
            })
        );
    };
    const press = (k) => {
      ui.press(k);
      delete ui.keys[k];
    };
    const step = (frames = 1) => {
      for (let j = 0; j < frames; j++) {
        clock += 0.05;
        game.tick(0.05);
        ensure(game.p.health > 0, 'rider down');
      }
    };
    const halt = () => {
      ui.keys = {};
      step(2);
    };
    const walk = (x, z) => {
      const end = { x, z };
      for (let k = 0; k < 540 && dist(end, game.p) > 0.191; k++) {
        game.s.yaw = angle(game.p, end);
        ui.keys = { KeyW: true };
        step();
      }
      halt();
      ensure(dist(end, game.p) < 0.35, 'walk to ' + [x, z]);
    };
    const use = (q) => {
      game.findPrompt();
      ensure(game.prompt?.kind === 'stockade' && game.prompt?.q === q, 'reach ' + JSON.stringify(q));
      press('KeyE');
      step(2);
    };
    function reload() {
      const slot = loadSave();
      ensure(stateValid(slot), 'bad save');
      ui.start(3, slot);
      quietWorld();
      step();
    }
    function quietWorld() {
      ui.audio.on = false;
      ui.audio.stopSpeech();
      ui.keys = {};
      game.tales.nestTimer = game.s.nextEvent = 1e6;
      game.s.weather.left = 1e5;
    }
    function move(x, z, yaw = PI) {
      const p = game.p;
      Object.assign(p, { x, z, yaw, lift: 0, vy: 0 });
      game.s.yaw = yaw;
      const h = game.mount;
      if (h) {
        Object.assign(h, { x, z, yaw, face: null, heading: 0, speed: 0, vy: 0, lift: 0, pace: 95 });
        lineUp(h, true);
        h.seatY = seatHeight(h, game.s.time);
      }
    }
    function awaken() {
      quietWorld();
      Object.assign(game.s, { time: 24, sold: 1, pitch: 0.162 });
      game.s.hunt.oath = true;
      game.s.byre.bell = true;
      game.stockade.tick(0);
    }
    game.opening?.stop(game);
    ensure(!game.stockade.live() && !game.stockade.marker() && !game.stockade.s, 'post revealed before oath');
    const road = [];
    for (let x = 28; x <= 48; x += 0.5)
      for (const offset of [-1.46, 0, 1.46]) road.push([x, 28 + offset, world.near(x, 28 + offset, 0.71)]);
    // Simulate an older save whose hero was standing where a wall is now.
    move(29.5, 19);
    awaken();
    ensure(!world.near(game.p.x, game.p.z) && dist(postSite.approach, game.p) < 0.03, 'migration');
    ensure(
      road.every(([x, z, hit]) => world.near(x, z, 0.71) === hit),
      'road changed'
    );
    ensure(game.stockade.marker() && game.stockade.track(), 'no journal entry');
    ensure(game.objective().tag === 'Чёрная застава', 'tracking');
    ensure(game.stockade.guards.length === 3, 'patrol');
    const north = game.stockade.guards[1];
    const past = { ...north };
    game.tales.spawnWild();
    const snake = game.s.entities.find((n) => n.nest === 4);
    ensure(snake && !game.stockade.distract(snake, 0.05), 'lure active in plain view');
    step(47);
    ensure(dist(north, past) > 1.35 && !game.stockade.s.alarm, 'no patrol or forced combat on the road');
    const count = () => game.caravans.live.length;
    const herds = count(),
      gold = game.p.gold,
      health = game.p.health;
    press('Digit3');
    walk(27.71, 25.73);
    walk(27.81, 15.58);
    ensure(game.s.stockade.scent && dist(snake, postSite.bait) < 1.18, 'the local drake ignored the bait');
    ensure(!game.stockade.distract({ ...snake, nest: 2 }, 0.05), 'other nests affected');
    ensure(!game.stockade.distract({ ...snake, boss: true }, 0.05), 'boss affected');
    ensure(!game.stockade.distract({ ...snake, fight: 1 }, 0.05), 'interrupted combat');
    ensure(!game.stockade.distract({ ...snake, x: -100 }, 0.05), 'distant monster affected');
    walk(28.74, 15.46);
    use(postSite.wicket);
    step(12);
    ensure(!world.near(29.5, 15.5), 'hatch shut');
    walk(30.4, 15.5);
    walk(31.72, 13.91);
    use(postSite.cord);
    ensure(game.stockade.s.cut && !game.stockade.s.alarm, 'sabotage');
    reload();
    ensure(
      game.stockade.guards.length === 3 && game.stockade.s.cut && game.stockade.s.wicket,
      'sabotage persisted'
    );
    walk(35.98, 14.65);
    walk(36.21, 17.03);
    walk(38.85, 17.02);
    use(postSite.cage);
    step(8);
    walk(36, 17.57);
    walk(35.92, 14.93);
    walk(30.1, 15.41);
    walk(28, 15.48);
    walk(26.28, 14.38);
    step(35);
    const post = game.stockade,
      s = post.s;
    ensure(
      s.rescued && s.quiet && s.escape.every((q) => q.safe) && !s.alarm && !s.reinforced,
      'prisoner missing'
    );
    ensure(
      game.p.gold === gold + 72 && game.p.health === health && herds === count(),
      'stealth reward or injury'
    );
    ensure(post.art.rebelFlag.visible && !post.art.hostileFlag.visible && !post.marker(), 'liberation');
    ensure(game.save(false), 'reward save');
    reload();
    ensure(
      game.p.gold === gold + 72 && game.s.stockade.rescued && game.stockade.art.rebelFlag.visible,
      'reward duplication'
    );
    const stealth = {
      herds: count(),
      gold: game.p.gold - gold,
      health: game.p.health,
      escaped: game.s.stockade.escape.map((q) => [q.x, q.z]),
    };
    // Transfer the rescued crew to the bell. No Z, shot or damage is
    // supplied by the player. Reload while the actual harpoon is in flight.
    game.s.fragments = 7;
    game.caravans.hijack(game.caravans.live[0], game.caravans.live[0]);
    move(0.338, 72.448, 0);
    step(2);
    game.tales.startBattle();
    for (let i = 0; i < 150 && game.hunt.n.stockShot == null; i++) step();
    ensure(game.stockade.crew.root.visible && game.hunt.n.stockShot != null, 'harpoon');
    ensure(game.save(false), 'harpoon save');
    reload();
    for (let j = 0; j < 58 && game.hunt.n.mode !== 'down'; j++) step();
    const boss = game.hunt.n;
    ensure(
      boss.mode === 'down' && boss.grounds === 1 && boss.stockHit && boss.shots === 0 && boss.rings === 0,
      'grounding'
    );
    // Isolate the once-only tide safety net and its reload behaviour.
    game.s.halls.echo ??= {};
    game.s.halls.echo.depth = { step: 3, visited: true, won: true };
    game.p.health = 5;
    const potions = game.p.potions;
    step();
    ensure(boss.mended && !boss.tide && game.p.health === 39, 'Iva heals before spending the seal');
    game.p.health = 5;
    step();
    ensure(boss.tide && game.p.health === 35 && game.p.potions === potions, 'tide heal');
    ensure(game.save(false), 'tide save');
    reload();
    game.p.health = 5;
    step();
    ensure(game.hunt.n.tide && game.p.health === 5, 'no duplicate heal');
    // A mounted break-in and a lit beacon. Hold the position through
    // the entire countdown and check the real enemy encounter survives.
    ui.start(3);
    press('KeyE');
    move(35.5, 29.6);
    awaken();
    ensure(game.mount && game.stockade.guards.length === 3, 'unexpected assault setup');
    press('KeyX');
    ui.keys = { KeyW: true };
    step(20);
    halt();
    ensure(game.s.stockade.ram && game.s.stockade.fuse > 0 && game.p.z < 21, 'gate impact');
    ensure(!world.near(35.5, 24, 0.56), 'gate collision');
    const impact = game.stockade.guards.map((n) => n.hp);
    ensure(game.save(false), 'assault save');
    reload();
    for (let i = 0; i < 240 && !game.s.stockade.reinforced; i++) {
      if (game.p.health < 69) press('KeyH');
      step();
    }
    ensure(game.s.stockade.reinforced && game.stockade.art.ignition.visible, 'signal');
    ensure(game.stockade.guards.length === 5, 'backup');
    ensure(count() === herds, 'extra herd');
    const men = game.stockade.guards;
    for (const n of men) if (n.hp > 0) game.damage(n, 1000, false, game.p);
    game.caravans.leave(true);
    step(3);
    // The leading cow is now stationary in the passage. Walk around the
    // crate and use the open half of the gates beside the train.
    walk(32.6, 17.67);
    walk(32.6, 14.95);
    walk(36.59, 14.95);
    walk(36.61, 17.29);
    walk(38.84, 17.17);
    const key = game.stockade.s.drop;
    ensure(key && game.stockade.art.key.visible, 'overseer key');
    if (dist(game.p, key) > 2.34) walk(key.x, key.z);
    use(key);
    ensure(game.stockade.s.key && !game.stockade.art.key.visible, 'key collected');
    walk(38.84, 17.17);
    use(postSite.cage);
    walk(36.91, 18.12);
    walk(36.87, 23.14);
    walk(36.35, 26.26);
    step(68);
    const freed = game.s.stockade;
    ensure(freed.rescued && !freed.quiet && !game.stockade.art.ignition.visible, 'front exit');
    ensure(game.save(false), 'new victory');
    reload();
    ensure(
      game.stockade.s.ram &&
        !game.stockade.art.ignition.visible &&
        game.stockade.guards.every((q) => q.hp === 0),
      'restored post'
    );
    ui.start(3, practiceState());
    step();
    ensure(
      !game.stockade?.s && !game.stockade?.live() && !document.querySelector('.stockWatch'),
      'practice leaked'
    );
    ui.start(3, trialState(0));
    step();
    ensure(!game.stockade && !document.querySelector('.stockWatch'), 'marker leaked to duel');
    return {
      stealth,
      grounded: boss.grounds,
      impact,
      escape: freed.exit,
      road: road.length,
      active: count(),
      reinforcements: men.length - 3,
    };
  });
  console.log('Black outpost', JSON.stringify(data));
  assert.equal(data.road, 123);
  assert.equal(data.reinforcements, 2);
  assert.ok(data.impact.some((hp) => hp < 128));
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
