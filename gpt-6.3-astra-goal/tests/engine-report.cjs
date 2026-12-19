// Build an offline comparison with original, unretouched game captures.
// Optionally import all raw JSON from the serial engine-bench session.
'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const assert = require('node:assert/strict');
const root = path.join(__dirname, 'results'),
  out = path.join(root, 'engine');
const source = process.argv[2];
fs.mkdirSync(out, { recursive: true });
function read(name) {
  const filename = name + '.json',
    dest = path.join(out, filename);
  if (source) fs.copyFileSync(path.join(source, filename), dest);
  return JSON.parse(fs.readFileSync(dest, 'utf8'));
}
const geometry = read('geometry'),
  modes = read('modes'),
  display = read('display'),
  hunt = read('hunt'),
  software = read('software');
const records = [...geometry.records, ...modes.records];
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const labels = {
  farm: 'Ферма',
  bridge: 'Переправа',
  storm: 'Гроза',
  fort: 'У форта',
  light: 'Тракт',
  sun: 'На закате',
  forest: 'Серебролесье',
  watch: 'Ночь',
};
const sections = ['sun', 'light', 'bridge', 'forest', 'storm', 'farm', 'fort', 'watch'];
const profiles = { auto: 'Авто', full: 'Кино', lite: 'Скорость', eco: 'Эко' };
const fmt = (x, d = 0) => x.toLocaleString('ru-RU', { maximumFractionDigits: d, minimumFractionDigits: d });
const round = (x, d = 1) => +x.toFixed(d);
const abba = (runs, mode) =>
  assert.equal(
    runs
      .filter((r) => !mode || mode === r.mode)
      .map((r) => r.build[0])
      .join(''),
    'ABBA'
  );
