'use strict';
function videoOptions() {
  const profiles = [
    ['auto', 'Подстраивает свет и детализацию под нагрузку.'],
    ['full', 'Полное разрешение и сглаживание по двум кадрам.'],
    ['lite', 'Для встроенной графики. Один проход без лучей.'],
    ['eco', 'Меньше пикселей и до 30 кадров в секунду.'],
  ];
  const option = (id, label, selected, disabled = false) =>
    '<button type="button" data-action="' +
    id +
    '" aria-pressed="' +
    selected +
    '" ' +
    (disabled ? 'disabled' : '') +
    '>' +
    label +
    '</button>';
  const choices = profiles
    .map(([k, text]) =>
      option('render-' + k, '<b>' + modeTitles[k] + '</b><span>' + text + '</span>', budget.preset === k)
    )
    .join('');
  const compatible = budget.floatColor && !softwareGraphics;
  const available = compatible && !lowDetail;
  const reason = softwareGraphics
    ? 'Браузер рисует на процессоре. Для трассировки нужно аппаратное ускорение.'
    : !compatible
      ? 'Видеоустройство не поддерживает нужный формат буфера.'
      : lowDetail
        ? 'Трассировка доступна в режиме «Кино» и на старших уровнях «Авто».'
        : !budget.trace
          ? 'Стандартное освещение и отражения в воде.'
          : budget.pressure
            ? 'Временно отключена для поддержания частоты кадров.'
            : 'Тени на склонах, отражения на мокром камне и преломление в воде.';
  const cap = budget.limit;
  const rates = [
    [30, '30'],
    [60, '60'],
    [0, 'Экран'],
  ]
    .map(([n, title]) => option('limit-' + n, title, cap === n, budget.preset === 'eco' && n !== 30))
    .join('');
  const resolution = game ? renderer.domElement : null;
  const info = resolution
    ? 'Сцена ' +
      (lowDetail ? resolution.width : Math.round(resolution.width * budget.ratio)) +
      ' × ' +
      (lowDetail ? resolution.height : Math.round(resolution.height * budget.ratio))
    : 'WebGL 2';
  return (
    '<div class="renderModes" role="group" aria-label="Качество">' +
    choices +
    '</div>' +
    '<div class="renderLine"><div><b>Трассировка лучей</b><span>' +
    reason +
    '</span></div><div class="renderTabs">' +
    option('rays', budget.trace && available ? 'Вкл.' : 'Выкл.', budget.trace && available, !available) +
    '</div></div>' +
    '<div class="renderLine"><div><b>Кадры в секунду</b><span>«Экран» следует частоте дисплея.</span></div><div class="renderTabs">' +
    rates +
    '</div></div>' +
    '<div class="renderLine"><div><b>Монитор кадра</b><span>' +
    info +
    '　·　F3 в игре</span></div><div class="renderTabs">' +
    option('monitor', budget.counter ? 'Вкл.' : 'Выкл.', budget.counter) +
    '</div></div>' +
    action('back', 'Готово', 'primary')
  );
}
function changeVideo(id) {
  if (id === 'graphics') {
    ui.open('graphics');
    return;
  }
  if (id === 'back') {
    if (game) ui.open('pause');
    else ui.close();
    return;
  }
  if (id === 'monitor') {
    budget.counter = !budget.counter;
    budget.resetSamples();
    budget.label();
  } else if (id === 'rays') budget.trace = !budget.trace;
  else if (id.startsWith('render-')) budget.setPreset(id.slice(7), false);
  else if (id.startsWith('limit-')) budget.cap = Number(id.slice(6));
  else return;
  budget.save();
  if (id !== 'monitor' && !id.startsWith('limit-')) refreshVideo();
  const scroll = $('panel').scrollTop;
  ui.open('graphics');
  $('panel').scrollTop = scroll;
  $('panel')
    .querySelector('[data-action="' + id + '"]')
    ?.focus({ preventScroll: true });
}
function refreshVideo() {
  resize();
  if (!game) return;
  (inside ? world.outside : world).grove.last = null;
  world.update(game.p, game.s.time);
  game.place(0);
  game.placeHerds();
  budget.clear();
  budget.label();
}
