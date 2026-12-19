'use strict';
// A second, walkable level for each ruin. Its small journal is saved in
// halls[id].depth. No Three objects, timers or references to the upper room
// cross the serialization boundary.
const depthsLore = [
  {
    title: 'Галерея прилива',
    hint: 'Опустите три затвора. Уходите от волн на каменные острова.',
    gift: 'Печать прилива',
    bonus: 'Один раз за бой с Углекрылом возвращает 30 здоровья.',
  },
  {
    title: 'Сад без солнца',
    hint: 'Поворачивайте призму в центре. Пустите свет к трём семенам на ветвях.',
    gift: 'Сердцевина',
    bonus: 'Запас здоровья навсегда увеличивается на 10.',
  },
  {
    title: 'Молот бури',
    hint: 'Прокуйте заготовку двумя молотами и закалите клинок в купели.',
    gift: 'Грозовая сталь',
    bonus: 'Сила оружия навсегда увеличивается на 4.',
  },
];
const depthHatch = { x: 3.13, z: 14.16 };
const tideIsles = [
  { x: 0, z: 17.6 },
  { x: -5.31, z: 8.75 },
  { x: 4.81, z: 0.56 },
  { x: -4.98, z: -7.81 },
  { x: 0, z: -17.92 },
];
const leafHub = { x: 0, z: 2.6 };
const leafShrines = [
  { x: -8, z: 2.6 },
  { x: 0, z: -8.16 },
  { x: 8, z: 2.6 },
];
const stormAnvils = [
  { x: -2.51, z: 7.52 },
  { x: 2.51, z: -5.8 },
];
const vaultDais = { x: 0, z: -17.92 };
const vaultStart = tideIsles[0];
function depthHeight(k, z) {
  return k === 1 ? (17.6 - z) * 0.109 : 0;
}
function depthAlong(x, z, a, b, r) {
  const u = b.x - a.x,
    v = b.z - a.z,
    t = clamp(((x - a.x) * u + (z - a.z) * v) / (u * u + v * v), 0, 1);
  return (x - a.x - t * u) ** 2 + (z - a.z - t * v) ** 2 < r * r;
}
function depthNear(x, z, p, r) {
  return (x - p.x) ** 2 + (z - p.z) ** 2 < r * r;
}
function changeDepth(c, down) {
  const g = c.g,
    p = g.p,
    s = g.s,
    room = s.room;
  const old = g.actors.get(p);
  old.root.removeFromParent();
  old.contact.removeFromParent();
  const exterior = c.outside,
    people = c.actors,
    door = exterior.doors.find((q) => q.id === room.id);
  // A guardian never follows Rizzi between floors. On the return trip
  // the old body's state and loot must be restored, including after K/L.
  if (down) {
    c.progress.upperGuard = s.entities;
    s.entities = [];
    c.progress.depth.visited = true;
  } else {
    s.entities = c.progress.upperGuard || [];
    delete c.progress.upperGuard;
  }
  room.depth = down;
  c.disposeRoom();
  inside = world = new Chamber(exterior, g, door, c.progress);
  inside.actors = people;
  g.actors = new Map([[p, old]]);
  Object.assign(p, down ? inside.spawn : { x: depthHatch.x, z: depthHatch.z + 1.8, yaw: PI }, {
    lift: 0,
    vy: 0,
  });
  g.s.pitch = down ? (c.door.theme === 1 ? -0.013 : 0.083) : 0.058;
  g.s.yaw = p.yaw;
  g.focus = null;
  world.build();
  arrive(g);
  if (down) {
    const line = ['tideBelow', 'seedBelow', 'stormBelow'][door.theme];
    if (window.lines?.[line]) g.say(line, true);
  }
  g.save(false);
  ui.audio.play('door');
  if (!down) ui.notify(door.name, 1.6);
}

class VaultJourney {
  constructor(c) {
    this.c = c;
    this.k = c.door.theme;
    this.g = c.g;
    this.lore = depthsLore[this.k];
    const d = (this.state = c.progress.depth ??= {});
    d.step = Number.isInteger(d.step) ? clamp(d.step, 0, 3) : 0;
    d.visited = !!(d.visited || c.lower);
    d.won = !!d.won;
    d.mask = (d.mask | 0) & 7;
    d.direction = Number.isInteger(d.direction) ? clamp(d.direction, 0, 2) : 0;
    if (this.k === 1) d.step = popcount(d.mask);
    if (d.won) {
      d.step = 3;
      if (this.k === 1) d.mask = 7;
    }
    if (this.k === 2 && d.loaded && (!Number.isFinite(d.hitAt) || d.step < 1 || d.step > 2))
      d.loaded = d.struck = false;
    this.marks = {};
    this.started = this.time;
    this.danger = '';
    this.noteEnd = 0;
    this.note = '';
    this.lastHit = -5;
    this.growing = null;
    this.strikes = [];
    this.lastT = this.time;
    this.pulse = null;
  }
  get time() {
    return this.g.s.time;
  }
  get p() {
    return this.g.p;
  }
  get relieved() {
    return this.state.won || this.state.calm;
  }
  get avoiding() {
    return this.p.lift > 0.36 || (this.g.dodge > 0 && !this.g.quick);
  }
  mark(key, q, label, r = 1.87) {
    const m = this.c.marker(q, label, 'depth', r, key);
    this.marks[key] = m;
    return m;
  }
  available(key) {
    const s = this.state,
      j = this.c.progress;
    if (key === 'down') return !j.unlocked || j.guardianDead;
    if (key === 'aid') return !s.won;
    if (key === 'return') return s.won;
    if (key === 'claim') return !s.won && s.step === 3;
    if (key === 'sun') return s.step < 3;
    if (key === 'take') return s.step === 0;
    if (key === 'resonate') return j.unlocked && !j.guardianDead && this.time >= (this.nextRing || 0);
    const id = Number(key.at(-1));
    if (key.startsWith('tide')) return id === s.step + 1;
    if (key.startsWith('seed')) return !(s.mask & (1 << id)) && s.direction === id;
    if (key.startsWith('die')) return id === s.step;
    return false;
  }
  objective(task) {
    const s = this.state,
      k = this.k;
    const ask = (text, key) => task(text, this.marks[key], this.lore.gift + ' · ' + s.step + '/3');
    if (s.won)
      return task(
        this.lore.bonus + ' Оба выхода открыты.',
        dist(this.p, vaultStart) < dist(this.p, vaultDais) ? this.c.exit : this.marks.return,
        this.lore.gift
      );
    if (s.step === 3 && k === 1 && abs(this.p.x) > 1.23 && this.p.z > -0.69)
      return ask('Вернитесь к призме. Теперь открыт северный пролёт.', 'sun');
    if (s.step === 3)
      return ask(
        k === 2 ? 'Опустите раскалённую сталь в купель.' : 'Пройдите по последнему мосту к реликвии.',
        'claim'
      );
    if (k === 0)
      return ask(
        'Доберитесь до затвора. Волну можно перепрыгнуть, пройти перекатом или пропустить на островке.',
        'tide' + (s.step + 1)
      );
    if (k === 1) {
      if (s.mask & (1 << s.direction))
        return ask('Вернитесь к призме и направьте луч к спящему семени.', 'sun');
      if (this.p.z > 5.3)
        return ask('Подойдите к призме. Идите по лучу или поверните его к другой ветви.', 'sun');
      return ask('Пройдите по живой ветви. Когда шипы скроются, коснитесь семени.', 'seed' + s.direction);
    }
    if (!s.step) return ask('Заберите заготовку у горна и отнесите к первому молоту.', 'take');
    if (s.loaded)
      return ask(
        s.struck ? 'Остывший молот поднялся. Заберите заготовку.' : 'Выйдите за красное кольцо до удара.',
        'die' + s.step
      );
    return ask(
      'Положите заготовку под ' +
        (s.step === 1 ? 'первый' : 'второй') +
        ' молот. Переждите огонь у края настила.',
      'die' + s.step
    );
  }
  // Dynamic labels are recalculated before every interaction so a player
  // can walk right back to the trigger without leaving its radius.
  label(o) {
    const key = o.data,
      s = this.state;
    if (key === 'aid') return s.calm ? 'Вернуть испытание' : 'Утихомирить ловушки';
    if (key === 'sun') return 'Повернуть призму · ' + ['запад', 'север', 'восток'][s.direction];
    if (key.startsWith('die') && s.loaded)
      return s.struck && this.time > s.hitAt + 0.895 ? 'Забрать заготовку' : 'Отойти от молота';
    return o.label;
  }
  // Each bridge has a load-bearing strip on the same axis as its visible
  // geometry. The floor beneath the gaps is deliberately hazardous.
  platform(x, z) {
    for (let i = 0; i < this.isles.length; i++) {
      const b = this.isles[i];
      if (depthNear(x, z, b, b.r + 0.08)) return true;
    }
    return false;
  }
  support(x, z, pad = 0) {
    if (this.platform(x, z)) return true;
    for (const span of this.spans) {
      if (span.open && depthAlong(x, z, span.a, span.b, max(0.37, span.r - pad))) return true;
    }
    return false;
  }
  restorePoint() {
    if (this.k === 0) return tideIsles[this.state.step];
    if (this.k === 1 && this.state.step) return leafHub;
    if (this.k === 2 && this.state.step >= 2)
      return this.state.step === 2 ? { x: 0, z: 4.2 } : { x: 0, z: -9 };
    return vaultStart;
  }
  recover(text) {
    const q = this.restorePoint();
    const p = this.p,
      g = this.g;
    Object.assign(p, { x: q.x, z: q.z, vy: 0, lift: 0 });
    this.unsupported = 0;
    g.dodge = g.sliding = 0;
    g.immune = max(1, g.immune);
    g.duel.cancel();
    if (!this.relieved) p.stam = max(0, p.stam - 14);
    this.noteFor(text, 1.8);
    ui.audio.play(this.k === 0 ? 'splash' : 'bump');
  }
  noteFor(text, ttl = 2.66) {
    this.note = text;
    this.noteEnd = this.time + ttl;
  }
  takeHit(value, text) {
    if (this.time - this.lastHit < 1.06 || this.g.immune > 0 || this.avoiding) return false;
    this.lastHit = this.time;
    // A trap cannot destroy a campaign slot at one hit point.
    const n = min(value, max(0, this.p.health - 1));
    this.p.health -= n;
    this.p.stam = max(0, this.p.stam - 12);
    this.g.spark(this.p, this.c.door.gem, 7);
    ui.audio.play('ouch');
    ui.flash();
    this.noteFor(text + (n ? ' · −' + Math.round(n) : ''), 1.33);
    return true;
  }
  refresh() {
    this.c.gridWalk();
    this.c.map = this.map(roomMap(this.c));
    ui.lastMap = -1;
  }
  strike(key) {
    if (!this.available(key)) return;
    if (key === 'down') return changeDepth(this.c, true);
    if (key === 'return') return changeDepth(this.c, false);
    const s = this.state,
      p = this.p;
    if (key === 'resonate') return this.rebound();
    if (!this.support(p.x, p.z)) return;
    if (key === 'aid') {
      s.calm = !s.calm;
      this.noteFor(s.calm ? 'Ловушки остановлены · награда сохранена' : 'Ловушки работают');
      ui.audio.play('click');
    } else if (key === 'claim') {
      if (!depthNear(p.x, p.z, vaultDais, 3.31)) return;
      s.won = true;
      this.reveal = this.time;
      if (this.k === 1) {
        p.maxHp += 10;
        p.health += 10;
      }
      if (this.k === 2) p.power += 4;
      p.gold += 28;
      p.potions++;
      p.resonance = 100;
      clearBurn(this.g);
      this.g.spark(p, this.c.door.gem, 25);
      this.noteFor(this.lore.bonus, 6);
      ui.notify(this.lore.gift + ' · +28 золота и настой', 3.7);
      if (this.k === 2) ui.audio.play('splash');
      ui.audio.play('victory');
      if (window.lines?.depthsClear && !this.g.s.hunt?.slain) this.g.say('depthsClear', true);
    } else if (key === 'take') {
      s.step = 1;
      this.noteFor('Не стойте под молотом после закладки');
      ui.audio.play('wood');
    } else if (key.startsWith('die')) {
      if (!s.loaded) {
        s.loaded = true;
        s.hitAt = this.time + 1.91;
        s.struck = false;
        ui.audio.play('block');
        this.noteFor('Отойдите за кольцо!', 1.78);
      } else if (s.struck && this.time > s.hitAt + 0.895) {
        s.step++;
        s.loaded = s.struck = false;
        ui.audio.play('reward');
      } else return;
    } else if (key === 'sun') {
      s.direction = (s.direction + 1) % 3;
      ui.audio.play('wood');
      this.waken();
    } else if (key.startsWith('seed')) {
      const i = s.direction;
      if (!depthNear(p.x, p.z, leafShrines[i], 2.7)) return;
      s.mask |= 1 << i;
      s.step = popcount(s.mask);
      ui.audio.play('note' + i);
      this.waken();
    } else if (key.startsWith('tide')) {
      if (!depthNear(p.x, p.z, tideIsles[s.step + 1], 2.6)) return;
      s.step++;
      ui.audio.play('note' + echoTune[s.step - 1]);
      this.waken();
    }
    this.g.save(false);
    this.g.findPrompt();
  }
  waken() {
    this.g.spark(this.p, this.c.door.gem, 13);
    this.noteFor(
      this.state.step === 3
        ? 'Последний проход открыт'
        : this.k === 0
          ? 'Камни поднимаются из воды'
          : 'Корни тянутся к свету'
    );
    this.moveBridges(0);
    this.refresh();
  }
  moveBridges(dt) {
    let changed = false;
    for (const span of this.spans) {
      const dest = span.ready() ? 1 : 0;
      if (span.phase === dest) continue;
      const delta = dt * 1.18;
      span.phase = dest ? min(1, span.phase + delta) : max(0, span.phase - delta);
      const amount = smooth(0, 1, span.phase);
      span.root.position.y = (1 - amount) * -2.87;
      span.root.visible = amount > 0.005;
      const open = amount >= 0.899;
      if (open !== span.open) {
        span.open = open;
        changed = true;
      }
    }
    if (changed) this.refresh();
  }
  tick(dt) {
    this.danger = '';
    if (!this.c.lower) {
      this.advanceUpper(dt);
      return;
    }
    this.moveBridges(dt);
    const x = this.p.x,
      z = this.p.z;
    if (this.p.lift < 0.123 && !this.support(x, z)) {
      this.unsupported = (this.unsupported || 0) + dt;
      if (this.unsupported > 0.138)
        this.recover(
          ['Течение вернуло вас на остров', 'Корни поймали вас', 'Спасательная цепь вытянула вас'][this.k]
        );
    } else this.unsupported = 0;
    if (this.k === 0) this.tideStep();
    else if (this.k === 1) this.rootStep();
    else this.forgeStep();
  }

