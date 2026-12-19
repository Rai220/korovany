'use strict';
const beastMoves = {
  dash: 'Разбег',
  quake: 'Удар о землю',
  volley: 'Огненный веер',
  bubble: 'Ядовитая слюна',
  roots: 'Костяные шипы',
  flame: 'Выдох пламени',
  scorch: 'Огненная полоса',
  sweep: 'Взмах когтей',
  rainfire: 'Пеплопад',
  thunder: 'Гроза',
};
function watchRival(g) {
  if (onTheHill(g) && g.hunt.n.hp > 0) return g.hunt.n;
  if (g.saga?.run && g.mount) return null;
  const focus = g.duel.focus;
  if (g.lockedEnemy?.hp > 0) return g.lockedEnemy;
  if (
    focus?.hp > 0 &&
    dist(g.p, focus) < 15 &&
    (focus.fight > 0 || focus.awake || g.duel.keep > 0 || focus.open > 0)
  )
    return focus;
  let best = 1e3,
    mark = null;
  for (const n of g.s.entities) {
    if (!g.hostile(n) || n.hp <= 0) continue;
    if (n.stock && (!g.s.stockade?.alarm || g.s.stockade.rescued)) continue;
    const leader = (n.boss || n.elite) && (n.awake || n.final);
    const range = dist(g.p, n);
    if (range > (leader ? 28 : n.fight > 0 ? 9.3 : 5.36)) continue;
    const cost = range - (leader ? 2 : 0) - (n.delay && n.aimId === -1 ? 3.04 : 0);
    if (cost < best && (n.awake || n.fight || world.clear(g.p, n, 0.056))) {
      mark = n;
      best = cost;
    }
  }
  return mark;
}
function dangerCue(g, target) {
  let chosen = null,
    least = 1e3;
  for (const n of g.s.entities) {
    if (!(n.delay > 0) || n.stun > 0 || n.hp <= 0 || !g.hostile(n) || n.aimId !== -1) continue;
    const attack = intents[n.intent];
    if (!attack && !(n.targets?.length || n.act)) continue;
    if (n.dragon) {
      if (n.act === 'scorch' || !onTheHill(g)) continue;
      if (!n.targets?.some((q) => dist(g.p, q) < q.radius + 0.32)) continue;
    }
    const near = dist(g.p, n);
    if (!n.dragon && near > (attack ? max(attack.distance + attack.drift + 0.46, 4.38) : 17)) continue;
    const cost = n.delay + (n === target ? -0.077 : 0);
    if (cost < least) {
      chosen = n;
      least = cost;
    }
  }
  return chosen;
}
function fightHud(g, set) {
  const s = g.s,
    d = g.duel,
    n = watchRival(g);
  const hud = $('hud'),
    plate = $('threat');
  const show = !!(n || s.trial);
  hud.classList.toggle('fighting', show);
  const hunting = onTheHill(g);
  hud.classList.toggle('hunting', hunting);
  const close = hunting && g.hunt.n.dead > 0.17 && !g.hunt.wide?.free;
  hud.classList.toggle('dyingLight', !!close);
  hud.classList.toggle('calling', !!(hunting && g.hunt.window() && g.p.resonance >= 50));
  hud.classList.toggle('trial', !!s.trial);
  hud.classList.toggle('practice', !!s.practice);
  plate.hidden = !n;
  const cue = dangerCue(g, n);
  const aid = !!(cue && !g.dodge && !g.sliding && !d.action?.finish && g.immune < 0.177);
  const counter = d.counter > 0 && g.prompt?.kind !== 'execute';
  const incoming = !aid && !counter && d.arts.incoming();
  if (n) {
    if (!plate.querySelector('b')) {
      set(
        'threat',
        '<strong></strong><div class="fatal"><i></i></div><div class="poise"><i></i></div><b></b><small id="artCue" hidden></small>'
      );
    }
    const name = (n.ward ? '◇ '.repeat(n.ward) : '') + duelName(n);
    if (plate.firstChild.textContent !== name) plate.firstChild.textContent = name;
    const hp = clamp(n.hp / n.maxHp, 0, 1);
    plate.children[1].firstChild.style.transform = 'scaleX(' + hp.toFixed(4) + ')';
    const broken = n.open > 0;
    const progress = broken ? n.open / (n.boss ? 2.237 : 2.764) : (n.breakage || 0) / resolveLimit(n);
    plate.children[2].firstChild.style.transform = 'scaleX(' + clamp(progress, 0, 1).toFixed(3) + ')';
    plate.classList.toggle('opened', broken);
    let status = broken
      ? 'Стойка сломлена'
      : n.ward
        ? 'Расколите печать'
        : n.stun > 0
          ? 'Оглушение'
          : n.cover > 0
            ? 'Защита'
            : n.second
              ? 'Второй натиск'
              : n.elite && n.hp < n.maxHp * 0.48
                ? 'Натиск'
                : '';
    if (aid) status = intents[cue.intent]?.name || beastMoves[cue.act] || 'Замах';
    if (n.dragon) {
      status =
        n.mode === 'down'
          ? n.open > 0
            ? 'Чешуя расколота'
            : 'На земле · атакуйте'
          : n.mode === 'fall'
            ? 'Крылья связаны'
            : n.mode === 'rage'
              ? 'Ярость Углекрыла'
              : n.mode === 'shower'
                ? 'Пеплопад · выходите из кругов'
                : g.hunt.window()
                  ? g.p.resonance >= 50
                    ? 'Z  ·  Звон Ивы'
                    : 'Лук · цельтесь в пасть'
                  : n.mode === 'lunge'
                    ? 'Взмах когтей'
                    : dragonAir(n)
                      ? 'В воздухе · ждите вдоха'
                      : '';
    }
    if (d.action?.finish) status = 'Последний звон';
    const b = plate.children[3];
    schoolCue(g, n, aid ? cue : null, incoming || counter, plate.children[4]);
    if (status !== b.textContent) b.textContent = status;
  }
  const arrow = cue?.intent === 'loose' || ['bubble', 'volley'].includes(cue?.act);
  const warn = $('guardCue');
  warn.hidden = !(aid || counter || incoming);
  if (incoming) {
    const key = controller.live ? '↓ + LT + X' : 'S + F + J';
    const text = d.arts.touch.matches ? 'Назад + щит и меч' : 'Зеркало';
    warn.style.setProperty('--beat', (incoming / 0.52).toFixed(3));
    warn.className = 'returning lit';
    set('guardCue', '<i></i>' + hotkey(key) + '<strong>' + text + '</strong><i></i>');
  } else if (!warn.hidden) {
    const red = aid && cue.bypass;
    const leave = red && (g.mount || chairReady(g) || g.p.lift > 0.15);
    const tired = red && !leave && g.p.stam < 21;
    const on = aid && !leave && !tired && cue.delay <= (red ? 0.265 : 0.205);
    const text = aid
      ? red
        ? leave
          ? 'Уходите из зоны удара'
          : tired
            ? 'Мало сил · отступите'
            : on
              ? 'Перекат!'
              : 'Готовьте перекат'
        : arrow
          ? 'В сторону'
          : on
            ? 'Парирование'
            : 'Ждите вспышки'
      : 'Ответный удар';
    const key = aid ? (red ? (on ? 'X' : '') : arrow ? 'A / D' : on ? 'F' : '') : 'J';
    const remaining =
      counter && !aid ? clamp(d.counter / 1.46, 0, 1) : clamp(cue.delay / (cue.windup || 1), 0, 1);
    warn.style.setProperty('--beat', remaining.toFixed(3));
    warn.className = (red ? 'risk' : aid ? 'ready' : 'returning') + (on ? ' lit' : '');
    set('guardCue', '<i></i>' + (key ? hotkey(key) : '') + '<strong>' + text + '</strong><i></i>');
  }
  const last = d.until > s.time;
  const showCombo = !!(d.streak > 1 || last || d.action);
  $('cadence').hidden = !showCombo || !!g.mount;
  if (showCombo) {
    const text = last ? d.call : d.action?.label || 'Серия';
    const count = d.streak > 1 ? ' <strong>×' + d.streak + '</strong>' : '';
    $('cadence').className = last ? d.kind : '';
    set('cadence', text + count);
  }
  $('prompt').classList.toggle('execution', g.prompt?.kind === 'execute');
  if (s.trial) {
    const trial = g.trial;
    const elapsed = trial?.elapsed || 0;
    set('boutTime', clockTrial(elapsed));
  }
  const combat = show && !g.mount && !g.p.range;
  const button = $('pressHeavy');
  if (button) {
    button.hidden = !combat;
    const herd = $('tb').querySelector('[data-key="KeyQ"]');
    if (herd) herd.hidden = combat;
  }
  return n;
}
function bladeKeys(hot, g) {
  const d = g.duel;
  return (
    hot('J', 'sword', d.counter > 0 ? 'Ответ' : 'Удар', !!d.action && !d.action.heavy) +
    hot('Shift + J', 'blades', 'Сильный', !!d.action?.heavy) +
    hot('F', 'shield', 'Блок', g.guard) +
    hot(
      'X',
      'wind',
      g.combatRoll || dangerCue(g, g.lockedEnemy || d.focus)?.bypass ? 'Перекат' : 'Уход',
      g.dodge > 0
    ) +
    hot('Z', 'bell', 'Звон', g.p.resonance >= 50) +
    (g.s.trial ? hot('H', 'flask', 'Настой', g.p.potions > 0) : hot('O', 'target', 'Цель', !!g.lockedEnemy))
  );
}

