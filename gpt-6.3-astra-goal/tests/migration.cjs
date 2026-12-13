// Captured in a fresh test profile of the earlier game with 12 live
// caravans, after taking three herds and promoting a follower in each.
const { testPage } = require('./browser.cjs');
const previous = require('./fixtures/old-ride.json');
testPage(async ({ page, assert }) => {
  const before = previous.herds[previous.mounted];
  assert.equal(previous.mounted, 10);
  assert.equal(before.tag, 83);
  assert.equal(
    previous.herds.reduce((n, h) => n + 1 + h.cows.length, 0),
    72
  );
  const result = await page.evaluate((raw) => {
    const ok = (v, msg) => {
      if (!v) throw Error(msg);
    };
    localStorage.setItem(slotName(raw.hero.f, true), JSON.stringify(raw));
    ok(stateValid(raw), 'legacy fixture rejected');
    ui.start(raw.hero.f, loadSave(slotName(raw.hero.f, true)));
    let g = game;
    const m = g.mount,
      loc = [m.tag, m.x, m.z],
      bit = g.s.collection;
    const owned = g.s.herds.filter((h) => h.owned).map((h) => h.id);
    ok(g.caravans.live.filter((h) => h.owned).length === 3 && g.caravans.live.length === 4, 'priorities');
    ok(
      g.s.herds.every((h) => h.cows.length + 1 === herdSize(h)),
      'herd capacity'
    );
    const reserve = g.s.herds.find((q) => !q.active),
      v = g.caravans;
    const p = JSON.stringify([m.x, m.z]);
    v.hijack(reserve, reserve);
    ok(g.mount === m && JSON.stringify([m.x, m.z]) === p, 'lying in wait');
    g.tick(1 / 60);
    ok(g.save(), 'manual save');
    ui.reload();
    g = game;
    ok(g.s.herds.length === 12 && g.caravans.live.length === 4, 'record round trip');
    ok(g.mount?.tag === m.tag && g.mount?.id === m.id, 'cow identity');
    ok(g.s.collection === bit, 'collection after migration');
    const ledger = loadSave(slotName(3, true));
    for (let i = 0; i < 12; i++)
      if (ledger.herds[i].active !== g.s.herds[i].active) throw Error('wrong shift after loading ' + i);
    return {
      loc,
      bit,
      owned,
      roster: g.caravans.live.map((h) => [h.id, h.road]),
      count: g.caravans.live.reduce((n, h) => n + 1 + h.cows.length, 0),
    };
  }, previous);
  assert.deepEqual(result.loc, [before.tag, before.x, before.z]);
  assert.deepEqual(result.owned, [3, 6, 10]);
  assert.equal(previous.collection, result.bit);
  assert.equal(new Set(result.roster.map((v) => v[1])).size, 4);
  assert.ok(result.count <= 16);
  console.log('Legacy mount, route assignments, three retained herds', result);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
