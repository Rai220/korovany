// Sweep the field away from the six reference shots and use a vertical
// cast against the active terrain at every sampled point during the fall.
const { testPage } = require('./browser.cjs');
const fs = require('node:fs');
const reference = process.argv[2];
if (reference) {
  const { pathToFileURL } = require('node:url');
  process.env.GAME_URL = pathToFileURL(require('node:path').resolve(reference, 'index.html')).href;
}
testPage(async ({ page, start, assert }) => {
  await start(2);
  const results = await page.evaluate(require('./surface-readback.cjs'), true);
  const { records, rays, total, bad, nearest, deepestRay, lowestLive } = results;
  if (process.env.FIELD_REPORT)
    fs.writeFileSync(process.env.FIELD_REPORT, JSON.stringify(results, null, 2) + '\n');
  const extrema = (a) => [Math.min(...a), Math.max(...a)];
  console.log('Ground test, positions and vertices', records.length, total, 'rays', rays);
  console.log(
    'Slope (degrees)',
    extrema(records.map((r) => r.grade)),
    'torso (m)',
    extrema(records.map((r) => r.torso))
  );
  console.log('Lowest skin / visible ground / standing (m)', nearest, deepestRay, lowestLive);
  console.log(
    'Lowest rest / LOD (m)',
    Math.min(...records.map((r) => r.low)),
    Math.min(...records.flatMap((r) => r.rep))
  );
  console.log(
    'Source directions',
    Object.fromEntries(Object.entries(Object.groupBy(records, (r) => r.side)).map(([k, v]) => [k, v.length]))
  );
  console.log('Violations', bad.length, JSON.stringify(bad.slice(0, 14)));
  console.log('Highest torso', JSON.stringify(records.toSorted((a, b) => b.torso - a.torso).slice(0, 2)));
  for (const mode of ['full', 'reduced', 'speed']) {
    const values = records.map((r) => r.remote[mode]);
    const deltas = values.map(({ ray, mesh }) => ray - mesh);
    console.log(
      mode,
      'remote ground relative to rendered model (m)',
      extrema(deltas),
      'below surface >2cm',
      values.filter((v) => v.ray < -0.02).length,
      'raised ground >2cm',
      deltas.filter((d) => d < -0.02).length,
      'lowered ground >2cm',
      deltas.filter((d) => d > 0.02).length
    );
  }
  assert.equal(records.length, 90);
  assert.equal(rays, records.length * 12);
  assert.equal(new Set(records.map((r) => r.x + ',' + r.z)).size, 90);
  for (const impact of ['hit', 'charge', 'ring', 'shot', 'heat']) {
    const hits = records.filter((r) => r.impact === impact);
    assert.equal(new Set(hits.map((r) => r.key + (r.big ? ' boss' : ''))).size, 18);
    if (impact !== 'heat') assert.equal(new Set(hits.map((r) => r.side)).size, 4);
  }
  const ledge = records.find((r) => r.name === 'field-42');
  console.log('Rogue on a ledge, left/right (m)', ledge.boots);
  if (reference) return;
  assert.ok(ledge.boots.every((v) => v > -0.005 && v < 0.02));
  assert.ok(records.every((r) => r.grade >= 15 && r.grade <= 43 && r.under === 0 && r.shift < 0.0002));
  assert.equal(bad.length, 0);
  assert.ok(records.every((r) => Object.values(r.remote).every((q) => Math.abs(q.ray - q.mesh) < 0.02)));
  assert.ok(nearest > -0.008 && deepestRay > -0.008 && lowestLive > -0.02);
  // A contact can be on the rigid yoke rather than the skinned body.
  // Include the fittings at rest, and the coarsest mesh used at 55 m.
  assert.ok(
    records.every((r) => Math.min(...r.rep) > -0.016 && Math.min(r.low, ...r.rep, r.remote.full.mesh) < 0.025)
  );
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
