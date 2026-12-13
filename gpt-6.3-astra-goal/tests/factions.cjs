const { testPage } = require('./browser.cjs');
testPage(async ({ page, start, assert, shot }) => {
  for (const role of [0, 1, 2]) {
    await start(role);
    const result = await page.evaluate((role) => {
      if (ui.audio.on) ui.audio.toggle();
      let stages = [],
        route = [],
        since = 0,
        prior = null,
        stalled = 0;
      const g = game,
        s = g.s,
        p = g.p;
      const tap = (k) => {
        ui.press(k);
        delete ui.keys[k];
      };
      tap('Digit2');
      const fail = (v) => {
        throw Error(
          JSON.stringify([
            v,
            role,
            p,
            s.time,
            s.stage,
            g.objective(),
            g.prompt?.label,
            ui.screen,
            stages,
            s.entities
              .filter((n) => n.hp > 0 && n.home === s.order.target)
              .map((n) => [n.id, n.x, n.z, n.hp]),
          ])
        );
      };
      if (role === 2) {
        tap('KeyC');
        ui.perform('cmdhold');
        tap('KeyC');
        ui.perform('cmdfollow');
        tap('KeyC');
        ui.perform('cmdassault1');
        if (s.order.mode !== 'assault') fail('command');
      }
      for (let i = 0; i < 4800 && !s.won; i++) {
        ui.keys = {};
        g.findPrompt();
        if (s.stage !== stages.at(-1)?.[0]) stages.push([s.stage, Math.round(s.time)]);
        if (ui.screen) fail('unexpected modal');
        if ((p.bleed || p.health < p.maxHp * 0.6) && p.potions) tap('KeyH');
        if (
          g.prompt?.kind === 'capture' &&
          !s.entities.some((n) => n.home === g.prompt.q.f && n.hp > 0 && n.type === 'garrison')
        ) {
          tap('KeyE');
          if (s.won) break;
          if (role === 1 && s.stage === 4) continue;
        }
        if (role === 1 && [0, 2, 4].includes(s.stage) && g.prompt?.kind === 'talk') {
          tap('KeyE');
          ui.perform(s.stage === 2 ? 'fort' : 'accept');
          continue;
        }
        if (role === 0 && s.stage === 1 && g.caravans.find(p, 4.4)) {
          tap('KeyG');
          continue;
        }
        let enemies = s.entities
          .filter((n) => g.hostile(n) && n.hp > 0 && dist(n, p) < 17 && world.clear(n, p, 0.04))
          .sort((a, b) => dist(a, p) - dist(b, p));
        const enemy = enemies[0];
        if (enemy) {
          s.yaw = angle(p, enemy);
          ui.keys.KeyJ = true;
          if (dist(p, enemy) < 5.4 && p.resonance >= 50) tap('KeyZ');
        } else {
          let goal = g.objective().where;
          const guards = s.entities.filter(
            (n) => n.type === 'garrison' && n.home === (role === 2 ? 1 : 2) && n.hp > 0
          );
          if ((role === 2 || (role === 0 && s.stage === 2) || (role === 1 && s.stage === 3)) && guards.length)
            goal = guards[0];
          if (goal && dist(goal, p) > 0.81) {
            if (goal !== prior || s.time > since) {
              route = world.clear(p, goal, 0.46) ? [] : world.path(p, goal);
              since = s.time + 0.61;
              prior = goal;
            }
            while (route.length && dist(route[0], p) < 0.5) route.shift();
            let to = goal;
            if (route.length) {
              to = route[0];
              for (const n of route.slice(1, 12)) if (world.clear(p, n, 0.39)) to = n;
            }
            s.yaw = angle(p, to);
            ui.keys.KeyW = true;
            if (p.stam > 23) ui.keys.ShiftLeft = true;
            if (stalled > 19) {
              tap('Space');
              stalled = 0;
            }
          }
        }
        const was = { x: p.x, z: p.z };
        g.tick(0.05);
        if (ui.keys.KeyW && dist(was, p) < 0.001) stalled++;
        else stalled = 0;
      }
      if (!s.won) fail('incomplete');
      return {
        role,
        won: s.won,
        stage: s.stage,
        forts: s.conquered,
        stages,
        hero: rizzi.avatar.vrm.meta.title,
        raid: s.defeated,
        loot: p.loot,
        wonSaved: loadSave().won,
        screen: ui.screen,
      };
    }, role);
    console.log(result);
    assert.equal(result.wonSaved, true);
    assert.equal(result.screen, 'victory');
    assert.ok(result.forts.includes(role === 2 ? 1 : 2));
    if (role === 0) {
      assert.equal(result.raid, 4);
      assert.ok(result.loot);
    }
    if (role === 1) {
      assert.equal(result.raid, 5);
      assert.equal(result.stage, 4);
    }
    await shot('victory-' + role);
    await page.click('[data-action="menu"]');
  }
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
