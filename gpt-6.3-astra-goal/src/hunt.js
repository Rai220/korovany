'use strict';
// "Звон в пепле" is the rider's campaign. Keep the three dungeons,
// the other factions and the optional storm bull in the same world.
function riderQuest(g) {
  return g?.role === 3 && !g.s.trial;
}
function restoreHunt(g) {
  if (!riderQuest(g)) return;
  const s = g.s;
  // A victory in older saves was the bull. Preserve that achievement and
  // make the new quest available even if all three shrines were emptied.
  s.hunt ??= { oath: false, slain: false, bull: !!s.finished };
  if (!s.byre && world.barn) dateFire(s, 65);
}
function hunterReady(g) {
  const s = g.s;
  return riderQuest(g) && s.sold > 0 && s.byre?.bell && s.hunt.oath && !s.hunt.slain;
}
function bellChallenge(g) {
  const s = g.s;
  if (s.fragments !== 7 || s.bossActive || s.race || s.contract || s.nightRide) return '';
  if (!riderQuest(g)) return s.finished ? '' : 'bull';
  if (hunterReady(g)) return 'dragon';
  if (s.hunt.slain && !s.hunt.bull) return 'bull';
  return '';
}
function ashHint(g) {
  const s = g.s;
  if (!riderQuest(g) || s.hunt.slain) return '';
  if (!s.byre?.bell)
    return 'В амбаре звенит бубенец Искры. Войдите пешком с запада и осмотрите солому у ворот.';
  if (!s.hunt.oath) return 'В меди застряла чёрная чешуйка. Покажите находку Иве в Серебролесье.';
  if (s.fragments !== 7)
    return 'Углекрыл слышит звон собственной чешуи. Соберите три ноты и обратите его чутьё против него.';
  return 'Ива ждёт у Небесной звонницы. Приведите корован и ударьте в колокол, чтобы выманить Углекрыла.';
}
function hunterTask(g) {
  const s = g.s,
    p = g.p,
    h = s.hunt;
  if (!riderQuest(g) || s.race || s.contract || s.nightRide || g.mount?.flight) return;
  const task = (name, text, where, tag = 'Звон в пепле') => ({ name, text, where, tag });
  if (s.bossActive) return g.hunt?.objective();
  if (h.slain) return;
  if (!s.sold) {
    if (g.mount) {
      if (g.mount.looted || g.mount.delivery < 0) return;
      return task(
        'Спасите корован',
        'Доведите стадо до двора и сдайте груз под аркой клавишей E.',
        pens[g.mount.delivery],
        'Налёт Углекрыла'
      );
    }
    return task(
      'Угоните корован',
      'Корован — это караван из коров. Нажмите E у любой коровы и выведите стадо из огня.',
      g.caravans.nearest((q) => !q.looted),
      'Налёт Углекрыла'
    );
  }
  if (!s.byre?.bell) {
    const near = dist(world.barn.gate, p) < 3.865 || dist(world.barn.clue, p) < 3.31;
    return task(
      'Бубенец Искры',
      g.mount
        ? 'Спешьтесь у обгоревших ворот. Ищите бубенец в соломе.'
        : near
          ? 'Пройдите между воротами и поднимите бубенец клавишей E.'
          : ashHint(g),
      near && !g.mount ? world.barn.clue : world.barn.gate,
      'След Углекрыла'
    );
  }
  if (!h.oath) {
    const iva = g.people.local(0);
    return task(
      'Травница знает ответ',
      g.mount ? 'Спешьтесь в Серебролесье и покажите бубенец Иве.' : ashHint(g),
      iva,
      'След Углекрыла'
    );
  }
  if (p.skyTarget != null && s.fragments !== 7) return;
  if (s.fragments !== 7) {
    const place = g.tales.portals.find((q) => !(s.fragments & (1 << q.theme)));
    const cue = [
      'За водопадом найдите Каплю. Она остудит драконий огонь.',
      'Пробудите Росток в каменных цветах. Корни свяжут крылья дракона.',
      'Заберите Искру у стража горна. Её звон расколет чешую Углекрыла.',
    ][place.theme];
    return task(
      place.name,
      (g.mount ? 'У входа спешьтесь. ' : '') + cue,
      place,
      'Охота на Углекрыла · ' + popcount(s.fragments) + ' / 3'
    );
  }
  if (!g.mount)
    return task(
      'Соберите корован',
      'Три ноты у нас. Нажмите Q, чтобы позвать стадо, или угоните другое. Ива ждёт на южном холме.',
      g.caravans.nearest((q) => q.owned) || g.caravans.nearest(),
      'Охота на Углекрыла'
    );
  return task(
    'Выманите дракона',
    'Приведите стадо под Небесный колокол и нажмите E. На звон явится Углекрыл.',
    chimeHill,
    'Охота на Углекрыла · 3 / 3'
  );
}
function showBell(g) {
  return riderQuest(g) && g.s.byre?.bell && !g.s.hunt.oath;
}
function ivaOath(g) {
  const ready = g.s.fragments === 7;
  const answer = window.lines.ashOath[1];
  const note = ready
    ? 'Ты уже нашла три ноты. Приведи стадо к Небесной звоннице. Ударим в колокол вместе.'
    : 'Верни колоколу три ноты. Я встречу тебя на холме. Вдвоём мы его одолеем.';
  return {
    label: 'Охота на Углекрыла',
    h: 'Ива',
    wide: true,
    body:
      '<div class="portraitTalk">' +
      castArt(0) +
      '<div><div class="label">Травница Серебролесья</div>' +
      '<h3>Чешуя в меди</h3><p>«' +
      answer +
      '»</p><p class="request">' +
      note +
      '</p>' +
      '<span class="queststate done">Дар Ивы · 2 настоя</span></div></div>' +
      '<div class="actions two">' +
      action('oath', ready ? 'К звоннице' : 'Я найду осколки', 'primary') +
      action('back', 'Позже') +
      '</div>',
  };
}
function pledge(g) {
  if (!showBell(g) || ui.screen !== 'resident' || g.people.id !== 0) return;
  const s = g.s;
  s.hunt.oath = true;
  s.hintAt = null;
  g.p.potions += 2;
  g.focus = null;
  s.tracking = null;
  ui.close();
  ui.audio.play('reward');
  g.say(s.fragments === 7 ? 'ashThird' : 'ashCall', true);
  if (!s.fragments) g.say('task', true);
  g.findPrompt();
  ui.notify('Ива присоединится к охоте · +2 настоя', 3.1);
  g.save(false);
}
const relicBoons = [
  'Капля впитала холод водопада. Огонь наносит Риззи на четверть меньше урона.',
  'Росток обвил бубенец. При звоне корни потянут крылья Углекрыла к земле.',
  'Искра вернула голос металлу. Звон трёх нот расколет чешую дракона.',
];
function relicLine(g) {
  const theme = inside.door.theme;
  if (!riderQuest(g)) return g.say('shard');
  if (theme === 2) g.say('ashForge', true);
  if (g.s.fragments === 7) g.say('ashThird', true);
  else if (theme !== 2) g.say('shard');
}
function huntJournal(g, badge) {
  const s = g.s,
    bell = s.byre?.bell;
  const done = s.hunt.slain;
  const talk = done
    ? s.hunt.bull
      ? 'Углекрыл мёртв. Искра и её корован снова ходят по тракту.'
      : 'Дракон убит. На звоннице осталось последнее испытание. Приведите корован и вызовите Бурана.'
    : ashHint(g);
  const badges = [
    badge('Корован', s.sold > 0),
    badge('Бубенец', bell),
    badge('Ива', s.hunt.oath),
    ...ruins.map((q, i) => badge(q.element, !!(s.fragments & (1 << i)))),
    badge('Углекрыл', done),
  ];
  if (done || s.hunt.bull) badges.push(badge('Буран', s.hunt.bull));
  const mark = s.bossActive
    ? 'К бою'
    : done
      ? 'К звоннице'
      : !bell
        ? 'К амбару'
        : !s.hunt.oath
          ? 'К Иве'
          : s.fragments !== 7
            ? 'К осколку'
            : 'К звоннице';
  const button = inside || (s.hunt.bull && done) ? '' : action('markAsh', mark);
  return {
    badges,
    intro: done
      ? 'На чешуе поверженного дракона остался алый отблеск. Теперь огонь причиняет вдвое меньше вреда, а одежда не загорается.'
      : 'Углекрыл сжёг южный амбар. Спасите корован, выясните, чем он привлёк дракона, и убейте Углекрыла у Небесной звонницы.',
    detail:
      '<div class="nightQuest cinderQuest"><div><b>' +
      (done ? 'Чешуя Углекрыла' : 'Звон в пепле') +
      '</b><small>' +
      talk +
      '</small></div>' +
      button +
      '</div>',
  };
}
function hunterMark(g) {
  const s = g.s;
  if (s.bossActive) return g.hunt?.n || chimeHill;
  if (!s.byre?.bell) return world.barn.gate;
  if (!s.hunt.oath) return g.people.local(0);
  if (s.fragments !== 7) return g.tales.portals.find((q) => !(s.fragments & (1 << q.theme)));
  return chimeHill;
}

