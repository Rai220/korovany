// In-engine character portraits for the trial selector. Render the same
// rig, shader and stance used on the field. No network or artwork service.
const { testPage, root } = require('../../tests/browser.cjs');
const { mkdirSync, writeFileSync } = require('node:fs');
const path = require('node:path');
testPage(
  async ({ page }) => {
    const where = process.env.TRIAL_PORTRAITS || path.join(root, 'assets/arena');
    mkdirSync(where, { recursive: true });
    for (const i of [0, 1, 2]) {
      const portraits = await page.evaluate(
        ([i, proof]) => {
          ui.start(3, trialState(i));
          if (ui.audio.on) ui.audio.toggle();
          const g = game,
            trial = g.trial,
            c = trial.stage,
            r = trial.rival,
            a = g.actors.get(r);
          ui.screen = 'pose';
          const out = [];
          clock = 3.337;
          g.s.time = 3.337;
          rizzi.root.visible = false;
          g.actors.get(g.p).contact.visible = false;
          const y = surface(r.x, r.z);
          const f = new T.DirectionalLight(0xffddba, 1.734);
          const key = new T.DirectionalLight(0xbfd6ff, 2.192);
          world.root.add(f, f.target, key, key.target);
          const choices = [
            [
              [0.644, 1.751, 1.639, 'slash', 0.261],
              [-0.448, 1.76, 1.493, 'lunge', 0.281],
              [0.111, 1.59, 1.254, 'slash', 0.528],
            ],
            [
              [0.321, 1.583, 1.573, 'lunge', 0.276],
              [-0.331, 1.511, 1.339, 'slash', 0.095],
              [-0.438, 1.624, 1.413, 'slash', 0.4],
            ],
            [
              [0.238, 1.807, 1.614, 'lunge', 0.147],
              [-0.781, 1.803, 1.729, 'weight', 0.231],
              [0.451, 1.827, 1.521, 'weight', 0.31],
            ],
          ];
          const select = [1, 0, 0];
          const selected = proof ? [0, 1, 2] : [select[i]];
          for (const idx of selected) {
            const [angleOffset, h, camHeight, move, t] = choices[i][idx];
            const yaw = r.yaw + angleOffset;
            const p = (a, y, len) =>
              vec(r.x + sin(yaw + a) * len, h + y + surface(r.x, r.z), r.z + cos(yaw + a) * len);
            camera.fov = 24;
            camera.position.copy(p(0, camHeight - h, 2.93));
            camera.lookAt(p(0, 0, 0));
            camera.updateProjectionMatrix();
            camera.updateMatrixWorld();
            f.position.copy(p(-0.88, 0.33, 2.77));
            f.target.position.copy(p(0, 0, 0));
            key.position.copy(p(2.62, 1.337, 2.75));
            key.target.position.copy(p(0, 0, 0));
            r.delay = 1 - t;
            r.windup = 1;
            r.intent = move;
            r.fight = 2;
            a.root.updateMatrixWorld(true);
            a.pose(0, 0, 0);
            poseRival(r, a, 1, 1);
            surfaceDetail(a.rig, 1);
            world.update(g.p, 3.4);
            drawScene();
            out.push([
              c.model + (proof ? idx : '') + '.webp',
              $('scene').toDataURL('image/webp', 0.954).split(',')[1],
            ]);
          }
          return out;
        },
        [i, !!process.env.TRIAL_PORTRAITS]
      );
      for (const [name, webp] of portraits) {
        writeFileSync(path.join(where, name), Buffer.from(webp, 'base64'));
        console.log(name, webp.length);
      }
    }
  },
  { viewport: { width: 860, height: 676 }, deviceScaleFactor: 1 }
);
