// Run an actual enemy attack through the same code as keyboard / touch.
// The melee roll must keep the blade in the palm through the inversion.
const { testPage } = require('./browser.cjs');
testPage(async ({ page, assert, shot }) => {
  const result = await page.evaluate(() => {
    ui.audio.on = false;
    ui.start(3, trialState(2));
    const g = game,
      p = g.p,
      h = rizzi,
      n = g.trial.rival;
    const log = [];
    const tap = (k) => {
      ui.press(k);
      delete ui.keys[k];
    };
    for (const hz of [30, 60, 120]) {
      const tick = () => {
        clock += 1 / hz;
        g.tick(1 / hz);
      };
      const setup = () => {
        g.trial.again(g);
        g.trial.salute = 0;
        ui.keys = {};
        n.x = p.x + 1.683 * sin(p.yaw);
        n.z = p.z + 1.683 * cos(p.yaw);
        n.cool = 55;
        g.duel.keep = 10;
        g.duel.draw = 1;
        g.place(1 / hz);
      };
      setup();
      tap('KeyX');
      if (!g.quick || g.combatRoll) throw Error('missing quick step');
      const d = g.dodge;
      g.damage(p, 21, false, n, 'red');
      if (p.health !== 89 || g.quick || g.dodge) throw Error('short step avoided a red sweep');
      setup();
      ui.keys = { ShiftLeft: true, KeyA: true };
      tap('KeyX');
      if (g.quick || !g.combatRoll || g.dodge <= d) throw Error('manual roll');
      tick();
      setup();
      beginIntent(g, n, p, 'weight');
      while (n.delay > 0.186) tick();
      if ($('guardCue').hidden || !$('guardCue').textContent.includes('Перекат'))
        throw Error('missing red cue');
      tap('KeyF');
      while (n.delay > 0) tick();
      const blockLoss = 110 - p.health;
      setup();
      beginIntent(g, n, p, 'weight');
      while (n.delay > 0.186) tick();
      p.stam = 16;
      ui.draw();
      if (!$('guardCue').textContent.includes('Мало сил') || $('guardCue').querySelector('kbd'))
        throw Error('unavailable input offered');
      tap('KeyX');
      if (g.dodge || g.combatRoll || p.stam !== 16) throw Error('insufficient stamina');
      setup();
      beginIntent(g, n, p, 'weight');
      while (n.delay > 0.186) tick();
      const start = { x: p.x, z: p.z };
      ui.keys = { KeyA: true };
      tap('KeyX');
      ui.keys = {};
      const redRoll = !!g.combatRoll && !g.quick && g.duel.events.rolls === 1;
      let minY = 1e4,
        maxY = 0,
        grip = 0,
        draw = 1,
        tip = 99,
        weight = 0,
        streak = 0,
        before = g.s.time;
      while (g.dodge > 0 && g.s.time - before < 1.22) {
        tick();
        const bone = h.avatar.bone('rightHand');
        const y = h.root.worldToLocal(h.avatar.bone('head').getWorldPosition(vec())).y;
        const end = h.blade.localToWorld(vec(0, 0, edgeLength));
        const palm = bone.localToWorld(vec(0.058, -0.019, -0.004));
        const ctr = h.blade.getWorldPosition(vec());
        grip = max(grip, ctr.distanceTo(palm));
        minY = min(minY, y);
        maxY = max(maxY, y);
        tip = min(tip, end.y - surface(end.x, end.z));
        draw = min(draw, g.duel.draw);
        weight = max(weight, h.motion.weights.roll || 0);
        if (g.duel.counter > 0.25 && g.dodge < 0.15 && !streak) {
          tap('KeyJ');
          streak++;
        }
      }
      const travel = dist(p, start);
      for (let i = 0; i < hz * 0.44; i++) tick();
      const round = (x) => +x.toFixed(4);
      log.push({
        hz,
        blockLoss,
        avoided: 110 - p.health,
        redRoll,
        travel: round(travel),
        minY: round(minY),
        maxY: round(maxY),
        grip: round(grip),
        tip: round(tip),
        draw: round(draw),
        weight: round(weight),
        riposte: g.duel.events.ripostes,
        harm: n.maxHp - n.hp,
      });
    }
    ui.screen = 'inspect';
    return log;
  });
  console.log('Red attack and sword roll', JSON.stringify(result));
  for (const q of result) {
    const reason = JSON.stringify(q);
    assert.ok(q.redRoll && q.blockLoss > 19 && q.avoided === 0, reason);
    assert.ok(q.draw > 0.992 && q.grip < 0.003 && q.tip > 0.026, reason);
    assert.ok(q.minY < 0.32 && q.maxY > 1.04 && q.weight > 0.84, reason);
    assert.ok(q.travel > 2.29 && q.travel < 3.4 && q.riposte === 1 && q.harm > 52, reason);
  }
  await shot('roll-counter');
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
