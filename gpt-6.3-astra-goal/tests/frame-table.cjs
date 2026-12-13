// Recompute the tables in PLAYTEST.md from the actual intervals. Pool
// by scene and build; don't average two FPS rates with different exposure.
const path = require('node:path');
const assert = require('node:assert/strict');
const folder = path.resolve(__dirname, 'results', 'profiles');
const names = {
  road: 'Площадь',
  pass: 'Подъём',
  rain: 'Ливень и гроза',
  followers: 'Отряд на спуске',
  span: 'Переправа',
  rider: 'Верхом',
  raid: 'Штурм',
  prologue: 'Налёт',
  match: 'Астор',
  hunt: 'Углекрыл',
};
const mean = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
const show = (q, n = 2) => (q == null || !Number.isFinite(q) ? '—' : q.toFixed(n).replace('.', ','));
const row = (a) => console.log('| ' + a.join(' | ') + ' |');
const url = (name) => 'tests/results/profiles/valley-' + name + '.json';
const read = (name) => {
  const data = require(path.join(folder, 'valley-' + name + '.json'));
  assert.equal(data.order, data.records.map((r) => r.build).join(''));
  for (const q of data.records.flatMap((r) => r.scenes)) {
    assert.equal(q.frames, q.stamps.length);
    assert.ok(q.frames > 0 && q.stamps.every((ms) => Number.isFinite(ms) && ms > 0));
    assert.ok(Math.abs(1000 / mean(q.stamps) - q.fps) < 0.00501);
    assert.deepEqual(q.events, []);
  }
  return data;
};
function summary(group) {
  const s = group.flatMap((q) => q.stamps).sort((x, y) => x - y);
  const p = (f) => show(s[Math.round((s.length - 1) * f)], 1);
  const gpu = group.flatMap((q) => q.gpu).filter(Number.isFinite);
  return {
    fps: show(1000 / mean(s)),
    p95: p(0.95),
    p99: p(0.99),
    long: p(1),
    count: s.filter((v) => v > 40).length + ' из ' + s.length,
    test: show(mean(group.map((q) => q.testCores))),
    other: show(mean(group.map((q) => q.otherCores))),
    gpu: gpu.length ? show(mean(gpu), 1) : '—',
  };
}
row([
  'Сцена',
  'FPS',
  'P95, мс',
  'P99, мс',
  'Макс., мс',
  'Дольше 40 мс',
  'Ядер тест / фон',
  'GPU до / во время',
]);
row(['---', ...Array(7).fill('---:')]);
for (const name of ['opening', 'combat', 'hunt']) {
  const data = read(name),
    record = data.records[0],
    a = record.scenes[0];
  assert.equal(data.order, 'B');
  assert.ok(data.live);
  const q = summary([a]);
  row([
    '[' + names[a.name] + '](' + url(name) + ')',
    q.fps,
    q.p95,
    q.p99,
    q.long,
    q.count,
    q.test + ' / ' + q.other,
    show(record.idle.gpuMean, 1) + ' / ' + q.gpu + ' %',
  ]);
}
if (process.argv.includes('--live')) process.exit(0);
for (const name of ['metal', 'software']) {
  const data = read(name);
  assert.equal(data.order, 'ABBA');
  const scenes = [...new Set(data.records.flatMap((r) => r.scenes.map((q) => q.name)))];
  const sizes = [...new Set(data.records.flatMap((r) => r.scenes.flatMap((q) => q.sizes)))];
  assert.equal(sizes.length, 1);
  console.log(
    '\n#### [' +
      (data.software ? 'SwiftShader' : 'Metal') +
      ' с буфером ' +
      sizes[0].replace('x', '×') +
      '](' +
      url(name) +
      ')\n'
  );
  row([
    'Сцена',
    'FPS',
    'P95, мс',
    'Ядер тест',
    'Ядер фон',
    ...(data.software ? [] : ['GPU всего, %']),
    'Дольше 40 мс',
  ]);
  row(['---', ...Array(data.software ? 5 : 6).fill('---:')]);
  for (const scene of scenes) {
    const pair = ['A', 'B'].map((which) => {
      const shots = data.records
        .filter((r) => r.build === which)
        .map((r) => r.scenes.find((q) => q.name === scene));
      assert.ok(shots.length === 2 && shots.every(Boolean), scene);
      return summary(shots);
    });
    const keys = ['fps', 'p95', 'test', 'other', ...(data.software ? [] : ['gpu']), 'count'];
    row([names[scene], ...keys.map((k) => pair.map((v) => v[k]).join(' → '))]);
  }
  if (data.warm)
    console.log(
      '\nМаксимальные интервалы при прогреве в порядке A, B, B, A составили ' +
        data.records.map((r) => show(Math.max(...r.warmup), 1)).join(' / ') +
        ' мс.'
    );
}