  tideStep() {
    const age = (this.time - (this.state.zero || 0)) % 7.86;
    const z = -16.79 + age * 4.33;
    this.wave.position.z = z;
    this.wave.visible = !this.relieved && z < 14.86;
    if (!this.wave.visible || this.platform(this.p.x, this.p.z)) return;
    const gap = this.p.z - z;
    if (gap > -0.62 && gap < 6.33) this.danger = 'Волна · прыжок или перекат';
    if (abs(gap) < 0.46 && this.takeHit(8, 'Волна')) this.recover('Волна смыла вас с моста');
  }
  rootStep() {
    for (const [i, t] of this.thorns.entries()) {
      const phase = (this.time - this.state.zero + i * 1.437) % 5.28;
      const active = !this.relieved && this.spans[i + 1].open && !(this.state.mask & (1 << i));
      const up = active ? smooth(2.87, 3.21, phase) * (1 - smooth(4.04, 4.56, phase)) : 0;
      t.spikes.position.y = t.y - 1.67 * (1 - up);
      t.spikes.visible = up > 0.12;
      t.cue.visible = active && phase > 1.79 && phase < 4.54;
      if (t.cue.visible && dist(this.p, t) < 3.4) this.danger = 'Шипы · дождитесь просвета';
      if (up > 0.66 && dist(this.p, t) < 1.07) this.takeHit(11, 'Колючая лоза');
    }
  }
  forgeStep() {
    const s = this.state,
      p = this.p,
      t = this.time;
    for (const [i, h] of this.hammers.entries()) {
      const active = !!s.loaded && s.step === i + 1;
      const delay = active ? s.hitAt - t : 100;
      const drop = active ? smooth(0.412, 0, delay) * (1 - smooth(0.184, 0.895, -delay)) : 0;
      h.ram.position.y = 4.34 - drop * 2.847;
      h.ring.visible = active && delay > -0.461;
      h.ring.scale.setScalar(1.02 + 0.043 * sin(t * 10));
      h.bar.visible = active;
      if (active && !s.struck) {
        this.danger = 'Молот ' + (i + 1) + ' · отойдите за кольцо';
        if (delay <= 0) {
          s.struck = true;
          this.g.spark(h, '#ffb542', 19);
          ui.audio.play('block');
          ui.audio.play('bump');
          if (!this.relieved && dist(h, p) < 2.12) this.takeHit(14, 'Удар молота');
          this.noteFor('Поднимите заготовку с наковальни');
          this.g.save(false);
        }
      }
    }
    for (const [i, q] of this.pistons.entries()) {
      const phase = (t - this.state.zero + i * 1.91) % 5;
      const live = !this.relieved && phase > 3.37 && phase < 4.42;
      q.jet.visible = live;
      q.ring.visible = !this.relieved && phase > 2.43 && phase < 4.49;
      if (q.ring.visible && dist(q, p) < 2.16) this.danger = 'Пар · обойдите решётку';
      if (live && dist(p, q) < 1.08) this.takeHit(9, 'Паровой ожог');
    }
    this.carry.visible = !s.won && s.step > 0 && !s.loaded;
  }
  map(cv) {
    if (!this.c.lower) return cv;
    const a = cv.getContext('2d'),
      scale = 400 / (this.c.long + 2);
    a.setTransform(scale, 0, 0, scale, 400, 400);
    a.fillStyle = ['#0d3945', '#202927', '#3b2022'][this.k];
    a.fillRect(-this.c.half, -this.c.long, 2 * this.c.half, 2 * this.c.long);
    for (const span of this.spans) {
      a.strokeStyle = span.open ? '#a08863' : '#605353';
      a.setLineDash(span.open ? [] : [0.51, 0.48]);
      a.lineWidth = span.open ? span.r * 2 : 0.216;
      a.beginPath();
      a.moveTo(span.a.x, span.a.z);
      a.lineTo(span.b.x, span.b.z);
      a.stroke();
    }
    a.setLineDash([]);
    for (const q of this.isles) {
      a.fillStyle = '#8c785b';
      a.beginPath();
      a.arc(q.x, q.z, q.r, 0, TAU);
      a.fill();
      a.strokeStyle = '#f1d08b';
      a.lineWidth = 0.116;
      a.stroke();
    }
    return cv;
  }
  update(t) {
    const c = this.c;
    const dt = clamp(t - this.lastT, 0, 0.1);
    this.lastT = t;
    const j = c.progress;
    const s = this.state;
    const active =
      this.danger ||
      (t < this.noteEnd && this.note) ||
      (c.lower && t - this.started < 5.6
        ? 'Медный рычаг слева отключает ловушки'
        : !c.lower && t - this.started < 6.1 && !s.won && !j.unlocked
          ? 'Справа в полу · ' + this.lore.title
          : '');
    const warn = this.hud;
    if (active !== this.lastNotice) {
      warn.hidden = !active;
      warn.classList.toggle('dire', !!this.danger);
      warn.textContent = active || '';
      this.lastNotice = active;
    }
    const shade = this.k;
    c.point.intensity = (c.lower ? 15.51 : 12.17) + 0.864 * sin(t * 1.4);
    c.sun.intensity = [2.08, 1.88, 1.73][shade];
    c.ambient.intensity = [69, 79, 92][shade] * (0.97 + 0.042 * sin(t * 2.46));
    if (c.lower) this.lampTrack(dt);
    else this.drawUpper(t, dt);
  }
  lampTrack(dt) {
    const c = this.c,
      k = this.k;
    const dest =
      (k === 0
        ? tideIsles[this.state.step + 1]
        : k === 1
          ? leafShrines[this.state.direction]
          : stormAnvils[this.state.step - 1]) || vaultDais;
    const target = (this.lightGoal ??= vec());
    target.set(dest.x, c.height(dest.x, dest.z) + 2.9, dest.z);
    c.ambient.position.lerp(target, dt > 0 ? 1 - Math.exp(-3.77 * dt) : 1);
    if (k === 2 && this.carry.visible) {
      // The room is rendered after the avatar pose has been applied.
      // Anchor the tongs to the actual palm, including step, turn and roll.
      rizzi.avatar.bone('leftHand').getWorldPosition(this.carry.position);
      this.carry.rotation.set(0.123, this.p.yaw, 0.053, 'YXZ');
      c.halo.position.copy(this.carry.position);
      c.halo.intensity = 1.741;
    } else c.halo.intensity = 0;
  }
  awaken() {
    const c = this.c;
    scene.fog.color.set(['#11344a', '#304233', '#51211a'][this.k]);
    scene.fog.density = c.lower ? 0.0187 : 0.0202;
    c.sun.color.set(['#a2ddec', '#ffedab', '#f6af7a'][this.k]);
    c.sun.position.set(-3.27, 9.71, 3.29);
    c.ambient.distance = 21;
    if (!c.lower) c.ambient.position.set(-1.32, 3.92, 6.64);
    c.point.color.set(['#a0e3ed', '#f2ffd3', '#fcbd87'][this.k]);
    c.ambient.color.set(c.door.gem);
    this.hud = document.createElement('div');
    this.hud.id = 'vaultStatus';
    this.hud.setAttribute('role', 'status');
    this.hud.hidden = true;
    this.hud.style.setProperty('--vein', c.door.gem);
    $('hud').append(this.hud);
    if (c.lower) {
      this.state.zero ??= this.time;
      this.spans = [];
      this.isles = [];
      depthGallery(this);
    } else upperSanctum(this);
  }
  dispose() {
    this.hud?.remove();
  }
}

