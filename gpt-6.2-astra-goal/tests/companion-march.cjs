'use strict';
const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

module.exports = async function companionMarch(
  browser,
  url = process.env.GAME_URL || pathToFileURL(resolve(__dirname, '../index.html')).href,
) {
  const page = await browser.newPage({ viewport: { width: 920, height: 560 } });
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await page.goto(url);
    await page.locator('#begin:enabled').waitFor();
    await page.locator('#factions button').nth(2).click();
    await page.locator('#begin').click();
    await page.waitForFunction(() => active && world?.renderer.info.render.frame > 0, null, {
      timeout: 120000,
    });
    const walk = await page.evaluate(() => {
      cancelAnimationFrame(frame);
      window.requestAnimationFrame = () => 0;
      scoreStop();
      realmVoice.stop();
      closeModal();
      keys.clear();
      game.actors = game.actors.filter((a) => a.team === 'friend');
      Object.assign(game, { encounter: 999, air: 0, vy: 0 });
      game.horseRange = newHorseRange(game);
      game.horseRange.witnessed = true;
      game.horseRange.cooldown = 999;
      game.story.started = game.story.shieldTip = game.story.aimTip = true;
      Object.assign(game.wagon, { x: 82, z: 82, listening: 999 });
      const crew = game.actors.slice().sort((a, b) => a.id - b.id);
      if (crew.length !== 3) throw Error('Missing the three original fortress soldiers');
      // Find an unobstructed strip in the actual world. Add two ordinary colliders to narrow its middle;
      // only the geometry is a fixture. The hero and all soldiers move through the normal step and contacts.
      let map;
      const candidates = [];
      for (const z of [-50, 50, -47, 47, 0, -24, 20])
        for (let x = -40; x <= 47; x += 7) candidates.push([x, z]);
      for (const [x, z] of candidates) {
        for (const [fx, fz] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const at = (u, v) => point(x + u * fx - v * fz, z + u * fz + v * fx);
          const free = (p) =>
            world.free(p.x, p.z, 0.43) && Math.abs(walkingSurface(p.x, p.z) - ground(p.x, p.z)) < 0.48;
          let clear = true;
          for (let u = -3; clear && u <= 35; u += 1.0)
            for (const v of [-2.0, 0, 2.0])
              if (!free(at(u, v))) {
                clear = false;
                break;
              }
          for (let v = 1; clear && v <= 12; v += 1.0)
            for (const u of [-2, 0, 2])
              if (!free(at(u, v))) {
                clear = false;
                break;
              }
          if (clear) {
            map = { x, z, fx, fz, at };
            break;
          }
        }
        if (map) break;
      }
      if (!map) throw Error('No usable campaign road for the formation regression');
      const { x, z, fx, fz, at } = map;
      window.companyQA = {
        map: { x, z, fx, fz },
        minGap: Infinity,
        minHero: Infinity,
        maxStep: 0,
        fileTicks: 0,
        inside: false,
        units: () => game.actors.filter((a) => a.team === 'friend' && a.hp > 0).sort((a, b) => a.id - b.id),
        uv: (b) => ({
          u: wrapped(b.x - x) * fx + wrapped(b.z - z) * fz,
          v: -wrapped(b.x - x) * fz + wrapped(b.z - z) * fx,
        }),
        at,
        pointSnap: () =>
          companyQA
            .units()
            .map((a) => ({ ...companyQA.uv(a), id: a.id, rank: a.company?.slot, file: a.company?.file })),
        tick(seconds, measure = true) {
          const dt = 1 / 40,
            q = this;
          for (let i = 0; i < Math.ceil(seconds / dt); i++) {
            const units = q.units(),
              last = units.map((a) => point(a.x, a.z));
            gameTime += dt;
            step(dt);
            if (!measure) continue;
            for (let j = 0; j < units.length; j++) {
              const a = units[j],
                p = q.uv(a);
              q.maxStep = Math.max(q.maxStep, distance(a, last[j]));
              q.minHero = Math.min(q.minHero, distance(a, game));
              for (let k = 0; k < j; k++) q.minGap = Math.min(q.minGap, distance(a, units[k]));
              if (q.inside && p.u > 8.05 && p.u < 16.95 && Math.abs(p.v) > 0.78)
                throw Error('Member crossed the solid portal jamb');
            }
            if (q.inside) {
              const pos = units
                .slice()
                .sort((a, b) => a.company.slot - b.company.slot)
                .map(q.uv);
              if (
                pos.every((p) => p.u > 8 && p.u < 17 && Math.abs(p.v) < 0.65) &&
                pos[0].u > pos[1].u + 0.72 &&
                pos[1].u > pos[2].u + 0.72
              )
                q.fileTicks++;
            }
          }
        },
        go(p) {
          keys.add('KeyW');
          const q = this;
          for (let i = 0; i < 420 && distance(game, p) > 0.45; i++) {
            game.yaw = angles(faceField(game, p) + Math.PI);
            q.tick(0.025);
          }
          keys.delete('KeyW');
          if (distance(game, p) > 1)
            throw Error('Hero did not traverse the course ' + JSON.stringify([q.uv(game), q.uv(p)]));
        },
      };
      const q = companyQA;
      Object.assign(game, at(0, 7));
      game.yaw = angles(faceField(game, at(0, 0)) + Math.PI);
      riderStride.delete(game);
      for (let i = 0; i < 3; i++)
        Object.assign(crew[i], at((i - 1) * 1.8, 10), { angle: game.yaw + Math.PI });
      q.go(at(0, 0));
      q.tick(2.7);
      const before = q.pointSnap();
      game.yaw += 2.63;
      q.tick(1.2);
      const after = q.pointSnap(),
        idleLook = Math.max(...before.map((a, i) => Math.hypot(a.u - after[i].u, a.v - after[i].v)));
      // The bounds share the engine's ordinary checked broadphase and walking rules.
      for (const v of [-3.5, 3.5]) {
        const p = at(12.5, v);
        world.bound(p.x, p.z, fx ? 9 : 5, fz ? 9 : 5);
      }
      q.inside = true;
      q.go(at(30, 0));
      q.tick(2.7);
      q.inside = false;
      return {
        before,
        after: q.pointSnap(),
        fileTicks: q.fileTicks,
        idleLook,
        minGap: q.minGap,
        minHero: q.minHero,
        maxStep: q.maxStep,
        map: q.map,
      };
    });
    assert.equal(new Set(walk.before.map((x) => x.rank)).size, 3);
    assert(walk.idleLook < 0.2 && walk.before.every((b) => b.v > 1.25), JSON.stringify(walk));
    assert(
      Math.max(...walk.before.map((x) => x.u)) - Math.min(...walk.before.map((x) => x.u)) > 3.0,
      JSON.stringify(walk),
    );
    assert(
      walk.fileTicks >= 3 && walk.minGap > 0.72 && walk.minHero > 0.71 && walk.maxStep < 0.52,
      JSON.stringify(walk),
    );
    assert(
      walk.after.every((b) => b.u > 24 && b.file < 0.08) &&
        Math.max(...walk.after.map((b) => b.v)) - Math.min(...walk.after.map((b) => b.v)) > 3,
      JSON.stringify(walk),
    );
    const orders = await page.evaluate(() => {
      const q = companyQA,
        crew = q.units();
      // Simulate a soldier separated by the encounter and examine every subsequent travelled step.
      Object.assign(crew[2], q.at(4, -2.6));
      q.tick(12);
      const reunited = distance(crew[2], game);
      const issue = (id) => {
        raidOrder();
        $(id).click();
        keys.clear();
      };
      issue('hold');
      q.tick(0.35);
      const posts = crew.map((a) => point(a.x, a.z));
      q.go(q.at(34, 0));
      q.tick(0.65);
      const held = crew.map((a, i) => distance(a, posts[i]));
      const guard = crew[1],
        victim = spawnAt('guard', 'hostile', guard.x + 1.3, guard.z + 0.4, 'test-raid');
      const initial = victim.hp;
      q.tick(6.0);
      const defended = initial - victim.hp;
      victim.hp = 0;
      q.tick(3.5);
      const home = crew.map((a, i) => distance(a, posts[i]));
      issue('follow');
      const v = spawnAt('lord', 'friend', game.x - 0.9, game.z + 2.5, 'veteran');
      q.tick(3.4);
      const id = q.units().map((a) => [a.id, a.company.slot]),
        saved = save();
      const serialized = readSlot();
      window.companyInitialSave = JSON.stringify(serialized);
      return {
        reunited,
        held,
        home,
        defended,
        id,
        veteran: v.company.slot,
        saved,
        valid: valid(serialized),
        history: serialized.companyTrail.nodes.length,
      };
    });
    assert(orders.reunited < 5.3 && Math.max(...orders.held) < 0.24, JSON.stringify(orders));
    assert(orders.defended > 0 && Math.max(...orders.home) < 0.55, JSON.stringify(orders));
    assert(
      orders.valid &&
        orders.saved &&
        orders.history > 0 &&
        orders.id.length === 4 &&
        new Set(orders.id.map((a) => a[1])).size === 4,
      JSON.stringify(orders),
    );
    const saved = await page.evaluate(() => {
      menu();
      start(true);
      cancelAnimationFrame(frame);
      closeModal();
      scoreStop();
      keys.clear();
      const q = companyQA;
      q.tick(0.13);
      const slots = q.units().map((a) => [a.id, a.company.slot]);
      raidOrder();
      $('palace').click();
      keys.clear();
      const leader = q.units().sort((a, b) => a.company.slot - b.company.slot)[0],
        origin = point(leader.x, leader.z);
      q.tick(7.5);
      const raid = {
        order: game.order,
        distance: distance(leader, origin),
        stations: q.units().map((a) => point(a.x, a.z)),
      };
      const legacy = JSON.parse(window.companyInitialSave);
      delete legacy.companyTrail;
      legacy.actors.forEach((a) => delete a.company);
      localStorage.setItem(saveKey(), JSON.stringify(legacy));
      menu();
      start(true);
      cancelAnimationFrame(frame);
      closeModal();
      scoreStop();
      q.tick(0.7);
      return { slots, raid, legacy: q.units().map((a) => a.company.slot), valid: valid(game) };
    });
    assert.deepEqual(saved.slots, orders.id);
    assert(saved.raid.order === 'raid' && saved.raid.distance > 4 && saved.valid, JSON.stringify(saved));
    assert.equal(new Set(saved.legacy).size, 4);
    assert.deepEqual(errors, []);
    console.log('Companion march', JSON.stringify({ walk, orders, saved }));
  } finally {
    await page.close();
  }
};
