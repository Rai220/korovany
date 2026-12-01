'use strict';
const defaults = {
  quality: 'balanced',
  camera: 'first',
  sensitivity: 1,
  music: 0.8,
  effects: 0.8,
  voice: 0.96,
  sound: true,
  subtitles: true,
  motion: !matchMedia('(prefers-reduced-motion:reduce)').matches,
};
let prefs = { ...defaults };
try {
  Object.assign(prefs, JSON.parse(localStorage.getItem('korovany.goal.preferences')) || {});
} catch {}
soundOn = prefs.sound !== false;
audioButton();
document.body.classList.toggle('no-subtitles', !prefs.subtitles);
function persistSettings() {
  try {
    localStorage.setItem('korovany.goal.preferences', JSON.stringify(prefs));
  } catch {}
}
function applyGraphics() {
  if (!world) return;
  const level = prefs.quality,
    size = level === 'high' ? 2048 : 1024,
    ratio =
      level === 'light'
        ? 0.8
        : level === 'high'
          ? Math.min(2, devicePixelRatio)
          : Math.min(1.5, devicePixelRatio);
  facadeDetail.value = level === 'light' ? 0 : level === 'high' ? 1 : .8;
  world.frameBudget = { native: ratio, fraction: 1, seconds: 0, frames: 0, good: 0 };
  world.renderer.setPixelRatio(ratio);
  world.renderer.shadowMap.enabled = level !== 'light';
  if (world.sun.shadow.mapSize.x !== size) {
    world.sun.shadow.mapSize.set(size, size);
    world.sun.shadow.map?.dispose();
    world.sun.shadow.map = null;
  }
  world.renderer.shadowMap.needsUpdate = true;
  world.resize();
}
// Sample whole windows of visible gameplay so one shader compilation never changes the picture.
function budgetCountryFrame(realm, seconds) {
  const b = realm.frameBudget;
  if (!b || prefs.quality !== 'balanced' || document.hidden || !Number.isFinite(seconds) || seconds <= 0)
    return;
  b.seconds += Math.min(seconds, .25);
  b.frames++;
  if (b.seconds < 1.6 || b.frames < 10) return;
  const mean = b.seconds / b.frames;
  b.seconds = 0;
  b.frames = 0;
  b.good = mean < .021 ? b.good + 1 : 0;
  let next = b.fraction;
  if (mean > .042) next = Math.max(.67, next - .11);
  else if (b.good >= 3) {
    next = Math.min(1, next + .11);
    b.good = 0;
  }
  if (Math.abs(next - b.fraction) < .005) return;
  b.fraction = next;
  realm.renderer.setPixelRatio(b.native * next);
}
function settings() {
  modal(
    'Параметры игры',
    'Настройки',
    '<div class="preferences"><label>Камера героя<select id="camera"><option value="first">От первого лица</option><option value="shoulder">За плечом</option></select></label><label>Графика<select id="quality"><option value="light">Экономная</option><option value="balanced">Сбалансированная · авто</option><option value="high">Высокая</option></select></label>' +
      [
        ['sensitivity', 'Чувствительность', 0.35, 2.4],
        ['music', 'Музыка', 0, 1],
        ['voice', 'Русская речь', 0, 1],
        ['effects', 'Эффекты', 0, 1],
      ]
        .map(
          ([id, name, min, max]) =>
            '<label>' +
            name +
            '<input type="range" id="' +
            id +
            '" min="' +
            min +
            '" max="' +
            max +
            '" step=".05"></label>',
        )
        .join('') +
      '<label>Субтитры в пути<input id="subtitles" type="checkbox"></label><label>Покачивание камеры<input id="motion" type="checkbox"></label></div>',
  );
  for (const id of ['camera', 'quality', 'sensitivity', 'music', 'effects', 'voice', 'subtitles', 'motion']) {
    const el = $(id);
    if (el.type === 'checkbox') el.checked = prefs[id];
    else el.value = prefs[id];
    el.oninput = () => {
      prefs[id] = el.tagName === 'SELECT' ? el.value : el.type === 'checkbox' ? el.checked : Number(el.value);
      if (id === 'quality') applyGraphics();
      if (id === 'music') scoreRefresh();
      if (id === 'voice') realmVoice.refresh();
      if (id === 'subtitles') document.body.classList.toggle('no-subtitles', !prefs.subtitles);
      persistSettings();
    };
  }
}
$('settings').onclick = settings;
