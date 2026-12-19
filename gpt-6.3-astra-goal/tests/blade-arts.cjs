// Exercise a real journey save and isolated trial. Except for arranging
// positions and an enemy's wind-up, inputs go through the game controls.
const { testPage } = require('./browser.cjs');
testPage(async ({ page, shot, assert }) => {
  await page.click('#trials');
  await page.click('[data-action=bout-0]');
  await page.waitForFunction(() => game?.trial && game.duel.draw === 1);
  await page.keyboard.down('f');
  await page.keyboard.press('j');
  await page.keyboard.up('f');
  await page.waitForFunction(() => game.duel.events.arts === 1);
  assert.equal(await page.evaluate(() => game.duel.move), 'chisel');
  const campaign = await page.evaluate(() => {
    if (ui.audio.on) ui.audio.toggle();
    ui.start(2);
    const check = (v, text) => {
      if (!v) throw Error(text);
    };
    const g = game,
      p = g.p,
      d = g.duel;
    g.opening?.stop(g);
    g.s.raid = g.s.nextEvent = g.tales.nestTimer = 1e5;
    const foe = g.spawn({ x: 0, z: 61.06 }, 1, 'garrison');
    const tick = (n = 1) => {
      for (let i = 0; i < n; i++) {
        clock += 1 / 60;
        g.tick(1 / 60);
      }
    };
    const reset = () => {
      d.clear();
      ui.keys = {};
      Object.assign(p, { x: 0, z: 63, lift: 0, yaw: PI, vy: 0, range: false, stam: 100, health: 110 });
      Object.assign(foe, {
        x: 0,
        z: 61.06,
        yaw: 0,
        stun: 0,
        cover: 0,
        parried: 0,
        fight: 1,
        delay: 0,
        bounce: 0,
        breakage: 0,
        open: 0,
        hp: 600,
        maxHp: 600,
        cool: 10,
      });
      g.lockedEnemy = foe;
      g.s.yaw = PI;
      g.immune = 0;
      d.draw = 1;
      d.keep = 10;
      g.place(1 / 60);
    };
    const press = (...keys) => {
      for (const k of keys) ui.press(k);
      ui.keys = {};
    };
    reset();
    check(d.arts.record.points === 0, 'campaign should start with one unlocked form');
    press('KeyA', 'KeyF', 'KeyJ');
    check(!d.buffer, 'locked art queued');
    reset();
    beginIntent(g, foe, p, 'slash');
    press('KeyF', 'KeyJ');
    tick(34);
    check(!foe.intent && d.events.interrupts === 1 && d.arts.record.points === 1, 'first interrupt');
    const sheet = bladeJournal(g);
    check(sheet.includes('1 из 3') && sheet.includes('Серп'), 'missing first lesson');
    press('KeyD', 'KeyJ');
    tick(30);
    check(d.arts.next?.move === 'fang', 'missed campaign followup');
    press('KeyW', 'KeyJ');
    tick(52);
    check(d.arts.record.links === 1, 'campaign link not registered');
    const before = d.arts.record.points;
    for (let point = before + 1; point <= 6; point++) {
      reset();
      beginIntent(g, foe, p, 'slash');
      tick(32);
      press('KeyF');
      tick(28);
      check(
        d.arts.record.points === point,
        'merit from parry ' + point + ' ' + JSON.stringify(d.arts.record)
      );
    }
    check(d.arts.record.sparks === 3 && d.events.parries === 6 - before, 'bad sparks');
    reset();
    g.damage(p, 6, false, foe, 'red');
    check(d.arts.record.sparks === 2, 'unanswered hit must cost one spark');
    check(g.save(), 'manual save');
    const saved = roleSave(g.role);
    check(
      saved.bladeArts.points === 6 && saved.bladeArts.sparks === 2 && saved.bladeArts.links === 1,
      'art not saved'
    );
    const role = g.role;
    ui.start(role, saved);
    check(
      game.duel.arts.record.points === 6 &&
        game.duel.arts.record.sparks === 2 &&
        game.duel.arts.record.links === 1 &&
        !game.duel.arts.next,
      'failed to resume'
    );
    const prior = roleSave(role);
    delete prior.bladeArts;
    ui.start(role, prior);
    check(!game.duel.arts.record.points, 'old save failed');
    ui.screen = 'inspect';
    return {
      points: saved.bladeArts.points,
      sparks: saved.bladeArts.sparks,
      migrated: game.duel.arts.record.points,
    };
  });
  console.log('Campaign learning and migration', campaign);
  await page.evaluate(() => {
    const saved = JSON.stringify(loadSave());
    ui.start(3, trialState(0));
    const g = game,
      n = g.trial.rival,
      p = g.p,
      stats = { peak: 0, grip: 0, tip: 99, camera: 0 };
    let d = g.duel,
      hz = 60;
    const check = (v, text) => {
      if (!v)
        throw Error(
          text +
            ' ' +
            JSON.stringify({
              t: g.s.time,
              key: d.move,
              action: d.action?.label,
              d: d.t,
              hp: n.hp,
              energy: p.stam,
              marks: d.arts.record,
              slot: d.buffer?.move,
              next: d.arts.next?.move,
            })
        );
    };
    const tick = (count = 1) => {
      for (let i = 0; i < count; i++) {
        const q = camera.quaternion.clone();
        clock += 1 / hz;
        g.tick(1 / hz);
        if (!d.action?.art) continue;
        const tip = rizzi.blade.localToWorld(vec(0, 0, edgeLength));
        const grip = rizzi.blade.localToWorld(vec());
        const hand = rizzi.avatar.bone('rightHand').localToWorld(vec(0.058, -0.019, -0.004));
        stats.grip = max(stats.grip, grip.distanceTo(hand));
        stats.tip = min(stats.tip, tip.y - surface(tip.x, tip.z));
        stats.peak = max(stats.peak, d.fx.batch.quads);
        stats.camera = max(stats.camera, ((q.angleTo(camera.quaternion) * 180) / PI) * hz);
      }
    };
    const wait = (fn, reason, time = 2.1) => {
      for (let i = 0; i < time * hz && !fn(); i++) tick();
      check(fn(), reason);
    };
    const reset = (rate = 60) => {
      hz = rate;
      g.trial.again(g);
      d = g.duel;
      g.trial.salute = 0;
      n.cool = 20;
      n.fight = 5;
      const c = world.court;
      Object.assign(p, { x: c.x, z: c.z, yaw: 0, stam: 100, range: false, lift: 0, vy: 0 });
      Object.assign(n, { x: p.x, z: p.z + 1.94, yaw: PI, cover: 0, stun: 0, open: 0, delay: 0 });
      g.s.yaw = 0;
      g.s.pitch = 0.058;
      g.lockedEnemy = n;
      d.draw = 1;
      d.keep = 10;
      ui.screen = '';
      ui.keys = {};
      ui.axis = { x: 0, y: 0 };
      g.place(0);
      g.updateCamera(0);
      tick(2);
    };
    const press = (...keys) => {
      for (const key of keys) ui.press(key);
      ui.keys = {};
    };
    const art = (...keys) => press(...keys, 'KeyF', 'KeyJ');
    const freeze = () => {
      ui.draw();
      drawScene();
      ui.screen = 'inspect';
      check(renderer.getContext().getError() === 0, 'WebGL error');
    };
    const chain = (rate, side) => {
      reset(rate);
      beginIntent(g, n, p, 'slash');
      art();
      wait(() => d.arts.next?.move === 'sickle', 'no interrupt');
      check(!n.delay && !n.intent && n.stun > 0 && d.events.interrupts === 1, 'enemy kept swinging');
      const x = p.x;
      press(side, 'KeyJ');
      wait(() => d.arts.next?.move === 'fang', 'flank not linked');
      const shift = (p.x - x) * (side === 'KeyA' ? 1 : -1);
      check(shift > 0.59 && shift < 1.2, 'wrong side or collision ' + shift);
      press('KeyW', 'KeyJ');
      wait(() => d.move === 'fang' && d.hitIndex === 1, 'no fang');
      check(d.events.arts === 3 && n.hp < n.maxHp - 78 && d.arts.record.links === 1, 'no chained damage');
      return [rate, side, +shift.toFixed(3), n.maxHp - n.hp];
    };
    window.schoolTest = {
      stats,
      freeze,
      reset,
      wait,
      tick,
      art,
      press,
      chain,
      limits() {
        reset();
        const mount = g.s.mounted;
        const count = g.s.herds.length;
        try {
          ui.keys.KeyF = true;
          g.s.herds.push({});
          g.s.mounted = count;
          check(g.mount && !d.arts.request(true), 'mounted art');
          g.s.mounted = mount;
          p.swimming = true;
          check(!d.arts.request(true), 'swimming art');
          p.swimming = false;
          p.lift = 1;
          check(!d.arts.request(false), 'airborne art');
        } finally {
          ui.keys = {};
          g.s.mounted = mount;
          g.s.herds.length = count;
          p.swimming = false;
          p.lift = 0;
        }
        p.stam = 4;
        art();
        check(!d.buffer, 'exhausted attack');
        reset();
        n.cover = 2;
        const move = world.move;
        try {
          world.move = function (q, dx, dz, ...rest) {
            return move.call(this, q, q === p ? 0 : dx, dz, ...rest);
          };
          art('KeyA');
          tick(28);
          check(n.cover > 0 && n.maxHp - n.hp < 8 && !d.arts.next, 'sidestep through obstacle');
        } finally {
          world.move = move;
        }
        reset();
        art('ShiftLeft');
        tick(8);
        g.damage(p, 9, false, n, 'red');
        tick(52);
        check(!d.arts.wave && d.arts.record.sparks === 2, 'interrupted cast spent wave cost');
      },
      counters() {
        const styles = [];
        for (const [style, expected] of [
          [3, 'dragnet'],
          [2, 'rend'],
        ]) {
          reset();
          n.challenger = { ...n.challenger, style };
          art();
          tick(42);
          art();
          wait(() => n.intent === expected, 'wrong enemy read');
          const start = n.x;
          wait(() => n.delay < 0.16, 'missed counter window');
          const delta = abs(n.x - start);
          if (style === 3) {
            check(delta > 0.484 && n.line?.[0] === 'reply', 'failed flanking second attack');
            press('KeyF');
            tick(18);
            check(d.events.parries === 1, 'failed first parry');
          } else {
            check(n.bypass, 'expected red counter');
            press('KeyX');
            tick(12);
            check(g.combatRoll && p.health === p.maxHp, 'failed red counter roll');
          }
          styles.push([expected, +delta.toFixed(3)]);
        }
        return styles;
      },
      pad() {
        reset();
        const pad = new Controller();
        const state = {
          connected: true,
          mapping: 'standard',
          axes: [-0.82, 0, 0, 0],
          buttons: Array.from({ length: 16 }, (_, i) => ({
            pressed: i === 2 || i === 6,
            value: i === 2 || i === 6 ? 1 : 0,
          })),
        };
        pad.update(state, 1 / 60);
        tick();
        check(d.move === 'sickleLeft', 'simultaneous LT + X + stick');
        pad.update(null, 1 / 60);
        reset();
        for (const key of [2, 6, 7]) state.buttons[key] = { pressed: true, value: 1 };
        state.axes[0] = 0;
        pad.update(state, 1 / 60);
        tick();
        check(d.move === 'knell', 'simultaneous LT + RT + X');
        pad.update(null, 1 / 60);
      },
      red() {
        reset();
        beginIntent(g, n, p, 'weight');
        art();
        tick(23);
        check(n.intent === 'weight' && n.delay > 0 && !n.stun, 'red attack interrupted');
        reset();
        beginIntent(g, n, p, 'rend');
        art('ShiftLeft');
        wait(() => d.arts.wave?.hits.has(n), 'red target missed by wave');
        check(n.intent === 'rend' && n.delay > 0 && !n.stun, 'wave cancelled red counter');
      },
      counter() {
        reset();
        art();
        tick(43);
        check(d.arts.readBy(n) === 'chisel', 'attack unseen');
        press('KeyJ');
        tick(42);
        check(!d.arts.readBy(n), 'ordinary strike did not reset counter');
        reset();
        art();
        tick(43);
        const hp = n.hp;
        art();
        wait(() => n.intent === 'rebuke', 'no enemy response');
        check(n.hp === hp && d.events.rebukes === 1, 'read move dealt damage');
        wait(() => n.delay < 0.147, 'rebuke not aimed');
        press('KeyF');
        tick(22);
        check(d.events.parries === 1 && p.health === p.maxHp, 'rebuke cannot be parried');
      },
      flank() {
        reset();
        n.cover = 2;
        art();
        tick(25);
        const blocked = n.maxHp - n.hp;
        reset();
        n.cover = 2;
        art('KeyD');
        tick(32);
        check(n.cover === 0 && n.maxHp - n.hp > blocked + 20, 'failed guard bypass');
      },
      mirror() {
        reset();
        n.z = p.z + 6.65;
        n.aimAngle = PI;
        looseArrow(g, n, p);
        art('KeyS');
        wait(() => d.arts.returned.length > 0, 'arrow not reflected');
        check(!g.shots.length && d.events.reflections === 1, 'arrow still in air');
        freeze();
      },
      returned() {
        ui.screen = '';
        wait(() => !d.arts.returned.length, 'return bolt leaked');
        check(n.hp === n.maxHp - 51 && p.health === p.maxHp, 'wrong arrow victim');
      },
      reflect() {
        reset();
        n.z = p.z + 5.63;
        const foe = g.spawn({ x: p.x + 2.47, z: n.z }, 1, 'garrison');
        foe.cool = foe.stun = 20;
        castOrb(g, { ...n, species: 2, moves: 2 }, PI, p);
        const hp = foe.hp;
        check(!d.arts.incoming(), 'premature mirror prompt');
        wait(() => d.arts.incoming() > 0, 'incoming orb not seen');
        ui.draw();
        check($('guardCue').textContent.includes('Зеркало'), 'mirror key not visible');
        art('KeyS');
        wait(() => d.events.reflections === 1, 'fire not reflected');
        wait(() => d.events.refracts === 1, 'no second target');
        wait(() => !d.arts.returned.length, 'ricochet still active');
        check(
          n.hp === n.maxHp - 63 && foe.hp === hp - 63 && p.health === p.maxHp,
          'ricochet damage or friendly fire'
        );
        foe.hp = 0;
        foe.dead = 96;
        tick();
        reset();
        n.z = p.z - 3.94;
        n.aimAngle = 0;
        g.lockedEnemy = null;
        looseArrow(g, n, p);
        art('KeyS');
        tick(31);
        check(!d.events.reflections && p.health < p.maxHp, 'reflected from behind');
      },
      escape() {
        reset();
        n.z = p.z + 6.4;
        n.aimAngle = PI;
        looseArrow(g, n, p);
        art('KeyS');
        wait(() => d.arts.returned.length, 'missed return');
        n.x += 2.38;
        tick(45);
        check(n.hp === n.maxHp, 'bolt auto-followed moving target');
      },
      covers() {
        reset();
        const guard = g.spawn({ x: p.x + 3, z: p.z }, 1, 'garrison');
        const hidden = g.spawn({ x: p.x - 3, z: p.z }, 1, 'garrison');
        const friend = g.spawn({ x: p.x, z: p.z - 3 }, 1, 'warden');
        for (const q of [hidden, friend, guard]) q.cool = q.stun = 20;
        guard.ward = 2;
        const old = world.clear;
        try {
          world.clear = function (a, b, r) {
            return b !== hidden && old.call(this, a, b, r);
          };
          art('ShiftLeft');
          tick(114);
          check(guard.ward === 1 && guard.hp === guard.maxHp, 'wave removed too many seals');
          check(hidden.hp === hidden.maxHp && friend.hp === friend.maxHp, 'wave crossed cover or hit ally');
        } finally {
          world.clear = old;
        }
        for (const q of [hidden, friend, guard]) {
          q.hp = 0;
          q.dead = 96;
        }
        tick();
      },
      wave() {
        reset();
        n.z = p.z + 3.8;
        const hp = n.hp;
        art('ShiftLeft');
        wait(() => d.arts.wave?.radius > 1.8, 'wave not emitted');
        check(n.hp === hp && d.arts.record.sparks === 0, 'instant whole-area hit');
        freeze();
      },
      clear() {
        ui.screen = '';
        tick(93);
        check(n.maxHp - n.hp === 64 && !d.arts.wave && d.arts.record.waves === 1, 'wave hit twice');
        tick(92);
        check(!d.fx.batch.quads && !d.arts.bursts.length, 'effect leaked');
        art('ShiftLeft');
        check(!d.buffer, 'empty meter emitted a wave');
        reset();
        check(d.arts.record.sparks === 3 && !d.arts.wave && d.arts.record.waves === 0, 'rematch failed');
        check(saved === JSON.stringify(loadSave()), 'training modified journey');
      },
      windup() {
        reset();
        beginIntent(g, n, p, 'slash');
        art();
        tick(15);
        freeze();
      },
      side() {
        reset();
        n.cover = 2;
        art('KeyD');
        tick(24);
        freeze();
      },
    };
    ui.screen = 'inspect';
  });
  const call = (name, ...args) => page.evaluate(([name, args]) => schoolTest[name](...args), [name, args]);
  const chains = await page.evaluate(() => {
    const q = [];
    for (const hz of [30, 60, 120]) for (const side of ['KeyA', 'KeyD']) q.push(schoolTest.chain(hz, side));
    schoolTest.pad();
    schoolTest.red();
    schoolTest.limits();
    schoolTest.counters();
    schoolTest.reflect();
    schoolTest.escape();
    schoolTest.covers();
    schoolTest.counter();
    schoolTest.flank();
    ui.screen = 'inspect';
    return q;
  });
  console.log('Side cuts, handoffs and time steps', chains);
  for (const name of ['mirror', 'returned', 'windup', 'side', 'wave', 'clear']) {
    await call(name);
    if (!['returned', 'clear'].includes(name)) await shot('art-' + name);
  }
  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [844, 390],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(109);
    const panel = await page.evaluate(() => {
      schoolTest.reset();
      schoolTest.freeze();
      const rect = (id) => $(id).getBoundingClientRect();
      const a = rect('artCue'),
        b = rect('boutTime'),
        c = rect('cadence');
      const cover = a.x < b.right && a.right > b.x && a.y < b.bottom && a.bottom > b.y;
      return {
        name: $('artCue').textContent,
        online:
          a.width > 0 && a.left >= 0 && a.right <= innerWidth && !cover && c.height < 72 && c.y >= a.bottom,
      };
    });
    assert.ok(panel.online, JSON.stringify([width, panel]));
    await shot('art-hud-' + width);
  }
  const stats = await page.evaluate(() => schoolTest.stats);
  console.log('Grip, blade tip, FX and turn rate', stats);
  assert.ok(
    stats.grip < 0.03 && stats.tip > 0.018 && stats.peak > 36 && stats.camera < 245,
    JSON.stringify(stats)
  );
  const cd = await page.context().newCDPSession(page);
  await cd.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 3 });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => game.duel.arts.touch.matches);
  const positions = await page.evaluate(() => {
    schoolTest.reset();
    ui.draw();
    return ['KeyF', 'KeyJ'].map((key) => {
      const b = document.querySelector('[data-key="' + key + '"]').getBoundingClientRect();
      return { x: b.x + b.width * 0.5, y: b.y + b.height * 0.5, id: 0 };
    });
  });
  for (const point of positions) {
    await cd.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await cd.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  await page.waitForFunction(() => game.duel.events.arts === 1, null, { timeout: 2400 });
  assert.equal(await page.evaluate(() => game.duel.move), 'chisel');
  await shot('art-touch-390');
  await cd.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await cd.detach();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => {
    const s = loadSave();
    ui.start(s.hero.f, s);
  });
  await page.keyboard.press('Tab');
  await page.click('[data-action=page-7]', { timeout: 4500 });
  assert.equal(await page.locator('.bladeSchool .learned').count(), 4);
  assert.ok((await page.innerText('.bladeSchool')).includes('Преломление'));
  for (const [w, h] of [
    [1440, 900],
    [390, 844],
    [320, 568],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(140);
    const rendered = await page.locator('.bladeSchool').evaluate((n) => {
      const headers = [...n.querySelectorAll('header')].every((el) => {
        const box = el.getBoundingClientRect();
        const parent = el.parentNode.getBoundingClientRect();
        return (
          box.top >= parent.top &&
          box.bottom <= parent.bottom &&
          box.x >= parent.x &&
          box.right <= parent.right
        );
      });
      return n.scrollWidth <= n.clientWidth + 1 && headers;
    });
    assert.ok(rendered, 'journal overflow at ' + w);
    await shot('art-journal-' + w);
  }
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
