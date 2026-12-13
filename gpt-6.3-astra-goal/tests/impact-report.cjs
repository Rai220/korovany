// A single decoded video contains both views. Seeking, pausing or changing
// speed therefore operates on exactly the same frame of each build.
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const dir = path.join(__dirname, 'results');
const read = (key) => JSON.parse(fs.readFileSync(path.join(dir, 'profiles', key + '.json'), 'utf8')).records;
const before = read('slope-old'),
  after = read('slope-current');
const { clips } = require('../tools/film/ground.cjs');
const models = {
  legion: 'Дворцовый страж',
  ash: 'Страж форта',
  queen: 'Рыцарь в шлеме',
  dusk: 'Тёмная эльфийка',
  lord: 'Маршал',
  ranger: 'Лесной стрелок',
  rogue: 'Разбойник',
  deserter: 'Дезертир',
  iron: 'Воительница',
  pilgrim: 'Охотник',
  arachnid: 'Пещерный жнец',
  hound: 'Матёрый варг',
  drake: 'Пепельный змей',
  aurochs: 'Рогатый изгнанник',
};
const bosses = {
  arachnid: 'Вдова затопленных шахт',
  hound: 'Голодный князь',
  drake: 'Страж горна',
  aurochs: 'Буран',
};
const names = {
  up: 'На подъёме',
  down: 'На спуске',
  across: 'Поперёк склона',
  flat: 'На ровной земле',
  bridge: 'На мосту',
  ridge: 'На гребне',
};
const groups = Object.entries(names).map(([key, label]) => {
  const collection = [before, after].map((all) => all.filter((v) => v.name === key));
  assert.ok(collection.every((t) => t.length === 18));
  const rows = collection[0].map((r, j) => {
    const q = collection[1][j];
    assert.deepEqual([r.key, r.big], [q.key, q.big]);
    return [(r.big ? bosses : models)[q.key], ...[r, q].map((v) => [v.points, v.under, v.mesh])];
  });
  return { label, rows };
});
const fieldOld = read('field-before'),
  fieldNew = read('field-after');
