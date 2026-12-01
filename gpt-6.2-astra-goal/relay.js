'use strict';

// The salt yard sits on the public road. Each worker has a post, a daily circuit and cover.
const relayDesk = { x: -17.25, z: -57.6 };
const relayStart = { x: -15.8, z: -50.8 };
const relayCast = {
  weigher: {
    name: 'Веста, весовщица',
    kind: 'merchant',
    costume: 'healer',
    x: -16.6,
    z: -54.5,
    work: [
      [-16.9, -56.1],
      [-14.7, -54.8],
      [-17.7, -56.3],
    ],
    shelter: [-21.2, -59.2],
  },
  runner: {
    name: 'Федя, рассыльный',
    kind: 'merchant',
    costume: 'scribe',
    x: -8.7,
    z: -53.0,
    work: [
      [-8.2, -53.2],
      [-14.8, -53.3],
      [-18.3, -54.9],
    ],
    shelter: [-21.8, -56.9],
  },
  bailiff: {
    name: 'Ратмир, старший дозора',
    kind: 'guard',
    costume: 'vigil',
    x: -19.8,
    z: -52.3,
    work: [
      [-20.4, -52.5],
      [-16.3, -52.1],
    ],
    shelter: [-22, -54],
  },
  watch: {
    name: 'Северьян, дозорный',
    kind: 'lord',
    costume: 'keeper',
    x: -6.8,
    z: -51.9,
    work: [
      [-6.5, -52.2],
      [-10, -51.9],
    ],
    shelter: [-3.8, -54],
  },
};
const relayOutcomes = {
  ledger: [
    'Долг под подписью',
    'Ратмир признал подлог при свидетелях. За эту партию пошлину больше не собирают.',
  ],
  share: ['Доля для брода', 'Шесть монет внесены открыто. Федя понесёт соль семьям у размытого моста.'],
  fight: ['Разоружённый дозор', 'Дозор вынужден был отойти. Весовщица снова распоряжается двором.'],
};
for (const [id, c] of Object.entries(relayCast)) {
  dialogueCast[c.name] = [c.kind, 'relay-' + id];
  heldNames.add('relay-' + id);
}
function relayState(g = game) {
  return (
    g.relay ||
    (g.relay = {
      phase: 'quiet',
      tracked: false,
      staffed: false,
      proof: false,
      witness: false,
      claimed: false,
    })
  );
}
function relayPerson(id) {
  return game.actors.find((a) => a.relayId === id);
}
function openRelayCast() {
  const s = relayState();
  if (s.staffed) return;
  for (const [id, c] of Object.entries(relayCast)) {
    const a = spawnAt(c.kind, 'yard', c.x, c.z, 'relay-' + id);
    Object.assign(a, {
      relayId: id,
      homeX: a.x,
      homeZ: a.z,
      angle: id === 'runner' ? -1.8 : 0.1,
      duty: 'post',
      watchTime: 2 + actorTrait(a, 52) * 4,
      round: 0,
    });
  }
  s.staffed = true;
}
function trackRelay() {
  const s = relayState();
  s.tracked = true;
  game.markHall = game.markMarch = null;
  if (game.exploration) game.exploration.tracked = null;
  if (game.oath) game.oath.tracked = false;
  game.trackHunt = null;
}
function beginRelay() {
  openRelayCast();
  trackRelay();
  Object.assign(game, clearSpot(relayStart.x, relayStart.z, game));
  const v = relayPerson('weigher');
  game.yaw = Math.atan2(game.x - v.x, game.z - v.z);
  game.pitch = -0.03;
  game.journalTab = 'relay';
  game.frontierStart = true;
}
function relayGoal(force = false) {
  const s = game.relay;
  if (!force && !s?.tracked) return null;
  const dest = (id) => relayPerson(id) || relayCast[id];
  if (s?.outcome && s.claimed) return null;
  if (s?.outcome) return { text: 'Вернитесь к Весте за расчётом', target: dest('weigher') };
  if (s?.phase === 'parley')
    return { text: 'Дозор сдаётся · поговорите с уцелевшим', target: relaySurvivor() };
  if (s?.phase === 'alarm')
    return { text: 'Выдержите натиск дозора или уйдите из виду', target: relaySurvivor() };
  if (s?.phase === 'inquiry')
    return s.proof || s.witness || game.freight?.yards?.crossing?.paid
      ? { text: 'Потребуйте объяснения у Ратмира', target: dest('bailiff') }
      : { text: 'Осмотрите книгу под навесом или расспросите Федю', target: relayDesk };
  return { text: 'Соляной двор · поговорите с весовщицей Вестой', target: dest('weigher') };
}
function relayJournal() {
  const s = relayState(),
    goal = relayGoal(true);
  const flags = [
    s.proof && 'Круглая поддельная печать и скол на подлинной записи.',
    s.witness && 'Федя сохранил отколотый край печати.',
    s.delivered && 'Федя донёс соль на пристань у нижнего брода.',
    game.freight?.yards?.crossing?.paid &&
      'Взвешено двадцать четыре килограмма. Вес совпал с первой записью.',
  ].filter(Boolean);
  return (
    '<section class="chapter-entry"><b>Второй оттиск</b><p>На северной дороге между мельницей и дворцом стоит крытая весовая. За одну партию соли там дважды потребовали пошлину.</p>' +
    (s.outcome
      ? '<b>' + relayOutcomes[s.outcome][0] + '</b><p>' + relayOutcomes[s.outcome][1] + '</p>'
      : '') +
    flags.map((f) => '<p>◇ ' + f + '</p>').join('') +
    (goal
      ? '<p class="journal-current">' +
        goal.text +
        '</p><button class="action" id="relay-track">' +
        (s.tracked ? 'Убрать метку' : 'Отметить на компасе') +
        '</button>'
      : '<p>Расчёт получен.</p>') +
    '</section>'
  );
}
function relayOption() {
  if (!game.relay?.staffed) return null;
  const s = game.relay;
  const options = [];
  for (const a of game.actors) {
    if (!a.relayId || a.hp <= 0 || distance(a, game) > 2.52 || !visiblePath(a, game)) continue;
    if (s.phase === 'alarm') continue;
    options.push({
      a,
      relay: a.relayId,
      label:
        s.phase === 'parley' && ['watch', 'bailiff'].includes(a.relayId)
          ? 'Принять сдачу · ' + relayCast[a.relayId].name
          : 'Говорить · ' + relayCast[a.relayId].name,
    });
  }
  if (s.phase === 'inquiry' && !s.proof && distance(game, relayDesk) < 1.92)
    options.push({ a: relayDesk, relay: 'seal', label: 'Сверить восковые печати' });
  for (const option of options) option.sight = yardSight(game,option);
  return options.sort((a, b) => a.sight-b.sight || distance(game, a.a) - distance(game, b.a))[0] || null;
}
function relayLine(key, responses) {
  const [speaker, line] = relaySpeech[key];
  scene('Соляной двор', 'Второй оттиск', 0, speaker, line, responses);
}
function relayClose(label = 'Вернуться во двор') {
  return [label, () => {}];
}
function relayCanChallenge(a) {
  return (
    a.team === 'yard' &&
    !game.relay?.outcome &&
    game.relay?.phase !== 'parley' &&
    (a.relayId === 'watch' || a.relayId === 'bailiff')
  );
}
function relaySurvivor() {
  return ['bailiff', 'watch'].map(relayPerson).find((a) => a && a.hp > 0) || relayCast.bailiff;
}
function relayEnd(outcome) {
  const s = relayState();
  if (s.outcome) return;
  s.phase = 'settled';
  s.outcome = outcome;
  for (const a of game.actors.filter((a) => a.relayId)) {
    a.team = 'yard';
    a.windup = 0;
    a.mind = null;
    a.path = null;
    a.watchTime = 1.3;
    a.round = 0;
  }
  game.story.entries.push(relayOutcomes[outcome].slice());
  chapter(relayOutcomes[outcome][0], 'Соляной двор');
  checkpoint();
}
function relayConfront() {
  const s = relayState(),
    offers = [];
  if (s.proof || s.witness || game.freight?.yards?.crossing?.paid)
    offers.push([
      'Положить улику на стол и потребовать подпись',
      () => {
        relayEnd('ledger');
        relayLine('bailiff-ledger', [relayClose('Вернуться к Весте')]);
      },
    ]);
  offers.push([
    'Для кого собираешь деньги?',
    () => {
      const choices = [];
      if (game.coins >= 6)
        choices.push([
          'Внести шесть монет в книгу',
          () => {
            if (game.coins < 6 || s.outcome) return;
            game.coins -= 6;
            relayEnd('share');
            relayLine('bailiff-share', [relayClose('Вернуться к Весте')]);
          },
        ]);
      choices.push(relayClose('Я вернусь с доказательствами'));
      relayLine('bailiff-explain', choices);
    },
  ]);
  offers.push(
    [
      'Приказать дозору сложить оружие',
      () => {
        relayLine('bailiff-fight', [['Встать между дозором и весами', relayAlarm], relayClose('Отойти')]);
      },
    ],
    relayClose('Вернуться к весам'),
  );
  relayLine('bailiff-demand', offers);
}
function relayUse(id) {
  const s = relayState();
  if (id === 'seal') {
    s.proof = true;
    checkpoint();
    relayLine('weigher-proof', [relayClose('Найти Ратмира')]);
    return;
  }
  if (s.phase === 'parley' && (id === 'watch' || id === 'bailiff')) {
    relayEnd('fight');
    relayLine(relayPerson('bailiff')?.hp > 0 ? 'bailiff-yield' : 'watch-yield', [relayClose()]);
    return;
  }
  if (id === 'weigher') {
    if (s.outcome) {
      const awards = { ledger: [18, 0], share: [0, 3], fight: [8, 1] },
        [money, wrap] = awards[s.outcome];
      if (!s.claimed) {
        s.claimed = true;
        s.tracked = false;
        game.coins += money;
        game.bandages += wrap;
        checkpoint();
        notify([money && '+' + money + ' монет', wrap && 'Бинты +' + wrap].filter(Boolean).join(' · '), 3);
      }
      relayLine('weigher-' + s.outcome, [relayClose()]);
      return;
    }
    relayLine('weigher-intro', [
      [
        'Где искать второй оттиск?',
        () => {
          s.phase = 'inquiry';
          trackRelay();
          checkpoint();
          relayLine('weigher-lead', [relayClose('Осмотреть двор')]);
        },
      ],
      relayClose('Позже'),
    ]);
    return;
  }
  if (id === 'watch') {
    relayLine(s.outcome ? 'watch-settled' : 'watch-duty', [relayClose()]);
    return;
  }
  if (s.outcome) {
    if (id === 'runner' && s.outcome === 'share' && !s.delivered) relayLine('runner-home', [relayClose()]);
    else if (id === 'runner') relayLine('runner-settled', [relayClose()]);
    else
      relayLine(
        s.outcome === 'share' ? 'bailiff-share' : s.outcome === 'ledger' ? 'bailiff-ledger' : 'bailiff-yield',
        [relayClose()],
      );
    return;
  }
  if (id === 'runner') {
    s.phase = 'inquiry';
    s.witness = true;
    trackRelay();
    checkpoint();
    relayLine('runner-confide', [relayClose('Найти Ратмира')]);
    return;
  }
  if (s.phase === 'quiet') {
    s.phase = 'inquiry';
    trackRelay();
    checkpoint();
  }
  relayConfront();
}
function relayAlarm() {
  const s = relayState();
  if (s.outcome || s.phase === 'alarm') return;
  s.phase = 'alarm';
  trackRelay();
  for (const a of game.actors.filter((a) => a.relayId)) {
    a.path = null;
    a.watchTime = 0;
    if (!['watch', 'bailiff'].includes(a.relayId)) continue;
    a.team = 'hostile';
    a.pursuit = {
      x: game.x,
      z: game.z,
      ttl: 8,
      scan: 0,
      visible: false,
      look: 0,
      report: 0,
      state: 'reported',
    };
  }
  checkpoint();
}
function relaySurrender() {
  const s = relayState();
  if (s.phase !== 'alarm') return;
  const guards = game.actors.filter((a) => a.relayId === 'watch' || a.relayId === 'bailiff');
  const alive = guards.filter((a) => a.hp > 0);
  if (!alive.length) {
    relayEnd('fight');
    return;
  }
  if (alive.length === guards.length && alive.every((a) => a.hp > 21)) {
    if (alive.every((a) => a.pursuit?.state === 'patrol' && !a.pursuit.ttl && distance(game, a) > 10)) {
      s.phase = 'inquiry';
      for (const a of alive) {
        a.team = 'yard';
        a.windup = 0;
        a.mind = null;
        a.pursuit = null;
        a.duty = 'post';
      }
      checkpoint();
    }
    return;
  }
  s.phase = 'parley';
  for (const a of alive) {
    a.team = 'yard';
    a.windup = 0;
    a.mind = null;
    a.duty = 'surrender';
    a.path = null;
    a.laidDown = {
      x: a.x + 0.43 * Math.cos(a.angle),
      z: a.z - 0.43 * Math.sin(a.angle),
      angle: a.angle + 0.55,
    };
  }
  const row = relaySpeech[alive.some((a) => a.relayId === 'bailiff') ? 'bailiff-yield' : 'watch-yield'];
  speak(row[0], row[1]);
  checkpoint();
}
function relayWorldStep() {
  if (!game.relay?.staffed && distance(game, relayDesk) < 30) openRelayCast();
  if (game.relay?.phase === 'alarm') relaySurrender();
}

