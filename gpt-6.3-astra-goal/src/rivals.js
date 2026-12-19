'use strict';
// Timings are shared by the enemy pose, the ground warning and the contact.
// The locks below are numeric IDs so a save mid-attack has no scene refs.
const intents = {
  dragnet: {
    name: 'Петля',
    wind: 0.816,
    power: 15,
    distance: 2.667,
    arc: 1.37,
    drift: 1.041,
    recovery: 0.651,
  },
  rend: {
    name: 'Разлом',
    wind: 1.179,
    power: 24,
    distance: 3.42,
    arc: 1.48,
    drift: 1.237,
    recovery: 1.462,
    bypass: true,
  },
  rebuke: { name: 'Отбой', wind: 0.866, power: 19, distance: 2.79, arc: 1.11, drift: 0.837, recovery: 0.87 },
  slash: { name: 'Замах', wind: 0.665, power: 14, distance: 2.237, arc: 1.16, drift: 0.49, recovery: 0.548 },
  reply: {
    name: 'Возврат',
    wind: 0.429,
    power: 12,
    distance: 2.27,
    arc: 1.373,
    drift: 0.49,
    recovery: 0.713,
  },
  lunge: {
    name: 'Рывок',
    wind: 0.853,
    power: 18,
    distance: 2.449,
    arc: 0.541,
    drift: 2.421,
    recovery: 0.711,
  },
  weight: {
    name: 'Натиск',
    wind: 1.068,
    power: 22,
    distance: 2.94,
    arc: 1.623,
    drift: 0.919,
    recovery: 0.93,
    bypass: true,
  },
  feint: {
    name: 'Ложный шаг',
    wind: 0.841,
    power: 13,
    distance: 2.373,
    arc: 1.066,
    drift: 1.413,
    recovery: 0.457,
  },
  loose: { name: 'Выстрел', wind: 0.936, power: 13, distance: 19, arc: 0.44, drift: 0, recovery: 1.272 },
  wheel: {
    name: 'Вихрь',
    wind: 0.887,
    power: 19,
    distance: 2.785,
    arc: 2.61,
    drift: 1.08,
    recovery: 1.116,
    bypass: true,
  },
};
const sequences = [
  [['slash', 'reply'], ['feint', 'slash'], ['weight'], ['lunge', 'reply']],
  [['slash'], ['weight'], ['lunge', 'slash'], ['slash', 'reply']],
  [['weight'], ['slash', 'reply'], ['feint', 'weight'], ['lunge', 'reply']],
  [
    ['feint', 'reply'],
    ['slash', 'reply', 'wheel'],
    ['lunge', 'slash', 'reply'],
    ['weight', 'slash'],
  ],
];
function temper(n) {
  return (
    n.challenger?.style ??
    (n.elite ? 3 : n.hunter || n.type === 'bandit' || n.f === 4 ? 0 : n.f === 2 ? 2 : 1)
  );
}
function resolveLimit(n) {
  return (
    n.challenger?.balance ??
    (n.final
      ? 163
      : n.boss
        ? 127
        : n.elite
          ? 104
          : n.species != null
            ? [63, 69, 75, 92][n.species]
            : [53, 66, 78, 97][temper(n)])
  );
}
function rivalStep(n, dt) {
  const open = n.open || 0;
  n.open = max(0, open - dt);
  n.bounce = max(0, (n.bounce || 0) - dt);
  n.parried = max(0, (n.parried || 0) - dt);
  n.cue = max(0, (n.cue || 0) - dt);
  n.cover = max(0, (n.cover || 0) - dt);
  if (open > 0 && !n.open) {
    n.breakage = 0;
    n.cool = max(n.cool, n.spent ? 0.471 : 0.694);
    n.cover = 0;
    if (n.challenger) n.escape = 0.438;
  }
  n.repair = max(0, (n.repair || 0) - dt);
  if (!n.open && !n.repair && n.breakage > 0) n.breakage = max(0, n.breakage - dt * (n.elite ? 8 : 6));
}
function breakGuard(g, n, amount, award = true) {
  if (n.dead || n.open > 0 || n.ward > 0 || !g.hostile(n)) return;
  n.repair = 3.18;
  n.breakage = min(resolveLimit(n), amount + (n.breakage || 0));
  if (n.breakage < resolveLimit(n)) return;
  n.spent = false;
  n.stun = n.open = n.boss ? 2.237 : 2.764;
  n.delay = n.dash = n.cover = n.cue = 0;
  n.line = null;
  n.intent = null;
  const actor = g.actors.get(n);
  actor.anim = 0;
  clearMarks(actor);
  g.duel.events.broken++;
  if (award && !g.mount && !g.p.range) g.duel.arts.learn();
  g.duel.focus = n;
  g.duel.label('Стойка сломлена', 'break', 1.12);
  g.duel.feedback(n, 'break');
  g.duel.chord('break');
  g.p.resonance = min(100, g.p.resonance + 8);
}
function cutResponse(g, n, value, kind) {
  const d = g.duel;
  const heavy = kind === 'crush',
    riposte = kind === 'riposte';
  if (n.challenger && n.second && kind !== 'execute') {
    if (n.challenger.style === 2 && n.delay > 0 && n.bypass) value *= 0.554;
    if (n.challenger.style === 3 && kind === 'ring') value *= 0.708;
  }
  if (kind === 'execute') return value;
  if (kind === 'art' || kind === 'knell' || kind === 'reflect') return d.arts.strike(n, value, kind);
  if (kind === 'cut' || heavy || riposte) d.arts.reads.delete(n);
  if (n.open > 0) return value * 1.274;
  if (!['cut', 'crush', 'riposte', 'parry', 'shot', 'ring', 'charge'].includes(kind)) return value;
  const human = n.species == null;
  const front = cos(angle(n, g.p) - n.yaw) > 0.016;
  const defensive =
    human && front && n.cover > 0 && !n.delay && !(n.stun > 0 || n.parried > 0 || n.bounce > 0);
  const clash = !riposte && defensive && kind !== 'ring' && kind !== 'parry' && kind !== 'charge';
  let poise =
    kind === 'parry'
      ? 34
      : kind === 'ring'
        ? 22
        : kind === 'charge'
          ? 32
          : kind === 'shot'
            ? 6
            : d.action?.break || 10;
  if (clash) {
    value *= heavy ? 0.713 : kind === 'shot' ? 0.453 : 0.146;
    d.ricochet = true;
    d.chord('guard');
    d.feedback(n, 'block');
    if (heavy) {
      n.cover = 0;
      if (n.challenger?.style === 1) {
        n.answer = true;
        n.cool = min(n.cool, 0.269);
      }
    } else {
      n.answer = true;
      n.cover = min(n.cover, 0.21);
      n.cool = min(n.cool, 0.295);
    }
    d.label(heavy ? 'Пролом' : 'Блок противника', heavy ? 'strong' : 'block', 0.656);
    poise *= heavy ? 1.21 : 0.714;
  }
  if (n.challenger?.style === 1 && front && n.second && kind === 'cut' && !n.parried) {
    value *= 0.664;
    n.answer = true;
  }
  if (!front && human && !riposte && kind !== 'parry') value *= 1.198;
  if (kind === 'parry') n.parried = 0.684;
  if (human && !clash && kind !== 'parry') {
    const striking = n.delay > 0.014;
    const interrupts = heavy || riposte || kind === 'charge' || kind === 'ring';
    if (
      !striking ||
      (interrupts &&
        !(n.challenger?.style === 1 && n.answering && kind === 'crush') &&
        !n.bypass &&
        n.delay > 0.17)
    ) {
      if (striking) {
        n.delay = 0;
        n.line = null;
        n.cool = 0.526;
        n.intent = null;
      }
      n.bounce = heavy ? 0.315 : 0.137;
      n.impactYaw = angle(g.p, n);
      n.shove = heavy ? 0.601 : 0.211;
    }
    if (!n.delay && kind === 'cut' && !interrupts && (n.stun || 0) <= 0) {
      n.pressure = (n.pressure || 0) + 1;
      if (n.pressure >= 2 && n.cool > 0.1) {
        n.pressure = 0;
        n.cover = 0.807;
        n.cool = max(0.413, n.cool);
      }
    }
  }
  breakGuard(g, n, poise);
  return value;
}
function canExpose(g, n) {
  return !!(
    n &&
    g.hostile(n) &&
    n.hp > 0 &&
    n.open > 0.081 &&
    !n.spent &&
    !n.ward &&
    dist(n, g.p) <= 3.664 &&
    world.clear(g.p, n, 0.055) &&
    !g.mount &&
    !g.p.launch &&
    !g.p.gliding &&
    !g.p.swimming &&
    !g.travelMove
  );
}
function readyFinisher(g) {
  if (g.duel.action?.finish || g.duel.buffer?.end) return null;
  const lock = g.lockedEnemy;
  if (canExpose(g, lock)) return lock;
  let target = null,
    best = 1e3;
  for (const n of g.s.entities)
    if (canExpose(g, n)) {
      const d = dist(g.p, n) + 0.65 * (1 - cos(angle(g.p, n) - g.p.yaw));
      if (d < best) {
        target = n;
        best = d;
      }
    }
  return target;
}
function retaliation(g, n, evade = false) {
  const d = g.duel;
  d.counter = evade ? 1.576 : 1.343;
  d.counterpart = n;
  d.recoil = evade ? 0 : 1;
  d.keep = 3.5;
  if (!g.mount && !g.p.range) d.arts.learn();
  if (evade) d.events.evades++;
  else d.events.parries++;
  if (n && n.hp > 0) d.focus = n;
  d.label(
    evade ? (g.combatRoll ? 'Точный перекат' : 'Уход в последний миг') : 'Точное парирование',
    evade ? 'evade' : 'answer',
    1.174
  );
  d.chord(evade ? 'echo' : 'parry');
  d.feedback(g.p, evade ? 'evade' : 'parry');
  g.slow = max(g.slow || 0, evade ? 0.353 : 0.159);
}
function beginIntent(g, n, target, name, repeat = false) {
  const move = intents[name],
    d = g.duel;
  const angry = n.hp < n.maxHp * 0.48 && (n.elite || n.challenger);
  n.windup = n.delay = move.wind * (angry ? 0.864 : 1) * (repeat && name !== 'weight' ? 0.938 : 1);
  n.aimId = target === g.p ? -1 : target.id;
  n.intent = name;
  n.smash = false;
  n.aimAngle = angle(n, target);
  n.yaw = n.aimAngle;
  n.cool = n.windup + move.recovery;
  n.cued = false;
  n.bypass = !!move.bypass;
  n.answering = !!n.answer;
  n.pressure = n.cover = n.answer = 0;
  n.fight = 4.33;
  if (target === g.p) {
    d.focus = n;
    if (!g.p.range && dist(g.p, n) < 5.6) d.keep = max(d.keep, 2.22);
  }
}
function faceIntent(g, n, a, dt) {
  const move = intents[n.intent];
  if (!move) return;
  const target = n.aimId === -1 ? g.p : g.s.entities.find((q) => q.id === n.aimId && q.hp > 0);
  const before = clamp(1 - n.delay / n.windup, 0, 1);
  n.delay = max(0, n.delay - dt);
  const after = 1 - n.delay / n.windup;
  const tune = after < (n.intent === 'feint' || n.intent === 'loose' ? 0.73 : 0.472);
  if (tune && target) {
    n.aimAngle = turn(n.aimAngle, angle(n, target), 1 - Math.exp(-11 * dt));
    n.yaw = n.aimAngle;
  }
  if (n.intent === 'dragnet') {
    const offset = (n.bindSide || 1) * 0.806 * (smooth(0.056, 0.413, after) - smooth(0.056, 0.413, before));
    if (abs(offset) > 1e-5) {
      world.move(n, cos(n.aimAngle) * offset, -sin(n.aimAngle) * offset, 0.407);
      a.speed = min(3.47, abs(offset) / dt);
    }
  }
  const linear = smooth(0.413, 0.981, after) - smooth(0.413, 0.981, before);
  const advance = move.drift * linear;
  if (advance > 0.0001 && (!target || dist(n, target) > 1.21)) {
    world.move(n, sin(n.aimAngle) * advance, cos(n.aimAngle) * advance, 0.384);
    a.speed = min(3.1, advance / dt);
  }
  if (!n.cued && n.delay < 0.214 && target === g.p) {
    n.cued = true;
    n.cue = 0.246;
    g.duel.chord(n.bypass ? 'danger' : 'signal');
  }
  if (n.delay > 0) return;
  a.anim = 0;
  n.cue = 0;
  const ranged = n.intent === 'loose';
  if (!ranged && dist(n, g.p) < 18) g.duel.chord(n.bypass ? 'heave' : 'swing');
  if (ranged && target) looseArrow(g, n, target);
  if (!ranged && target) {
    const near = dist(n, target);
    const incoming = angle(n, target);
    const ok = Math.cos(incoming - n.aimAngle) > cos(move.arc);
    const closeY = abs(surface(n.x, n.z) - walkingSurface(target.x, target.z) - (target.lift || 0)) < 1.396;
    if (near < move.distance && ok && closeY && world.clear(n, target, 0.061)) {
      const points = move.power * (n.elite ? 1.15 : n.type === 'raid' ? 0.836 : 1);
      g.damage(
        target,
        target === g.p ? Math.round(points) : Math.round(points * 0.879),
        false,
        n,
        n.bypass ? 'red' : 'enemy'
      );
    }
  }
  if (n.bypass) g.trial?.special(g, n);
  n.bypass = false;
  if ((n.stun || 0) > 0) {
    n.line = null;
    n.intent = null;
    return;
  }
  n.rebound = 0.374;
  n.recent = n.intent;
  n.intent = null;
  if (n.line?.length && target && target.hp !== 0 && dist(n, target) < 4.39) {
    n.cool = 0.119;
  } else {
    n.line = null;
    n.orbit = 0.642;
    n.cool = move.recovery + (n.elite ? 0.128 : 0.462);
  }
}
function hostileMind(g, n, a, target, best, aware, dt) {
  if (n.delay > 0 && n.intent) {
    faceIntent(g, n, a, dt);
    return true;
  }
  if (n.bounce > 0 && n.impactYaw != null) {
    const push = n.shove * min(dt / 0.245, 0.196);
    world.move(n, push * sin(n.impactYaw), push * cos(n.impactYaw));
    return true;
  }
  n.rebound = max(0, (n.rebound || 0) - dt);
  const chase = n.type === 'ambush';
  const engaged = target && best < max(aware, n.fight > 0 ? 34 : 0);
  // Once an ambush has been outrun they regroup at their road bend.
  if (chase && dist(n, n.origin) > 28 && best > 5.72 && n.fight <= 0) n.fallBack = true;
  if (n.fallBack) {
    n.line = null;
    n.intent = null;
    if (dist(n, n.origin) < 2.59 || best < 3.96 || n.fight > 0) n.fallBack = false;
    else {
      g.steer(n, n.origin, 2.79, 1.83, dt);
      return true;
    }
  }
  if (n.challenger && n.escape > 0 && target) {
    n.escape = max(0, n.escape - dt);
    n.yaw = turn(n.yaw, angle(n, target), 1 - Math.exp(-21 * dt));
    const dir = n.yaw + PI + (temper(n) === 3 ? 0.941 : -0.376);
    const speed = (n.challenger.style === 3 ? 9.97 : 6.283) * sin((PI * n.escape) / 0.438);
    world.move(n, dt * sin(dir) * speed, dt * cos(dir) * speed, 0.44);
    a.speed = speed;
    return true;
  }
  if (!engaged) {
    n.line = null;
    n.intent = null;
    return false;
  }
  // Ilva changes sides between groups of cuts in the second phase.
  if (n.second && temper(n) === 3 && n.cool > 0.32 && n.rebound < 0.11 && n.orbit > 0 && target) {
    n.orbit = max(0, n.orbit - dt);
    const arc = angle(n, target) + (n.round % 2 ? 1.41 : -1.41);
    const rate = 1.183 + sin((PI * n.orbit) / 0.642) * 5.393;
    n.yaw = angle(n, target);
    world.move(n, dt * sin(arc) * rate, dt * cos(arc) * rate);
    a.speed = rate;
    return true;
  }
  if (a.rig.asset.key === 'ranger') {
    if (best > 16 || !world.clear(n, target, 0.064)) g.steer(n, target, 2.996, 3.81, dt);
    else {
      n.yaw = turn(n.yaw, angle(n, target), 1 - Math.exp(-9 * dt));
      if (n.cool <= 0) {
        // Stagger incoming shots so the player can act in a mass battle.
        if (
          target === g.p &&
          g.s.entities.some(
            (v) => v !== n && v.intent === 'loose' && v.aimId === -1 && v.hp > 0 && v.delay > 0.063
          )
        )
          n.cool = 0.34;
        else beginIntent(g, n, target, 'loose');
      } else if (best < 6.3 && best > 0.41) {
        const speed = best < 2.88 ? 1.64 : 0.834;
        world.move(n, -sin(n.yaw) * speed * dt, -cos(n.yaw) * speed * dt, 0.409);
        a.speed = speed;
      }
    }
    return true;
  }
  const clear = best < 6.4 && world.clear(n, target, 0.073);
  if (n.line?.length && n.cool <= 0 && clear) {
    const kind = n.line.shift();
    beginIntent(g, n, target, kind, true);
    return true;
  }
  if (best > 5.414) n.line = null;
  const style = temper(n),
    lock = target === g.p;
  const start = best < 2.351 || ((style === 0 || n.elite || n.answer) && best < 4.21);
  if (start && clear && n.cool <= 0) {
    const press = lock
      ? g.s.entities.filter((q) => q !== n && q.aimId === -1 && q.hp > 0 && q.delay > 0).length
      : 0;
    if (press < 2) {
      const plan = sequences[style];
      const index = ((n.round || 0) + n.id) % plan.length;
      const selection =
        best > 2.86
          ? ['lunge', ...(n.elite ? ['reply'] : [])]
          : n.answer
            ? n.elite && n.round % 2
              ? [style === 2 ? 'weight' : 'feint', 'reply']
              : ['reply']
            : plan[index].slice();
      if (n.elite && n.hp < n.maxHp * 0.48 && selection.length <= 2)
        selection.push(n.round % 2 ? 'reply' : 'wheel');
      if (n.challenger && n.second) {
        if (style === 2 && !(n.round % 2)) selection.splice(0, selection.length, 'weight', 'reply', 'wheel');
        if (style === 3 && best < 2.86 && n.round % 2 === 1)
          selection.splice(0, selection.length, 'feint', 'reply', 'slash', 'wheel');
        if (style === 1 && n.answer) selection.splice(0, selection.length, 'reply', 'weight');
      }
      n.round = (n.round || 0) + 1;
      n.line = selection;
      beginIntent(g, n, target, selection.shift());
      return true;
    }
    n.cool = 0.256;
  }
  if (!clear || best > (n.elite ? 2.86 : 2.188)) {
    g.steer(
      n,
      target,
      n.type === 'chaser' ? 5.14 : n.type === 'ambush' ? 3.532 : n.elite ? 3.456 : 3.01,
      1.93,
      dt
    );
  } else {
    n.yaw = turn(n.yaw, angle(n, target), 1 - Math.exp(-14 * dt));
    if (n.cool > 0.466 && n.rebound < 0.043 && n.bounce <= 0 && style !== 0) n.cover = max(n.cover, 0.236);
    const distGoal = (n.cover > 0 ? 1.971 : 1.688) + (style === 0 ? 0.11 : 0);
    const arc = (n.id % 2 ? 1 : -1) * (n.rebound > 0.2 ? 0.12 : 1) * (n.elite ? 1.033 : 0.69);
    const speed = clamp((best - distGoal) * 1.89, -1.49, 1.55);
    world.move(n, dt * (sin(n.yaw) * speed + cos(n.yaw) * arc), dt * (cos(n.yaw) * speed - sin(n.yaw) * arc));
    a.speed = Math.hypot(speed, arc);
  }
  return true;
}

