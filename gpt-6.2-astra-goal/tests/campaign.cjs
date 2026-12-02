const { chromium } = require('playwright'),
  assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.BROWSER_EXECUTABLE || undefined,
    headless: true,
    args: ['--enable-unsafe-swiftshader'],
  });
  try {
    const page = await b.newPage({ viewport: { width: 960, height: 720 } });
    const errors = [],
      external = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const url =
      process.env.GAME_URL ||
      require('node:url').pathToFileURL(require('node:path').resolve(__dirname, '../index.html')).href;
    const base = new URL('.', url),
      local = base.protocol === 'file:';
    const session = await page.context().newCDPSession(page);
    await session.send('Network.enable');
    session.on('Network.requestWillBeSent', ({ request, initiator }) => {
      const address = new URL(request.url);
      if (['data:', 'blob:'].includes(address.protocol) || address.href.startsWith(base.href)) return;
      // Attribute same-host requests to the game using the script stack. Managed browsers
      // may load their own same-origin services alongside the document on a public host.
      let stack = initiator.stack,
        fromGame = false;
      while (stack) {
        fromGame ||= stack.callFrames.some((frame) => frame.url.startsWith(base.href));
        stack = stack.parent;
      }
      if (
        local ||
        address.origin !== base.origin ||
        fromGame ||
        (initiator.url?.startsWith(base.href) && initiator.url.endsWith('.css'))
      ) {
        external.push(address.origin + address.pathname);
      }
    });
    const html = await require('node:fs/promises').readFile(
      require('node:path').resolve(__dirname, '../index.html'),
      'utf8',
    );
    const sources = await page.evaluate((text) => {
      const doc = new DOMParser().parseFromString(text, 'text/html');
      return [...doc.querySelectorAll('[src],link[href]')].map(
        (el) => el.getAttribute('src') || el.getAttribute('href'),
      );
    }, html);
    assert.ok(sources.length > 10);
    for (const source of sources) assert.ok(new URL(source, url).href.startsWith(base.href), source);
    await page.addInitScript(() => {
      // Replay the same opponents and escort patterns after a reload.
      const sample = crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = (values) => {
        if (values instanceof Uint32Array && values.length === 1) {
          values[0] = 724115;
          return values;
        }
        return sample(values);
      };
    });
    await page.goto(url);
    await page.click('[data-page="atlas"]');
    await page.click('.region:nth-child(4)');
    assert.equal(await page.locator('#dialog-title').innerText(), 'Чёрные горы');
    await page.click('#close');
    await page.click('[data-page="campaign"]');
    await page.click('#help');
    await page.keyboard.press('Escape');
    const install = () =>
      page.evaluate(() => {
        // Drive the actual simulation with a fixed timestep between browser inputs.
        let seed = 724115;
        Math.random = () => {
          seed = (1664525 * seed + 1013904223) >>> 0;
          return seed / 4294967296;
        };
        soundOn = false;
        window.nativeRAF = window.requestAnimationFrame.bind(window);
        // The first real frame dismisses the loading screen. Simulation after that frame uses tick().
        window.requestAnimationFrame = (callback) =>
          $('entry-loading').hidden ? 0 : window.nativeRAF(callback);
        window.tick = (n) => {
          for (let i = 0; i < n; i++) {
            if (!active || $('dialog').open || game.health <= 0) break;
            step(0.04);
            gameTime += 0.04;
          }
          drawHud();
        };
        window.key = (code) => {
          document.dispatchEvent(new KeyboardEvent('keydown', { code }));
          document.dispatchEvent(new KeyboardEvent('keyup', { code }));
        };
        window.face = (t) => (game.yaw = Math.atan2(-(t.x - game.x), -(t.z - game.z)));
        window.walkTo = (targetFn, dist = 2.5, limit = 3000) => {
          let via = null,
            plan = [];
          for (let i = 0; i < limit; i++) {
            const t = targetFn();
            if (!t || distance(t, game) <= dist) return true;
            if (via && distance(via, game) < 0.42) via = null;
            if (!via && plan.length) via = plan.shift();
            const next = via || t;
            face(next);
            const p = { x: game.x, z: game.z };
            keys.add('KeyW');
            keys.add('ShiftLeft');
            tick(1);
            keys.clear();
            if (distance(p, game) < 0.012) {
              plan = detour(game, t);
              via = plan.shift();
            }
            if (!game.health) return false;
          }
          return false;
        };
        window.convoyThreat = () => {
          const shots = game.wagon.convoy?.shots || [];
          return shots.find(
            (a) =>
              distance(a, game) < 5.8 && wrapped(game.x - a.x) * a.dx + wrapped(game.z - a.z) * a.dz > 0,
          );
        };
        window.guardAgainst = (target) => {
          if (game.weapon !== 'sword') key('Digit1');
          face(target);
          keys.add('KeyR');
        };
        window.battle = (tag, limit = 4200) => {
          for (let i = 0; i < limit; i++) {
            if (game.health <= 0 || $('dialog').open)
              throw Error('Cannot fight ' + game.health + ' ' + $('dialog-title').textContent);
            const enemies = game.actors
              .filter(
                (a) => a.hp > 0 && (tag ? a.tag === tag : a.team === 'hostile' && distance(a, game) < 10.5),
              )
              .sort((a, b) => distance(a, game) - distance(b, game));
            if (!enemies.length) {
              if (game.weapon !== 'sword') key('Digit1');
              game.pitch = 0;
              return true;
            }
            const t = enemies[0],
              dist = distance(t, game);
            const cut = enemies
              .filter((e) => e.windup > 0 && distance(e, game) < 3.55)
              .sort((a, b) => a.windup - b.windup)[0];
            const arrow = convoyThreat();
            const protectWagon = !game.robbed && (tag === 'first' || tag === 'escort');
            const w = game.wagon,
              dx = wrapped(t.x - game.x),
              dz = wrapped(t.z - game.z);
            const cartX = wrapped(w.x - game.x),
              cartZ = wrapped(w.z - game.z);
            const along = clamp((cartX * dx + cartZ * dz) / Math.max(0.01, dist * dist), 0, 1);
            const cartInLine = Math.hypot(cartX - along * dx, cartZ - along * dz) < 6.6;
            face(t);
            if (cut && (!arrow || cut.windup < 0.13)) {
              // The blow lands when the wind-up ends. Keep the shield toward the attacker through contact.
              guardAgainst(cut);
            } else if (arrow) {
              guardAgainst({ x: arrow.startX, z: arrow.startZ });
            } else if (
              protectWagon &&
              (distance(w, game) < 8.2 || (dist > 3.2 && cartInLine && distance(w, game) < 16))
            ) {
              // The attackers and the wagon cross paths in the forest. Draw the fighters away from the
              // horses and axle before committing a swing; a disabled cart tests a different raid.
              const normalX = dz / Math.max(0.1, dist),
                normalZ = -dx / Math.max(0.1, dist);
              const flanks = [-1, 1]
                .map((side) => ({ x: w.x + side * normalX * 9.5, z: w.z + side * normalZ * 9.5 }))
                .filter((p) => world.free(p.x, p.z, bodyRadius(game)))
                .sort((a, b) => distance(a, game) - distance(b, game));
              const flank = flanks[0];
              if (flank && distance(flank, game) > 0.65) {
                face(flank);
                keys.add('KeyW');
              } else {
                face(w);
                keys.add('KeyS');
              }
            } else if (
              !cartInLine &&
              dist > 4.1 &&
              dist < 22 &&
              game.arrows &&
              game.arm !== 'lost' &&
              visiblePath(game, t)
            ) {
              if (game.weapon !== 'bow') key('Digit2');
              game.pitch = Math.atan2(
                walkingSurface(t.x, t.z) - walkingSurface(game.x, game.z) - 0.39,
                dist,
              );
              if (game.stamina > 25) key('KeyF');
            } else if (dist > 2.7) {
              if (game.weapon !== 'sword') key('Digit1');
              keys.add('KeyW');
              if (dist > 5.6 && game.stamina > 40) keys.add('ShiftLeft');
            } else {
              if (game.weapon !== 'sword') key('Digit1');
              game.pitch = 0;
              if (protectWagon && aimedEnemy(3.18, 0.82)?.tag !== tag) {
                keys.add('KeyA');
              } else if (game.stamina > 42 && (t.mind?.mode === 'guard' || t.kind === 'regent'))
                key('KeyG');
              else if (game.stamina > 23) key('KeyF');
            }
            if ((game.bleed || game.health < 53) && game.bandages) key('KeyH');
            tick(1);
            keys.clear();
          }
          throw Error(
            'combat stalled ' + JSON.stringify([game.x, game.z, game.actors.filter((a) => a.tag === tag)]),
          );
        };
      });
    const ev = (f, arg) => page.evaluate(f, arg),
      press = async (k) => {
        await page.keyboard.press(k);
        await page.waitForTimeout(30);
      };
    const travel = async (i) => {
      // A living opponent inside nine metres locks the travel map, also after resuming a save.
      // Finish that nearby encounter, then make the map request with the same controls as a player.
      await ev(() => {
        if (game.actors.some((a) => a.team === 'hostile' && a.hp > 0 && distance(a, game) < 9))
          battle(null);
      });
      await press('m');
      await page.locator('[data-travel="' + i + '"]').click();
      const region = await ev(() => zoneAt(game.x, game.z));
      if (region !== i) {
        const status = await ev(() => ({
          note: $('map-note')?.textContent,
          position: [game.x, game.z],
          foes: game.actors
            .filter((a) => a.team === 'hostile' && a.hp > 0 && distance(a, game) < 12)
            .map((a) => [a.tag, a.kind, a.hp]),
        }));
        throw Error('Region ' + i + ' was not reached: ' + JSON.stringify(status));
      }
    };
    const starts = [];
    await install();
    await page.click('#begin');
    await page.waitForFunction(() => active && Boolean(game), null, { polling: 50 });
    assert.equal(await ev(() => game.side), 0);
    await page.keyboard.down('w');
    const z = await ev(() => game.z);
    await ev(() => tick(5));
    await page.keyboard.up('w');
    assert.ok((await ev(() => game.z)) < z);
    await press('Space');
    await ev(() => tick(4));
    assert.ok((await ev(() => game.air)) > 0.2);
    await ev(() => tick(25));
    assert.equal(await ev(() => game.air), 0);
    await ev(() => battle('first'));
    assert.equal(await ev(() => game.stage), 1);
    // The first skirmish can spill onto the road. A stray arrow can sound the convoy alarm;
    // pressing E at an already-alarmed tailboard would claim the cargo before this pursuit starts.
    const convoyStatus = () =>
      ev(() => ({
        alarm: !!game.wagon.convoy?.alarm,
        cargo: game.robbed,
        stage: game.stage,
        wounded: [game.arm, game.eye, game.leg],
        hits: game.hits,
        velocity: game.wagon.convoy?.speed,
        archers: game.wagon.convoy?.archers.map((a) => a.hp),
        axle: game.wagon.convoy?.axle,
      }));
    if (!(await convoyStatus()).alarm) {
      assert.ok(await ev(() => walkTo(() => (game.wagon.convoy?.alarm ? game : game.wagon), 3.6)));
      if (!(await convoyStatus()).alarm) await press('e');
    }
    const alarm = await convoyStatus();
    console.log('Convoy alarm before fighting escorts', alarm);
    assert.ok(alarm.alarm && alarm.cargo === 0 && alarm.stage === 1 && alarm.axle > 0);
    assert.ok(await ev(() => game.actors.some((a) => a.tag === 'escort' && a.team === 'hostile')));
    const pursuit = await ev(() => {
      const w = game.wagon;
      let road = nearestConvoyRoad(game),
        guarded = 0,
        layBy;
      // On a broken leg, even a rested hero cannot outrun six metres per second.
      // Choose a clear shoulder and watch one circuit if the wagon has already pulled away.
      function interceptPoint() {
        const start = nearestConvoyRoad(game);
        for (const ahead of [9, 14, 4, -6, 20]) {
          const p = convoyRoad(start + ahead);
          for (const side of [-1.83, 1.83]) {
            const point = { x: p.x + side * Math.cos(p.angle), z: p.z - side * Math.sin(p.angle) };
            if (
              world.free(point.x, point.z, bodyRadius(game)) &&
              !game.actors.some((a) => a.hp > 0 && distance(a, point) < 2.8)
            )
              return point;
          }
        }
        return convoyRoad(start + 9);
      }
      for (let i = 0; i < 2450 && game.health > 0 && !$('dialog').open; i++) {
        const rear = convoyPlace(w, 0, -3.1),
          local = convoyLocal(w, game.x, game.z);
        const cargoInReach = local.z < -0.98 && Math.abs(local.x) < 2.85 && distance(game, w) < 4.05;
        if (guarded && w.convoy.elapsed > 2.6 && cargoInReach && interactable()?.a === w)
          return { caught: true, guarded, speed: w.convoy.speed, elapsed: i * 0.04, shoulder: !!layBy };
        if (!layBy && (game.leg === 'lost' || (i > 400 && distance(game, w) > 28)))
          layBy = interceptPoint();
        // Follow the ring road through its bends. Close on the tailboard from behind.
        if (i % 6 === 0) {
          let nearest = road,
            gap = Infinity;
          for (let s = road - 2; s <= road + 5; s += 0.3) {
            const d = distance(game, convoyRoad(s));
            if (d < gap) {
              nearest = s;
              gap = d;
            }
          }
          road = nearest;
        }
        const arrow = convoyThreat();
        if (arrow) {
          guardAgainst({ x: arrow.startX, z: arrow.startZ });
          guarded++;
        } else if (layBy) {
          if (distance(game, layBy) > 0.19) {
            face(layBy);
            keys.add('KeyW');
          } else face(w);
        } else {
          face(distance(game, rear) < 7 ? rear : convoyRoad(road + 3.8));
          keys.add('KeyW');
          if (game.stamina > 26) keys.add('ShiftLeft');
        }
        if ((game.bleed || game.health < 48) && game.bandages) key('KeyH');
        tick(1);
        keys.clear();
      }
      return {
        caught: false,
        guarded,
        hero: [game.x, game.z, game.health, game.leg],
        wagon: [w.x, w.z, w.convoy.speed],
        road,
        layBy,
        hits: game.hits,
        arms: [game.arm, game.eye],
        modal: $('dialog-title').textContent,
      };
    });
    assert.ok(pursuit.caught && pursuit.speed > 4 && pursuit.guarded > 0, JSON.stringify(pursuit));
    console.log('PASS caught the moving rear under fire', pursuit);
    await press('e');
    assert.equal(await ev(() => game.stage), 2);
    // Take the moving load while still beside the team, then turn and fight the pursuers.
    // The guards remain hostile after the bale has been cut from the cart.
    await ev(() => battle('escort'));
    assert.ok(await ev(() => game.actors.filter((a) => a.tag === 'escort').every((a) => a.hp <= 0)));
    console.log('PASS guarded cargo claimed and escort defeated', await convoyStatus());

    await ev(() => {
      window.forestShop = () => game.actors.find((a) => a.tag === 'shop' && a.x < 0 && a.z > 0);
      return walkTo(forestShop, 2.5);
    });
    await press('e');
    assert.equal(await ev(() => game.stage), 3);
    const money = await ev(() => game.coins);
    await page.click('[data-buy="0"]');
    assert.equal(await ev(() => game.coins), money - 6);
    // Spend the wages from the actual cargo delivery on any injuries sustained in the raid.
    for (const id of [6, 3, 4]) {
      const part = page.locator('[data-buy="' + id + '"]');
      if (await part.isEnabled()) await part.click();
    }
    await page.click('#close');
    await ev(() => {
      world.lod(game.x, game.z);
      world.display(game, 1, 0, 0, null);
    });
    assert.ok(
      await ev(() => {
        const c = game.actors.find((a) => a.tag === 'first');
        return (
          world.actors.get(c.id).userData.state === 'death' &&
          world.trees.some((t) => t.near) &&
          world.trees.some((t) => !t.near)
        );
      }),
    );
    await press('k');
    const saved = await ev(() => JSON.parse(localStorage.getItem(saveKey())));
    await page.reload();
    await install();
    await page.click('#resume');
    await page.waitForFunction(() => active && Boolean(game), null, { polling: 50 });
    assert.equal(await ev(() => game.coins), saved.coins);
    assert.equal(await ev(() => game.robbed), 1);
    console.log(
      'PASS forest defense, moving caravan, escorts, plunder, delivery, shop, 3D bodies, LOD, reload',
    );
    const leave = async () => {
      await press('Escape');
      if (!(await page.locator('#leave').isVisible())) await press('Escape');
      await page.click('#leave');
      await page.click('#no-save');
    };
    await ev(() => {
      tick(2);
      save();
    });
    starts.push(await ev(() => Object.fromEntries(Object.entries(localStorage))));
    await leave();
    await page.click('.faction:nth-child(2)');
    await page.click('#begin');
    await page.waitForFunction(() => active && Boolean(game), null, { polling: 50 });
    assert.ok(await ev(() => walkTo(() => goal().target)));
    await press('e');
    assert.equal(await ev(() => game.stage), 1);
    await page.click('#close');
    await ev(() => battle('spy'));
    assert.equal(await ev(() => game.stage), 2);
    await travel(3);
    await ev(() => battle('garrison'));
    assert.equal(await ev(() => game.stage), 3);
    await travel(1);
    await ev(() => walkTo(() => goal().target));
    await press('e');
    assert.equal(await ev(() => game.stage), 4);
    await page.click('#close');
    console.log('PASS guard accepts orders, defense, raid, report, travel');
    await ev(() => {
      tick(2);
      save();
    });
    starts.push(await ev(() => Object.fromEntries(Object.entries(localStorage))));
    await leave();
    await page.click('.faction:nth-child(3)');
    await page.click('#begin');
    await page.waitForFunction(() => active && Boolean(game), null, { polling: 50 });
    await press('q');
    await page.click('#hold');
    const before = await ev(() => game.actors.filter((a) => a.team === 'friend').map((a) => [a.x, a.z]));
    await ev(() => tick(1));
    assert.deepEqual(
      await ev(() => game.actors.filter((a) => a.team === 'friend').map((a) => [a.x, a.z])),
      before,
    );
    await press('q');
    await page.click('#palace');
    assert.equal(await ev(() => game.raid), 1);
    await ev(() => battle('intruder'));
    await ev(() => tick(350));
    assert.ok(await ev(() => game.actors.some((a) => a.team === 'friend' && a.z < 30)));
    await travel(1);
    await ev(() => battle('raid'));
    await ev(() => tick(6));
    assert.equal(await ev(() => game.stage), 1);
    await travel(0);
    console.log('PASS dark lord holds position, dispatches troops, invader, palace raid, all four regions');

    await ev(() => {
      tick(2);
      save();
    });
    starts.push(await ev(() => Object.fromEntries(Object.entries(localStorage))));
    async function restore(slot, side) {
      await page.reload();
      await install();
      await ev((data) => {
        localStorage.clear();
        Object.entries(data).forEach(([k, v]) => localStorage.setItem(k, v));
        refreshResume();
      }, slot);
      await page.locator('.faction').nth(side).click();
      await page.click('#resume');
      await page.waitForFunction(() => active && Boolean(game), null, { polling: 50 });
    }
    const visit = async () => {
      assert.ok(await ev(() => walkTo(() => goal().target, 2.4)), await ev(() => goal().text));
      await press('e');
    };
    for (let side = 0; side < 3; side++) {
      await restore(starts[side], side);
      await ev(() => tick(2));
      assert.equal(await ev(() => game.story.phase), 'miller');
      await travel(0);
      await visit();
      await page.click('#reply0');
      // Niv's testimony costs an actual bandage. The mill merchant shares Elda's yard and
      // will trade once the initial conversation is over. Refit with earned wages before the road.
      if (
        await ev(
          () =>
            game.bandages < 5 ||
            game.health < maxHealth() * 0.8 ||
            game.leg === 'lost' ||
            game.arm === 'lost',
        )
      ) {
        assert.ok(
          await ev(() =>
            walkTo(() => game.actors.find((a) => a.tag === 'shop' && a.x < 0 && a.z < 0), 2.2),
          ),
        );
        await press('e');
        const bandage = page.locator('[data-buy="0"]');
        while ((await ev(() => game.bandages < 5)) && (await bandage.isEnabled())) await bandage.click();
        for (const id of [6, 3, 1, 4]) {
          const treatment = page.locator('[data-buy="' + id + '"]');
          if (await treatment.isEnabled()) await treatment.click();
        }
        await page.click('#close');
      }
      await visit();
      await page.click('#reply0');
      assert.ok(await ev(() => walkTo(() => places.rider, 2.6)));
      await press('e');
      await page.click('#reply0');
      assert.ok(await ev(() => game.story.aid));
      await visit();
      await page.click('#reply0');
      assert.equal(await ev(() => game.story.phase), 'choice');
      await travel(0);
      assert.ok(await ev(() => walkTo(() => goal().target, 2.4)));
      await press('k');
      const slot = await ev(() => Object.fromEntries(Object.entries(localStorage)));
      for (const [idx, branch] of ['bread', 'law', 'iron'].entries()) {
        if (idx) await restore(slot, side);
        await press('e');
        await page.click('#reply' + idx);
        assert.equal(await ev(() => game.story.branch), branch);
        if (branch === 'bread') {
          const ret = await ev(() => {
            for (let i = 0; i < 7500 && game.story.phase === 'escort'; i++) {
              if (game.actors.some((a) => a.tag === 'ambush' && a.hp > 0)) {
                battle('ambush');
                continue;
              }
              const shoulder = { x: game.wagon.x - 2.1, z: game.wagon.z - 2.8 };
              if (distance(game, shoulder) > 2.3) {
                face(shoulder);
                keys.add('KeyW');
                if (i % 55 > 40) keys.add('KeyA');
              }
              if (game.health < 53 && game.bandages) key('KeyH');
              tick(1);
              keys.clear();
              if (game.health <= 0) break;
            }
            return [game.story.phase, game.story.wave, game.wagon.z, game.health];
          });
          assert.equal(ret[0], 'return', String(ret));
          assert.equal(ret[1], 2);
        } else if (branch === 'law') {
          await visit();
          assert.ok(await ev(() => game.story.arrested));
          await travel(1);
        } else {
          await travel(1);
          await ev(() => battle('vault'));
          await visit();
          await travel(3);
        }
        await visit();
        assert.equal(await ev(() => game.story.phase), 'done');
        assert.ok((await page.locator('#dialog-kicker').innerText()).toLowerCase().includes('эпилог'));
        await page.click('#reply0');
        await press('k');
        console.log('PASS ending', side, branch);
      }
    }
    // Give the expedition enough gold to test every treatment at the same merchant.
    await ev(() => {
      if ($('dialog').open) closeModal();
      game.hits = 3;
      game.health = 100;
      game.bleed = 0;
      game.arm = game.eye = game.leg = 'whole';
      game.coins = 240;
      game.bandages = 3;
      game.air = game.vy = 0;
      game.actors = game.actors.filter((a) => a.team !== 'hostile');
      const m = game.actors.find((a) => a.tag === 'shop' && a.x < 0 && a.z < 0);
      game.x = m.x + 0.85;
      game.z = m.z;
      game.yaw = -Math.PI / 2;
      window.injure = () => {
        game.hits = 3;
        const rand = Math.random;
        Math.random = () => 0;
        try {
          hitPlayer(4);
        } finally {
          Math.random = rand;
        }
        drawHud();
      };
    });
    await ev(() => injure());
    assert.equal(await ev(() => game.arm), 'lost');
    const bleedingStart = await ev(() => game.health);
    await ev(() => tick(20));
    assert.ok((await ev(() => game.health)) < bleedingStart);
    await press('h');
    assert.equal(await ev(() => game.bleed), 0);
    const buy = async (id) => {
      await press('e');
      await page.click('[data-buy="' + id + '"]');
      await page.click('#close');
    };
    await buy(3);
    assert.equal(await ev(() => game.arm), 'prosthetic');
    await ev(() => injure());
    assert.ok(await page.locator('#blind').isVisible());
    await buy(4);
    assert.equal(await ev(() => game.eye), 'prosthetic');
    await ev(() => injure());
    assert.equal(await ev(() => game.leg), 'lost');
    await press('Space');
    assert.equal(await ev(() => game.vy), 0);
    await buy(5);
    assert.equal(await ev(() => game.leg), 'chair');
    await buy(6);
    assert.equal(await ev(() => game.leg), 'prosthetic');
    await press('Space');
    assert.ok((await ev(() => game.vy)) > 0);
    await ev(() => {
      game.health = 1;
      game.bleed = 1.65;
      tick(40);
    });
    assert.equal(await page.locator('#dialog-title').innerText(), 'Герой пал');
    await page.click('#restart');
    assert.equal(await ev(() => game.health), 100);
    console.log('PASS bleeding, bandages, three injuries, prostheses, wheelchair, jump and death/restart.');
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
