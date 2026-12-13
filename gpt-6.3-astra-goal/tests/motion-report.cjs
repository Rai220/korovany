// A read-only viewer for samples produced by revision.cjs.
const fs = require('node:fs');
const path = require('node:path');
const target = path.join(__dirname, 'results');
const raw = fs.readFileSync(path.join(target, 'profiles/valley-motion.json'), 'utf8');
function inspect(input) {
  const id = (s) => document.getElementById(s),
    card = id('details'),
    canvas = id('plot'),
    slider = id('frame');
  const trace = (key) => input[key].guards[Number(id('knight').value)];
  const k = 180 / Math.PI;
  const cases = [
    [
      'Ива · губы',
      'Раскрытие рта',
      '%',
      0,
      'Один дубль Ивы, одно положение головы и 60 отсчётов в секунду. График показывает действительное значение формы челюсти на сетке.',
      (g) => g.take.map((q) => q[2] * 100),
    ],
    [
      'Ива · кивок',
      'Наклон головы',
      '°',
      0,
      'Звук считывается из одной монофонической записи. Амплитуда каждого слога теперь влияет на губы. Наклон головы следует за целой фразой.',
      (g) => g.take.map((q) => q[3]),
    ],
    [
      'Отряд · колено',
      'Сгиб колена',
      '°',
      20,
      'Прямой спуск от Чёрного форта. Удерживается W. Колено меряется с 67-го по 214-й кадр, всего 148 отсчётов.',
      (g, key) =>
        trace(key)
          .trace.slice(67, 215)
          .map((q) => q[2]),
    ],
    [
      'Отряд · скорость',
      'Скорость ходьбы',
      ' м/с',
      20,
      'Скорость, полученная скелетом. В старой сборке за короткими разгонами следовали полные остановки. В новой сборке измеряется пройденное расстояние.',
      (g, key) =>
        trace(key)
          .trace.slice(67, 215)
          .map((q) => q[1]),
    ],
    [
      'Корован · поворот',
      'Поворот в дождь',
      '°',
      31.2,
      'Поворот с W и A, затем движение прямо. Пунктирная линия отмечает отпускание A. В карточках показан дополнительный поворот после отпускания.',
      (g) => {
        const a = g.rides[3].trace;
        return a.map((q) => k * (q[2] - a[0][2]));
      },
    ],
    [
      'Корован · выбег',
      'Путь после отпускания W',
      ' м',
      31.2,
      'Движение по мокрой дороге со скоростью 6,4 м/с. Через полторы секунды клавиша отпущена. Измеряется полный путь до остановки.',
      (g) => {
        const a = g.rides[2].trace;
        return a.map((q, j) => (j < 90 ? 0 : q[3] - a[89][3]));
      },
    ],
  ];
  const fmt = (v, places = 2) => v.toLocaleString('ru-RU', { maximumFractionDigits: places });
  const color = ['#ff9879', '#79dfc8'];
  let series,
    unit,
    scene = 0;
  const keys = ['old', 'current'];
  function show(j) {
    scene = Number(j);
    const q = cases[scene];
    for (const [i, b] of Array.from(id('tabs').children).entries())
      b.setAttribute('aria-pressed', i === scene);
    id('person').hidden = scene < 2 || scene > 3;
    id('title').textContent = q[1];
    card.textContent = q[4];
    unit = q[2];
    series = keys.map((key) => q[5](input[key], key));
    const metric = (arr) =>
      scene === 3
        ? arr.filter((x) => x < 0.01).length
        : scene >= 4
          ? arr.at(-1) - arr[89]
          : Math.max(...arr.slice(1).map((v, i) => Math.abs(v - arr[i])));
    const suffix = scene === 3 ? ' кадров' : scene === 0 ? ' п. п.' : unit;
    for (let i = 0; i < 2; i++) id('r' + i).textContent = fmt(metric(series[i])) + suffix;
    id('what').textContent = [
      'Наибольший скачок за кадр',
      'Наибольший скачок за кадр',
      'Наибольший скачок за кадр',
      'Кадры без шага',
      'Доворот после отпускания',
      'Выбег до остановки',
    ][scene];
    slider.max = series[0].length - 1;
    slider.value = scene >= 4 ? 90 : Math.floor(series[0].length * 0.36);
    id('clip').textContent = 'Сравнить в видео с ' + fmt(q[3], 1) + ' с';
    plot();
  }
  function plot() {
    const r = canvas.getBoundingClientRect();
    if (!r.width) return;
    const d = Math.min(devicePixelRatio, 2),
      w = r.width,
      h = r.height;
    canvas.width = Math.round(d * w);
    canvas.height = Math.round(d * h);
    const ctx = canvas.getContext('2d');
    ctx.scale(d, d);
    const a = series.flat(),
      hi = Math.max(...a),
      lo = Math.min(0, ...a),
      range = Math.max(hi - lo, 0.01);
    const n = series[0].length - 1,
      at = +slider.value;
    const X = (j) => 49 + ((w - 66) * j) / n,
      Y = (v) => 12 + (h - 44) * (1 - (v - lo) / range);
    ctx.font = '12px Golos,sans-serif';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#bdc6c5';
    ctx.textAlign = 'right';
    for (let i = 0; i <= 4; i++) {
      const v = lo + (range * i) / 4,
        y = Y(v);
      ctx.strokeStyle = '#ffffff20';
      ctx.beginPath();
      ctx.moveTo(X(0), y);
      ctx.lineTo(X(n), y);
      ctx.stroke();
      ctx.fillText(fmt(v, hi < 6 ? 1 : 0), 43, y + 4);
    }
    ctx.textAlign = 'center';
    for (let i = 0; i <= n; i += window.innerWidth < 590 ? 60 : 30)
      ctx.fillText(fmt(i / 60, 1) + ' с', X(i), h - 9);
    if (scene >= 4) {
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = '#f7d797';
      ctx.beginPath();
      ctx.moveTo(X(89), 8);
      ctx.lineTo(X(89), h - 32);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.strokeStyle = '#f5e3c291';
    ctx.beginPath();
    ctx.moveTo(X(at), 4);
    ctx.lineTo(X(at), h - 31);
    ctx.stroke();
    series.forEach((arr, i) => {
      ctx.lineWidth = i ? 2.35 : 1.46;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.strokeStyle = color[i];
      arr.forEach((v, j) => ctx.lineTo(X(j), Y(v)));
      ctx.stroke();
      ctx.fillStyle = color[i];
      ctx.beginPath();
      ctx.arc(X(at), Y(arr[at]), 4.2, 0, 6.284);
      ctx.fill();
      id('value' + i).textContent = fmt(arr[at]) + unit;
    });
    id('time').textContent = fmt(at / 60, 3) + ' с　·　кадр ' + (at + (scene === 2 || scene === 3 ? 67 : 0));
  }
  cases.forEach((q, i) => {
    const button = document.createElement('button');
    button.textContent = q[0];
    button.onclick = () => show(i);
    id('tabs').appendChild(button);
  });
  canvas.onpointermove = (e) => {
    const r = canvas.getBoundingClientRect();
    slider.value = Math.round(((e.clientX - r.left - 49) / (r.width - 66)) * Number(slider.max));
    plot();
  };
  slider.oninput = plot;
  id('knight').onchange = () => show(scene);
  id('clip').onclick = () => {
    const v = id('player');
    v.hidden = false;
    v.src = '../../media/valley.mp4#t=' + cases[scene][3];
    v.play().catch(() => {});
    v.scrollIntoView({ block: 'nearest' });
  };
  window.addEventListener('resize', plot);
  show(0);
}
const documentText = `<!doctype html><html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Корованы · Движение</title>
<style>
@font-face{font-family:Royal;src:url('../../assets/cormorant-garamond-cyrillic-700-normal.woff2');font-weight:700}
@font-face{font-family:Golos;src:url('../../assets/golos-text-cyrillic-500-normal.woff2')}
@font-face{font-family:Golos;src:url('../../assets/golos-text-latin-500-normal.woff2');unicode-range:U+0000-00FF}
*{box-sizing:border-box}body{background:#0c1719;color:#e8e7db;font:16px/1.5 Golos,sans-serif;margin:0}main{max-width:1170px;margin:auto;padding:clamp(14px,3vw,50px)}nav,header,footer,.key{display:flex;align-items:center;gap:10px;flex-wrap:wrap}header,footer{justify-content:space-between}header,footer,.key{font-size:14px;color:#afc6c4}h1,h2{font:700 2.86rem/1.13 Royal,serif;margin:.43em 0;color:#ffe0aa}h2{font-size:2.1rem}a{color:#d2dbbd;text-decoration-color:#8c865b;text-underline-offset:4px}button,select{font:inherit;color:#d8eee9;border:1px solid #4c625d;background:#152425;padding:.62em 1.07em;cursor:pointer;border-radius:3px}button[aria-pressed=true],button:hover{background:#f6d497;color:#231c14}article{border-block:1px solid #af925638;margin:1.6em 0;padding:1em 0;display:grid;grid-template-columns:1fr 2fr;gap:2rem}#plot{width:100%;height:300px;touch-action:pan-y}#frame{width:100%;accent-color:#d3b678}p{color:#adbfbc}section{min-width:0}.before,#value0{color:#ff9879}.after,#value1{color:#79dfc8}strong{font-size:1.44em}label{font-size:.886em}label select{margin-left:.6em}video{width:100%;margin:1em 0}.key{justify-content:space-between}.key>span{font-variant-numeric:tabular-nums}.foot{font-size:14px;color:#92aca7;margin-top:1.71em}@media(max-width:780px){article{grid-template-columns:1fr;gap:1em}h1{font-size:2rem}nav{font-size:13px;gap:.4em}#plot{height:230px}}
</style></head><body><main>
<header><span>КОРОВАНЫ　/　ДОЛИНА</span><a href="../../index.html">Вернуться в игру</a></header>
<h1>Движение до и после правок</h1>
<nav id="tabs" aria-label="Эпизод"></nav>
<article><section><h2 id="title"></h2><label id="person" hidden>Спутник<select id="knight"><option value="0">Первый</option><option value="1">Второй</option><option value="2">Третий</option><option value="3">Четвёртый</option></select></label><p id="details"></p><div id="what"></div>
<div class="key before">До <strong id="r0"></strong></div><div class="key after">Сейчас <strong id="r1"></strong></div></section>
<section><div class="key"><span id="time"></span><span id="value0"></span><span id="value1"></span></div>
<canvas id="plot" aria-label="Сравнение двух записей"></canvas>
<input id="frame" type="range" min="0" max="100" aria-label="Кадр"></section></article>
<footer><button id="clip">Показать в игре</button><a href="profiles/valley-motion.json">Данные JSON</a><a href="ground.html">Падения на склоне</a><a href="frames.html">Время кадров</a></footer>
<video controls hidden id="player" preload="none" playsinline></video>
<p class="foot">Измерения сделаны при фиксированном шаге симуляции 1/60 секунды. В сравнительном ролике показаны те же действия. Камера и длительность фрагментов различаются. Для мимики использована одна и та же запись Ивы при частоте дискретизации 48 кГц.</p></main>
<script>(${inspect.toString()})(${raw.replaceAll('<', '\\u003c')})</script></body></html>`;
fs.writeFileSync(path.join(target, 'motion.html'), documentText);
