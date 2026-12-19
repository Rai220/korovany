'use strict';
const symbols = {
  picture:
    'M3 6h6m4 0h8M3 12h12m4 0h2M3 18h2m4 0h12M13 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0m6 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M9 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  play: 'M7 4l13 8-13 8z',
  evade: 'M3 15c1-6 5-9 10-9a8 8 0 1 1-6.6 12 M12 2l4 4-4 4 M4 18h6 M2 21h4',
  stop: 'M5 5h14v14H5z',
  voices: 'M3 10v4m4.5-8v12M12 3v18m4.5-14v10M21 9v6',
  bell: 'M4 19q2-2 2-7c0-9 12-9 12 0q0 5 2 7zM10 21q2 2 4 0M11 5V3h2v2M2 11q0-4 3-6m17 6q0-4-3-6',
  book: 'M2 5q5-2 10 1 5-3 10-1v14q-6-2-10 1-4-3-10-1zM12 6v14M16 5v7l2-2 1 2V5',
  herd: 'M5 9Q1 9 2 3q2 4 7 3h6q5 1 7-3 1 6-3 6m-14 1 2 6h10l2-6-2-4M7 7 5 10M6 16q6-4 12 0l-1 4H7zM9 17v.5M15 17v.5M8 11h1m6 0h1',
  camp: 'M4 20 12 4l8 16z M9 20l3-7 3 7M9 2l3 3 3-3',
  cave: 'M3 20V12a9 9 0 0 1 18 0v8h-5v-8a4 4 0 1 0-8 0v8H3zM9 3l3 4 3-4',
  arch: 'M4 22V8h16v14M1 8l11-6 11 6M7 8v14m10-14v14M10 8v5h4V8',
  herb: 'M4 21 17 8m-7 7C6 2 17 6 21 2c0 7 0 16-11 13zm-4 4C4 16 1 17 2 9c5 1 8 4 4 10Z',
  milk: 'M9 3h6l-1 5 3 4v9H7v-9l3-4zM7 13h10M8 3h8',
  wing: 'M3 16Q4 7 12 4q8 3 9 12l-9-4zM12 4v16M9 17l3 3 3-3',
  wind: 'M2 8h10a3 3 0 1 0-3-3M2 12h17q5-4 1-6M3 16h11a3 3 0 1 1-3 3',
  rain: 'M5 15a4 4 0 1 1 0-8q5-10 12 0a4 4 0 0 1 2 8zM6 18l-2 3m8-3-2 3m8-3-2 3',
  sun: 'M7 12a5 5 0 1 0 .01 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  moon: 'M20 15A9 9 0 1 1 9 3a9 9 0 0 0 11 12z',
  photo: 'M2 7h5l2-3h6l2 3h5v13H2zM8 13a4 4 0 1 0 .01 0',
  paw: 'M8 17q4-10 8 0t-8 0M2 10a2 2 0 1 0 .01 0M7 6a2 2 0 1 0 .01 0M14 6a2 2 0 1 0 .01 0M19 10a2 2 0 1 0 .01 0',
  door: 'M4 21V4h15v17H4M8 4l8-2v20l-8-1zM12 13h1',
  sound: 'M3 9h4l5-4v14l-5-4H3z M16 8q4 4 0 8 M19 5q7 7 0 14',
  mute: 'M3 9h4l5-4v14l-5-4H3z M16 9l6 6m0-6-6 6',
  expand: 'M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6',
  key: 'M2 5h20v14H2z M5 9h.5M9 9h.5M13 9h.5M17 9h.5 M5 12h.5M9 12h.5M13 12h.5M17 12h.5 M8 15h8',
  blades:
    'M3 3l4 1 12 13-2 2L4 7z M15 20l5-5 M19 19l2 2 M13.6 8.3 17 4l4-1-1 4-4.5 4.3 M10 15l-3 4-2-2 3.3-3.5 M4 15l5 5 M5 19l-2 2',
  close: 'M5 5l14 14M19 5L5 19',
  coin: 'M12 2a10 10 0 1 0 .01 0 M12 5a7 7 0 1 0 .01 0 M12 8l3 4-3 4-3-4z',
  flask: 'M9 3h6M10 3v6a7 7 0 1 0 4 0V3M6 13h12m-7 2h-2',
  compass: 'M12 2a10 10 0 1 0 .01 0 M8 16l2-6 6-2-2 6z',
  target: 'M12 4a8 8 0 1 0 .01 0 M12 1v6m0 10v6M1 12h6m10 0h6',
  flag: 'M5 21V3m0 1c6-4 8 4 15 0v9c-8 4-9-4-15 0',
  bag: 'M5 9h14l2 12H3zM9 9V6a3 3 0 0 1 6 0v3 M9 14h6',
  heart: 'M12 21 3 12C-3 5 7-1 12 6 17-1 27 5 21 12Z',
  bow: 'M3 3q10 0 12 6t6 12L3 3 M5 19 20 4m-6 1 6-1-1 6 M4 16v4h4',
  save: 'M4 3h13l4 4v14H3V3z M8 3v6h8V3 M7 21v-8h10v8',
  sword: 'M6 15 17 3l4-1-1 5L9 18z M4 13l7 7M7 17l-5 5',
  shield: 'M12 2 3 5v6q1 7 9 11 8-4 9-11V5z M12 6v11',
};
function icon(name) {
  return (
    '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
    symbols[name] +
    '"/></svg>'
  );
}
function sigil(i) {
  return '<span aria-hidden="true" class="sigil seal' + i + '"></span>';
}
const campaignOrder = [3, 0, 1, 2];
function menuInit() {
  $('roles').innerHTML = campaignOrder
    .map((id) => factions[id])
    .map(
      (f, i) =>
        '<button class="role" style="--tint:' +
        f.tint +
        '" aria-pressed="' +
        (i === 0) +
        '">' +
        sigil(campaignOrder[i]) +
        '<span><strong>' +
        f.name +
        '</strong><small>' +
        f.desc +
        '</small></span><i></i></button>'
    )
    .join('');
  Array.from($('roles').children).forEach((b, i) => (b.onclick = () => selectRole(campaignOrder[i])));
  $('start').innerHTML = icon('bell') + 'Начать игру';
  $('cast').innerHTML = icon('voices') + 'Голоса';
  $('controls').innerHTML = icon('key') + 'Управление';
  $('tools').innerHTML =
    '<button class="round" id="graphics" title="Графика · F2" aria-label="Графика">' +
    icon('picture') +
    '</button>' +
    '<button class="round" id="sound" aria-label="Звук">' +
    icon('mute') +
    '</button><button class="round" id="full" title="Полный экран" aria-label="Полный экран">' +
    icon('expand') +
    '</button>';
  $('full').onclick = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.().catch(() => {});
  };
}
function selectRole(i) {
  menuView.select(i);
  Array.from($('roles').children).forEach((b, j) => b.setAttribute('aria-pressed', i === campaignOrder[j]));
}
async function boot() {
  try {
    initRenderer();
    budget.read();
    await Promise.all([
      voiceLibrary.offline(),
      prepareHero(),
      ignite(),
      prepareCollection(),
      preparePaint(),
      prepareSky(),
      prepareBotany(),
      prepareAlps(),
      prepareFlow(),
      prepareTroupe(),
      textiles(),
    ]);
    menuInit();
    menuView = new MenuView();
    ui = new Interface();
    streamClothes();
    frame(performance.now());
    if (window.valleyLoader?.failed()) return;
    window.valleyLoader?.finish();
    if (location.hash === '#chase') ui.open('raids');
    if (location.hash === '#arena') ui.open('trials');
    $('loading').hidden = true;
  } catch (error) {
    $('loading').innerHTML =
      '<div>Корованы</div><small style="font:16px Golos">Для игры нужен браузер с WebGL 2</small>';
    console.error(error);
  }
}

