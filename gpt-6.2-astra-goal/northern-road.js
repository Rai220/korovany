'use strict';

const northCast = {
  'Заставщик Нестор': ['guard', 'vigil'],
  'Смолокур Клим': ['merchant', 'carter'],
  'Лодочница Мила': ['merchant', 'healer'],
  'Табунщица Варя': ['elf', 'herder'],
};
Object.assign(dialogueCast, northCast);
const northTitles = { resin: 'Огонь на мысе', rider: 'След буланой' };
const northLocations = new Set(['post', 'kiln', 'ford', 'stud', 'haven', 'beacon']);

function northState(g = game) {
  return (g.northernRoad ||= {
    resin: 'rumor',
    rider: 'rumor',
    tracked: null,
    notes: [],
    pitch: 0,
    sealed: false,
    lit: false,
    turn: 0,
    repaired: false,
    wick: false,
    resinEnd: null,
    riderEnd: null,
    guide: null,
  });
}
function validNorthernRoad(g) {
  const n = g.northernRoad;
  if (n == null) return true;
  const guide = n.guide;
  return (
    ['rumor', 'kiln', 'cargo', 'done'].includes(n.resin) &&
    ['rumor', 'stud', 'ford', 'escort', 'done'].includes(n.rider) &&
    [null, 'resin', 'rider'].includes(n.tracked) &&
    [null, 'haven', 'beacon', 'both'].includes(n.resinEnd) &&
    [null, 'post', 'haven'].includes(n.riderEnd) &&
    Number.isInteger(n.pitch) &&
    n.pitch >= 0 &&
    n.pitch <= 2 &&
    Number.isInteger(n.turn) &&
    n.turn >= 0 &&
    n.turn <= 3 &&
    Array.isArray(n.notes) &&
    ['sealed', 'lit', 'repaired', 'wick'].every((key) => typeof n[key] === 'boolean') &&
    (n.resin === 'done'
      ? n.pitch === 0 &&
        n.resinEnd === (n.lit && n.sealed ? 'both' : n.lit ? 'beacon' : n.sealed ? 'haven' : false)
      : n.resinEnd === null &&
        (n.resin === 'cargo'
          ? n.pitch > 0 && n.pitch <= 2 && !(n.sealed && n.lit)
          : n.pitch === 0 && !n.lit && !n.sealed)) &&
    (n.rider === 'done') === (n.riderEnd !== null) &&
    n.notes.every((v) => typeof v === 'string') &&
    [undefined, 'ford', 'haven'].includes(n.mooring) &&
    (n.rider !== 'escort'
      ? guide == null
      : guide &&
        ['post', 'haven'].includes(guide.to) &&
        [guide.x, guide.z, guide.yaw].every(Number.isFinite) &&
        Array.isArray(guide.trail) &&
        guide.trail.length <= 420 &&
        guide.trail.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)))
  );
}
function northNote(text) {
  const n = northState();
  if (!n.notes.includes(text)) n.notes.push(text);
}
function northTrack(id) {
  const n = northState();
  n.tracked = id;
  if (game.march) game.march.mark = null;
  if (id) {
    if (game.oath) game.oath.tracked = false;
    if (game.exploration) game.exploration.tracked = null;
    game.trackHunt = game.markHall = game.markMarch = null;
  }
  checkpoint();
}
function northNext(id, n) {
  if (id === 'rider') {
    if (n.rider === 'rumor') return ['post', 'Расспросите Нестора о пропавшей табунщице.'];
    if (n.rider === 'stud') return ['stud', 'Ищите следы у ворот восточного выпаса.'];
    if (n.rider === 'ford') return ['ford', 'След сапога уходит к Ивовому броду. Найдите Варю.'];
    if (n.rider === 'escort') {
      const guide = n.guide;
      if (game.march && Math.hypot(game.march.x - guide.x, game.march.z - guide.z) > 19)
        return [guide, 'Варя отстала. Вернитесь к ней по дороге.'];
      return [
        guide.to,
        'Проведите Варю ' + (guide.to === 'post' ? 'на Клинскую заставу.' : 'на Белую пристань.'),
      ];
    }
    return [
      null,
      n.riderEnd === 'post'
        ? 'Варя дежурит у сигнального флага на заставе.'
        : 'Варя чинит сбрую в порту и перевязывает путников.',
    ];
  }
  if (n.resin === 'rumor') return ['post', 'Возьмите два прошения у Нестора на заставе.'];
  if (n.resin === 'kiln') return ['kiln', 'Помогите Климу спустить смолу на западной смолокурне.'];
  if (n.resin === 'cargo') {
    if (n.sealed)
      return n.wick
        ? ['beacon', 'Барка на плаву. Донесите вторую половину смолы до маяка.']
        : ['ford', 'Для оставшейся смолы найдите промасленный фитиль у Ивового брода.'];
    if (n.lit)
      return ['haven', 'На мысе горит огонь. Заделайте шов на пристани и доставьте остаток смолы.'];
    return [
      n.destination || 'haven',
      'Решите, кому везти смолу. Осмотр у брода и на пристани откроет третий путь.',
    ];
  }
  return [
    null,
    {
      both: 'Барка на плаву. Три огня маяка видны через бухту.',
      haven: 'Барка снова возит людей. На мысе пока темно.',
      beacon: 'Маяк снова показывает вход в бухту. Барка стоит на берегу.',
    }[n.resinEnd],
  ];
}
function frontierQuestGoal() {
  if (!game || game.inside || game.dungeon || game.delivery) return null;
  const n = game.northernRoad;
  if (!n?.tracked) return null;
  const [id, text] = northNext(n.tracked, n);
  if (!id) return null;
  if (!game.march)
    return {
      text: 'Северный кряж · Пройдите через западную переправу в Озёрную марку.',
      target: marchEntrance,
    };
  return {
    text: northTitles[n.tracked] + ' · ' + text,
    target: typeof id === 'string' ? farlandSites[id] : id,
  };
}
function northWalk() {
  closeModal();
  drawHud();
  capture();
}
function northPage(title, body, choices, clip = null, apparatus = '') {
  const row = northernSpeech[clip];
  modal(
    'Северный кряж',
    title,
    '<article class="field-sheet north-sheet"><div class="field-print' +
      (row ? ' field-person" id="portrait-stage' : '') +
      '" aria-hidden="true"></div><div class="field-copy">' +
      (row
        ? '<div class="speaker-line"><strong>' +
          row[0] +
          '</strong><button id="north-hear" class="rehear" aria-label="Повторить реплику">' +
          icon('sound') +
          '</button></div><p class="field-quote">' +
          row[1] +
          '</p>'
        : '') +
      '<p>' +
      body +
      '</p>' +
      apparatus +
      '<div class="field-options">' +
      choices
        .map(
          ([key, label]) => '<button class="action" data-north-choice="' + key + '">' + label + '</button>',
        )
        .join('') +
      '</div></div></article>',
  );
  if (row) {
    openStage(row[0]);
    realmVoice.play(row[0], row[1]);
    $('north-hear').onclick = () => {
      if (!soundOn) audioToggle();
      realmVoice.play(row[0], row[1]);
    };
  }
  for (const b of document.querySelectorAll('[data-north-choice]'))
    b.onclick = choices.find((c) => c[0] === b.dataset.northChoice)[2];
}
const northBack = ['back', 'Вернуться на дорогу', northWalk];
function northBegin(id) {
  const n = northState();
  if (n[id] !== 'rumor') return;
  n[id] = id === 'resin' ? 'kiln' : 'stud';
  northNote(
    id === 'resin'
      ? 'У маяка кончилось топливо, а на пристани разошёлся шов барки. Бочонок у Клима.'
      : 'С выпаса вернулись кони без Вари. Последней с ней видели буланую кобылу.',
  );
  northTrack(id);
  northWalk();
}
function northPost() {
  const n = northState();
  if (n.rider === 'escort' && n.guide.to === 'post') return northLandGuide('post');
  const options = [];
  if (n.resin === 'rumor') options.push(['resin', 'Взять оба прошения', () => northBegin('resin')]);
  if (n.rider === 'rumor')
    options.push([
      'missing',
      'Спросить, кого не досчитались на выпасе',
      () =>
        northPage(
          'След буланой',
          'На восток идут две дороги. Варя гнала коней через ворота Вольного выпаса.',
          [['take', 'Отправиться на поиски', () => northBegin('rider')], northBack],
          'watch-rider',
        ),
    ]);
  if (n.resin !== 'rumor')
    options.push([
      'signal',
      'Узнать сигнал мыса',
      () =>
        northPage(
          'Огни для моряков',
          'Нестор рисует углём на полях высокую среднюю чашу и две низкие по бокам.',
          [northBack],
          'watch-beacon',
        ),
    ]);
  if (n.riderEnd === 'post')
    options.push(['guide', 'Поговорить с Варей у флага', () => northEpilogue('rider-post')]);
  northPage(
    'Две записи в караульной книге',
    n.resin === 'rumor'
      ? 'У Нестора на столе письмо смотрителя и свёрнутая лодочная выкройка. Денег на вторую бочку застава не дала.'
      : 'На доске у ворот висит карта. Нестор отмечает на ней только то, что подтверждают вернувшиеся с дороги.',
    [...options, northBack],
    n.resin === 'rumor' ? ['watch-elf', 'watch-guard', 'watch-lord'][game.side] : null,
  );
}
function northKiln(message = '') {
  const n = northState();
  if (n.resin === 'rumor')
    return northPage(
      'Чёрная смола',
      'Клим держит бочонок для заставы. Нестор у развилки объяснит, кто его ждёт.',
      [northBack],
      'tar-cask',
    );
  if (n.resin !== 'kiln')
    return northPage(
      'У остывшей печи',
      'Клим заткнул выпуск деревянным колышком. Следующей выгонки придётся ждать до зимы.',
      [northBack],
      'tar-cask',
    );
  const next = (turn) => {
    n.turn = turn;
    checkpoint();
    northKiln();
  };
  const tap = () => {
    if (n.turn !== 2)
      return northKiln(
        n.turn < 2
          ? 'Из крана сочится мутная вода. Подведите заслонку ближе к белой метке.'
          : 'Из трубы идёт едкий дым. Убавьте тягу на одно деление.',
      );
    n.pitch = 2;
    n.resin = 'cargo';
    n.destination = 'haven';
    northNote(
      'Клим отдал полный бочонок. Старая пакля и промасленный фитиль могут сберечь половину смолы.',
    );
    northTrack('resin');
    awardXP(26, 'Работа у печи');
    checkpoint();
    northPage(
      'Бочонок запечатан',
      'Выберите первый путь. Пункт назначения можно переменить в дневнике.',
      [
        ['haven', 'Отнести смолу лодочнице', () => northChooseRoad('haven')],
        ['beacon', 'Подняться к маяку', () => northChooseRoad('beacon')],
      ],
      'tar-cask',
    );
  };
  const wheel =
    '<div class="north-dial" aria-label="Заслонка, деление ' +
    n.turn +
    ' из трёх">' +
    ['0', 'I', 'II', 'III']
      .map(
        (v, i) =>
          '<span class="' +
          (i === n.turn ? 'chosen ' : '') +
          (i === 2 ? 'chalk' : '') +
          '">' +
          v +
          '</span>',
      )
      .join('') +
    '</div>';
  const controls = [];
  if (n.turn > 0) controls.push(['less', 'Прикрыть заслонку', () => next(n.turn - 1)]);
  if (n.turn < 3) controls.push(['more', 'Приоткрыть заслонку', () => next(n.turn + 1)]);
  northPage(
    'Смолокурня',
    message || 'Под решёткой тлеют берёзовые чурки. На втором делении осталась широкая белая зарубка.',
    [...controls, ['tap', 'Открыть выпуск в бочонок', tap], northBack],
    message || n.turn ? null : 'tar-kiln',
    wheel,
  );
}
function northChooseRoad(id) {
  northState().destination = id;
  northTrack('resin');
  northWalk();
}
function northFord() {
  const n = northState(),
    options = [];
  if (!n.wick)
    options.push([
      'wick',
      'Поднять промасленный канат выше отметки воды',
      () => {
        n.wick = true;
        northNote(
          'На верхнем сучке у брода нашёлся сухой промасленный канат. Из него выйдет долгий фитиль.',
        );
        checkpoint();
        northFord();
      },
    ]);
  if (n.rider === 'ford') options.push(['found', 'Подойти к женщине под ивами', () => northRescue()]);
  if (n.sealed && !n.guide)
    options.push(['passage', 'Позвонить на пристань · спуститься на барке', () => northFerry('haven')]);
  northPage(
    'Ивовый брод',
    n.wick
      ? 'Полоса серой тины на камне показывает высоту вчерашней воды. Сухой канат лежит в походной сумке.'
      : 'Низкие ветки покрыты серой тиной. На верхней развилке ивы застрял тёмный канат с рыжей сердцевиной. Он пахнет маслом.',
    [...options, northBack],
  );
}
function northStud() {
  const n = northState();
  if (n.rider === 'rumor')
    return northPage(
      'У ворот выпаса',
      'На воротах висит пустой недоуздок. Нестор на Клинской заставе знает хозяйку.',
      [
        [
          'search',
          'Осмотреть ворота и начать поиски',
          () => {
            northBegin('rider');
            northStud();
          },
        ],
        northBack,
      ],
    );
  if (n.rider !== 'stud')
    return northPage(
      'Следы у изгороди',
      n.riderEnd
        ? 'Починенная калитка больше не скрипит. Дальше по лугу расходятся спокойные следы табуна.'
        : 'От калитки тянется след сапога с обломанным каблуком. Он ведёт к воде, на запад.',
      [northBack],
    );
  if (!game.horseRange?.witnessed)
    return northPage(
      'За изгородью',
      'В высокой траве слышен колокольчик. Выйдите на открытое место у восточных ворот и посмотрите на табун.',
      [northBack],
    );
  northPage(
    'После налёта',
    'В траве лежит разорванный недоуздок. За ним видны глубокие копыта, а в стороне — узкий след одного сапога.',
    [
      [
        'hooves',
        'Проверить глубокие отпечатки',
        () =>
          northPage(
            'Тяжёлый след',
            'Отпечатки расходятся веером. Здесь уцелевшие лошади разбежались после нападения.',
            [['return', 'Вернуться к недоуздку', northStud], northBack],
          ),
      ],
      [
        'boot',
        'Проследить за обломанным каблуком',
        () => {
          n.rider = 'ford';
          northNote('Буланая погибла. Отпечатки обломанного каблука ведут к Ивовому броду.');
          northTrack('rider');
          northWalk();
        },
      ],
      northBack,
    ],
  );
}
function northRescue() {
  northPage(
    'Табунщица под ивами',
    'Варя испытующе смотрит на вашу обувь. На заставе она сможет выставить дозор над выпасом. В порту её ждут сестра и работа.',
    [
      ['post', 'Вести на заставу, к табунщикам', () => northEscort('post')],
      ['haven', 'Вести к сестре на пристань', () => northEscort('haven')],
      northBack,
    ],
    'rider-found',
  );
}
function northEscort(to) {
  const n = northState();
  if (n.rider !== 'ford') return;
  const p = farlandSites.ford;
  n.rider = 'escort';
  n.guide = { x: p.x + 1.3, z: p.z + 1, yaw: 0, to, trail: [[game.march.x, game.march.z]] };
  northTrack('rider');
  northPage(
    'Дорога вдвоём',
    'Варя хромает. Держите её в поле зрения. Она пойдёт по вашим следам и остановится, если вы скроетесь вдали.',
    [northBack],
    'rider-guide',
  );
}
function frontierQuestTick(dt) {
  tickNorthernHands(dt);
  const n = game?.northernRoad,
    m = game?.march;
  if (!m || !n?.guide || n.rider !== 'escort') return;
  const f = n.guide,
    left = Math.hypot(f.x - m.x, f.z - m.z);
  if (left > 24) {
    f.speed = 0;
    return;
  }
  const last = f.trail[f.trail.length - 1];
  if (!last || Math.hypot(last[0] - m.x, last[1] - m.z) > 1.0) {
    if (f.trail.length >= 419) f.trail.shift();
    f.trail.push([m.x, m.z]);
  }
  while (f.trail.length > 1 && Math.hypot(f.trail[0][0] - f.x, f.trail[0][1] - f.z) < 0.46) f.trail.shift();
  const target = f.trail[0],
    dx = target[0] - f.x,
    dz = target[1] - f.z,
    d = Math.hypot(dx, dz);
  f.speed = 0;
  if (left < 1.65 || d < 0.02 || dt <= 0) return;
  const stride = Math.min(d, dt * (left > 6 ? 5.75 : 3.7));
  const walked = marchMove(f, (dx / d) * stride, (dz / d) * stride);
  f.speed = walked / dt;
  if (walked > 0.005) f.yaw += angles(Math.atan2(dx, dz) - f.yaw) * Math.min(1, dt * 6);
}
function northLandGuide(id) {
  const n = northState(),
    f = n.guide;
  if (!f || f.to !== id || n.rider !== 'escort') return;
  if (Math.hypot(f.x - farlandSites[id].x, f.z - farlandSites[id].z) > 6.5)
    return northPage(
      'Спутница ещё в пути',
      'Здесь Варю примут. Вернитесь к ней и пройдите последние шаги вместе.',
      [northBack],
    );
  n.rider = 'done';
  n.riderEnd = id;
  n.guide = null;
  game.coins += id === 'post' ? 24 : 14;
  game.bandages += id === 'haven' ? 3 : 1;
  if (n.tracked === 'rider') n.tracked = n.resin === 'done' || n.resin === 'rumor' ? null : 'resin';
  northNote(northNext('rider', n)[1]);
  awardXP(80, 'След буланой');
  checkpoint();
  northEpilogue(id === 'post' ? 'rider-post' : 'rider-haven');
}
function northEpilogue(clip) {
  northPage(
    clip === 'rider-post' ? 'Сигнал табунщикам' : 'В мастерской у причала',
    clip === 'rider-post'
      ? 'У пастухов появился дневной дозор. Застава выплатила 24 монеты и выдала бинт.'
      : 'Варя принимает путников в портовой мастерской. За дорогу она дала 14 монет и три чистые повязки.',
    [northBack],
    clip,
  );
}
function northDeliver(where, half) {
  const n = northState();
  if (n.resin !== 'cargo' || (where === 'haven' ? n.sealed : n.lit) || n.pitch < 1) return;
  const units = half ? 1 : n.pitch;
  if ((half || n.pitch === 1) && (where === 'haven' ? !n.repaired : !n.wick)) return;
  n.pitch -= units;
  if (where === 'haven') n.sealed = true;
  else n.lit = true;
  if (!n.pitch) {
    n.resin = 'done';
    n.resinEnd = n.sealed && n.lit ? 'both' : where;
    if (n.tracked === 'resin') n.tracked = ['rumor', 'done'].includes(n.rider) ? null : 'rider';
    game.coins += n.resinEnd === 'both' ? 48 : 30;
    awardXP(n.resinEnd === 'both' ? 115 : 80, northTitles.resin);
    northNote(northNext('resin', n)[1]);
  } else {
    n.destination = where === 'haven' ? 'beacon' : 'haven';
    northNote(
      where === 'haven'
        ? 'Шов барки залит поверх старой пакли. В бочонке осталась половина смолы.'
        : 'Масляный канат поддерживает огонь. Вторую половину смолы можно отвезти лодочнице.',
    );
  }
  checkpoint();
  northPage(
    where === 'haven' ? 'Барка на воде' : 'Три огня над морем',
    northNext('resin', n)[1] +
      (n.pitch ? '' : ' Награда — ' + (n.resinEnd === 'both' ? 48 : 30) + ' монет.'),
    [northBack],
    where === 'haven' ? 'ship-saved' : null,
  );
}
function northHaven() {
  const n = northState();
  if (n.rider === 'escort' && n.guide.to === 'haven') return northLandGuide('haven');
  const options = [];
  if (!n.repaired && !n.sealed)
    options.push([
      'hull',
      'Осмотреть шов под кормой',
      () => {
        n.repaired = true;
        northNote('Старая пакля цела. Если вбить её в левый шов, на барку уйдёт только полбочонка.');
        checkpoint();
        northPage(
          'Левый шов',
          'Вы вбиваете льняную паклю между досками тупой стороной ножа. Теперь щель узкая и ровная.',
          [['return', 'Вернуться к лодочнице', northHaven], northBack],
          'ship-patch',
        );
      },
    ]);
  if (n.resin === 'cargo' && !n.sealed) {
    if (n.repaired)
      options.push(['half', 'Просмолить паклю половиной бочонка', () => northDeliver('haven', true)]);
    if (n.pitch > 1)
      options.push(['all', 'Отдать лодочнице всю оставшуюся смолу', () => northDeliver('haven', false)]);
  }
  if (n.sealed && !n.guide)
    options.push(['passage', 'Подняться на барке до Ивового брода', () => northFerry('ford')]);
  if (n.riderEnd === 'haven' && (game.health < maxHealth() || game.bleed > 0))
    options.push([
      'heal',
      'Попросить Варю о перевязке',
      () => {
        game.bleed = 0;
        game.health = Math.min(maxHealth(), game.health + 28);
        checkpoint();
        northWalk();
        notify('Варя перевязала раны.');
      },
    ]);
  northPage(
    'Белая пристань',
    n.sealed
      ? 'Барка держится на воде. Над причалом горит судовой фонарь.'
      : 'Барка вытащена на отмель. На борт уже погрузили скамьи для семей. Вода поступает через один шов под кормой.',
    [...options, northBack],
    n.sealed ? 'ship-saved' : null,
  );
}
// A repaired barge becomes a scheduled passage. The campaign keeps running on its original clock.
function northFerry(destination) {
  const n = northState(),
    m = game.march;
  if (!m || !n.sealed || n.guide || !['ford', 'haven'].includes(destination)) return;
  const from = destination === 'ford' ? 'haven' : 'ford',
    start = farlandSites[from],
    end = farlandSites[destination];
  if (Math.hypot(m.x - start.x, m.z - start.z) > 4.5) return;
  const minutes = destination === 'ford' ? 76 : 43;
  northPage(
    'Рейс по Ярнице',
    'Лодочница ' +
      (destination === 'ford'
        ? 'поднимается против течения до Ивового брода.'
        : 'идёт вниз по течению до Белой пристани.') +
      ' Поездка займёт ' +
      minutes +
      ' мин. по местным часам. ' +
      countryForecast(game, end.x, end.z).summary,
    [
      [
        'sail',
        'Сесть на барку',
        () => {
          if (!game.march || n.guide || !n.sealed) return;
          advanceCountryClock(game, (minutes * COUNTRY_DAY) / (24 * 60));
          Object.assign(m, { x: end.x, z: end.z + 1.8 });
          game.air = game.vy = 0;
          game.yaw = destination === 'ford' ? 0.14 : 0.72;
          game.pitch = 0;
          n.mooring = destination;
          world.refreshFrame = true;
          northNote(
            'Мила открыла речной ход между Белой пристанью и Ивовым бродом. За вашу помощь проезд бесплатный.',
          );
          checkpoint();
          northWalk();
          chapter(end.title, 'Рейс по Ярнице');
        },
      ],
      northBack,
    ],
    'ship-saved',
  );
}
function northBeacon() {
  const n = northState(),
    p = farlandSites.beacon,
    weather = countryFront(game, undefined, p.x, p.z);
  const risk = weather.lightningRisk > 0.4,
    options = [];
  if (n.resin === 'cargo' && !n.lit) {
    if (risk)
      options.push([
        'wait',
        'Переждать грозовое ядро под сводом',
        () => {
          waitForFrontBreak(game, p.x, p.z);
          checkpoint();
          northBeacon();
        },
      ]);
    else {
      if (n.wick)
        options.push([
          'half',
          'Протянуть канат по жаровням и влить половину смолы',
          () => northDeliver('beacon', true),
        ]);
      if (n.pitch > 1)
        options.push([
          'all',
          'Наполнить жаровни всей оставшейся смолой',
          () => northDeliver('beacon', false),
        ]);
    }
  }
  northPage(
    'Маяк Ветряного мыса',
    (n.lit
      ? 'Огонь на верхней площадке виден через бухту.'
      : 'Моряки узнают вход по трём огням. В каждой чаше осталась короткая обгоревшая прядь.') +
      (n.pitch === 1 && !n.wick
        ? ' На три короткие пряди смолы не хватит. Принесите сухой промасленный канат с Ивового брода.'
        : '') +
      (risk ? ' В раскаты грома железная галерея дрожит. Переждите под каменным сводом.' : '') +
      ' ' +
      countryForecast(game, p.x, p.z).summary,
    [...options, northBack],
    null,
  );
}
function frontierQuestAction(id) {
  if (!northLocations.has(id)) return null;
  return {
    post: 'Говорить с Нестором на заставе',
    kiln: 'Подойти к смоляной печи',
    ford: 'Осмотреть ивы у брода',
    stud: 'Осмотреть восточные ворота выпаса',
    haven: 'Поговорить на Белой пристани',
    beacon: 'Подняться к огням маяка',
  }[id];
}
function frontierQuestUse(id) {
  if (!frontierQuestAction(id)) return false;
  ({
    post: northPost,
    kiln: northKiln,
    ford: northFord,
    stud: northStud,
    haven: northHaven,
    beacon: northBeacon,
  })[id]();
  return true;
}
function northJournal() {
  const n = northState();
  return (
    '<div class="north-journal-cover"></div>' +
    Object.entries(northTitles)
      .map(([id, title]) => {
        const [next, line] = northNext(id, n),
          stage = n[id];
        return (
          '<section class="field-record"><header><b>' +
          title +
          '</b><small>' +
          (stage === 'rumor' ? 'Слух' : stage === 'done' ? 'Завершено' : 'В пути') +
          '</small></header><p>' +
          line +
          '</p>' +
          (next
            ? '<button class="action" data-north-track="' +
              id +
              '" aria-pressed="' +
              (n.tracked === id) +
              '">' +
              (n.tracked === id ? 'Снять с компаса' : 'Отметить на компасе') +
              '</button>'
            : '') +
          (id === 'resin' && n.resin === 'cargo' && !n.lit && !n.sealed
            ? '<div class="field-options"><button class="action" data-north-road="haven">Путь к пристани</button><button class="action" data-north-road="beacon">Путь к маяку</button></div>'
            : '') +
          '</section>'
        );
      })
      .join('') +
    (n.notes.length
      ? '<section class="field-record"><header><b>Записи с дороги</b></header><ul>' +
        n.notes.map((t) => '<li>' + t + '</li>').join('') +
        '</ul></section>'
      : '')
  );
}
function bindNorthJournal() {
  for (const b of document.querySelectorAll('[data-north-track]'))
    b.onclick = () => {
      const id = b.dataset.northTrack;
      northTrack(northState().tracked === id ? null : id);
      journal('north');
    };
  for (const b of document.querySelectorAll('[data-north-road]'))
    b.onclick = () => northChooseRoad(b.dataset.northRoad);
}
let northWelcome = null;
function northEntry() {
  const n = northState();
  if (game.inside || game.dungeon || game.delivery) {
    northTrack(n.tracked || 'resin');
    journal('north');
    return;
  }
  if (!game.march || (!n.visitedFromMenu && !n.guide && game.march.z > -217)) {
    if (!game.march) marchEnter();
    const p = farlandSites.post;
    Object.assign(game.march, { x: p.x, z: p.z + 3.1, mark: null });
    game.yaw = 0;
    game.pitch = 0.015;
    game.vy = game.air = 0;
  }
  n.visitedFromMenu = true;
  game.frontierStart = true;
  game.journalTab = 'north';
  if (!n.tracked && n.resin !== 'done') northTrack('resin');
  checkpoint();
  if (game.march && Math.hypot(game.march.x - farlandSites.post.x, game.march.z - farlandSites.post.z) < 4)
    northWelcome = game;
  else {
    chapter('Северный кряж', 'Дальний тракт');
    capture();
  }
}
