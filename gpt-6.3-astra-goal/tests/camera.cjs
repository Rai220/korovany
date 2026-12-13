// Camera measurements use rendered view matrices. One test keeps aim fixed
// while attackers trade focus. The other only issues actual combat inputs.
const fs = require('node:fs');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { testPage } = require('./browser.cjs');
async function trace(baseline) {
  let data;
  await testPage(
    async ({ page, assert }) => {
      data = await page.evaluate((baseline) => {
        ui.audio.on = false;
        ui.start(3, trialState(2));
        const g = game,
          p = g.p,
          d = g.duel,
          n = g.trial.rival;
        const hz = 60,
          dt = 1 / hz;
        const res = {};
        const sample = (name, frames, fn) => {
          const A = [];
          let eye, last, lastFov;
          for (let i = 0; i < frames; i++) {
            clock += dt;
            if (!fn(i, i * dt)) break;
            const l = camera.quaternion.clone();
            const t = camera.position.clone();
            const apex = n.hp > 0 ? vec(n.x, surface(n.x, n.z) + 1, n.z).project(camera) : null;
            A.push([
              i / hz,
              eye ? eye.distanceTo(t) : 0,
              last ? (last.angleTo(l) * 180) / PI : 0,
              abs((lastFov || camera.fov) - camera.fov),
              p.health,
              n.hp,
              g.s.yaw,
              g.s.pitch,
              apex?.x || 0,
              apex?.y || 0,
              g.duel.move,
              d.draw,
              n.intent,
              g.dodge,
            ]);
            eye = t;
            last = l;
            lastFov = camera.fov;
          }
          const summary = (j) => {
            const a = A.slice(1)
              .map((r) => r[j])
              .sort((a, b) => a - b);
            return [0.5, 0.95, 0.99, 1].map((q) => +a[Math.floor(q * (a.length - 1))].toFixed(4));
          };
          res[name] = {
            frames: A.length,
            health: A.at(-1)[4],
            foe: A.at(-1)[5],
            metres: summary(1),
            degrees: summary(2),
            fov: summary(3),
            abrupt: A.filter((q) => q[2] > 3).length,
            offscreen: A.filter((q) => Math.abs(q[8]) > 0.96 || Math.abs(q[9]) > 0.96).length,
            rolls: g.duel.events.rolls || 0,
            ripostes: g.duel.events.ripostes,
          };
        };
        const tap = (k) => {
          ui.press(k);
          delete ui.keys[k];
        };
        const o = [p.x, p.z, g.s.yaw];
        n.stun = 44;
        d.draw = 1;
        d.keep = 6;
        g.lockedEnemy = null;
        const b = { ...n, id: 211 };
        sample('free', 280, (i, t) => {
          g.s.time += dt;
          const q = i % 54 < 27 ? n : b;
          const a = o[2] + (q === n ? -0.861 : 1.2);
          q.x = o[0] + sin(a) * 2.34;
          q.z = o[1] + cos(a) * 2.34;
          d.focus = q;
          d.tilt = Math.max(0, 1 - (i % 27) / 9);
          g.shake = 0.181 * d.tilt;
          g.updateCamera(dt);
          if (typeof frameBlade === 'function') frameBlade(g, dt);
          return true;
        });
        g.trial.again(g);
        // Older rematches lost the campaign bonus array when resetting the yard.
        // Restore empty bonuses there only, so the same parry input can finish.
        if (baseline) g.s.errands ??= [0, 0, 0, 0];
        if (!g.s.errands) throw Error('Lost bonuses on rematch');
        let guarded = false,
          lastHold = 0;
        sample('marshal', 2880, (i, t) => {
          if (ui.screen) return false;
          const d = g.duel;
          ui.keys = {};
          const tell = n.delay > 0 && n.intent;
          if (tell && n.delay < 0.158 && !guarded && !d.action?.finish) {
            if (n.bypass) tap('KeyX');
            else {
              tap('KeyF');
              lastHold = t + 0.272;
            }
            guarded = true;
          }
          if (!tell) guarded = false;
          if (t < lastHold && d.counter <= 0) ui.keys.KeyF = true;
          if (g.prompt?.kind === 'execute') tap('KeyE');
          else if (d.counter > 0.04 && !d.buffer && !d.action && g.dodge < 0.162) tap('KeyJ');
          g.tick(dt);
          return true;
        });
        ui.screen = 'hold';

        return res;
      }, baseline);
      console.log(baseline ? 'Before' : 'Camera', JSON.stringify(data));
      assert.equal(data.marshal.foe, 0);
      if (baseline) return;
      assert.equal(data.free.abrupt + data.marshal.abrupt, 0);
      assert.ok(data.free.degrees[1] < 0.63 && data.free.degrees[3] < 1.58);
      assert.ok(data.free.metres[3] < 0.163);
      assert.ok(data.marshal.degrees[3] < 2.53 && data.marshal.metres[3] < 0.38);
      assert.equal(data.marshal.offscreen, 0);
      assert.ok(data.marshal.rolls > 0 && data.marshal.ripostes > 0);
    },
    { viewport: { width: 1098, height: 610 } }
  );
  return data;
}
(async () => {
  const url = process.env.GAME_URL;
  const report = { hz: 60, quantiles: [0.5, 0.95, 0.99, 1] };
  if (process.argv[2]) {
    process.env.GAME_URL = pathToFileURL(resolve(process.argv[2], 'index.html')).href;
    report.before = await trace(true);
    if (url) process.env.GAME_URL = url;
    else delete process.env.GAME_URL;
  }
  report.after = await trace(false);
  if (process.env.PROFILE) fs.writeFileSync(process.env.PROFILE, JSON.stringify(report, null, 2) + '\n');
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
