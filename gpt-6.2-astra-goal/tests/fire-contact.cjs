'use strict';
const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

module.exports = async function testFireContact(browser, url) {
  const page = await browser.newPage({ viewport: { width: 980, height: 680 } });
  page.setDefaultTimeout(150000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (message) => {
    if (
      message.type() === 'error' &&
      /THREE\.WebGLProgram|shader error|failed to (compile|link)|VALIDATE_STATUS|LINK_STATUS/i.test(
        message.text(),
      )
    )
      errors.push(message.text());
  });
  try {
    await page.goto(url || process.env.GAME_URL || pathToFileURL(resolve(__dirname, '../index.html')).href);
    await page.locator('#begin:enabled').click({ timeout: 120000 });
    await page
      .waitForFunction(() => active && world && world.renderer.info.render.frame > 0)
      .catch(async (error) => {
        const status = await page.evaluate(() => ({
          active: typeof active === 'undefined' ? null : active,
          world: typeof world !== 'undefined' && !!world,
          frames: typeof world !== 'undefined' && world?.renderer.info.render.frame,
          notice: document.getElementById('menu-error')?.textContent,
        }));
        throw Error('Opening renderer timed out: ' + JSON.stringify({ status, errors }), { cause: error });
      });
    const result = await page.evaluate(() => {
      cancelAnimationFrame(frame);
      window.requestAnimationFrame = () => 0;
      closeModal();
      scoreStop();
      realmVoice.stop();
      keys.clear();
      game.horseRange ||= newHorseRange(game);
      Object.assign(game.horseRange, { witnessed: true, cooldown: 999 });
      game.story.started = game.story.aimTip = game.story.shieldTip = true;
      game.actors = [];
      game.air = game.vy = game.evade = game.blockTime = 0;
      const g = game,
        d = wakeDragon(),
        report = { rendered: {} };
      function verifyDraw(mesh, stage) {
        const prior = mesh.onAfterRender;
        const record = { draws: 0, linked: false };
        mesh.onAfterRender = function (renderer, scene, camera, geometry, material, group) {
          prior.call(this, renderer, scene, camera, geometry, material, group);
          if (camera !== world.camera) return;
          record.draws++;
          const gl = renderer.getContext(),
            program = renderer.properties.get(material).currentProgram?.program;
          record.linked ||= !!program && gl.getProgramParameter(program, gl.LINK_STATUS);
        };
        try {
          world.display(g, gameTime, 0, 0, null);
        } finally {
          mesh.onAfterRender = prior;
        }
        report.rendered[stage] = record;
      }
      function lookAt(x, y, z) {
        g.yaw = Math.atan2(g.x - x, g.z - z);
        g.pitch = Math.atan2(y - walkingSurface(g.x, g.z) - g.air - 1.71, Math.hypot(g.x - x, g.z - z));
      }
      Object.assign(d, {
        x: 98.9,
        z: 119.1,
        yaw: Math.PI,
        aim: Math.PI,
        anim: 7.1,
        hp: d.maxHp,
        engaged: true,
        phase: 1,
        lift: 0,
        mode: 'flame',
        span: 1.65,
        left: 0.825,
        breathRange: 7,
      });
      d.breathHeight = walkingSurface(d.x, d.z - 10) + 1.15;
      const ray = dragonFirePath(d);
      const axial = (at, side = 0) => {
        g.x = ray.x + ray.sn * at + ray.cs * side;
        g.z = ray.z + ray.cs * at - ray.sn * side;
      };
      const setup = (hp = 100) =>
        Object.assign(g, {
          health: hp,
          stamina: 100,
          air: 0,
          blockTime: 0,
          evade: 0,
          bleed: 0,
          hits: 3,
          arm: 'whole',
          leg: 'whole',
          eye: 'whole',
        });
      setup();
      axial(Math.min(6, ray.len * 0.65));
      lookAt(ray.x, ray.y, ray.z);
      drawDragon(world, g, gameTime);
      verifyDraw(world.sargat.jet, 'breath');
      const actualMouth = world.sargat.rig.head.localToWorld(dragonMouthTip.clone());
      report.muzzle = actualMouth.distanceTo(new THREE.Vector3(ray.x, ray.y, ray.z));
      report.jetMuzzle = world.sargat.jet.position.distanceTo(actualMouth);
      g.evade = 0.3;
      sampleDragonMove(d, 0.02);
      report.shortContact = 100 - g.health;
      for (let i = 0; i < 24; i++) sampleDragonMove(d, 0.02);
      report.direct = 100 - g.health;
      report.noTrauma = [g.arm, g.leg, g.eye, g.bleed, g.hits];
      report.hud =
        !$('burn-call').hidden &&
        $('burn-call').textContent.includes('ожог') &&
        Number($('fire-glare').style.opacity) > 0;
      setup();
      g.blockTime = 0.3;
      for (let i = 0; i < 25; i++) sampleDragonMove(d, 0.02);
      report.front = 100 - g.health;
      report.stamina = g.stamina;
      g.yaw += Math.PI;
      setup();
      g.blockTime = 0.3;
      for (let i = 0; i < 25; i++) sampleDragonMove(d, 0.02);
      report.back = 100 - g.health;
      setup();
      axial(5, ray.width + 1.4);
      for (let i = 0; i < 25; i++) sampleDragonMove(d, 0.02);
      report.side = 100 - g.health;
      setup();
      axial(5);
      g.air = 8;
      sampleDragonMove(d, 0.02);
      report.above = 100 - g.health;
      // Introduce an opaque two-metre test wall on the live arena's collision grid.
      setup();
      axial(6);
      const free = world.free;
      world.free = function (x, z, r) {
        const f = (x - ray.x) * ray.sn + (z - ray.z) * ray.cs;
        return !(f > 2.7 && f < 4.7) && free.call(this, x, z, r);
      };
      try {
        report.coverLen = dragonFirePath(d).len;
        sampleDragonMove(d, 0.02);
        report.cover = 100 - g.health;
      } finally {
        world.free = free;
      }
      setup();
      Object.assign(d, { mode: 'brand', markX: 98.9, markZ: 108, span: 1.32, left: 0.4 });
      g.x = d.markX;
      g.z = d.markZ;
      sampleDragonMove(d, 0.2);
      report.warning = 100 - g.health;
      Object.assign(d, {
        mode: 'cast',
        span: 0.93,
        left: 0.45,
        castX: 98.9,
        castZ: 117,
        castY: walkingSurface(98.9, 117) + 6,
        struck: false,
        impactLift: 0,
      });
      const o = dragonOrbFlight(d);
      g.x = o.x + 4.8;
      g.z = o.z + 2.7;
      g.air = Math.max(0, o.y - walkingSurface(g.x, g.z) - 1.71);
      lookAt(o.x, o.y, o.z);
      verifyDraw(world.sargat.orb, 'orb');
      g.x = o.x;
      g.z = o.z;
      g.air = o.y - walkingSurface(o.x, o.z) - 1;
      sampleDragonMove(d, 0.02);
      report.orb = [100 - g.health, d.mode, d.impactLift];
      setup();
      Object.assign(d, { mode: 'impact', span: 0.58, left: 0.23, markX: g.x, markZ: g.z, impactLift: 0 });
      g.x = d.markX + 5;
      lookAt(d.markX, walkingSurface(d.markX, d.markZ) + 0.65, d.markZ);
      drawDragon(world, g, gameTime);
      verifyDraw(world.sargat.groundFlames.children[0], 'ground');
      sampleDragonMove(d, 0.02);
      report.outside = 100 - g.health;
      g.x = d.markX;
      sampleDragonMove(d, 0.04);
      report.lateImpact = 100 - g.health;
      g.air = 8;
      sampleDragonMove(d, 0.04);
      report.jumpImpact = 100 - g.health;
      d.engaged = false;
      d.mode = 'perch';
      setup();
      const camp = fieldHearths.find((site) => site.map === 'country');
      g.x = camp.x;
      g.z = camp.z;
      world.display(g, gameTime, 0, 0, null);
      report.campFree = world.free(g.x, g.z, 0.31);
      const hearth = world.scene.userData.hearths.get(camp.id);
      report.visible =
        hearth.group.visible && hearth.flame.visible && hearth.flame.geometry.attributes.position.count > 0;
      const tick = (secs) => {
        for (let n = 0; n < Math.round(secs * 50); n++) {
          gameTime += 0.02;
          step(0.02);
        }
      };
      tick(0.5);
      report.camp = 100 - g.health;
      setup();
      g.air = 2.4;
      fieldFireTick(g, 0.2);
      report.jumpCamp = 100 - g.health;
      g.air = 0;
      g.x = camp.x + 2.4;
      const safe = g.health;
      tick(0.8);
      report.exited = g.health === safe && $('burn-call').hidden;
      g.inside = 'mill';
      g.roomX = 3.29;
      g.roomZ = 1.8;
      g.air = 0;
      world.display(g, gameTime, 0, 0, null);
      report.roomReach = roomFree('mill', g.roomX, g.roomZ, bodyRadius(g));
      const before = g.health;
      tick(0.25);
      report.fireplace = before - g.health;
      g.roomX = 2.3;
      const sheltered = g.health;
      tick(0.2);
      report.bench = sheltered - g.health;
      g.inside = null;
      marchEnter();
      const north = fieldHearths.find((site) => site.map === 'march');
      Object.assign(g.march, { x: north.x, z: north.z });
      g.air = 0;
      world.display(g, gameTime, 0, 0, null);
      report.northFree = marchLocalFree(north.x, north.z, 0.31);
      const northernHp = g.health;
      tick(0.3);
      report.north = northernHp - g.health;
      const brazier = world.marchView.farlands.braziers[0];
      Object.assign(g.march, { x: brazier.x, z: brazier.z });
      g.northernRoad ||= {};
      g.northernRoad.lit = true;
      g.air = 0;
      const below = g.health;
      fieldFireTick(g, 0.2);
      report.belowBeacon = below - g.health;
      g.air = brazier.h - marchFloor(brazier.x, brazier.z);
      g.northernRoad.lit = false;
      fieldFireTick(g, 0.2);
      report.unlit = below - g.health;
      g.northernRoad.lit = true;
      fieldFireTick(g, 0.2);
      report.beacon = below - g.health;
      Object.assign(g.march, { x: north.x, z: north.z });
      g.air = 0;
      g.health = 0.05;
      fieldFireTick(g, 0.02);
      report.death = g.health;
      return report;
    });
    console.log(JSON.stringify({ fireContact: result, errors }));
    for (const key of ['breath', 'orb', 'ground']) {
      const record = result.rendered[key];
      assert.ok(record.draws > 0 && record.linked, key + ' missed the main-camera draw or GPU link');
    }
    assert.ok(result.muzzle < 0.0001 && result.jetMuzzle < 0.0001, 'Animated mouth and jet diverged');
    assert.ok(result.shortContact > 0 && result.direct > 8);
    assert.ok(result.front > 0 && result.front < result.direct * 0.7 && result.stamina < 100);
    assert.ok(Math.abs(result.back - result.direct) < 0.001);
    assert.deepEqual(result.noTrauma, ['whole', 'whole', 'whole', 0, 3]);
    assert.ok(result.hud);
    assert.deepEqual(
      [result.side, result.above, result.cover, result.warning, result.outside],
      [0, 0, 0, 0, 0],
    );
    assert.ok(result.coverLen < 3);
    assert.ok(result.orb[0] >= 12 && result.orb[1] === 'impact' && result.orb[2] > 1);
    assert.ok(result.lateImpact > 0 && result.jumpImpact === result.lateImpact);
    assert.ok(result.visible && result.campFree && result.northFree && result.roomReach);
    assert.ok(result.camp > 5 && result.exited && result.jumpCamp === 0);
    assert.ok(result.fireplace > 0 && result.bench === 0);
    assert.ok(result.north > 1 && result.beacon > 1 && result.unlit === 0 && result.belowBeacon === 0);
    assert.equal(result.death, 0);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
};
