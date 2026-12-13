// Start via real menu clicks, leave campaign records in storage, and win
// each bout through player controls. No changes to positions or combat state.
const { testPage } = require('./browser.cjs');
testPage(async ({ page, start, shot, assert }) => {
  const click = (a) => page.click('[data-action="' + a + '"]');
  const saves = () =>
    page.evaluate(() =>
      Object.fromEntries(
        Object.keys(localStorage)
          .filter((k) => k.startsWith(SAVE_KEY) && !k.includes('.trial.'))
          .sort()
          .map((k) => [k, localStorage.getItem(k)])
      )
    );
  await start(3);
  await page.keyboard.press('t');
  await page.evaluate(() => {
    if (ui.audio.on) ui.audio.toggle();
  });
  await page.keyboard.press('k');
  await page.keyboard.press('Escape');
  await click('menu');
  const original = await saves();
  assert.ok(Object.values(original).some((v) => v.length > 500));
  await page.click('#trials');
  await page.evaluate(() => Promise.all([...$('panel').querySelectorAll('img')].map((q) => q.decode())));
  assert.equal(await page.locator('.opponent').count(), 3);
  await shot('trial-selection');
  const ready = async (index) => {
    await page.waitForFunction((i) => game?.trial?.index === i && !ui.screen && game.s.time > 0.02, index, {
      timeout: 27000,
    });
  };
  await click('bout-0');
  await ready(0);
  await page.keyboard.press('k');
  await page.keyboard.press('l');
  await page.keyboard.press('Escape');
  const fixed = await page.evaluate(() => game.trial.elapsed);
  await page.waitForTimeout(160);
  assert.equal(await page.evaluate(() => game.trial.elapsed), fixed);
  assert.equal(await page.locator('[data-action=save]').count(), 0);
  await click('opponents');
  await click('bout-2');
  await ready(2);
  const defeat = await page.evaluate(() => {
    ui.keys.KeyJ = true;
    let pressed = 0,
      maxDistance = 0;
    for (let i = 0; i < 50 * 60 && !ui.screen; i++) {
      const g = game;
      clock += 1 / 60;
      g.tick(1 / 60);
      if (g.duel.action) pressed++;
      maxDistance = max(maxDistance, dist(g.p, world.court), dist(g.trial.rival, world.court));
    }
    return { screen: ui.screen, won: game.trial.victory, foe: game.trial.rival.hp, pressed, maxDistance };
  });
  assert.ok(
    defeat.screen === 'verdict' &&
      !defeat.won &&
      defeat.foe > 0 &&
      defeat.pressed > 150 &&
      defeat.maxDistance <= 8.58
  );
  await shot('trial-defeat');
  const reload = await page.evaluate(() => {
    const old = world,
      sword = rizzi.blade,
      actor = game.actors.get(game.trial.rival);
    const t = performance.now();
    document.querySelector('[data-action=bout-2]').click();
    return {
      ms: performance.now() - t,
      loaded: world === old && sword === rizzi.blade && actor === game.actors.get(game.trial.rival),
      hp: game.p.health,
      foe: game.trial.rival.hp,
      streak: game.duel.streak,
      time: game.s.time,
      particles: game.duel.fx.pieces.length,
    };
  });
  assert.ok(
    reload.loaded &&
      reload.hp === 110 &&
      reload.foe === 794 &&
      !reload.streak &&
      !reload.time &&
      !reload.particles
  );
  console.log('Same-yard rematch ms', reload.ms);
  await page.keyboard.press('Escape');
  await click('opponents');
  await click('bout-0');
  const scores = [];
  for (const i of [0, 1, 2]) {
    await ready(i);
    const score = await page.evaluate((hz) => {
      const g = game,
        p = g.p,
        d = g.duel,
        n = g.trial.rival;
      const verbs = new Set(),
        commands = [];
      let held = 0,
        guarded = false,
        timed = false,
        enterSecond = false,
        largest = 0,
        reach = 0;
      const tap = (key, t) => {
        ui.press(key);
        delete ui.keys[key];
        commands.push([t, key]);
      };
      for (let j = 0; j < hz * 53 && !ui.screen; j++) {
        const t = j / hz;
        const tell = n.delay > 0 && n.intent;
        if (tell) verbs.add(tell);
        ui.keys = {};
        if (!g.trial.done) {
          if (tell && n.delay < 0.158 && !guarded && !d.action?.finish) {
            if (n.bypass) tap('KeyX', t);
            else {
              tap('KeyF', t);
              held = t + 0.272;
            }
            guarded = true;
          }
          if (!tell) guarded = false;
          if (t < held && d.counter <= 0) ui.keys.KeyF = true;
          if (g.prompt?.kind === 'execute') tap('KeyE', t);
          else if (d.counter > 0.04 && !d.buffer && !d.action && g.dodge < 0.162) tap('KeyJ', t);
        }
        clock += 1 / hz;
        g.tick(1 / hz);
        enterSecond ||= !!n.second;
        timed ||= n.cue > 0 && !$('guardCue').hidden;
        largest = max(largest, d.fx.batch.quads);
        reach = max(reach, dist(p, world.court), dist(n, world.court));
        if (!Number.isFinite(p.x + p.yaw + p.health + n.hp + n.yaw + camera.position.length()))
          throw Error('nonfinite pose');
        if (g.caravans.live.length || g.s.entities.length !== 1 || p.kills || p.gold)
          throw Error('campaign spill');
      }
      return {
        index: g.trial.index,
        hz,
        hp: p.health,
        won: g.trial.victory,
        time: +g.trial.elapsed.toFixed(3),
        record: bestTime(g.trial.index),
        moves: [...verbs],
        ...d.events,
        keys: commands.length,
        enterSecond,
        screen: ui.screen,
        timed,
        largest,
        reach,
      };
    }, [30, 60, 120][i]);
    console.log('Challenge', JSON.stringify(score));
    assert.ok(score.screen === 'verdict' && score.won && score.hp > 0);
    assert.ok(score.timed && score.largest > 36 && score.reach <= 8.58);
    assert.ok(score.keys > 8 && score.moves.length >= 3 && score.time >= 8 && score.record > 0);
    assert.ok(
      score.enterSecond && score.evades > 0 && score.rolls > 0 && score.parries > 0 && score.ripostes > 0
    );
    assert.ok(score.broken > 0 && score.finish > 0 && score.finish <= score.broken);
    scores.push(score);
    await shot('trial-win-' + i);
    if (i < 2) await click('bout-' + (i + 1));
  }
  await click('menu');
  const final = await saves();
  assert.deepEqual(final, original, 'campaign saves changed');
  await page.click('#resume');
  await page.waitForFunction(() => game && !game.trial && game.p.f === 3 && game.s.time > 0);
  assert.ok(
    await page.evaluate(() => !world.court && game.caravans.live.length === 4 && game.s.entities.length > 5)
  );
  console.log(
    'Defeat, next, rematch, separate scores, untouched campaign keys',
    Object.keys(final).length,
    defeat
  );
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
