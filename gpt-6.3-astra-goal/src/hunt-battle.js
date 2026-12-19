'use strict';
// All gameplay data (including attack progress and burning grass) lives
// on the creature in the save. The view can be rebuilt at any point.
const chimeStage = {
  arrive: 4.968,
  inhale: 1.589,
  breath: 1.709,
  circle: 2.484,
  fall: 1.128,
  down: 4.916,
  lunge: 1.067,
  claw: 0.981,
  leap: 1.514,
  rage: 2.571,
  shower: 2.11,
  embers: 1.184,
  fallen: 6.432,
};
const ashRange = 31;
function lureDragon(g) {
  if (bellChallenge(g) !== 'dragon' || !g.mount) return;
  const s = g.s,
    p = g.p,
    side = p.z > chimeHill.z ? 1 : -1;
  const n = g.spawn(
    {
      x: -side * 9.6,
      z: chimeHill.z + side * 21.57,
      species: 2,
      dragon: true,
      boss: true,
      final: true,
      awake: true,
      mode: 'arrive',
      age: 0,
      clock: 0,
      side,
      lift: 9.436,
      moves: 0,
      stun: 0,
      ward: 3,
      fury: false,
      aimId: -1,
      targetX: side * 2.974,
      targetZ: chimeHill.z + side * 10.34,
      scars: [],
      grounds: 0,
      rings: 0,
      shots: 0,
      rams: 0,
      mended: false,
    },
    4,
    'beast'
  );
  n.hp = n.maxHp = 819;
  n.yaw = angle(n, p);
  s.bossActive = true;
  s.weather.left = max(60, s.weather.left);
  g.focus = null;
  g.lockedEnemy = n;
  g.immune = max(2.48, g.immune);
  g.s.hunt.summoned = true;
  p.resonance = 100;
  g.mount.face = angle(g.mount, n);
  g.mount.pace = max(64, g.mount.pace);
  n.fromX = n.x;
  n.fromZ = n.z;
  n.fromY = n.lift;
  s.weather.flash = 0.28;
  ui.audio.play('bell');
  ui.audio.play('resonance');
  g.say('ashDuel');
  g.save(false);
}
function dragonAir(n) {
  return ['arrive', 'inhale', 'breath', 'circle', 'leap', 'rage', 'shower', 'embers'].includes(n.mode);
}
function dragonAimHeight(n) {
  return (n.lift || 0) + (n.mode === 'down' ? 1.731 : dragonAir(n) ? 3.82 : 2.36);
}
function onTheHill(g) {
  return !!(g.hunt && !inside && g.s.bossActive && !g.s.hunt.slain && dist(chimeHill, g.p) < 38);
}
class DragonHunt {
  constructor(g, n) {
    this.g = g;
    this.n = n;
    this.view = new HuntView(n);
  }
  get scene() {
    const { wing } = this.view;
    return { root: this.view.root, body: wing.body, rig: wing.rig };
  }
  objective() {
    const { g, n } = this;
    if (g.s.hunt.slain) return;
    const away = dist(g.p, chimeHill) > ashRange;
    const name = n.dead
      ? 'Углекрыл пал'
      : away
        ? 'Вернитесь к звоннице'
        : dragonAir(n)
          ? 'Сбейте Углекрыла'
          : n.mode === 'fall'
            ? 'К земле!'
            : 'Разите Углекрыла';
    let text;
    if (n.dead) text = 'Слышите звон? Искра зовёт своё стадо.';
    else if (away) text = 'Дракон кружит над холмом. Ива ждёт у колокола.';
    else if (['rage', 'shower', 'embers'].includes(n.mode))
      text = g.mount
        ? 'Ждите падения огненных глыб. Прорывайтесь между кругами рывком X.'
        : 'Пеплопад! Покиньте красные круги или сделайте перекат X перед ударом.';
    else if (n.mode === 'arrive') text = 'На вдохе ударьте в бубенец клавишей Z. Берегитесь огня на траве.';
    else if (n.mode === 'inhale' || n.mode === 'breath')
      text =
        g.p.resonance >= 50
          ? 'Нажмите Z или стреляйте в светящуюся пасть. Отойдите от огненной полосы.'
          : 'Откройте лук клавишей 2 и стреляйте в светящуюся пасть. Каждый выстрел сбивает чешуйку.';
    else if (dragonAir(n)) text = 'Уходите от пламени. Следите за пастью дракона.';
    else if (n.mode === 'lunge' || n.mode === 'claw')
      text = g.mount
        ? 'Уйдите из красного круга или прорвитесь рывком X.'
        : 'При вспышке уходите перекатом X.';
    else
      text = g.mount
        ? 'Наведите корован на дракона и нажмите X для тарана. Бейте, пока он на земле.'
        : 'J — серия ударов. На сломанной стойке подойдите к голове и нажмите E.';
    return {
      name,
      text,
      where: away ? chimeHill : n,
      tag: g.s.practice ? 'Тренировка у звонницы' : n.fury ? 'Последний выдох' : 'Охота на Углекрыла',
    };
  }
  start(mode) {
    const { g, n } = this;
    n.mode = mode;
    n.clock = 0;
    n.act = null;
    n.targets = null;
    n.bypass = false;
    n.aimId = -1;
    n.windup = 0;
    n.delay = 0;
    n.fromX = n.x;
    n.fromZ = n.z;
    n.fromY = n.lift;
    const a = g.actors.get(n);
    if (a) clearMarks(a);
    if (mode === 'inhale') {
      this.markBreath();
      ui.audio.sample('growl', 0.534, 0.741);
      if (!n.fury && n.grounds === 0) g.say('ashRing', true);
    } else if (mode === 'breath') {
      n.shed = 0;
      ui.audio.sample('flame', 0.746, 0.855);
      ui.audio.rustle(668, 1.639, 0.437);
    } else if (mode === 'circle' || mode === 'rage' || mode === 'leap') {
      const v = angle(chimeHill, g.p);
      // Sweep the outer edge, leaving the overhead bell and roof clear.
      const theta =
        dist(chimeHill, g.p) > 3
          ? v + (n.moves % 2 ? 0.674 : -0.741)
          : (n.side > 0 ? 0 : PI) + (n.moves % 2 ? 0.437 : -0.647);
      n.targetX = chimeHill.x + 11.75 * sin(theta);
      n.targetZ = chimeHill.z + 11.75 * cos(theta);
      if (mode !== 'circle' || !n.ward) n.ward = n.fury ? 4 : 3;
      n.open = n.stun = n.breakage = 0;
      if (mode === 'rage') {
        n.fury = true;
        n.ward = 4;
        n.mended = false;
        g.s.weather.flash = 0.621;
        g.p.resonance = max(50, g.p.resonance);
        g.say('ashFury');
        ui.audio.play('thunder');
      }
      ui.audio.sample('snarl', 0.571, 0.69);
    } else if (mode === 'down') {
      n.grounds++;
      n.lift = n.ward = 0;
      n.spent = false;
      n.open = 0;
      n.stun = 0;
      n.breakage = 0;
      n.rammed = false;
      g.spark(n, '#ffbc53', 19);
      g.say('ashBreak', true);
      ui.audio.play('bump');
      ui.audio.rustle(137, 0.63, 0.321);
    } else if (mode === 'shower') {
      n.act = 'rainfire';
      n.bypass = true;
      n.delay = n.windup = chimeStage.shower;
      const p = g.p;
      const aim = angle(n, p);
      n.targets = [{ x: p.x, z: p.z, radius: 2.12 }];
      for (let j = 0; j < 4; j++) {
        const d = aim + PI * 0.469 + j * PI * 0.5;
        n.targets.push({ x: p.x + sin(d) * 4.56, z: p.z + cos(d) * 4.56, radius: 1.58 });
      }
      ui.audio.sample('flame', 0.562, 0.693);
    } else if (mode === 'lunge') {
      n.act = 'sweep';
      n.bypass = true;
      n.windup = n.delay = chimeStage.lunge;
      n.targets = [{ x: n.x, z: n.z, radius: n.fury ? 6.34 : 5.51 }];
      ui.audio.sample('snarl', 0.733, 0.731);
    } else if (mode === 'fallen') {
      n.lastPose = rememberWyrm(this.view.wing);
      n.struckAt = n.age;
      if (ui.audio.lineCode === 'ashFury') ui.audio.stopSpeech();

      n.dead = 0.001;
      n.lift = 0;
      n.ward = n.open = n.stun = 0;
      n.scars.length = 0;
      g.p.kills++;
      g.s.beastBook |= 4;
      clearBurn(g);
      g.p.bleed = 0;
      g.immune = chimeStage.fallen + 0.374;
      g.lockedEnemy = null;
      if (g.focus === n) g.focus = null;
      ui.audio.sample('growl', 0.856, 0.531);
      ui.audio.rustle(241, 2.53, 0.344);
      g.spark(n, '#ffc851', 31);
    }
  }
  markBreath() {
    const { n, g } = this,
      p = g.p;
    const yaw = angle(n, p) + (n.moves % 2 ? 0.514 : -0.219);
    const w = n.fury ? 4.769 : 3.875;
    n.lineX = p.x;
    n.lineZ = p.z;
    n.laneX = cos(yaw) * w;
    n.laneZ = -sin(yaw) * w;
    n.act = 'scorch';
    n.windup = n.delay = chimeStage.inhale;
    n.bypass = true;
    const targets = (n.targets = []);
    for (let i = -3; i <= 3; i++) {
      const a = i / 3;
      targets.push({ x: p.x + a * n.laneX, z: p.z + a * n.laneZ, radius: n.fury ? 1.521 : 1.221 });
    }
  }
  jetPoint() {
    const n = this.n;
    const k = (n.moves % 2 ? -1 : 1) * (2 * smooth(0.147, 1.472, n.clock) - 1);
    const x = n.lineX + k * n.laneX,
      z = n.lineZ + k * n.laneZ;
    return { x, z, y: surface(x, z) + 0.184 };
  }
  heatAt(q, y, top, width) {
    const { n, g } = this;
    if (!onTheHill(g) || q === n || n.dead || n.waiting) return 0;
    let hot = 0;
    for (const patch of n.scars) {
      const heat = scarStrength(patch);
      const r = (n.fury ? 1.219 : 0.986) * heat + width;
      if (heat > 0.11 && abs(y - patch.y) < 1.192 && dist(q, patch) < r) hot = max(hot, heat * 27);
    }
    if (n.mode === 'breath' && n.clock > 0.195 && n.clock < 1.614) {
      const a = this.jetPoint();
      const vx = n.x - a.x,
        vz = n.z - a.z;
      const u = clamp(((q.x - a.x) * vx + (q.z - a.z) * vz) / max(0.001, vx * vx + vz * vz), 0, 1);
      const py = mix(a.y, surface(n.x, n.z) + dragonAimHeight(n), u);
      if (
        py > y - 1.01 &&
        py < top + 1.06 &&
        Math.hypot(q.x - a.x - vx * u, q.z - a.z - vz * u) < 1.11 + width
      )
        hot = max(hot, 69);
    }
    return hot;
  }
  ring() {
    const { n, g } = this;
    if (!onTheHill(g) || n.hp <= 0 || n.waiting || !dragonAir(n)) return false;
    if (!this.window()) {
      if (n.mode !== 'shower') ui.notify('Дождитесь вдоха · пасть вспыхнет', 1.361);
      return true;
    }
    if (g.p.resonance < 50) {
      ui.notify('Мало звона · цельтесь в пасть из лука', 1.36);
      return true;
    }
    n.rings++;
    g.p.resonance -= 50;
    this.ground();
    return true;
  }
  window() {
    return this.n.mode === 'inhale' || this.n.mode === 'breath';
  }
  ground() {
    const { g, n } = this;
    g.immune = max(0.576, g.immune);
    n.ward = 0;
    const aim = angle(g.p, n);
    const low = dist(n, g.p);
    const gap = clamp(low, 4.33, 6.48);
    // Choose a clear landing point between the columns and the player.
    let best = Infinity;
    for (let j = 0; j < 30; j++) {
      const a = aim + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * 0.184;
      const x = g.p.x + gap * sin(a),
        z = g.p.z + gap * cos(a),
        q = { x, z };
      if (dist(q, chimeHill) > 13.74 || world.near(x, z, 1.17) || !world.clear(g.p, q, 0.237)) continue;
      const cost = j + max(0, 4.68 - dist(q, chimeHill)) * 1.639;
      if (cost < best) {
        n.targetX = x;
        n.targetZ = z;
        best = cost;
      }
    }
    if (!Number.isFinite(best)) {
      n.targetX = 0.231;
      n.targetZ = chimeHill.z + n.side * 8.398;
    }
    this.start('fall');
    ui.audio.play('resonance');
    ui.audio.play('bell');
    g.spark(g.p, '#5ffddd', 20);
  }
  hit(value, player, kind) {
    const { n, g } = this;
    if (n.hp <= 0 || n.mode === 'fall' || !onTheHill(g)) return;
    if (dragonAir(n)) {
      if (kind !== 'shot' || !player) return;
      if (this.window()) {
        n.shots++;
        n.ward = max(0, n.ward - 1);
        g.p.resonance = min(100, g.p.resonance + 14);
        ui.number(n, n.ward ? 'Чешуя −1' : 'Крылья связаны');
        ui.audio.play('resonance');
        g.spark(n, '#ee9e49', 4);
        if (!n.ward) this.ground();
      } else ui.number(n, 'Чешуя');
      return;
    }
    if (!['down', 'lunge', 'claw'].includes(n.mode)) return;
    const charge = kind === 'charge';
    if (charge) {
      if (n.rammed) return;
      n.rammed = true;
      n.rams++;
      value *= 1.614 * (g.saga?.book.choices[2] === 'gift' ? 1.4 : 1);
    }
    if (player) {
      if (kind === 'shot') value *= 0.826;
      if (kind === 'execute') value = max(value, 121);
      if (kind === 'crush' || kind === 'riposte') value *= 1.248;
      if (n.open > 0 && kind !== 'execute') value *= 1.243;
      else if (n.mode === 'down' && !n.spent) {
        n.breakage =
          (n.breakage || 0) +
          (charge ? 66 : kind === 'shot' ? 9 : kind === 'crush' ? 51 : kind === 'ring' ? 38 : 28);
        if (n.breakage >= resolveLimit(n)) {
          n.open = 2.237;
          n.stun = 2.237;
          n.spent = false;
          g.duel.label('Чешуя расколота', 'strong', 1.49);
        }
      }
      g.p.resonance = min(100, g.p.resonance + (charge ? 17 : kind === 'shot' ? 6 : 9));
      if (g.p.wounds.arm === 1) value *= 0.64;
    } else value *= 0.363;
    const limit = n.fury ? 0 : Math.ceil(n.maxHp * 0.5);
    const amount = min(max(0, n.hp - limit), max(1, Math.round(value)));
    n.hp -= amount;
    if (!amount) return;
    n.reaction = 0.311;
    if (player) ui.number(n, amount);
    g.spark(n, charge ? '#fbde85' : '#dc5926', charge ? 17 : 6);
    ui.audio.play('hit');
    if (n.hp <= 0) this.start('fallen');
    else if (!n.fury && n.hp <= limit) this.start('rage');
  }
  finish() {
    const { g, n } = this,
      s = g.s;
    if (s.hunt.slain) return;
    s.hunt.slain = s.finished = true;
    const bed = this.view.remains?.end;
    if (bed) s.hunt.scar = { x: bed.x, z: bed.z, radius: 3.78 };
    s.bossActive = false;
    s.hunt.result = {
      rings: n.rings,
      shots: n.shots,
      charges: n.rams,
      groundings: n.grounds,
      time: n.struckAt ?? n.age,
    };
    s.weather.season = 4;
    s.weather.left = 120;
    g.p.health = g.p.maxHp;
    g.p.stam = 100;
    g.p.wounds = { arm: 0, eye: 0, leg: 0 };
    g.p.potions += 2;
    clearBurn(g);
    n.looted = true;
    g.say('ashAfter', true);
    if (g.saga) g.say(g.saga.ending(), true);
    if (!s.won) g.win();
    else {
      g.p.gold += 100;
      ui.audio.play('victory');
      g.save(false);
      ui.open('victory');
    }
  }

