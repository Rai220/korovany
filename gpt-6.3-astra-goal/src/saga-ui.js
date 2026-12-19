'use strict';
const raidColors = ['#edbc75', '#98d5dd', '#f99662'];
function raidTrace(index) {
  const a = waylays[index];
  const all = a.paths.flatMap((x) => x[1]),
    xs = all.map((p) => p[0]),
    zs = all.map((p) => p[1]);
  const dx = min(...xs),
    dz = min(...zs),
    w = max(...xs) - dx,
    h = max(...zs) - dz;
  const k = min(179 / w, 79 / h);
  const xy = ([x, z]) => [105 + (x - dx - w / 2) * k, 53 + (z - dz - h / 2) * k];
  const trace = a.paths
    .map(([, points], j) => {
      const route = points.map((p) => xy(p).join(',')).join(' ');
      return (
        '<polyline points="' +
        route +
        '" fill="none" stroke="' +
        (j ? '#d7e5e9' : 'currentColor') +
        '" stroke-width="' +
        (j ? 1.2 : 2.5) +
        '" ' +
        (j ? 'stroke-dasharray="4 3"' : '') +
        '/>'
      );
    })
    .reverse()
    .join('');
  const [x, y] = xy(a.paths[0][1][0]),
    [X, Y] = xy(a.paths[0][1].at(-1));
  return `<svg class="raidMap" viewBox="0 0 210 106" aria-hidden="true"><g opacity=".2" fill="none" stroke="currentColor" stroke-width=".7"><path d="M0 52h210M105 0v106"/><circle cx="105" cy="52" r="41"/><circle cx="105" cy="52" r="32"/></g>${trace}<circle cx="${x}" cy="${y}" r="4" stroke="#fff6dc" fill="#221f1c"/><path transform="translate(${X} ${Y})" d="M0 -7 5 0 0 7 -5 0Z" stroke="#39251c" fill="currentColor"/></svg>`;
}
function raidPage(g) {
  const s = g?.s,
    b = g?.saga?.book,
    trial = !g || s.sprintTrial;
  if (g && !b)
    return '<p>Контрабандисты выходят на связь только с вольной наездницей. Любой перегон можно пройти отдельно в главном меню.</p>';
  const active = b?.run;
  if (active)
    return (
      '<p>' +
      waylays[active.index].lead +
      '</p><div class="actions">' +
      action('back', 'Вернуться в погоню', 'primary') +
      action('abandonRaid', 'Бросить груз') +
      '</div>'
    );
  const msg = trial
    ? 'Заезд вне похода. Сохранения не изменятся.'
    : !s.sold
      ? 'Сначала доставь первый корован под арку двора.'
      : !g.saga.available()
        ? 'Для выхода на перехват спешься вне боя, выйди в долину и заверши другие заказы.'
        : 'Перехват начнётся у дороги. Каждый груз можно отдать жителям или продать один раз. За повторный рейс заплатят 32 золотых.';
  return (
    '<p class="raidIntro">' +
    msg +
    '</p><div class="raidList">' +
    waylays
      .map((a, i) => {
        const picked = b?.choices[i];
        const links = a.paths
          .map(([name], j) => {
            const path = passage(i, j),
              best = b?.records[i * 2 + j];
            const caption = `<b>${name}</b><small>${Math.round(path.length)} м  ·  ${best ? 'Рекорд ' + best.toFixed(1) : 'Лимит ' + path.limit} с${!j ? '  ·  Засады' : ''}</small>`;
            return (
              '<button ' +
              (trial || g.saga.available() ? 'data-action="raid-' + i + '-' + j + '"' : 'disabled') +
              '>' +
              caption +
              '</button>'
            );
          })
          .join('');
        const note =
          picked === 'gift'
            ? a.effect
            : picked === 'gold'
              ? 'Груз продан. Серебро досталось Риззи.'
              : trial
                ? ''
                : a.effect;
        return `<article style="--route:${raidColors[i]}">${raidTrace(i)}<div class="label">${['I', 'II', 'III'][i]}　/　${a.cargo}</div><h3>${a.name}</h3><p>${a.lead}</p>${note ? '<small>' + note + '</small>' : ''}<div class="trackChoice">${links}</div></article>`;
      })
      .join('') +
    '</div><p class="raidIntro">E — угнать и сдать груз. W — следовать дороге, A и D — поворачивать. J — бросить крюк. X — таран. Пробел — перелететь через огонь.</p>'
  );
}
function raidResult(g) {
  const r = g.saga.book.result,
    a = waylays[r.index],
    trial = g.s.sprintTrial;
  const subject = a.name + '  /  ' + a.paths[r.road][0];
  let body = `<div class="haulStats"><span><b>${r.age.toFixed(1)} с</b>Время</span><span><b>${r.load}%</b>Груз</span><span><b>${r.kills}</b>Сбито крюком</span></div>`;
  if (r.win && !trial && !r.settled) {
    body +=
      '<p>' +
      a.effect +
      '</p><div class="actions">' +
      action('raid-gift', a.gift, 'primary') +
      action('raid-gold', 'Продать груз  ·  +' + r.value + ' золотых') +
      '</div>';
  } else {
    const outcome = g.saga.book.choices[r.index];
    const msg = !r.win
      ? 'Цепь можно сорвать крюком или сломать тараном. Ударь первым, когда стрелок выйдет на фланг.'
      : trial
        ? 'В походе ты решишь, кому достанется груз.'
        : r.repeat
          ? 'Снова доставлено. Награда — 32 золотых.'
          : outcome === 'gift'
            ? a.epilogue
            : 'На этих монетах — клеймо форта. ' + r.value + ' золотых в кошеле.';
    body +=
      '<p>' +
      msg +
      '</p><div class="actions">' +
      (trial || !r.win ? action('raid-' + r.index + '-' + r.road, 'Повторить', 'primary') : '') +
      (trial
        ? action('raids', 'Все перегоны') + action('menu', 'Главное меню')
        : action('back', 'В долину', 'primary')) +
      '</div>';
  }
  return {
    label: subject,
    h: r.win ? (!trial && !r.settled ? 'Кому достанется груз?' : 'Корован спасён') : r.reason,
    body,
    closable: false,
  };
}
function raidAction(gui, a) {
  const book = game?.saga?.book;
  if (a === 'stormPath' && !game.saga?.run) {
    if (game.stockade?.track()) {
      game.focus = null;
      game.faceGoal();
    }
    gui.close();
    return true;
  }
  if (a === 'raids') {
    gui.open('raids');
    return true;
  }
  if (a === 'abandonRaid') {
    gui.close();
    game.saga.end(false, 'Отступление');
    return true;
  }
  if (a === 'raid-gift' || a === 'raid-gold') {
    game.saga.settle(a === 'raid-gift');
    return true;
  }
  if (a.startsWith('raid-')) {
    const [, i, j] = a.split('-').map(Number);
    if (!game || game.s.sprintTrial) gui.launch(3, chaseState(i, j));
    else game.saga?.start(i, j);
    return true;
  }
  if (a === 'back' && gui.screen === 'plunder') {
    const result = book.result;
    if (game.s.sprintTrial) {
      gui.menu();
      return true;
    }
    if (result.win && !result.settled) return true;
  }
  if (a === 'back' && gui.screen === 'raids' && game?.s.sprintTrial) {
    gui.open('plunder');
    return true;
  }
  return false;
}
function raidHud(g) {
  const v = $('raidstrip'),
    tag = $('hookCue'),
    s = g.saga,
    r = s?.run;
  v.hidden = !r;
  if (r) {
    const time = max(0, (r.phase === 'steal' ? 25 : s.path.limit) - r.age);
    $('haulTime').textContent = Math.ceil(time) + ' с';
    $('haulLeft').textContent = 'Груз ' + r.load + '%';
    $('haulBar').style.transform = 'scaleX(' + r.load / 100 + ')';
    v.classList.toggle('urgent', time < 5 || r.load < 40);
  }
  if (!s || !g.mount || inside || g.mount.flight || g.s.bossActive) {
    tag.hidden = true;
    return;
  }
  const gate = s.gateAhead(),
    t = s.target(),
    a = gate?.a || t?.n;
  tag.hidden = !a || !!s.throw;
  if (tag.hidden) return;
  const fire = a.kind === 'fire',
    near = gate && gate.delta < 5.1;
  const goal = vec(a.x, walkingSurface(a.x, a.z) + (gate ? 2.21 : 2.63), a.z).project(camera);
  const bearing = sin(angle(g.p, a) - g.s.yaw);
  if (goal.z > 1 || goal.z < 0) {
    goal.x = -Math.sign(bearing);
    goal.y = 0.19;
  }
  const ready = s.cool <= 0.01 && !s.throw;
  const label = fire
    ? near
      ? 'Пробел   Прыжок'
      : 'Впереди огонь'
    : g.p.range
      ? '1   Взять крюк'
      : gate
        ? ready
          ? 'J   Сорвать цепь'
          : 'X   Проломить'
        : ready
          ? 'J   Сбить стрелка'
          : 'Уклониться   X';
  tag.classList.toggle('red', !!(near || (!gate && a.bolt < 1.42)));
  if (tag.textContent !== label) tag.textContent = label;
  tag.style.left = clamp(goal.x * 50 + 50, 24, 76) + '%';
  tag.style.top = clamp(50 - goal.y * 50, 24, 49) + '%';
}
function sagaChapter(g) {
  if (!g.saga) return '';
  const s = g.s,
    post = g.stockade?.summary(),
    quest = s.hunt;
  const chapters = [
    'День, когда упало небо',
    'Слово у очага',
    'Три ноты',
    'Крылья над перевалом',
    'После огня',
  ];
  const k = quest.slain ? 4 : s.fragments === 7 && quest.oath ? 3 : quest.oath ? 2 : s.byre?.bell ? 1 : 0;
  const items = depthsLore
    .map((a, i) => {
      const hall = s.halls[['echo', 'roots', 'forge'][i]]?.depth;
      return `<details><summary>${hall?.won ? '✓ ' : ''}${a.title}<small>${hall?.won ? a.gift : (hall?.step || 0) + ' / 3'}</small></summary><p>${a.hint} ${a.bonus}</p></details>`;
    })
    .join('');
  return (
    `<div class="chapter"><div class="chapterTitle"><div class="label">Глава ${['I', 'II', 'III', 'IV', 'V'][k]}</div><h3>${chapters[k]}</h3><div class="actions two">${action('page-8', 'Перегоны · ' + s.saga.choices.filter(Boolean).length + '/3')}${action('page-7', 'Школа клинка')}</div></div><div class="undertown"><div class="label">Спуск из святилищ</div>${items}</div></div>` +
    (post
      ? '<div class="siegeNote"><h3>Чёрная застава</h3><p>' +
        post +
        '</p>' +
        (!s.stockade?.rescued && !inside
          ? action('stormPath', s.stockade?.tracking ? 'Перестать следить' : 'Взять след')
          : '') +
        '</div>'
      : '')
  );
}
function sagaFinale(g) {
  const s = g.s,
    b = g.saga.book;
  const close = g.saga.ending(),
    helped = s.stockade?.rescued;
  let text = b.choices
    .map((q, i) =>
      q === 'gift'
        ? waylays[i].epilogue
        : q === 'gold'
          ? [
              'На полях тихо. Последние мешки зерна ушли на мельницу гарнизона.',
              'Клинки с клеймом Брона теперь носят стражники форта.',
              'Марта бережёт последнюю бочку масла для зимы.',
            ][i]
          : ''
    )
    .filter(Boolean);
  if (helped)
    text.push('Мина уже строит новый амбар. Аксен вбил гарпун в землю и повесил на него свой плащ.');
  return (
    '<div class="sagaEnd"><div class="label">Эпилог</div><h3>' +
    { sagaMercy: 'Первая весна', sagaGold: 'Цена тишины', sagaHome: 'Дорога домой' }[close] +
    '</h3></div><p>' +
    text.join(' ') +
    '</p>'
  );
}