function rosterHP(n) {
  if (n.species != null) return n.boss ? bestiary[n.species].bossHp : bestiary[n.species].hp;
  if (n.type === 'commander') return 280;
  if (n.elite) return 349;
  if (n.type === 'ally') return 122;
  if (n.type === 'garrison' || n.hunter) return 158;
  return n.type === 'chaser' ? 137 : n.type === 'raid' ? 114 : 128;
}
function refreshRoster(s) {
  if (s.combatRevision === 1) return;
  const rooms = Object.values(s.halls || {}).map((h) => h?.guests);
  for (const units of [s.entities, s.room?.exterior, ...rooms]) {
    if (!Array.isArray(units)) continue;
    for (const n of units) {
      if (n.challenger || !(n.maxHp > 0)) continue;
      const strength = rosterHP(n),
        fraction = n.hp / n.maxHp;
      n.maxHp = strength;
      n.hp = n.dead || fraction <= 0 ? 0 : max(1, Math.round(strength * min(1, fraction)));
    }
  }
  s.combatRevision = 1;
}
// Offsets are applied after the common locomotion pass. No animation
// clock runs independently of the attack that owns the damage window.
function poseRival(n, a, dt, time) {
  const b = a.rig.bones;
  const bend = (key, dest, s = 15) => {
    const old = a[key] || 0;
    return (a[key] = mix(old, dest, 1 - Math.exp(-dt * s)));
  };
  const guard = bend('blockPose', n.cover > 0 ? 1 : 0, 21);
  const broken = bend('brokenPose', n.open > 0 ? 1 : 0, 11);
  const flinch = bend('winced', n.parried > 0 ? 1 : n.stun > 0 ? 0.51 : 0, 16) * (1 - broken);
  const intent = n.intent || (n.rebound > 0 ? n.recent : null);
  const charging = n.intent && n.delay > 0;
  const ready = bend('rivalReady', n.fight > 0 || intent || n.challenger ? 1 : 0, 7) * (1 - broken);
  if (!intent && ready + guard + broken + flinch < 0.002) return;
  if (a.rig.asset.key === 'ranger') return bowPose(n, a, broken, flinch);
  const t = charging ? 1 - n.delay / n.windup : 1;
  const overhead = intent === 'weight' || intent === 'rend',
    whirl = intent === 'wheel';
  const drive = intent === 'lunge',
    reverse = intent === 'reply' || intent === 'rebuke' || intent === 'dragnet';
  const fake = intent === 'feint' ? sin(PI * smooth(0.105, 0.659, t)) : 0;
  // A head fake comes before the delayed step. A recovery continues
  // through the contact plane, even when the player stepped away.
  const follow = charging ? 0 : clamp(1 - (n.rebound || 0) / 0.374, 0, 1);
  const lift = charging ? smooth(0, 0.503, t) * (1 - smooth(0.71, 1, t)) : 0;
  const through = intent ? smooth(0.62, 0.997, t) * (1 - smooth(0.294, 0.983, follow)) : 0;
  const release = through * smooth(0, 0.621, follow);
  const turnSide = reverse ? -1 : 1;
  const twist =
    (lift * (whirl ? -1.47 : drive ? -0.641 : overhead ? -0.313 : -0.947) +
      through * (drive ? 0.269 : overhead ? 0.289 : 0.41) +
      release * 0.593) *
    turnSide;
  if (intent === 'dragnet') {
    const coil = charging ? sin(PI * t) : 0;
    b.chest.rotation.y -= 0.343 * coil;
    b.chest.rotation.z -= 0.191 * coil;
    b.hip.position.y -= 0.14 * coil;
  }
  if (intent === 'rend') {
    b.spine.rotation.x -= 0.191 * lift;
    b.hip.position.y -= 0.176 * through;
    b.arm1.rotation.x -= 0.537 * lift;
  }
  if (intent === 'rebuke') {
    const wind = charging ? sin(PI * t) : 0;
    b.spine.rotation.y += 0.391 * wind;
    b.chest.rotation.z += 0.168 * wind;
    b.arm1.rotation.x -= 0.673 * wind;
    b.hip.position.y -= 0.091 * wind;
  }
  const pulse = 0.018 * sin(time * 3.91 + n.id);
  b.hip.position.y -= 0.192 * broken + 0.049 * ready + 0.082 * through + 0.044 * lift + 0.049 * fake;
  b.spine.rotation.x +=
    broken * 0.518 -
    flinch * 0.296 +
    0.164 * through +
    (drive ? 0.157 * through : 0) -
    0.106 * lift +
    0.096 * fake;
  b.spine.rotation.y += twist * 0.426 - 0.291 * guard;
  b.spine.rotation.z += 0.259 * flinch - 0.168 * broken + turnSide * (0.116 * lift - 0.173 * through);
  b.chest.rotation.y += twist * 0.573 + 0.113 * ready * (1 - through);
  b.chest.rotation.x += 0.153 * broken + 0.168 * guard + 0.087 * ready;
  b.skull.rotation.y -= twist * 0.536;
  b.neck.rotation.x += 0.468 * broken - 0.189 * guard - 0.145 * flinch;
  b.cape.rotation.x -= 0.468 * broken + 0.271 * through + 0.174 * guard;
  const right = b['arm-1'],
    left = b.arm1;
  const sword = b['forearm-1'],
    shield = b.forearm1;
  const plate = ['ash', 'legion', 'lord'].includes(a.rig.asset.key);
  // Grip, guard and upper-arm angles are independent, in particular for
  // a thrust versus a broad, rotating strike.
  right.rotation.x -=
    0.314 * ready +
    (overhead ? 1.824 : drive ? 0.516 : 1.061) * lift +
    1.13 * through -
    0.601 * release +
    flinch * 0.416;
  right.rotation.y += turnSide * (-0.57 * lift + 0.388 * through + 0.486 * release);
  right.rotation.z +=
    (-0.22 + pulse) * ready -
    (overhead ? 0.24 : drive ? 0.271 : 0.704) * lift +
    0.318 * through +
    0.279 * release -
    0.46 * flinch;
  sword.rotation.x -= 0.311 * ready + (drive ? 0.141 : 0.337) * lift + 0.249 * guard - 0.193 * through;
  sword.rotation.y += 0.416 * guard + turnSide * (0.31 * lift - 0.291 * release);
  b['wrist-1'].rotation.x += 0.399 * lift - 0.117 * through;
  left.rotation.x -=
    (plate ? 0.353 : 0.174) * ready +
    0.741 * guard +
    0.447 * through +
    flinch * 0.27 +
    lift * (overhead ? 1.262 : 0.441);
  left.rotation.z += 0.137 * ready - 0.349 * guard + 0.32 * through + 0.511 * flinch;
  shield.rotation.x -= 0.129 * ready + 0.336 * guard + 0.251 * lift;
  left.rotation.y -= 0.341 * guard + 0.162 * through;
  left.rotation.x += 0.33 * broken;
  right.rotation.x += 0.242 * broken;
  if (plate) {
    left.rotation.x *= 0.291;
    left.rotation.y -= 0.375 * guard;
    left.rotation.z *= 0.531;
    shield.rotation.x *= 0.589;
  }
  if (a.rig.asset.key === 'dusk') {
    left.rotation.x *= 0.451;
    left.rotation.z *= 0.68;
    shield.rotation.x *= 0.514;
  }
  directEdge(a, ready * (1 - flinch * 0.671), lift, through, release, reverse, overhead, drive, whirl, guard);
  for (const sign of [-1, 1]) {
    const front = sign === -turnSide;
    const knee = b['calf' + sign],
      leg = b['thigh' + sign];
    const flex =
      0.331 * ready +
      (front ? 0.421 : 0.146) * through +
      (front ? 0.128 : 0.328) * lift +
      (sign > 0 ? 0.714 : 1.28) * broken;
    leg.rotation.x -= flex * 0.54 + (front ? 0.23 : -0.225) * (through + 0.271 * ready);
    knee.rotation.x += flex;
    b['foot' + sign].rotation.x -= flex * 0.54;
  }
}