// Geometry is authored in metres. Preserve the true floor and actor
// silhouettes at every detail level. Repeated ornament is baked once.
function depthHoop(parent, x, y, z, r, color, vertical = false) {
  const q = mesh(
    parent,
    geo('depthHoop', () => new T.TorusGeometry(1, 0.027, 6, 48)),
    color,
    x,
    y,
    z
  );
  q.scale.setScalar(r);
  if (!vertical) q.rotation.x = PI / 2;
  q.castShadow = false;
  return q;
}
function depthBough(parent, color, points, width, steps = 11) {
  const path = new T.CatmullRomCurve3(points.map((q) => vec(...q)));
  return clad(mesh(parent, new T.TubeGeometry(path, steps, width, 6, false), color), inlay.bark);
}
function depthClock(c, x, y, z, r, variant) {
  const wheel = group(c.root, x, y, z);
  const face = group(wheel);
  const gold = variant === 1 ? '#b39357' : '#ae7951';
  const steel = ['#456375', '#28453b', '#542f30'][variant];
  for (const size of [0.814, 0.89, 0.982])
    depthHoop(face, 0, 0, 0, r * size, size === 0.89 ? steel : gold, true);
  for (let i = 0; i < 32; i++) {
    const q = group(face);
    q.rotation.z = (i * TAU) / 32;
    box(q, i % 4 ? steel : gold, 0, r * 0.922, 0.021, r * 0.041, r * (i % 4 ? 0.133 : 0.327), r * 0.071);
    if (i % 4 === 0) {
      for (const s of [-1, 1]) {
        const pin = [s * r * 0.081, 0.607 * r, 0];
        rod(q, gold, [0, 0.911 * r, 0], pin, 0.029 * r, 0.014 * r, 5);
        rod(q, gold, pin, [0, 0.376 * r, 0], 0.014 * r, 0.025 * r, 5);
      }
    }
  }
  tailored(face, dye.gilt).castShadow = false;
  depthHoop(wheel, 0, 0, 0.056, r * 0.859, radiant(c.door.gem, 1.31), true);
  c.dynamic.push((t) => {
    wheel.rotation.z = 0.103 * t * (variant === 2 ? -1 : 1);
  });
  return wheel;
}
function depthLight(c, shade) {
  const glow = roomPaint(
    c,
    `
    vec2 uv=vec2(at.x*8.,at.y);
    float flicker=.24+.76*texture2D(brush,vec2(uv.x*.074+t*.007,uv.y*.309-t*.044)).g;
    float core=1.-smoothstep(.0,.462,abs(at.x-.5));
    float fade=smoothstep(.01,.143,at.y)*(1.-smoothstep(.743,1.,at.y));
    gl_FragColor=vec4(tint,.43*fade*flicker*core*core);
  `,
    true
  );
  glow.uniforms.tint = { value: new T.Color(shade) };
  glow.fragmentShader = 'uniform vec3 tint;\n' + glow.fragmentShader;
  return glow;
}
function depthChain(p, x, y, z, len) {
  const top = y + len;
  clad(rod(p, '#241d20', [x, y, z], [x, top, z], 0.043, 0.048, 6), inlay.beam);
  for (let h = 0; h < len; h += 0.397) {
    const ring = mesh(
      p,
      geo('depthLink', () => new T.TorusGeometry(0.127, 0.033, 4, 9)),
      '#98734a',
      x,
      y + h,
      z
    );
    ring.scale.y = 1.797;
    ring.rotation.y = Math.round(h / 0.397) % 2 ? PI / 2 : 0;
    clad(ring, inlay.beam);
  }
}
function vaultShaft(v) {
  const c = v.c,
    q = depthHatch,
    p = c.bakeRoot;
  const gold = '#bd955b';
  const hatch = group(p, q.x, 0.027, q.z);
  cyl(hatch, '#221d1b', 0, 0, 0, 1.229, 1.311, 0.073, 28);
  depthHoop(hatch, 0, 0.061, 0, 1.192, gold);
  for (let i = 0; i < 12; i++) {
    const plate = group(hatch);
    plate.rotation.y = (i * TAU) / 12;
    clad(box(plate, i % 2 ? '#705849' : '#897468', 0, 0.024, 1.046, 0.447, 0.149, 0.29), inlay.sandstone);
    box(plate, gold, 0, 0.127, 1.136, 0.051, 0.063, 0.151);
    if (i % 3 === 0) cyl(plate, '#845936', 0, 0.131, 1.014, 0.051, 0.066, 0.081, 7);
  }
  // A deep opening with a brass ladder, viewed through the grating.
  const throat = roomPaint(
    c,
    `
    vec2 r=at-.5;
    float d=length(r);
    if(d>.489)discard;
    float z=log(.49/max(.02,d));
    float ang=atan(r.x,r.y);
    float rail=1.-smoothstep(.01,.052,abs(abs(ang)-.276));
    float rung=(1.-smoothstep(.071,.144,abs(fract(4.63*z)-.5)))*(1.-smoothstep(.211,.322,abs(ang)));
    float seam=smoothstep(.292,.496,abs(fract(3.5*z)-.5));
    float shaft=texture2D(brush,vec2(ang*.66,z)).g;
    vec3 rock=vec3(.111,.098,.084)*(.58+shaft)*(.41+.46*seam);
    vec3 wall=mix(rock,vec3(.439,.223,.058),max(rail,rung));
    float lamp=pow(1.-smoothstep(.01,.41,d),2.);
    gl_FragColor=vec4(wall*smoothstep(.1,.487,d)+lamp*gleam*(1.17+.21*sin(3.*t)),1.);
  `
  );
  throat.uniforms.gleam = { value: new T.Color(c.door.gem) };
  throat.fragmentShader = 'uniform vec3 gleam;\n' + throat.fragmentShader;
  panelLight(c, throat, q.x, 0.083, q.z, 2, 2, -PI / 2);
  const beam = depthLight(c, c.door.gem);
  for (const turn of [0, PI / 2]) panelLight(c, beam, q.x, 1.483, q.z, 1.918, 3.27, 0, turn);
  const sign = group(c.root, q.x, 1.638, q.z);
  depthHoop(sign, 0, 0, 0, 0.428, radiant(gold, 1.03), true);
  const emblem = mesh(
    sign,
    geo('depthSeal', () => new T.OctahedronGeometry(0.284)),
    radiant(c.door.gem, 1.54)
  );
  emblem.scale.set(0.543, 1.11, 0.544);
  sign.rotation.y = -0.459;
  c.dynamic.push((t) => {
    sign.position.y = 1.62 + 0.084 * sin(2 * t);
    emblem.rotation.y = t;
    sign.visible = !v.state.won && v.available('down');
  });
  v.mark('down', q, 'Спуск · ' + v.lore.title, 1.45);
}
function depthFloor(v) {
  const c = v.c,
    k = v.k;
  const fluid = roomPaint(
    c,
    [
      `
    vec2 q=space.xz;
    vec4 a=texture2D(roil,q*.101+vec2(-.012,.071)*t);
    vec4 b=texture2D(roil,q.yx*.238+vec2(-.086,.021)*t+a.rg*.089);
    vec3 ray=normalize(cameraPosition-space);
    float rim=pow(1.-clamp(ray.y,.0,1.),4.);
    float n=a.b*.57+b.g*.42;
    vec2 tilt=((a.rg-.5)+(b.gr-.5)*.629)*.292;
    vec3 light=reflect(-ray,normalize(vec3(tilt.x,1.,tilt.y)));
    float lane=abs(.52-n);
    float vein=1.-smoothstep(.006,.024,lane);
    vec3 c=mix(vec3(.005,.023,.037),vec3(.036,.209,.244),.577*rim+.34*n);
    // Ray/plane intersections reconstruct the illuminated water curtains
    // from their actual wall positions. No second scene render is required.
    if(traced>.5 && light.y>0.){
      vec2 dir=vec2(light.x,light.z);
      vec2 crossing=(vec2(10.52,20.91)-q*sign(dir))/max(vec2(.001),abs(dir));
      vec3 p=space+light*min(crossing.x,crossing.y);
      float side=abs(fract(p.z/6.+.5)-.5);
      float hit=crossing.x<crossing.y? smoothstep(.131,.212,side):
        (1.-smoothstep(.923,1.641,abs(abs(p.x)-4.87)))*step(.0,-p.z);
      hit*=smoothstep(-.4,.91,p.y)*(1.-smoothstep(6.811,10.82,p.y));
      float columns=textureLod(roil,vec2(p.x+p.z,-p.y+t)*vec2(.441,.09),2.).g;
      c+=vec3(.274,.47,.521)*(.18+rim)*(.46+columns)*hit;
    }
    float streak=exp(-abs(q.x+2.11*a.r+1.428*b.r-1.67)*.83);
    float shore=min(min(length(q-vec2(-5.31,8.75)),length(q-vec2(4.81,.56))),length(q-vec2(-4.98,-7.81)));
    float edge=min(shore-2.56,10.43-abs(q.x));
    float spray=1.-smoothstep(.0,.46,edge+.26*(a.r-.41));
    c+=vec3(.171,.361,.416)*(.23+1.29*b.b)*spray;
    c+=vec3(.116,.337,.421)*(a.a+.69*b.a)*(.139*vein+.4*streak);
    c+=vec3(.681,.842,.97)*pow(max(0.,dot(light,normalize(vec3(-.1,.51,-1.)))),233.);
    gl_FragColor=vec4(c,1.);
  `,
      `
    vec2 q=space.xz;
    float moss=texture2D(brush,q*.091+vec2(.01*t,.004*t)).r;
    float wind=texture2D(brush,q.yx*.13+vec2(.008*t,.025*t)).a;
    vec3 shade=mix(vec3(.003,.008,.009),vec3(.036,.166,.093),smoothstep(.384,.814,moss*.57+wind*.51));
    gl_FragColor=vec4(shade+vec3(.031,.042,.032)*wind,1.);
  `,
      `
    vec2 uv=space.xz*.081;
    vec4 first=texture2D(brush,uv+vec2(.017,-.023)*t);
    vec4 soot=texture2D(brush,uv*3.25+first.rb*.47+vec2(.012,.037)*t);
    vec4 raw=texture2D(roil,uv*1.62-(first.ba-.5)*.36+t*.016);
    float mass=soot.g*.25+first.a*.316+raw.r*.41;
    float cracks=1.-smoothstep(.007,.069,abs(mass-.481));
    vec3 c=mix(vec3(.037,.011,.008),vec3(.378,.065,.013),raw.a*.88);
    c+=vec3(1.68,.216,.009)*cracks*(.57+.68*first.r)+vec3(1.21,.51,.177)*cracks*cracks*soot.a;
    gl_FragColor=vec4(c,1.);
  `,
    ][k]
  );
  if (k === 0) {
    const mode = (fluid.uniforms.traced = { value: Number(budget.rays) });
    fluid.fragmentShader = 'uniform float traced;\n' + fluid.fragmentShader;
    c.dynamic.push(() => (mode.value = Number(budget.rays)));
  }
  fluid.transparent = false;
  fluid.depthWrite = true;
  const floor = panelLight(c, fluid, 0, [-0.447, -5.41, -2.73][k], 0, 24.8, 44.2, -PI / 2);
  floor.renderOrder = 1;
}
function depthFooting(v, x, z, r, shade) {
  const c = v.c,
    k = v.k;
  const p = group(v.floor, x, 0, z);
  const q = { x, z, r };
  depthInlay(c, v.inlays, x, z, r * 0.814);
  v.isles.push(q);
  const height = k === 1 ? 7 : 4;
  const dark = ['#38444a', '#493929', '#481d1c'][k];
  clad(cyl(p, dark, 0, -height * 0.5, 0, r * 0.93, r * 0.53, height, 16), k === 1 ? inlay.bark : inlay.cliff);
  clad(cyl(p, shade, 0, -0.201, 0, r, r * 0.987, 0.39, 32), k === 2 ? inlay.beam : inlay.marble);
  for (let j = 0; j < 22; j++) {
    const ledge = group(p);
    ledge.rotation.y = (j * TAU) / 22;
    box(ledge, j % 2 ? dark : shade, 0, -0.176, r - 0.196, r * 0.264, 0.332, 0.498);
    box(ledge, '#b6925e', 0, 0.012, r - 0.286, r * 0.092, 0.041, 0.171);
  }
  depthHoop(p, 0, -0.056, 0, r * 0.961, '#b38749').scale.z = 0.56;
  depthHoop(p, 0, 0.006, 0, r * 0.724, '#ae8b52').scale.z = 0.46;
  return q;
}
function depthSpan(v, a, b, r, ready) {
  const c = v.c,
    k = v.k;
  const length = dist(a, b);
  const pivot = group(c.root);
  if (k === 1) slopeGarden(pivot);
  const lane = group(pivot, (a.x + b.x) * 0.5, 0, (a.z + b.z) * 0.5);
  lane.rotation.y = angle(a, b);
  if (k === 0) {
    const n = Math.ceil(length / 0.73);
    for (let j = 0; j < n; j++) {
      const z = ((j + 0.5) / n - 0.5) * length;
      const slab = group(lane, 0, -0.149, z);
      clad(box(slab, j % 2 ? '#686758' : '#655f56', 0, 0, 0, r * 2, 0.276, length / n - 0.022), inlay.marble);
      for (const edge of [-1, 1]) {
        box(slab, '#bc9c63', (r - 0.167) * edge, 0.141, 0, 0.078, 0.028, length / n);
        box(slab, '#765038', r * edge, 0, 0, 0.091, 0.361, 0.236);
      }
    }
  } else if (k === 1) {
    for (let j = -3; j <= 3; j++) {
      const x = j * r * 0.298;
      const bough = [];
      for (let l = 0; l <= 9; l++) {
        const phase = l / 9;
        bough.push([
          x + 0.044 * sin(j * 0.876 + l),
          -0.175 + 0.023 * cos(3.12 * l + j),
          (phase - 0.5) * length,
        ]);
      }
      depthBough(lane, j % 2 ? '#563c28' : '#473c28', bough, 0.187, 16);
    }
    for (const s of [-1, 1]) {
      const edge = [];
      for (let j = 0; j <= 12; j++)
        edge.push([
          s * (r - 0.09 + 0.11 * sin(j * 1.29)),
          0.007 + 0.052 * sin(j * 1.82),
          length * (j / 12 - 0.5),
        ]);
      depthBough(lane, '#9a9c46', edge, 0.078, 17);
    }
  } else {
    for (const s of [-1, 1]) {
      clad(box(lane, '#291c28', r * s, -0.281, 0, 0.36, 0.717, length), inlay.beam);
      box(lane, '#d69a51', r * s, 0.081, 0, 0.151, 0.026, length);
    }
    const count = Math.ceil(length / 0.717);
    for (let i = 0; i < count; i++) {
      const z = length * ((i + 0.5) / count - 0.5);
      clad(
        box(lane, i % 2 ? '#724838' : '#503633', 0, -0.172, z, 2 * r, 0.313, length / count - 0.024),
        inlay.beam
      );
      for (const s of [-1, 1]) box(lane, '#ae7853', s * (r - 0.29), 0.009, z, 0.241, 0.054, 0.08);
    }
  }
  const model = bakeCraft(lane, 'vault');
  model.castShadow = false;
  const open = ready();
  const span = { a, b, r, root: lane, open, phase: open ? 1 : 0, ready };
  lane.visible = open;
  lane.position.y = open ? 0 : -2.87;
  v.spans.push(span);
}
function slopeGarden(p) {
  const rise = 0.109;
  p.position.y = 17.6 * rise;
  p.rotation.x = Math.atan(rise);
  p.scale.z = Math.hypot(1, rise);
}
function depthGallery(v) {
  const c = v.c,
    k = v.k,
    s = v.state;
  const p = c.bakeRoot;
  v.floor = group(p);
  v.inlays = group(c.root);
  if (k === 1) {
    slopeGarden(v.floor);
    slopeGarden(v.inlays);
  }
  const stone = ['#5a6164', '#716647', '#66545b'][k];
  const low = ['#25343b', '#2c342a', '#32232c'][k];
  const tone = c.door.gem;
  const r = rng(65491 + k);
  const focus = group(p, 0, c.height(0, -19.91), -20.73);
  const steel = '#86623d';
  const glacier = depthLight(c, tone);
  for (const side of [-1, 1]) {
    c.block(0, 22 * side, 12, 0.29, 21);
    c.block(12 * side, 0, 0.36, 22, 21);
    clad(box(p, low, 12.36 * side, 4.5, 0, 0.84, 24, 46), k === 1 ? inlay.bark : inlay.cliff);
    clad(box(p, low, 0, 4.5, 22.23 * side, 24.3, 24, 0.63), inlay.cliff);
    for (let i = 0; i < 7; i++) {
      const z = 18.3 - i * 6.08;
      const x = 11.46 * side;
      const h = c.height(x, z);
      const pier = group(p, x, h, z);
      const stonework = k === 1 ? inlay.bark : inlay.sandstone;
      clad(box(pier, stone, 0, 3, 0, 1.366, 20, 1.63), stonework);
      for (const y of [-1.71, 0.076, 5.4, 8.64]) {
        clad(box(pier, low, 0, y, 0, 1.632, 0.471, 1.971), stonework);
        box(pier, steel, 0, y + 0.239, 0, 1.67, 0.061, 1.982);
      }
      if (i < 6) {
        clad(rod(p, stone, [x, h + 6.71, z], [x * 0.57, h + 10.1, z], 0.442, 0.551, 7), stonework);
        clad(rod(p, low, [x * 0.57, h + 10.1, z], [0, h + 11.925, z], 0.551, 0.371, 7), stonework);
      }
      if (i % 2 === 0) {
        const beam = panelLight(c, glacier, x * 0.591, h + 5.1, z, 4.29, 13.23, 0.06, 0.337, 0.36 * side);
        beam.renderOrder = 2;
      }
      if (k === 0) {
        const body = group(p, x * 0.984, h + 7.502, z);
        cyl(body, '#35403d', 0, 0.011, 0, 1.321, 0.072, 6.698 + r() * 2.8, 7);
        body.rotation.z = side * 0.161;
      }
    }
    wallLamp(c, side * 3.21, c.height(0, 18.56) + 0.953, 18.56, '#efaa74', 1.16);
    wallLamp(c, side * 3.18, c.height(0, -17.5) + 1.16, -17.5, tone, 1.38);
  }
  clad(box(p, low, 0, 16.391, 0, 26, 1.27, 46), inlay.cliff);
  stoneArch(p, 0, c.height(0, 21.2), 21.2, 3.4, 3.39, stone, steel);
  stoneArch(focus, 0, 0, 0.164, 6.7, 7.61, stone, steel);
  depthClock(c, 0, c.height(0, -20) + 5.72, -20.24, 3.28, k);
  depthFloor(v);
  chamberDust(c, k, 353);
  depthFooting(v, 0, 17.6, 4.15, stone);
  depthFooting(v, 0, -17.92, 3.78, stone);
  if (k === 0) depthTide(v);
  else if (k === 1) depthGarden(v);
  else depthSmithy(v);
  if (k < 2) depthMoss(v);
  // The reward has one physical location and one journal flag, independent
  // of difficulty, re-entry, save or death outside the dungeon.
  const y = c.height(0, -17.92);
  const pedestal = group(p, 0, y, -17.92);
  clad(cyl(pedestal, stone, 0, 0.437, 0, 0.617, 0.977, 0.874, 11), inlay.marble);
  cyl(pedestal, steel, 0, 0.847, 0, 0.819, 0.783, 0.18, 16);
  c.block(0, -17.92, 0.67, 0.69, 1.02, 'prop');
  const prize = group(c.root, 0, y + 1.691, -17.92);
  depthHoop(prize, 0, 0, 0, 0.614, radiant(tone, 1), true);
  const crystal = mesh(
    prize,
    geo('depthJewel', () => new T.OctahedronGeometry(0.449)),
    radiant(tone, 2.1)
  );
  crystal.scale.set(0.463, 1.22, 0.463);
  const trophy = group(prize);
  if (k === 2) {
    crystal.scale.set(0.266, 0.278, 0.324);
    crystal.position.y = -0.271;
    for (const edge of [-1, 1]) {
      quad(
        trophy,
        edge === 1 ? '#f1d186' : '#b0c7d4',
        [0, -0.314, 0.058],
        [0.082 * edge, -0.314, 0],
        [0.042 * edge, 0.636, 0],
        [0, 0.951, 0.023]
      );
      rod(trophy, '#cf9a52', [0.0, -0.281, 0], [0.38 * edge, -0.199, 0], 0.049, 0.035, 9);
      rock(trophy, '#916341', 0.38 * edge, -0.199, 0, 0.033, 0.068, 0.054, 1);
    }
    cyl(trophy, '#704636', 0, -0.533, 0, 0.048, 0.053, 0.488, 9);
    rock(trophy, '#b89146', 0, -0.782, 0, 0.094, 0.111, 0.102, 1);
  } else {
    const tips = k === 1 ? 7 : 3;
    for (let i = 0; i < tips; i++) {
      const b = group(trophy);
      b.rotation.z = (TAU * i) / tips;
      if (k === 1) {
        for (const side of [-1, 1])
          quad(
            b,
            '#b9ac55',
            [0, 0.059, 0.081],
            [side * 0.109, 0.319, 0.176],
            [0, 0.658, 0.02],
            [0, 0.414, 0.274]
          );
      } else {
        depthHoop(b, 0, 0.35, 0.0, 0.144, '#b28753', true);
        rock(b, '#3b897b', 0, 0.367, 0.0, 0.067, 0.102, 0.067);
      }
    }
  }
  tailored(trophy, dye.gilt);
  const glow = c.glow(0, y + 1.702, -17.92, tone, 3.44, 0.656);
  c.dynamic.push((t) => {
    const age = t - (v.reveal ?? -100);
    prize.visible = glow.visible = s.step === 3 && (!s.won || age < 1.33);
    if (!prize.visible) return;
    const u = s.won ? smooth(0.254, 1.33, age) : 0;
    prize.rotation.y = t * 0.82 + u * TAU;
    const rise = sin(PI * u);
    const p = v.p;
    prize.position.set(
      p.x * u,
      mix(y + 1.714 + 0.099 * sin(2.64 * t), 1.264 + c.height(p.x, p.z), u) + rise * 1.51,
      mix(-17.92, p.z, u)
    );
    prize.scale.setScalar(1 - smooth(0.39, 1, u));
    glow.position.copy(prize.position);
    glow.scale.setScalar(3.44 + rise * 1.11);
    if (s.won && k === 2) crystal.material = radiant('#91ecff', 1.62);
  });
  const reach = { x: 0, z: -16.93 };
  v.mark('claim', reach, k === 2 ? 'Закалить клинок' : 'Взять · ' + v.lore.gift, 2.12);
  v.mark('return', reach, 'Подняться в храм', 2.41);
  const lever = group(p, -2.38, c.height(-2.38, 16.74), 16.74);
  clad(cyl(lever, '#6b5847', 0, 0.4, 0, 0.229, 0.346, 0.81, 11), inlay.sandstone);
  const hold = group(c.root, -2.38, c.height(-2.38, 16.74) + 0.817, 16.74);
  rod(hold, steel, [0, 0, 0], [0, 0.711, 0], 0.047, 0.064, 8);
  rock(hold, '#daa76a', 0, 0.744, 0, 0.162, 0.149, 0.162);
  tailored(hold, dye.gilt);
  const pilot = c.glow(-2.38, 0.961 + c.height(-2.38, 16.74), 16.74, tone, 0.871, 0.551);
  c.dynamic.push(() => {
    pilot.visible = !s.won;
    hold.rotation.z = s.calm ? -0.813 : 0.813;
  });
  c.block(-2.38, 16.74, 0.259, 0.258, 1.13, 'prop');
  v.mark('aid', { x: -2.38, z: 16.74 }, 'Утихомирить ловушки', 1.678);
}