// The scorched bell transfers from the barn to the rider's palm, and
// from there to a leather loop at her waist. Moving or defending always
// takes priority, without seizing the controls for a cutscene.
function bellToken(h) {
  const link = group(h.root);
  const gold = '#dfae61',
    brass = '#916033',
    ash = '#292322';
  clad(
    lathe(
      link,
      brass,
      [
        [-0.111, 0.059],
        [-0.105, 0.061],
        [-0.088, 0.047],
        [-0.048, 0.033],
        [-0.029, 0.028],
        [-0.022, 0.013],
      ],
      18
    ),
    dye.gilt
  );
  for (const [y, r] of [
    [-0.104, 0.064],
    [-0.086, 0.048],
    [-0.036, 0.034],
  ])
    clad(cyl(link, gold, 0, y, 0, r, r, 0.006, 17), dye.gilt);
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8;
    const chip = rock(link, i % 2 ? ash : gold, sin(a) * 0.039, -0.063, cos(a) * 0.039, 0.007, 0.014, 0.007);
    chip.rotation.y = a;
    clad(chip, dye.plate);
  }
  clad(rod(link, '#563820', [0, -0.021, 0], [0, 0.036, 0], 0.007), dye.hide);
  clad(rock(link, ash, 0, -0.114, 0, 0.012, 0.019, 0.012, 1), dye.plate);
  tailored(link, dye.gilt);
  link.name = 'Бубенец Искры';
  return link;
}
function liftBell(h, g, dt) {
  if (!g.inspection) return;
  const cue = g.inspection,
    p = g.p,
    t = g.s.time - cue.start;
  const actor = g.actors.get(p);
  if (
    t > 2.86 ||
    g.mount ||
    g.guard ||
    g.dodge ||
    g.sliding ||
    g.attackTime ||
    p.dance ||
    p.swimming ||
    p.wounds.arm === 1 ||
    g.duel.draw > 0.017 ||
    g.shake > 0.01 ||
    actor?.speed > 0.23 ||
    g.travelMove ||
    p.lift > 0.1
  )
    cue.end = true;
  const gain = cue.end ? 0 : smooth(0, 0.43, t);
  const v = (cue.active = mix(cue.active, gain, 1 - Math.exp(-dt * (cue.end ? 13 : 28))));
  if (cue.end && v < 0.007) {
    g.inspection = null;
    return;
  }
  if (v <= 0.009) return;
  const { torso } = RizziRig.rig;
  const lift = smooth(0.172, 1.256, t);
  const bend = v * (1 - lift);
  h.avatar.addBone('spine', torso(0.318 * bend, 0, 0));
  h.avatar.addBone('chest', torso(0.238 * bend, 0.069 * v, 0));
  h.avatar.addBone('head', torso(0.174 * v + 0.164 * bend, 0.109 * v, 0.024 * sin(3 * t) * v));
  wrist(
    h,
    'right',
    -0.194 + 0.087 * lift,
    0.579 + lift * 0.636 + 0.012 * sin(3.142 * t),
    0.332 + 0.047 * sin(PI * lift),
    v
  );
}
function carryBell(h, g) {
  const visible = riderQuest(g) && g.s.byre?.bell && !g.s.hunt.slain;
  if (!visible && !h.token) return;
  const link = (h.token ??= bellToken(h));
  link.visible = !!visible;
  if (!visible) return;
  const hips = armaturePoint(h, 'hips'),
    t = g.s.time;
  const active = g.inspection?.active || 0;
  const amount = clamp(h.motion.speed * 0.304 + (g.mount ? g.mount.trot * 0.57 : 0), 0.11, 1);
  const to = armaturePoint(h, 'rightHand');
  to.y -= 0.021;
  to.z += 0.029;
  link.position
    .copy(hips)
    .add(vec(-0.131, -0.031, 0.151))
    .lerp(to, active);
  link.rotation.set(
    0.169 * amount * cos(h.motion.phase * 2) - 0.137,
    0.53 * sin(t * 1.421),
    -0.11 + 0.231 * amount * sin(t * 3.431)
  );
  link.scale.setScalar(0.682 + 0.392 * active);
}

