'use strict';
function duelName(n) {
  if (!n) return '';
  return (
    n.challenger?.title ||
    (n.species != null
      ? beastLabel(n)
      : n.elite
        ? captains[n.f]
        : n.hunter
          ? 'Ловчий'
          : n.type === 'bandit'
            ? 'Разбойник'
            : n.type === 'raid'
              ? 'Налётчик'
              : n.type === 'ambush'
                ? 'Дозорный'
                : ['Лесной стрелок', 'Ратник дворца', 'Чёрный страж', 'Странник', 'Изгой'][n.f])
  );
}
class Duel {
  constructor(g, reuse = null) {
    this.g = g;
    this.fx = reuse || new Exchanges(this);
    this.fx.duel = this;
    this.arts = new BladeArts(this);
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.draw = 0;
    this.pose = readySteel.slice();
    this.recoil = 0;
    this.brace = 0;
    this.shine = 0;
    this.streak = 0;
    this.keep = 0;
    this.link = 0;
    this.last = null;
    this.pinned = false;
    this.action = null;
    this.buffer = null;
    this.counter = 0;
    this.stepCD = 0;
    this.guardCD = 0;
    this.stagger = 0;
    this.chain = 0;
    this.hurt = 0;
    this.focus = null;
    this.view = null;
    this.sequence = 0;
    this.bestStreak = 0;
    this.events = {
      light: 0,
      heavy: 0,
      ripostes: 0,
      evades: 0,
      rolls: 0,
      parries: 0,
      broken: 0,
      finish: 0,
      blocks: 0,
      arts: 0,
      reflections: 0,
      refracts: 0,
      interrupts: 0,
      rebukes: 0,
    };
  }
  clear() {
    this.action = null;
    this.buffer = null;
    this.last = null;
    this.target = null;
    this.pinned = false;
    this.keep =
      this.link =
      this.draw =
      this.brace =
      this.recoil =
      this.shine =
      this.streak =
      this.chain =
      this.stagger =
      this.counter =
      this.hurt =
        0;
    this.focus = this.counterpart = null;
    this.guardCD = this.stepCD = this.guardTap = this.until = 0;
    this.g.combatRoll = this.g.quick = this.held = this.g.aiming = false;
    this.g.attackTime = this.g.hitPause = this.g.slow = this.g.cool = 0;
    this.g.dodge = this.g.sliding = this.g.combatPose = 0;
    this.resetGuard();
    this.view = null;
    this.g.lockTurn = 0;
    this.arts.clear();
    this.fx.clear();
  }
  label(text, which = 'plain', duration = 1.011) {
    this.call = text;
    this.kind = which;
    this.until = this.g.s.time + duration;
  }
  select(range, force = false) {
    const g = this.g,
      p = g.p;
    if (!range && force && !p.range) {
      if (this.action) return;
      this.pinned = this.draw < 0.56;
      this.keep = this.pinned ? 99 : 0;
      if (!this.pinned) {
        g.lockedEnemy = null;
        g.combatPose = 0;
      }
    } else {
      this.pinned = false;
      this.keep = range ? 0 : 3.1;
      if (range) this.buffer = null;
      p.range = range;
    }
  }
  blockTap() {
    const g = this.g;
    if (
      this.stagger > 0 ||
      g.dodge ||
      g.sliding ||
      g.p.gliding ||
      g.p.swimming ||
      g.p.dive ||
      g.travelMove ||
      this.action?.finish
    )
      return;
    this.guardTap = g.s.time + 0.217;
    // The gamepad reports the attack button before the trigger. Re-read
    // just this poll's explicit tap when both came down together.
    const same = this.buffer;
    if (
      same?.explicit &&
      !same.end &&
      !same.art &&
      same.at === g.s.time &&
      !g.mount &&
      (ui.keys.KeyJ || ui.keys.Heavy || ui.keys.Mouse0)
    ) {
      this.queue(same.move === 'heavy', true);
      return;
    }
    if (this.action && this.t >= max(0.411, this.action.hits[0])) this.cancel();
  }
  defend(k) {
    const g = this.g,
      p = g.p;
    const held = !!(k.Mouse2 || k.KeyF || this.guardTap > g.s.time);
    if (held && !this.held && this.guardCD <= 0) {
      this.guardCD = 0.36;
      g.guardStart = g.s.time;
    }
    this.held = held;
    g.guard =
      held &&
      p.wounds.arm !== 1 &&
      !this.action &&
      g.attackTime <= 0 &&
      p.stam > 2 &&
      !g.dodge &&
      !g.sliding &&
      !p.launch &&
      !p.gliding &&
      !p.swimming &&
      this.stagger <= 0;
    if (!g.guard) g.guardStart = -10;
    if (g.guard && !p.range) this.keep = max(this.keep, 0.91);
  }
  wantsDraw() {
    const g = this.g,
      p = g.p;
    if (this.action || this.buffer?.move === 'requiem') return true;
    if (
      p.range ||
      g.travelMove ||
      p.gliding ||
      p.swimming ||
      p.launch ||
      p.dance ||
      g.seatChange ||
      (g.dodge && !g.quick && !g.combatRoll) ||
      g.sliding ||
      g.scree
    )
      return false;
    if (g.mount) return !!(this.buffer || this.keep > 0 || g.guard);
    return !!(
      this.keep > 0 ||
      this.buffer ||
      this.pinned ||
      g.guard ||
      p.dive ||
      g.lockedEnemy?.hp > 0 ||
      g.s.trial
    );
  }
  queue(heavy = false, explicit = false, end = null) {
    const g = this.g;
    if (
      !end &&
      (g.p.range ||
        g.p.swimming ||
        g.travelMove ||
        g.p.launch ||
        g.p.dive ||
        g.sliding ||
        g.p.dance ||
        this.action?.finish)
    )
      return false;
    if (!end && !explicit && (this.buffer || (!g.mount && (ui.keys.KeyF || ui.keys.Mouse2)))) return false;
    if (!end && this.action && !explicit && this.t < 0.69) return false;
    if (!end && this.action && explicit && this.t < 0.241) return false;
    if (this.buffer?.move === 'requiem') return false;
    const art = !end && explicit ? this.arts.request(heavy) : null;
    if (art === false) {
      this.buffer = null;
      return false;
    }
    if (end) {
      g.p.range = false;
      g.guard = false;
      if (this.action && this.hitIndex) this.cancel();
      g.cool = 0;
    }
    this.buffer = {
      at: g.s.time,
      art,
      move: end ? 'requiem' : art ? art.key : heavy ? 'heavy' : 'light',
      expires:
        g.s.time +
        (art
          ? max(0.926, g.attackTime + 0.216)
          : this.draw < 0.99
            ? 0.931
            : g.combatRoll && this.counter > 0
              ? 0.779
              : 0.449),
      end,
      explicit,
    };
    this.keep = 4.18;
    g.p.stealth = false;
    return true;
  }
  get t() {
    return this.action ? clamp(1 - this.g.attackTime / this.g.attackDuration, 0, 1) : 0;
  }
  cycle(dt) {
    const g = this.g;
    for (const k of [
      'keep',
      'link',
      'recoil',
      'shine',
      'stagger',
      'counter',
      'stepCD',
      'guardCD',
      'chain',
      'hurt',
    ]) {
      const rate = k === 'recoil' ? 4.3 : k === 'shine' ? 3.97 : k === 'hurt' ? 2.87 : 1;
      this[k] = max(0, this[k] - dt * rate);
    }
    if (!this.chain) this.streak = 0;
    if (this.counter <= 0) this.counterpart = null;
    if (this.focus?.dead > 1.2) this.focus = null;
    if (this.buffer?.expires < g.s.time) this.buffer = null;
    if (this.action && !g.attackTime) this.action = null;
    if (g.travelMove || g.seatChange || g.p.swimming || g.p.dance || g.p.launch) {
      this.pinned = false;
      this.keep = 0;
      this.buffer = null;
    }
    if (this.buffer?.art && !this.arts.available()) this.buffer = null;
    if (this.action?.art && !this.arts.available()) this.cancel();
    const show = this.wantsDraw(),
      prev = this.draw;
    this.draw = clamp(this.draw + dt * (show ? (g.p.dive ? 4.867 : 1 / 0.577) : -1 / 0.681), 0, 1);
    if (show && prev < 0.247 && this.draw >= 0.247) this.chord('unsheathe');
    if (!show && prev > 0.27 && this.draw <= 0.27) this.chord('sheathe');
    if (!show && this.draw <= 0.001) this.draw = 0;
    this.brace = mix(this.brace, Number(!!g.guard), 1 - Math.exp(-22 * dt));
    if (!this.action) this.takeInput();
    if (this.action) this.swing(dt);
    this.arts.update(dt);
    this.fx.advance(dt);
  }
  takeInput() {
    const g = this.g,
      p = g.p;
    const buf = this.buffer;
    if (
      !buf ||
      this.draw < 0.992 ||
      this.stagger > 0 ||
      g.travelMove ||
      g.dodge > 0.061 ||
      g.sliding ||
      g.attackTime > 0 ||
      g.cool > 0 ||
      p.dive
    )
      return;
    const heavy = buf.move === 'heavy';
    if (g.guard && this.counter <= 0 && !buf.end && !buf.art) return;
    const active = this.link > 0;
    const prev = active ? this.last : null;
    const move = buf.art
      ? buf.art.key
      : buf.end
        ? 'requiem'
        : this.counter > 0
          ? 'riposte'
          : heavy
            ? prev === 'dawn'
              ? 'sweep'
              : prev === 'return'
                ? 'divide'
                : 'cleave'
            : prev === 'dawn'
              ? 'return'
              : prev === 'return'
                ? 'cross'
                : prev === 'cleave' || prev === 'sweep'
                  ? 'needle'
                  : 'dawn';
    const form = forms[move];
    if (buf.end && (!(buf.end.open > 0) || buf.end.hp <= 0 || buf.end.spent || dist(buf.end, p) > 3.98)) {
      this.buffer = null;
      return;
    }
    if (p.stam < form.stam) return;
    const follow = buf.art?.follow;
    if (
      follow &&
      (follow.hp <= 0 || !g.actors.has(follow) || dist(p, follow) > 4.78 || !world.clear(p, follow, 0.047))
    ) {
      this.buffer = null;
      this.arts.next = null;
      this.label('Цель ушла', 'block');
      return;
    }
    const target =
      buf.end ||
      follow ||
      (this.counter > 0 && this.counterpart?.hp > 0 && dist(p, this.counterpart) < 4.07
        ? this.counterpart
        : g.acquire(false));
    this.buffer = null;
    this.counter = 0;
    p.stam -= form.stam;
    this.resetGuard();
    g.aiming = false;
    g.didHit = false;
    this.move = move;
    this.last = move;
    this.link = 0;
    this.action = form;
    this.sequence++;
    this.hitIndex = 0;
    this.sounded = 0;
    this.pose = readySteel.slice();
    this.keep = 4.43;
    this.target = g.target = target;
    if (target) this.focus = target;
    p.dance = false;
    p.stealth = false;
    g.combo = move === 'return' ? 2 : move === 'cross' ? 0 : 1;
    g.combatPose = 2.29;
    g.attackDuration = form.dur * (p.wounds.arm === 1 ? 1.26 : 1);
    g.attackTime = g.attackDuration;
    g.cool = 0;
    this.facing = target ? angle(p, target) : g.mount ? p.yaw : g.s.yaw;
    if (!form.art) this.arts.next = null;
    if (form.art) this.arts.start(form, target, buf.art);
    else if (form.heavy) this.events.heavy++;
    else if (!form.finish && !form.counter) this.events.light++;
    if (form.counter) {
      this.events.ripostes++;
      this.label(form.label, 'answer');
      g.immune = max(g.immune, 0.311);
    }
    if (form.finish) {
      this.events.finish++;
      this.label(form.label, 'finish', 1.53);
      target.spent = true;
      target.open = target.stun = g.attackDuration + 0.138;
      target.delay = target.dash = 0;
      g.immune = max(g.immune, g.attackDuration + 0.183);
      this.chord('execute');
    }
  }
  resetGuard() {
    this.g.guard = false;
    this.brace = 0;
    this.g.guardStart = -1e5;
  }
  cancel() {
    if (!this.action) return;
    this.action = null;
    this.link = 0;
    this.last = null;
    this.buffer = null;
    this.g.attackTime = 0;
    this.g.cool = 0.071;
  }
  swing(dt) {
    const g = this.g,
      p = g.p,
      act = this.action;
    const before = this.t;
    g.attackTime = max(0, g.attackTime - dt);
    const t = this.t;
    const target = this.target;
    if (t < act.hits[0] + 0.014 && target?.hp > 0 && dist(p, target) < 4.8)
      this.facing = turn(this.facing, angle(p, target), 1 - Math.exp(-32 * dt));
    if (!g.mount) {
      p.yaw = turn(p.yaw, this.facing, 1 - Math.exp(-(act.finish ? 34 : 21) * dt));
      const meet = act.hits[0],
        slide = (smooth(0.049, meet, t) - smooth(0.049, meet, before)) * act.step;
      if (slide > 0.0001 && p.lift < 0.065) {
        const travel =
          target?.hp > 0 ? clamp(dist(p, target) - (target.boss ? 1.94 : 1.238), 0, slide) : slide * 0.561;
        const x = p.x,
          z = p.z;
        world.move(p, sin(p.yaw) * travel, cos(p.yaw) * travel);
        if (!inside) terrainStep(g, p, x, z, walkingSurface(x, z));
      }
    }
    if (act.art) this.arts.move(act, before, t);
    this.pose = sampleKeys(act.keys, t, this.pose);
    if (this.sounded < act.hits.length && t >= act.hits[this.sounded] - 0.136) {
      this.sounded++;
      this.chord(act.heavy || act.finish ? 'heave' : 'swing');
    }
    while (this.hitIndex < act.hits.length && t >= act.hits[this.hitIndex]) {
      if (act.art === 'knell') {
        this.hitIndex++;
        this.arts.startWave();
      } else this.contact(act, this.hitIndex++);
      g.didHit = true;
    }
    if (!g.attackTime) {
      this.link = act.finish ? 0 : 0.381;
      this.action = null;
      g.cool = act.finish ? 0.143 : 0;
      if (!target?.hp) g.target = null;
    }
  }
  contact(form, j) {
    const g = this.g,
      p = g.p,
      hitList = [];
    const angle0 = g.mount ? this.facing : p.yaw;
    for (const n of g.s.entities) {
      if (!g.hostile(n) || n.hp <= 0 || (form.finish && n !== this.target)) continue;
      const reach = form.reach + (n.boss ? 0.801 : n.species != null ? 0.388 : 0.15) + (g.mount ? 0.606 : 0);
      const dy = walkingSurface(n.x, n.z) + (n.lift || 0) - walkingSurface(p.x, p.z) - p.lift;
      if (
        dist(n, p) > reach ||
        abs(dy) > 2.082 ||
        cos(angle(p, n) - angle0) < cos(form.arc) ||
        !world.clear(p, n, 0.048)
      )
        continue;
      hitList.push(n);
    }
    for (const n of hitList) {
      const raw =
        (form.power + p.power * (form.hits.length > 1 ? 0.625 : 1)) *
        (form.finish ? (j === 0 ? 0.413 : 1.441) : 1);
      const value = raw * (g.s.time < (g.flurryEnd || 0) && !form.counter ? 1.51 : 1);
      const prior = n.hp;
      this.ricochet = false;
      g.damage(
        n,
        value,
        true,
        null,
        form.art ? 'art' : form.finish ? 'execute' : form.counter ? 'riposte' : form.heavy ? 'crush' : 'cut'
      );
      if (n.hp < prior && !this.ricochet) {
        this.chord(form.finish && j > 0 ? 'finish' : form.heavy ? 'crash' : 'cut');
        this.chain = 2.02;
        this.streak++;
        this.bestStreak = max(this.bestStreak, this.streak);
        this.shine = 1;
        this.feedback(
          n,
          form.finish && j > 0 ? 'finish' : form.heavy ? 'heavy' : form.counter ? 'counter' : 'light'
        );
      }
    }
    if (
      hitList.length &&
      !form.counter &&
      !form.finish &&
      !form.art &&
      !this.ricochet &&
      (this.kind !== 'break' || this.until < g.s.time)
    )
      this.label(form.label, form.heavy ? 'strong' : 'plain', 0.528);
  }
  chord(kind) {
    swordSound(kind);
  }
  feedback(n, kind) {
    const g = this.g;
    if (kind === 'reel' && n === g.p) this.arts.wounded();
    const impact = kind === 'finish' ? 0.036 : kind === 'heavy' || kind === 'counter' ? 0.018 : 0.008;
    g.hitPause = max(g.hitPause, impact);
    if (kind === 'finish') {
      g.slow = max(g.slow || 0, 0.379);
    }
    this.fx.hit(n, kind);
  }
}
