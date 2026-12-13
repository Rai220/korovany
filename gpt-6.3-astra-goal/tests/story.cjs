// Full campaign in one world. No position, HP, inventory, unlock or quest
// edits. The input driver sets the camera heading, holds keys, and gives the
// normal game loop fixed-size updates to simulate elapsed time deterministically.
const { testPage } = require('./browser.cjs');
testPage(async ({ page, start, assert, shot }) => {
  await start(3);
  await page.keyboard.press('e');
  const result = await page.evaluate((mounted) => {
    if (ui.audio.on) ui.audio.toggle();
    const log = [];
    const fail = (message) => {
      throw Error(
        message +
          ' ' +
          JSON.stringify({
            log,
            screen: ui.screen,
            lift: game.p.lift,
            vy: game.p.vy,
            ground: surface(game.p.x, game.p.z),
            support: world.support(game.p),
            launch: game.p.launch,
            gliding: game.p.gliding,
            prompt: game.prompt?.label,
            role: game.role,
            x: game.p.x,
            z: game.p.z,
            health: game.p.health,
            stamina: game.p.stam,
            cliff: game.cliff,
            wounds: game.p.wounds,
            where: game.objective().name,
            goal: game.objective().text,
            mount: game.mount?.id,
            inside: inside?.door.id,
          })
      );
    };
    const tap = (k) => {
      ui.press(k);
      delete ui.keys[k];
    };
    const advance = (n = 1) => {
      for (let i = 0; i < n; i++) {
        game.tick(0.05);
        if (game.p.health <= 0) fail('hero down');
        if (!Number.isFinite(game.p.x + game.p.z + game.p.lift)) fail('invalid position');
      }
    };
    const mark = (tag) =>
      log.push([tag, Math.round(game.s.time), Math.round(game.p.health), game.p.kills, game.p.gold]);
    const stop = () => {
      ui.keys = {};
      advance(2);
    };
    const heal = () => {
      if (game.p.potions && (game.p.bleed || game.p.health < game.p.maxHp * 0.61)) tap('KeyH');
    };
    const interact = (expected) => {
      game.findPrompt();
      if (game.prompt?.kind !== expected) fail('expected ' + expected);
      tap('KeyE');
    };
    const shoot = (enemy) => {
      if (!game.p.range) tap('Digit2');
      game.s.yaw = angle(game.p, enemy);
      ui.keys.KeyJ = true;
      if (game.p.resonance >= 50 && dist(game.p, enemy) < 6.3) tap('KeyZ');
    };
    const walk = (v, r = 1.17, shouldFight = true) => {
      let path = [],
        prev = Infinity,
        held = 0;
      const p = game.p;
      for (let i = 0; i < 2900; i++) {
        if (dist(p, v) < r) {
          stop();
          return;
        }
        heal();
        ui.keys = {};
        const d = dist(p, v);
        if (!i || i % 22 === 0 || held === 16) path = world.clear(p, v, 0.41) ? [] : world.path(p, v);
        while (path.length && dist(p, path[0]) < 0.47) path.shift();
        let goal = v;
        if (path.length) {
          goal = path[0];
          for (let j = 1; j < Math.min(path.length, 10); j++)
            if (world.clear(p, path[j], 0.383)) goal = path[j];
        }
        const enemy = shouldFight
          ? game.s.entities.find(
              (n) => n.hp > 0 && game.hostile(n) && dist(n, p) < 6.82 && world.clear(p, n, 0.021)
            )
          : null;
        if (enemy) shoot(enemy);
        else {
          game.s.yaw = angle(p, goal);
          ui.keys.KeyW = true;
          if (p.stam > 26 && dist(p, goal) > 2.71) ui.keys.ShiftLeft = true;
        }
        advance();
        if (!enemy && Math.abs(prev - dist(p, v)) < 0.0015) held++;
        else held = 0;
        prev = dist(p, v);
        if (!enemy && p.stam < 3 && game.cliff > 0.3) {
          ui.keys = {};
          advance(40);
          held = 0;
        }
        if (held === 12) tap('Space');
        if (held > 31) fail('stuck moving to ' + JSON.stringify([v.x, v.z, r, goal.x, goal.z]));
      }
      fail('path exhausted ' + JSON.stringify([v.x, v.z, r]));
    };
    const duel = () => {
      ui.keys = {};
      for (let i = 0; i < 1450; i++) {
        const n = game.s.entities.find((n) => n.boss && n.hp > 0);
        if (!n) {
          stop();
          return;
        }
        ui.keys = {};
        heal();
        shoot(n);
        if (n.delay > 0 && n.delay < 0.21 && dist(game.p, n) < 5.63 && game.cool < 0.1) {
          ui.keys = { KeyF: true };
          advance(6);
          continue;
        }
        if (!world.clear(game.p, n, 0.11)) ui.keys.KeyA = true;
        advance();
      }
      fail('boss still alive');
    };
    if (!game.mount) fail('first hijack');
    ui.keys.KeyW = true;
    for (let i = 0; i < 120 && game.prompt?.kind !== 'cash'; i++) advance();
    stop();
    interact('cash');
    if (game.s.sold !== 1) fail('no sale');
    mark('farm');
    if (game.objective().where !== world.barn.gate) fail('no return to the barn');
    walk(world.barn.gate, 0.56);
    walk(world.barn.clue, 0.743);
    interact('cinder');
    mark('ember');
    const iva = game.people.local(0);
    if (game.objective().where !== iva) fail('lost track of Iva');
    walk(iva, 1.57);
    interact('resident');
    if (ui.screen !== 'resident' || ui.conversation?.code !== 'ashOath') fail('missing testimony');
    ui.perform('oath');
    if (!game.s.hunt.oath || ui.screen) fail('oath did not register');
    mark('Iva');
    for (let k = 0; k < 3; k++) {
      const door = game.tales.portals[k];
      walk(door, 1.97);
      for (let n = 0; game.p.lift > 0.08 && n < 40; n++) advance();
      interact('enter');
      if (inside?.door.id !== door.id) fail('wrong portal');
      mark(door.id + ' enter');
      const order = k === 0 ? [0, 2, 1] : k === 1 ? [0, 1, 1, 2, 2] : [0, 0, 0, 0, 1, 1, 1];
      for (const [j, i] of order.entries()) {
        const o = inside.keys[i];
        if (k === 2) walk({ x: o.x, z: o.z + 1.73 }, 0.454, false);
        else walk(o, 1.616, false);
        interact('room');
        if (j === 0) {
          tap('KeyK');
          tap('KeyL');
          if (inside?.door.id !== door.id) fail('restore');
        }
      }
      if (!inside.gate.open) fail('locked ' + door.id);
      mark(door.id + ' gate');
      walk({ x: 0, z: -4.53 }, 0.61, false);
      duel();
      advance(2);
      if (!inside.progress.guardianDead) fail('guardian active');
      if (game.s.hunt.slain || game.s.won) fail('a shrine guardian counted as the dragon');
      walk({ x: 0, z: -16.71 }, 1.08);
      interact('room');
      if (ui.screen !== 'fragment') fail('no fragment');
      tap('Escape');
      mark(door.id + ' relic');
      walk(inside.exit, 1.46);
      interact('room');
      if (inside) fail('no exit');
    }
    if (game.s.fragments !== 7) fail('missing shards');
    const here = { x: 0, z: 65.89 };
    walk(here, 1.29);
    mark('tower');
    tap('KeyQ');
    advance(3);
    for (let i = 0; i < 1470; i++) {
      if (game.caravans.find(game.p, 3.86)) break;
      advance();
    }
    interact('ride');
    if (!game.mount) fail('no herd');
    for (let i = 0; i < 170 && dist(game.p, chimeHill) > 3.52; i++) {
      const turn = angle(game.p, chimeHill) - game.mount.yaw;
      const err = Math.atan2(Math.sin(turn), Math.cos(turn));
      ui.keys = { KeyW: Math.abs(err) < 0.47, KeyA: err > 0.06, KeyD: err < -0.06 };
      advance();
    }
    stop();
    interact('wake');
    mark('battle');
    if (!game.s.bossActive) fail('not awake');
    const paths = [];
    let last = '',
      onFoot = false,
      loadAir = false,
      loadDown = false,
      marked = false;
    for (let i = 0; i < 2800 && !game.s.won; i++) {
      const g = game,
        n = g.hunt?.n;
      if (!n || !n.dragon) fail('wrong final boss');
      const d = dist(g.p, n);
      if (n.mode !== last) {
        if (paths.length < 60) paths.push([n.mode, n.hp, Math.round(d)]);
        last = n.mode;
      }
      ui.keys = {};
      if (n.dead) {
        if (g.s.hunt.slain || g.s.won) fail('premature reward');
        advance();
        continue;
      }
      if (!mounted && !onFoot) {
        interact('leave');
        onFoot = true;
      }
      heal();
      if ((n.mode === 'inhale' && !loadAir) || (n.mode === 'down' && !loadDown)) {
        const age = n.age;
        if (n.mode === 'inhale') loadAir = true;
        else loadDown = true;
        tap('KeyK');
        tap('KeyL');
        if (!game.hunt || abs(game.hunt.n.age - age) > 0.0001 || game.hunt.n.hp !== n.hp)
          fail('boss restore');
        continue;
      }
      g.s.yaw = angle(g.p, n);
      if (!g.lockedEnemy) tap('KeyO');
      if (n.mode === 'shower') {
        if (n.delay <= 0.294 && n.delay > 0.217) {
          if (!mounted) ui.keys.KeyD = true;
          tap('KeyX');
        }
      } else if (n.mode === 'embers') {
        if (mounted && g.mount.rush && g.mount.rush < 0.561) ui.keys.KeyS = true;
      } else if (dragonAir(n)) {
        if (g.hunt.window() && g.p.resonance >= 50 && (mounted || n.grounds > 0)) {
          tap('KeyZ');
          marked = true;
        } else {
          if (!g.p.range) tap('Digit2');
          ui.keys.KeyJ = true;
          if (n.mode === 'breath' && !mounted) {
            ui.keys.KeyA = true;
            if (n.clock > 0.27 && n.clock < 0.41) tap('KeyX');
          }
        }
      } else if (n.mode === 'fall') {
        if (mounted) g.faceGoal();
        else if (g.p.range) tap('Digit1');
      } else if (mounted) {
        const h = g.mount;
        if (!h) fail('lost saddle');
        if (h.rush && n.rammed) ui.keys.KeyS = true;
        else if (!n.rammed && h.chargeCD <= 0 && h.pace >= 18 && d > 1.32) {
          if (!h.rush) g.faceGoal();
          if (cos(angle(h, n) - h.yaw) > 0.991) {
            if (d > 10.2) ui.keys.KeyW = true;
            else if (!h.rush) tap('KeyX');
          }
        } else {
          if (!g.p.range) tap('Digit2');
          ui.keys.KeyJ = true;
        }
      } else {
        if (g.p.range) tap('Digit1');
        if (g.prompt?.kind === 'execute') tap('KeyE');
        else if (n.mode === 'lunge' && n.delay < 0.291) tap('KeyX');
        else if (d > 2.51) {
          ui.keys.KeyW = true;
          if (!world.clear(g.p, n, 0.37)) ui.keys.KeyD = true;
        } else ui.keys.KeyJ = true;
      }
      advance();
    }
    const battle = game.s.hunt.result;
    if (
      !game.s.hunt.slain ||
      !game.s.won ||
      !marked ||
      !loadAir ||
      !loadDown ||
      !paths.some((v) => v[0] === 'rage') ||
      !paths.some((v) => v[0] === 'shower') ||
      (mounted ? !battle?.charges : !battle?.shots)
    )
      fail('hunter incomplete ' + JSON.stringify([paths, battle]));
    if (game.s.hunt.bull) fail('optional bull was completed');
    mark('final');
    const save = loadSave();
    return {
      log,
      paths,
      battle,
      finished: game.s.finished,
      won: game.s.won,
      screen: ui.screen,
      stored: save?.won,
      keys: save?.fragments,
    };
  }, !!process.env.MOUNTED);
  console.log(result);
  assert.equal(result.finished, true);
  assert.equal(result.won, true);
  assert.equal(result.screen, 'victory');
  assert.equal(result.stored, true);
  assert.equal(result.keys, 7);
  await shot('neutral-victory');
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