// Independent practice encounter, selected from the same menu as the
// duels. It never replaces the manual slot, last journey or autosave.
function practiceState() {
  const s = newCampaign(3);
  Object.assign(s, {
    practice: true,
    fragments: 7,
    sold: 1,
    nextEvent: 1e6,
    raid: 0,
    hunt: { slain: false, oath: true, bull: false },
  });
  Object.assign(s.hero, { health: 146, maxHp: 146, potions: 6, power: 6 });
  Object.assign(s.weather, { hour: 15.884, season: 1, cloud: 0.128, wind: 0.71, left: 600 });
  dateFire(s, 83);
  s.byre.bell = true;
  s.perks.ram = true;
  return s;
}
function startPractice(g) {
  const h = g.s.herds[0],
    p = g.p;
  g.tales.nestTimer = 1e6;
  g.caravans.hijack(h, h);
  ui.audio.stopSpeech();
  g.seatChange = null;
  Object.assign(h, { x: 0.338, z: 72.448, yaw: 0, heading: 0, lift: 0, vy: 0, speed: 0 });
  lineUp(h, true);
  h.seatY = seatHeight(h, g.s.time);
  Object.assign(p, { x: h.x, z: h.z, yaw: h.yaw, lift: 0, vy: 0 });
  g.s.yaw = 0;
  g.s.pitch = 0.079;
  g.place();
  g.placeHerds();
  g.updateCamera(0);
  world.update(p, g.s.time);
  g.findPrompt();
  $('toast').classList.remove('show');
  g.tales.startBattle();
}
function practicePanel(g, id) {
  const paused = id === 'pause',
    victory = id === 'victory',
    n = g.hunt.n;
  const title = paused ? 'Углекрыл' : victory ? 'Углекрыл повержен' : 'Охота прервана';
  const detail =
    id === 'withdraw'
      ? 'Углекрыл вернулся к звоннице. В следующем бою оставайтесь поблизости.'
      : paused
        ? 'Ударьте в бубенец на вдохе, когда вспыхнет пасть. Тройной звон свяжет крылья. На земле атакуйте мечом или корованом.'
        : 'Время боя ' +
          clockTrial(n.age) +
          ' · Звон ' +
          n.rings +
          ' · Тараны ' +
          n.rams +
          ' · Сбит с неба ' +
          n.grounds;
  const keys = paused
    ? '<p>' +
      hotkey('Z') +
      ' Звон　' +
      hotkey('X') +
      ' Таран или перекат　' +
      hotkey('T') +
      ' Навести стадо　' +
      hotkey('E') +
      ' Спешиться　' +
      hotkey('H') +
      ' Настой</p>'
    : '';
  const options = paused ? action('back', 'Продолжить', 'primary') : '';
  return {
    h: title,
    label: 'Тренировка у звонницы',
    closable: paused,
    body:
      '<p>' +
      detail +
      '</p>' +
      keys +
      '<p class="trialNote">Тренировка не изменяет сохранения похода.</p><div class="actions">' +
      options +
      (paused ? action('graphics', 'Графика · ' + modeTitles[budget.preset]) : '') +
      action('rehearse', paused ? 'Начать заново' : 'Ещё раз', paused ? 'secondary' : 'primary') +
      action('opponents', 'Все поединки') +
      action('menu', 'В меню') +
      '</div>',
  };
}
