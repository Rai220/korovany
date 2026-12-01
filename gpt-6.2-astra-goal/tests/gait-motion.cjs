'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

module.exports = async function checkGait(browser, url = process.env.GAME_URL || pathToFileURL(path.resolve(__dirname, '../index.html')).href) {
  const page = await browser.newPage({ viewport: { width: 960, height: 640 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(120000);
  try {
    await page.goto(url);
    await page.locator('#begin:enabled').click();
    await page.waitForFunction(() => active && world.renderer.info.render.frame > 0);
    await page.evaluate(() => {
      cancelAnimationFrame(frame);
      window.requestAnimationFrame = () => 0;
      closeModal();
      realmVoice.stop();
      scoreStop();
      keys.clear();
      game.aiSeed = 49271;
      game.story.started = true;
      game.actors = [];
      Object.assign(game.wagon, convoyRoad(80), { listening: 30, cool: 0, convoy: null });
      const start = convoyRoad(22);
      // Keep a visible target on the clear straight. An alerted convoy guard pursues faster.
      Object.assign(game, { x: start.x + 9, z: start.z, yaw: Math.PI / 2, pitch: 0 });
      const guard = actor('escort', 'hostile', start.x, start.z, 'escort');
      guard.angle = start.angle;
      fieldMind(guard).pace = .92;
      world.display(game, gameTime, 0, 0, null);
      const model = world.actors.get(guard.id);
      const bones = ['l','r'].map(side => ['thigh','calf','foot','ball'].map(name =>
        model.userData.skeleton.getBoneByName(name + '_' + side)));
      const dt = 1 / 60;
      let previousFeet;
      window.gaitStep = (count, running) => {
        game.wagon.convoy = running ? { alarm: true } : null;
        const rows = [];
        for (let i = 0; i < count; i++) {
          gameTime += dt;
          game.x = guard.x + 9;
          game.z = guard.z;
          stepActors(dt);
          model.rotation.y = guard.angle;
          model.position.set(guard.x, walkingSurface(guard.x, guard.z), guard.z);
          world.camera.position.set(game.x, model.position.y + 1.55, game.z);
          animateCastActor(model, guard, gameTime, false);
          const space = bones.map(leg => leg.map(bone => bone.getWorldPosition(new THREE.Vector3())));
          const local = space.map(leg => leg.map(v => model.worldToLocal(v.clone())));
          const toes = space.map(leg => leg[3]);
          const grounds = toes.map(v => walkingSurface(v.x, v.z));
          const slips = [];
          for (let foot = 0; foot < 2; foot++) {
            if (!previousFeet || toes[foot].y - grounds[foot] >= .04 || previousFeet[foot].height >= .04) continue;
            const old = previousFeet[foot].point;
            slips.push(Math.hypot(toes[foot].x - old.x, toes[foot].z - old.z) / dt);
          }
          previousFeet = toes.map((point, j) => ({ point, height: point.y - grounds[j] }));
          rows.push({
            state: model.userData.state,
            speed: guard.gaitSpeed,
            knees: local[0][1].x - local[1][1].x,
            ankles: local[0][2].x - local[1][2].x,
            hips: local[0][0].x - local[1][0].x,
            lowest: Math.min(...previousFeet.map(f => f.height)),
            highest: Math.max(...previousFeet.map(f => f.height)),
            slips,
            phase: model.userData.action.time / model.userData.action.getClip().duration,
          });
        }
        return rows;
      };
      window.gaitFrame = (running, phase, angle) => {
        for (let i = 0; i < 160; i++) {
          const row = gaitStep(1, running)[0];
          if (row.phase >= phase && row.phase < phase + .045) break;
        }
        const focus = model.position.clone();
        const orbit = guard.angle + angle;
        const camera = new THREE.PerspectiveCamera(33, world.camera.aspect, world.camera.near, world.camera.far);
        camera.position.set(focus.x + Math.sin(orbit) * 3.6, focus.y + 1.05, focus.z + Math.cos(orbit) * 3.6);
        camera.lookAt(focus.x, focus.y + .91, focus.z);
        camera.updateProjectionMatrix();
        world.hideHands();
        world.skyMesh.position.copy(camera.position);
        const shadow = model.userData.groundShadow;
        shadow.position.set(focus.x, focus.y + .026, focus.z);
        drawCountryFrame(world, camera);
        return world.renderer.domElement.toDataURL('image/png').split(',')[1];
      };
    });
    for (const name of ['walk', 'run']) {
      const running = name === 'run';
      const all = await page.evaluate(run => gaitStep(160, run), running);
      const rows = all.slice(33).filter(row => row.state === name);
      assert.ok(rows.length >= 100, 'Actual pursuing guard never reached ' + name + ': ' + JSON.stringify(all.at(-1)));
      const quant = (a, fraction) => a.sort((x,y) => x-y)[Math.floor((a.length-1) * fraction)];
      const measure = {
        minKnee: Math.min(...rows.map(r => r.knees)), minAnkle: Math.min(...rows.map(r => r.ankles)),
        kneeToHip: quant(rows.map(r => r.knees / r.hips), .1),
        minSole: Math.min(...rows.map(r => r.lowest)), maxSwing: Math.max(...rows.map(r => r.highest)),
        loadedSamples: rows.flatMap(r => r.slips).length,
        medianSlip: quant(rows.flatMap(r => r.slips), .5),
        actualSpeed: quant(rows.map(r => r.speed), .5),
      };
      console.log('Pursuing guard ' + name, JSON.stringify(measure));
      if (process.env.SHOTS) {
        await fs.mkdir(process.env.SHOTS, { recursive: true });
        for (const [phase, angle, label] of [[.17,.03,'front-contact'],[.45,.48,'swing'],[.72,.03,'other-contact']]) {
          const data = await page.evaluate(([run,p,a]) => gaitFrame(run,p,a), [running,phase,angle]);
          await fs.writeFile(path.join(process.env.SHOTS,'gait-' + name + '-' + label + '.png'), Buffer.from(data,'base64'));
        }
      }
      if (!process.env.GAIT_BASELINE) {
        assert.ok(measure.minKnee > .095 && measure.kneeToHip > .57, 'Knees collapse toward each other');
        assert.ok(measure.minAnkle > .048 && measure.minSole > -.037, 'Crossed boot lanes or sole below road');
        assert.ok(measure.loadedSamples > 16 && measure.medianSlip < .095, 'Supporting boot moves across the ground');
        assert.ok(measure.maxSwing > (running ? .14 : .075), 'Swing foot never clears ground');
      }
    }
    const sentinel = await page.evaluate(() => {
      const model = creatureModel('sentinel');
      const data = { kind: 'sentinel', id: 4, hp: 60, x: 0, z: 0, yaw: 0, walk: true, windup: 0 };
      let low = Infinity, wide = Infinity, swing = 0;
      for (let i = 0; i < 150; i++) {
        data.z += 1.22 / 60;
        poseCreature(model, data, i / 60);
        if (i < 30) continue;
        const feet = model.userData.parts.limbs.map(leg =>
          [[-.439,-.045],[-.476,.135]].map(([y,z]) => leg.ankle.localToWorld(new THREE.Vector3(leg.side * .02,y,z))));
        const y = feet.map(f => Math.min(...f.map(p => p.y)));
        wide = Math.min(wide, Math.abs(feet[0][0].x - feet[1][0].x));
        low = Math.min(low, ...y);
        swing = Math.max(swing, ...y);
      }
      return { low, wide, swing };
    });
    console.log('Crypt sentinel', JSON.stringify(sentinel));
    if (!process.env.GAIT_BASELINE) assert.ok(sentinel.low > -.007 && sentinel.wide > .25 && sentinel.swing > .045);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
};

if (require.main === module) (async () => {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({
    executablePath: process.env.BROWSER_EXECUTABLE,
    args: ['--enable-unsafe-swiftshader'],
  });
  try {
    await module.exports(browser);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
