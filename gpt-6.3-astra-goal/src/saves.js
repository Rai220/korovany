'use strict';
const slotName = (role, manual = false) => SAVE_KEY + '.' + role + (manual ? '.manual' : '.auto');
function stateValid(s) {
  const validPoint = (p) =>
    p && Number.isFinite(p.x) && Number.isFinite(p.z) && abs(p.x) <= FIELD + 1 && abs(p.z) <= FIELD + 1;
  const hero = s?.hero;
  return (
    s?.version === 2 &&
    !s.practice &&
    !s.sprintTrial &&
    [0, 1, 2, 3].includes(hero?.f) &&
    hero.health > 0 &&
    Number.isFinite(hero.health) &&
    validPoint(hero) &&
    hero.wounds &&
    s.order &&
    s.weather &&
    s.halls &&
    s.perks &&
    Array.isArray(s.conquered) &&
    Number.isFinite(s.time) &&
    Number.isFinite(s.yaw) &&
    Number.isFinite(s.pitch) &&
    Number.isFinite(s.weather.hour) &&
    Array.isArray(s.entities) &&
    s.entities.every((n) => validPoint(n) && Number.isFinite(n.hp) && n.f >= 0 && n.f <= 4) &&
    (!s.room || (s.halls[s.room.id] && Array.isArray(s.room.exterior) && validPoint(s.room.home))) &&
    Array.isArray(s.herds) &&
    s.herds.length === lanes.length &&
    s.herds.every(
      (h, i) =>
        h.id === i &&
        validPoint(h) &&
        Array.isArray(h.cows) &&
        h.cows.every(validPoint) &&
        Array.isArray(h.trail) &&
        h.trail.length > 0 &&
        Number.isInteger(h.next) &&
        h.next >= 0 &&
        h.next < (lanes[h.road ?? i]?.length || 0)
    ) &&
    Number.isInteger(s.mounted) &&
    s.mounted >= -1 &&
    s.mounted < s.herds.length
  );
}
function loadSave(key = SAVE_KEY) {
  try {
    const data = JSON.parse(localStorage.getItem(key));
    if (stateValid(data)) return data;
  } catch {}
  return null;
}
function roleSave(f) {
  const quick = loadSave(slotName(f)),
    manual = loadSave(slotName(f, true));
  // An indoor rest and the player pressing Save can share a millisecond.
  // SAVE_KEY always identifies the last successful write, in either direction.
  if (quick && manual && quick.savedAt === manual.savedAt) {
    const recent = loadSave();
    if (recent?.hero.f === f && recent.savedAt === manual.savedAt) return recent;
  }
  if (manual && (!quick || manual.savedAt > quick.savedAt)) return manual;
  if (quick) return quick;
  const old = loadSave();
  return old?.hero.f === f ? old : null;
}
let lastWrite = 0;
function saveJourney(g, manual) {
  // Save the last foothold during a non-interruptible climb or vault. Mixer
  // and IK objects are reconstructed, never serialized as part of the world.
  const hero = g.travelMove ? { ...g.p, ...g.travelMove.origin, lift: 0, vy: 0 } : g.p;
  const state = { ...g.s, hero, savedAt: max(Date.now(), lastWrite + 1), manual };
  if (!stateValid(state)) return false;
  const raw = JSON.stringify(state);
  const cell = slotName(g.role, manual);
  localStorage.setItem(cell, raw);
  lastWrite = state.savedAt;
  // Keep latest as a self-contained slot for the title screen and recovery.
  localStorage.setItem(SAVE_KEY, raw);
  return true;
}
function savedPanel() {
  const item = (f, manual) => {
    const s = loadSave(slotName(f, manual));
    if (!s) return '';
    const status = s.won ? 'Победа' : s.room ? 'В помещении' : s.mounted >= 0 ? 'В седле' : 'В пути';
    const date = new Date(s.savedAt).toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
    return (
      '<button class="entry" data-action="restore-' +
      f +
      '-' +
      Number(manual) +
      '"><span><b>' +
      (manual ? 'Вручную' : 'Автосохранение') +
      '</b><small>' +
      date +
      '</small></span><span>' +
      status +
      ' · ' +
      floor(s.time / 60) +
      ' мин</span><span>' +
      icon('coin') +
      s.hero.gold +
      ' ' +
      icon('herd') +
      s.hero.thefts +
      '</span></button>'
    );
  };
  return (
    '<div class="records saveGrid">' +
    campaignOrder
      .map((f) => {
        const a = item(f, false),
          b = item(f, true);
        return (
          '<article><h3>' +
          sigil(f) +
          ' ' +
          factions[f].name +
          '</h3>' +
          (a + b || '<p>Здесь начнётся новый путь</p>') +
          '</article>'
        );
      })
      .join('') +
    '</div><p>Клавиша K обновит ручную запись текущего пути. Автосохранение занимает отдельное место.</p>' +
    action('back', 'Вернуться')
  );
}
