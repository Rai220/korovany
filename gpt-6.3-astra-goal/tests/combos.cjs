// Exercise the input queue, timings, reach, defence and posture in the
// campaign combat system independently of the three dedicated duels.
const { testPage } = require('./browser.cjs');
testPage(async ({ page, start, assert }) => {
  await start(3);
  await page.keyboard.press('t');
  const report = await page.evaluate(() => {
    if (ui.audio.on) ui.audio.toggle();
    const g = game,
      p = g.p,
      d = g.duel;
    g.s.nextEvent = 1e5;
    g.opening?.stop(g);
    const tick = (n = 1) => {
      for (let i = 0; i < n; i++) {
        clock += 1 / 60;
        g.tick(1 / 60);
      }
    };
    const check = (v, reason) => {
      if (!v) throw Error(reason);
    };
    const tap = (k) => {
      ui.press(k);
      delete ui.keys[k];
    };
    const foe = g.spawn({ x: 0, z: 61.21 }, 2, 'raider');
    const reset = () => {
      ui.keys = {};
      g.attackTime = g.slow = g.hitPause = g.immune = g.dodge = g.cool = g.sliding = 0;
      g.s.yaw = PI;
      g.guard = false;
      g.lockedEnemy = foe;
      Object.assign(p, {
        x: 0,
        z: 63,
        yaw: PI,
        lift: 0,
        vy: 0,
        stam: 100,
        health: 110,
        hits: 0,
        range: false,
        resonance: 0,
      });
      Object.assign(foe, {
        x: 0,
        z: 61.21,
        yaw: 0,
        delay: 0,
        cool: 30,
        stun: 22,
        hp: 1000,
        maxHp: 1000,
        line: null,
        dead: 0,
        intent: null,
        bounce: 0,
        rebound: 0,
        open: 0,
        shove: 0,
        parried: 0,
        cover: 0,
        breakage: 0,
        pressure: 0,
        spent: false,
      });
      d.clear();
      g.flurryEnd = 0;
      tick(41);
      check(d.draw === 1, 'target lock failed to draw');
    };
    const input = (k) => {
      if (k === 'H') ui.keys.ShiftLeft = true;
      tap('KeyJ');
      delete ui.keys.ShiftLeft;
    };
    const combo = (k) => {
      reset();
      input(k[0]);
      let count = 1,
        maxTrace = 0,
        hits = 0,
        last = 0;
      const seq = [];
      for (let i = 0; i < 224; i++) {
        const hp = foe.hp;
        tick();
        if (d.action && last !== d.sequence) {
          seq.push(d.move);
          last = d.sequence;
        }
        if (foe.hp < hp) hits++;
        maxTrace = max(maxTrace, d.fx.main.list.length);
        if (count < k.length && d.action && !d.buffer && d.t > 0.583) input(k[count++]);
        if (!d.action && !d.buffer && count === k.length) break;
      }
      check(maxTrace > 3 && hits >= seq.length, 'missed input ' + k + ' ' + hits);
      return { seq, hits, maxTrace, damage: 1000 - foe.hp };
    };
    const chains = Object.fromEntries(['LLL', 'LH', 'LLH', 'HL'].map((k) => [k, combo(k)]));
    reset();
    foe.stun = 0;
    foe.cover = 1.08;
    input('L');
    tick(24);
    const glancing = 1000 - foe.hp;
    reset();
    foe.stun = 0;
    foe.cover = 1.08;
    input('H');
    tick(37);
    const impact = 1000 - foe.hp;
    reset();
    foe.z = 56;
    input('L');
    tick(52);
    check(foe.hp === 1000, 'out of reach');
    reset();
    foe.z = 64.37;
    g.lockedEnemy = null;
    d.keep = 5;
    // Turning to a primary target is legal. An additional foe behind the
    // actor must not take damage from a short forward cut.
    const front = g.spawn({ x: 0, z: 61.44 }, 2, 'ambush');
    front.stun = 66;
    g.lockedEnemy = front;
    input('L');
    tick(39);
    check(foe.hp === 1000 && front.hp < front.maxHp, 'behind');
    front.dead = 96;
    front.hp = 0;
    tick();
    const exercise = (move, response) => {
      reset();
      foe.stun = 0;
      foe.cool = 0;
      const old = { ...d.events };
      beginIntent(g, foe, p, move);
      if (response === 'block' || response === 'behind') ui.press('KeyF');
      while (foe.delay > 0.135) tick();
      check(foe.cue > 0, 'missing contact cue');
      if (response === 'parry') tap('KeyF');
      if (response === 'dodge') {
        ui.keys.KeyA = true;
        tap('KeyX');
        delete ui.keys.KeyA;
      }
      if (response === 'behind') {
        p.yaw = 0;
        g.s.yaw = 0;
        g.lockedEnemy = null;
      }
      tick(23);
      ui.keys = {};
      const value = {
        loss: 110 - p.health,
        damage: 1000 - foe.hp,
        stamina: Math.round(p.stam),
        counter: d.counter > 0,
        parries: d.events.parries - old.parries,
        blocks: d.events.blocks - old.blocks,
        evade: d.events.evades - old.evades,
        step: !!g.quick,
        roll: !!g.combatRoll && rizzi.motion.state === 'roll' && d.events.rolls > old.rolls,
      };
      if (value.counter) {
        tap('KeyJ');
        for (let j = 0; j < 81 && d.events.ripostes === old.ripostes; j++) tick();
        value.answer = d.events.ripostes > old.ripostes;
        tick(29);
        value.after = 1000 - foe.hp;
      }
      return value;
    };
    const guard = exercise('slash', 'block'),
      parry = exercise('slash', 'parry'),
      broken = exercise('weight', 'parry'),
      evade = exercise('wheel', 'dodge'),
      back = exercise('slash', 'behind');
    reset();
    foe.hp = foe.maxHp = 579;
    breakGuard(g, foe, resolveLimit(foe));
    tick(2);
    check(g.prompt?.kind === 'execute', 'no finish');
    const count = d.events.finish;
    const start = foe.hp;
    for (let i = 0; i < 151; i++) {
      if (i % 3 === 0) tap('KeyE');
      tick();
    }
    check(
      d.events.finish === count + 1 && foe.spent && !foe.open && g.prompt?.kind !== 'execute',
      'repeat finisher'
    );
    const finish = start - foe.hp;
    // A partly damaged enemy retains the same fraction of its reserve
    // when an old save is loaded in a room, including other room rosters.
    const old = {
      entities: [{ hp: 27, maxHp: 54, type: 'ambush' }],
      room: { exterior: [{ hp: 39, maxHp: 78, type: 'garrison' }] },
      halls: {
        roots: {
          guests: [
            { hp: 0, maxHp: 72, dead: 1 },
            { hp: 167, maxHp: 334, boss: true, species: 1 },
          ],
        },
      },
    };
    refreshRoster(old);
    const snap = JSON.stringify(old);
    refreshRoster(old);
    check(JSON.stringify(old) === snap, 'migration ran twice');
    for (const n of [old.entities[0], old.room.exterior[0], old.halls.roots.guests[1]])
      check(
        n.hp > 0.4 * rosterHP(n) && abs(n.hp / n.maxHp - 0.5) < 0.01 && n.maxHp === rosterHP(n),
        'health migration'
      );
    check(old.halls.roots.guests[0].hp === 0, 'revived by migration');
    ui.screen = 'inspect';
    return { chains, glancing, impact, guard, parry, broken, evade, back, finish };
  });
  console.log('Damage, posture, buffers and defensive windows', JSON.stringify(report));
  const { chains, glancing, impact, guard, parry, broken, evade, back, finish } = report;
  assert.deepEqual(chains.LLL.seq, ['dawn', 'return', 'cross']);
  assert.equal(chains.LLL.hits, 4);
  assert.deepEqual(chains.LH.seq, ['dawn', 'sweep']);
  assert.deepEqual(chains.LLH.seq, ['dawn', 'return', 'divide']);
  assert.equal(chains.LLH.hits, 4);
  assert.deepEqual(chains.HL.seq, ['cleave', 'needle']);
  assert.ok(glancing < 7 && impact > 28);
  assert.ok(guard.loss === 0 && guard.blocks === 1 && guard.stamina < 94 && !guard.counter);
  assert.ok(parry.parries === 1 && parry.loss === 0 && parry.counter && parry.answer && parry.after >= 74);
  assert.ok(
    evade.evade === 1 &&
      evade.loss === 0 &&
      evade.counter &&
      evade.roll &&
      !evade.step &&
      evade.answer &&
      evade.after >= 60
  );
  assert.ok(broken.loss > 17 && !broken.counter && broken.parries === 0);
  assert.ok(back.loss > 0 && !back.counter);
  assert.ok(finish > 148 && finish < 222);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
