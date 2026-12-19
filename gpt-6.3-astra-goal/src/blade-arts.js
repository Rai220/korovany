'use strict';
// Technique progress belongs to the journey. The two training modes use
// a disposable copy. Animations, pending reactions and projectiles never
// enter a save or cross a room transition.
const bladeLessons = [
  {
    points: 0,
    name: 'Перебой',
    move: 'chisel',
    keys: 'F + J',
    lesson:
      'Дождитесь замаха и ударьте снизу. Перебой сбивает обычную атаку до вспышки и останавливает стрелка. Красный удар требует переката.',
  },
  {
    points: 1,
    name: 'Серп',
    move: 'sickleLeft',
    keys: 'A или D + F + J',
    lesson:
      'Риззи шагнёт в сторону от цели и обойдёт щит. После Перебоя достаточно A или D + J. У стены, где негде шагнуть, щит удержит удар.',
  },
  {
    points: 3,
    name: 'Зеркало',
    move: 'mirror',
    keys: 'S + F + J',
    lesson:
      'Отступите перед летящей стрелой или сгустком огня. Клинок отразит их в стрелявшего, если он перед вами. За спиной эта защита не действует.',
  },
  {
    points: 6,
    name: 'Погребальный звон',
    move: 'knell',
    keys: 'F + Shift + J',
    lesson:
      'Соберите три искры. Вонзите меч в землю. Волна сбивает обычные атаки, ломает щиты и снимает одну печать с чудовища. Стены гасят волну.',
  },
];
const artColors = {
  chisel: [0.41, 2.08, 2.36],
  sickle: [2.61, 1.24, 0.31],
  mirror: [0.203, 1.387, 2.94],
  fang: [2.94, 0.397, 0.103],
  knell: [3.45, 1.687, 0.398],
  rebuke: [2.37, 0.468, 0.173],
};
function bladeJournal(g) {
  const state = g.duel.arts.record;
  const progress = state.points;
  const refract = state.links || g.duel.arts.training;
  const next = bladeLessons.find((q) => q.points > progress);
  const pips = [0, 1, 2].map((i) => '<i class="' + (i < state.sparks ? 'full' : '') + '"></i>').join('');
  const remaining = next
    ? 'Следующий приём «' + next.name + '» · ' + progress + ' из ' + next.points
    : 'Все четыре приёма открыты';
  const cards = bladeLessons
    .map((q, i) => {
      const known = q.points <= progress;
      return (
        '<article class="' +
        (known ? 'learned' : 'sealed') +
        '"><header><em>' +
        ['I', 'II', 'III', 'IV'][i] +
        '</em>' +
        '<h3>' +
        q.name +
        '</h3><small>' +
        (known ? 'Силы · ' + forms[q.move].stam : progress + ' / ' + q.points) +
        '</small></header>' +
        '<kbd>' +
        q.keys +
        '</kbd><p>' +
        q.lesson +
        '</p></article>'
      );
    })
    .join('');
  return (
    '<section class="bladeSchool"><header><div><small>Искусство меча</small><h3>Школа клинка</h3></div>' +
    '<div class="tempered">' +
    pips +
    '<strong>Искры · ' +
    state.sparks +
    ' / 3</strong></div></header>' +
    '<p>Обнажите меч клавишей 1. Удерживайте блок и нажмите атаку. На геймпаде зажмите LT и нажмите X, на экране быстро коснитесь щита, затем меча. Для сильного удара добавьте RT или выберите меч с плюсом. Приёмы доступны только пешком.</p>' +
    '<p>Точное парирование, уклонение в последний миг, пробой стойки, прерывание замаха и отражение снаряда дают по искре и очку мастерства. Пропущенный удар гасит одну искру.</p>' +
    '<div class="bladeProgress"><span style="width:' +
    min(100, (progress / 6) * 100) +
    '%"></span></div><small>' +
    remaining +
    '</small>' +
    '<div class="bladeForms">' +
    cards +
    '</div>' +
    '<aside><strong>Клык · W + J</strong><p>После Серпа или отражения снаряда шагните вперёд и нажмите атаку. Клык достанет врага в пределах 4,7 м и вернёт 14 сил.</p></aside>' +
    '<aside><strong>Преломление · ' +
    (refract ? 'освоено' : 'испытание') +
    '</strong><p>Поразите одного врага Перебоем во время замаха, затем Серпом и Клыком. Награда для Зеркала — отскок снаряда от первого противника во второго в радиусе 7 м.</p></aside>' +
    '<p>Не повторяйте один приём подряд. Кайр ответит Отбоем, Ильва зайдёт сбоку и ударит дважды. От Разлома Астора спасает перекат.</p>' +
    '<footer>Мастерство ' +
    progress +
    ' · Прерываний ' +
    state.interrupts +
    ' · Отражений ' +
    state.returns +
    ' · Волн ' +
    state.waves +
    ' · Полных связок ' +
    state.links +
    '</footer></section>'
  );
}
class BladeArts {
  constructor(duel) {
    this.d = duel;
    const s = duel.g.s;
    this.training = !!(s.trial || s.practice);
    this.touch = matchMedia('(pointer: coarse)');
    const count = (v, limit = 99999) => (Number.isFinite(v) ? clamp(floor(v), 0, limit) : 0);
    const prior = s.bladeArts || {};
    this.record = {
      points: this.training ? 6 : count(prior.points),
      sparks: this.training ? 3 : count(prior.sparks, 3),
      interrupts: count(prior.interrupts),
      returns: count(prior.returns),
      links: count(prior.links),
      waves: count(prior.waves),
    };
    if (!this.training) s.bladeArts = this.record;
    this.returned = [];
    this.bursts = [];
    this.lastCredit = -Infinity;
    this.clear();
  }
  clear() {
    this.next = this.wave = this.path = null;
    this.returned.length = this.bursts.length = 0;
    this.reads = new WeakMap();
    this.world = world;
  }
  available() {
    const g = this.d.g,
      p = g.p;
    return (
      !g.mount &&
      !g.travelMove &&
      !g.seatChange &&
      !g.sliding &&
      !g.scree &&
      !p.range &&
      !p.swimming &&
      !p.gliding &&
      !p.launch &&
      !p.dive &&
      !p.dance &&
      !g.trial?.done &&
      p.health > 0 &&
      p.wounds.arm !== 1 &&
      !chairReady(g) &&
      p.lift - world.support(p) < 0.15 &&
      Math.abs(p.vy) < 0.55
    );
  }
  learn() {
    const g = this.d.g,
      now = g.s.time,
      record = this.record;
    // A parry can simultaneously break a guard. Credit that event once.
    if ((this.training && g.trial?.done) || now - this.lastCredit < 0.28) return;
    this.lastCredit = now;
    record.sparks = min(3, record.sparks + 1);
    if (this.training) return;
    record.points = min(99999, record.points + 1);
    const lesson = bladeLessons.find((q) => q.points === record.points);
    if (lesson) {
      ui.notify('Новый приём · ' + lesson.name + '　' + lesson.keys, 3.2);
      this.d.chord('temper');
    }
  }
  wounded() {
    this.next = this.path = null;
    this.record.sparks = max(0, this.record.sparks - 1);
  }
  direction() {
    const k = ui.keys,
      axis = ui.axis;
    const x = Number(!!k.KeyD) - Number(!!k.KeyA) + axis.x;
    const z = Number(!!k.KeyW) - Number(!!k.KeyS) - axis.y;
    if (max(abs(x), abs(z)) < 0.31) return 0;
    if (abs(x) >= abs(z)) return x < 0 ? -1 : 1;
    return z > 0 ? 2 : -2;
  }
  blocked(text) {
    this.d.label(text, 'block', 0.932);
    return false;
  }
  // Only an explicit input can start a technique. Holding attack still
  // chains normal sword strokes. Capture the direction at the press so a
  // released thumbstick does not silently turn a side cut into a thrust.
  request(heavy) {
    const d = this.d,
      g = d.g;
    // A tap pair lets the right thumb play a technique while the left
    // stays on the stick. Preserve the existing one-tap parry response.
    const tapped = this.touch.matches && d.guardTap > 0 && d.guardTap + 0.253 > g.s.time && !d.counter;
    const guard = !!(ui.keys.KeyF || ui.keys.Mouse2 || tapped);
    const chain = this.next;
    if (!guard && !chain) return null;
    if (!this.available() || g.dodge > 0.061 || d.stagger > 0) return null;
    const dir = this.direction();
    const side = abs(dir) === 1;
    const follow =
      !heavy &&
      chain &&
      chain.until > g.s.time &&
      chain.n.hp > 0 &&
      ((side && chain.move === 'sickle') || (dir === 2 && chain.move === 'fang'));
    if (!guard && !follow) return null;
    if (heavy && this.record.points < 6)
      return this.blocked('Звон · мастерство ' + this.record.points + ' / 6');
    if (heavy && this.record.sparks < 3) return this.blocked('Нужно три искры');
    if (!heavy && side && !this.record.points) return this.blocked('Серп · сорвите замах или парируйте');
    if (!heavy && dir === -2 && this.record.points < 3)
      return this.blocked('Зеркало · мастерство ' + this.record.points + ' / 3');
    const key =
      follow && chain.move === 'fang'
        ? 'fang'
        : heavy
          ? 'knell'
          : side
            ? dir < 0
              ? 'sickleLeft'
              : 'sickleRight'
            : dir === -2
              ? 'mirror'
              : 'chisel';
    if (g.p.stam < forms[key].stam) return this.blocked('Мало сил · ' + forms[key].stam);
    if (tapped) d.guardTap = 0;
    return { key, follow: follow ? chain.n : null, triple: !!(follow && chain.triple) };
  }
  start(form, target, input) {
    const d = this.d;
    this.path = { facing: d.facing, target, linked: !!input.follow, triple: input.triple, progress: 0 };
    this.next = null;
    d.label(form.label, 'art', max(0.51, form.dur));
    d.chord('drawArt');
    d.events.arts++;
    if (form.art === 'knell') d.chord('gather');
  }
  follow(n, move, triple = false) {
    this.next = { n, move, triple, until: this.d.g.s.time + 1.54 };
  }
  move(form, from, to) {
    const g = this.d.g,
      p = g.p,
      path = this.path;
    if (!path || (!form.side && !form.back) || p.lift > 0.18 || g.mount) return;
    const delta = smooth(0.017, 0.521, to) - smooth(0.017, 0.521, from);
    const direction = path.facing + (form.side ? form.side * PI * 0.5 : PI);
    const distance = (form.side ? 1.038 : 1.36) * delta;
    if (distance < 1e-6) return;
    const x = p.x,
      z = p.z;
    world.move(p, sin(direction) * distance, cos(direction) * distance);
    if (!inside) terrainStep(g, p, x, z, walkingSurface(x, z));
    path.progress += max(0, (p.x - x) * sin(direction) + (p.z - z) * cos(direction));
  }
  startWave() {
    const d = this.d,
      g = d.g,
      p = g.p;
    if (!this.available() || this.record.sparks < 3) return;
    this.record.sparks = 0;
    this.record.waves++;
    this.wave = { x: p.x, z: p.z, y: surface(p.x, p.z), age: 0, radius: 0, hits: new Set(), yaw: p.yaw };
    breakStone(this.wave, d.sequence, d.reduced);
    d.chord('knell');
    g.hitPause = max(g.hitPause, 0.047);
    g.slow = max(g.slow || 0, 0.134);
    this.burst(
      { x: p.x + 0.486 * sin(p.yaw), z: p.z + 0.486 * cos(p.yaw), y: this.wave.y + 0.161 },
      'knell',
      0.486
    );
  }
  spread(dt) {
    const d = this.d,
      g = d.g,
      w = this.wave;
    const old = w.radius;
    w.age += dt;
    const t = clamp(w.age / 0.58, 0, 1);
    w.radius = 6.2 * t * (1.44 - 0.44 * t);
    for (const n of g.s.entities) {
      if (!g.hostile(n) || n.hp <= 0 || w.hits.has(n) || n.lift > 1.3) continue;
      const gap = dist(w, n);
      if (gap > w.radius + 0.37 || gap < old - 0.74) continue;
      if (abs(surface(n.x, n.z) - w.y) > 2.41 || !world.clear(w, n, 0.06)) continue;
      w.hits.add(n);
      if (n.ward && !n.dragon && !(n.delay > 0 && n.bypass)) shatter(g, n, 1);
      if (!n.ward) g.damage(n, 64 + g.p.power, true, w, 'knell');
      if (!n.dragon || !dragonAir(n)) {
        this.burst(n, 'knell', 0.71);
        d.fx.hit(n, 'heavy');
      }
    }
    if (w.age >= 0.63) this.wave = null;
  }
  burst(q, event, amp = 1) {
    if (this.bursts.length >= 8) this.bursts.shift();
    this.bursts.push({
      pos: vec(q.x, q.y ?? walkingSurface(q.x, q.z) + (q.lift || 0) + (q.boss ? 1.34 : 0.98), q.z),
      event,
      age: 0,
      amp,
      angle: this.d.facing ?? this.d.g.p.yaw,
    });
  }
  // Wait for the projectile to actually enter counter range. A hint
  // during a distant windup would make the counter expire too early.
  incoming() {
    const d = this.d,
      g = d.g,
      p = g.p;
    if (
      !(g.shots.length || g.orbs?.length) ||
      this.record.points < 3 ||
      d.action ||
      d.draw < 0.9 ||
      d.stagger > 0 ||
      g.dodge ||
      p.stam < forms.mirror.stam ||
      !this.available()
    )
      return 0;
    let best = 0;
    for (let i = 0; i < g.shots.length + (g.orbs?.length || 0); i++) {
      const arrow = i < g.shots.length;
      const shot = arrow ? g.shots[i] : g.orbs[i - g.shots.length];
      if (arrow && shot.victim !== p) continue;
      const pos = (arrow ? shot.obj : shot.q).position;
      const dx = p.x - pos.x,
        dz = p.z - pos.z;
      const { x, z } = shot.vel;
      const speed2 = x * x + z * z;
      const t = (dx * x + dz * z) / speed2;
      if (
        !(t > 0.11 && t < 0.52) ||
        (best && t >= best) ||
        shot.ttl < t ||
        (dx * z - dz * x) ** 2 > speed2 * 1.3 ||
        cos(angle(p, pos) - p.yaw) < 0.03 ||
        !world.clear(p, pos, 0.05)
      )
        continue;
      best = t;
    }
    return best;
  }
  deflect(container, i, orb) {
    const d = this.d,
      g = d.g,
      p = g.p,
      shot = container[i],
      q = orb ? shot.q : shot.obj;
    const source = orb ? shot.n : shot.owner;
    if (!source || (!orb && shot.victim !== p) || shot.ttl <= 0) return;
    const pos = q.position;
    const dx = p.x - pos.x,
      dz = p.z - pos.z;
    if (
      dx * dx + dz * dz > 5.2 ||
      abs(pos.y - walkingSurface(p.x, p.z) - p.lift - 1.1) > 1.21 ||
      dx * shot.vel.x + dz * shot.vel.z <= 0 ||
      cos(angle(p, pos) - p.yaw) < 0.03 ||
      !world.clear(p, pos, 0.05)
    )
      return;
    const target = vec(
      source.x,
      surface(source.x, source.z) + (source.lift || 0) + (source.boss ? 1.63 : 1.05),
      source.z
    );
    const vel = target
      .sub(pos)
      .normalize()
      .multiplyScalar(orb ? 18.5 : 25);
    this.returned.push({ pos: pos.clone(), vel, life: 2.12, orb });
    this.burst(pos, 'mirror', 0.723);
    if (orb) clearThrown(q);
    else q.removeFromParent();
    container.splice(i, 1);
    this.record.returns++;
    this.learn();
    if (dist(p, source) < 4.78) this.follow(source, 'fang');
    d.label('Отражение', 'answer');
    d.chord('reflect');
    d.events.reflections++;
  }
  // After a fully linked attack, the next projectile has one more
  // physical leg. Aim once at impact. A moving target can still evade it.
  refract(shot, first) {
    if (shot.previous || (!this.training && !this.record.links)) return false;
    const d = this.d,
      g = d.g;
    let best = 7,
      target = null;
    for (const n of g.s.entities) {
      if (n === first || !g.hostile(n) || n.hp <= 0 || (n.dragon && dragonAir(n))) continue;
      const gap = dist(n, shot.pos);
      if (gap >= best || !world.clear(shot.pos, n, 0.06)) continue;
      best = gap;
      target = n;
    }
    if (!target) return false;
    const y = surface(target.x, target.z) + (target.lift || 0) + (target.boss ? 1.63 : 1.06);
    shot.vel.set(target.x, y, target.z).sub(shot.pos).normalize().multiplyScalar(21.4);
    shot.previous = first;
    shot.life = 0.491;
    d.chord('reflect');
    d.label('Преломление', 'answer');
    d.events.refracts++;
    return true;
  }
  returnShot(i, dt) {
    const d = this.d,
      g = d.g,
      q = this.returned[i];
    q.life -= dt;
    // Half-steps and ordinary collision queries prevent a reflected bolt
    // from crossing a narrow pillar or passing through a moving enemy.
    for (let j = 0; j < 2 && q.life > 0; j++) {
      const at = q.pos.addScaledVector(q.vel, dt * 0.5);
      if (world.near(at.x, at.z, 0.057, at.y) || surface(at.x, at.z) >= at.y) {
        q.life = 0;
        break;
      }
      for (const n of g.s.entities) {
        if (n === q.previous || !g.hostile(n) || n.hp <= 0 || dist(n, at) > (n.boss ? 1.37 : 0.74)) continue;
        if (abs(at.y - surface(n.x, n.z) - (n.lift || 0) - (n.boss ? 1.52 : 1.04)) > (n.boss ? 1.76 : 1.064))
          continue;
        g.damage(n, (q.orb ? 63 : 51) + g.p.power, true, q.pos, 'reflect');
        this.burst(at, 'mirror', 0.92);
        d.fx.hit(n, 'counter');
        d.chord('cut');
        if (!this.refract(q, n)) q.life = 0;
        break;
      }
    }
    if (q.life <= 0) this.returned.splice(i, 1);
  }
  update(dt) {
    const d = this.d,
      g = d.g;
    if (this.world !== world) this.clear();
    if (this.next && (this.next.until < g.s.time || this.next.n.hp <= 0 || !g.actors.has(this.next.n)))
      this.next = null;
    for (let i = this.bursts.length - 1; i >= 0; i--)
      if ((this.bursts[i].age += dt) > 0.481) this.bursts.splice(i, 1);
    if (!d.action?.art) this.path = null;
    if (
      this.next &&
      (g.mount ||
        g.travelMove ||
        g.p.swimming ||
        g.p.range ||
        d.action?.finish ||
        g.dodge ||
        dist(g.p, this.next.n) > 4.78)
    )
      this.next = null;
    if (d.action?.art === 'mirror' && d.t >= 0.09 && d.t < 0.79 && this.available()) {
      for (let j = g.shots.length - 1; j >= 0 && this.returned.length < 6; j--)
        this.deflect(g.shots, j, false);
      for (let j = (g.orbs?.length || 0) - 1; j >= 0 && this.returned.length < 6; j--)
        this.deflect(g.orbs, j, true);
    }
    for (let i = this.returned.length - 1; i >= 0; i--) this.returnShot(i, dt);
    if (this.wave) this.spread(dt);
  }
  // Each fighter remembers the *last lane it saw*. A second attack on
  // the same line earns a visible riposte, with a full parry window.
  readBy(n) {
    const last = this.reads.get(n);
    return last && last.until > this.d.g.s.time ? last.key : null;
  }
  interrupt(n, kind) {
    const d = this.d,
      g = d.g;
    n.stun = max(n.stun || 0, n.boss ? 0.49 : 0.83);
    n.cover = n.delay = n.cue = n.dash = n.bounce = 0;
    n.intent = n.line = null;
    n.bypass = false;
    n.cool = max(n.cool, 0.96);
    const a = g.actors.get(n);
    if (a) {
      a.anim = 0;
      clearMarks(a);
    }
    this.record.interrupts++;
    d.events.interrupts++;
    d.chord('bind');
    this.burst(n, kind);
    d.label('Замах сорван', 'answer');
    if (kind !== 'knell') this.learn();
  }
  fang(n) {
    const d = this.d,
      g = d.g;
    this.burst(n, 'fang');
    if (n !== d.target) return;
    g.p.stam = min(100, g.p.stam + 14);
    if (this.path?.triple) {
      this.path.triple = false;
      this.record.links++;
      d.chord('temper');
      d.label('Полная связка', 'finish', 1.158);
      if (this.record.links === 1 && !this.training) ui.notify('Зеркало усилено · Преломление', 3.1);
    }
  }
  strike(n, value, kind) {
    const d = this.d,
      g = d.g;
    const form = d.action;
    const human = n.species == null;
    const striking = n.delay > 0.033;
    const red = n.delay > 0 && n.bypass;
    if (kind === 'knell') {
      if (!red) {
        if (striking) this.interrupt(n, 'knell');
        n.cover = 0;
        breakGuard(g, n, human && !n.elite ? resolveLimit(n) : 56, false);
      }
      return value;
    }
    if (kind === 'reflect') {
      if (!red && striking) this.interrupt(n, 'mirror');
      if (!red) breakGuard(g, n, 29);
      return value;
    }
    const flank = form.side && this.path?.progress > 0.57;
    const front = human && cos(angle(n, g.p) - n.yaw) > 0.016;
    const guarded = front && n.cover > 0 && !(n.stun > 0);
    if (n.open > 0) {
      if (form.art === 'fang') this.fang(n);
      else if (form.art === 'sickle' && flank)
        this.follow(n, 'fang', !!(this.path.linked && this.path.target === n));
      return value * 1.19;
    }
    if (red) {
      d.label('Не сбить · перекат', 'danger');
      return value * 0.41;
    }
    const defense = front && !(n.stun > 0) && !(n.parried > 0) && !striking && n.fight > 0;
    const familiar = defense && this.readBy(n) === d.move;
    if (human) this.reads.set(n, { key: d.move, until: g.s.time + 4.53 });
    if (familiar) {
      n.line = null;
      n.bounce = n.cover = n.rebound = 0;
      const style = n.challenger?.style;
      if (style === 3) n.line = ['reply'];
      n.bindSide = form.side || Math.sign(sin(n.id * 3.54));
      beginIntent(g, n, g.p, style === 3 ? 'dragnet' : style === 2 ? 'rend' : 'rebuke');
      d.events.rebukes++;
      d.ricochet = true;
      d.chord('guard');
      d.feedback(n, 'block');
      d.label('Противник прочёл удар', 'danger');
      return 0;
    }
    if (guarded && !flank) {
      d.ricochet = true;
      d.chord('guard');
      d.feedback(n, 'block');
      d.label('Обойдите щит', 'block');
      return value * 0.09;
    }
    let poise = form.break;
    if (form.art === 'chisel' && striking) {
      this.interrupt(n, 'chisel');
      if (!this.next || n === d.target) this.follow(n, 'sickle');
      poise += 12;
      g.p.stam = min(100, g.p.stam + 8);
    } else if (form.art === 'sickle' && flank) {
      const woven = this.path?.target === n && this.path?.linked;
      if (guarded || woven || n.intent === 'rebuke' || n.intent === 'dragnet') {
        if (n.intent === 'rebuke' || n.intent === 'dragnet') this.interrupt(n, 'sickle');
        n.cover = 0;
        n.stun = max(n.stun || 0, 0.54);
        d.label(guarded ? 'Щит отведён' : 'Брешь в защите', 'art');
        this.burst(n, 'sickle');
        poise += 12;
      }
      if (this.next?.move !== 'fang' || n === d.target) this.follow(n, 'fang', woven);
    } else if (form.art === 'fang') {
      this.fang(n);
    }
    breakGuard(g, n, poise);
    return value;
  }
}