// Hand-local reference axis for props sculpted into the model and for
// the two empty-handed rigs. Same space for the trail and the attack.
function actorEdge(rig, key) {
  const fit = window.actorJoints[key]?.fit;
  if (!fit || key === 'ranger') return null;
  visors(rig, key);
  if (key === 'legion')
    rigid(rig.bones.spine, 'coat-lining', (m) => {
      rock(m, '#74533b', -0.098, 0.105, -0.018, 0.153, 0.214, 0.126, 2);
      rock(m, '#665141', -0.16, 0.071, -0.007, 0.106, 0.144, 0.127, 1);
      for (let j = 0; j < 3; j++)
        cyl(
          m,
          j === 1 ? '#503420' : '#956d3f',
          0.006,
          0.079 + j * 0.019,
          0.002,
          0.217,
          0.221,
          0.023,
          19,
          0.614
        );
    });
  if (key === 'deserter')
    rigid(rig.bones.hip, 'raid-leathers', (m) => {
      cyl(m, '#452e22', 0, -0.081, 0.001, 0.201, 0.279, 0.282, 15, 0.723);
      for (let i = -4; i <= 4; i++) {
        const angle = i * 0.295;
        const v = rock(
          m,
          i % 2 ? '#413228' : '#37291e',
          0.237 * sin(angle),
          -0.168,
          0.171 * cos(angle),
          0.077,
          0.223 + 0.035 * cos(angle * 5),
          0.053,
          1
        );
        v.rotation.set(-0.15, angle, 0, 'YXZ');
        rock(m, '#a77e47', 0.269 * sin(angle), -0.104, 0.227 * cos(angle), 0.012, 0.012, 0.013, 1);
      }
    });
  const grip = rig.bones['wrist-1'];
  const tip = vec(...fit[1][3]).sub(vec(...fit[1][2]));
  if (key === 'rogue' || key === 'queen') {
    const length = key === 'queen' ? 0.931 : 0.765;
    const relic = rigid(grip, 'vanguard-' + key, (m) => {
      blade(m, ['#44251a', '#3c312d', '#993724', '#937a49', '#e6bc7a', '#3d2d22', '#af8151', '#7a8ea2']);
    });
    relic.scale.set(0.817, 0.97, length / 1.12);
    tip.set(-0.175, -0.761, 0.599).normalize().multiplyScalar(length);
    relic.quaternion.copy(axisPose(tip.toArray(), -0.48));
    relic.position.set(-0.007, -0.041, 0.009);
  }
  const base = new T.Quaternion().setFromUnitVectors(tip.clone().normalize(), vec(0, 0, 1));
  return { key, grip, tip, base, neck: fit[0][2], start: vec(), end: vec() };
}
function directEdge(a, ready, lift, through, release, reverse, overhead, drive, whirl, guard) {
  const edge = a.edge;
  if (!edge || ready < 0.003) return;
  const { key, base, grip, neck } = edge;
  const b = a.rig.bones,
    sign = reverse ? -1 : 1;
  const q = ready;
  const out = whirl ? 1.936 : overhead ? 0.374 : drive ? 0.565 : 1.431;
  const x =
    -0.321 +
    lift * (reverse ? (key === 'lord' ? 0.402 : 0.489) : overhead ? 0.13 : drive ? -0.074 : -0.09) +
    through * 0.199 +
    release * 0.36 * sign +
    0.066 * guard;
  const y =
    neck -
    0.518 +
    lift * (overhead ? 0.749 : drive ? 0.186 : 0.411) +
    through * 0.146 -
    release * (overhead ? 0.352 : 0.147) +
    0.151 * guard;
  const z =
    0.263 +
    lift * (overhead ? -0.111 : drive ? -0.154 : -0.048) +
    through * (drive ? 0.416 : 0.302) -
    0.211 * release;
  const strike = smooth(0, 1, through);
  const yaw =
    mix(-0.504 + guard * 0.81, -out * sign, lift) * (1 - strike) +
    strike * 0.053 +
    release * sign * (overhead ? 0.312 : drive ? 0.61 : 1.31);
  const pitch =
    mix(0.259 + guard * 0.434, overhead ? 1.812 : drive ? -0.093 : reverse ? 0.32 : 0.649, lift) *
      (1 - strike) -
    0.153 * strike -
    release * (overhead ? 0.98 : reverse ? -0.54 : 0.337);
  // Keep the palm inside the reach of this particular actor. The hinge
  // keeps the elbow from flipping when an attack passes through centre.
  const arm = b['arm-1'],
    elbow = b['forearm-1'];
  const goal = a.body.localToWorld(vec(x, y, z));
  const rot = a.body.getWorldQuaternion(new T.Quaternion());
  const pole = vec(-0.681, -0.944 + 0.53 * lift, -0.249).applyQuaternion(rot);
  arm.updateWorldMatrix(true, true);
  const limit = elbow.position.length() + grip.position.length();
  const origin = arm.getWorldPosition(vec());
  goal
    .sub(origin)
    .clampLength(0.073, (limit - 0.004) * a.root.scale.x)
    .add(origin);
  RizziRig.twoBoneIK(arm, elbow, grip, goal, pole, q, 1, vec(1, 0, 0));
  const orient = rot.multiply(guardPose(yaw, pitch, key === 'lord' ? 0.143 : 0.031)).multiply(base);
  RizziRig.setWorldQuaternion(grip, grip.getWorldQuaternion(new T.Quaternion()).slerp(orient, q));
}

