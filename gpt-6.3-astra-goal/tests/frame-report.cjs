// Build an offline, read-only plot of the recorded frame intervals. Keep
// every raw sample in the JSON logs, including the cold software frames.
const fs = require('node:fs'),
  path = require('node:path');
const dir = path.resolve(__dirname, 'results');
const read = (name) => JSON.parse(fs.readFileSync(path.join(dir, 'profiles', name + '.json'), 'utf8'));
const series = [
  ['Углекрыл', 'valley-hunt'],
  ['Сравнение на Metal', 'valley-metal'],
  ['Налёт и побег', 'valley-opening'],
  ['Маршал Астор', 'valley-combat'],
  ['SwiftShader', 'valley-software'],
].map(([label, name]) => ({ label, name, data: read(name) }));

function ready(inputs) {
  const el = (id) => document.getElementById(id);
  const scenes = {
    road: 'Площадь',
    followers: 'Чёрный форт',
    span: 'Мост у водопада',
    hunt: 'Охота на Углекрыла',
    rider: 'Поездка верхом',
    pass: 'Подъём',
    rain: 'Гроза',
    raid: 'Штурм',
    duel: 'Начало поединка',
    match: 'Маршал Астор',
    prologue: 'Корован у амбара',
  };
  const f = (v, d = 1) => (v == null ? '—' : v.toFixed(d).replace('.', ','));
  const tab = (name, id) => '<button data-index="' + id + '">' + name + '</button>';
  const listen = (parent, callback) =>
    parent.addEventListener('click', (e) => {
      const button = e.target.closest('button');
      if (button) callback(button.dataset.index);
    });
  const active = (root, id) => {
    for (const b of root.children) b.setAttribute('aria-pressed', String(b.dataset.index === String(id)));
  };
  const shots = {
    portrait: 'Риззи',
    approach: 'Дракон',
    flame: 'Пламя',
    breakout: 'Ворота',
    road: 'Корован',
    control: 'Управление',
    arrive: 'Появление',
    inhale: 'Вдох',
    breath: 'Выдох',
    circle: 'Разворот',
    fall: 'Звон',
    down: 'На земле',
    lunge: 'Взмах',
    claw: 'Когти',
    leap: 'Взлёт',
    rage: 'Ярость',
    shower: 'Пеплопад',
    embers: 'Угли',
    fallen: 'Победа',
  };
  let cuts = [];
  let group = 0,
    selection = 'hunt',
    runs = [],
    marked = 0;
  el('tabs').innerHTML = inputs.map((q, i) => tab(q.label, i)).join('');
  const select = (id) => {
    group = Number(id);
    const source = inputs[group],
      d = source.data;
    const keys = [...new Set(d.records.flatMap((r) => r.scenes.map((a) => a.name)))];
    el('scenes').innerHTML = keys.map((k) => tab(scenes[k] || k, k)).join('');
    el('scenes').hidden = keys.length < 2;
    el('view').textContent =
      (d.software ? 'SwiftShader' : 'Metal') +
      '　·　' +
      d.width +
      ' × ' +
      d.height +
      '　·　' +
      (d.live ? 'Обычная камера и звук' : d.warm ? 'После 32 кадров прогрева' : 'Фиксированное разрешение') +
      '　·　' +
      d.cores +
      ' логических ядер';
    el('raw').href = 'profiles/' + source.name + '.json';
    el('stamp').textContent = new Date(d.started).toLocaleString('ru-RU') + '　·　Chromium ' + d.browser;
    el('note').textContent = [
      'Бой в реальном времени от звонницы до победы. Обычная камера, озвучка и адаптивное разрешение. На графике отмечены фазы полёта, тарана и огненного дождя.',
      'Одинаковые команды поданы обеим сборкам. Сначала предыдущая, затем два прогона новой и в конце контрольный прогон предыдущей. Окно и разрешение сцены фиксированы.',
      'Новый поход вольной наездницы со звуком. От первого кадра до передачи управления после налёта и побега стада.',
      'Автоматический игрок атакует и отвечает на сигналы противника. Камера и звуковая дорожка работают в обычном режиме.',
      'Программная отрисовка делит процессор с другими задачами. Первые 32 кадра на площади сохранены отдельно в журнале прогрева.',
    ][group];
    active(el('tabs'), id);
    choose(keys.includes(selection) ? selection : keys[0]);
  };
  const choose = (k) => {
    selection = k;
    active(el('scenes'), k);
    const d = inputs[group].data;
    runs = d.records.flatMap((run, j) => run.scenes.filter((q) => q.name === k).map((q) => ({ run, j, q })));
    el('body').innerHTML = runs
      .map(
        ({ run, j, q }, i) =>
          '<tr><td><button data-index="' +
          i +
          '">' +
          (run.build === 'A' ? 'До' : 'Сейчас') +
          ' · ' +
          (j + 1) +
          '</button></td>' +
          [
            f(q.fps, 2),
            q.frames,
            f(q.p50),
            f(q.p95),
            f(q.p99),
            q.over40,
            f(q.testCores, 2),
            f(q.otherCores, 2),
            f(run.idle.gpuMean),
            f(q.gpuMean),
            q.calls,
          ]
            .map((v) => '<td>' + v + '</td>')
            .join('') +
          '</tr>'
      )
      .join('');
    pick(
      Math.max(
        0,
        runs.findIndex((a) => a.run.build === 'B')
      )
    );
  };
  const pick = (i) => {
    marked = Number(i);
    const { run, j, q } = runs[marked];
    for (const b of el('body').querySelectorAll('button'))
      b.setAttribute('aria-pressed', String(+b.dataset.index === marked));
    el('title').textContent =
      scenes[selection] + ' · ' + (run.build === 'A' ? 'До правок' : 'Сейчас') + ' · ' + (j + 1);
    el('actual').textContent = ((q.sizes || []).join(' → ') || q.res.join(' × ')).replaceAll('x', ' × ');
    el('stats').innerHTML = [
      [f(q.fps, 2), 'кадра/с'],
      [f(q.p95) + ' мс', '95-й процентиль'],
      [f(Math.max(...q.stamps)) + ' мс', 'Худший кадр'],
      [f(q.otherCores, 2), 'Ядер занято фоном'],
    ]
      .map(([v, t]) => '<div><b>' + v + '</b><small>' + t + '</small></div>')
      .join('');
    cuts = (q.marks || []).filter((m, k, list) => !k || m.stage !== list[k - 1].stage);
    el('cuts').innerHTML = cuts.map((m) => tab(shots[m.stage] || m.stage, m.frame)).join('');
    el('cuts').hidden = !cuts.length;
    const control = el('frame');
    el('short').hidden = q.stamps.length >= 20;
    control.max = q.stamps.length - 1;
    control.value = q.stamps.indexOf(Math.max(...q.stamps));
    plot();
  };
  function plot() {
    const s = runs[marked]?.q.stamps;
    if (!s) return;
    const at = +el('frame').value;
    const high = Math.max(42, Math.ceil(Math.max(...s) / 10) * 10);
    const canvas = el('chart'),
      W = canvas.clientWidth,
      H = canvas.clientHeight,
      r = window.devicePixelRatio || 1;
    canvas.width = W * r;
    canvas.height = H * r;
    const c = canvas.getContext('2d');
    c.scale(r, r);
    const labels = cuts.length > 0 && W > 740;
    const top = labels ? 43 : 21;
    const x = (i) => 45 + (i * (W - 60)) / Math.max(1, s.length - 1),
      y = (v) => H - 28 - ((H - 28 - top) * v) / high;
    c.font = '12px system-ui';
    c.lineWidth = 1;
    c.textAlign = 'right';
    let before = -100;
    for (const val of [0, 16.67, 33.33, high * 0.5, high * 0.75, high].sort((a, b) => a - b)) {
      if (before > 0 && Math.abs(y(val) - before) < 16) continue;
      before = y(val);
      c.strokeStyle = val === 16.67 ? '#b79f6855' : '#7d807c42';
      c.beginPath();
      c.moveTo(45, y(val));
      c.lineTo(W - 15, y(val));
      c.stroke();
      c.fillStyle = '#ccbfa7';
      c.fillText(val === 16.67 ? '16,7' : String(Math.round(val)), 39, y(val) + 4);
    }
    if (cuts.length) {
      c.save();
      c.setLineDash([3, 4]);
      c.strokeStyle = '#cbaa7069';
      c.fillStyle = '#d6b77f';
      c.textAlign = 'left';
      const right = [0, 0];
      for (const m of cuts) {
        const px = x(Math.max(0, m.frame - 1));
        c.beginPath();
        c.moveTo(px, top - 5);
        c.lineTo(px, H - 28);
        c.stroke();
        if (labels) {
          const name = shots[m.stage] || m.stage;
          const width = c.measureText(name).width;
          const start = Math.min(px + 3, W - width - 5);
          const row = right.findIndex((last) => last + 8 < start);
          if (row >= 0) {
            c.fillText(name, start, 15 + row * 16);
            right[row] = start + width;
          }
        }
      }
      c.restore();
    }
    const line = () => {
      c.beginPath();
      s.forEach((v, i) => {
        if (!i) c.moveTo(x(i), y(v));
        else c.lineTo(x(i), y(v));
      });
    };
    line();
    c.strokeStyle = '#85c5b6';
    c.lineWidth = 1.37;
    c.stroke();
    c.lineTo(x(s.length - 1), y(0));
    c.lineTo(45, y(0));
    c.closePath();
    const fade = c.createLinearGradient(0, 0, 0, H);
    fade.addColorStop(0, '#85c5b646');
    fade.addColorStop(1, '#7ec4af05');
    c.fillStyle = fade;
    c.fill();
    for (let i = 0; i < s.length; i++)
      if (s[i] > 40) {
        c.fillStyle = '#f28b64';
        c.fillRect(x(i) - 1, y(s[i]) - 1, 2.6, 2.6);
      }
    c.fillStyle = '#efd7a2';
    c.fillRect(x(at) - 0.5, top - 6, 1, H - 21 - top);
    c.beginPath();
    c.arc(x(at), y(s[at]), 4.3, 0, 2 * Math.PI);
    c.fill();
    c.fillStyle = '#ccbfa7';
    c.fillText('Интервалы · ' + s.length, W - 15, H - 5);
    let time = 0;
    for (let i = 0; i <= at; i++) time += s[i];
    const segment = cuts.findLast((m) => m.frame <= at + 1);
    if (segment) active(el('cuts'), segment.frame);
    el('point').textContent =
      (segment ? shots[segment.stage] + '　·　' : '') +
      'Кадр ' +
      (at + 1) +
      '　·　' +
      f(time / 1000, 3) +
      ' с　·　' +
      f(s[at], 2) +
      ' мс';
  }
  el('chart').addEventListener('pointermove', (e) => {
    const field = el('frame');
    field.value = Math.round(((e.offsetX - 45) / (el('chart').clientWidth - 60)) * +field.max);
    plot();
  });
  el('frame').oninput = plot;
  listen(el('cuts'), (id) => {
    el('frame').value = Math.max(0, Number(id) - 1);
    plot();
  });
  listen(el('body'), pick);
  listen(el('tabs'), select);
  listen(el('scenes'), choose);
  window.addEventListener('resize', plot);
  select(0);
}