abba(display.records);
abba(software.records);
abba(geometry.records, 'auto');
abba(geometry.records, 'lite');
function measures(runs, name) {
  const take = runs.map((q) => q.scenes.find((s) => s.name === name));
  assert.ok(take.length > 0 && take.every((q) => q && q.gl === 0 && q.calls && q.triangles && q.ms > 0));
  const [width, height] = take[0].size;
  for (const q of take) {
    assert.deepEqual(q.size, [width, height]);
    assert.deepEqual(q.pos, take[0].pos);
  }
  return {
    calls: round(mean(take.map((s) => s.calls))),
    triangles: round(mean(take.map((s) => s.triangles)), 0),
    size: width + ' × ' + height,
    scenes: take.length,
    submission: round(mean(take.map((s) => s.ms)), 2),
    other: round(mean(take.map((s) => s.otherCores)), 2),
    cpu: round(mean(take.map((s) => s.sim)), 2),
    atlas: round(runs[0].atlas / 1048576),
    pos: take[0].pos,
  };
}
const shots = Object.entries(profiles).map(([mode, title]) => {
  const reference = ['eco', 'lite'].includes(mode) ? 'lite' : 'auto';
  const a = records.filter((r) => r.mode === reference && r.build.startsWith('A'));
  const b = records.filter((r) => r.mode === mode && r.build.startsWith('B'));
  const data = sections.map((name) => {
    const photos = [a[0], b[0]].map((r) => {
      const image = r.build + '-' + r.mode + '-' + name + '.jpg',
        dest = path.join(out, image);
      if (source) fs.copyFileSync(path.join(source, 'images', image), dest);
      assert.ok(fs.statSync(dest).size > 8000);
      return 'engine/' + image;
    });
    const stats = [measures(a, name), measures(b, name)];
    assert.deepEqual(stats[0].pos, stats[1].pos);
    return { title: labels[name], stats, photos };
  });
  const all = (key) => [0, 1].map((i) => mean(data.map((s) => s.stats[i][key])));
  const before = all('triangles')[0],
    after = all('triangles')[1];
  console.log(
    mode,
    'all scenes',
    data.length,
    'triangles',
    Math.round(before),
    Math.round(after),
    'delta',
    round(100 * (after / before - 1)) + '%',
    'calls',
    all('calls').map((n) => round(n)),
    'ms',
    all('submission').map((n) => round(n, 2)),
    'sim',
    all('cpu').map((n) => round(n, 3)),
    'other',
    all('other').map((n) => round(n, 2))
  );
  return { title, mode, old: profiles[reference], data };
});
const real = (build) => {
  const scenes = display.records.filter((r) => r.build === build).flatMap((r) => r.scenes);
  assert.ok(scenes.length === 14 && scenes.every((s) => !s.events.length && s.frames === s.stamps.length));
  const z = scenes.flatMap((s) => s.stamps).sort((a, b) => a - b);
  return {
    intervals: z.length,
    fps: fmt(1000 / mean(z), 2),
    slow: z.filter((s) => s > 40).length,
    p95: fmt(z[Math.round((z.length - 1) * 0.95)], 1),
    max: fmt(z.at(-1), 1),
    test: fmt(mean(scenes.map((q) => q.testCores)), 2),
    other: fmt(mean(scenes.map((q) => q.otherCores)), 2),
    sz: [...new Set(scenes.flatMap((q) => q.sizes))].join(', '),
  };
};
const live = [real('A'), real('B')];
const fight = hunt.records[0].scenes[0];
assert.ok(fight.bout.won && fight.bout.dragon === 0);
console.log('RAF', live, 'hunt', fight.fps, fight.p95, fight.frames, fight.otherCores);
const soft = ['A', 'B'].map((k) => {
  const runs = software.records.filter((r) => r.build[0] === k);
  const fields = software.records[0].scenes.map((s) => measures(runs, s.name));
  const average = (key) => round(mean(fields.map((q) => q[key])), 2);
  return {
    time: average('submission'),
    bg: average('other'),
    triangles: average('triangles'),
    size: fields[0].size,
  };
});
console.log('CPU software', soft);
function inspect(sets) {
  const el = (id) => document.getElementById(id);
  const num = (n, d = 0) => n.toLocaleString('ru-RU', { maximumFractionDigits: d, minimumFractionDigits: d });
  let mode = 0,
    place = 0;
  const revise = () => {
    const selected = sets[mode],
      scene = selected.data[place];
    const [a, b] = scene.stats;
    el('leftText').textContent = 'До · ' + selected.old;
    el('rightText').textContent = 'После · ' + selected.title;
    for (const [i, id] of ['old', 'new'].entries()) {
      const img = el(id);
      img.src = scene.photos[i];
      img.alt = scene.title + ' · ' + (i ? 'после' : 'до');
    }
    el('caption').textContent = scene.title;
    const metrics = [
      ['Треугольников', 'triangles', 0],
      ['Вызовов отрисовки', 'calls', 1],
      ['Размер кадра', 'size'],
      ['Материалы, МиБ', 'atlas', 0],
      ['Время кадра¹, мс', 'submission', 2],
      ['Другие задачи, ядер', 'other', 2],
    ];
    const row = ([title, key, dec]) => {
      const value = (record) => (typeof record[key] === 'number' ? num(record[key], dec) : record[key]);
      return '<tr><th>' + title + '</th><td>' + value(a) + '</td><td>' + value(b) + '</td></tr>';
    };
    el('info').innerHTML = metrics.map(row).join('');
    el('gain').textContent = num(100 * (b.triangles / a.triangles - 1), 1) + ' %';
    el('notes').textContent = {
      auto: 'Свет на склонах и короткие лучи у камеры. Для замера зафиксирован исходный масштаб.',
      full: 'Два кадра с проверкой глубины. История сбрасывается на резких поворотах. Дополнительная работа ради качества контуров.',
      lite: 'Один проход без трассировки. Учитываются карта освещения и поза Риззи.',
      eco: 'Сравнение с прежним режимом «Скорость». Разрешение снижено, в игре действует лимит 30 кадров/с.',
    }[selected.mode];
    for (const [id, index] of [
      ['modes', mode],
      ['views', place],
    ])
      [...el(id).children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
  };
  const buttons = (id, items, fn) =>
    items.forEach(({ title }, idx) => {
      const b = document.createElement('button');
      b.textContent = title;
      b.onclick = () => {
        fn(idx);
        revise();
      };
      el(id).appendChild(b);
    });
  buttons('modes', sets, (k) => (mode = k));
  buttons('views', sets[0].data, (k) => (place = k));
  const slide = () => {
    const v = +el('cut').value;
    el('film').style.setProperty('--cut', v + '%');
    el('leftText').hidden = v < 22;
    el('rightText').hidden = v > 76;
    el('split').hidden = v === 0 || v === 100;
    el('cut').setAttribute('aria-valuetext', 'До ' + v + ' %, после ' + (100 - v) + ' %');
  };
  el('cut').oninput = slide;
  for (const b of el('steps').children)
    b.onclick = () => {
      el('cut').value = b.dataset.v;
      slide();
    };
  revise();
  slide();
}
const html = `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Корованы · Свет и детализация</title>
<style>
@font-face{font-family:Royal;src:url(../../assets/cormorant-garamond-cyrillic-700-normal.woff2);font-weight:700}
@font-face{font-family:Golos;src:url(../../assets/golos-text-cyrillic-500-normal.woff2)}
@font-face{font-family:Golos;src:url(../../assets/golos-text-latin-500-normal.woff2);unicode-range:U+0000-00FF}
*{box-sizing:border-box}body{margin:0;font:15px/1.55 Golos,system-ui;color:#e5e4d9;background:radial-gradient(ellipse at 15% 10%,#312d24,transparent 49%),#101716;font-variant-numeric:tabular-nums}
main{width:min(1240px,94vw);margin:0 auto;padding:34px 0}
nav,header,footer,.row{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
header,footer,.row{justify-content:space-between}
h1,h2{font-family:Royal,serif;color:#fce6be;line-height:1.12;font-weight:700;margin:0}
h1{font-size:clamp(36px,5vw,52px)}h2{font-size:30px}small{color:#ddb878;text-transform:uppercase;letter-spacing:.2em;font-size:11px}
a,button{cursor:pointer;background:#131b1b;color:#fbe5bc;border:1px solid #ac8b574e;padding:.58em .93em;font:inherit;text-decoration:none;border-radius:2px}
button[aria-pressed=true],a.main{background:#f1d294;border-color:#f1d294;color:#24231b}
button:hover,a:hover{border-color:#ffe0a7}
#views{margin:1.25em 0 .92em;gap:4px}#views button{background:none;border-color:transparent;font-size:14px}
#views button[aria-pressed=true]{color:#abe5d3;border-color:#82c1b254;background:#344a42a6}
.deck{display:grid;grid-template-columns:minmax(0,1fr) 338px;gap:23px;align-items:start}
#film{aspect-ratio:8/5;overflow:hidden;position:relative;background:#0b1412;--cut:42%;isolation:isolate}
#film img,#cut{position:absolute;inset:0;width:100%;height:100%;margin:0;pointer-events:none}
#old{clip-path:inset(0 calc(100% - var(--cut)) 0 0)}
#film small{position:absolute;top:12px;background:#0e1414d6;color:#fff0d5;padding:5px 10px;font-size:clamp(10px,1.2vw,12px);letter-spacing:.056em}
#leftText{left:12px}#rightText{right:12px}
#split{position:absolute;left:var(--cut);top:0;bottom:0;width:2px;background:#ffe9b9;box-shadow:0 1px 6px #0009}
#split:after{content:'‹　›';position:absolute;left:1px;top:50%;white-space:nowrap;transform:translate(-50%,-50%);display:grid;place-items:center;border-radius:50%;border:1px solid #fee8bd;width:42px;height:42px;background:#0a1517b8;color:#fee8bd;font-size:19px}
#film #cut{cursor:ew-resize;opacity:0;pointer-events:auto;touch-action:pan-y}
#film:focus-within{outline:2px solid #e0c285}
.row{font-size:13px;color:#c7ccbe;margin-top:12px}
#steps{gap:5px}
#steps button{padding:.42em .87em}
aside,article{color:#c1c7c0;font-size:14px}
aside{background:#192220;border-top:2px solid #cfac72;padding:19px}
aside h2{margin:.1em 0 .3em}
#gain{font-size:33px;color:#9bd9c0;margin-right:6px;line-height:1.3}
#notes{min-height:4.5em;margin:.69em 0}
table{width:100%;border-collapse:collapse;font-size:12px;white-space:nowrap}
td,th{padding:8px 0;border-bottom:1px solid #ffffff18;text-align:right;font-weight:400}
th:first-child{text-align:left;color:#ece4ce;white-space:normal}
td:last-child,th:last-child{color:#a2e1c8;padding-left:8px}
article{display:grid;grid-template-columns:auto auto;column-gap:4vw;border-top:1px solid #d8b47747;margin-top:24px;padding:25px 0 14px}
article p{margin:10px 0}footer{font-size:13px;justify-content:flex-start}
@media(max-width:945px){.deck,article{grid-template-columns:minmax(0,1fr)}aside{padding:14px}aside #notes{min-height:0}header,article{row-gap:14px}nav{gap:4px}main{padding:16px 0}#modes button,#views button{padding:.5em .67em;font-size:13px}table{font-size:13px}.row{gap:12px}.main{font-size:13px}}
@media(max-width:500px){#views button{flex:1 1 auto}#film small{top:6px;letter-spacing:0;padding:3px 5px}#leftText{left:5px}#rightText{right:5px}#film small{font-size:9px}#split:after{width:29px;height:29px;font-size:14px}#modes{width:100%}#modes button{flex:auto}table{font-size:11px}#views{margin-top:10px}td{padding-left:3px}#steps{margin:auto}footer a{flex:auto;text-align:center}}
</style></head><body><main>
<header><div><small>Корованы　/　Риззи и Небесный звон</small><h1>Свет и детализация</h1></div><nav id="modes" aria-label="Режим"></nav><a class="main" href="../../index.html">Играть</a></header>
<nav id="views" aria-label="Место"></nav>
<div class="deck"><section>
<div id="film"><img id="new" alt=""><img id="old" alt=""><small id="leftText"></small><small id="rightText"></small><div id="split" aria-hidden="true"></div>
<input type="range" min="0" max="100" value="42" id="cut" aria-label="Сравнить версии"></div>
<div class="row"><span>Потяните границу между кадрами.</span><nav id="steps"><button data-v="100">До</button><button data-v="50">Пополам</button><button data-v="0">После</button></nav></div>
</section><aside>
<small>Сцена</small><h2 id="caption"></h2>
<b id="gain"></b> треугольников
<p id="notes"></p>
<table><thead><tr><th>За кадр</th><th>До</th><th>После</th></tr></thead><tbody id="info"></tbody></table>
</aside></div>
<article>
<section><h2>В игре на Apple M4 Pro</h2>
<p>В семи сценах на Metal при окне 1728 × 1117 и DPR 2 получено ${live[0].fps} кадра/с до правок и ${live[1].fps} после. P95 составил ${live[0].p95} и ${live[1].p95} мс. Интервалов дольше 40 мс было ${live[0].slow} из ${live[0].intervals} и ${live[1].slow} из ${live[1].intervals} соответственно.</p>
<p>В отдельном бою до гибели Углекрыла с озвучкой и камерой игрока получилось ${fmt(fight.fps, 2)} кадра/с. Остальные задачи занимали в среднем ${fmt(fight.otherCores, 2)} из ${display.cores} ядер. На другом оборудовании результат может отличаться.</p>
<p>При программной отрисовке в SwiftShader на том же компьютере среднее время на четырёх участках составило ${fmt(soft[0].time, 2)} → ${fmt(soft[1].time, 2)} мс, разрешение ${soft[0].size} → ${soft[1].size}. Нагрузка других программ составила ${fmt(soft[0].bg, 2)} → ${fmt(soft[1].bg, 2)} ядра.</p></section>
<section><h2>Как сравнивали</h2>
<p>¹ В таблице приведено время одного кадра в серии с принудительной синхронизацией в конце каждой группы из ${geometry.framesPerBatch} кадров. Симуляция двигалась с шагом 1/60 с. Счётчики содержат все проходы, включая отражения и тени. Объём материалов учитывает только два массива текстур без уменьшенных копий.</p>
<p>Для «Авто» и «Скорости» порядок запусков — старая версия, две новые, снова старая. В таблице усреднены медианы трёх групп за запуск. Дополнительные режимы «Кино» и «Эко» измерены по одному разу. Начальные координаты, погода и направление взгляда совпадают. Статистику кадров с обычной скоростью игры собирали отдельно.</p>
</section></article>
<footer><a href="engine/geometry.json">Геометрия</a><a href="engine/modes.json">Режимы</a><a href="engine/display.json">Кадры Metal</a><a href="engine/software.json">SwiftShader</a><a href="engine/hunt.json">Бой</a><a href="ground.html">Физика</a></footer>
</main><script>(${inspect.toString()})(${JSON.stringify(shots).replaceAll('<', '\\u003c')})</script></body></html>`;
fs.writeFileSync(path.join(root, 'engine.html'), html);