assert.equal(fieldOld.length, 90);
assert.equal(fieldNew.length, 90);
const sameSite = ({ name, x, z, yaw, key, big, impact, side, grade }) => [
  name,
  x,
  z,
  yaw,
  key,
  big,
  impact,
  side,
  grade,
];
assert.deepEqual(fieldOld.map(sameSite), fieldNew.map(sameSite));
const diffs = ['full', 'reduced', 'speed'].map((mode) =>
  [fieldOld, fieldNew].map((q) => q.filter((r) => r.remote[mode].ray < -0.02).length)
);
assert.deepEqual(diffs, [
  [0, 0],
  [25, 0],
  [12, 0],
]);
const field = require('./field-shots.cjs').map(([id, angle]) => {
  const q = fieldNew[id],
    prior = fieldOld[id];
  const num = (v, d = 2) => v.toFixed(d).replace('.', ',');
  const photo = id + '-' + angle;
  const standing = id === 42;
  for (const build of ['before', 'after']) {
    for (const suffix of standing ? [''] : ['', '-close']) {
      const jpg = path.join(dir, 'views', build + '-' + photo + suffix + '.jpg');
      assert.ok(fs.statSync(jpg).size > 8000, jpg);
    }
  }
  const gap = (v) => num(100 * Math.abs(v), 1) + ' см';
  return {
    shot: photo,
    name: (q.big ? bosses : models)[q.key],
    grade: num(q.grade, 1),
    place: 'x = ' + num(q.x, 1) + '　z = ' + num(q.z, 1),
    standing,
    fact: standing
      ? 'На уступе один ботинок уходил под землю на ' +
        gap(prior.boots[0]) +
        ', второй висел над ней на ' +
        gap(prior.boots[1]) +
        '. Сейчас между подошвами и камнем ' +
        num(q.boots[0] * 1000, 0) +
        ' и ' +
        num(q.boots[1] * 1000, 1) +
        ' мм.'
      : 'Контрольная точка была ' +
        (prior.remote.reduced.ray < 0 ? 'ниже' : 'выше') +
        ' земли на ' +
        gap(prior.remote.reduced.ray) +
        '. Теперь она на ' +
        gap(q.remote.reduced.ray) +
        ' выше поверхности.',
    note: standing
      ? 'Снимок стоящего персонажа до падения. Здесь видно, как ботинки опираются на разные грани камня.'
      : 'Для снимка камера приближена. Земля показана с детализацией для расстояния 55 м до Риззи. Замер сделан на дальней модели.',
  };
});
function viewer(data) {
  const get = (name) => document.getElementById(name);
  const video = get('clip'),
    range = get('scrub'),
    play = get('play');
  const fmt = (v, n = 0) => v.toLocaleString('ru-RU', { maximumFractionDigits: n, minimumFractionDigits: n });
  const seq = data.clips.map((q, i) => ({
    name: q[0],
    start: Math.round(data.clips.slice(0, i).reduce((n, v) => n + v[2], 0) * 60),
  }));
  const clock = (i) =>
    Math.floor(i / 3600) +
    ':' +
    String(Math.floor(i / 60) % 60).padStart(2, '0') +
    '.' +
    String(i % 60).padStart(2, '0');
  const pressed = (node, on) => node.setAttribute('aria-pressed', String(on));
  const draw = (i) => {
    range.value = i;
    get('time').textContent = clock(i);
    get('at').textContent = fmt(i + 1) + ' / ' + fmt(2100);
    const stage = seq.findLastIndex((v) => i >= v.start);
    Array.from(get('cuts').children).forEach((b, n) => pressed(b, n === stage));
  };
  let called = false;
  function go(i, still = true) {
    const j = Math.max(0, Math.min(2099, i));
    if (still) video.pause();
    if (video.readyState > 0) video.currentTime = (j + 0.07) / 60;
    draw(j);
  }
  function animate() {
    called = false;
    draw(Math.min(2099, Math.floor(video.currentTime * 60 + 0.02)));
    if (!video.paused) {
      called = true;
      requestAnimationFrame(animate);
    }
  }
  video.onloadedmetadata = () => go(151);
  if (video.readyState > 0) go(151);
  video.onplay = () => {
    play.textContent = 'Пауза';
    if (!called) animate();
  };
  video.onpause = () => {
    play.textContent = 'Смотреть';
  };
  video.onended = () => draw(2099);
  video.onseeked = () => {
    if (!called) draw(Math.min(2099, Math.floor(video.currentTime * 60 + 0.02)));
  };
  video.onerror = () => (get('time').textContent = 'Файл ground.mp4 недоступен');
  play.onclick = () => (video.paused ? video.play() : video.pause());
  video.onclick = play.onclick;
  get('prev').onclick = () => go(Number(range.value) - 1);
  get('next').onclick = () => go(Number(range.value) + 1);
  range.oninput = () => go(Number(range.value));
  get('rate').onchange = (e) => (video.playbackRate = Number(e.target.value));
  get('sound').onclick = () => {
    video.muted = !video.muted;
    get('sound').textContent = video.muted ? 'Включить звук' : 'Звук включён';
    pressed(get('sound'), !video.muted);
  };
  for (const [i, s] of seq.entries()) {
    const el = document.createElement('button');
    el.textContent = s.name;
    el.onclick = () => go(s.start + (i === 7 ? 274 : i === 6 ? 109 : i === 2 ? 81 : 118));
    get('cuts').appendChild(el);
  }
  for (const b of get('layout').children) {
    b.onclick = () => {
      get('movie').dataset.view = b.dataset.view;
      for (const other of get('layout').children) pressed(other, other === b);
    };
  }
  document.addEventListener('keydown', (e) => {
    if (['SELECT', 'INPUT', 'BUTTON', 'A'].includes(document.activeElement?.tagName)) return;
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      go(+range.value + (e.code === 'ArrowLeft' ? -1 : 1));
      e.preventDefault();
    }
    if (e.code === 'Space') {
      play.click();
      e.preventDefault();
    }
  });
  const field = get('comparison');
  const wipe = get('wipe');
  function split() {
    field.style.setProperty('--split', wipe.value + '%');
    for (const b of get('options').children) pressed(b, b.dataset.split === wipe.value);
    get('stampBefore').hidden = +wipe.value < 18;
    get('stampAfter').hidden = +wipe.value > 77;
    field.querySelector('.seam').hidden = +wipe.value === 0 || +wipe.value === 100;
    wipe.setAttribute(
      'aria-valuetext',
      'Прежняя версия ' + wipe.value + '%, текущая ' + (100 - wipe.value) + '%'
    );
  }
  wipe.oninput = split;
  const scenes = get('evidence');
  let item,
    detail = 'close';
  function images() {
    const suffix = item.standing || detail === 'far' ? '.jpg' : '-close.jpg';
    get('viewOld').src = 'views/before-' + item.shot + suffix;
    get('viewNow').src = 'views/after-' + item.shot + suffix;
    for (const b of get('levels').querySelectorAll('button')) pressed(b, detail === b.dataset.range);
  }
  for (const b of get('levels').querySelectorAll('button')) {
    b.onclick = () => {
      detail = b.dataset.range;
      images();
    };
  }
  for (const sample of data.field.toSorted((a, b) => Number(b.shot === '55-1') - Number(a.shot === '55-1'))) {
    const button = document.createElement('button');
    scenes.appendChild(button);
    button.textContent = sample.name;
    button.onclick = () => {
      for (const b of scenes.children) pressed(b, b === button);
      get('levels').hidden = sample.standing;
      get('placeTitle').textContent = sample.name;
      item = sample;
      images();
      get('viewOld').alt = sample.name + ' до правок';
      get('viewNow').alt = sample.name + ' после правок';
      get('fieldPlace').textContent = sample.grade + '°　·　' + sample.place;
      get('fact').textContent = sample.fact;
      get('magnify').textContent = sample.note;
      wipe.value = 50;
      split();
    };
  }
  scenes.firstElementChild.click();
  for (const b of get('options').children) {
    b.onclick = () => {
      wipe.value = b.dataset.split;
      split();
    };
  }
  const places = get('places');
  const rowCount = (rows) => [1, 2].map((key) => rows.filter((v) => v[key][1] > 0).length);
  const both = rowCount(data.groups.flatMap((q) => q.rows));
  get('old').textContent = both[0];
  get('fresh').textContent = both[1];
  const table = (index) => {
    const { rows } = data.groups[index];
    const values = rowCount(rows);
    get('under').textContent =
      'Из ' +
      rows.length +
      ' поз ниже поверхности уходили ' +
      values[0] +
      ' до правок и ' +
      values[1] +
      ' после.';
    get('body').innerHTML = rows
      .map(([key, a, b]) => {
        const cell = ([n, m, x]) => {
          const bar = (100 * m) / n;
          return (
            '<td><div class="wash" style="--w:' +
            bar +
            '%">' +
            fmt(m) +
            ' из ' +
            fmt(n) +
            '</div></td><td>' +
            fmt(Math.max(0, -100 * x), 2) +
            '</td>'
          );
        };
        return '<tr><th scope="row">' + key + '</th>' + cell(a) + cell(b) + '</tr>';
      })
      .join('');
  };
  data.groups.forEach((q, i) => places.add(new Option(q.label, i)));
  places.onchange = () => table(+places.value);
  table(0);
  draw(151);
}
const html = `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Корованы · Падение на склоне</title>
<style>
@font-face{font-family:Royal;src:url(../../assets/cormorant-garamond-cyrillic-700-normal.woff2);font-weight:700}
@font-face{font-family:Golos;src:url(../../assets/golos-text-cyrillic-500-normal.woff2)}
@font-face{font-family:Golos;src:url(../../assets/golos-text-latin-500-normal.woff2);unicode-range:U+0000-00FF}
*{box-sizing:border-box}body{margin:0;background:#101515;color:#e2ded1;font:15px/1.5 Golos,sans-serif;font-variant-numeric:tabular-nums}
main{width:min(95%,1120px);margin:auto;padding:28px 0 52px}header,nav,.bar,footer,.summary{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
header,footer,.summary{justify-content:space-between}header span,small{font-size:11px;letter-spacing:.21em;color:#d6b77e;text-transform:uppercase}
h1,h2{font:700 clamp(32px,4vw,50px)/1 Royal,serif;color:#f8e3b6;margin:.17em 0 .31em}h2{font-size:clamp(25px,4vw,34px)}
button,a,select{border:1px solid #7f765b85;border-radius:3px;color:#eed7ac;background:#141b1b;padding:.52em .91em;font:inherit;cursor:pointer;text-decoration:none}
button[aria-pressed=true],#play{color:#1a160e;background:#f3d495;border-color:#f3d495}
button:hover,a:hover,select:hover{border-color:#f2d498}
#cuts{font-size:13px;gap:6px;margin:0 0 1em}#cuts button{flex:1 0 auto}
.deck{display:grid;grid-template-columns:minmax(0,1fr) 275px;gap:24px;align-items:start}
#movie{width:100%;aspect-ratio:16/9;position:relative;overflow:hidden;background:#080f11;box-shadow:0 0 0 1px #c8b48738}
video{width:100%;height:100%;display:block;cursor:pointer}
#movie:not([data-view=both]){width:50%;margin:auto;aspect-ratio:8/9}#movie:not([data-view=both]) video{width:200%}
#movie[data-view=right] video{transform:translateX(-50%)}
.controls{min-width:0}#scrub{width:100%;margin:17px 0 11px;accent-color:#e2b872;cursor:pointer}
.bar{font-size:13px;gap:6px}.bar button,.bar select{min-height:36px}#play{min-width:105px}
#time{margin-left:auto}#at{font-size:12px;color:#c2c8c4}
aside{background:#192120;padding:20px;border-top:2px solid #bd9861}
aside p,.foot{font-size:14px;color:#c4cbc1}
#layout{gap:5px;font-size:13px}#layout button{flex:auto}
#old,#fresh{font:500 34px/1.15 Golos,sans-serif;margin-right:7px}
.number{border-top:1px solid #ffffff25;padding:12px 0;display:flex;align-items:center;color:#ffc09b}
.fresh{color:#8fd5bc}aside .foot{font-size:12px;margin-bottom:0}
.summary{margin-top:44px;border-top:1px solid #beaa792f;padding-top:29px}
.scroller{overflow:auto}table{width:100%;min-width:704px;border-collapse:collapse;font-size:14px;text-align:right}
td,th{border-bottom:1px solid #fff2;padding:7px 12px}thead th{color:#e9c784;vertical-align:bottom}th{text-align:left;font-weight:500}thead tr:first-child th:not(:first-child){text-align:center;background:#192120}thead tr+tr th{text-align:right;font-size:12px;color:#aeb9ac}
td:nth-child(4),td:nth-child(5){color:#8fd5bc}.wash{padding:3px 8px;background:linear-gradient(to right,#a454343d var(--w),transparent var(--w))}footer{margin-top:27px;justify-content:start;font-size:13px}
@media(max-width:840px){.deck{display:block}aside{margin-top:1.4em}#movie:not([data-view=both]){width:min(100%,420px)}#movie:not([data-view=both]) video{position:absolute;left:0}#at{display:none}button,select{padding:.46em .61em}#cuts{font-size:12px}header{font-size:13px}main{padding:16px 0}}
@media(max-width:730px){
 table,tbody{display:block;min-width:0;width:100%}
 thead{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}
 tbody tr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 8px;padding:10px;border:1px solid #ffffff17;background:#121918;margin:.7em 0}
 tbody th{grid-column:1/-1;padding:3px 0 6px;color:#e8ce9c}
 td{text-align:left;border:none;padding:0;font-size:12px}
 td:nth-child(2){grid-column:1;grid-row:2}
 td:nth-child(3){grid-column:1;grid-row:3}
 td:nth-child(4){grid-column:2;grid-row:2}
 td:nth-child(5){grid-column:2;grid-row:3}
 td:nth-child(2):before,td:nth-child(4):before{display:block;color:#bcbfb4;font-size:11px;padding:4px 0}
 td:nth-child(2):before{content:'До правок'}
 td:nth-child(4):before{content:'Сейчас'}
 td:nth-child(3):after,td:nth-child(5):after{content:' см'}
 .wash{padding:2px 0}
}
.cross{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:24px;align-items:start}
#evidence,#options{font-size:13px;gap:6px;margin:0 0 1em}
#fieldPlace{font-size:13px;color:#9cd4c1}
#comparison{position:relative;aspect-ratio:110/78;overflow:hidden;--split:50%;isolation:isolate;background:#222}
#comparison img{display:block;width:100%;height:100%;object-fit:cover;position:absolute;pointer-events:none}
#comparison .stamp{position:absolute;pointer-events:none;top:11px;background:#0a1415cd;color:#fff3db;letter-spacing:.1em;text-transform:uppercase;padding:4px 9px;font-size:clamp(10px,1.4vw,12px)}
#stampBefore{left:10px}#comparison #stampAfter{right:10px;color:#ffe0a9}
#viewOld{clip-path:inset(0 calc(100% - var(--split)) 0 0)}
#comparison:focus-within{outline:2px solid #f9e8ba;outline-offset:2px}
#comparison input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:ew-resize;touch-action:pan-y}
#levels .bar{margin-top:6px}#levels button{flex:auto}#distance{scroll-margin-top:18px}
#comparison .seam{position:absolute;top:0;bottom:0;left:var(--split);border-left:2px solid #ffdf9f;pointer-events:none;transform:translateX(-1px)}
.seam span{position:absolute;top:50%;white-space:nowrap;left:-1px;transform:translate(-50%,-50%);display:grid;place-items:center;background:#0a1415c9;color:#ffdf9f;border:1px solid #ffdf9f;border-radius:50%;font-size:20px;width:45px;height:45px}
#options button{flex:auto;padding:.52em .57em}
.cross h2{margin:.5em 0}
#fact{color:#f3d495}
@media(max-width:840px){.cross{grid-template-columns:minmax(0,1fr);gap:0}.cross aside{margin-top:10px}#evidence button{flex:auto}}
</style></head><body><main>
<header><span>Корованы　/　Проверка физики</span><a href="../../index.html">Открыть игру</a></header>
<h1>Падение на склоне</h1>
<nav id="cuts" aria-label="Сцены"></nav>
<section class="deck"><div class="controls">
<div id="movie" data-view="both"><video id="clip" muted preload="auto" playsinline src="../../media/ground.mp4" aria-label="Сравнение версий"></video></div>
<input id="scrub" type="range" value="151" min="0" max="2099" step="1" aria-label="Кадр ролика">
<div class="bar"><button id="play">Смотреть</button><button id="prev" aria-label="Предыдущий кадр">−1</button><button id="next" aria-label="Следующий кадр">+1</button>
<select id="rate" aria-label="Скорость"><option value=".25">0,25×</option><option value=".5">0,5×</option><option value="1" selected>1×</option></select>
<button id="sound" aria-pressed="false">Включить звук</button><span id="time"></span><span id="at"></span></div>
</div>
<aside><h2>В кадре</h2><nav id="layout"><button data-view="left">До</button><button data-view="both" aria-pressed="true">Обе версии</button><button data-view="right">Сейчас</button></nav>
<p>Записи двух сборок совмещены покадрово. Ниже можно сравнить склоны на снимках после дополнительной правки. В конце ролика показана развязка охоты.</p>
<small>Погружение глубже 2 см</small>
<div class="number"><b id="old"></b> из 108 до правок</div><div class="number fresh"><b id="fresh"></b> из 108 сейчас</div>
<p class="foot">Стрелки меняют кадр, пробел запускает и останавливает просмотр. Последние две цифры на таймере обозначают кадр внутри секунды.</p></aside></section>
<section id="distance">
<div class="summary"><h2>На дальнем склоне</h2><span id="fieldPlace"></span></div>
<nav id="evidence" aria-label="Участки долины"></nav>
<div class="cross">
<div id="comparison">
<img id="viewNow" alt=""><img id="viewOld" alt="">
<span class="stamp" id="stampBefore">До</span><span class="stamp" id="stampAfter">Сейчас</span>
<div class="seam" aria-hidden="true"><span>‹　›</span></div>
<input id="wipe" type="range" value="50" min="0" max="100" aria-label="Сравнить снимки">
</div>
<aside>
<small>90 точек в горах</small>
<h2 id="placeTitle">На склоне</h2>
<nav id="options" aria-label="Наложение снимков"><button data-split="100">До</button><button data-split="50">Пополам</button><button data-split="0">Сейчас</button></nav>
<p id="fact"></p><div id="levels"><small>Детализация фигуры</small><nav class="bar"><button data-range="close">Вблизи</button><button data-range="far">С 55 м</button></nav></div><p class="foot" id="magnify"></p>
<p class="foot">Потяните границу на снимке влево или вправо.</p>
</aside>
</div>
<p class="foot">Эта серия сделана после первой правки падений. В режиме «Авто» при сниженной детализации на дистанции 55 м контрольная точка погружалась глубже 2 см в 25 из 90 случаев. В режиме «Скорость» на 30 м таких точек было 12. После второй правки в обоих режимах их осталось 0. Измерены те же места на том же рельефе.</p>
<nav class="bar"><a href="profiles/field-before.json">90 участков до</a><a href="profiles/field-after.json">Данные после</a></nav>
</section>
<div class="summary"><h2>108 контрольных падений</h2><select id="places" aria-label="Участок рельефа"></select></div>
<p id="under"></p><div class="scroller"><table><thead><tr><th rowspan="2">Модель</th><th colspan="2">До правок</th><th colspan="2">Сейчас</th></tr><tr><th>Вершины под землёй</th><th>Глубина, см</th><th>Вершины под землёй</th><th>Глубина, см</th></tr></thead><tbody id="body"></tbody></table></div>
<p class="foot">Таблица относится к отдельной серии из шести контрольных падений для каждой модели. Зафиксировано положение после остановки. В первом столбце каждой пары указано число вершин глубже 2 см от поверхности и полное число вершин. Во втором — глубина самой низкой точки. Небольшие различия в числе вершин связаны с исправлением швов ботинка.</p>
<footer><a href="profiles/slope-old.json">Исходные данные до</a><a href="profiles/slope-current.json">Данные после</a><a href="motion.html">Походка и мимика</a><a href="frames.html">Время кадров</a></footer>
</main><script>(${viewer.toString()})(${JSON.stringify({ clips, groups, field }).replaceAll('<', '\\u003c')})</script></body></html>`;
fs.writeFileSync(path.join(dir, 'ground.html'), html);