  tick(dt) {
    const { g, n } = this,
      p = g.p;
    g.s.hunt.rise = min(2.1, n.age);
    if (n.dead) {
      const old = n.clock;
      n.clock += dt;
      n.dead += dt;
      n.age += dt;
      if (!g.s.hunt.slain) {
        if (old < 0.949 && n.clock >= 0.949) {
          ui.audio.play('bump');
          g.spark(n, '#f48c37', 17);
          g.say('ashDead');
        }
        if (n.clock >= chimeStage.fallen) this.finish();
      }
      return;
    }
    if (!onTheHill(g) || dist(p, chimeHill) > ashRange) {
      if (!n.waiting) {
        n.scars.length = 0;
        n.waiting = true;
        n.mode = 'circle';
        n.clock = 0;
        n.lift = 4.671;
        n.stun = n.open = 0;
        n.act = null;
        n.delay = 0;
        n.targets = null;
      }
      return;
    }
    if (n.waiting) {
      n.waiting = false;
      // Do not resume an unannounced hit when the rider returns.
      this.start('circle');
    }
    n.age += dt;
    n.reaction = max(0, (n.reaction || 0) - dt);
    const a = chimeStage[n.mode];
    n.clock = min(a, n.clock + dt);
    const k = n.clock / a,
      w = smooth(0, 1, k);
    n.open = max(0, (n.open || 0) - dt);
    n.stun = max(0, (n.stun || 0) - dt);
    if (n.delay > 0) n.delay = max(0, n.delay - dt);
    if (!n.open && (n.spent || n.breakage >= resolveLimit(n))) n.breakage = 0;
    if (g.s.hunt.oath && !n.mended && p.health < p.maxHp * 0.644 && dist(p, chimeHill) < 4.116) {
      n.mended = true;
      p.health = min(p.maxHp, p.health + 34);
      p.resonance = min(100, p.resonance + 21);
      clearBurn(g);
      ui.audio.play('heal');
      g.spark(p, '#8deabe', 12);
      ui.notify('Ива · +34 здоровья', 1.641);
    }
    for (let i = n.scars.length - 1; i >= 0; i--) {
      const f = n.scars[i];
      f.age += dt;
      if (f.age >= f.life) n.scars.splice(i, 1);
    }
    const approach = n.mode === 'arrive',
      turning = n.mode === 'circle' || n.mode === 'leap' || n.mode === 'rage';
    const dive = n.mode === 'fall';
    if (approach || turning || dive) {
      const t = dive ? w : w * 0.74 + 0.26 * k;
      const arc = turning ? 3.25 * sin(k * PI) : 0;
      if (turning) {
        const u0 = Math.atan2(n.fromX, n.fromZ - chimeHill.z);
        const u1 = Math.atan2(n.targetX, n.targetZ - chimeHill.z);
        const theta = turn(u0, u1, t);
        const r = mix(Math.hypot(n.fromX, n.fromZ - chimeHill.z), 11.75, t) + arc * 0.426;
        n.x = r * sin(theta);
        n.z = chimeHill.z + r * cos(theta);
      } else {
        n.x = mix(n.fromX, n.targetX, t);
        n.z = mix(n.fromZ, n.targetZ, t);
      }
      const up = turning ? sin(PI * k) : 0;
      n.lift = dive
        ? mix(n.fromY, 0, k ** 1.571)
        : mix(n.fromY, 3.51, w) + up * (n.mode === 'rage' ? 4.296 : 2.44);
      if (approach && n.clock - dt < 1.326 && n.clock >= 1.326) ui.audio.sample('growl', 0.677, 0.606);
    }
    if (!n.stun && n.mode !== 'lunge' && n.mode !== 'claw') {
      const bearing =
        n.mode === 'inhale' || n.mode === 'breath' ? Math.atan2(n.lineX - n.x, n.lineZ - n.z) : angle(n, p);
      const d = turn(n.yaw, bearing, 1) - n.yaw;
      const speed = dragonAir(n) ? 2.94 : 1.286;
      n.yaw += clamp(d * (1 - Math.exp(-dt * 4.769)), -dt * speed, dt * speed);
    }
    if (n.mode === 'breath' && n.clock >= 0.196 && n.clock <= 1.537) {
      const progress = smooth(0.154, 1.436, n.clock);
      if (progress * 6 + 0.08 >= n.shed && n.shed < 7) {
        const v = this.jetPoint();
        n.scars.push({ ...v, age: 0, life: n.fury ? 6.27 : 4.77 });
        if (n.scars.length > 14) n.scars.shift();
        n.shed++;
      }
    }
    if (k < 1) return;
    switch (n.mode) {
      case 'arrive':
      case 'circle':
      case 'leap':
      case 'rage':
        this.start(n.mode === 'rage' || (n.fury && n.mode === 'leap') ? 'shower' : 'inhale');
        break;
      case 'shower': {
        const p = g.p;
        let caught = false;
        for (const q of n.targets) {
          const y = surface(q.x, q.z);
          n.scars.push({ x: q.x, z: q.z, y: y + 0.164, age: 0, life: 5.33 });
          g.spark(q, '#fd9b47', 11);
          if (dist(p, q) < q.radius + 0.191 && p.lift < 1.46) caught = true;
        }
        if (caught) g.damage(p, 32, false, n, 'red');
        ui.audio.play('bump');
        ui.audio.rustle(268, 0.942, 0.442);
        g.s.weather.flash = max(0.281, g.s.weather.flash);
        this.start('embers');
        break;
      }
      case 'embers':
        this.start('inhale');
        break;
      case 'inhale':
        this.start('breath');
        break;
      case 'breath':
        n.moves++;
        this.start('circle');
        break;
      case 'fall':
        this.start('down');
        break;
      case 'down':
        if (n.open > 0 || n.stun > 0) {
          n.clock = a - 0.028;
          break;
        }
        this.start('lunge');
        break;
      case 'lunge': {
        const zone = n.targets[0];
        ui.audio.play('bump');
        if (dist(zone, p) < zone.radius + 0.264 && p.lift < 1.036)
          g.damage(p, n.fury ? 37 : 29, false, n, 'red');
        g.spark(n, '#e68644', 13);
        this.start('claw');
        break;
      }
      case 'claw':
        n.moves++;
        this.start('leap');
        break;
    }
  }
}
function scarStrength(f) {
  return smooth(-0.084, 0.228, f.age) * (1 - smooth(f.life * 0.636, f.life, f.age));
}
