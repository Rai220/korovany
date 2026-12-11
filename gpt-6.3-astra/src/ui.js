'use strict';
const symbols = {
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
let serial = 0;
function sigil(i) {
  let n = 'g' + serial++,
    outline = 'M32 3Q44 9 60 9L57 41Q54 56 32 68 10 56 7 41L4 9Q20 9 32 3Z';
  let tree =
    '<path d="M32 54 26 47 25 40 18 34 26 34 31 38 32 32 33 38 38 34 46 34 39 40 38 47Z"/><path fill="none" stroke="currentColor" stroke-width="2.3" d="M28 37 23 30 19 24 19 16M22 28 14 24 11 18M24 32 27 25 26 20M36 37 41 30 45 24 45 16M42 28 50 24 53 18M40 32 37 25 38 20"/><path fill="#23493a" d="M27 41l4 2-1 2zM37 41l-4 2 1 2z"/><path d="M32 13l2 6-2 6-2-6z"/>';
  let palace =
    '<path d="M18 31h8v-8h12v8h8v15H18zM15 29l7-9 6 9zM24 21l8-12 8 12zM36 29l6-9 7 9zM17 48h30L32 56Z"/><path fill="#284160" d="M28 46v-7q4-8 8 0v7zM21 34h2v6h-2zM41 34h2v6h-2zM31 25h2v6h-2z"/>';
  let dark =
    '<path d="M11 15 20 25 25 27 32 22 39 27 44 25 53 15 50 30 45 37 42 46 32 57 22 46 19 37 14 30Z"/><path fill="#541725" d="M19 29l11 6 2-8 2 8 11-6-9 10-3 12-1-9-1 9-3-12zM21 36l6 4 1 5-5-2zM43 36l-6 4-1 5 5-2z"/><path d="M32 10l3 6-3 5-3-5z"/>';
  return (
    '<svg class="sigil" viewBox="0 0 64 72" aria-hidden="true"><defs><linearGradient id="' +
    n +
    '" x2=".35" y2="1"><stop stop-color="' +
    factions[i].crest +
    '"/><stop offset="1" stop-color="#121d21"/></linearGradient></defs><path d="' +
    outline +
    '" fill="url(#' +
    n +
    ')" stroke="#e7b867" stroke-width="1.6"/><path d="' +
    outline +
    '" transform="translate(3.2 3.5) scale(.9)" stroke="#f5d69788" fill="none"/><g fill="currentColor" color="#ffda8f">' +
    [tree, palace, dark][i] +
    '</g></svg>'
  );
}
function menuInit() {
  $('roles').innerHTML = factions
    .slice(0, 3)
    .map(
      (f, i) =>
        '<button class="role" style="--tint:' +
        f.tint +
        '" aria-pressed="' +
        (i === 0) +
        '">' +
        sigil(i) +
        '<span><strong>' +
        f.name +
        '</strong><small>' +
        f.desc +
        '</small></span><i></i></button>',
    )
    .join('');
  Array.from($('roles').children).forEach((b, i) => (b.onclick = () => selectRole(i)));
  $('start').innerHTML = icon('blades') + 'Начать игру';
  $('controls').innerHTML = icon('key') + 'Управление';
  $('tools').innerHTML =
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
  Array.from($('roles').children).forEach((b, j) => b.setAttribute('aria-pressed', i === j));
}
let lastTime = performance.now(),
  lastDraw = -Infinity;
function frame(now) {
  // Redraw the backdrop less often while a dialog covers the game.
  if (ui.screen && now - lastDraw < 250) {
    lastTime = now;
    requestAnimationFrame(frame);
    return;
  }
  lastDraw = now;
  const dt = clamp((now - lastTime) / 1000, 0, 0.1);
  lastTime = now;
  clock += dt;
  if (menuView) menuView.update(clock, dt);
  else if (game) game.tick(dt);
  ui.audio.music();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
function boot() {
  try {
    initRenderer();
    menuInit();
    menuView = new MenuView();
    ui = new Interface();
    frame(performance.now());
    $('loading').hidden = true;
  } catch (error) {
    $('loading').innerHTML =
      '<div>Корованы</div><small style="font:16px Golos">Для игры нужен браузер с WebGL 2</small>';
    console.error(error);
  }
}

// Short synthesised effects, no sound files or network requests.
class Sound {
  constructor() {
    this.on = false;
  }
  toggle() {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
        this.bus = this.ctx.createGain();
        this.bus.gain.value = 0.26;
        this.bus.connect(this.ctx.destination);
      } catch {
        return;
      }
    }
    this.on = !this.on;
    this.bus.gain.value = this.on ? 0.26 : 0;
    if (this.on) {
      this.ctx.resume();
      this.play('heal');
    }
    $('sound').innerHTML = icon(this.on ? 'sound' : 'mute');
    $('sound').title = this.on ? 'Выключить звук' : 'Включить звук';
  }
  tone(start, end, duration, vol, type = 'sine', delay = 0) {
    if (!this.on) return;
    const ctx = this.ctx,
      at = ctx.currentTime + delay,
      a = ctx.createOscillator(),
      g = ctx.createGain();
    a.type = type;
    a.frequency.setValueAtTime(start, at);
    a.frequency.exponentialRampToValueAtTime(end, at + duration);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.009);
    g.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    a.connect(g);
    g.connect(this.bus);
    a.start(at);
    a.stop(at + duration + 0.02);
  }
  music() {
    if (!this.on || document.hidden) return;
    const t = this.ctx.currentTime;
    if (t < (this.nextBeat || 0)) return;
    let step = this.beat || 0,
      chord = floor(step / 8) % 8;
    const roots = [146.83, 116.54, 130.81, 110, 146.83, 174.61, 130.81, 146.83];
    const intervals = [1, 1.498, 2, chord === 0 || chord === 4 || chord === 7 ? 2.378 : 2.52, 2.997, 4];
    const notes = [0, 1, 2, 3, 4, 2, 1, 2, 0, 1, 3, 4, 5, 4, 3, 1],
      note = roots[chord] * intervals[notes[step % 16]];
    this.tone(note, note * 0.998, 1.52, 0.083, 'triangle');
    this.tone(note * 2, note * 2.001, 0.77, 0.047);
    if (!(step % 8)) this.tone(roots[chord] / 2, roots[chord] * 0.501, 3.6, 0.169);
    this.beat = step + 1;
    this.nextBeat = t + 0.394;
  }
  play(name) {
    if (!this.on) return;
    if (name === 'step') this.tone(115, 39, 0.12, 0.31, 'triangle');
    if (name === 'swing') this.tone(395, 44, 0.205, 0.19, 'sawtooth');
    if (name === 'arrow') this.tone(850, 84, 0.176, 0.25, 'triangle');
    if (name === 'hit' || name === 'ouch') {
      this.tone(232, 28, 0.214, 0.61, 'triangle');
      this.tone(92, 33, 0.28, 0.45, 'sawtooth');
    }
    if (name === 'block') {
      this.tone(780, 380, 0.29, 0.326, 'triangle');
      this.tone(1130, 800, 0.378, 0.26);
    }
    const melody = {
      victory: [196, 294, 392, 494, 588, 784],
      order: [147, 220, 294],
      reward: [660, 988],
      heal: [330, 494, 660],
      click: [423],
    }[name];
    if (melody)
      melody.forEach((n, i) =>
        this.tone(n, n * 0.997, name === 'click' ? 0.109 : 0.56, 0.359, 'triangle', i * 0.102),
      );
  }
}
const cartography = [
  ['#143936', '#234f3d'],
  ['#304355', '#485f6a'],
  ['#432d37', '#64433e'],
  ['#635338', '#887345'],
];
function paintAtlas() {
  const map = canvas(960, 960),
    c = map.getContext('2d'),
    r = rng(76);
  c.save();
  c.translate(480, 480);
  c.scale(4.8, 4.8);
  for (let i = 0; i < 4; i++) {
    let x = i === 0 || i === 3 ? -100 : 0,
      z = i < 2 ? -100 : 0;
    const grad = c.createLinearGradient(x, z, x + 100, z + 100);
    grad.addColorStop(0, cartography[i][0]);
    grad.addColorStop(1, cartography[i][1]);
    c.fillStyle = grad;
    c.fillRect(x, z, 100, 100);
  }
  c.strokeStyle = '#ffe1a537';
  c.lineWidth = 0.4;
  for (let j = 0; j < 26; j++) {
    c.beginPath();
    for (let i = 0; i < 140; i++) {
      let a = (i / 139) * TAU,
        d = 27 + j * 2.9 + 3 * sin(a * 5 + j * 0.13) + sin(a * 7 + j * 0.251);
      c.lineTo(75 + sin(a) * d, 74 + cos(a) * d);
    }
    c.stroke();
  }
  for (let i = 0; i < 145; i++) {
    const x = r() * 95 + 2,
      z = r() * 95 + 2;
    c.fillStyle = '#2f202b44';
    c.beginPath();
    c.moveTo(x - 4, z);
    c.lineTo(x, z - 5);
    c.lineTo(x + 4, z);
    c.fill();
    c.fillStyle = '#f1c79a51';
    c.beginPath();
    c.moveTo(x - 4, z);
    c.lineTo(x, z - 5);
    c.lineTo(x - 1, z - 1);
    c.fill();
  }
  for (let item of world.grove.list) {
    c.fillStyle = item.k === 2 ? '#f0bd684a' : '#021f19a3';
    const x = item.x,
      y = item.z;
    c.beginPath();
    c.moveTo(x, y - 1.67);
    c.lineTo(x - 1.216, y + 0.893);
    c.lineTo(x + 1.216, y + 0.893);
    c.fill();
  }
  c.strokeStyle = '#fcdf9d60';
  c.lineWidth = 0.236;
  c.setLineDash([2, 1]);
  c.beginPath();
  c.moveTo(0, -100);
  c.lineTo(0, 100);
  c.moveTo(-100, 0);
  c.lineTo(100, 0);
  c.stroke();
  c.setLineDash([]);
  c.lineWidth = 6.8;
  c.strokeStyle = '#458992';
  c.beginPath();
  for (let x = -100; x <= 100; x++) c.lineTo(x, riverZ(x));
  c.stroke();
  c.lineWidth = 1.49;
  c.strokeStyle = '#eac9889a';
  c.beginPath();
  c.rect(-48, -48, 96, 96);
  for (const side of [-1, 1]) {
    c.moveTo(-48, side * 28);
    c.lineTo(-28, side * 28);
    c.lineTo(28, -side * 28);
    c.lineTo(48, -side * 28);
  }
  c.stroke();
  for (let b of world.blocks)
    if (b.kind === 'wall') {
      c.fillStyle = '#e6cf9d63';
      c.fillRect(b.x - b.w, b.z - b.d, b.w * 2, b.d * 2);
    }
  c.restore();
  return map;
}
function drawMap(big) {
  const map = $(big ? 'atlas' : 'radar'),
    c = map.getContext('2d'),
    s = game.s,
    p = game.p,
    w = map.width,
    scale = w / (big ? 200 : 78);
  const center = big ? { x: 0, z: 0 } : p;
  const xy = (q) => [w / 2 + (q.x - center.x) * scale, w / 2 + (q.z - center.z) * scale];
  c.fillStyle = '#071516';
  c.fillRect(0, 0, w, w);
  c.drawImage(
    ui.map,
    w / 2 - (100 + center.x) * scale,
    w / 2 - (100 + center.z) * scale,
    200 * scale,
    200 * scale,
  );
  c.textAlign = 'center';
  c.lineWidth = 3;
  c.strokeStyle = '#0a1416';
  function dot(q, color, r = 5) {
    let [x, y] = xy(q);
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fillStyle = color;
    c.fill();
    c.stroke();
  }
  for (let i = 0; i < 4; i++) {
    const f = factions[i],
      [x, y] = xy(f);
    c.save();
    c.translate(x, y);
    c.rotate(PI * 0.25);
    c.fillStyle = s.conquered.includes(i) ? factions[p.f].color : f.color;
    let d = big ? 12 : 7;
    c.fillRect(-d, -d, d * 2, d * 2);
    c.strokeRect(-d, -d, d * 2, d * 2);
    c.restore();
    if (big) {
      const t = f.home.toUpperCase();
      c.fillStyle = '#06131aca';
      c.fillRect(x - 130, y - 88, 260, 42);
      c.font = '700 23px Golos';
      c.fillStyle = '#ffedc8';
      c.fillText(t, x, y - 59);
    }
    dot(world.shops[i], '#fff0aa', big ? 6 : 5);
  }
  for (let n of s.entities) if (n.hp > 0) dot(n, game.hostile(n) ? '#f26855' : '#83e0a0', big ? 6 : 5.6);
  if (!s.wagon.looted) dot(s.wagon, '#fcb04f', big ? 9 : 7);
  const goal = game.focus || game.objective().where;
  if (goal) {
    const [x, y] = xy(goal);
    c.beginPath();
    c.arc(x, y, big ? 22 : 13, 0, TAU);
    c.strokeStyle = '#ffce58';
    c.lineWidth = 3;
    c.stroke();
  }
  c.save();
  c.translate(...xy(p));
  c.rotate(PI - s.yaw);
  c.beginPath();
  c.moveTo(0, -16);
  c.lineTo(11, 12);
  c.lineTo(0, 7);
  c.lineTo(-11, 12);
  c.closePath();
  c.fillStyle = '#fffced';
  c.strokeStyle = '#071518';
  c.stroke();
  c.fill();
  c.restore();
  c.font = '700 ' + (big ? 22 : 18) + 'px Golos';
  c.fillStyle = '#fff3d7';
  c.strokeText('С', w / 2, 24);
  c.fillText('С', w / 2, 24);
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
    this.keys = {};
    this.axis = { x: 0, y: 0 };
    this.audio = new Sound();
    this.markers = [];
    this.lastMap = 0;
    this.resumeButton();
    this.bind();
    $('compass').innerHTML = Array.from(
      { length: 32 },
      (_, i) => '<span>' + (['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ'][i / 4] || '·') + '</span>',
    ).join('');
    $('tb').innerHTML = [
      ['KeyR', 'bow'],
      ['KeyH', 'flask'],
      ['KeyC', 'flag'],
      ['KeyF', 'shield'],
      ['Space', '↑'],
      ['KeyE', 'E'],
      ['ShiftLeft', '»'],
      ['KeyX', '↷'],
      ['KeyJ', 'blades'],
    ]
      .map(([key, v]) => '<button data-key="' + key + '">' + (symbols[v] ? icon(v) : v) + '</button>')
      .join('');
  }
  resumeButton() {
    let data = loadSave();
    $('resume').hidden = !data;
    if (data) $('resume').innerHTML = 'Продолжить · ' + factions[data.hero.f].name;
  }
  notify(msg, n = 2.56) {
    clearTimeout(this.timer);
    $('toast').textContent = msg;
    $('toast').classList.add('show');
    this.timer = setTimeout(() => $('toast').classList.remove('show'), n * 1000);
  }
  number(n, value, gold = false) {
    let v = posScreen(n, gold ? 2.631 : 2.027);
    if (!v) return;
    let node = document.createElement('div');
    node.className = 'tag pop' + (gold ? ' reward' : '');
    node.style.left = v[0] + 'px';
    node.style.top = v[1] + 'px';
    node.textContent = value;
    $('tags').append(node);
    setTimeout(() => node.remove(), 1250);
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
  start(role, save = null) {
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
    world = new World();
    resize();
    game = new Game(role, save);
    for (let i of game.s.conquered) game.raise(i);
    this.map = paintAtlas();
    $('badge').innerHTML = sigil(role);
    $('playername').textContent = factions[role].name;
    $('hud').hidden = false;
    $('loading').hidden = true;
    $('scene').focus();
    this.draw();
    this.audio.play('order');
    this.notify(
      save
        ? 'Сохранение загружено'
        : role === 1
          ? 'Подойдите к командиру · E'
          : role === 2
            ? 'C · Приказы войску'
            : 'ЛКМ · Стрельба     R · Смена оружия',
      3.2,
    );
  }
  menu() {
    if (game?.p.health > 0) game.save(false);
    this.release();
    this.close();
    this.resumeButton();
    game = null;
    if (world) world.dispose();
    world = null;
    $('hud').hidden = true;
    $('menu').hidden = false;
    $('blind').hidden = true;
    $('toast').classList.remove('show');
    edgeLight.value = 1;
    menuView = new MenuView();
    resize();
    selectRole(0);
  }
  release() {
    this.keys = {};
    this.axis = { x: 0, y: 0 };
    this.drag = null;
    this.stickId = null;
    $('stick').firstChild.style.transform = '';
    this.locked = false;
    if (document.pointerLockElement) document.exitPointerLock();
  }
  close() {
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
    this.release();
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
    if (screen === 'pause') {
      h = 'Пауза';
      label = factions[p.f].home;
      body =
        this.stats() +
        '<div class="actions">' +
        button('back', 'Продолжить') +
        '<div class="actions two" style="margin:0">' +
        action('save', icon('save') + 'Сохранить') +
        action('load', 'Загрузить') +
        action('map', 'Карта') +
        action('help', 'Управление') +
        action('sound', this.audio.on ? 'Звук включён' : 'Звук выключен') +
        action('menu', 'В меню') +
        '</div>' +
        action('quality', lowDetail ? 'Графика · Упрощённая' : 'Графика · Полная') +
        '</div>';
    } else if (screen === 'help') {
      h = 'Управление';
      wide = true;
      const keys = [
        ['Движение', 'W A S D'],
        ['Обзор', 'Мышь / стрелки'],
        ['Удар или выстрел', 'ЛКМ / J'],
        ['Блок', 'ПКМ / F'],
        ['Меч или лук', 'R / 1 / 2'],
        ['Прыжок', 'Пробел'],
        ['Бег', 'Shift'],
        ['Рывок', 'X'],
        ['Взаимодействие', 'E'],
        ['Лечебный настой', 'H'],
        ['Карта и переходы', 'M'],
        ['Повернуться к цели', 'T'],
        ['Звук', 'В меню паузы'],
        ['Приказы злодея', 'C'],
        ['Сохранить / загрузить', 'K / L'],
        ['Пауза', 'Esc / P'],
      ];
      body =
        '<div class="keys">' +
        keys.map(([a, b]) => '<div>' + a + hotkey(b) + '</div>').join('') +
        '</div><p>Щёлкните по миру, чтобы управлять камерой мышью. Держите кнопку атаки для серии ударов. Лук наводится на врага перед вами. Собирайте добычу у павших врагов и повозки клавишей E.</p><p>Красный круг предупреждает о мощной атаке. Выйдите из круга, прыгните или поставьте блок. Кровь останавливает настой или лекарь. Протезы, улучшения и наёмники есть в лавке под полосатым навесом. На телефоне двигайтесь левым стиком и ведите пальцем по миру для обзора.</p>';
    } else if (screen === 'map') {
      h = 'Карта земель';
      wide = true;
      let legend = [
        ['#ffffff', 'Вы'],
        ['#f26855', 'Враг'],
        ['#83e0a0', 'Союзник'],
        ['#fff0aa', 'Лавка'],
        ['#fcb04f', 'Корован'],
      ];
      body =
        '<div class="mapview"><div><canvas width="960" height="960" id="atlas"></canvas><div class="legend">' +
        legend.map(([c, t]) => '<span><i class="dot" style="--c:' + c + '"></i>' + t + '</span>').join('') +
        '</div></div><div class="maptext"><div class="label">' +
        o.tag +
        '</div><h3>' +
        o.name +
        '</h3><p>' +
        o.text +
        '</p><div class="label" style="margin-top:2em">Переходы</div><div class="actions">' +
        [p.f, 3, ...s.conquered].map((i) => action('go' + i, factions[i].home)).join('') +
        '</div><p><small>Перемещение доступно вне боя и без кровотечения.</small></p>' +
        (s.contract
          ? action('cancel', 'Отказаться от заказа')
          : action('mark', game.focus ? 'К заданию' : 'Найти корован')) +
        '</div></div>';
    } else if (screen === 'shop') {
      h = 'Торговая лавка';
      label = 'Товары и лечение';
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
              '</span></button>',
          )
          .join('') +
        '</div>';
      if (!s.contract && dist(p, world.shops[3]) <= 3.5) {
        const wait = Math.ceil(s.wagon.looted);
        body +=
          '<div class="contract"><span><strong>Охрана корована · 85 золотых</strong><small>' +
          (wait ? 'Новый груз через ' + wait + ' с.' : 'Сопроводите повозку через западный мост до леса.') +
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
        (loadSave() ? action('load', 'Загрузить сохранение') : '') +
        action('menu', 'В меню') +
        '</div>';
    } else if (screen === 'victory') {
      h = ['Лес свободен', 'Слава империи', 'Падение империи'][p.f];
      label = 'Победа · +100 золота';
      body =
        '<p>' +
        [
          'Налётчики разбиты. Караванные пути и горный форт в руках эльфов.',
          'Император наградил вас за оборону дворца и успешный поход.',
          'Над дворцом реет знамя Чёрного форта. Теперь вы правите долиной.',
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
    const top = screen === 'shop' ? $('panel').scrollTop : 0;
    $('overlay').hidden = false;
    $('panel').className = wide ? 'wide' : '';
    $('panel').innerHTML =
      (closable
        ? '<button class="close" aria-label="Закрыть" data-action="back">' + icon('close') + '</button>'
        : '') +
      '<div class="label">' +
      label +
      '</div><h2>' +
      h +
      '</h2>' +
      body;
    $('panel').scrollTop = top;
    if (screen === 'map') drawMap(true);
  }

  perform(a) {
    if (a === 'back') {
      if (this.screen !== 'death') this.close();
    } else if (['map', 'help'].includes(a)) this.open(a);
    else if (a === 'save') game.save();
    else if (a === 'load') this.reload();
    else if (a === 'menu') this.menu();
    else if (a === 'restart') this.start(menuView.id);
    else if (a === 'revive') game.respawn();
    else if (a === 'quality') {
      lowDetail = !lowDetail;
      world.grove.last = null;
      resize();
      world.update(game.p, game.s.time);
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
      else if (game.s.wagon.looted)
        return this.notify('Новый груз через ' + Math.ceil(game.s.wagon.looted) + ' с');
      else game.focus = game.s.wagon;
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
    let data = loadSave();
    if (!data) return this.notify('Нет сохранённой игры');
    this.start(data.hero.f, data);
  }
  press(code) {
    if (this.screen) {
      if (
        code === 'Escape' ||
        code === 'KeyP' ||
        (code === 'KeyM' && this.screen === 'map') ||
        (code === 'KeyC' && this.screen === 'orders') ||
        (code === 'KeyE' && ['shop', 'talk'].includes(this.screen))
      )
        this.perform('back');
      return;
    }
    if (menuView) {
      if (code === 'ArrowDown' || code === 'ArrowUp')
        selectRole((menuView.id + (code === 'ArrowUp' ? 2 : 1)) % 3);
      if (code === 'Enter') $('start').click();
      return;
    }
    if (!game) return;
    this.keys[code] = true;
    if (code === 'Space') game.jump();
    else if (code === 'KeyX') game.roll();
    else if (code === 'KeyT') game.faceGoal();
    else if (code === 'KeyE') game.interact();
    else if (code === 'KeyH') game.medicine();
    else if (code === 'KeyC') {
      if (game.role === 2) this.open('orders');
      else this.notify('Командовать войском может злодей');
    } else if (code === 'KeyM') this.open('map');
    else if (code === 'Escape' || code === 'KeyP') this.open('pause');
    else if (code === 'KeyR' || code === 'Digit1' || code === 'Digit2') {
      game.p.range = code === 'KeyR' ? !game.p.range : code === 'Digit2';
      this.audio.play('click');
    } else if (code === 'KeyK') game.save();
    else if (code === 'KeyL') this.reload();
  }
  bind() {
    $('start').onclick = () => {
      if (loadSave()) this.open('new');
      else this.start(menuView.id);
    };
    $('resume').onclick = () => this.reload();
    $('sound').onclick = () => this.audio.toggle();
    $('controls').onclick = () => this.open('help');
    $('mini').onclick = () => this.open('map');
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
    $('prompt').onclick = () => game.interact();
    $('quest').onclick = () => game.faceGoal();
    addEventListener('keydown', (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (['Space', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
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
    c.addEventListener('pointerdown', (e) => {
      if (this.screen) return;
      if (!document.pointerLockElement) c.setPointerCapture(e.pointerId);
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      if (menuView) return;
      if (e.pointerType === 'mouse') {
        this.keys['Mouse' + e.button] = true;
        if (e.button === 0) {
          game.attack();
          if (!document.pointerLockElement) c.requestPointerLock?.()?.catch(() => {});
        }
      }
    });
    const rotate = (dx, dy) => {
      if (menuView) menuView.aim += dx * 0.009;
      else if (game && !this.screen) {
        game.s.yaw -= dx * 0.0048;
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
        $('stick').firstChild.style.transform = '';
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
      stick.firstChild.style.transform = 'translate(' + (x / d) * 65 + '%,' + (y / d) * 65 + '%)';
    };
    stick.onpointerdown = (e) => {
      stick.setPointerCapture(e.pointerId);
      this.stickId = e.pointerId;
      move(e);
    };
    stick.onpointermove = move;
  }
  draw() {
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
    set('coins', icon('coin') + p.gold);
    let injuries = [
      p.bleed ? 'Кровь · H' : '',
      p.wounds.arm === 1 ? 'Рука' : null,
      p.wounds.leg === 1 ? 'Нога' : null,
      p.wounds.eye === 1 ? 'Глаз' : null,
    ];
    set('injury', injuries.filter(Boolean).join(' · '));
    set('zone', factions[zoneAt(p.x, p.z)].home);
    const o = game.objective(),
      goal = game.focus || o.where;
    set(
      'quest',
      '<div class="label">' +
        icon('flag') +
        o.tag +
        (o.where ? '<span class="turnhint">T · К цели</span>' : '') +
        '</div><strong>' +
        o.name +
        '</strong><p>' +
        o.text +
        '</p>',
    );
    set('prompt', game.prompt ? hotkey('E') + game.prompt.label : '');
    const hot = (key, ic, label, active = false) =>
      '<span class="' + (active ? 'active' : '') + '">' + hotkey(key) + icon(ic) + label + '</span>';
    set(
      'hotbar',
      hot('1', 'sword', 'Меч', !p.range) +
        hot('2', 'bow', 'Лук', p.range) +
        hot('H', 'flask', '× ' + p.potions) +
        (role === 2 ? hot('C', 'flag', 'Отряд ' + game.fighters.length) : '') +
        hot('M', 'compass', 'Карта'),
    );
    const heading = ((((PI - s.yaw) / TAU) % 1) + 1) % 1;
    const compass = $('compass').children;
    for (let i = 0; i < 32; i++) {
      let dx = (((i / 32 - heading + 1.5) % 1) - 0.5) * 360;
      compass[i].style.left = 50 + dx * 0.86 + '%';
    }
    if (this.lastMap < s.time || s.time === 0) {
      drawMap(false);
      this.lastMap = s.time + 0.075;
    }
    let count = 0;
    const show = (type, v, h) => {
      if (!v) return;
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
    for (let n of s.entities) {
      const d = dist(n, p);
      if (n.dead) {
        if (!n.looted && d < 5.2 && game.hostile(n)) show('good', posScreen(n, 0.67), icon('coin'));
        continue;
      }
      if (d > 23 || (n.type === 'commander' && n === goal)) continue;
      let good = !game.hostile(n),
        name = n.elite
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
        (n.delay > 0 && !good ? '⚠ ' : n === aimed ? '◆ ' : '') + (!good || n.type === 'commander' ? name : '');
      show(
        good ? 'good' : n.delay > 0 ? 'alert' : '',
        posScreen(n, n.elite ? 3.28 : n.type === 'commander' ? 2.96 : 2.54),
        t + (n.type === 'commander' ? '' : bar),
      );
    }
    for (let b of world.shops) if (dist(p, b) < 22) show('shop', posScreen(b, 3.644), icon('bag') + 'Лавка');
    if (!s.wagon.looted && goal !== s.wagon && dist(p, s.wagon) < 36)
      show('shop', posScreen(s.wagon, 3.43), 'Корован');
    if (
      goal &&
      !(
        goal.f !== undefined &&
        goal.f !== role &&
        s.entities.some((n) => n.elite && n.hp > 0 && dist(n, goal) < 3 && dist(n, p) < 18)
      )
    ) {
      let d = dist(p, goal),
        v = posScreen(goal, goal === game.commander ? 3.31 : goal === s.wagon ? 3.96 : goal.hp ? 3.47 : 2.87);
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
        (goal === game.commander ? 'Командир · ' : goal === s.wagon ? 'Корован · ' : '') + Math.round(d) + ' м';
      let mark = cos(a) < 0 ? (side === 'left' ? '↶' : '↷') : icon('flag');
      show('marker', v, mark + text);
    }
    for (let i = count; i < this.markers.length; i++) this.markers[i].hidden = true;
  }
}
boot();