const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Корованы · Время кадра</title>
<style>
@font-face{font-family:Royal;src:url(../../assets/cormorant-garamond-cyrillic-700-normal.woff2)}
@font-face{font-family:Golos;src:url(../../assets/golos-text-cyrillic-500-normal.woff2)}
*{box-sizing:border-box}
body{margin:0;color:#eee6d5;background:radial-gradient(ellipse at top right,#282822,#151614 61%);font:15px/1.55 Golos,system-ui,sans-serif;min-height:100vh;font-variant-numeric:tabular-nums}
main{width:min(1180px,94vw);margin:0 auto;padding:40px 0}
header,.chartTop,footer{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
h1,h2{margin:0;font:700 48px/1.03 Royal,Georgia,serif}
h2{font-size:28px}
header small{letter-spacing:.21em;text-transform:uppercase;font-size:11px;color:#d9b479}
nav[hidden]{display:none}nav{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding-top:19px}
button,a{color:#ffe3af;cursor:pointer;padding:.52em .85em;font:inherit;text-decoration:none;border-radius:3px;background:none;border:1px solid #ad997856;}
button:hover,a:hover,button:focus-visible,a:focus-visible{background:#38322b}
button[aria-pressed=true]{background:#e8ca90;color:#23180f;border-color:#e8ca90}
#view,#stamp,small,#note,footer,p{color:#bdb8a8}
#view{font-size:.91em;margin:15px 0 27px}
#note{margin:18px 0 0}
#scenes{font-size:13px;padding-top:10px}
#scenes button{border-color:transparent}
#scenes button[aria-pressed=true]{color:#9bdcce;border-color:#76ad9b8c;background:#2a3934}
#stats{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-block:27px}
#stats div{padding:.9rem 1.3rem;border-left:2px solid #af945a;border-block:1px solid #af945a44;background:#151614ab}
#stats b{display:block;font:500 1.86em/1.29 system-ui;color:#f4dbb1;letter-spacing:-.02em}
#stats small{font-size:.818em}#short{color:#ebc079;font-size:.9em}
figure{margin:0;border:1px solid #8b846640;background:#151915bd;padding:19px}
canvas{display:block;width:100%;height:218px}
#cuts{font-size:.84em;padding:.82em 0;margin-left:3em}
#cuts button{padding:.31em .61em}
#point{color:#dfc994}
.chartTop span{font-size:.89em}
.chartTop em{color:#fb9368;font-style:normal}
input{width:calc(100% - 45px);margin-left:37px;accent-color:#d5b57e}
.scroller{overflow:auto;margin:24px 0 14px}
table{table-layout:auto;min-width:100%;width:max-content;border-collapse:collapse;font-size:.88em}
td,th{padding:.59em .826em;white-space:nowrap;text-align:right;border-bottom:1px solid #8b846652}
th:first-child,td:first-child{text-align:left;}
th{font-weight:500;color:#cbb692}
td:nth-child(2){color:#a4d5c9}td:first-child,th:first-child{position:sticky;left:0;background:#191a18}
article{border-top:1px solid #98886e59;padding-top:20px;display:grid;grid-template-columns:1fr 1fr;gap:4vw}
article p{margin:.6em 0;font-size:.92em}
article h2{color:#dfcba8}
footer{font-size:.84em;margin-top:15px}
@media(max-width:720px){#cuts{margin-left:0}#stats{gap:8px;grid-template-columns:1fr 1fr;margin-block:19px}#stats b{font-size:1.45em}#stats div{padding:.69rem}h1{font-size:36px}article{grid-template-columns:1fr}body{font-size:14px}main{padding:22px 0}figure{padding:9px}nav{font-size:13px}canvas{height:184px}}
</style></head><body><main>
<header><div><small>Корованы　 /　 Apple M4 Pro</small><h1>Время кадра</h1></div><a href="../../index.html">Открыть игру</a></header>
<nav id="tabs" aria-label="Тип замера"></nav><div id="note"></div>
<nav id="scenes" aria-label="Игровая сцена"></nav><div id="view"></div>
<div class="chartTop"><h2 id="title"></h2><span id="actual"></span></div>
<div id="stats"></div>
<p id="short" hidden>Меньше 20 интервалов. В этой короткой записи P95 и P99 могут совпадать с самым долгим кадром. Для оценки посмотрите все точки на графике.</p>
<figure><div class="chartTop"><span id="point"></span><span>Время в мс　 <em>● Более 40 мс</em></span></div>
<nav id="cuts" aria-label="Эпизоды" hidden></nav><canvas id="chart" aria-label="Время кадра в миллисекундах"></canvas>
<input type="range" id="frame" min="0" max="100" aria-label="Номер кадра"></figure>
<div class="scroller"><table><thead><tr><th>Прогон</th><th>FPS</th><th>Кадры</th><th>P50, мс</th><th>P95, мс</th><th>P99, мс</th><th>&gt;40 мс</th><th>CPU тест</th><th>CPU фон</th><th>GPU до, %</th><th>GPU всего, %</th><th>Вызовы</th></tr></thead><tbody id="body"></tbody></table></div>
<article>
<section><h2>Как читать график</h2><p>Выберите строку таблицы и проведите мышью по графику или переместите ползунок. При частоте 60 Гц один кадр занимает около 16,7 мс. P95 показывает время, в которое уложились 95% интервалов между кадрами. Вызовы — медианное число команд отрисовки основной сцены за кадр.</p></section>
<section><h2>Что происходило на компьютере</h2><p>CPU выражен в эквиваленте занятых логических ядер. Тест включает браузер и его дочерние процессы. Фон — остальная работа на компьютере. GPU показывает суммарную загрузку устройства перед открытием игры и во время замера. По этим показателям нельзя отделить долю игры на GPU.</p></section>
</article>
<footer><span id="stamp"></span><a href="ground.html">Падения на склоне</a><a href="motion.html">Движение персонажей</a><a id="raw">Исходные интервалы в JSON</a></footer>
</main><script>(${ready.toString()})(${JSON.stringify(series).replaceAll('<', '\\u003c')})</script></body></html>`;
fs.writeFileSync(path.join(dir, 'frames.html'), html);
