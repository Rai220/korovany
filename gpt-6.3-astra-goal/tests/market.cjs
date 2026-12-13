// Stand at the four real counters, use normal UI purchase events and reload
// each visit. Stock meshes are a batch and must cull together away from town.
const { testPage } = require('./browser.cjs');
testPage(async ({ page, start, assert, shot }) => {
  await start(3);
  await page.keyboard.press('t');
  await page.evaluate(() => {
    if (ui.audio.on) ui.audio.toggle();
    game.p.gold = 48;
    game.p.potions = 0;
    game.s.raid = 999;
  });
  const shops = [];
  for (let f = 0; f < 4; f++) {
    const actor = await page.evaluate((f) => {
      const g = game;
      const at = atBase(f, 6.17, 10.55);
      const m = world.merchants[f],
        yaw = angle(at, m.root.position);
      if (world.near(at.x, at.z, 0.33)) throw Error('counter blocked');
      Object.assign(g.p, { ...at, lift: 0, vy: 0, yaw });
      g.s.yaw = yaw;
      g.updateCamera(0);
      g.tick(1 / 60);
      g.findPrompt();
      return {
        name: m.identity.name,
        face: m.avatar.face.material.map.uuid,
        shop: g.prompt?.kind,
        index: g.prompt?.q?.f,
      };
    }, f);
    assert.equal(actor.shop, 'shop');
    assert.equal(actor.index, f);
    shops.push(actor);
    await page.keyboard.press('e');
    await page.waitForFunction(() => ui.screen === 'shop');
    const name = await page.locator('#panel .label').first().textContent();
    assert.ok(name.includes(actor.name));
    const item = page.locator('[data-action=buy1]');
    await item.click();
    if (f === 3) assert.equal(await item.isDisabled(), true);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !ui.screen);
    await page.keyboard.press('k');
    await page.keyboard.press('l');
    await page.waitForFunction((f) => game.p.potions === f + 1 && game.prompt?.kind === 'shop', f);
    const values = await page.evaluate((f) => {
      const stocks = world.provisions.filter((a) => a.detailed.visible);
      return {
        owner: world.merchants[f].identity.name,
        animated: world.merchants[f].avatar.head.visible,
        items: game.p.potions,
        coins: game.p.gold,
        goods: stocks.map((a) => a.stock.count),
        ctx: renderer.getContext().getError(),
      };
    }, f);
    assert.equal(values.coins, 48 - 12 * (f + 1));
    assert.equal(values.items, f + 1);
    assert.equal(values.owner, actor.name);
    assert.ok(values.animated);
    assert.ok(values.goods.length && values.goods.length <= 3 && values.goods.every((n) => n === 28));
    assert.equal(values.ctx, 0);
    await shot('stall-' + f);
  }
  assert.equal(new Set(shops.map((q) => q.name)).size, 4);
  assert.equal(new Set(shops.map((q) => q.face)).size, 4);
  console.log(
    'Four keepers, four paid purchases and restores',
    shops.map((q) => q.name)
  );
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