// A single contextual line under the enemy's guard. A red warning always
// has priority over a link. Avoid per-frame DOM writes for steady hints.
function schoolCue(g, rival, cue, defense, node) {
  const d = g.duel,
    arts = d.arts;
  const hidden = g.p.range || g.mount || g.trial?.done || g.p.wounds.arm === 1 || rival.dragon;
  node.hidden = !!hidden;
  if (hidden) return;
  const { points, sparks } = arts.record;
  const ready = points >= 6 && sparks === 3;
  const urgent = defense || cue?.bypass || (cue && cue.delay < 0.31);
  const follow = !urgent && arts.next;
  const left = arts.readBy(rival);
  const guard = ui.keys.KeyF || ui.keys.Mouse2;
  let prompt = null;
  if (follow) {
    prompt = follow.move === 'fang' ? ['W + J', 'Клык', 'Вперёд + меч'] : ['A / D + J', 'Серп', 'Вбок + меч'];
  } else if (!urgent && !d.action && !rival.open && g.p.stam >= forms.chisel.stam) {
    const distance = dist(g.p, rival);
    const close = distance < 3.4;
    if (cue && points >= 3 && (cue.intent === 'loose' || ['volley', 'bubble'].includes(cue.act))) {
      prompt = ['', 'Готовьте Зеркало', 'Готовьте Зеркало'];
    } else if (cue && close && cue === rival && !rival.ward) {
      prompt = ['F + J', 'Перебой', 'Щит + меч'];
    } else if (close && rival.cover > 0 && points >= 1 && g.p.stam >= forms.sickleLeft.stam) {
      prompt = ['A / D + F + J', 'Серп', 'Вбок + щит и меч'];
    } else if (ready && g.p.stam >= forms.knell.stam && distance < 6.2) {
      prompt = ['F + Shift + J', 'Звон', 'Щит + сильный'];
    } else if (close && left && !(rival.stun > 0)) {
      prompt = ['', 'Смените приём', 'Смените приём'];
    } else if (close && !rival.ward) {
      prompt =
        guard && points > 0 && g.p.stam >= forms.sickleLeft.stam
          ? ['A / D + J', 'Серп', 'Вбок + меч']
          : ['F + J', 'Перебой', 'Щит + меч'];
    }
  }
  const key =
    (prompt?.[0] || '') +
    '|' +
    (prompt?.[1] || '') +
    '|' +
    sparks +
    '|' +
    !!follow +
    '|' +
    ready +
    '|' +
    (controller.live ? 'pad' : 'key');
  if (node._blade !== key) {
    node._blade = key;
    const tones =
      '<em class="bladeTone ' +
      (sparks > 0 ? 'full' : '') +
      '"></em><em class="bladeTone ' +
      (sparks > 1 ? 'full' : '') +
      '"></em><em class="bladeTone ' +
      (sparks > 2 ? 'full' : '') +
      '"></em>';
    const combo = prompt?.[0] || '';
    const keys = controller.live
      ? combo
          .replace('Shift', 'RT')
          .replace('F', 'LT')
          .replace('J', 'X')
          .replace('A / D', '↔')
          .replace('S', '↓')
          .replace('W', '↑')
      : combo;
    node.className = 'artCue' + (follow ? ' answer' : ready ? ' charged' : '');
    node.innerHTML =
      tones +
      (prompt ? '<kbd>' + keys + '</kbd><label>' + prompt[1] + '</label><u>' + prompt[2] + '</u>' : '');
    node.setAttribute(
      'aria-label',
      'Искры ' + sparks + ' из 3' + (prompt ? ' · ' + keys + ' ' + prompt[1] : '')
    );
  }
  if (follow) node.style.setProperty('--link', clamp((follow.until - g.s.time) / 1.54, 0, 1).toFixed(2));
}