// The Tide Weaver. Heavy locks have to be closed in order. The same
// crest used by the damage test is visible across the entire reservoir.
function depthTide(v) {
  const c = v.c,
    p = c.bakeRoot,
    s = v.state;
  depthSpan(v, vaultStart, tideIsles[1], 1.378, () => true);
  for (let i = 1; i <= 3; i++) {
    const q = tideIsles[i];
    depthFooting(v, q.x, q.z, 2.53, '#686556');
    depthSpan(v, q, tideIsles[i + 1], 1.317, () => s.step >= i);
    const x = q.x + 0.851 * Math.sign(q.x);
    clad(cyl(p, '#495967', x, 0.426, q.z, 0.431, 0.617, 0.856, 9), inlay.sandstone);
    const hand = group(c.root, x, 0.976, q.z);
    depthHoop(hand, 0, 0, 0, 0.592, '#c5863f');
    for (let j = 0; j < 8; j++) {
      const arm = group(hand);
      arm.rotation.y = (j * PI) / 4;
      rod(arm, '#946340', [0.0, 0, 0], [0.0, 0, 0.731], 0.047, 0.031);
      if (j % 2 === 1) cyl(arm, '#c58439', 0, 0.119, 0.521, 0.061, 0.081, 0.255, 8);
    }
    tailored(hand, dye.gilt);
    c.block(x, q.z, 0.49, 0.491, 1.36, 'prop');
    const rim = depthHoop(c.root, q.x, 0.068, q.z, 2.311, radiant(c.door.gem, 1.12));
    rim.scale.z = 0.482;
    const chain = group(c.root, q.x + 2.34 * Math.sign(q.x), 4.16, q.z);
    const plate = group(chain);
    cyl(plate, '#8a6242', 0, 0, 0, 0.619, 0.743, 2.81, 10);
    for (const y of [-1.32, -0.882, 0.911, 1.31]) cyl(plate, '#383c43', 0, y, 0, 0.767, 0.758, 0.119, 10);
    depthChain(plate, 0, 1.36, 0, 13);
    tailored(plate, dye.plate);
    const debt = c.glow(x, 1.372, q.z, c.door.gem, 2.03, 0.834);
    let fill = Number(s.step >= i),
      previous = v.time;
    c.dynamic.push((t) => {
      const dt = max(0, t - previous);
      previous = t;
      fill = mix(fill, Number(s.step >= i), 1 - Math.exp(-dt * 4.14));
      hand.rotation.y = fill * 5.68;
      chain.position.y = 4.61 - 4.04 * fill;
      debt.visible = s.step + 1 === i;
      rim.visible = s.step >= i;
    });
    v.mark('tide' + i, q, 'Закрыть затвор · ' + i, 2.024);
  }
  const water = roomPaint(
    c,
    `
    vec2 p=vec2(space.y*(-.141)-t*.757,space.x*.341+space.z*.241);
    vec4 warp=texture2D(roil,p*.533);
    vec4 beam=texture2D(roil,p*vec2(.81,2.312)+warp.rg*.122);
    float arc=sin(15.*p.y+19.*beam.b+4.117*warp.a);
    float lane=smoothstep(.176,.894,warp.a*.434+beam.b*.578+.138*arc);
    float white=(1.-smoothstep(.042,.199,at.y))*.774;
    vec3 body=mix(vec3(.013,.108,.18),vec3(.318,.719,.81),lane);
    float edge=smoothstep(.01,.126,min(at.x,1.-at.x)+.047*(warp.b-.477));
    gl_FragColor=vec4(body+white*.611,edge*(.27+.577*beam.b+white));
  `
  );
  for (const side of [-1, 1]) {
    for (const z of [-15, -9, -3, 3, 9, 15]) {
      const x = side * 10.52;
      const panel = panelLight(c, water, x, 4.573, z, 4.74, 10.12, 0.097, (-side * PI) / 2);
      panel.renderOrder = 1;
    }
    panelLight(c, water, side * 4.87, 5.602, -21.12, 2.94, 12.71, 0.163, 0);
    const flume = group(c.root, side * 8.871, 2.72, -15.63);
    const mill = group(flume);
    for (let i = 0; i < 13; i++) {
      const d = group(mill);
      d.rotation.z = (i * TAU) / 13;
      box(d, '#734938', 0, 1.743, 0, 0.131, 3.37, 0.24);
      box(d, '#a5783e', 0, 3.388, 0, 1.01, 0.179, 1.85);
      box(d, '#a5783e', 0, 1.93, 0.071, 0.231, 0.271, 0.339);
    }
    for (const z of [-0.681, 0.681]) depthHoop(mill, 0, 0, z, 3.241, '#392f31', true);
    cyl(mill, '#8d562b', 0, 0, 0, 0.383, 0.425, 2.28, 18).rotation.x = PI / 2;
    tailored(mill, dye.plate);
    c.dynamic.push((t) => (flume.rotation.z = side * t * 0.326));
    rod(p, '#4f4140', [side * 8.871, 2.72, -21.8], [side * 8.871, 2.72, -15.96], 0.34, 0.34, 8);
  }
  const bell = group(c.root, 0, 10.831, -13.981);
  bronzeBell(bell, 2);
  bell.scale.setScalar(2.66);
  depthChain(p, 0, 10.87, -13.98, 6.34);
  c.dynamic.push((t) => (bell.rotation.x = sin(((t - s.zero) * TAU) / 7.86) * 0.256));
  const crest = roomPaint(
    c,
    `
     vec4 a=texture2D(roil,space.xz*.188+vec2(.022,.27)*t);
     vec4 b=texture2D(roil,vec2(space.x*.072,at.y*.369-t*.431)+a.rb*.059);
     float safe=min(min(length(space.xz-vec2(-5.31,8.75)),length(space.xz-vec2(4.81,.56))),length(space.xz-vec2(-4.98,-7.81)));
     float ledge=smoothstep(2.49,2.721,safe)*smoothstep(4.14,4.29,length(space.xz-vec2(0.,17.6)));
     float m=abs(at.y-.5-.19*(a.a-.47));
     float peak=1.-smoothstep(.005,.133,m);
     float cap=(1.-smoothstep(.09,.37,m))*(.42+.417*b.b);
     gl_FragColor=vec4(mix(vec3(.032,.624,.793),vec3(.969,1.18,1.24),peak)+.33*b.a,max(peak,cap)*ledge);
  `
  );
  const crestGeo = new T.PlaneGeometry(23.6, 3.91, 56, 16),
    position = crestGeo.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const k = crestGeo.attributes.uv.getY(i) - 0.5;
    position.setZ(i, 0.371 * Math.exp(-k * k * 52) + 0.093 * sin(position.getX(i) * 4.119));
  }
  v.wave = new T.Mesh(crestGeo, crest);
  v.wave.rotation.x = -PI * 0.5;
  v.wave.position.y = 0.019;
  v.wave.renderOrder = 3;
  v.wave.visible = false;
  c.root.add(v.wave);
}
function depthPetal(c, q, color, awaken) {
  const y = c.height(q.x, q.z);
  const ward = group(c.root, q.x, y, q.z);
  const calyx = group(ward);
  for (let i = 0; i < 11; i++) {
    const p = group(calyx);
    p.rotation.y = (TAU * i) / 11;
    const col = i % 2 ? '#a18343' : '#5e7945';
    const l = i % 2 ? 0.84 : 1.121;
    const start = [0, 0.055, 0.034],
      end = [0, 0.902 * l, 0.93 * l];
    for (const s of [-1, 1]) {
      const mid = [s * 0.241 * l, 0.59 * l, 0.69 * l];
      quad(p, col, start, mid, end, [0, 0.393 * l, 0.577 * l]);
      rod(p, '#b29a53', mid, end, 0.017, 0.007, 5);
    }
  }
  tailored(calyx, dye.gilt);
  const seed = mesh(
    ward,
    geo('leaf-seed', () => new T.IcosahedronGeometry(0.359, 1)),
    radiant(color, 1.51)
  );
  seed.scale.set(0.61, 1.49, 0.61);
  const spokes = depthHoop(ward, 0, 1.37, 0, 0.638, radiant(color, 0.97), true);
  const shine = c.glow(q.x, y + 1.468, q.z, color, 2.73, 0.367);
  let value = Number(awaken()),
    prev = 0;
  c.dynamic.push((t) => {
    const live = awaken();
    value = mix(value, Number(live), 1 - Math.exp(-max(0, t - prev) * 3.27));
    prev = t;
    calyx.scale.set(0.469 + value * 0.801, 1.314 - value * 0.697, 0.469 + value * 0.801);
    seed.position.y = 0.776 + value * 0.72 + 0.108 * sin(t * 2.02);
    seed.rotation.y = t * 0.94;
    spokes.visible = shine.visible = live;
    spokes.rotation.y = t * 0.537;
  });
}
function depthGarden(v) {
  const c = v.c,
    k = v.k,
    s = v.state,
    p = c.bakeRoot;
  const active = (i) => s.direction === i || !!(s.mask & (1 << i));
  depthFooting(v, leafHub.x, leafHub.z, 2.55, '#767045');
  depthSpan(v, vaultStart, leafHub, 1.457, () => true);
  v.thorns = [];
  const light = depthLight(c, '#e7fd74');
  const beam = group(c.root, leafHub.x, c.height(0, leafHub.z) + 2.96, leafHub.z);
  const hub = group(beam);
  const sun = mesh(
    hub,
    geo('solarPrism', () => new T.OctahedronGeometry(0.661)),
    radiant('#fff18a', 1.889)
  );
  sun.scale.set(0.72, 1.192, 0.72);
  for (let i = 0; i < 3; i++) {
    const ring = depthHoop(
      hub,
      0,
      0,
      0,
      0.831 + i * 0.097,
      radiant(i === 1 ? '#877740' : '#c29955', 0.673),
      true
    );
    ring.rotation.set(0.13 + i * 0.89, i * 0.764, 0);
  }
  depthChain(p, 0, beam.position.y + 0.772, leafHub.z, 13.224);
  const bar = mesh(
    beam,
    geo('lightVein', () => new T.CylinderGeometry(0.035, 0.058, 1, 7)),
    radiant('#f5ffac', 2.423)
  );
  bar.rotation.x = PI / 2;
  v.mark('sun', leafHub, 'Повернуть призму', 2.3);
  let current = s.direction,
    previous = 0;
  for (let i = 0; i < 3; i++) {
    const q = leafShrines[i],
      side = i === 0 ? -1 : i === 2 ? 1 : 0;
    const height = c.height(q.x, q.z);
    depthFooting(v, q.x, q.z, 2.271, '#666341');
    depthSpan(v, leafHub, q, 1.219, () => active(i));
    depthPetal(c, q, '#deed70', () => !!(s.mask & (1 << i)));
    v.mark('seed' + i, q, 'Разбудить семя', 1.971);
    const node = group(p, q.x, height, q.z);
    for (let j = -1; j <= 1; j++) {
      if (!side && j === 0) continue;
      const xx = (side || j) * 1.949,
        zz = side ? j : -1.571;
      depthBough(
        node,
        '#654224',
        [
          [xx * 0.51, -6.14, zz * 0.51],
          [xx * 0.87, 1.922, zz * 0.93],
          [xx + 0.42, 3.468, zz - 0.474],
          [xx * 0.61, 6.223, zz * 0.762],
          [xx * 0.16, 8.56, zz * 0.3],
          [xx + 0.46, 13.58, zz],
        ],
        0.227 + 0.051 * j,
        17
      );
    }
    if (side) c.block(q.x + side * 1.793, q.z, 0.524, 1.347, 9);
    else for (const s of [-1, 1]) c.block(q.x + s * 1.67, q.z - 1.22, 0.481, 0.597, 8);
    panelLight(c, light, q.x, height + 4.89, q.z, 3.66, 11.38, 0.079, 0.18, 0.21 * (side || 1));
    const x = q.x * 0.5,
      z = 0.5 * (q.z + leafHub.z),
      y = c.height(x, z);
    const spikes = group(c.root, x, y, z);
    for (let j = 0; j < 14; j++) {
      const a = j * 2.399;
      const h = 0.921 + 0.571 * sin(a * 2);
      cyl(spikes, '#702e24', 0.836 * sin(a), h * 0.5, 0.831 * cos(a), 0.012, 0.159, h, 6);
      rock(spikes, '#c26c42', 0.831 * sin(a), h * 0.142, 0.836 * cos(a), 0.16, 0.17, 0.18);
    }
    tailored(spikes, dye.hide);
    const cue = depthHoop(c.root, x, y + 0.139, z, 1.061, radiant('#fd6433', 1.58));
    v.thorns.push({ x, z, y, spikes, cue });
  }
  depthSpan(v, leafShrines[1], vaultDais, 1.462, () => s.step === 3);
  c.dynamic.push((t) => {
    const dt = max(0, t - previous);
    previous = t;
    current = mix(current, s.direction, 1 - Math.exp(-8.5 * dt));
    hub.rotation.set(t * 0.211, -t * 0.717, t * 0.163);
    beam.rotation.y = PI * 1.5 - (current * PI) / 2;
    const dist = 8 + 2.76 * (1 - abs(current - 1));
    bar.scale.y = dist;
    bar.position.z = dist * 0.5;
    const rise = -0.109 * cos(beam.rotation.y) - 1.127 / dist;
    bar.position.y = 0.5 * dist * rise - 0.151;
    bar.rotation.x = PI / 2 - Math.atan(rise - 0.034);
    beam.visible = s.step < 3;
  });
  // A broken nave swallowed by two great banyans, with hanging roots,
  // an overhead crown and a column of light slanting through the leaves.
  const r = rng(18871);
  const mat = new T.MeshLambertMaterial({
    map: botany.leaves,
    color: '#789e4a',
    alphaTest: 0.281,
    side: T.DoubleSide,
  });
  (c.releases ??= []).push(mat);
  const canopy = instances(
    c.root,
    geo('leaf-crown', () => new T.PlaneGeometry(1, 1)),
    mat,
    748,
    false
  );
  const inst = new T.Object3D();
  for (const side of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const x = side * (9.233 + r() * 1.043),
        z = i * 4.74 - 16;
      const branch = [
        [x, -5, z],
        [x * 0.89, 1, z - 0.688],
        [x, 5.48, z + 0.482],
        [x * 0.681, 8.326, z - 0.177],
        [x * 0.292, 10.881, z + 0.279],
        [x * -0.24, 12.841, z + 1.083],
      ];
      depthBough(p, '#50321e', branch, 0.507, 16);
      const end = branch[3];
      for (let j = 0; j < 4; j++) {
        const dx = end[0] + side * (1.1 - r() * 3),
          dz = end[2] + r() * 2.358;
        const bottom = 2.44 + r() * 4.848;
        depthBough(
          p,
          '#4e5830',
          [
            [end[0], end[1], end[2]],
            [dx, end[1] + 0.15, dz],
            [dx + 0.13, bottom + 0.46, dz - 0.169],
            [dx - 0.062, bottom, dz - 0.26],
          ],
          0.052,
          9
        );
      }
      for (let j = 0; j < 43; j++) {
        const f = 2 + r() * 3.7;
        const t = Math.floor(f),
          b = branch[t],
          a = branch[Math.min(t + 1, 5)];
        inst.position.set(
          mix(b[0], a[0], f - t) + (r() - 0.5) * 3.01,
          mix(b[1], a[1], f - t) + (r() - 0.5) * 1.48,
          mix(b[2], a[2], f - t) + (r() - 0.5) * 4.59
        );
        inst.scale.set(1.298 + r() * 1.441, 1.4 + r() * 1.44, 1);
        inst.rotation.set(r() * PI, r() * TAU, r() * 2);
        inst.updateMatrix();
        canopy.setMatrixAt(canopy.count++, inst.matrix);
      }
    }
  }
}

