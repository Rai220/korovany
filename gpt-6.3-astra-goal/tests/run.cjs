// Run each test in its own headless browser, one GPU workload at a time.
// An explicit list of test names also works: node tests/run.cjs story mounted.
const { spawnSync } = require('node:child_process');
const { resolve } = require('node:path');
const cases = [
  'opening',
  'blade-arts',
  'stockade',
  'depths',
  'pursuits',
  'raid',
  'dragon',
  'rehearsal',
  'input',
  'dialogue',
  'soundstage',
  'overtones',
  'flame',
  'hazards',
  'camp',
  'wool',
  'voices',
  'history',
  'video',
  'conversations',
  'acting',
  'pledge',
  'animation',
  'boots',
  'landscape',
  'decks',
  'cascades',
  'camera',
  'steel',
  'combos',
  'rolls',
  'trials',
  'fight-input',
  'rigs',
  'company',
  'ranks',
  'landings',
  'cinders',
  'giant',
  'roads',
  'footpaths',
  'caravans',
  'reins',
  'sightline',
  'train',
  'calls',
  'flight',
  'escort',
  'market',
  'relay',
  'saves',
  'migration',
  'budget',
  'rain',
  'valley',
  'archive',
  'story',
  'mounted',
  'ridge',
  'factions',
  'quality',
  'performance',
  'engine',
  'device',
  'visibility',
  'field-falls',
];
const selected = process.argv.length > 2 ? process.argv.slice(2) : cases;
const failed = [];
for (const name of selected) {
  if (!cases.includes(name)) throw Error('Unknown test ' + name);
  const entry = name === 'mounted' ? 'story' : name;
  const start = Date.now();
  console.log('\n> ' + name);
  const status = spawnSync(process.execPath, [resolve(__dirname, entry + '.cjs')], {
    env: { ...process.env, MOUNTED: name === 'mounted' ? '1' : '' },
    stdio: 'inherit',
    timeout: 360000,
  });
  if (status.error) console.error(status.error);
  if (status.status !== 0) failed.push(name);
  console.log(status.status === 0 ? 'PASS' : 'FAIL', name, ((Date.now() - start) / 1000).toFixed(2) + 's');
}
console.log('\nPassed ' + (selected.length - failed.length) + ' / ' + selected.length);
if (failed.length) {
  console.error('Failed', failed.join(', '));
  process.exitCode = 1;
}
