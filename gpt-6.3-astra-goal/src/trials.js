'use strict';
// These bouts have a private roster and a separate clock. The only
// persistent data are three best times under a separate storage key.
const challengers = [
  {
    title: 'Кайр Пепельный',
    place: 'Стена дозора',
    model: 'ash',
    f: 2,
    style: 1,
    hp: 474,
    balance: 111,
    x: 23,
    z: 73,
    y: 26.2,
    yaw: PI + 0.39,
    season: 0,
    hour: 16.038,
    hint: 'Закрывается щитом и отвечает выпадом. Разбейте защиту сильным ударом.',
  },
  {
    title: 'Ильва Двуликая',
    place: 'Грохочущий брод',
    model: 'dusk',
    f: 0,
    style: 3,
    hp: 607,
    balance: 129,
    x: -17,
    z: -2,
    y: 6.48,
    yaw: PI + 0.457,
    season: 1,
    hour: 7.637,
    hint: 'Меняет ритм, делает ложный шаг. Дождитесь вспышки и парируйте.',
  },
  {
    title: 'Маршал Астор',
    place: 'Грозовой рубеж',
    model: 'lord',
    f: 1,
    style: 2,
    hp: 794,
    balance: 164,
    x: 78,
    z: 48,
    y: 27.63,
    yaw: PI + 0.88,
    season: 3,
    hour: 15.86,
    hint: 'Мощные удары вызывают волну. На красную вспышку делайте перекат и бейте в ответ.',
  },
];
function bestTime(index, seconds = 0) {
  try {
    const key = SAVE_KEY + '.trial.' + index;
    const old = Number(localStorage.getItem(key));
    if (seconds > 0 && (!(old > 0) || seconds < old)) {
      localStorage.setItem(key, String(seconds));
      return seconds;
    }
    return old > 0 && Number.isFinite(old) ? old : null;
  } catch {
    return null;
  }
}
function clockTrial(t) {
  const digit = (n) => String(floor(n)).padStart(2, '0');
  return digit(t / 60) + ':' + digit(t % 60) + '.' + floor((t % 1) * 10);
}
function trialMenu() {
  const items = challengers.map((c, i) => {
    const score = bestTime(i);
    return `<button class="opponent" data-action="bout-${i}">
      <span class="portrait"><img src="assets/arena/${c.model}.webp" alt=""/><span>${['I', 'II', 'III'][i]}　${c.place}</span></span>
      <strong>${c.title}</strong><small>${c.hint}</small>
      <b>${score ? 'Лучшее время　' + clockTrial(score) : ['Страж', 'Мастер', 'Чемпион'][i]}  ❯</b></button>`;
  });
  return `<div class="contenders">${items.join('')}</div>
    <button class="rehearse" data-action="rehearse">
     <span><strong>Углекрыл</strong><small>Небесная звонница · верхом и пешком</small></span>
     <b>Тренировка　❯</b>
    </button>
    <div class="trialTips">
    <span>${hotkey('J')} Удар　${hotkey('Shift + J')} Сильный</span>
    <span class="amber">${hotkey('F')} Парирование</span>
    <span class="red">${hotkey('X')} Перекат</span>
    <span>${hotkey('E')} Завершение</span>
    </div>
    <p class="trialNote">Бейте в ответ после точной защиты. Заполните золотую шкалу, подойдите и нажмите E. На дуэль даётся один настой, на охоту шесть. Сохранения похода не меняются.</p>`;
}
function trialState(i) {
  const c = challengers[i],
    s = newCampaign(3);
  s.trial = { index: i };
  s.errands = [0, 0, 0, 0];
  s.calves = [];
  s.herds = [];
  s.courier = -1;
  s.yaw = c.yaw;
  s.pitch = 0.091;
  Object.assign(s.hero, {
    x: c.x - 3.137 * sin(c.yaw),
    z: c.z - 3.137 * cos(c.yaw),
    yaw: c.yaw,
    range: false,
    potions: 1,
    gold: 0,
    resonance: 19,
  });
  const cycle = skies[c.season];
  Object.assign(s.weather, {
    season: c.season,
    hour: c.hour,
    rain: cycle.rain,
    cloud: cycle.cloud,
    wind: cycle.wind,
    wet: cycle.rain,
    left: 1e6,
    thunder: 5.387,
  });
  return s;
}
class Trial {
  constructor(g, i) {
    this.index = i;
    this.stage = challengers[i];
    const c = this.stage;
    this.elapsed = 0;
    this.done = false;
    this.outro = 0;
    const n = g.spawn(
      { x: c.x + 3.487 * sin(c.yaw), z: c.z + 3.487 * cos(c.yaw), challenger: c },
      c.f,
      'challenger',
      -1,
      true
    );
    n.hp = n.maxHp = c.hp;
    n.yaw = c.yaw + PI;
    n.awake = true;
    n.cool = 1.643;
    n.round = i === 0 ? 3 : i;
    this.rival = g.lockedEnemy = g.duel.focus = n;
    this.spawn = { ...n };
    g.duel.label(c.place, 'strong', 1.647);
    this.waves = [];
    this.salute = 1.16;
  }
  // A rematch reuses the loaded yard and both skeletons. No terrain
  // rebuild, texture uploads or campaign object can enter this path.
  again(g) {
    const state = trialState(this.index),
      n = this.rival,
      p = g.p,
      a = g.actors.get(n);
    const reset = (object, fresh) => {
      for (const k of Object.keys(object)) if (!(k in fresh)) delete object[k];
      Object.assign(object, fresh);
    };
    ui.release();
    ui.audio.stopSpeech();
    for (const w of this.waves) returnTrail(w.m);
    for (const m of g.trails) returnTrail(m.m);
    for (const spark of g.fx) spark.m.removeFromParent();
    for (const s of g.shots) s.obj.removeFromParent();
    g.trails.length = g.fx.length = g.shots.length = this.waves.length = 0;
    world.tracks.rings.length = world.tracks.dust.length = world.tracks.marks.length = 0;
    reset(n, this.spawn);
    reset(p, state.hero);
    reset(g.s, { ...state, entities: [n], hero: p, next: n.id + 1, combatRevision: 1 });
    this.elapsed = this.outro = 0;
    this.done = false;
    this.victory = this.personalBest = null;
    this.salute = 1.16;
    g.duel.clear();
    g.duel = new Duel(g, g.duel.fx);
    g.target = g.focus = g.moveAngle = null;
    g.attackTime =
      g.cool =
      g.slow =
      g.dodge =
      g.sliding =
      g.immune =
      g.shake =
      g.hitPause =
      g.combo =
      g.combatPose =
      g.flurryEnd =
        0;
    g.crouching = g.guard = g.didHit = g.exhausted = false;
    g.aiming = false;
    g.lockedEnemy = g.duel.focus = n;
    a.step = a.anim = a.hurt = a.speed = a.winced = a.rivalReady = a.brokenPose = a.blockPose = 0;
    g.actors.get(p).speed = 0;
    resetHero(p);
    g.duel.label(this.stage.place, 'strong', 1.647);
    $('tags').replaceChildren();
    ui.markers = [];
    $('toast').classList.remove('show');
    $('hurt').style.opacity = 0;
    g.place(0);
    g.updateCamera();
    world.update(p, 0);
    g.findPrompt();
    ui.close();
    ui.audio.play('order');
    lastTime = performance.now();
  }
  watch(g, dt) {
    if (this.done) {
      this.outro -= dt;
      if (this.outro <= 0) ui.open('verdict');
    } else this.elapsed += dt;
  }
  score(g) {
    if (this.done || (g.p.health > 0 && this.rival.hp > 0)) return;
    this.done = true;
    this.victory = this.rival.hp <= 0 && g.p.health > 0;
    this.outro = this.victory ? 1.476 : 1.037;
    g.immune = 5;
    if (this.victory) {
      g.duel.label('Победа', 'finish', 1.29);
      this.personalBest = bestTime(this.index, this.elapsed);
      ui.audio.play('reward');
    } else {
      g.duel.cancel();
      g.duel.stagger = 2;
      g.duel.label('Поражение', 'danger', 1.363);
      ui.audio.play('bump');
    }
    ui.keys = {};
    ui.axis = { x: 0, y: 0 };
  }
  special(g, n) {
    if (this.index !== 2 || this.done || n !== this.rival) return;
    const x = n.x + 0.857 * sin(n.aimAngle),
      z = n.z + 0.857 * cos(n.aimAngle);
    for (const k of [-1, 1]) {
      const m = ringMesh(0.51, 0.037, TAU, k > 0 ? '#ce6824' : '#f6d18d', 0.82);
      m.position.set(x, surface(x, z) + 0.073 + 0.092 * (k > 0), z);
      this.waves.push({ m, x, z, time: 0, edge: k > 0, hit: false });
    }
    g.shake = 0.127;
    g.duel.chord('crash');
  }
  update(g, dt) {
    const n = this.rival;
    if (
      !this.done &&
      !n.second &&
      n.hp > 0 &&
      n.hp <= n.maxHp * 0.565 &&
      !(n.open > 0 || g.duel.action?.finish || n.delay > 0)
    ) {
      n.second = true;
      n.escape = 0.438;
      n.cover = 0.664;
      n.cool = 0.711;
      n.line = null;
      n.rebound = n.stun = 0;
      n.orbit = 0.642;
      g.duel.label(['Стальная стена', 'Танец двух клинков', 'Зов грозы'][this.index], 'strong', 1.353);
      g.duel.chord('execute');
      g.duel.feedback(n, 'break');
      if (this.index === 2) {
        g.s.weather.flash = 0.787;
        ui.audio.play('thunder');
      }
    }
    for (let j = this.waves.length - 1; j >= 0; j--) {
      const w = this.waves[j];
      w.time += dt;
      const radius = 0.51 + w.time * 6.083;
      w.m.scale.setScalar(radius / 0.51);
      w.m.material.opacity = 0.776 * smooth(0.939, 0.334, w.time);
      if (!this.done && w.edge && !w.hit && abs(dist(w, g.p) - radius) < 0.23) {
        w.hit = true;
        if (g.p.lift < 0.231) g.damage(g.p, 16, false, this.rival, 'red');
      }
      if (w.time >= 0.939) {
        returnTrail(w.m);
        this.waves.splice(j, 1);
      }
    }
  }
  panel(g, over) {
    const d = g.duel,
      e = d.events,
      c = this.stage;
    const label = c.place + ' · ' + clockTrial(this.elapsed);
    const title = over ? (this.victory ? 'Победа' : 'Поражение') : c.title;
    const record = this.personalBest;
    const stats = [
      ['Серия', d.bestStreak],
      ['Парирования', e.parries],
      ['Уклонения', e.evades],
      ['Ответы', e.ripostes],
      ['Пробои', e.broken],
      ['Завершения', e.finish],
    ];
    const top = over
      ? this.victory
        ? c.title + ' уступает круг' + (record ? ' · Рекорд ' + clockTrial(record) : '')
        : c.hint
      : 'Поединок приостановлен';
    const next = over && this.victory && this.index < 2;
    const primary = next
      ? action('bout-' + (this.index + 1), 'Следующий поединок', 'primary')
      : over
        ? action('bout-' + this.index, 'Реванш', 'primary')
        : action('back', 'Продолжить', 'primary');
    const statsHtml = stats.map(([name, val]) => ' <div><b>' + val + '</b>' + name + '</div>').join('');
    const retry = !over || next ? action('bout-' + this.index, 'Начать заново') : '';
    const pause = !over
      ? action('help', 'Управление') +
        action('photo', 'Фоторежим') +
        action('sound', ui.audio.on ? 'Выключить звук' : 'Включить звук') +
        action(
          'quality',
          lowDetail ? 'Графика · Скорость' : budget.automatic ? 'Графика · Авто' : 'Графика · Полная'
        )
      : '';
    return {
      h: title,
      label,
      closable: !over,
      body: `<p class="scoreline">${top}</p><div class="resultGrid">${statsHtml}</div><div class="actions">${primary}${retry}${pause}${action('opponents', 'Выбрать соперника')}${action('menu', 'В главное меню')}</div>`,
    };
  }
}
