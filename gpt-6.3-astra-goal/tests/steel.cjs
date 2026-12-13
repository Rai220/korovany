// Follow the same object from the chest to the hand, through a buffered
// attack and back. Damage is sampled from the game, not inferred from an
// animation key. The target fixture has no AI during the measurement.
const { testPage } = require('./browser.cjs');
testPage(async ({ page, start, assert }) => {
  await start(3);
  await page.keyboard.press('t');
  const checks = await page.evaluate(() => {
    if (ui.audio.on) ui.audio.toggle();
    const g = game,
      p = g.p,
      h = rizzi,
      A = h.avatar,
      d = g.duel;
    g.opening?.stop(g);
    g.s.nextEvent = 1e4;
    const sword = h.blade;
    const assert = (ok, reason) => {
      if (!ok) throw Error(reason);
    };
    const poke = (key) => {
      ui.press(key);
      delete ui.keys[key];
    };
    const hz = 60;
    const next = () => {
      clock += 1 / hz;
      g.tick(1 / hz);
      assert(h.blade === sword && sword.visible && h.sheath.visible, 'detached prop');
      assert(h.blade.scale.distanceTo(vec(1, 1, 1)) < 0.000001, 'changing size');
    };
    const step = (n) => {
      for (let j = 0; j < n; j++) next();
    };
    Object.assign(p, { x: 0, z: 63, lift: 0, vy: 0, yaw: PI });
    g.s.yaw = PI;
    ui.keys = {};
    step(39);
    const position = (node, ...q) => node.localToWorld(vec(...q));
    const blade = (z = 0) => position(sword, 0, 0, z);
    const grip = () => position(A.bone('rightHand'), 0.058, -0.019, -0.004);
    const free = () => position(A.bone('leftHand'), -0.058, -0.019, -0.004);
    const docked = () =>
      blade().distanceTo(position(h.sheath, 0, 0, 0)) +
      blade(edgeLength).distanceTo(position(h.sheath, 0, 0, edgeLength));
    const ground = (q) => q.y - surface(q.x, q.z);
    assert(d.draw === 0 && docked() < 0.001, 'no scabbard');
    let handOff = 0,
      wrist = 0,
      fast = 0,
      twist = 0,
      taken = 0,
      maxGap = 0,
      clearance = 10;
    const stroke = (out) => {
      const start = g.s.time;
      let prev = blade(),
        q = sword.quaternion.clone(),
        before = d.draw;
      for (let j = 0; j < 75; j++) {
        next();
        const at = blade(),
          tip = blade(edgeLength);
        const speed = prev.distanceTo(at);
        fast = max(fast, speed);
        twist = max(twist, q.angleTo(sword.quaternion));
        q.copy(sword.quaternion);
        assert(out ? d.draw >= before : d.draw <= before, 'reversed draw');
        before = d.draw;
        if (d.draw > 0.288) {
          taken++;
          handOff = max(handOff, at.distanceTo(grip()));
        }
        if (d.draw < 0.2) assert(docked() < 0.001, 'leaves before grip');
        clearance = min(clearance, ground(tip), ground(at));
        maxGap = max(maxGap, at.distanceTo(position(h.sheath, 0, 0, 0)));
        prev = at;
        if (d.draw === (out ? 1 : 0)) return g.s.time - start;
      }
      throw Error('draw stalled');
    };
    poke('Digit1');
    const draw = stroke(true);
    step(10);
    poke('Digit1');
    const putBack = stroke(false);
    assert(docked() < 0.0001, 'sword not back');
    const foe = g.spawn({ x: 0, z: 61.22 }, 2, 'ambush');
    foe.stun = 19;
    foe.cool = 19;
    const health = foe.hp;
    const t = g.s.time;
    poke('KeyJ');
    let drawn, hit, slashStart;
    const schedule = [];
    for (let k = 0; k < 102; k++) {
      next();
      if (d.draw >= 0.99 && !drawn) drawn = g.s.time - t;
      if (d.action && !slashStart) slashStart = g.s.time - t;
      if (d.action) wrist = max(wrist, blade().distanceTo(grip()));
      if (foe.hp !== health && !hit) {
        hit = g.s.time - t;
        assert(d.draw > 0.999 && d.action === forms.dawn && d.hitIndex === 1, 'contact before release');
        assert(d.fx.main.list.length > 1 && d.fx.batch.quads > 8, 'missing moving trail or chips');
      }
      if (d.action) schedule.push(d.move);
    }
    assert(foe.hp > 0 && foe.hp < health, 'first contact must be survivable');
    poke('Digit1');
    step(49);
    assert(docked() < 0.0001, 'manual return failed');
    const left = foe.hp;
    poke('KeyJ');
    step(11);
    poke('Digit2');
    step(45);
    assert(
      !d.action && p.range && foe.hp === left && d.draw === 0 && h.bow.visible,
      'canceled attack applied'
    );
    // The bow has its own projectile and keeps the prop in its case.
    poke('KeyJ');
    step(21);
    assert(g.shots.length || foe.hp < left, 'no bow contact');
    assert(docked() < 0.001, 'bow detached sword');
    step(39);
    poke('Digit1');
    step(41);
    assert(!p.range && d.draw === 1 && !h.bow.visible, 'bow did not clear');
    ui.keys.ShiftLeft = true;
    poke('KeyJ');
    ui.keys = {};
    let second = 0,
      doubleGap = 0,
      sparks = 0,
      deep = 1;
    for (let j = 0; j < 78; j++) {
      next();
      if (d.action) {
        wrist = max(wrist, blade().distanceTo(grip()));
        if (d.pose[6] > 0.942) {
          second++;
          doubleGap = max(doubleGap, blade(-0.112).distanceTo(free()));
        }
        deep = min(deep, ground(blade(edgeLength)));
        sparks = max(sparks, d.fx.pieces.length);
      }
    }
    step(297);
    assert(!d.action && d.draw === 0 && docked() < 0.0001, 'automatic return failed');
    assert(
      !d.fx.pieces.length && !d.fx.glints.length && !d.fx.main.list.length && !d.fx.batch.root.visible,
      'effect leak'
    );
    ui.screen = 'inspect';
    return {
      draw,
      putBack,
      handOff,
      wrist,
      fast,
      twist,
      taken,
      maxGap,
      clearance,
      drawn,
      hit,
      slashStart,
      swings: new Set(schedule).size,
      second,
      doubleGap,
      deep,
      sparks,
    };
  });
  console.log('Physical carry and contact', JSON.stringify(checks));
  assert.ok(checks.draw > 0.54 && checks.draw < 0.629 && checks.putBack > 0.64 && checks.putBack < 0.716);
  assert.ok(
    checks.drawn > 0.54 && checks.slashStart >= checks.drawn - 0.002 && checks.hit > checks.slashStart + 0.177
  );
  assert.ok(checks.taken > 45 && checks.swings === 1 && checks.maxGap > 0.56);
  assert.ok(checks.handOff < 0.032 && checks.wrist < 0.032 && checks.fast < 0.174 && checks.twist < 0.69);
  assert.ok(checks.clearance > 0.03 && checks.deep > 0.021 && checks.sparks > 17);
  assert.ok(checks.second >= 6 && checks.doubleGap < 0.055);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
