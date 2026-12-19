'use strict';
const journalPages = [
  'Поход',
  'Корованы',
  'Чудовища',
  'Гонки',
  'Снаряжение',
  'Жители',
  'Реплики',
  'Школа клинка',
  'Перегоны',
];
const tack = [
  { key: 'speed', label: 'Сёдла попутного ветра', help: 'Корованы движутся на 17% быстрее.', cost: 88 },
  { key: 'ram', label: 'Бубенцы грома', help: 'Урон от тарана повышается с 76 до 125.', cost: 115 },
  { key: 'ford', label: 'Поплавки для тюков', help: 'Стадо сохраняет скорость вброд.', cost: 69 },
  { key: 'trade', label: 'Печать сыроваров', help: 'Доплата 24 золотых за каждый корован.', cost: 98 },
];
function chartPanel(o) {
  const g = game,
    p = g.p,
    s = g.s;
  const marks = [
    ['herd', 'Корован'],
    ['arch', 'Двор'],
    ['cave', 'Подземелье'],
    ['wind', 'Поток'],
    ['camp', 'Привал'],
  ];
  const key = g.focus;
  const sidebar =
    '<div class="maptext">' +
    '<div class="label">' +
    (key ? 'Ваша метка' : o.tag) +
    '</div><h3>' +
    (key ? pinCaption(key) : o.name) +
    '</h3>' +
    '<p>' +
    (key ? Math.round(dist(key, p)) + ' м · ' + peakView(key.x, key.z) : o.text) +
    '</p>' +
    '<div class="label">Переходы</div><div class="actions">' +
    [...new Set(p.f === 3 ? [3, ...s.visited] : [p.f, 3, ...s.conquered])]
      .map((i) => action('go' + i, factions[i].home))
      .join('') +
    '</div><p><small>' +
    (g.mount ? 'Спешьтесь для перехода.' : 'Быстрый переход доступен вне боя.') +
    '</small></p>' +
    '<div class="actions">' +
    (s.contract
      ? action('cancel', 'Отказаться от заказа')
      : action('mark', key ? 'Снять метку' : 'Найти корован')) +
    action('journal', icon('book') + ' Журнал') +
    '</div></div>';
  return (
    '<div class="mapview"><div><div class="chart"><canvas id="atlas" width="1176" height="1176"></canvas>' +
    '<div class="zoom">' +
    action('zoomIn', '+') +
    action('zoomOut', '−') +
    action('locate', icon('target')) +
    '</div></div>' +
    '<div class="legend">' +
    marks.map(([s, l]) => '<span>' + icon(s) + l + '</span>').join('') +
    '</div>' +
    '<p class="maphelp">Выберите место на карте. Перетащите карту после увеличения.</p></div>' +
    sidebar +
    '</div>'
  );
}
function journalPage(idx) {
  const s = game.s,
    p = game.p,
    o = game.objective(),
    h = game.mount;
  const nav =
    '<div class="pages">' +
    journalPages.map((v, i) => action('page-' + i, v, 'page' + (i === idx ? ' selected' : ''))).join('') +
    '</div>';
  const badge = (text, done) =>
    '<span class="queststate ' + (done ? 'done' : '') + '">' + (done ? '✓ ' : '') + text + '</span>';
  const card = (title, caption, detail, act = '', accent = '#86e0c1') =>
    '<article style="--ink:' +
    accent +
    '"><div class="label">' +
    caption +
    '</div><h3>' +
    title +
    '</h3><p>' +
    detail +
    '</p>' +
    act +
    '</article>';
  let content = '';
  const mapNow = (id) => (inside ? '' : action(id, icon('target') + ' Отметить'));
  if (idx === 0) {
    const quest = riderQuest(game) ? huntJournal(game, badge) : null;
    const story = quest?.badges || [
      badge('Сдать корован', s.sold > 0),
      ...ruins.map((q, i) => badge(q.element, !!(s.fragments & (1 << i)))),
      badge('Буран', s.finished),
    ];
    content =
      '<div class="records">' +
      card(
        o.name,
        o.tag,
        o.text,
        '<div class="actions two">' + action('map', 'Карта') + action('help', 'Управление') + '</div>',
        '#f3c469'
      ) +
      card(
        'Риззи · ' + factions[p.f].name,
        'День ' + s.weather.day + ' · ' + clockText(s.weather),
        'Корованов угнано ' +
          p.thefts +
          ' · доставлено ' +
          s.sold +
          ' · ограблено ' +
          p.loot +
          '<br>В седле ' +
          Math.round(p.rideMeters) +
          ' м · в небе ' +
          Math.round(s.flown || 0) +
          ' м · побед ' +
          p.kills +
          '<br>Телят дома ' +
          popcount(s.reunited) +
          '/8 · острова ' +
          popcount(s.skyKeys) +
          '/4 · тайники ' +
          popcount(s.secrets) +
          '/' +
          campItems.length +
          ' · посещено мест ' +
          Object.keys(s.halls).length +
          '/20'
      ) +
      '</div><div class="chain">' +
      story.join('') +
      '</div>' +
      '<p class="journalStory">' +
      (quest?.intro ||
        'Буран унёс три ноты Небесного колокола. С тех пор стада пропадают в тумане. Верните осколки и приведите корован к звоннице к югу от реки.') +
      '</p>' +
      (quest?.detail || '') +
      (!inside
        ? '<div class="nightQuest"><div><b>Ночной перегон</b><small>' +
          (s.nightRide
            ? 'Три жаровни · 5 отгоняет варгов'
            : s.relayRecord
              ? 'Лучшее время ' + s.relayRecord.toFixed(1) + ' с · привалов ' + popcount(s.beacons) + '/6'
              : 'Начните у костра пешком. Доведите стадо до трёх огней.') +
          '</small></div>' +
          (s.nightRide ? action('abandonRelay', 'Отменить') : action('markCamp', 'К костру')) +
          '</div>'
        : '') +
      (p.f !== 3 && !s.finished
        ? action('legend', s.legend ? 'Следить за походом фракции' : 'Следить за осколками')
        : '') +
      '<div class="records tri">' +
      ruins
        .map((q, i) =>
          card(
            q.name,
            s.fragments & (1 << i) ? 'Осколок найден' : 'Осколок «' + q.element + '»',
            q.goal,
            mapNow('ruin-' + i),
            q.gem
          )
        )
        .join('') +
      '</div>';
  }
  if (idx === 1) {
    content =
      (inside ? '' : action('herds', 'Управление стадами')) +
      '<p>Знакомых корованов ' +
      popcount(s.collection) +
      ' из 12. На дорогах четыре стада, остальные сменяют их по очереди. Выведите нужный корован на тракт и перехватите его. В седле нажмите V для умения вожака. Опробовано ' +
      popcount(s.heardCalls || 0) +
      ' из 12.</p>' +
      '<div class="records tri">' +
      s.herds
        .map((v) => {
          const id = v.id,
            ready = v.looted <= 0,
            caption = !v.active
              ? 'На стоянке'
              : h === v
                ? 'В седле'
                : v.owned
                  ? 'Ваш корован'
                  : s.collection & (1 << id)
                    ? 'Уже угоняли'
                    : 'На тракте';
          const item = ready ? herdGoods[id] : 'Груз через ' + Math.ceil(v.looted) + ' с';
          return card(
            icon('herd') + ' ' + cowName(v),
            caption,
            v.cows.length +
              1 +
              ' коровы · ' +
              item +
              '<br><strong>' +
              icon(calls[id].icon) +
              ' ' +
              calls[id].name +
              '</strong><br>' +
              calls[id].tip +
              (inside || !v.active
                ? ''
                : '<br>' + peakView(v.x, v.z) + ' · ' + Math.round(dist(v, p)) + ' м'),
            h === v
              ? !inside
                ? mapNow('yard-' + v.delivery)
                : ''
              : !v.active
                ? inside
                  ? ''
                  : action('markHerd-' + id, 'Вывести на тракт')
                : mapNow('markHerd-' + id),
            herdHue(id)
          );
        })
        .join('') +
      '</div>';
  }
  if (idx === 2) {
    const tips = [
      'Выпускает пузыри по дуге. Уходите в сторону от залпа, затем сближайтесь.',
      'Разбег отмечен дорожкой колец. Уклонитесь за колонну и атакуйте оглушённого зверя.',
      'Пускает веер искр и поджигает землю. Перекат защитит на короткое время.',
      'Бьёт копытами и зовёт молнии. Грозовые круги можно перепрыгнуть. Верхом используйте таран.',
    ];
    content =
      '<div class="records">' +
      bestiary
        .map((q, i) =>
          card(
            q.name,
            q.title + ' · ' + (s.beastBook & (1 << i) ? 'побеждён' : 'не побеждён'),
            tips[i],
            i < 3 ? mapNow('ruin-' + i) : mapNow('tower'),
            q.tint
          )
        )
        .join('') +
      '</div>';
  }
  if (idx === 3) {
    content =
      '<p>Пересеките створ по дороге и ведите корован от одних ворот к другим. Контрольная точка восполнит силы. За первый рекорд вы получите 102 золотых.</p><div class="records tri">' +
      trails
        .map((q, i) =>
          card(
            q.name,
            'Лимит ' + q.limit + ' с',
            s.best[i] ? 'Рекорд · ' + s.best[i].toFixed(1) + ' с' : q.path.length + ' ворот · заездов нет',
            inside ? '' : action('course-' + i, h ? 'К старту' : 'Найти старт')
          )
        )
        .join('') +
      '</div><div class="chain">' +
      (s.race ? action('stopRace', 'Прервать заезд') : '') +
      '</div>';
  }
  if (idx === 4) {
    content =
      '<div class="info journalGold">' +
      icon('coin') +
      p.gold +
      ' золота &nbsp; ' +
      icon('flask') +
      p.potions +
      ' настоев &nbsp; ' +
      icon('herb') +
      s.herbs +
      ' трав &nbsp; ' +
      icon('milk') +
      s.milk +
      ' молока</div>' +
      '<p>Мастерская погонщиков. Все улучшения действуют на любой корован.</p><div class="records">' +
      tack
        .map((q, i) =>
          card(
            q.label,
            s.perks[q.key] ? 'Куплено' : q.cost + ' золота',
            q.help,
            s.perks[q.key] ? badge('В работе', true) : action('saddle-' + i, 'Купить · ' + q.cost)
          )
        )
        .join('') +
      '</div>';
  }
  if (idx === 5) content = game.people.entries();
  if (idx === 6) content = memoryPage(s, ui.audio);
  if (idx === 7) content = bladeJournal(game);
  if (idx === 8) content = raidPage(game);
  return nav + (idx === 0 ? sagaChapter(game) : '') + content;
}
function journalClick(gui, id) {
  const s = game.s,
    g = game;
  const [kind, i] = id.split('-');
  if (['zoomIn', 'zoomOut', 'locate'].includes(id)) {
    if (id === 'locate') {
      gui.zoom = 2.2;
      gui.chartCenter = { x: g.p.x, z: g.p.z };
    } else gui.zoom = clamp(gui.zoom * (id === 'zoomIn' ? 1.48 : 0.675), 1, 4);
    drawMap(true);
    return true;
  }
  if (kind === 'hear') {
    replayLine(gui, i);
    return true;
  }
  if (kind === 'visit') {
    const f = +i;
    if (s.errands[f] === 1) {
      s.tracking = s.tracking === f ? null : f;
      g.focus = null;
      gui.close();
    } else placePin(g.people.local(f));
    return true;
  }
  if (kind === 'page') {
    gui.page = +i;
    gui.open('journal');
    return true;
  }
  if (kind === 'markHerd') {
    const h = s.herds[+i];
    if (!h?.active && !g.caravans.changeShift(h)) {
      gui.notify('Нужен свободный тракт вдали от вас. Попробуйте после перехода.');
      return true;
    }
    placePin(h);
    return true;
  }
  if (kind === 'yard') {
    placePin(pens[+i]);
    return true;
  }
  if (kind === 'ruin') {
    placePin(g.tales.portals[+i]);
    return true;
  }
  if (id === 'markAsh' && s.byre && !inside) {
    s.tracking = null;
    placePin(hunterMark(g));
    return true;
  }
  if (kind === 'tower') {
    placePin(chimeHill);
    return true;
  }
  if (kind === 'saddle') {
    const q = tack[+i];
    if (s.perks[q.key]) return true;
    if (g.p.gold < q.cost) {
      gui.notify('Нужно ещё ' + (q.cost - g.p.gold) + ' золота');
      return true;
    }
    g.p.gold -= q.cost;
    s.perks[q.key] = true;
    gui.open('journal');
    gui.audio.play('reward');
    return true;
  }
  if (kind === 'course') {
    if (g.mount) {
      gui.close();
      g.tales.beginRace(+i);
    } else placePin(trails[+i].path[0]);
    return true;
  }
  if (kind === 'stopRace') {
    g.tales.endRace(false);
    gui.close();
    return true;
  }
  if (kind === 'legend') {
    s.legend = !s.legend;
    g.focus = null;
    gui.close();
    return true;
  }
  return false;
}
