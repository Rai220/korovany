// Compare the same timed lanes to the build immediately before the
// movement work. A clean temporary browser context is used for each run.
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs');
const { testPage, root } = require('./browser.cjs');
const { sampleBoots } = require('./boots.cjs');
(async () => {
  if (!process.argv[2]) throw Error('Pass the directory of the earlier game');
  const report = {};
  for (const [key, folder] of [
    ['before', process.argv[2]],
    ['after', root],
  ]) {
    process.env.GAME_URL = pathToFileURL(resolve(folder, 'index.html')).href;
    await testPage(async (ctx) => {
      const r = await sampleBoots(ctx);
      ctx.assert.equal(r.result.length, 30);
      ctx.assert.deepEqual(r.counts, [67, 67]);
      report[key] = r;
      const run = r.result.filter((v) => v.hz === 60);
      for (const v of run)
        console.log(key, v.name, 'minimum boot gap', v.gap, 'vertical range', v.head, 'P90 clearance', v.air);
    });
  }
  for (const hz of [30, 60, 120]) {
    const lane = (version, name) => report[version].result.find((q) => q.hz === hz && q.name === name);
    const improved = (name, key) => lane('after', name)[key] - lane('before', name)[key];
    if (
      improved('sprint', 'gap') < 0.035 ||
      improved('climb', 'head') >= -0.03 ||
      improved('descent', 'air') >= -0.078
    )
      throw Error('unexpected motion regression at ' + hz);
  }
  if (process.env.PROFILE) fs.writeFileSync(process.env.PROFILE, JSON.stringify(report, null, 2) + '\n');
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