function hotkey(text) {
  return '<kbd>' + text + '</kbd>';
}
function action(id, label, cls = 'secondary') {
  return '<button class="' + cls + '" data-action="' + id + '">' + label + '</button>';
}
function posScreen(p, h = 0) {
  let v = vec(p.x, surface(p.x, p.z) + h, p.z).project(camera);
  if (v.z > 1 || v.z < 0 || abs(v.x) > 1 || abs(v.y) > 1) return null;
  return [Math.round((v.x * 0.5 + 0.5) * W), Math.round((0.5 - 0.5 * v.y) * H)];
}
class Interface {
  constructor() {
    this.screen = '';
    this.zoom = 1;
    this.page = 0;
    this.keys = {};
    this.axis = { x: 0, y: 0 };
    this.audio = new Sound();
    this.markers = [];
    this.lastMap = 0;
    this.resumeButton();
    this.bind();
    $('compass').innerHTML = Array.from(
      { length: 32 },
      (_, i) => '<span>' + (['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ'][i / 4] || '·') + '</span>'
    ).join('');
    $('tb').innerHTML = touchBar();
  }
  resumeButton() {
    let data = loadSave();
    $('resume').hidden = !data;
    $('archive').hidden = !campaignOrder.some((f) => roleSave(f));
    if (data) $('resume').innerHTML = 'Продолжить · ' + factions[data.hero.f].name;
  }
  notify(msg, n = 2.56) {
    clearTimeout(this.timer);
    $('toast').textContent = msg;
    $('toast').classList.add('show');
    this.timer = setTimeout(() => $('toast').classList.remove('show'), n * 1000);
  }
  number(n, value, gold = false) {
    if (!game) return;
    const list = (this.damageLabels ??= []);
    if (list.length >= 21) list.shift().node.remove();
    const node = document.createElement('div');
    node.className = 'tag pop' + (gold ? ' reward' : '');
    node.style.animation = 'none';
    node.textContent = value;
    const offset = list.filter((label) => label.n === n).length % 3;
    list.push({
      node,
      n,
      start: game.s.time,
      life: gold ? 1.069 : 0.747,
      off: offset,
      level: gold ? 2.46 : n.boss ? 2.679 : n.elite ? 2.042 : 1.877,
    });
    $('tags').append(node);
  }
  placeNumbers() {
    const labels = this.damageLabels;
    if (!labels?.length) return;
    for (let i = labels.length - 1; i >= 0; i--) {
      const v = labels[i],
        t = (game.s.time - v.start) / v.life;
      if (t >= 1 || t < 0 || !v.node.isConnected) {
        v.node.remove();
        labels.splice(i, 1);
        continue;
      }
      const at = posScreen(v.n, v.level + (v.n.lift || 0) + 0.594 * t * (2 - t));
      v.node.hidden = !at;
      if (!at) continue;
      const x = (v.off === 0 ? 0 : v.off === 1 ? 1 : -1) * min(47, W * 0.052);
      const style = v.node.style;
      style.left = at[0] + x + 'px';
      style.top = at[1] + 'px';
      style.opacity = 1 - smooth(0.557, 1, t);
      style.transform = 'translate(-50%,-100%) scale(' + (1 + 0.237 * (1 - smooth(0.0, 0.217, t))) + ')';
    }
  }
  flash() {
    $('hurt').style.transition = 'none';
    $('hurt').style.opacity = 1;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        $('hurt').style.transition = 'opacity .45s';
        $('hurt').style.opacity = 0;
      });
    });
  }
  // A fresh menu start has a real render and audio preparation cost. Give
  // the browser a paint opportunity before constructing the 3D scene. Loads
  // from a running game retain their synchronous replacement semantics.
  launch(role, save = null) {
    if (!menuView) return this.start(role, save, true);
    if (this.launching) return;
    this.launching = true;
    this.close();
    this.audio.activate();
    $('menu').inert = true;
    $('loading').classList.add('starting');
    $('progress').textContent = save?.sprintTrial
      ? waylays[save.sprintTrial.index].name
      : save?.practice
        ? 'Охота на Углекрыла'
        : save?.trial
          ? challengers[save.trial.index].place
          : (save ? 'Продолжить' : 'Начало пути') + ' · ' + factions[role].name;
    $('loading').hidden = false;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        try {
          this.start(role, save, true);
        } finally {
          $('menu').inert = false;
          $('loading').classList.remove('starting');
          this.launching = false;
        }
      })
    );
  }
  start(role, save = null, cinematic = false) {
    game?.opening?.stop(game);
    this.audio.activate();
    this.audio.stopSpeech();
    this.audio.combatEnd = 0;
    this.release();
    this.close();
    $('loading').hidden = false;
    $('menu').hidden = true;
    if (menuView) {
      menuView.dispose();
      menuView = null;
    }
    if (world) world.dispose();
    $('tags').replaceChildren();
    this.markers = [];
    this.lastMap = 0;
    edgeLight.value = 0.136;
    const begin = cinematic && !save && role === 3;
    world = new World((role === 3 && !save?.trial) || !!save?.byre);
    if (save?.trial) raiseCourt(world, challengers[save.trial.index]);
    resize();
    game = new Game(role, save);
    for (let i of game.s.conquered) game.raise(i);
    this.zoom = 1;
    this.chartCenter = null;
    this.page = 0;
    this.map = paintAtlas();
    if (game.restoreRoom) {
      const { id, pose } = game.restoreRoom;
      const door = id === bureauId ? archiveDoor(game) : world.doors.find((d) => d.id === id);
      if (door) enterRoom(game, door, pose);
      game.restoreRoom = null;
    }
    if (begin) {
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) game.opening = new FirstLook(game);
      else dateFire(game.s, 8);
    }
    if (!game.trial) primeGraphics();
    if (save?.practice) startPractice(game);
    if (save?.sprintTrial) game.saga.start(save.sprintTrial.index, save.sprintTrial.road);
    else if (game.saga?.book.result?.win && !game.saga.book.result.settled) this.open('plunder');
    budget.clear();
    budget.resetSamples();
    lastTime = performance.now();
    $('badge').innerHTML = sigil(role);
    $('playername').textContent = 'Риззи';
    $('hud').hidden = false;
    $('loading').hidden = true;
    $('scene').focus();
    this.draw();
    this.audio.play('order');
    if (!save) game.say(['forest', 'guard', 'evil', 'intro'][role]);
    if (!game.trial && !save?.sprintTrial && !save?.practice && (role !== 3 || save))
      this.notify(
        save
          ? 'Сохранение загружено'
          : role === 3
            ? 'E · Угнать корован'
            : role === 1
              ? 'Подойдите к командиру · E'
              : role === 2
                ? 'C · Приказы войску'
                : 'ЛКМ · Стрельба     R · Смена оружия',
        3.2
      );
  }
  menu() {
    game?.opening?.stop(game);
    this.audio.stopSpeech();
    if (game?.p.health > 0) game.save(false);
    this.release();
    this.close();
    this.resumeButton();
    if (world) world.dispose();
    cinema?.release();
    game = null;
    world = null;
    $('hud').hidden = true;
    $('menu').hidden = false;
    $('blind').hidden = true;
    $('toast').classList.remove('show');
    edgeLight.value = 1;
    menuView = new MenuView();
    resize();
    selectRole(3);
  }
  release() {
    this.keys = {};
    this.axis = { x: 0, y: 0 };
    this.drag = null;
    this.stickId = null;
    $('stick').firstElementChild.style.transform = '';
    this.locked = false;
    if (document.pointerLockElement) document.exitPointerLock();
  }
  endPreview() {
    if (this.conversation) {
      this.conversation.close();
      this.conversation = null;
    }
    if (this.booth) {
      this.booth.close();
      this.booth = null;
    }
    if (this.listeningBack) {
      this.audio.stopSpeech();
      this.audio.previewing = false;
      this.audio.prefs();
      this.listeningBack = false;
      this.selectedMemory = null;
    }
  }
  close() {
    this.endPreview();
    if (this.screen === 'movie') {
      const film = $('preview');
      if (film) {
        film.pause();
        film.removeAttribute('src');
        film.load();
      }
      if (this.audio.on) this.audio.ctx?.resume();
    }
    this.screen = '';
    $('overlay').hidden = true;
    $('panel').replaceChildren();
    if (game) {
      $('scene').focus();
      this.draw();
    }
  }
  stats() {
    let p = game.p;
    return (
      '<div class="info"><span>' +
      icon('coin') +
      p.gold +
      '</span><span>' +
      icon('heart') +
      Math.ceil(p.health) +
      ' / ' +
      p.maxHp +
      '</span><span>' +
      icon('flask') +
      p.potions +
      '</span><span>' +
      icon('flag') +
      game.fighters.length +
      ' в отряде</span></div>'
    );
  }
  open(screen) {
    if (game?.s.sprintTrial && ['journal', 'herds', 'orders', 'extras'].includes(screen))
      return this.open('pause');
    if (game?.saga?.run && ['herds', 'orders'].includes(screen)) return this.open('raids');
    if (game?.s.practice && ['map', 'journal', 'orders', 'herds'].includes(screen)) return this.open('pause');
    game?.opening?.stop(game);
    this.release();
    this.endPreview();
    this.screen = screen;
    if (screen !== 'shop' || !$('panel').children.length) $('toast').classList.remove('show');
    const p = game?.p,
      s = game?.s,
      o = game?.objective();
    let h = '',
      label = 'Корованы',
      body = '',
      closable = true,
      wide = false;
    const button = (id, caption) => action(id, caption, 'primary');
    const roomPanel = inside ? indoorPanel(screen, inside) : null;
    if (screen === 'raids') {
      h = 'Волчий след';
      label = game && !s.sprintTrial ? 'Засады на трактах' : 'Погоня  /  Свободный заезд';
      wide = true;
      body = raidPage(game);
    } else if (screen === 'plunder') {
      ({ h, label, body, closable } = raidResult(game));
    } else if (s?.sprintTrial && ['death', 'pause'].includes(screen)) {
      h = screen === 'death' ? 'Риззи пала' : waylays[s.sprintTrial.index].name;
      label = 'Свободный заезд';
      closable = screen !== 'death';
      body =
        '<div class="actions">' +
        (closable ? button('back', 'Продолжить') : '') +
        action('raid-' + s.sprintTrial.index + '-' + s.sprintTrial.road, 'С начала') +
        action('graphics', 'Графика') +
        action('menu', 'В меню') +
        '</div>';
    } else if (screen === 'graphics') {
      h = 'Графика';
      label = 'Риззи и Небесный звон';
      body = videoOptions();
    } else if (screen === 'trials') {
      h = 'Поединки';
      label = 'Каменный круг';
      wide = true;
      body = trialMenu();
    } else if (game?.s.practice && ['pause', 'death', 'victory', 'withdraw'].includes(screen)) {
      ({ h, label, body, closable } = practicePanel(game, screen));
    } else if (game?.trial && (screen === 'pause' || screen === 'verdict')) {
      ({ h, label, body, closable } = game.trial.panel(game, screen === 'verdict'));
    } else if (roomPanel) ({ h, label, body, wide = false } = roomPanel);
    else if (screen === 'listening') {
      this.booth = new ListeningRoom(this.audio);
      h = 'Голоса долины';
      label = 'Корованы · Персонажи';
      wide = true;
      body = this.booth.show();
    } else if (screen === 'movie') {
      h = 'Риззи и Небесный звон';
      label = 'Корованы';
      wide = true;
      body = theatre();
    } else if (screen === 'archive') {
      h = 'Сохранённые пути';
      label = 'Долина · записи';
      body = savedPanel();
      wide = true;
    } else if (screen === 'resident') ({ h, label, body, wide } = game.people.panel());
    else if (screen === 'pause') {
      h = 'Пауза';
      label = factions[p.f].home;
      body =
        this.stats() +
        '<div class="actions">' +
        button('back', 'Продолжить') +
        (game.saga
          ? action(game.saga.run ? 'abandonRaid' : 'raids', game.saga.run ? 'Бросить груз' : 'Перегоны  ·  6')
          : '') +
        '<div class="actions two" style="margin:0">' +
        action('save', icon('save') + 'Сохранить') +
        action('archive', 'Все сохранения') +
        action('map', 'Карта') +
        action('journal', 'Журнал') +
        action('photo', 'Фоторежим') +
        action('help', 'Управление') +
        action('sound', this.audio.on ? 'Звук включён' : 'Звук выключен') +
        action('menu', 'В меню') +
        action('music', this.audio.musicOn ? 'Музыка включена' : 'Музыка выключена') +
        action('voices', this.audio.voicesOn ? 'Озвучка включена' : 'Озвучка выключена') +
        '</div>' +
        (!inside ? action('herds', icon('herd') + ' Мои корованы') : '') +
        action('listening', icon('voices') + 'Голоса долины') +
        '<div class="actions two" style="margin:0">' +
        action('graphics', icon('picture') + ' Графика · ' + modeTitles[budget.preset]) +
        action('quality', lowDetail ? 'Включить Авто' : 'Быстрый режим') +
        '</div></div>';
    } else if (screen === 'extras') {
      h = 'Действия';
      label = 'Риззи';
      const opts = [
        ['T', 'К цели'],
        ['B', 'Танец'],
        ['N', 'Приветствие'],
        ['I', 'Фоторежим'],
        ['3', 'Тихий шаг'],
      ];
      if (!inside) opts.push(['C', 'Корованы и отряд'], ['U', 'Подоить'], ['Y', 'Заезд'], ['G', 'Грабить']);
      body =
        '<div class="actions two">' +
        opts.map(([k, title]) => action('quick-' + k, title)).join('') +
        '</div>';
    } else if (screen === 'herds') {
      h = 'Мои корованы';
      label = 'Управление стадом';
      wide = true;
      body = drivingPanel(game);
    } else if (screen === 'camp') {
      label = 'У костра';
      h = game.tales.camp.name;
      body =
        '<p>Можно сделать привал, приготовить еду или понаблюдать за переменой погоды.</p><div class="actions">' +
        (game.s.nightRide
          ? action('abandonRelay', 'Прервать перегон')
          : game.s.bossActive || game.s.race || game.s.contract
            ? ''
            : action('nightDrive', 'Ночной перегон · 125 золота')) +
        action('sit', 'Сесть у огня') +
        action('restMorn', 'До утра') +
        action('restDusk', 'До заката') +
        action('restNight', 'До полуночи') +
        action('nextSky', 'Подождать смены погоды') +
        action('brewOut', 'Сварить настой · 2 травы') +
        action('eatOut', 'Сварить кашу · молоко и трава') +
        action('back', 'Уйти') +
        '</div>';
    } else if (screen === 'lanterns') {
      label = 'Дозор у перевала';
      h = 'Ночной перегон';
      body =
        '<p>Варги вышли к дороге. С наступлением ночи три заставы останутся без огня.</p>' +
        '<p>Угоните корован или позовите свой клавишей Q. На каждой из трёх застав остановитесь на пару секунд, не спешиваясь. От посадки в седло до последнего огня у вас 105 секунд.</p>' +
        '<p>Когда варги подбегут ближе 12 м, нажмите 5 или кнопку «Вспышка». Фонарь перезаряжается 8,5 секунды. Отпугните хотя бы одного варга и получите ещё 35 золотых.</p>' +
        '<div class="actions">' +
        button('commenceRelay', 'Выступить в сумерках') +
        action('camp', 'Остаться у костра') +
        '</div>';
    } else if (screen === 'help') {
      h = 'Управление';
      wide = true;
      const keys = [
        ['Движение', 'W A S D'],
        ['Обзор', 'Мышь / стрелки'],
        ['Удар или выстрел', 'ЛКМ / J'],
        ['Школа клинка · в бою пешком', 'F + J'],
        ['Крюк из седла без лука', 'J'],
        ['Перегоны после первой доставки', '6'],
        ['Сильный удар', 'Shift + ЛКМ / J'],
        ['Блок и парирование', 'ПКМ / F'],
        ['Выбрать меч, убрать в ножны', '1'],
        ['Выбрать лук / сменить оружие', '2 / R'],
        ['Завершить бой при пробое', 'E'],
        ['Прыжок', 'Пробел'],
        ['Бег', 'Shift'],
        ['Шаг / перекат на красный / таран', 'X'],
        ['Перекат с мечом в любую сторону', 'Shift + X'],
        ['Угнать / спешиться', 'E'],
        ['Грабить корован', 'G'],
        ['Подозвать / сменить строй', 'Q'],
        ['Взаимодействие', 'E'],
        ['Лечебный настой', 'H'],
        ['Карта и переходы', 'M'],
        ['Повернуться к цели', 'T'],
        ['Звук', 'В меню паузы'],
        ['Звон за 50 заряда', 'Z'],
        ['Развернуть планер в воздухе', 'Пробел'],
        ['Гонка верхом', 'Y'],
        ['Умение корована', 'V'],
        ['Полёт стада после сада', 'Пробел × 2'],
        ['Подоить корову', 'U'],
        ['Журнал и сёдла', 'Tab'],
        ['Шаг / красться', 'V / 3'],
        ['Коляска после лечения', '4'],
        ['Подкат на бегу', 'Shift + X'],
        ['Приветствие / танец', 'N / B'],
        ['Фоторежим', 'I'],
        ['Частота кадров', 'F3'],
        ['Вспышка против варгов', '5'],
        ['Следить за врагом', 'O / средняя кнопка'],
        ['Стада / приказы войску', 'C'],
        ['Сохранить / загрузить', 'K / L'],
        ['Пауза', 'Esc / P'],
      ];
      body =
        '<div class="keys">' +
        keys.map(([a, b]) => '<div>' + a + hotkey(b) + '</div>').join('') +
        '</div><p>Щёлкните по миру, чтобы управлять камерой мышью. Удерживайте J для серии. Нажмите Shift + J после одного или двух быстрых ударов, чтобы изменить её окончание. Сильный удар, точный блок и ответный выпад заполняют золотую шкалу стойки врага. Когда он потеряет равновесие, подойдите и нажмите E.</p><p>При золотой вспышке нажмите F, на красную вспышку сделайте перекат клавишей X. В этот момент блок и короткий шаг не спасут. Направление задают WASD. С обнажённым мечом Shift + X всегда даёт полный перекат. После своевременной защиты или уклонения нажмите J для контратаки. Лук наводится на врага перед вами.</p><p> Нажмите E рядом с любой коровой, чтобы угнать весь корован. W разгоняет стадо. Поворачивайте мышью на ходу или клавишами A и D, даже на месте. Отпустите W, чтобы остановиться. S резко тормозит, удержание включает задний ход. Чтобы осмотреться на ходу, держите F. Под аркой двора клавиша E продаёт груз. На дороге E позволяет спешиться.</p><p>Красный круг предупреждает о мощной атаке. Выйдите из круга или перепрыгните волну. Огонь обжигает, даже если поднять блок. Сбейте пламя перекатом или зайдите в воду. Прыгать можно только с суши и с мостов. Кровь останавливает настой или лекарь. Протезы, улучшения и наёмники есть в лавке под навесом на площади. На телефоне двигайтесь левым стиком и ведите пальцем по миру для обзора.</p>';
    } else if (screen === 'map') {
      label = 'Атлас · день ' + s.weather.day + ' · ' + clockText(s.weather);
      h = 'Долина четырёх земель';
      wide = true;
      body = chartPanel(o);
    } else if (screen === 'journal') {
      wide = true;
      h = 'Путевой журнал';
      label = 'Риззи · Небесный звон';
      body = journalPage(this.page);
    } else if (screen === 'shop') {
      h = 'Торговая лавка';
      const shop = game.prompt?.kind === 'shop' && world.merchants?.[game.prompt.q.f]?.identity;
      label = shop ? shop.name + ' · Товары и лечение' : 'Товары и лечение';
      wide = true;
      body =
        this.stats() +
        '<div class="goods">' +
        markets
          .map(
            (item, i) =>
              '<button class="buy" data-action="buy' +
              i +
              '" ' +
              (p.gold < item.cost || !game.canBuy(item) ? 'disabled' : '') +
              '><span><strong>' +
              item.name +
              '</strong><small>' +
              item.desc +
              '</small></span><span class="shopgold">' +
              item.cost +
              icon('coin') +
              '</span></button>'
          )
          .join('') +
        '</div>';
      if (!s.contract && dist(p, world.shops[3]) <= 3.5) {
        const wait = Math.ceil(min(...game.caravans.live.map((h) => (h.owned ? 99 : h.looted))));
        body +=
          '<div class="contract"><span><strong>Охрана корована · 85 золотых</strong><small>' +
          (wait ? 'Новый груз через ' + wait + ' с.' : 'Сопроводите стадо через западный мост до леса.') +
          '</small></span>' +
          (!wait ? action('escort', 'Взять заказ') : '') +
          '</div>';
      }
    } else if (screen === 'talk') {
      label = 'Командир Ратмир';
      if (s.stage === 0) {
        h = 'Защитить дворец';
        body =
          '<p>Дозор заметил шпионов у ворот. С ними идут эльфийские партизаны и воины Чёрного форта. Перехвати их во дворе, затем вернись ко мне.</p><div class="actions">' +
          button('accept', 'Слушаюсь!') +
          '</div>';
      } else if (s.stage === 2) {
        h = 'Ответный рейд';
        body =
          '<p>Император велел занять одну из вражеских крепостей. Выбери направление. Отряд пойдёт за тобой. Разбей гарнизон, подними знамя у ворот и доложи о победе.</p><div class="actions">' +
          button('fort', 'На Чёрный форт') +
          action('forest', 'В Серебролесье') +
          '</div>';
      } else {
        h = 'Честь империи';
        body =
          '<p>Наш стяг уже виден над захваченной землёй. Прими награду от имени императора.</p><div class="actions">' +
          button('accept', 'Завершить службу') +
          '</div>';
      }
    } else if (screen === 'orders') {
      h = 'Приказы войску';
      label = 'Чёрный форт';
      const options = [
        ['follow', 'За мной'],
        ['hold', 'Удерживать позицию'],
        ['assault1', 'Штурмовать дворец'],
        ['assault0', 'Атаковать эльфов'],
      ];
      let active = s.order.mode + (s.order.mode === 'assault' ? s.order.target : '');
      body =
        this.stats() +
        '<p>Отряд сражается самостоятельно. После боя подойдите к вражеским воротам и поднимите своё знамя.</p><div class="actions">' +
        options
          .filter(([v]) => !v.startsWith('assault') || !s.conquered.includes(+v.at(-1)))
          .map(([id, t]) => action('cmd' + id, t, 'secondary' + (active === id ? ' selected' : '')))
          .join('') +
        '</div>';
    } else if (screen === 'death') {
      closable = false;
      h = 'Вы пали в бою';
      label = 'Поражение';
      body =
        '<p>Лекари вернут вас домой и восстановят силы за 15 золотых или за остаток ваших монет. Цели похода сохранятся.</p><div class="actions">' +
        button('revive', 'Возродиться') +
        (roleSave(p.f) ? action('load', 'Загрузить сохранение') : '') +
        action('menu', 'В меню') +
        '</div>';
    } else if (screen === 'victory') {
      h = ['Лес свободен', 'Слава империи', 'Падение империи', 'Углекрыл повержен'][p.f];
      label = 'Победа · +100 золота';
      wide = !!game.saga;
      body =
        (game.saga ? sagaFinale(game) : '') +
        '<p>' +
        [
          'Налётчики разбиты. Караванные пути и горный форт в руках эльфов.',
          'Император наградил вас за оборону дворца и успешный поход.',
          'Над дворцом реет знамя Чёрного форта. Теперь вы правите долиной.',
          'Три ноты заглушили рёв Углекрыла. Искра щиплет траву у звонницы. Её бубенец снова зовёт только коров.</p><p>Вы получили Чешую Углекрыла. Огонь наносит вдвое меньше урона, одежда больше не вспыхивает. У звонницы можно вызвать Бурана.',
        ][p.f] +
        '</p>' +
        this.stats() +
        '<p>Побеждено врагов — ' +
        p.kills +
        '<br>Ограблено корованов — ' +
        p.loot +
        '<br>Время похода — ' +
        Math.floor(s.time / 60) +
        ' мин ' +
        floor(s.time % 60) +
        ' с</p><div class="actions">' +
        button('back', 'Свободная игра') +
        action('menu', 'В меню') +
        '</div>';
    } else if (screen === 'new') {
      h = 'Новый поход';
      body =
        '<p>При следующем сохранении новый поход займёт место текущего. Начать заново?</p><div class="actions">' +
        button('restart', 'Начать заново') +
        action('back', 'Отмена') +
        '</div>';
    }
    if (screen === 'talk') {
      body = '<div class="portraitTalk">' + castArt(1) + '<div>' + body + '</div></div>';
      wide = true;
    }
    const top = screen === 'shop' ? $('panel').scrollTop : 0;
    $('overlay').hidden = false;
    $('panel').className = wide ? 'wide' : '';
    $('panel').innerHTML =
      (closable
        ? '<button class="close" aria-label="Закрыть" data-action="back">' + icon('close') + '</button>'
        : '') +
      (screen === 'raids' ? '<div class="raidHero">' : '') +
      '<div class="label">' +
      label +
      '</div><h2>' +
      h +
      '</h2>' +
      (screen === 'raids' ? '</div>' : '') +
      body;
    $('panel').scrollTop = top;
    if (screen === 'map') {
      drawMap(true);
      bindChart();
    }
    if (screen === 'movie') {
      this.audio.stopSpeech();
      this.audio.ctx?.suspend();
      watchClip('raid', this.audio);
    }
    $('panel').dataset.screen = screen;
    if (this.booth) this.booth.attach();
    this.conversation = Conversation.begin(screen);
  }

  perform(a) {
    if (raidAction(this, a)) return;
    if (
      game?.saga?.run &&
      (a.startsWith('go') || ['nightDrive', 'commenceRelay', 'herds', 'mark', 'markCamp'].includes(a))
    )
      return this.notify('Сначала завершите перегон');
    if (a === 'graphics' || this.screen === 'graphics') return changeVideo(a);
    if (a === 'oath') return pledge(game);
    if (a === 'rehearse') return this.launch(3, practiceState());
    if (a === 'back' && game?.s.practice) {
      if (this.screen === 'trials')
        return this.open(game.s.won ? 'victory' : game.p.health <= 0 ? 'death' : 'pause');
      if (['death', 'victory', 'withdraw'].includes(this.screen)) return this.menu();
    }
    if (a === 'opponents') return this.open('trials');
    if (a.startsWith('bout-') && challengers[+a.slice(5)]) {
      const index = +a.slice(5);
      if (game?.trial?.index === index) return game.trial.again(game);
      return this.launch(3, trialState(index));
    }
    if (a === 'back' && game?.trial) {
      if (this.screen === 'verdict') return this.menu();
      if (this.screen === 'trials' || this.screen === 'help')
        return this.open(game.trial.done ? 'verdict' : 'pause');
    }
    if (
      this.screen === 'movie' &&
      [
        'show-raid',
        'show-hunt',
        'show-valley',
        'show-reel',
        'show-play',
        'show-fire',
        'show-duel',
        'show-match',
        'show-ground',
      ].includes(a)
    )
      return watchClip(a.slice(5), this.audio);
    if (a === 'repeatLine' && this.conversation) {
      this.audio.speak(this.conversation.code);
      return;
    }
    if (a === 'listening') {
      this.open('listening');
      return;
    }
    if (this.booth) {
      if (a.startsWith('listen-')) {
        this.booth.action(a.slice(7));
        return;
      }
      if (a === 'back' && game) {
        this.open('pause');
        return;
      }
    }
    if (a === 'archive') {
      this.open('archive');
      return;
    }
    if (a.startsWith('restore-')) {
      const [, f, m] = a.split('-'),
        data = loadSave(slotName(+f, m === '1'));
      if (data) {
        if (game && game.role !== +f && game.p.health > 0) game.save(false);
        this.launch(+f, data);
      } else this.notify('Запись не найдена');
      return;
    }
    if (a.startsWith('quick-')) {
      this.close();
      const key = a.at(-1) === '3' ? 'Digit3' : 'Key' + a.at(-1);
      this.press(key);
      delete this.keys[key];
      return;
    }
    if (a === 'certificate' && inside) return issueCertificate(inside);
    if (a === 'below' && inside?.progress.done) {
      this.close();
      descend(inside);
      return;
    }
    if (a === 'nightDrive') return this.open('lanterns');
    if (a === 'commenceRelay') return startRelay(game);
    if (a === 'camp') return this.open('camp');
    if (a === 'abandonRelay') {
      this.close();
      endRelay(game, false);
      return;
    }
    if (a === 'markCamp') {
      this.close();
      const fire = game.tales.fires.slice().sort((a, b) => dist(a, game.p) - dist(b, game.p))[0];
      game.focus = fire;
      game.faceGoal();
      return;
    }
    if (a === 'sit') {
      this.close();
      startTraverse(game, null, game.tales.camp);
      return;
    }
    if (a === 'photo') return photoMode();
    if (['favor', 'fee', 'request'].includes(a)) return game.people.respond(a);
    if (game && (driveAction(this, a) || journalClick(this, a))) return;
    if (inside && ['gift', 'hire', 'dawn', 'evening', 'brew', 'porridge', 'exitMark'].includes(a))
      return indoorAction(inside, a);
    if (['restMorn', 'restDusk', 'restNight', 'nextSky', 'brewOut', 'eatOut'].includes(a)) {
      const s = game.s,
        w = s.weather;
      if (a === 'brewOut' || a === 'eatOut') {
        const eat = a === 'eatOut';
        if (s.herbs < (eat ? 1 : 2) || (eat && !s.milk)) return this.notify('Мало припасов');
        if (eat) {
          s.herbs--;
          s.milk--;
          game.p.health = game.p.maxHp;
          s.fedUntil = s.time + 120;
          game.p.bleed = 0;
        } else {
          s.herbs -= 2;
          game.p.potions++;
        }
        game.say('hearth');
        this.audio.play('heal');
        this.close();
        this.notify(eat ? 'Каша готова · 120 секунд бодрости' : 'Настой готов');
        return;
      }
      if (game.nearbyEnemy(8)) return this.notify('Сначала отгоните врагов');
      this.close();
      if (a === 'nextSky') {
        nextWeather(w);
        return;
      }
      const target = a === 'restMorn' ? 6.27 : a === 'restNight' ? 0 : 18.3;
      if (target <= w.hour) w.day++;
      w.hour = target;
      game.p.health = game.p.maxHp;
      game.p.bleed = 0;
      clearBurn(game);
      game.p.stam = 100;
      this.audio.play('heal');
      this.notify('День ' + w.day + ' · ' + clockText(w));
      game.save(false);
      return;
    }
    if (a === 'back') {
      if (this.screen !== 'death') this.close();
    } else if (['map', 'help', 'journal'].includes(a)) this.open(a);
    else if (a === 'save') game.save();
    else if (a === 'load') this.reload();
    else if (a === 'menu') this.menu();
    else if (a === 'restart') this.launch(menuView.id);
    else if (a === 'revive') game.respawn();
    else if (a === 'resolution' || a === 'quality') {
      budget.setPreset(
        a === 'quality' ? (lowDetail ? 'auto' : 'lite') : !lowDetail && budget.automatic ? 'full' : 'auto'
      );
      refreshVideo();
      this.open('pause');
    } else if (a === 'music' || a === 'voices') {
      const k = a + 'On';
      this.audio[k] = !this.audio[k];
      this.audio.prefs();
      this.open('pause');
    } else if (a === 'sound') {
      this.audio.toggle();
      this.open('pause');
    } else if (a === 'escort') game.escort();
    else if (a === 'cancel') {
      game.endEscort(false);
      this.close();
      this.notify('Заказ отменён');
    } else if (a === 'mark') {
      if (game.focus) game.focus = null;
      else game.focus = game.caravans.nearest((h) => !h.owned);
      this.close();
    } else if (a.startsWith('go')) game.travel(+a.at(-1));
    else if (a.startsWith('buy')) {
      if (game.buy(+a.slice(3))) this.open('shop');
    } else if (a.startsWith('cmd')) {
      game.issue(a.startsWith('cmdassault') ? 'assault' : a.slice(3), a.endsWith('0') ? 0 : 1);
      this.close();
    } else if (['accept', 'forest', 'fort'].includes(a)) {
      this.close();
      game.receive(a === 'forest' ? 0 : 2);
    }
  }
  reload() {
    let data = game ? roleSave(game.role) : loadSave();
    if (!data) return this.notify('Нет сохранённой игры');
    this.launch(data.hero.f, data);
  }
  press(code) {
    if (code === 'KeyE' && this.screen === 'resident' && game?.people.id === 0 && showBell(game))
      return pledge(game);
    if (this.launching) return;
    if (code === 'F2' && !album && (!this.screen || this.screen === 'pause' || this.screen === 'graphics')) {
      if (this.screen === 'graphics') this.perform('back');
      else this.open('graphics');
      return;
    }
    if (code === 'F3' && game) {
      budget.counter = !budget.counter;
      budget.save();
      budget.resetSamples();
      budget.label();
      return;
    }
    game?.opening?.stop(game);
    if (album) {
      if (code === 'Escape' || code === 'KeyI' || code === 'KeyP') album.close();
      return;
    }
    if (this.screen) {
      if (this.booth && code === 'Space') {
        this.booth.action('play');
        return;
      }
      if (this.screen === 'movie' && code === 'Space') {
        const v = $('preview');
        if (v.paused) v.play().catch(() => {});
        else v.pause();
        return;
      }
      if (
        code === 'Escape' ||
        code === 'KeyP' ||
        (code === 'Tab' && this.screen === 'journal') ||
        (code === 'KeyM' && this.screen === 'map') ||
        (code === 'KeyC' && ['orders', 'herds'].includes(this.screen)) ||
        (code === 'KeyE' &&
          [
            'shop',
            'talk',
            'book',
            'host',
            'bed',
            'stove',
            'fragment',
            'camp',
            'resident',
            'licence',
          ].includes(this.screen))
      )
        this.perform('back');
      return;
    }
    if (menuView) {
      if (code === 'ArrowDown' || code === 'ArrowUp')
        selectRole(campaignOrder[(campaignOrder.indexOf(menuView.id) + (code === 'ArrowUp' ? 3 : 1)) % 4]);
      if (code === 'KeyD') $('trials').click();
      if (code === 'Digit6') $('chase').click();
      if (code === 'Enter') $('start').click();
      return;
    }
    if (!game) return;
    if (game.saga?.run && ['KeyG', 'KeyC', 'KeyY', 'KeyU', 'KeyV', 'KeyQ'].includes(code))
      return this.notify('Сначала завершите перегон');
    if (game.s.sprintTrial && ['KeyK', 'KeyL', 'Tab', 'Digit6'].includes(code)) return;
    if (code === 'Digit6' && game.saga) return this.open('raids');
    if (game.s.practice && ['KeyK', 'KeyL', 'Tab', 'KeyM', 'KeyC', 'KeyG', 'KeyY', 'KeyU'].includes(code)) {
      if (code === 'KeyK' || code === 'KeyL') this.notify('Тренировка · сохранения похода не меняются');
      return;
    }
    if (
      game.trial &&
      (game.trial.done ||
        [
          'KeyQ',
          'KeyU',
          'KeyG',
          'KeyR',
          'KeyC',
          'KeyT',
          'Tab',
          'Digit1',
          'Digit2',
          'Digit3',
          'Digit4',
          'Digit5',
          'KeyB',
          'KeyM',
          'KeyN',
          'KeyK',
          'KeyL',
          'KeyY',
        ].includes(code))
    )
      return;
    this.keys[code] = true;
    if (code === 'KeyJ' || code === 'Heavy') game.attack(true);
    else if (code === 'KeyF') game.duel.blockTap();
    else if (code === 'Digit5' && !inside) flashLamp(game);
    else if (code === 'KeyI') photoMode();
    else if (code === 'KeyV' && game.mount) useHerdCall(game);
    else if (code === 'Tab') this.open('journal');
    else if (code === 'KeyB') game.p.dance = !game.p.dance;
    else if (code === 'Space') game.jump();
    else if (code === 'KeyX') game.roll();
    else if (code === 'KeyN') rizzi.emote = { name: 'wave', start: game.s.time };
    else if (code === 'KeyT') game.faceGoal();
    else if (code === 'KeyE') game.interact();
    else if (code === 'KeyG' && !inside) game.caravans.rob();
    else if (code === 'KeyQ' && !inside) game.caravans.horn();
    else if (code === 'KeyH') game.medicine();
    else if (code === 'Digit4' && chairReady(game) && !game.p.bleed) {
      game.p.chairFolded = !game.p.chairFolded;
    } else if (code === 'Digit3' && !game.mount) {
      game.p.stealth = !game.p.stealth;
      this.notify(game.p.stealth ? 'Тихий шаг · можно угнать стадо без погони' : 'Обычный шаг');
    } else if (code === 'KeyO' || code === 'Mouse1') targetLock(game);
    else if (code === 'KeyZ') game.resonance();
    else if (code === 'KeyU' && !inside) game.tales.milk();
    else if (code === 'KeyY' && !inside) {
      if (game.s.race) game.tales.endRace(false);
      else if (game.mount) game.tales.beginRace();
      else this.notify('Сначала угоните корован');
    } else if (code === 'KeyC') {
      if (inside) return this.notify('Стадо осталось снаружи');
      if (game.role === 2 && !game.mount) this.open('orders');
      else this.open('herds');
    } else if (code === 'KeyM') this.open('map');
    else if (code === 'Escape' || code === 'KeyP') this.open('pause');
    else if (code === 'KeyR' || code === 'Digit1' || code === 'Digit2') {
      game.duel.select(code === 'KeyR' ? !game.p.range : code === 'Digit2', code === 'Digit1');
      this.audio.play('click');
    } else if (code === 'KeyK') game.save();
    else if (code === 'KeyL') this.reload();
  }
  bind() {
    $('start').onclick = () => {
      if (roleSave(menuView.id)) this.open('new');
      else this.launch(menuView.id);
    };
    $('archive').onclick = () => this.open('archive');
    $('resume').onclick = () => this.reload();
    $('graphics').onclick = () => this.open('graphics');
    $('sound').onclick = () => this.audio.toggle();
    $('cast').onclick = () => this.open('listening');
    $('chase').innerHTML = icon('herd') + ' Погоня';
    $('chase').onclick = () => this.open('raids');
    $('trials').innerHTML = icon('blades') + ' Поединки';
    $('trials').onclick = () => this.open('trials');
    $('trailer').onclick = () => this.open('movie');
    $('controls').onclick = () => this.open('help');
    $('book').innerHTML = icon('book') + ' Журнал ' + hotkey('Tab');
    $('lamp').onclick = () => this.press('Digit5');
    $('book').onclick = () => this.open('journal');
    $('moreActs').onclick = () => toggleQuickWheel(this);
    $('mini').onclick = () => this.open('map');
    $('riderCall').onclick = () => {
      if (game?.mount && !this.screen) useHerdCall(game);
    };
    $('pause').onclick = () => this.open('pause');
    let outside = false;
    $('overlay').onpointerdown = (e) => {
      outside = e.target === $('overlay');
    };
    $('overlay').onclick = (e) => {
      if (e.target === $('overlay')) {
        if (outside) this.perform('back');
        outside = false;
        return;
      }
      let a = e.target.closest('[data-action]');
      if (a) this.perform(a.dataset.action);
    };
    $('prompt').onclick = () =>
      game.p.gliding || (game.p.lift - world.support(game.p) > 0.48 && !game.mount && !inside)
        ? game.jump()
        : game.interact();
    $('quest').onclick = () => game.faceGoal();
    addEventListener('keydown', (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (this.booth && e.target.tagName === 'INPUT' && e.code !== 'Escape') return;
      if (
        (game && e.code === 'Tab' && (!this.screen || this.screen === 'journal')) ||
        ['F2', 'F3', 'Space', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.code)
      )
        e.preventDefault();
      if (e.code === 'Enter' && e.target.tagName === 'BUTTON') return;
      if (!e.repeat) this.press(e.code);
    });
    addEventListener('keyup', (e) => delete this.keys[e.code]);
    addEventListener('blur', () => {
      this.release();
      if (game && !this.screen) this.open('pause');
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && game && !this.screen) this.open('pause');
      if (document.hidden) this.audio.ctx?.suspend();
      else if (this.audio.on && this.screen !== 'movie') this.audio.ctx?.resume();
    });
    window.addEventListener('pagehide', () => {
      if (game && game.p.health > 0) game.save(false);
    });
    const c = $('scene');
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement !== c && this.locked && !this.screen && game) this.open('pause');
      this.locked = document.pointerLockElement === c;
    });
    c.oncontextmenu = (e) => e.preventDefault();
    c.addEventListener(
      'wheel',
      (e) => {
        if (!album) return;
        e.preventDefault();
        album.distance = clamp(album.distance + e.deltaY * 0.007, 0.71, 13);
        $('distance').value = album.distance;
      },
      { passive: false }
    );
    c.addEventListener('pointerdown', (e) => {
      if (this.screen && !album) return;
      game?.opening?.stop(game);
      if (!document.pointerLockElement) c.setPointerCapture(e.pointerId);
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      if (menuView || album) return;
      if (e.pointerType === 'mouse') {
        if (e.button === 1) targetLock(game);
        if (e.button === 2) game.duel.blockTap();
        this.keys['Mouse' + e.button] = true;
        if (e.button === 0) {
          game.attack();
          if (!document.pointerLockElement) c.requestPointerLock?.()?.catch(() => {});
        }
      }
    });
    const rotate = (dx, dy) => {
      if (album) album.move(dx, dy);
      else if (menuView) menuView.aim += dx * 0.009;
      else if (game && !this.screen) {
        game.orbitUntil = game.s.time + 1.9;
        game.s.yaw -= dx * 0.0048;
        guideMount(game, dx);
        game.s.pitch = clamp(game.s.pitch + dy * 0.004, -0.26, 1.07);
      }
    };
    c.addEventListener('pointermove', (e) => {
      if (document.pointerLockElement || e.pointerId !== this.drag?.id) return;
      rotate(e.clientX - this.drag.x, e.clientY - this.drag.y);
      this.drag.x = e.clientX;
      this.drag.y = e.clientY;
    });
    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === c) rotate(e.movementX, e.movementY);
    });
    document.addEventListener('mousedown', (e) => {
      if (document.pointerLockElement === c && !this.screen) this.keys['Mouse' + e.button] = true;
    });
    addEventListener('mouseup', (e) => delete this.keys['Mouse' + e.button]);
    const up = (e) => {
      if (this.drag?.id === e.pointerId) this.drag = null;
      delete this.keys['Mouse' + e.button];
      if (this.stickId === e.pointerId) {
        this.stickId = null;
        this.axis = { x: 0, y: 0 };
        $('stick').firstElementChild.style.transform = '';
      }
      const b = e.target.closest?.('[data-key]');
      if (b) delete this.keys[b.dataset.key];
    };
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
    $('tb').onpointerdown = (e) => {
      const b = e.target.closest('[data-key]');
      if (!b) return;
      b.setPointerCapture(e.pointerId);
      if (!['KeyE', 'KeyC'].includes(b.dataset.key)) this.press(b.dataset.key);
    };
    $('tb').onclick = (e) => {
      const k = e.target.closest('[data-key]')?.dataset.key;
      if (k === 'KeyE' || k === 'KeyC') {
        this.press(k);
        delete this.keys[k];
      }
    };
    const stick = $('stick');
    const move = (e) => {
      if (e.pointerId !== this.stickId) return;
      const b = stick.getBoundingClientRect(),
        x = e.clientX - b.x - b.width * 0.5,
        y = e.clientY - b.y - b.height * 0.5;
      const d = max(b.width * 0.31, Math.hypot(x, y));
      this.axis = { x: x / d, y: y / d };
      stick.firstElementChild.style.transform = 'translate(' + (x / d) * 65 + '%,' + (y / d) * 65 + '%)';
    };
    stick.onpointerdown = (e) => {
      stick.setPointerCapture(e.pointerId);
      this.stickId = e.pointerId;
      move(e);
    };
    stick.onpointermove = move;
  }
  draw() {
    lampButton(game);
    const resting = game.travelMove?.type === 'sit';
    $('hud').classList.toggle('campView', resting);
    $('hud').classList.toggle('recovered', resting && game.p.health >= game.p.maxHp && !game.p.bleed);
    const p = game.p,
      s = game.s,
      role = game.role;
    function set(id, h) {
      let e = $(id);
      if (e._last !== h) {
        e.innerHTML = h;
        e._last = h;
      }
    }
    $('blind').hidden = p.wounds.eye !== 1;
    set('hp', Math.ceil(p.health) + ' / ' + p.maxHp);
    $('health').style.width = (p.health / p.maxHp) * 100 + '%';
    $('stamina').style.width = p.stam + '%';
    set(
      'coins',
      icon('coin') +
        p.gold +
        '<i></i>' +
        icon('flask') +
        p.potions +
        '<i></i><em class="' +
        (p.resonance >= 50 ? 'lit' : '') +
        '">' +
        icon('bell') +
        floor(p.resonance) +
        '</em>'
    );
    const w = s.weather;
    const weatherIcon =
      w.rain > 0.4 ? 'rain' : w.wind > 0.78 ? 'wind' : w.hour < 6 || w.hour > 18 ? 'moon' : 'sun';
    set(
      'almanac',
      icon(weatherIcon) +
        clockText(w) +
        '<small> ' +
        (inside ? 'День ' + w.day : skies[w.season].name) +
        '</small>'
    );
    const boss = fightHud(game, set);
    $('hud').classList.toggle('ablaze', !!(game.hot || p.burning));
    let injuries = [
      p.burning > 0
        ? game.mount || chairReady(game) || p.wounds.leg === 1
          ? 'Горите · к воде'
          : 'Горите · перекат X'
        : game.hot
          ? 'Огонь! Отойдите'
          : '',
      p.stealth ? 'Тихий шаг · 3' : '',
      p.bleed ? 'Кровь · H' : '',
      p.wounds.arm === 1 ? 'Рука' : null,
      p.wounds.leg === 1 ? (wheelchair(game) ? 'Коляска · 4' : 'Нога') : null,
      p.wounds.eye === 1 ? 'Глаз' : null,
    ];
    set('injury', injuries.filter(Boolean).join(' · '));
    set(
      'zone',
      game.opening?.time >= 2.77 ? 'Налёт Углекрыла' : inside ? inside.door.name : peakView(p.x, p.z)
    );
    const mount = game.mount;
    $('herdbar').hidden = !mount;
    if (mount) {
      $('riderCall').hidden = !!game.saga?.run;
      if (!game.saga?.run) set('riderCall', callButton(game, mount));
      set(
        'rideInfo',
        '<b>' +
          icon('herd') +
          ' ' +
          cowName(mount) +
          '</b><small>' +
          Math.round(abs(mount.speed) * 3.6) +
          ' км/ч</small><div class="bar"><i style="width:' +
          floor(mount.pace) +
          '%"></i></div>' +
          '<span>' +
          (mount.looted
            ? 'Новый груз · ' + Math.ceil(mount.looted) + ' с'
            : game.saga?.run
              ? waylays[game.saga.run.index].cargo
              : herdGoods[mount.id]) +
          ' · ' +
          (mount.cows.length + 1) +
          ' коровы</span>'
      );
    }
    const o = game.objective(),
      goal = game.focus || o.where;
    set(
      'quest',
      '<div class="label">' +
        icon('flag') +
        o.tag +
        (goal ? '<span class="turnhint">T · ' + Math.round(dist(p, goal)) + ' м</span>' : '') +
        '</div><strong>' +
        (game.focus ? pinCaption(goal) : o.name) +
        '</strong><p>' +
        (game.focus ? 'Ваша метка · M, чтобы вернуться к заданию' : o.text) +
        '</p>'
    );
    raidHud(game);
    const ready = game.prompt;
    let prompt = ready ? hotkey('E') + ready.label : '';
    if (p.dive) prompt = '';
    else if (game.travelMove) prompt = ready ? hotkey('E') + ready.label : '';
    else if (p.gliding)
      prompt = hotkey('Пробел') + 'Сложить ' + hotkey('J') + (p.range ? 'Выстрел' : 'Удар вниз');
    else if (p.launch) prompt = hotkey('W') + 'К острову';
    else if (!mount && p.lift - world.support(p) > 0.48 && !inside)
      prompt = hotkey('Пробел') + 'Раскрыть планер';
    set('prompt', prompt);
    $('prompt').classList.toggle('quiet', ready?.kind === 'leave');
    const hot = (key, ic, label, active = false) =>
      '<span class="' + (active ? 'active' : '') + '">' + hotkey(key) + icon(ic) + label + '</span>';
    set(
      'hotbar',
      mount?.flight
        ? hot('W', 'wing', 'Лететь') +
            hot('A D', 'compass', 'Поворот') +
            hot('Shift', 'wind', 'Выше') +
            hot('S', 'flag', 'Ниже') +
            hot('Пробел', 'wing', 'Посадка')
        : onTheHill(game) && boss?.dragon
          ? hot('Z', 'bell', 'Звон Ивы', p.resonance >= 50 && game.hunt.window()) +
            hot(mount ? 'T' : 'O', 'target', mount ? 'Навести стадо' : 'Цель', !!game.lockedEnemy) +
            hot('X', 'evade', mount ? 'Таран' : 'Перекат') +
            hot('R', p.range ? 'bow' : 'sword', p.range ? 'Лук' : 'Меч', true) +
            hot('J', 'blades', 'Атака') +
            hot('H', 'flask', 'Настой', p.potions > 0)
          : mount && game.saga?.run
            ? hot('W', 'compass', 'По дороге') +
              hot('J', 'target', p.range ? 'Лук' : 'Крюк', game.saga.cool <= 0) +
              hot('X', 'shield', 'Таран') +
              hot('Пробел', 'wing', 'Прыжок') +
              hot('E', 'arch', 'Сдать')
            : mount
              ? hot('WASD', 'compass', 'Вести') +
                hot('Shift', 'wing', 'Галоп') +
                hot('X', 'shield', mount.chargeCD > 0 ? Math.ceil(mount.chargeCD) + ' с' : 'Таран') +
                hot('Q', 'target', mount.wedge ? 'Клин' : 'Гуськом') +
                hot('G', 'bag', 'Грабить') +
                hot('Y', 'flag', s.race ? 'Отмена' : 'Гонка') +
                hot('C', 'herd', 'Стада')
              : (boss || s.trial) && !p.range
                ? bladeKeys(hot, game)
                : (s.time < 16 && p.rideMeters === 0 && !game.nearbyEnemy(8)
                    ? hot('WASD', 'compass', 'Движение')
                    : '') +
                  hot('R', p.range ? 'bow' : 'sword', p.range ? 'Лук' : 'Меч', true) +
                  hot('H', 'flask', 'Лечение') +
                  (role === 2 ? hot('C', 'flag', 'Отряд ' + game.fighters.length) : '') +
                  (ready?.kind === 'ride'
                    ? hot('G', 'bag', 'Грабить') + hot('U', 'milk', 'Молоко')
                    : hot('Z', 'bell', 'Звон', p.resonance >= 50) +
                      (!inside && s.lastHerd >= 0 ? hot('Q', 'herd', 'Позвать') : '')) +
                  hot('M', 'compass', 'Карта')
    );
    const heading = ((((PI - s.yaw) / TAU) % 1) + 1) % 1;
    const compass = $('compass').children;
    if (this.lastHeading !== heading) {
      this.lastHeading = heading;
      for (let i = 0; i < 32; i++) {
        const dx = (((i / 32 - heading + 1.5) % 1) - 0.5) * 360;
        compass[i].style.left = 50 + dx * 0.86 + '%';
      }
    }
    if (!s.trial && (this.lastMap < s.time || s.time === 0)) {
      drawMap(false);
      this.lastMap = s.time + 0.075;
    }
    let count = 0;
    const show = (type, v, h) => {
      if (!v) return;
      if (
        type !== 'marker' &&
        ((v[0] < min(W * 0.39, 336) && v[1] < H * 0.367) ||
          (v[0] > W - 186 && v[1] < 222) ||
          v[1] < H * 0.124)
      )
        return;
      let el = this.markers[count++];
      if (!el) {
        el = document.createElement('div');
        $('tags').append(el);
        this.markers.push(el);
      }
      el.hidden = false;
      el.className = 'tag ' + type;
      el.style.left = v[0] + 'px';
      el.style.top = v[1] + 'px';
      if (el._last !== h) {
        el.innerHTML = h;
        el._last = h;
      }
    };
    const aimed = game.acquire();
    $('aim').classList.toggle('target', !!aimed);
    $('aim').hidden = !!game.lockedEnemy || (!aimed && !p.range);
    if (game.lockedEnemy) {
      const q = game.lockedEnemy;
      show('tracking', posScreen(q, q.dragon ? dragonAimHeight(q) : q.boss ? 2.039 : 1.331), icon('target'));
    }
    for (let n of s.entities) {
      const d = dist(n, p);
      if (n.dead) {
        if (!s.trial && !n.looted && !n.dragon && d < 5.2 && game.hostile(n))
          show('good', posScreen(n, 0.67), icon('coin'));
        continue;
      }
      if (d > 20 || n === boss || (n.type === 'commander' && n === goal)) continue;
      if (n.stock && ((!s.stockade?.alarm && !world.clear(p, n, 0.04)) || s.stockade?.rescued)) continue;
      if (n.raider) continue;
      let good = !game.hostile(n),
        name =
          n.stock === 5
            ? 'Надсмотрщик'
            : n.stock
              ? 'Дозор заставы'
              : n.species != null
                ? beastLabel(n)
                : n.type === 'chaser'
                  ? 'Погоня'
                  : n.elite
                    ? captains[n.f]
                    : n.type === 'bandit'
                      ? 'Разбойник'
                      : n.type === 'commander'
                        ? 'Командир'
                        : n.f === 4
                          ? 'Шпион'
                          : ['Эльф', 'Страж', 'Воин форта'][n.f];
      if (good && n.hp === n.maxHp && n.type !== 'commander') continue;
      const bar = '<b><i style="width:' + (n.hp / n.maxHp) * 100 + '%"></i></b>';
      let t =
        (n.delay > 0 && !good ? '⚠ ' : n === aimed ? '◆ ' : '') +
        (!good || n.type === 'commander' ? name : '');
      show(
        good ? 'good' : n.delay > 0 ? 'alert' : '',
        posScreen(
          n,
          n.species != null
            ? [1.11, 1.39, 2.53, 2.61][n.species] * (n.boss ? [1.792, 1.72, 1.392, 1.818][n.species] : 1) +
                0.35
            : n.elite
              ? 2.83
              : n.type === 'commander'
                ? 2.61
                : 2.18
        ),
        t + (n.type === 'commander' ? '' : bar)
      );
    }
    for (let b of world.shops)
      if (!game.mount && dist(p, b) < 14) show('shop', posScreen(b, 3.644), icon('bag') + 'Лавка');
    if (!inside && !game.mount && !game.trial)
      for (const d of world.doors) {
        const v = dist(p, d);
        if (v < (d.kind === 'dungeon' ? 38 : 7.5) && v > 2 && goal !== d && world.clear(p, d, 0.08))
          show('shop', posScreen(d, d.kind === 'house' ? 2.73 : 3.67), icon('door') + d.name);
      }
    if (inside)
      for (const o of inside.objects) {
        let d = dist(o, p);
        if (d < 6.52 && d > o.r && o !== goal && inside.available(o))
          show('shop', posScreen(o, o.kind === 'host' ? 2.41 : 1.86), o.kind === 'out' ? 'Выход' : '◇');
      }
    if (!inside && !game.mount)
      for (const spring of world.marks.springs)
        if (dist(spring, p) < 7.7 && p.lift < 2 && dist(spring, p) > 2.58)
          show('good', posScreen(spring, 2.36), '↑ Ветер');
    if (!inside && !game.mount)
      for (let i = 0; i < 4; i++) {
        const v = game.people.local(i);
        if (
          v &&
          goal !== v &&
          dist(p, v) < 11 &&
          dist(p, v) > 2.62 &&
          world.clear(p, v, 0.07) &&
          v.type !== 'commander'
        )
          show('shop', posScreen(v, 2.41), (s.errands[i] > 1 ? '✓ ' : '✦ ') + patrons[i].name);
      }
    if (!inside)
      for (const v of s.calves) {
        if (v.rescued || v.home || v === goal || dist(p, v) > 11 || dist(p, v) < 2.82) continue;
        show('good', posScreen(v, 1.74), icon('heart') + v.name);
      }
    if (!inside)
      for (const herd of game.caravans.live)
        if (herd !== goal && herd !== game.mount && dist(p, herd) < 15 && !game.mount)
          show(herd.owned ? 'good' : 'shop', posScreen(herd, 2.54), cowName(herd));
    if (
      goal &&
      !goal.boss &&
      dist(p, goal) > 3.87 &&
      !(ready?.kind === 'ride' && s.herds.includes(goal)) &&
      !(
        goal.f !== undefined &&
        goal.f !== role &&
        s.entities.some((n) => n.elite && n.hp > 0 && dist(n, goal) < 3 && dist(n, p) < 18)
      )
    ) {
      let d = dist(p, goal),
        v = posScreen(
          goal,
          goal === game.commander
            ? 3.31
            : s.herds.includes(goal)
              ? 3.96
              : goal.hp
                ? 3.47
                : goal.chip
                  ? goal.y - surface(goal.x, goal.z) + 2.32
                  : 2.87
        );
      const a = angle(p, goal) - s.yaw,
        side = sin(a) > 0 ? 'left' : 'right';
      if (v && v[0] < W * 0.31 && v[1] < H * 0.41) v[1] = H * 0.481;
      if (!v || v[1] < H * 0.14 || v[1] > H * 0.86 || v[0] < W * 0.08 || v[0] > W * 0.92) {
        const behind = cos(a) < 0;
        v = [
          clamp(W * 0.5 - sin(a) * W * 0.51, max(66, W * 0.106), W - max(66, W * 0.106)),
          behind ? H * 0.786 : H * 0.213,
        ];
        if (!behind && v[0] < W * 0.32) v[1] = H * 0.51;
        if (!behind && v[0] > W * 0.79) v[1] = H * 0.421;
      }
      let text =
        (goal === game.commander ? 'Командир · ' : s.herds.includes(goal) ? 'Корован · ' : '') +
        Math.round(d) +
        ' м';
      let mark = cos(a) < 0 ? (side === 'left' ? '↶' : '↷') : icon('flag');
      show('marker', v, mark + text);
    }
    for (let i = count; i < this.markers.length; i++) this.markers[i].hidden = true;
    this.placeNumbers();
  }
}
if (!window.valleyLoader?.failed()) boot();
