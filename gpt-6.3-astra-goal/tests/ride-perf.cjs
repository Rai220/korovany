// Real frame intervals across an entire ambush, including the cold charge,
// material transitions, near-field hunters, missed shots and the last bend.
const { testPage } = require('./browser.cjs');
const { writeFileSync } = require('node:fs');
testPage(
  async ({ page: p, assert, shot }) => {
    const all = [];
    for (const mode of (process.env.MODES || 'auto,eco').split(',')) {
      await p.click('#graphics');
      await p.click('[data-action="render-' + mode + '"]');
      await p.waitForFunction(() => materialBudget.tier === materialBudget.desired());
      await p.click('[data-action=back]');
      await p.click('#chase');
      await p.waitForTimeout(140);
      await shot('board-' + mode);
      await p.click('[data-action=raid-2-0]');
      await p.waitForFunction(() => game?.saga?.run && game.prompt?.kind === 'takeRaid');
      await p.keyboard.press('e');
      await p.waitForFunction(() => !!game.mount);
      await p.waitForTimeout(660);
      await p.keyboard.down('w');
      const result = await p.evaluate(async () => {
        const c = renderer.getContext();
        const ext = c.getExtension('WEBGL_debug_renderer_info');
        const gpu = ext ? c.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
        const sample = [],
          calls = [],
          dimensions = new Set(),
          hits = [],
          rays = new Set();
        let last = performance.now(),
          start = last,
          seq = displayClock.frames,
          slow = 0;
        const tap = (k) => {
          ui.press(k);
          delete ui.keys[k];
        };
        let afterSeen = 0;
        while (game.saga.run && !ui.screen) {
          await new Promise(requestAnimationFrame);
          if (performance.now() - start > 61000) throw Error('stalled');
          if (seq === displayClock.frames) continue;
          const t = performance.now(),
            dt = t - last;
          sample.push(dt);
          last = t;
          seq = displayClock.frames;
          if (dt > 55) {
            slow++;
            if (hits.length < 12) hits.push([+game.p.rideMeters.toFixed(1), Math.round(dt)]);
          }
          calls.push(cinema.metrics.calls);
          const surface = lowDetail ? renderer.domElement : cinema.main;
          dimensions.add(surface.width + 'x' + surface.height);
          rays.add(cinema.metrics.traced);
          const q = game.saga,
            a = q.gateAhead();
          const next = q.target();
          if (a?.a.kind === 'fire' && a.delta < 4.2) tap('Space');
          if (next && !q.cool && !q.throw) {
            if (afterSeen === 0) afterSeen = t;
            if (t - afterSeen > 148) {
              tap('KeyJ');
              afterSeen = 0;
            }
          } else afterSeen = 0;
          if (game.prompt?.kind === 'deliverRaid') tap('KeyE');
        }
        const quant = (values, x) =>
          values.slice().sort((a, b) => a - b)[Math.round((values.length - 1) * x)];
        const r = game.saga.book.result;
        return {
          gpu,
          mode: budget.preset,
          cap: budget.limit,
          view: [innerWidth, innerHeight],
          win: r?.win,
          health: game.p.health,
          load: r?.load,
          hooked: r?.kills,
          gates: r?.gates,
          rendered: sample.length,
          elapsedMs: Math.round(last - start),
          fps: +((1000 * sample.length) / (last - start)).toFixed(2),
          msP50: +quant(sample, 0.5).toFixed(1),
          msP95: +quant(sample, 0.95).toFixed(1),
          msP99: +quant(sample, 0.99).toFixed(1),
          over55: slow,
          firstSlowFrames: hits,
          drawsMedian: quant(calls, 0.5),
          resolutions: [...dimensions],
          trace: [...rays],
          gl: c.getError(),
        };
      });
      await p.keyboard.up('w');
      await shot('verdict-' + mode);
      console.log(JSON.stringify(result));
      all.push(result);
      if (process.env.PROFILE) writeFileSync(process.env.PROFILE, JSON.stringify(all, null, 2) + '\n');
      assert.equal(result.gl, 0);
      assert.equal(result.mode, mode);
      assert.ok(result.win);
      await p.click('[data-action=menu]');
    }
  },
  { viewport: { width: 1440, height: 900 } }
);
