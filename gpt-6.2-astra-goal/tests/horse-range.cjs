'use strict';
const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { mkdirSync } = require('node:fs');

module.exports = async function testHorseRange(browser, url) {
  const page = await browser.newPage({ viewport: { width: 1040, height: 650 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const shots = process.env.RANGE_SHOTS || process.env.WORLD_SHOTS;
  if (shots) mkdirSync(shots, { recursive: true });
  try {
    await page.goto(url || process.env.GAME_URL || pathToFileURL(resolve(__dirname, '../index.html')).href);
    for (const [role, pasture] of [
      [0, 'willows'],
      [1, 'crown'],
      [2, 'stud'],
    ]) {
      await page.locator('#factions button').nth(role).click();
      await page.locator('#begin:enabled').evaluate((b) => b.click());
      await page.waitForFunction((role) => active && world && game.side === role, role, { timeout: 120000 });
      await page.evaluate((id) => {
        cancelAnimationFrame(frame);
        window.requestAnimationFrame = () => 0;
        closeModal();
        realmVoice.stop();
        scoreStop();
        game.aiSeed = 83147;
        game.story.started = true;
        game.story.aimTip = game.story.shieldTip = true;
        game.actors = [];
        if (id === 'stud') {
          marchEnter();
          ensureMarchView(world);
        }
        const map = id === 'stud' ? 'march' : 'road',
          p = horsePastures.find((o) => o.id === id),
          observer = game.march || game;
        // Walk up the edge of the grazing ground through the normal gameplay tick.
        const start = openPasturePoint(p, p.x - 24, p.z - 2);
        Object.assign(observer, start);
        let total = 0;
        for (let i = 0; i < 200 && !horseWitnessActive(game); i++) {
          game.yaw = Math.atan2(observer.x - p.x, observer.z - p.z);
          keys.add('KeyW');
          step(0.04);
          gameTime += 0.04;
          total += 0.04;
        }
        keys.clear();
        if (!horseWitnessActive(game))
          throw Error('No encounter on approach: ' + JSON.stringify([observer.x, observer.z, p, start, total]));
        const r = game.horseRange,
          f = r.flight;
        window.quarryTest = {
          id,
          p,
          observer,
          start: [observer.x, observer.z],
          herdStart: Object.fromEntries(r.pastures[f.pasture].map((h) => [h.id, [h.x, h.z]])),
        };
        window.renderQuarry = () => {
          if (map === 'road') world.lod(observer.x, observer.z);
          world.display(game, gameTime, 0, 0, null);
          const art = world.rangeArt,
            dragon = world.sargat.rig;
          if (
            f.witness &&
            (!art?.prey ||
              !dragon.g.visible ||
              !art.prey.visible ||
              !art.group.parent ||
              world.weapon.visible ||
              !document.getElementById('play').classList.contains('horse-witness'))
          )
            throw Error('Witness subjects, camera or HUD missing');
          return { art, dragon };
        };
        window.goQuarry = (name, progress) => {
          let f = game.horseRange.flight;
          for (let i = 0; i < 720 && (f?.stage !== name || f.elapsed / f.duration < progress); i++) {
            gameTime += 0.02;
            step(0.02);
            f = game.horseRange.flight;
          }
          if (f?.stage !== name) throw Error('Encounter stalled waiting for ' + name + ': ' + f?.stage);
          const { art, dragon } = renderQuarry();
          const h = game.horseRange.pastures[f.pasture].find((h) => h.id === f.target);
          const proj = (x, y, z) => {
            const p = new THREE.Vector3(x, y, z).project(world.camera);
            return [p.x, p.y, p.z];
          };
          const horse = proj(h.x, rangeFloor(map, h.x, h.z) + 1, h.z);
          const predator = proj(f.x, f.y + 1.75, f.z);
          const shade = world.sargat.shade;
          const scene = map === 'march' ? world.marchView.scene : world.scene;
          return {
            stage: f.stage,
            age: f.elapsed / f.duration,
            hp: game.health,
            range: rangeDist(h, f),
            cameraHorse: horse,
            cameraDragon: predator,
            tailTip: dragon.tail
              .at(-1)
              .localToWorld(new THREE.Vector3(0, 0, -0.5))
              .project(world.camera)
              .toArray(),
            nose: dragon.head
              .localToWorld(new THREE.Vector3(0, 0.08, 1))
              .project(world.camera)
              .toArray(),
            rear: f.impactRear,
            shade: shade.visible,
            correctScene: art.group.parent === scene && dragon.g.parent === art.group,
            grip: dragon.gripTip?.distanceTo(dragon.gripTarget),
            pieces: h.pieces?.map(({ x, y, z }) => [x, y, z]),
            meshParts: art.prey.userData.parts.map((n) => [n.children.length, n.position.toArray()]),
            extras: game.horseRange.pastures[f.pasture].filter((o) => o.id !== h.id && o.fear > 0).length,
          };
        };
      }, pasture);
      const centered = (point) =>
        point[2] > -1 && point[2] < 1 && Math.abs(point[0]) < 1 && Math.abs(point[1]) < 1;
      const samples = {};
      for (const [phase, at] of [
        ['watch', 0.63],
        ['stalk', 0.45],
        ['dive', 0.55],
        ['pin', 0.63],
        ['tear', 0.66],
        ['rise', 0.27],
      ]) {
        const s = await page.evaluate(([phase, at]) => goQuarry(phase, at), [phase, at]);
        samples[phase] = s;
        assert(s.correctScene && centered(s.cameraHorse), JSON.stringify({ role, phase, s }));
        if (phase !== 'watch') assert(centered(s.cameraDragon), JSON.stringify({ role, phase, s }));
        if (phase === 'stalk' || phase === 'dive')
          assert(centered(s.tailTip) && centered(s.nose), JSON.stringify({ phase, role, s }));
        if (phase === 'pin') {
          assert(s.rear < -1.9 && s.rear > -4 && s.extras >= 1, JSON.stringify(s));
          assert(s.grip < 0.42, JSON.stringify(s));
          await page.keyboard.press('k');
          const saved = await page.evaluate(() => JSON.parse(localStorage.getItem(saveKey())));
          const restored = await page.evaluate((record) => {
            if (!valid(record) || !horseWitnessActive(record)) return false;
            game = record;
            return game.horseRange.flight.stage === 'pin';
          }, saved);
          assert(restored, 'a manual save must resume the actual grip');
        }
        if (phase === 'tear') {
          assert.equal(s.pieces?.length, 3);
          assert(s.meshParts.every(([children]) => children > 0));
          assert(Math.hypot(...s.pieces[1].map((x, j) => x - s.pieces[2][j])) > 1.1);
        }
        if (shots && role === 2)
          await page.screenshot({ path: resolve(shots, 'hunt-' + phase + '.jpg'), type: 'jpeg', quality: 86 });
      }
      const result = await page.evaluate(() => {
        for (let i = 0; i < 250 && horseWitnessActive(game); i++) {
          gameTime += 0.02;
          step(0.02);
        }
        const r = game.horseRange,
          p = game.march || game;
        const copy = structuredClone(game);
        copy.horseRange.pastures[Object.keys(r.pastures)[0]][0].x = null;
        const legacy = structuredClone(game);
        delete legacy.horseRange;
        return {
          witness: r.witnessed,
          count: r.kills,
          still: Math.hypot(p.x - quarryTest.start[0], p.z - quarryTest.start[1]),
          valid: valid(game),
          bad: valid(copy),
          legacy: valid(legacy),
          dun: r.firstPrey.pasture !== 'stud' || r.firstPrey.coat === 2,
          chapter: game.story.entries.filter((x) => x[0] === 'Тень над табуном').length,
        };
      });
      assert.deepEqual(result, {
        witness: true,
        count: 1,
        still: 0,
        valid: true,
        bad: false,
        legacy: true,
        dun: true,
        chapter: 1,
      });
      if (role === 2) {
        const continued = await page.evaluate(() => {
          // Test the durable lookout ending during the next independent patrol.
          game.northernRoad ||= {};
          game.northernRoad.riderEnd = 'post';
          const r = game.horseRange,
            live = r.pastures.stud.find((h) => !h.pieces),
            start = [live.x, live.z];
          // The player stays by the stud. Subsequent hunts run from perception and never take their camera.
          let repeats = 0,
            classes = new Set(),
            patrolSeen = false,
            sighted = false,
            rear = null;
          for (let i = 0; i < 6000; i++) {
            const f = r.flight;
            if (f?.stage === 'patrol') {
              patrolSeen = true;
              sighted ||= r.pastures[f.pasture].some((h) => birdSeesHorse(f.map, f, h));
            }
            if (f?.sighting) {
              const o = f.sighting;
              sighted ||= birdSeesHorse(f.map, o, { x: o.hx, z: o.hz });
            }
            if (f) classes.add(f.stage);
            if (f?.impactRear < 0 && r.kills === 2) rear = f.impactRear;
            if (r.witnessed && horseWitnessActive(game)) repeats++;
            horseRangeTick(game, 0.04);
            if (r.kills === 2 && r.flight.stage === 'rise') break;
          }
          const q = { x: 0, y: 200, z: 0, yaw: 0 },
            target = { x: 0, z: -20, pieces: null };
          const behindInvisible = !birdSeesHorse('march', q, target);
          const buried = { x: live.x - 3, z: live.z - 3, y: marchFloor(live.x - 3, live.z - 3) - 3, yaw: Math.PI / 4 };
          const hillInvisible = !birdSeesHorse('march', buried, live);
          return {
            second: r.kills,
            alarms: r.alarms,
            repeats,
            patrolSeen,
            sighted,
            rear,
            modes: [...classes],
            behindInvisible,
            hillInvisible,
            walked: Math.hypot(live.x - start[0], live.z - start[1]),
          };
        });
        assert.equal(continued.second, 2, JSON.stringify(continued));
        assert(
          continued.alarms >= 1 &&
            continued.walked > 1 &&
            continued.rear < -1.9 &&
            continued.patrolSeen &&
            continued.sighted,
          JSON.stringify(continued),
        );
        assert(continued.behindInvisible && continued.hillInvisible && continued.repeats === 0, JSON.stringify(continued));
        console.log('Herd AI', JSON.stringify(continued));
      }
      console.log(
        'First meeting',
        role,
        JSON.stringify(
          Object.fromEntries(
            Object.entries(samples).map(([k, s]) => [
              k,
              { horse: s.cameraHorse, dragon: s.cameraDragon, gap: s.grip, quarters: s.pieces?.length },
            ]),
          ),
        ),
      );
      await page.evaluate(() => menu());
    }
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
};