// Perception is sampled on different beats. The search always uses a copied position, including reports.
function relayPerception(a, dt) {
  const p =
    a.pursuit ||
    (a.pursuit = { x: a.x, z: a.z, ttl: 0, scan: 0, visible: false, look: 0, report: 0, state: 'patrol' });
  p.scan -= dt;
  p.report = Math.max(0, p.report - dt);
  p.ttl = Math.max(0, p.ttl - dt);
  const d = distance(a, game);
  if (p.scan <= 0) {
    p.scan = 0.18 + 0.1 * actorTrait(a, 71);
    const hour = ((countrySeconds(game) % COUNTRY_DAY) * 24) / COUNTRY_DAY;
    const night = hour < 5.7 || hour > 19.7;
    const seeRange = night ? 14 : 27;
    const cone = p.ttl > 0 ? 1.63 : 1.16;
    p.visible =
      d < seeRange &&
      (d < 2.5 || Math.abs(angles(faceField(a, game) - a.angle)) < cone) &&
      visiblePath(a, game);
    const moving =
      keys.has('KeyW') ||
      keys.has('KeyS') ||
      keys.has('KeyA') ||
      keys.has('KeyD') ||
      keys.has('ArrowUp') ||
      keys.has('ArrowDown');
    const loud = swing > 0.18 || (moving && (keys.has('ShiftLeft') || keys.has('ShiftRight')));
    const heard = !p.visible && ((loud && d < 9.4) || (moving && d < 3.8));
    if (p.visible || heard) {
      const newlyFound = p.state !== 'seen' && p.visible;
      p.x = game.x;
      p.z = game.z;
      p.ttl = p.visible ? 11.5 : 6.2;
      p.look = 0;
      p.state = p.visible ? 'seen' : 'heard';
      if (a.relayId && newlyFound && !p.report) {
        p.report = 7;
        const partner = relayPerson(a.relayId === 'watch' ? 'bailiff' : 'watch');
        if (partner?.hp > 0 && partner.team === 'hostile' && distance(a, partner) < 15) {
          partner.pursuit ||= { scan: 0, look: 0, report: 0, visible: false };
          const q = partner.pursuit;
          if (!q.visible) Object.assign(q, { x: p.x, z: p.z, ttl: 8, state: 'reported', look: 0 });
          if (a.relayId === 'watch' && !realmVoice.active && d < 18)
            speak(...relaySpeech['watch-call'].slice(0, 2));
        }
      }
    } else if (p.state === 'seen') {
      p.state = 'search';
      if (a.relayId === 'watch' && !realmVoice.active && d < 18)
        speak(...relaySpeech['watch-lost'].slice(0, 2));
    }
  }
  if (a.windup > 0 || p.visible) {
    fieldCombat(a, dt, game);
    return;
  }
  // A companion attacking the patrol can still draw its attention at close quarters.
  const rival = game.actors.find(
    (b) => b.hp > 0 && b.team === 'friend' && distance(a, b) < 7 && visiblePath(a, b),
  );
  if (rival) {
    fieldCombat(a, dt, rival);
    return;
  }
  const m = fieldMind(a);
  m.target = null;
  m.strafe = 0;
  m.mode = 'watch';
  m.ready = Math.max(0, m.ready - dt);
  if (p.ttl > 0) {
    const bearing = (a.relayId === 'watch' ? -1 : 1) * (p.look % 2 === 0 ? 1 : -1);
    const goal = p.look ? { x: p.x + bearing * (1.2 + 0.28 * p.look), z: p.z + 1.3 * Math.cos(p.look) } : p;
    if (distance(a, goal) > 0.9) advance(a, goal, p.look ? 1.16 : 2.25, dt);
    else {
      a.angle += dt * bearing * 1.74;
      p.turn = (p.turn || 0) + dt;
      if (p.turn > 0.9) {
        p.turn = 0;
        p.look++;
      }
    }
    a.duty = 'search';
    return;
  }
  const post = a.relayId ? relayCast[a.relayId] : { x: a.homeX ?? a.x, z: a.homeZ ?? a.z };
  if (distance(a, post) > 0.86) advance(a, post, 1.42, dt);
  else a.angle = angles(a.angle + dt * 0.33);
  a.duty = 'post';
  p.state = 'patrol';
}
const fordErrand = [
  [-10, -53.4],
  [-14.7, -50.9],
  [-32, -50.9],
  [-47.6, -50.8],
  [-50.5, -46],
  [-50.5, -30],
  [-50.5, -16],
  [-50.5, -7],
];
function deliverFordParcel(a, s, dt) {
  const returning = s.delivered;
  const i = returning ? a.fordBack : a.fordLeg || 0;
  const [x, z] = fordErrand[i];
  a.duty = returning || !i ? 'errand' : 'deliver';
  if (distance(a, { x, z }) > 0.68) {
    advance(a, { x, z }, i ? 2.39 : 1.48, dt);
    return;
  }
  a.path = null;
  if (returning) {
    if (i) a.fordBack = i - 1;
    else delete a.fordBack;
  } else if (i < fordErrand.length - 1) a.fordLeg = i + 1;
  else {
    s.delivered = true;
    a.fordLeg = 0;
    a.fordBack = fordErrand.length - 2;
    game.story.entries.push([
      'Соль у брода',
      'Федя донёс посылку на пристань. Из-за размытого моста за ней пришли с лодкой.',
    ]);
    checkpoint();
  }
}
function relayDuty(a, dt) {
  if (!a.relayId) {
    if (a.tag !== 'roamer' || a.team !== 'hostile') return false;
    a.homeX ??= a.x;
    a.homeZ ??= a.z;
    relayPerception(a, dt);
    return true;
  }
  const s = relayState(),
    c = relayCast[a.relayId];
  const carryingSalt = a.relayId === 'runner' && s.outcome === 'share' && (!s.delivered || a.fordBack != null);
  if (distance(game, relayDesk) > 62 && s.phase !== 'alarm' && !carryingSalt) return true;
  const guard = a.relayId === 'bailiff' || a.relayId === 'watch';
  if (guard && s.phase === 'alarm') {
    relayPerception(a, dt);
    return true;
  }
  if (guard && s.phase === 'parley') {
    a.duty = 'surrender';
    a.angle = faceField(a, game);
    return true;
  }
  const exposed =
    !guard &&
    (s.phase === 'alarm' ||
      game.actors.some((b) => b.team === 'hostile' && b.hp > 0 && distance(a, b) < 10 && visiblePath(a, b)));
  const hour = ((countrySeconds(game) % COUNTRY_DAY) * 24) / COUNTRY_DAY;
  let dest;
  if (exposed) {
    dest = c.shelter;
    a.duty = 'shelter';
  } else if (guard && s.outcome) {
    dest = a.relayId === 'watch' ? [-24.4, -52.4] : [-21.2, -53.3];
    a.duty = 'standdown';
  } else if (carryingSalt && hour >= 5.5 && hour <= 20.5) {
    deliverFordParcel(a, s, dt);
    return true;
  } else if (carryingSalt && (a.fordLeg > 0 || a.fordBack != null)) {
    a.duty = 'rest';
    return true;
  } else if (distance(a, game) < 2.45 && !a.walk) {
    a.angle = faceField(a, game);
    a.duty = 'listen';
    return true;
  } else if (hour < 5.5 || hour > 20.5) {
    dest = c.shelter;
    a.duty = guard ? 'nightwatch' : 'rest';
  } else {
    const round = a.round || 0;
    dest = c.work[round % c.work.length];
    a.duty = guard ? 'patrol' : a.relayId === 'weigher' ? 'ledger' : 'errand';
  }
  const to = { x: dest[0], z: dest[1] };
  if (distance(a, to) > 0.52) {
    advance(a, to, exposed ? 3.35 : guard ? 1.14 : a.relayId === 'runner' ? 1.82 : 1.02, dt);
  } else {
    a.watchTime -= dt;
    a.angle = guard
      ? (a.relayId === 'watch' ? -1.15 : 0.67) + 0.46 * Math.sin((a.round || 0) + a.watchTime * 0.4)
      : a.duty === 'ledger'
        ? faceField(a, relayDesk)
        : 0.4;
    if (!exposed && a.watchTime <= 0) {
      a.round++;
      a.watchTime = guard ? 3.1 : 2.5 + 1.35 * actorTrait(a, 53);
      a.path = null;
    }
  }
  return true;
}
function relayCostume(id) {
  const c = relayCast[id];
  const style = roleCostume(c.kind, c.costume);
  style.id = 'salt-yard-' + id;
  if (id === 'weigher') {
    style.hairColor = 0x644b42;
    style.hair = ['Buns'];
  }
  if (id === 'runner') {
    style.hairColor = 0x7f5736;
    style.hair = ['SimpleParted'];
  }
  if (id === 'watch') {
    style.helm = false;
    style.hair = ['Buzzed', 'Beard'];
    style.iron = 0x727b76;
  }
  return style;
}
function relayWorkingPose(m, a, t) {
  if (!a.relayId || a.hp <= 0 || a.windup > 0 || a.duty === 'search') return;
  const u = m.userData;
  if (!u.skeleton || !(a.duty === 'surrender' || (!a.walk && a.duty === 'ledger') || a.duty === 'shelter'))
    return;
  const tilt = (name, x, y, z) => {
    const bone = u.skeleton.getBoneByName(name);
    if (!bone) return;
    u.turnBones.push([bone, bone.quaternion.clone()]);
    bone.rotateX(x);
    bone.rotateY(y);
    bone.rotateZ(z);
  };
  if (a.duty === 'surrender') {
    tilt('spine_03', 0.09, 0, 0);
    tilt('clavicle_l', 0, 0, -0.15);
    tilt('clavicle_r', 0, 0, 0.15);
  } else if (a.duty === 'shelter') {
    tilt('spine_02', 0.19, 0, 0);
    tilt('spine_03', 0.1, -0.11, 0);
  } else {
    const f = Math.sin(t * 3.6 + a.id);
    tilt('spine_03', 0.13, -0.08, 0);
    tilt('lowerarm_r', -0.09, 0.05, 0.11 + f * 0.065);
    tilt('Head', 0.1, 0.12 * f, 0);
  }
}