function bowPose(n, a, broken, flinch) {
  const b = a.rig.bones;
  const aim = n.delay > 0 ? smooth(0, 0.44, 1 - n.delay / n.windup) : 0;
  b.chest.rotation.x -= 0.157 * aim + 0.17 * flinch;
  b.spine.rotation.x += 0.387 * broken;
  b.spine.rotation.y += 0.134 * aim;
  b.neck.rotation.x += 0.186 * aim;
  for (const s of [-1, 1]) {
    b['arm' + s].rotation.x = -0.179 * aim;
    b['forearm' + s].rotation.x = -0.237 * aim;
  }
}

function looseArrow(g, n, target) {
  const a = n.aimAngle;
  const y = surface(n.x, n.z) + 1.047;
  const obj = group(world.root, n.x + 0.41 * sin(a), y, n.z + 0.41 * cos(a));
  const range = dist(n, target);
  const t = range / 16.6;
  const dy = walkingSurface(target.x, target.z) + (target.lift || 0) + 1.16 - y;
  const vel = vec(sin(a) * 16.6, clamp(dy / max(0.137, t) + 0.95 * t, -11, 11), cos(a) * 16.6);
  rigid(obj, 'raider-bolt', (m) => {
    rod(m, '#462715', [0, 0, -0.567], [0, 0, 0.04], 0.022, 0.018);
    rod(m, '#d0d4cb', [0, 0, 0], [0, 0, 0.136], 0.045, 0.002);
    rod(m, '#c35033', [0, 0, -0.579], [0, 0, -0.415], 0.068, 0.028, 4);
  });
  obj.rotation.set(-Math.atan2(vel.y, 16.6), a, 0, 'YXZ');
  g.shots.push({ obj, vel, owner: n, victim: target, damage: 12, ttl: 1.627 });
  if (dist(g.p, n) < 21) ui.audio.play('arrow');
}
