// Serial, fresh contexts. Pass an empty output path outside the source tree.
// Launch from the game folder with Playwright configured like the game tests.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const output = process.argv[2] && path.resolve(process.argv[2]);
if (!output) throw Error('Provide an output path, for instance raw/renderer');
const base = path.join(output, 'original'),
  views = path.join(output, 'images');
const stages = process.argv.slice(3);
fs.mkdirSync(path.dirname(output), { recursive: true });
if (!stages.length) fs.mkdirSync(output);
else fs.mkdirSync(output, { recursive: true });
function run(id, script, opts, ...args) {
  if (stages.length && !stages.includes(id)) return;
  const dest = path.join(output, id + '.json');
  const command = [path.resolve(__dirname, script + '.cjs'), ...args];
  const env = { ...process.env, ...opts, PROFILE: dest };
  console.log(id, new Date().toISOString());
  const q = spawnSync(process.execPath, command, { env, stdio: 'inherit', timeout: 900000 });
  if (q.status !== 0) throw q.error || Error('Failed ' + id);
}
const scenes = 'farm,bridge,storm,fort,light,sun,forest,watch';
if (!fs.existsSync(base)) {
  const r = spawnSync(process.execPath, [path.join(__dirname, 'baseline.cjs'), '--engine', base], {
    stdio: 'inherit',
  });
  if (r.status !== 0) throw Error('Baseline');
}
run(
  'geometry',
  'engine-perf',
  { BATCH: '16', SCENES: scenes, SHOTS: views, MODES: 'auto,lite', ORDER: 'ABBA' },
  base
);
run(
  'modes',
  'engine-perf',
  { BATCH: '16', SCENES: scenes, SHOTS: views, MODES: 'full,eco', ORDER: 'B' },
  base
);
run(
  'display',
  'paired',
  { PAIR_SCENES: 'road,pass,rain,followers,span,rider,raid', PAIR_ADAPTIVE: '1' },
  base
);
run('hunt', 'paired', { PAIR_HUNT: '1' }, base);
run(
  'software',
  'engine-perf',
  { BATCH: '6', SOFTWARE: '1', SCENES: 'farm,bridge,storm,fort', MODES: 'lite', ORDER: 'ABBA' },
  base
);
console.log('Done', new Date().toISOString());
