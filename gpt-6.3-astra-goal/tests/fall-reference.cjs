// Measure an older local game without applying assertions intended only
// for today's pose solver. Reuse the exact same scenarios as landings.cjs.
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { testPage } = require('./browser.cjs');
if (!process.argv[2]) throw Error('Pass the previous release directory.');
process.env.GAME_URL = pathToFileURL(path.resolve(process.argv[2], 'index.html')).href;
testPage(async ({ page, start, assert }) => {
  await start(2);
  const data = await page.evaluate(require('./surface-readback.cjs'));
  assert.equal(data.records.length, 108);
  assert.equal(data.rays, 180);
  const { bad, ...stats } = data;
  console.log(
    'Reference',
    data.total,
    'vertex observations,',
    data.records.filter((r) => r.under > 0).length,
    'poses with penetration > 2 cm out of',
    data.records.length
  );
  if (process.env.FALL_REPORT)
    fs.writeFileSync(
      process.env.FALL_REPORT,
      JSON.stringify({ ...stats, violations: bad.length }, null, 2) + '\n'
    );
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
