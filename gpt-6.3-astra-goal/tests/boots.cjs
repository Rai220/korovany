// Inspect the actual weighted geometry of both boots. Neither ankle
// height nor root speed alone detects a floating or intersecting sole.
const { testPage } = require('./browser.cjs');
async function sampleBoots({ page, start }) {
  await start(3);
  await page.keyboard.press('t');
  const report = await page.evaluate(() => {
    if (ui.audio.on) ui.audio.toggle();
    const g = game,
      p = g.p,
      c = rizzi.motion,
      A = rizzi.avatar,
      root = rizzi.root;
    g.opening?.stop(g);
    g.s.nextEvent = 1e5;
    const armour = rizzi.armour;
    const soleIDs = ['leftFoot', 'rightFoot'].map((id) => {
      const bone = A.vrm.humanoid.getRawBoneNode(id);
      const index = armour.skeleton.bones.indexOf(bone),
        seen = new Map();
      const a = armour.geometry.attributes;
      for (let j = 0; j < a.position.count; j++) {
        if (a.skinIndex.getX(j) !== index || a.position.getY(j) >= 0.015) continue;
        const q = vec().fromBufferAttribute(a.position, j);
        seen.set(
          q
            .toArray()
            .map((t) => t.toFixed(4))
            .join(','),
          j
        );
      }
      return [...seen.values()];
    });
    const laces = ['leftFoot', 'rightFoot'].map((id) => A.vrm.humanoid.getRawBoneNode(id));
    const head = A.vrm.humanoid.getRawBoneNode('head');
    const quant = (a, k) => (a.length ? a.slice().sort((x, y) => x - y)[floor((a.length - 1) * k)] : 0);
    const take = (name, hz, x, z, yaw, keys, seconds = 2.36) => {
      // Isolate each lane from the last exercise and from enemy contact.
      for (const n of g.s.entities)
        if (g.hostile(n)) {
          n.hp = 0;
          n.dead = 96;
        }
      g.s.yaw = yaw;
      Object.assign(p, {
        x,
        z,
        yaw,
        lift: 0,
        vy: 0,
        stam: 100,
        stealth: false,
        gliding: false,
        swimming: false,
        launch: null,
        dive: 0,
        range: false,
      });
      g.scree = null;
      g.lockedEnemy = null;
      g.duel?.clear();
      rizzi.ready = false;
      ui.keys = {};
      const tick = () => {
        clock += 1 / hz;
        g.tick(1 / hz);
      };
      if (name !== 'slide') for (let i = 0; i < 0.61 * hz; i++) tick();
      ui.keys = keys;
      const seq = [],
        grade = [],
        width = [],
        spacing = [],
        elevation = [],
        clearance = [],
        contactDrift = [];
      let last = null,
        lastPlane = 0,
        held = 0,
        slopes = 0,
        sliding = 0,
        maxGrade = -1;
      let prior = surface(x, z);
      for (let i = 0; i < seconds * hz; i++) {
        const beforeX = p.x,
          beforeZ = p.z;
        tick();
        const floorY = surface(p.x, p.z);
        const travel = Math.hypot(beforeX - p.x, beforeZ - p.z);
        if (travel > 0.0002) maxGrade = max(maxGrade, (floorY - prior) / travel);
        prior = floorY;
        if (g.slopeStop) slopes++;
        if (c.state === 'slide') sliding++;
        if (i < 0.48 * hz) continue;
        root.updateMatrixWorld(true);
        armour.skeleton.update();
        const localX = vec(1, 0, 0).applyQuaternion(root.quaternion);
        const planted = [c.feet.left.planted, c.feet.right.planted];
        const pts = soleIDs.map((group, side) =>
          group.map((j, k) => {
            const q = vec().fromBufferAttribute(armour.geometry.attributes.position, j);
            armour.applyBoneTransform(j, q).applyMatrix4(armour.matrixWorld);
            const bottom = q.y - surface(q.x, q.z);
            const old = last?.[side][k];
            if (old && old.planted && planted[side] && bottom < 0.015 && old.bottom < 0.015)
              contactDrift.push(old.q.distanceTo(q) * hz);
            return { q, x: q.dot(localX), bottom, planted: planted[side] };
          })
        );
        const ankle = laces.map((b) => b.getWorldPosition(vec()).dot(localX));
        spacing.push(ankle[0] - ankle[1]);
        width.push(min(...pts[0].map((q) => q.x)) - max(...pts[1].map((q) => q.x)));
        clearance.push(min(...pts.flat().map((q) => q.bottom)));
        elevation.push(head.getWorldPosition(vec()).y - floorY);
        grade.push(c.grade);
        const plane = +planted[0] + 2 * planted[1];
        if (plane !== lastPlane && plane) {
          if (plane === 1 || plane === 2) seq.push(plane);
          lastPlane = plane;
        }
        if (plane) held++;
        last = pts;
      }
      const round = (v) => Math.round(v * 10000) / 10000;
      const stats = {
        name,
        hz,
        travel: round(Math.hypot(p.x - x, p.z - z)),
        angle: round((Math.atan(quant(grade, 0.5)) * 180) / PI),
        steepest: round(maxGrade),
        ankles: round(min(...spacing)),
        gap: round(min(...width)),
        wide: round(max(...width)),
        depth: round(min(...clearance)),
        air: round(quant(clearance, 0.9)),
        head: round(max(...elevation) - min(...elevation)),
        support: round(held / grade.length),
        drift: round(quant(contactDrift, 0.5)),
        samples: contactDrift.length,
        steps: seq.join(''),
        slopes,
        sliding,
      };
      if (Object.values(stats).some((v) => typeof v === 'number' && !Number.isFinite(v)))
        throw Error(name + ' nonfinite');
      return stats;
    };
    const result = [];
    for (const hz of [30, 60, 120]) {
      const run = { KeyW: true, ShiftLeft: true };
      result.push(take('stand', hz, -68, 46, PI / 2, {}, 1.143));
      result.push(take('sprint', hz, -68, 46, PI / 2, run, 1.937));
      result.push(take('climb', hz, 48, -16, PI, run));
      result.push(take('descent', hz, 48, -23, 0, run));
      result.push(take('switchback', hz, -108, -68, 1.5 * PI, run));
      result.push(take('sidestep', hz, 0, 63, 0, { KeyF: true, KeyD: true }));
      result.push(take('reverse', hz, 0, 63, 0, { KeyF: true, KeyS: true }));
      result.push(take('pivot', hz, 0, 63, 0, { KeyF: true, ArrowLeft: true }));
      result.push(take('stop', hz, -82, 72, 0, run, 1.07));
      result.push(take('slide', hz, 28, 114, PI / 2, run, 1.17));
    }
    ui.keys = {};
    ui.screen = 'inspect';
    return {
      counts: soleIDs.map((q) => q.length),
      result,
      limit: typeof uphillLimit === 'number' ? uphillLimit : null,
    };
  });
  return report;
}
module.exports = { sampleBoots };
if (require.main === module)
  testPage(async (ctx) => {
    const { assert } = ctx,
      report = await sampleBoots(ctx);
    console.log('Boot lanes', JSON.stringify(report));
    assert.equal(report.result.length, 30);
    assert.ok(Math.abs(report.limit - Math.tan((43 * Math.PI) / 180)) < 1e-6);
    assert.deepEqual(report.counts, [67, 67]);
    for (const q of report.result) {
      const why = JSON.stringify(q);
      assert.ok(q.steepest <= report.limit + 0.013, why);
      if (q.name === 'slide') {
        assert.ok(q.sliding > q.hz * 0.62 && q.travel > 2.25 && q.depth > -0.038, why);
        continue;
      }
      assert.ok(q.depth > -0.026 && q.gap > 0.039 && q.ankles > 0.142, why);
      assert.ok(q.head < 0.129, why);
      if (q.name === 'stop') assert.ok(q.slopes > q.hz * 0.8 && q.travel < 0.133, why);
      if (q.name === 'stand') assert.ok(q.gap > 0.095 && q.ankles > 0.193, why);
      if (q.name === 'sprint') assert.ok(q.gap > 0.052 && q.travel > 8.78, why);
      if (['climb', 'descent', 'switchback'].includes(q.name)) {
        assert.ok(q.support > 0.413 && q.air < 0.042 && q.drift < 0.149 && q.samples > q.hz, why);
        assert.ok(q.travel > 2.25 && q.travel < 5.326 && Math.abs(q.angle) > 23, why);
      }
      if (!['stand', 'stop'].includes(q.name)) {
        assert.ok(q.steps.length >= 3 && q.steps.includes('1') && q.steps.includes('2'), why);
        if (['sidestep', 'pivot'].includes(q.name)) assert.ok(q.wide < 0.552, why);
      }
    }
  }).catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
