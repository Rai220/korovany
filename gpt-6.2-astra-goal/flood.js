'use strict';

let floodRun = null;
const floodShore = { x: -81, z: -17.5 };
const floodPlaces = {
  home: { name: 'Дарёна, травница', x: -81.2, z: -20.4 },
  roof: { name: 'Аглая, красильщица', x: -84.8, z: -16.7 },
  loft: { name: 'Тимофей, сенокосец', x: -78.2, z: -16.0 },
};
for (const [id, person] of Object.entries(floodPlaces)) dialogueCast[person.name] = ['merchant', 'flood-' + id];
const floodEnds = { full: 'Все на берегу', partial: 'Успели до гребня', failed: 'Рейс прерван' };
function floodCostume(id) {
  const style = roleCostume('villager', id === 'home' ? 'healer' : id === 'loft' ? 'carter' : 'village');
  return {
    ...style,
    id: 'ferryman-' + id,
    hairColor: id === 'home' ? 0xa89d88 : id === 'loft' ? 0x69513c : 0x75412e,
  };
}
function floodDebriefRecord() {
  return (game.floodRecord ||= { delivered: [], voyages: 0, last: null });
}
function validFloodSave(g) {
  if (g.floodRecord) {
    const r = g.floodRecord;
    if (
      !Array.isArray(r.delivered) ||
      !r.delivered.every((k) => ['roof', 'loft', 'mill'].includes(k)) ||
      new Set(r.delivered).size !== r.delivered.length ||
      !Number.isInteger(r.voyages) ||
      r.voyages < 0 ||
      (r.last !== null && !Object.hasOwn(floodEnds, r.last))
    )
      return false;
  }
  return !g.floodVoyage || !!FloodSim.restore(g.floodVoyage.boat);
}
function floodShoreCast() {
  if (game.march || game.dungeon || game.inside || game.delivery) return;
  const delivered = game.floodRecord?.delivered || [];
  for (const [id, p] of Object.entries(floodPlaces)) {
    if (id !== 'home' && !delivered.includes(id)) continue;
    if (game.actors.some((a) => a.tag === 'flood-' + id)) continue;
    const a = spawnAt('villager', 'ferry', p.x, p.z, 'flood-' + id);
    a.angle = Math.atan2(game.x - a.x, game.z - a.z);
  }
}
function floodShoreOption() {
  if (game.delivery || game.march || game.inside || game.dungeon || distance(game, floodShore) > 24)
    return null;
  floodShoreCast();
  const local = game.actors
    .filter((a) => a.team === 'ferry' && a.hp > 0 && distance(game, a) < 2.8)
    .sort((a, b) => distance(game, a) - distance(game, b))[0];
  if (!local) return null;
  const id = local.tag.slice(6);
  return { a: local, floodPerson: id, label: 'Поговорить · ' + floodPlaces[id].name };
}
function floodShoreTalk(id) {
  const key =
    id === 'home'
      ? game.floodRecord?.delivered.includes('mill')
        ? 'medicine-thanks'
        : 'home-guide'
      : id + '-thanks';
  const line = FloodSound.line(key);
  modal(
    'Старая переправа',
    floodPlaces[id].name,
    '<section class="story-scene interview"><div class="scene-plate" id="portrait-stage"></div>' +
      '<div class="scene-words"><p class="story-text"></p></div></section>' +
      actions([
        ...(id === 'home' ? [['flood-launch-shore', 'Спустить лодку']] : []),
        ['flood-rehear', 'Услышать ещё раз'],
        ['flood-shore-end', 'Попрощаться'],
      ]),
    () => FloodSound.stop(),
  );
  document.querySelector('#dialog-body .story-text').textContent = line.text;
  openStage(floodPlaces[id].name);
  FloodSound.say(key);
  $('flood-rehear').onclick = () => FloodSound.say(key);
  $('flood-shore-end').onclick = () => {
    closeModal();
    capture();
  };
  if ($('flood-launch-shore'))
    $('flood-launch-shore').onclick = () => {
      closeModal();
      openFloodVoyage();
    };
}
function floodJournal() {
  const r = game.floodRecord,
    names = (r?.delivered || []).map((id) => floodMarks[id].cargo);
  const abroad = game.march || game.inside || game.dungeon || game.delivery;
  return (
    '<p>Гребень паводка идёт по пойме. У старой переправы Дарёна держит лодку на два места. Из красильни и с сенного чердака зовут люди. На мельнице остался лекарский сундук.</p>' +
    (names.length ? '<p>Уже доставлены к переправе · ' + names.join(', ') + '.</p>' : '') +
    (r?.voyages ? '<p>Завершённых рейсов · ' + r.voyages + '</p>' : '') +
    (abroad
      ? '<p>К Дарёне можно отправиться, вернувшись на открытый Соляной тракт.</p>'
      : actions([
          ['flood-journal-launch', r?.voyages ? 'Повторить спасательный рейс' : 'Отправиться к лодке'],
        ]))
  );
}
function floodToShore() {
  if (game.march || game.inside || game.dungeon || game.delivery) return;
  Object.assign(game, clearSpot(floodShore.x, floodShore.z, game), { air: 0, vy: 0 });
  floodShoreCast();
  const d = game.actors.find((a) => a.tag === 'flood-home');
  if (d) game.yaw = Math.atan2(game.x - d.x, game.z - d.z);
  game.pitch = 0;
}
function floodSnapshot() {
  if (!floodRun) return;
  game.floodVoyage = {
    boat: FloodSim.pack(floodRun.boat),
    target: floodRun.target,
    camera: floodRun.view.cameraMode,
    credited: floodRun.credited,
    briefed: floodRun.briefed,
  };
}
function floodBookmark() {
  floodSnapshot();
  checkpoint();
}
function floodNext(boat) {
  if (boat.cargo.length) return 'home';
  return ['roof', 'loft', 'mill'].find((id) => !boat.delivered.includes(id)) || 'home';
}
function floodSpeak(key) {
  const line = FloodSound.say(key);
  if (!line || !floodRun) return;
  $('flood-who').textContent = line.speaker;
  $('flood-words').textContent = line.text;
  $('flood-speech').hidden = !prefs.subtitles;
  floodRun.speechLeft = Math.max(3.8, Number(line.duration) || 0, line.text.length * 0.055);
}
function openFloodVoyage(saved) {
  const boat = (saved && FloodSim.restore(saved.boat)) || FloodSim.create();
  if (freight?.held && freight.owner === game) freight.release(false);
  keys.clear();
  if (document.pointerLockElement) {
    expectedUnlock = true;
    document.exitPointerLock();
  }
  if (floodRun) closeFloodScene();
  game.journalTab = 'flood';
  floodRun = {
    boat,
    view: new FloodScene(world, game),
    target: Object.hasOwn(floodMarks, saved?.target) ? saved.target : floodNext(boat),
    credited: !!saved?.credited,
    briefed: !!saved?.briefed,
    clock: 0,
    hudClock: 0,
    saveClock: 0,
    speechLeft: 0,
    warningLeft: 0,
    paused: false,
    heard: new Set(),
    drawPaused: false,
  };
  floodRun.view.cameraMode = saved?.camera === 'bow' ? 'bow' : 'stern';
  $('flood-camera').setAttribute('aria-pressed', String(floodRun.view.cameraMode === 'bow'));
  $('play').classList.add('on-flood');
  $('flood-ui').hidden = false;
  $('flood-speech').hidden = true;
  $('flood-warning').hidden = true;
  scoreStop();
  realmVoice.stop();
  if (boat.phase === 'ended') {
    FloodSound.start();
    floodResult();
  } else if (!floodRun.briefed) {
    floodBrief();
  } else {
    FloodSound.start();
    floodSpeak('home-guide');
  }
  floodHud();
  floodBookmark();
}
function closeFloodScene() {
  if (!floodRun) return;
  FloodSound.stop();
  floodRun.view.dispose();
  floodRun = null;
  keys.clear();
  $('play').classList.remove('on-flood');
  $('flood-ui').hidden = true;
  world.pausedFrame = false;
  world.refreshFrame = true;
}
function returnFromFlood() {
  closeModal();
  const settled = floodRun.boat.phase === 'ended';
  closeFloodScene();
  delete game.floodVoyage;
  floodToShore();
  game.journalTab = 'flood';
  checkpoint();
  scoreStart();
  last = 0;
  lodTime = 0;
  hudTime = 0;
  if (settled) chapter('Старая переправа', 'Возвращение на тракт');
  drawHud();
  capture();
}
function floodMark(id) {
  if (!floodRun || !Object.hasOwn(floodMarks, id)) return;
  floodRun.target = id;
  floodSnapshot();
  floodHud();
  const canvas = $('flood-route-chart');
  if (canvas) drawFloodChart(canvas, floodRun.boat, id, true);
  document
    .querySelectorAll('[data-flood-destination]')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.floodDestination === id)));
}
function floodCourseSheet(brief) {
  const b = floodRun.boat;
  return (
    '<div class="f-course-sheet"><canvas id="flood-route-chart" width="320" height="300" aria-label="Карта двух рукавов и четырёх причалов"></canvas><div>' +
    (brief
      ? '<p>У Дарёны лодка на два места. Заберите Аглаю и Тимофея и привезите лекарства. Всё сразу не поместится.</p>'
      : '') +
    '<p><b>Восточный рукав</b> быстрее несёт лодку вниз. <b>Западный</b> уже, но по нему легче грести против течения.</p>' +
    '<div class="f-waypoints">' +
    FloodSim.sites
      .map(
        (s) =>
          '<button type="button" data-flood-destination="' +
          s.id +
          '" aria-pressed="' +
          (floodRun.target === s.id) +
          '">' +
          (b.delivered.includes(s.id) ? '✓ ' : floodMarks[s.id].symbol + ' · ') +
          floodMarks[s.id].short +
          '</button>',
      )
      .join('') +
    '</div></div></div>'
  );
}
function wireFloodChart() {
  drawFloodChart($('flood-route-chart'), floodRun.boat, floodRun.target, true);
  for (const el of document.querySelectorAll('[data-flood-destination]'))
    el.onclick = () => floodMark(el.dataset.floodDestination);
}
function floodBrief() {
  const begin = () => {
    if (!floodRun || floodRun.briefed) return;
    floodRun.briefed = true;
    last = 0;
    FloodSound.start();
    floodSpeak('intro-' + ['elf', 'guard', 'lord'][game.side]);
    floodBookmark();
  };
  modal(
    'Спасательная переправа',
    'Большая вода',
    floodCourseSheet(true) +
      '<p class="f-controls"><b>W / S</b> — грести вперёд и назад, <b>A / D</b> — поворачивать. <b>Пробел</b> гасит ход. У причала нажмите <b>E</b>.</p>' +
      actions([['flood-castoff', 'Отчалить']]),
    begin,
  );
  wireFloodChart();
  $('flood-castoff').onclick = closeModal;
}
function floodPause(chart = false) {
  if (!floodRun || $('dialog').open || floodRun.boat.phase !== 'active') return;
  keys.clear();
  floodRun.paused = true;
  FloodSound.pause(true);
  modal(
    'Большая вода',
    chart ? 'Лоцманская карта' : 'Лодка на воде',
    (chart ? floodCourseSheet(false) : '<p>Время до гребня и течение остановлены.</p>') +
      actions([
        ['flood-back', 'Вернуться к вёслам'],
        ['flood-save', 'Сохранить рейс'],
        ['flood-sound', soundOn ? 'Выключить звук' : 'Включить звук'],
        ['flood-menu', 'Сохранить и выйти в меню'],
      ]),
    () => {
      if (floodRun) {
        floodRun.paused = false;
        last = 0;
        FloodSound.pause(false);
      }
    },
  );
  if (chart) wireFloodChart();
  $('flood-back').onclick = closeModal;
  $('flood-save').onclick = () => {
    floodSnapshot();
    $('flood-save').textContent = save() ? 'Рейс сохранён ✓' : 'Хранилище недоступно';
  };
  $('flood-sound').onclick = () => {
    audioToggle();
    if (soundOn) scoreStop();
    $('flood-sound').textContent = soundOn ? 'Выключить звук' : 'Включить звук';
  };
  $('flood-menu').onclick = () => {
    floodSnapshot();
    if (save()) menu();
    else $('flood-menu').textContent = 'Не удалось сохранить рейс';
  };
}
function floodResult() {
  const r = floodRun,
    b = r.boat;
  if (!r.credited) {
    const book = floodDebriefRecord();
    const newIds = b.delivered.filter((id) => !book.delivered.includes(id));
    book.delivered.push(...newIds);
    book.voyages++;
    book.last = b.outcome;
    if (newIds.includes('mill')) game.bandages += 2;
    if (newIds.length) awardXP(newIds.length * 15, 'Спасательный рейс');
    r.credited = true;
    floodBookmark();
  }
  const phrase = {
    full: 'Дарёна пересчитала сошедших на берег. На этот раз дождались всех.',
    partial: 'Вода поднялась к верхним сваям. Дарёна принимает тех, кого вы успели доставить.',
    failed:
      b.reason === 'hull'
        ? 'Лодку вынесло на отмель. Дарёна помогла вам выбраться.'
        : 'Гребень прошёл через пойму. Вы добрались до берега без спасённого груза.',
  }[b.outcome];
  modal(
    'Журнал переправы',
    floodEnds[b.outcome],
    '<p>' +
      phrase +
      '</p><div class="f-report">' +
      ['roof', 'loft', 'mill']
        .map(
          (id) =>
            '<div><b>' +
            floodMarks[id].cargo +
            '</b><span>' +
            (b.delivered.includes(id) ? (id === 'mill' ? 'В лазарете' : 'На берегу') : 'Не доставлено') +
            '</span></div>',
        )
        .join('') +
      '</div>' +
      actions([
        ['flood-return', 'На Соляной тракт'],
        ['flood-retry', 'Переиграть рейс'],
      ]),
    () => {
      const finished = floodRun;
      queueMicrotask(() => {
        if (floodRun === finished && floodRun?.boat.phase === 'ended' && !$('dialog').open) returnFromFlood();
      });
    },
  );
  floodSpeak({ full: 'success', partial: 'partial', failed: 'failed' }[b.outcome]);
  $('flood-return').onclick = returnFromFlood;
  $('flood-retry').onclick = () => {
    closeModal();
    openFloodVoyage();
  };
}
function floodNotice(text) {
  $('flood-warning').textContent = text;
  $('flood-warning').hidden = false;
  floodRun.warningLeft = 2.7;
}
function floodInteract() {
  const r = floodRun;
  if (!r || $('dialog').open) return;
  const option = FloodSim.action(r.boat);
  if (!option) return;
  if (!option.enabled) {
    floodNotice(option.label);
    return;
  }
  if (option.kind === 'finish') {
    r.paused = true;
    FloodSound.pause(true);
    modal(
      'Высокий причал',
      'Закончить рейс сейчас?',
      '<p>Уцелевшие уже на берегу. Вы ещё можете вернуться за остальными.</p>' +
        actions([
          ['flood-continue', 'Снова за вёсла'],
          ['flood-finish', 'Закончить рейс'],
        ]),
      () => {
        if (floodRun) {
          floodRun.paused = false;
          FloodSound.pause(false);
          last = 0;
        }
      },
    );
    $('flood-continue').onclick = closeModal;
    $('flood-finish').onclick = () => {
      closeModal();
      FloodSim.finish(r.boat);
      floodResult();
    };
    return;
  }
  const result = FloodSim.interact(r.boat);
  if (!result) return;
  FloodSound.effect(option.kind === 'board' ? 'board' : 'dock');
  if (r.boat.phase === 'ended') {
    floodResult();
    return;
  }
  floodSpeak(option.kind === 'board' ? (option.id === 'mill' ? 'medicine' : option.id + '-board') : 'dock');
  r.target = floodNext(r.boat);
  floodBookmark();
  floodHud();
}
function floodHud() {
  const r = floodRun;
  if (!r) return;
  const b = r.boat,
    site = FloodSim.sites.find((p) => p.id === r.target);
  const dist = Math.hypot(site.x - b.x, site.z - b.z),
    rel = Math.atan2(site.x - b.x, b.z - site.z) - b.yaw;
  const chevron = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'][
    ((Math.round(rel / (Math.PI / 4)) % 8) + 8) % 8
  ];
  $('flood-target').textContent = chevron + ' ' + floodMarks[site.id].name;
  const remaining = Math.max(0, Math.ceil(FloodSim.limit - b.time));
  $('flood-readout').textContent =
    Math.round(dist) +
    ' м · До гребня ' +
    Math.floor(remaining / 60) +
    ':' +
    String(remaining % 60).padStart(2, '0');
  $('flood-cargo').textContent = b.cargo.length
    ? b.cargo.map((id) => floodMarks[id].cargo).join(' и ')
    : 'На борту свободно';
  $('flood-hull').textContent = Math.ceil(b.hull) + '%';
  $('flood-meter').style.transform = 'scaleX(' + b.hull / 100 + ')';
  $('flood-meter').classList.toggle('damaged', b.hull < 45);
  $('flood-seats').textContent = b.cargo.length + ' / ' + FloodSim.capacity;
  const opt = FloodSim.action(b);
  $('flood-prompt').hidden = !opt;
  $('flood-hint').hidden = !!opt;
  if (opt) {
    $('flood-prompt').disabled = !opt.enabled;
    $('flood-prompt').textContent = (opt.enabled ? 'E · ' : '') + opt.label;
  }
  drawFloodChart($('flood-minimap'), b, r.target);
}
function tickFlood(dt) {
  const r = floodRun,
    b = r.boat;
  const held = (...codes) => codes.some((code) => keys.has(code));
  const axes = {
    throttle: Number(held('KeyW', 'ArrowUp')) - Number(held('KeyS', 'ArrowDown')),
    steer: Number(held('KeyD', 'ArrowRight')) - Number(held('KeyA', 'ArrowLeft')),
    brake: held('Space'),
  };
  const hits = b.hits;
  FloodSim.step(b, axes, dt);
  if (b.hits !== hits) {
    FloodSound.effect('impact');
    floodNotice('Удар о препятствие · корпус ' + Math.ceil(b.hull) + '%');
  }
  if (b.phase === 'ended') {
    floodResult();
    return;
  }
  if (r.speechLeft > 0) {
    r.speechLeft -= dt;
    if (r.speechLeft <= 0) $('flood-speech').hidden = true;
  }
  if (r.warningLeft > 0) {
    r.warningLeft -= dt;
    if (r.warningLeft <= 0) $('flood-warning').hidden = true;
  }
  if (r.speechLeft <= 0) {
    if (!r.heard.has('danger') && (b.hull < 39 || b.time > FloodSim.limit - 43)) {
      r.heard.add('danger');
      floodSpeak('danger');
    } else
      for (const p of FloodSim.sites) {
        if (p.id === 'home' || b.cargo.includes(p.id) || b.delivered.includes(p.id) || r.heard.has(p.id))
          continue;
        if (Math.hypot(p.x - b.x, p.z - b.z) < 19) {
          r.heard.add(p.id);
          floodSpeak(p.id + '-call');
          break;
        }
      }
  }
  FloodSound.update(dt, {
    speed: FloodSim.speed(b),
    stroke: b.stroke,
    reverse: axes.throttle < 0,
    rowing: Math.abs(axes.throttle) + Math.abs(axes.steer) * 0.35,
    danger: Math.max(1 - b.hull / 100, (b.time / FloodSim.limit) * 0.68),
  });
  r.hudClock += dt;
  r.saveClock += dt;
  if (r.hudClock >= 0.09) {
    r.hudClock = 0;
    floodHud();
  }
  if (r.saveClock >= 10) {
    r.saveClock = 0;
    floodBookmark();
  }
}
function floodFrame(now) {
  const r = floodRun,
    dt = last ? Math.max(0, (now - last) / 1000) : 0;
  last = now;
  const paused = document.hidden || $('dialog').open || r.paused || r.boat.phase !== 'active';
  const elapsed = paused ? 0 : Math.min(0.18, dt);
  if (!paused) {
    budgetCountryFrame(world, dt);
    tickFlood(elapsed);
  }
  const size = world.renderer.domElement.width + ':' + world.renderer.domElement.height;
  if (!paused || !r.drawPaused || r.lastSize !== size) {
    r.view.draw(r.boat, elapsed);
    r.lastSize = size;
  }
  r.drawPaused = paused;
  $('entry-loading').hidden = true;
}
function changeFloodCamera() {
  if (!floodRun || $('dialog').open) return;
  const view = floodRun.view;
  view.cameraMode = view.cameraMode === 'bow' ? 'stern' : 'bow';
  view.cameraReady = false;
  $('flood-camera').setAttribute('aria-pressed', String(view.cameraMode === 'bow'));
  floodNotice(view.cameraMode === 'bow' ? 'Вид с лодки' : 'Вид с кормы');
  floodSnapshot();
}
function floodKey(e) {
  if (
    ![
      'KeyW',
      'KeyS',
      'KeyA',
      'KeyD',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'KeyM',
      'KeyE',
      'KeyK',
      'KeyV',
      'Escape',
      'Space',
    ].includes(e.code)
  )
    return;
  e.preventDefault();
  keys.add(e.code);
  if (e.repeat) return;
  if (e.code === 'KeyM' || e.code === 'Escape') floodPause(e.code === 'KeyM');
  if (e.code === 'KeyE') floodInteract();
  if (e.code === 'KeyV') changeFloodCamera();
  if (e.code === 'KeyK') {
    floodSnapshot();
    floodNotice(save() ? 'Рейс сохранён' : 'Не удалось сохранить рейс');
  }
}
function bindFloodControls() {
  $('flood-camera').onclick = changeFloodCamera;
  $('flood-map').onclick = () => floodPause(true);
  $('flood-pause').onclick = () => floodPause();
  $('flood-prompt').onclick = floodInteract;
  for (const button of document.querySelectorAll('[data-flood-key]')) {
    const code = button.dataset.floodKey;
    button.onpointerdown = (e) => {
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      keys.add(code);
    };
    button.onlostpointercapture = button.onpointercancel = () => keys.delete(code);
  }
}
bindFloodControls();
