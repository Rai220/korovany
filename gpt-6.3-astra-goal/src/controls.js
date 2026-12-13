'use strict';
// Keep physical keys and stick input independent. In a dialog the same pad
// moves focus between visible controls, without simulating a mouse.
const controllerKeys = [
  'Space',
  'KeyX',
  'KeyJ',
  'KeyE',
  'KeyQ',
  'KeyZ',
  'KeyF',
  'ShiftLeft',
  'KeyM',
  'KeyP',
  'KeyH',
  'KeyO',
  'KeyC',
  'KeyG',
  'KeyR',
  'KeyT',
];
function analog(v) {
  const a = abs(v);
  return a < 0.157 ? 0 : Math.sign(v) * min(1, (a - 0.157) / 0.843);
}
class Controller {
  constructor() {
    this.before = [];
    this.live = false;
    this.held = new Set();
    this.lastNav = 0;
  }
  poll(dt) {
    let pad = null;
    try {
      if (navigator.getGamepads)
        pad = Array.from(navigator.getGamepads()).find((q) => q?.connected && q.mapping === 'standard');
    } catch {
      return;
    }
    this.update(pad, dt);
  }
  update(pad, dt) {
    if (!pad) {
      if (this.live) {
        for (const key of this.held) delete ui.keys[key];
        this.held.clear();
        this.before = [];
        ui.axis = { x: 0, y: 0 };
        this.live = false;
      }
      return;
    }
    const down = pad.buttons.map((x) => x.pressed || x.value > 0.39);
    const hit = (k) => down[k] && !this.before[k];
    const nav = hit(12) || hit(14) ? -1 : hit(13) || hit(15) ? 1 : 0;
    for (const [i, key] of controllerKeys.entries())
      if (!down[i] && this.held.has(key)) {
        this.held.delete(key);
        delete ui.keys[key];
      }
    const x = analog(pad.axes[0] || 0),
      z = analog(pad.axes[1] || 0);
    let step = nav;
    if (!z) this.lastNav = 0;
    if (!step && abs(z) > 0.61 && performance.now() - this.lastNav > 278) {
      step = Math.sign(z);
      this.lastNav = performance.now();
    }
    if (ui.screen && !album) {
      const a = Array.from($('panel').querySelectorAll('button:not([disabled])')).filter(
        (b) => b.getBoundingClientRect().width && !b.classList.contains('close')
      );
      const j = a.indexOf(document.activeElement);
      if (hit(1) || hit(9) || (hit(8) && ui.screen === 'map')) ui.perform('back');
      else if (hit(0) && a.length) (a[j] || a[0]).click();
      else if (step && a.length) a[j < 0 ? 0 : (j + step + a.length) % a.length].focus();
    } else if (menuView) {
      if (step) ui.press(step < 0 ? 'ArrowUp' : 'ArrowDown');
      if (hit(0) || hit(9)) $('start').click();
      if (hit(3) && !$('resume').hidden) $('resume').click();
      if (hit(8)) ui.open('help');
      if (hit(2)) ui.open('trials');
    } else if (album) {
      if (hit(1) || hit(9)) album.close();
      else {
        album.move(320 * x * dt, 320 * z * dt);
        album.distance = clamp(album.distance + analog(pad.axes[3] || 0) * dt * 4, 0.78, 13);
        if (hit(0)) album.save();
      }
    } else if (game) {
      if (x || z || this.live) {
        if (ui.stickId == null) ui.axis = { x, y: z };
        this.live = true;
      }
      const rx = analog(pad.axes[2] || 0),
        ry = analog(pad.axes[3] || 0);
      if (rx || ry) {
        game.orbitUntil = game.s.time + 1.89;
        game.s.yaw -= rx * dt * 2.98;
        guideMount(game, rx);
        game.s.pitch = clamp(game.s.pitch + ry * dt * 1.945, -0.29, 1.07);
      }
      for (const [i, key] of controllerKeys.entries()) {
        if (hit(i)) {
          this.held.add(key);
          this.live = true;
          if (key === 'KeyJ' && down[7] && !this.before[7]) ui.keys.ShiftLeft = true;
          ui.press(key);
          if (ui.screen) break;
        }
      }
    }
    this.before = down;
  }
}
const controller = new Controller();
const touchActions = [
  ['KeyR', 'bow', 'Сменить оружие'],
  ['KeyH', 'flask', 'Настой'],
  ['KeyC', 'herd', 'Корованы и отряд'],
  ['KeyF', 'shield', 'Блок'],
  ['Space', 'wing', 'Прыжок или планер'],
  ['KeyE', 'E', 'Взаимодействовать'],
  ['ShiftLeft', '»', 'Бег или галоп'],
  ['KeyX', 'evade', 'Уход, перекат или таран'],
  ['KeyJ', 'blades', 'Атака'],
  ['KeyQ', 'wind', 'Позвать или перестроить стадо'],
  ['KeyZ', 'bell', 'Звон'],
  ['KeyO', 'target', 'Захват цели'],
];
function touchBar() {
  return (
    touchActions
      .map(
        ([key, v, title]) =>
          '<button data-key="' +
          key +
          '" aria-label="' +
          title +
          '">' +
          (symbols[v] ? icon(v) : v) +
          '</button>'
      )
      .join('') +
    '<button id="pressHeavy" data-key="Heavy" hidden aria-label="Сильный удар">' +
    icon('sword') +
    '<b>+</b></button>'
  );
}
function targetLock(g) {
  if (g.lockedEnemy) {
    g.lockedEnemy = null;
    return;
  }
  const p = g.p;
  let best = Infinity,
    focus = null;
  for (const n of g.s.entities) {
    if (!n.hp || !g.hostile(n)) continue;
    const d = dist(p, n);
    const w = d + (1 - cos(angle(p, n) - g.s.yaw)) * 7;
    if (d < (n.dragon ? 37 : 29) && w < best && (n.dragon || world.clear(p, n, 0.051))) {
      focus = n;
      best = w;
    }
  }
  if (!focus) return ui.notify('Врагов поблизости нет');
  g.lockedEnemy = focus;
  ui.audio.play('click');
}
function targetStep(g, dt) {
  const n = g.lockedEnemy,
    p = g.p,
    s = g.s;
  if (!n) {
    g.lockTurn = 0;
    return;
  }
  const range = dist(n, p);
  if (n.hp <= 0 || range > 34 || !g.actors.has(n)) {
    g.lockedEnemy = null;
    return;
  }
  // A target crossing the player's feet can flip the raw heading by
  // half a turn in a single frame. Limit angular speed and acceleration.
  const error = turn(s.yaw, angle(p, n), 1) - s.yaw;
  const pace = g.duel.reduced ? 1.71 : 2.23;
  const speed = clamp(error * 5.44, -pace, pace) * smooth(0.49, 1.186, range);
  const rate = g.lockTurn || 0;
  g.lockTurn = rate + clamp((speed - rate) * (1 - Math.exp(-dt * 14.7)), -dt * 10.41, dt * 10.41);
  s.yaw += g.lockTurn * dt;
  const k = 1 - Math.exp(-dt * 4.32);
  const diff =
    walkingSurface(p.x, p.z) +
    p.lift +
    1.47 -
    walkingSurface(n.x, n.z) -
    (n.dragon ? dragonAimHeight(n) * 0.649 : n.boss ? 1.87 : 1.04);
  const pitch = Math.atan2(diff, max(n.dragon ? 9.36 : 3.21, range));
  s.pitch += clamp(
    (clamp(pitch + 0.091, n.dragon ? -0.211 : -0.146, 0.493) - s.pitch) * k,
    -dt * 0.734,
    dt * 0.734
  );
}
function toggleQuickWheel(gui) {
  if (!game || gui.screen) return;
  gui.open('extras');
}