function depthSmithy(v) {
  const c = v.c,
    s = v.state,
    p = c.bakeRoot;
  const bronze = '#c78b52',
    iron = '#482c2d',
    coal = '#2b2130',
    clay = '#985039';
  depthSpan(v, vaultStart, vaultDais, 3.582, () => true);
  v.hammers = [];
  v.pistons = [];
  const billet = () => {
    const body = group(c.root);
    box(body, radiant('#ff7033', 2.37), 0, 0, 0, 0.128, 0.822, 0.162);
    for (const side of [-1, 1])
      box(body, radiant('#ffe396', 1.9), side * 0.066, 0.117, 0, 0.029, 0.537, 0.027);
    return body;
  };
  v.carry = group(c.root);
  const tongs = group(v.carry);
  for (const side of [-1, 1]) {
    const end = [side * 0.043, -0.084, 0.345];
    rod(tongs, coal, [side * 0.017, 0.031, -0.087], end, 0.022, 0.024, 7);
    rod(tongs, bronze, end, [side * 0.071, -0.141, 0.451], 0.028, 0.037, 7);
  }
  cyl(tongs, bronze, 0, -0.042, 0.177, 0.042, 0.041, 0.077, 8).rotation.z = PI / 2;
  tailored(tongs, dye.plate);
  const carried = billet();
  v.carry.add(carried);
  carried.scale.setScalar(0.75);
  carried.rotation.x = PI * 0.39;
  carried.position.set(0, -0.107, 0.431);
  v.carry.visible = false;
  const stock = group(p, 0, 0, 12.6);
  clad(cyl(stock, iron, 0, 0.306, 0, 0.624, 0.891, 0.657, 9), inlay.sandstone);
  cyl(stock, bronze, 0, 0.642, 0, 0.721, 0.716, 0.137, 12);
  const fresh = billet();
  fresh.position.set(0, 0.841, 12.6);
  fresh.rotation.z = 1.51;
  c.dynamic.push(() => (fresh.visible = !s.step));
  c.block(0, 12.6, 0.61, 0.57, 0.77, 'prop');
  v.mark('take', { x: 0, z: 12.95 }, 'Взять раскалённую заготовку', 2.19);
  for (const [i, q] of stormAnvils.entries()) {
    const die = group(p, q.x, 0, q.z);
    for (const [y, r1, r2, h, tint] of [
      [0.12, 0.81, 0.921, 0.283, coal],
      [0.398, 0.432, 0.671, 0.334, iron],
      [0.661, 0.62, 0.436, 0.173, clay],
      [0.811, 0.633, 0.65, 0.162, bronze],
    ])
      cyl(die, tint, 0, y, 0, r1, r2, h, 8);
    const bar = billet();
    bar.position.set(q.x, 0.987, q.z);
    bar.rotation.z = 1.58;
    const ring = depthHoop(c.root, q.x, 0.094, q.z, 2.069, radiant('#ff622a', 1.71));
    const ram = group(c.root, q.x, 4.34, q.z);
    for (const side of [-1, 1]) {
      const x = q.x + Math.sign(q.x) * 1.598;
      const z = q.z + 1.507 * side;
      clad(box(p, coal, x, 3.98, z, 0.721, 10.2, 0.71), inlay.sandstone);
      for (const y of [0.88, 5.86, 7.194]) box(p, bronze, x, y, z, 0.873, 0.314, 0.826);
      box(p, iron, q.x, 8.26, z, 6.13, 1.094, 0.511);
      depthChain(p, q.x + 1.75 * side, 8.58, q.z + side, 7.81);
    }
    for (const y of [1.04, 5.784, 8.61]) {
      box(ram, coal, 0, y, 0, 1.474, 0.236, 1.384);
      box(ram, bronze, 0, y + 0.122, 0, 1.498, 0.064, 1.395);
    }
    cyl(ram, iron, 0, 6.29, 0, 0.524, 0.55, 11.76, 13);
    box(ram, iron, 0, 0.349, 0, 1.81, 1.622, 1.627);
    box(ram, bronze, 0, -0.438, 0, 1.84, 0.127, 1.643);
    for (const sign of [-1, 1]) {
      for (let j = -2; j <= 2; j++) rock(ram, '#d29a59', 0.32 * j, 0.183, sign * 0.828, 0.061, 0.078, 0.08);
      box(ram, '#c36632', sign * 0.687, 0.274, 0, 0.191, 1.41, 1.644);
    }
    tailored(ram, dye.plate);
    c.block(q.x, q.z, 0.694, 0.662, 1.17, 'prop');
    v.hammers.push({ ...q, bar, ring, ram });
    v.mark('die' + (i + 1), q, 'Положить под молот · ' + (i + 1), 2.183);
  }
  for (const [x, z] of [
    [-0.44, 10.34],
    [1.37, 3.73],
    [-1.17, -0.621],
    [0.52, -9.772],
    [-1.52, -13.35],
  ]) {
    clad(cyl(p, coal, x, 0.013, z, 1.08, 1.08, 0.116, 22), inlay.cliff);
    for (let i = -3; i <= 3; i++) box(p, '#795342', x + i * 0.256, 0.082, z, 0.109, 0.093, 2 - 0.092 * i * i);
    const ring = depthHoop(c.root, x, 0.119, z, 1.13, radiant('#ff8f24', 2.22));
    const jet = kindle(c.root, x, 0.09, z, 1.82, 1.724, 'vent', x + z);
    v.pistons.push({ x, z, jet, ring });
  }
  const curtain = roomPaint(
    c,
    `
    vec2 uv=vec2((space.x+space.z)*.371,space.y*.051+t*.183);
    vec4 veins=texture2D(roil,uv+texture2D(brush,uv*.533).gb*.127);
    float slag=smoothstep(.486,.623,veins.r*.52+veins.b*.423);
    float edge=smoothstep(0.,.111,min(at.x,1.-at.x));
    vec3 steel=mix(vec3(.664,.084,.013),vec3(2.21,.743,.196),veins.a*1.061);
    gl_FragColor=vec4(steel*(1.-slag*.834),edge*.924);
  `
  );
  for (const side of [-1, 1]) {
    for (const z of [-14, -6, 1.5, 9.3, 16]) {
      const x = side * 9.63;
      panelLight(c, curtain, x, 2.871, z, 4.227, 12.973, 0.0, (-side * PI) / 2);
      const furnace = group(p, x, 9.54, z);
      box(furnace, '#3a2022', 0, 0, 0, 3.235, 1.247, 4.61);
      for (const gap of [-2.11, 2.11]) {
        const xx = x - 0.862 * side;
        clad(box(p, '#452825', xx, 3.713, z + gap, 0.764, 12.817, 0.731), inlay.sandstone);
        for (let j = 0; j < 5; j++) {
          box(p, bronze, xx, 1.934 * j, z + gap, 0.817, 0.156, 0.941);
        }
      }
      c.glow(side * 8.04, 1.37, z, '#ff7323', 4.133, 0.378);
    }
    for (const z of [-12.4, 2.99, 16.23]) {
      const wheel = depthClock(c, side * 5.871, 3.284, z, 2.794, 2);
      wheel.rotation.y = (-side * PI) / 2;
      cylinderAxle(p, side, z);
    }
  }
  function cylinderAxle(parent, side, z) {
    clad(
      rod(parent, '#60352d', [side * 5.742, 3.284, z], [side * 11.632, 3.284, z], 0.354, 0.356, 11),
      inlay.beam
    );
    for (let i = 0; i < 4; i++)
      cyl(parent, bronze, side * (6.17 + i * 0.713), 3.284, z, 0.566, 0.568, 0.221, 11).rotation.z = PI / 2;
  }
  const water = roomPaint(
    c,
    `
      vec4 a=texture2D(roil,at*1.637+t*.083);
      vec4 b=texture2D(roil,at.yx*.82-a.gb*.074-t*.084);
      if(length(at-.5)>.49) discard;
      gl_FragColor=vec4(mix(vec3(.028,.147,.221),vec3(.391,.987,1.),b.g*a.r+.376),.941);
  `
  );
  panelLight(c, water, 0, c.height(0, -17.92) + 0.965, -17.92, 1.38, 1.38, -PI * 0.5);
}

