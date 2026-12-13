// Muted and voiced openings use the same physical herd. Check release
// before the strike, during the run, at the handoff and after a reload.
const { testPage } = require('./browser.cjs');
testPage(async ({ page, start, assert, shot }) => {
  await page.evaluate(() => {
    if (ui.audio.on) ui.audio.toggle();
  });
  await start(3);
  const shots = [];
  const advance = async (t, label) => {
    const data = await page.evaluate((t) => {
      const g = game;
      ui.screen = '';
      if (!window.trainInBarn) window.trainInBarn = g.s.herds[0];
      const h = window.trainInBarn,
        unit = [h, ...h.cows],
        now = g.opening?.time ?? g.s.time;
      const free = () => unit.map((q) => !world.near(q.x, q.z, 0.451));
      let distance = 99,
        fast = 0,
        contacts = 0;
      for (let k = 0, n = Math.ceil((t - now) * 60); k < n; k++) {
        const dt = (t - now) / n;
        clock += dt;
        g.tick(dt);
        for (let j = 0; j < unit.length; j++) {
          if (!free()[j]) contacts++;
          if (j) distance = min(distance, dist(unit[j], unit[j - 1]));
        }
        fast = max(fast, abs(h.speed));
      }
      const r = g.opening?.raid,
        dragon = r?.dragon;
      const barn = world.barn;
      const eye = dragon?.mouth.clone().project(camera);
      const focus = dragon?.target.clone().project(camera);
      const head = dragon?.rig.bones.head.getWorldPosition(vec());
      const loc = unit.map((q) => [q.x, q.z, q.tag]);
      ui.screen = 'inspect';
      drawScene();
      return {
        loc,
        live: g.caravans.live.length,
        hero: [g.p.x, g.p.z],
        same: h === g.s.herds[0],
        dragon: !!dragon?.root.visible,
        beam: !!dragon?.jet.visible,
        eye: eye?.toArray(),
        focus: focus?.toArray(),
        neck: head?.toArray(),
        gap: distance,
        fast,
        contacts,
        ignition: g.s.byre.ignition,
        action: g.prompt?.kind,
        age: barn.age.value,
        lit: barn.heat,
        open: barn.gates.map((v) => abs(v.q.rotation.y)),
        roof: barn.panels.filter((v) => v.section.visible).length,
        clue: barn.bell.visible,
        staging: !!g.opening,
        linger: !!g.flyby,
        muted: !ui.audio.on,
      };
    }, t);
    assert.ok(
      data.same && data.live === 4 && data.muted && data.gap > 1.76 && data.contacts === 0,
      JSON.stringify(data)
    );
    assert.equal(data.action, 'ride');
    if (label) await shot('opening-' + label);
    shots.push([
      t,
      data.loc.map((q) => +q[0].toFixed(2)),
      +data.gap.toFixed(3),
      +data.lit.toFixed(2),
      data.roof,
    ]);
    return data;
  };
  const before = await advance(2.42);
  assert.ok(before.loc.every((q) => q[0] > -15 && q[0] < -5.6));
  assert.equal(before.lit, 0);
  const reveal = await advance(3.87, 'drake');
  assert.ok(reveal.dragon && !reveal.beam && reveal.eye.slice(0, 2).every((v) => Math.abs(v) < 0.54));
  const ignition = await advance(5.68, 'breath');
  assert.ok(ignition.beam && ignition.lit > 0.72 && ignition.open.every((v) => v < 0.012));
  assert.ok([...ignition.eye.slice(0, 2), ...ignition.focus.slice(0, 2)].every((v) => Math.abs(v) < 0.96));
  const exit = await advance(7.43, 'breakout');
  assert.ok(
    exit.fast > 4.2 && exit.loc[0][0] < -15.1 && exit.loc[2][0] > -15.24 && exit.open.every((v) => v > 1.4)
  );
  const field = await advance(8.49, 'escape');
  assert.ok(field.loc.every((v) => v[0] < -15.24));
  const after = await advance(11.98, 'handoff');
  assert.ok(!after.staging && !after.linger && after.lit > 0.83 && after.clue && after.roof < 8);
  assert.deepEqual(before.hero, after.hero);
  assert.deepEqual(
    after.loc.map((q) => q[2]),
    before.loc.map((q) => q[2])
  );
  assert.ok(Math.abs(after.loc[0][0] + 25.9) < 0.01);
  await page.evaluate(() => {
    ui.screen = '';
    ui.open('journal');
  });
  await page.locator('[data-action="markAsh"]').waitFor();
  await shot('cinder-journal');
  const clue = await page.evaluate(() => {
    document.querySelector('[data-action="markAsh"]').click();
    const g = game,
      q = world.barn.clue;
    // The aisle stays open and the bell is not repeatable.
    const clear = world.clear({ x: -17, z: q.z }, { x: -6.36, z: q.z }, 0.41);
    if (g.focus !== world.barn.gate || ui.screen) throw Error('no gate marker');
    const walk = (to, stop) => {
      ui.keys = { KeyW: true };
      for (let i = 0; i < 240 && dist(g.p, to) > stop; i++) {
        g.s.yaw = angle(g.p, to);
        g.tick(1 / 30);
      }
      ui.keys = {};
      if (dist(g.p, to) > stop) throw Error('blocked path ' + JSON.stringify([to, g.p.x, g.p.z]));
    };
    walk(g.focus, 0.174);
    walk(q, 0.643);
    g.findPrompt();
    const initial = g.p.resonance;
    const call = g.prompt?.kind;
    g.interact();
    const earned = Math.round(g.p.resonance - initial);
    g.findPrompt();
    const twice = g.prompt?.kind === 'cinder';
    const saved = g.save(false);
    const s = loadSave();
    ui.start(3, s);
    const persist = !game.opening && game.s.byre.bell && !world.barn.bell.visible;
    ui.open('journal');
    document.querySelector('[data-action="markAsh"]').click();
    if (game.focus !== game.people.local(0)) throw Error('clue did not lead to Iva');
    const lit = world.barn.heat;
    game.s.time += 83;
    world.update(game.p, game.s.time);
    ui.screen = 'inspect';
    return { saved, clear, call, earned, twice, persist, lit, cold: world.barn.heat };
  });
  assert.ok(clue.saved && clue.clear && clue.persist && clue.lit > 0.82 && !clue.cold, JSON.stringify(clue));
  assert.ok(clue.call === 'cinder' && clue.earned === 25 && !clue.twice);
  const slow = await page.evaluate(() => {
    ui.start(3, null, true);
    let dragon = false,
      flame = false,
      gate = false;
    for (let j = 0; j < 31; j++) {
      game.tick(0.1, 0.4);
      const d = game.opening?.raid.dragon;
      dragon ||= !!d?.root.visible;
      flame ||= !!d?.jet.visible;
      gate ||= world.barn.gates.every((v) => abs(v.q.rotation.y) > 1.42);
    }
    ui.screen = 'inspect';
    return [dragon, flame, gate, !game.opening, game.s.time < 3.2, game.prompt?.kind];
  });
  assert.deepEqual(slow, [true, true, true, true, true, 'ride']);
  for (const t of [1.5, 5.59, 7.73]) {
    const skip = await page.evaluate((t) => {
      ui.start(3, null, true);
      const g = game,
        a = g.opening.raid;
      a.run(g, t);
      ui.press('KeyE');
      delete ui.keys.KeyE;
      const h = g.mount;
      g.save(false);
      const s = loadSave();
      ui.screen = 'inspect';
      return {
        id: h?.id,
        unit: h === a.herd,
        launch: !!g.opening,
        roof: s.byre.ignition < s.time,
        saved: s.mounted,
        x: s.herds[0].x,
      };
    }, t);
    assert.deepEqual(skip, { id: 0, unit: true, launch: false, roof: true, saved: 0, x: -25.9 });
  }
  console.log(
    'Drake, hoof positions, separation, heat and roof',
    JSON.stringify(shots),
    JSON.stringify(clue)
  );
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
