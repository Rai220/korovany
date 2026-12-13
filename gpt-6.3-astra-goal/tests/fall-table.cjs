// Summarise paired results without treating repeated frames or vertices as
// independent trials. An observation counts as buried below minus 2 cm.
const { deepEqual, ok } = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const read = (key) => JSON.parse(fs.readFileSync(path.join(__dirname, 'results/profiles', key + '.json')));
const old = read('slope-old'),
  now = read('slope-current');
const pose = (r) => [r.name, r.key, r.big];
deepEqual(old.records.map(pose), now.records.map(pose));
const fmt = (v) => v.toFixed(2).replace('.', ',');
const names = {
  up: 'Подъём',
  down: 'Спуск',
  across: 'Поперёк',
  flat: 'Ровный участок',
  bridge: 'Мост',
  ridge: 'Западный гребень',
};
const total = [0, 0];
console.log('| Место | Позы с погружением до → после | Наибольшая глубина до → после, см |');
console.log('|---|---:|---:|');
for (const scene of Object.keys(names)) {
  const group = [old, now].map((q) => q.records.filter((r) => r.name === scene));
  const count = group.map((a) => a.filter((q) => q.under > 0).length);
  ok(group.every((a) => a.length === 18));
  const depth = group.map((a) => fmt(Math.max(0, ...a.map((q) => -100 * q.mesh))));
  for (let i = 0; i < 2; i++) total[i] += count[i];
  console.log('| ' + names[scene] + ' | ' + count.join(' → ') + ' | ' + depth.join(' → ') + ' |');
}
console.log('| **Всего из ' + old.records.length + '** | **' + total.join(' → ') + '** | |');
for (const q of [old, now]) {
  const model = q.records.find((v) => v.name === 'up' && !v.big && v.key === 'legion');
  const giant = q.records.find((v) => v.name === 'up' && !v.big && v.key === 'aurochs');
  console.log(
    q.total,
    q.rays,
    'guard',
    model.under,
    model.points,
    fmt((100 * model.under) / model.points),
    '%',
    model.mesh,
    'giant',
    giant.mesh,
    'min seen',
    q.deepestRay
  );
}