// The sanctuary seal and its two floor inlays also work in the original
// guardian battle. The colour and cue distinguish a trap from a counter.
function upperSanctum(v) {
  const c = v.c,
    k = v.k;
  vaultShaft(v);
  if (k === 0) {
    depthInlay(c, c.root, 0, 10.484, 2.124);
    depthInlay(c, c.root, 0, 2.89, 1.452);
  } else if (k === 1) {
    for (const q of petals.slice(0, 3)) depthInlay(c, c.root, q.x, q.z, 1.841);
    depthInlay(c, c.root, 0, 12, 2.09);
  } else {
    depthInlay(c, c.root, 0, 15.318, 1.742);
    depthInlay(c, c.root, 0, 4.598, 1.384);
  }
  depthClock(c, 0, 7.152, 1.827, 2.38, k);
  const hue = c.door.gem;
  const p = c.bakeRoot;
  v.locks = [];
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 1.174,
      y = 4.968 + (i === 1 ? 0.149 : 0);
    const seat = group(p, x, y, 1.735);
    depthHoop(seat, 0, 0, 0, 0.339, '#be9566', true);
    const pin = mesh(
      c.root,
      geo('depthLocket', () => new T.OctahedronGeometry(0.27)),
      radiant(hue, 1.289),
      x,
      y,
      1.83
    );
    pin.scale.set(0.681, 1.056, 0.723);
    const halo = c.glow(x, y, 1.962, hue, 1.51, 0.39);
    v.locks.push({ pin, halo });
  }
  const stripe = depthLight(c, hue);
  const altar = depthClock(c, 0, 6.79, -20.16, 3.884, k);
  const lower = group(c.root, 0, 5.771, -20.127);
  const color = ['#eac579', '#aec673', '#f49041'][k];
  depthHoop(lower, 0, 0.792, 0, 2.08, radiant(color, 1.125), true);
  panelLight(c, stripe, 0, 6.931, -18.971, 4.317, 12.61);
  const seal = mesh(
    lower,
    geo('vaultKing', () => new T.IcosahedronGeometry(0.948, 1)),
    radiant(hue, 0.741),
    0,
    0.792,
    0
  );
  seal.scale.set(0.61, 0.997, 0.673);
  for (const s of [-1, 1]) {
    depthChain(p, 2.784 * s, 7.118, 1.734, 5.68);
    depthChain(p, 4.035 * s, 4.112, -20.122, 8.47);
    const x = s * 4.641,
      z = -11.367,
      y = c.height(x, z);
    const base = group(p, x, y, z);
    for (let i = 0; i < 12; i++) {
      const ring = group(base);
      ring.rotation.y = (i * TAU) / 12;
      box(ring, '#b68a52', 0, 0.027, 1.217, 0.117, 0.054, 0.321);
    }
    const ring = depthHoop(c.root, x, y + 0.086, z, 1.069, radiant(hue, 1.32));
    const glimmer = c.glow(x, y + 0.738, z, hue, 2.217, 0.44);
    const ray = panelLight(c, stripe, x, y + 1.441, z, 2.46, 3.44);
    const label = ['Дать отбой', 'Стянуть корни', 'Опустить грозовой молот'][k];
    const glyph = group(c.root, 0, y + 0.02, 0);
    depthInlay(c, glyph, x, z, 1.29);
    const mark = c.marker({ x, z }, label, 'depth', 1.364, 'resonate');
    c.dynamic.push((t) => {
      const lit = v.available(mark.data);
      ray.visible = glimmer.visible = ring.visible = lit;
      if (lit) ring.scale.setScalar(1.041 + 0.083 * sin(t * 4.54));
    });
  }
  v.counter = depthHoop(c.root, 0, 0.046, 0, 1, radiant(hue, 1.991));
  v.curse = depthHoop(c.root, 0, 0.046, 0, 1, radiant('#ff6339', 1.643));
  v.counter.visible = v.curse.visible = false;
  v.altar = altar;
  v.prism = seal;
  if (k === 0) {
    const bass = group(c.root, 0, 11.999, 4.069);
    bronzeBell(bass, 0);
    bass.scale.setScalar(2.076);
    c.dynamic.push((t) => (bass.rotation.x = 0.267 * sin(t * 1.062)));
    sunbeams(c, 0);
  }
  if (k === 1) {
    v.vines = [];
    for (const side of [-1, 1]) {
      const vine = group(c.root, side * 2.41, 0, 1.436);
      for (let i = 0; i < 5; i++) {
        const limb = group(vine);
        const n = 0.717 * i,
          z = 0.096 * sin(n);
        const reach = side * (2.716 - 0.19 * i);
        depthBough(
          limb,
          i % 2 ? '#574126' : '#4b4526',
          [
            [0.417 * side, -0.2, 0.386 * n],
            [0.112 * side, 1.82 + n * 0.27, z],
            [-0.661 * side, 2.743 + n * 0.36, z + 0.148],
            [-1.316 * side, 3.228 + n * 0.323, z - 0.088],
            [-reach, 3.832 + n * 0.174, z - 0.168],
          ],
          0.123 + 0.017 * i,
          11
        );
        for (let l = 0; l < 7; l++) {
          const f = l / 7;
          const x = -f * reach;
          rock(
            limb,
            l % 2 ? '#acc24c' : '#436631',
            x,
            2.494 + f * 1.52 + n * 0.161,
            z + 0.026,
            0.168,
            0.091,
            0.052
          ).rotation.z = side * 0.661;
        }
      }
      bakeCraft(vine, 'vault');
      v.vines.push(vine);
    }
  }
  if (k === 2) {
    v.tethers = [];
    for (let i = 0; i < 2; i++) {
      const x = i ? 5 : -5;
      const rig = group(c.root, x, 0, 0);
      depthChain(rig, 0, 1.465, 0, 7.49);
      cyl(rig, '#824130', 0, 2.26, 0, 0.283, 0.279, 0.245, 8);
      tailored(rig, dye.plate);
      v.tethers.push(rig);
      const tube = group(p, x, 7.586, 9.631);
      box(tube, '#321f20', 0, 0, 0, 0.581, 0.891, 15.8);
      for (let j = 0; j < 9; j++) box(tube, '#ad6b45', 0, 0, -7.39 + j * 1.81, 0.691, 1.01, 0.211);
    }
  }
}
VaultJourney.prototype.drawUpper = function (t, dt) {
  const c = this.c,
    j = c.progress;
  const target = -12.91 + 19.55 * smooth(-4, 3, this.p.z);
  c.ambient.position.z = mix(c.ambient.position.z, target, 1 - Math.exp(-dt * 3.7));
  let count = 0;
  if (this.k === 0) count = j.notes.length;
  else if (this.k === 1) {
    while (count < 3 && j.turns[count] === sunTurns[count]) count++;
  } else count = Number(j.stones[0] === weights[0]) + Number(j.stones[1] === weights[1]);
  for (const [i, q] of this.locks.entries()) {
    q.pin.visible = q.halo.visible = j.unlocked || i < count;
    q.pin.rotation.y = t * 0.63;
  }
  this.prism.rotation.y = t * 0.62;
  this.prism.visible = !j.done;
  this.altar.visible = !j.done;
  if (this.vines) {
    const curl = j.unlocked ? 1 : 0;
    for (const [i, q] of this.vines.entries())
      q.rotation.z = mix(q.rotation.z, curl * (i ? -0.967 : 0.967), 1 - Math.exp(-dt * 3.48));
  }
  if (this.tethers) for (let i = 0; i < 2; i++) this.tethers[i].position.z = c.slabs[i].body.position.z;
};
VaultJourney.prototype.backlash = function (o) {
  const k = this.k;
  this.pulse = { x: o.x, z: o.z, t: this.time, friendly: false };
  this.noteFor(k === 0 ? 'Ложная нота · перепрыгните волну' : 'Пробуждение корней · смените позицию', 1.34);
};
VaultJourney.prototype.rebound = function () {
  const p = this.p;
  const o = this.c.objects.find((q) => q.data === 'resonate' && dist(p, q) < q.r + 0.02);
  if (!o) return;
  this.pulse = { x: o.x, z: o.z, t: this.time, friendly: true };
  this.nextRing = this.time + 7.1;
  ui.audio.play('pulse');
  this.noteFor('Печать сорвана · держите хранителя в круге', 1.33);
};
VaultJourney.prototype.advanceUpper = function () {
  const q = this.pulse;
  if (!q) return;
  const dt = this.time - q.t;
  const active = q.friendly ? this.counter : this.curse;
  const radius = clamp((dt - 0.37) * 5.683, 0.137, 7.43);
  this.counter.visible = this.curse.visible = false;
  if (dt > 1.69) {
    this.pulse = null;
    return;
  }
  active.visible = true;
  active.position.set(q.x, this.c.height(q.x, q.z) + 0.139, q.z);
  active.scale.set(radius, radius, 0.786);
  if (q.hit || dt < 0.372) return;
  const target = q.friendly ? this.g.s.entities.find((n) => n.keeper && n.hp > 0) : this.p;
  if (!target || abs(dist(q, target) - radius) > 0.416) return;
  q.hit = true;
  if (q.friendly) {
    this.g.damage(target, 32, false, this.p, 'ring');
    if (target.hp > 0) target.stun = max(target.stun || 0, 1.79);
    this.g.spark(target, this.c.door.gem, 15);
    this.noteFor('Пробой · хранитель оглушён', 1.59);
  } else if (!this.relieved) this.takeHit(7, 'Обратная волна');
};

