// Exercise only normal movement and E interactions once through the door.
// Start each outing at its surface gate. Keep gameplay, hazard damage,
// unlocks, loot, K/L, the main sigils, and the exterior save live.
const { testPage } = require('./browser.cjs');
testPage(
  async ({ page: p, start, shot, assert }) => {
    await start(2);
    const { summary, pictures } = await p.evaluate((capture) => {
      ui.audio.on = false;
      const results = [],
        pictures = {};
      const draw = (name) => {
        drawScene();
        const gl = renderer.getContext();
        expect(gl.getError() === gl.NO_ERROR, 'WebGL in ' + name);
        if (capture) pictures[name] = $('scene').toDataURL('image/jpeg', 0.93).split(',')[1];
      };
      const expect = (v, msg) => {
        if (v) return;
        throw Error(
          msg +
            ' ' +
            JSON.stringify({
              pos: [game.p.x, game.p.z],
              obj: game.objective(),
              prompt: game.prompt?.q,
              depth: inside?.progress.depth,
              lower: inside?.lower,
              hp: game.p.health,
              screen: ui.screen,
            })
        );
      };
      const tap = (key) => {
        ui.press(key);
        delete ui.keys[key];
      };
      const tick = (duration = 0.05) => {
        for (let t = 0; t < duration - 0.0001; t += 0.05) game.tick(min(0.05, duration - t));
        expect(!ui.screen && game.p.health > 0, 'lost control');
      };
      const walk = (target, r = 0.26) => {
        for (let n = 0; n < 240 && dist(game.p, target) > r; n++) {
          ui.keys = { KeyW: true };
          game.s.yaw = angle(game.p, target);
          tick();
        }
        ui.keys = {};
        tick();
        expect(dist(game.p, target) < r + 0.02, 'did not reach ' + JSON.stringify(target));
      };
      const use = (key) => {
        game.findPrompt();
        expect(game.prompt?.kind === 'room' && game.prompt.q.data === key, 'expected ' + key);
        tap('KeyE');
        tick();
      };
      const point = (x, z, r) => walk({ x, z }, r);
      const reload = () => {
        const start = JSON.stringify(inside.progress.depth);
        const door = inside.door.id;
        const layer = inside.lower;
        tap('KeyK');
        expect(loadSave()?.room?.id === door, 'manual save');
        tap('KeyL');
        expect(inside?.door.id === door && inside.lower === layer, 'wrong layer');
        expect(start === JSON.stringify(inside.progress.depth), 'state drift on load');
      };
      for (let i = 0; i < 3; i++) {
        const door = game.tales.portals[i];
        Object.assign(game.p, { x: door.x, z: door.z, lift: 0, vy: 0 });
        expect(!game.s.halls[door.id]?.depth, 'unexpected depth state');
        game.findPrompt();
        expect(game.prompt?.kind === 'enter', 'entry');
        tap('KeyE');
        tick();
        expect(!inside.lower && inside.door.id === door.id, 'wrong door');
        draw(door.id + '-entry');
        const fragments = game.s.fragments;
        const before = [game.p.maxHp, game.p.power, game.p.gold, game.p.potions];
        const descend = () => {
          walk(depthHatch, 0.49);
          use('down');
          expect(inside.lower && inside.progress.depth.visited, 'did not descend');
          expect(document.querySelectorAll('#vaultStatus').length === 1, 'status leak');
        };
        descend();
        tick(0.31);
        draw(door.id + '-below');
        if (i === 0) {
          const hp = game.p.health;
          point(-2.81, 12.92);
          tick(6.09);
          expect(game.p.health < hp && dist(game.p, vaultStart) < 0.68, 'wave missed the player');
          point(-1.51, 16.74);
          use('aid');
          expect(inside.progress.depth.calm, 'assisted route');
          walk(vaultStart);
          for (let n = 1; n <= 3; n++) {
            walk(tideIsles[n], 0.36);
            use('tide' + n);
            expect(inside.progress.depth.step === n, 'wrong valve');
            tick(0.92);
            if (n === 1) reload();
            expect(inside.depths.spans[n].open, 'closed causeway');
          }
        } else if (i === 1) {
          walk(leafHub);
          for (let n = 0; n < 3; n++) {
            if (n > 0) {
              use('sun');
              tick(1);
            }
            expect(inside.progress.depth.direction === n, 'prism did not turn');
            walk(leafShrines[n], 0.81);
            use('seed' + n);
            if (n === 1) reload();
            walk(leafHub);
          }
          expect(inside.progress.depth.mask === 7, 'missing seeds');
          point(0, -8.16, 0.71);
        } else {
          point(0, 14.41);
          use('take');
          point(-2.49, 14.04);
          for (let n = 1; n <= 2; n++) {
            const a = stormAnvils[n - 1];
            point(a.x, a.z + 1.6);
            use('die' + n);
            if (n === 1) reload();
            point(a.x, a.z + 2.87);
            tick(2.84);
            expect(inside.progress.depth.struck, 'no impact');
            point(a.x, a.z + 1.627);
            use('die' + n);
            point(0, a.z + 1.6);
            point(0, a.z - 1.6);
          }
        }
        expect(inside.progress.depth.step === 3, 'route incomplete');
        point(0, -16.17, 0.29);
        draw(door.id + '-relic');
        use('claim');
        tick(0.58);
        draw(door.id + '-reward');
        expect(inside.progress.depth.won, 'unclaimed boon');
        const after = [game.p.maxHp, game.p.power, game.p.gold, game.p.potions];
        expect(
          after[0] === before[0] + (i === 1 ? 10 : 0) &&
            after[1] === before[1] + (i === 2 ? 4 : 0) &&
            after[2] === before[2] + 28 &&
            after[3] === before[3] + 1,
          'incorrect reward'
        );
        use('return');
        expect(
          !inside.lower && !inside.progress.unlocked && game.s.fragments === fragments,
          'corrupted main puzzle'
        );
        descend();
        expect(inside.progress.depth.won && !inside.available(inside.depths.marks.claim), 'duplicate prize');
        walk(inside.exit, 1.48);
        game.interact();
        expect(!inside.lower && inside.progress.depth.won, 'no upper passage');
        walk(inside.exit, 1.52);
        game.interact();
        expect(!inside && !game.s.room, 'no exit to valley');
        expect(document.querySelectorAll('#vaultStatus').length === 0, 'HUD left in valley');
        results.push({
          id: door.id,
          before,
          after,
          elapsed: game.s.time,
          depth: game.s.halls[door.id].depth,
        });
      }
      return { summary: results, pictures };
    }, !!process.env.SHOTS);
    if (process.env.SHOTS) {
      const fs = require('node:fs'),
        path = require('node:path');
      fs.mkdirSync(process.env.SHOTS, { recursive: true });
      for (const [name, data] of Object.entries(pictures))
        fs.writeFileSync(path.join(process.env.SHOTS, name + '.jpg'), Buffer.from(data, 'base64'));
    }
    assert.equal(summary.length, 3);
    console.log(
      'Three lower floors, movement, gates, hazards, save/restore, rewards and returns',
      JSON.stringify(summary)
    );
  },
  { viewport: { width: 1220, height: 760 } }
).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