// Inlaid mosaics follow the floor, including the sloping sections of the
// garden. A single small generated texture per temple is shared by all
// of its seals. Cut marks are put in the paint, rather than drawn as HUD.
function depthInlay(c, parent, x, z, r) {
  if (!c.enamel) {
    const map = canvas(512, 512),
      a = map.getContext('2d'),
      k = c.door.theme;
    a.translate(256, 256);
    const black = '#1c2021',
      bronze = '#b58746',
      gold = '#ebce86',
      opal = ['#629a9e', '#94a356', '#bf583a'][k];
    const draw = (color, width) => {
      a.strokeStyle = color;
      a.lineWidth = width;
      a.stroke();
    };
    const circle = (size, color, width, from = 0, to = TAU) => {
      a.beginPath();
      a.arc(0, 0, size, from, to);
      draw(color, width);
    };
    const loop = (count, fn) => {
      for (let i = 0; i < count; i++) {
        a.save();
        a.rotate((i * TAU) / count);
        fn(i);
        a.restore();
      }
    };
    const line = (points, width, col) => {
      a.beginPath();
      for (const q of points) a.lineTo(...q);
      draw(col, width);
    };
    circle(204, black, 73);
    circle(204, bronze, 65);
    circle(204, black, 54);
    for (const t of [147, 159, 173, 233, 244]) circle(t, t === 159 ? opal : gold, t === 244 ? 3 : 4);
    loop(24, (i) => {
      const h = i % 2 === 0;
      line(
        [
          [-26, 184],
          [0, 219],
          [26, 184],
        ],
        3,
        h ? opal : bronze
      );
      line(
        [
          [-26, 221],
          [0, 190],
          [26, 221],
        ],
        3,
        h ? bronze : gold
      );
      a.fillStyle = h ? gold : opal;
      a.fillRect(-3, 201, 6, 6);
      a.fillRect(-2, 147, 4, 18);
    });
    loop(k === 0 ? 3 : k === 1 ? 7 : 4, (i) => {
      const l = k === 0 ? 39 : 24;
      a.beginPath();
      a.moveTo(0, -16);
      a.bezierCurveTo(-l - 26, -55, -l, -96, 0, -136);
      a.bezierCurveTo(l, -96, l + 26, -55, 0, -16);
      a.fillStyle = black;
      a.fill();
      draw(bronze, 4);
      if (k === 0) {
        for (const h of [57, 77, 97]) {
          a.beginPath();
          a.moveTo(-27, -h);
          a.quadraticCurveTo(0, -h - 15, 27, -h);
          draw(opal, 4);
        }
      } else if (k === 1) {
        line(
          [
            [0, -31],
            [0, -118],
          ],
          4,
          opal
        );
        for (const h of [54, 75, 96])
          line(
            [
              [-15, -h],
              [0, -h + 14],
              [15, -h],
            ],
            4,
            gold
          );
      } else {
        line(
          [
            [0, -116],
            [-18, -66],
            [5, -70],
            [0, -42],
            [19, -89],
            [-5, -86],
            [0, -116],
          ],
          5,
          opal
        );
      }
    });
    circle(21, black, 31);
    circle(32, gold, 4);
    circle(7, opal, 11);
    const r = rng(1989 + k);
    a.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 1200; i++) {
      const x = 512 * r() - 256,
        y = 512 * r() - 256;
      a.globalAlpha = 0.094 + r() * 0.641;
      line(
        [
          [x, y],
          [x + r() * 7.6, y + 6 * (r() - 0.3)],
        ],
        r() * 3.2,
        black
      );
    }
    const tex = new T.CanvasTexture(map);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = lowDetail ? 1 : 4;
    const m = (c.enamel = new T.MeshStandardMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      metalness: 0.18,
      roughness: 0.693,
      opacity: 0.93,
    }));
    (c.releases ??= []).push(m, tex);
  }
  const obj = mesh(
    parent,
    geo('depthInlay', () => new T.PlaneGeometry(2, 2)),
    c.enamel,
    x,
    0.023,
    z
  );
  obj.castShadow = false;
  obj.rotation.x = -PI * 0.5;
  obj.scale.setScalar(r);
  obj.renderOrder = 2;
}
function depthMoss(v) {
  const c = v.c;
  const r = rng(672515);
  const moss = escarpment(c);
  for (const side of [-1, 1]) {
    for (let j = 0; j < 13; j++) {
      const z = -20.23 + 3.36 * j;
      const height = 1.517 + r() * 2.36;
      const x = side * (10.73 - 0.66 * r());
      moss.add(
        v.k === 0 ? 'ledge' : 'moss',
        x,
        c.height(x, z) - 1.7,
        z,
        3.22,
        height,
        1.563,
        PI * 0.5,
        '#989a7b'
      );
      if (v.k === 0) {
        const h = 1.381 + r() * 3.76;
        moss.add('granite', x, 6.847, z, 3.194, h, 1.632, PI * 0.5, '#8d999f', 0.071 * r(), 0.201 * r());
      }
    }
  }
  if (v.k === 1) {
    const foliage = lowDetail ? geo('fieldSprig', fieldSprig) : geo('sprig', makeSprig);
    const fern = instances(c.root, foliage, vertexMat, 156, false);
    const tmp = new T.Object3D();
    for (const q of v.isles) {
      for (let j = 0; j < (lowDetail ? 23 : 12); j++) {
        const a = TAU * r(),
          d = (0.764 + 0.242 * r()) * q.r;
        const x = q.x + d * sin(a),
          z = q.z + d * cos(a);
        const h = c.height(x, z);
        const tag = r() > 0.5 ? 'moss' : 'scree';
        if (j % 4 === 0) moss.add(tag, x, h - 0.089, z, 0.727, 0.326, 0.477, a, '#a9bc75');
        tmp.position.set(x, h - 0.042, z);
        tmp.scale.setScalar(0.523 + r() * 0.517);
        tmp.rotation.y = a;
        tmp.updateMatrix();
        fern.setMatrixAt(fern.count++, tmp.matrix);
      }
    }
  }
  moss.flush();
}
