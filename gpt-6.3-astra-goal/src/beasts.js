'use strict';
// Four native species. Their young live out in the valley, and the three
// temple guardians have an extra attack below half health.
const bestiary = [
  {
    name: 'Пещерный жнец',
    title: 'Вдова затопленных шахт',
    tint: '#c2bf5b',
    dark: '#26382c',
    light: '#fae688',
    hp: 136,
    bossHp: 381,
    speed: 2.35,
  },
  {
    name: 'Матёрый варг',
    title: 'Голодный князь',
    tint: '#bd7646',
    dark: '#463127',
    light: '#feff93',
    hp: 151,
    bossHp: 438,
    speed: 3.36,
  },
  {
    name: 'Пепельный змей',
    title: 'Страж горна',
    tint: '#ff6824',
    dark: '#80223c',
    light: '#ffef66',
    hp: 143,
    bossHp: 394,
    speed: 2.84,
  },
  {
    name: 'Рогатый изгнанник',
    title: 'Буран, Владыка грозы',
    tint: '#bc7f54',
    dark: '#392840',
    light: '#9adeff',
    hp: 192,
    bossHp: 849,
    speed: 4.44,
  },
];
function beastLabel(n) {
  if (n.dragon) return 'Углекрыл';
  const v = bestiary[n.species];
  return n.boss ? v.title : v.name;
}
function clearMarks(a) {
  if (!a.marks) return;
  for (const m of a.marks) recycleWarning(m);
  a.marks = null;
}
function trackDanger(n, a) {
  if (!n.delay || !n.targets || n.hp <= 0) {
    clearMarks(a);
    return;
  }
  if (!a.marks) a.marks = [foretell(n)];
  a.marks[0].material.uniforms.advance.value = clamp(1 - n.delay / n.windup, 0, 1);
}
function startBeastAttack(g, n, target, range) {
  n.moves = (n.moves || 0) + 1;
  const v = bestiary[n.species],
    power = n.boss,
    angry = power && n.hp < n.maxHp * 0.52;
  if (n.species === 0) n.act = n.moves % 2 ? 'bubble' : 'quake';
  if (n.species === 1) n.act = n.moves % 2 ? 'dash' : 'roots';
  if (n.species === 2) n.act = n.moves % 2 ? 'volley' : 'flame';
  if (n.species === 3) n.act = ['dash', 'thunder', 'quake', 'dash', 'volley'][n.moves % 5];
  if (range < 3.15 && n.act === 'dash') n.act = 'quake';
  n.aimId = target === g.p ? -1 : target.id;
  n.bypass = n.act === 'quake' || n.act === 'thunder' || n.act === 'flame' || (angry && n.act === 'roots');
  n.cued = false;
  n.yaw = angle(n, target);
  n.windup = n.delay = (n.act === 'volley' ? 0.81 : n.act === 'thunder' ? 1.52 : 1.046) * (angry ? 0.82 : 1);
  n.cool = n.delay + (power ? (angry ? 0.911 : 1.647) : n.moves % 3 === 1 ? 1.194 : 1.763);
  const r = power ? 1.37 : 1;
  const loc = (p, rad, dx = 0, dz = 0) => ({ x: p.x + dx, z: p.z + dz, radius: rad });
  if (n.act === 'dash') {
    n.targets = [];
    n.dashLength = min(12.2, range + 2.3);
    for (let i = 1; i <= n.dashLength; i += 1.61)
      n.targets.push(loc(n, 1.19 * r, sin(n.yaw) * i, cos(n.yaw) * i));
  } else if (n.act === 'quake') n.targets = [loc(n, 2.97 * r)];
  else if (n.act === 'volley' || n.act === 'bubble') n.targets = [loc(n, 1.13 * r)];
  else {
    n.targets = [loc(target, 1.82 * r)];
    if (power)
      for (let k = 0; k < (angry ? 6 : 3); k++) {
        const a = (TAU * k) / (angry ? 6 : 3) + n.moves * 1.7;
        n.targets.push(loc(target, angry ? 1.92 : 1.47, 4.3 * sin(a), 4.3 * cos(a)));
      }
  }
  if (dist(n, g.p) < 24) ui.audio.roar(n);
}
function castOrb(g, n, heading, target) {
  const v = bestiary[n.species],
    q = group(world.root);
  const y =
    surface(n.x, n.z) +
    [0.51, 1.17, 1.37, 1.91][n.species] * (n.boss ? [1.792, 1.72, 1.392, 1.818][n.species] : 0.91);
  q.position.set(n.x, y, n.z);
  const speed = n.species === 0 ? 5.71 : 8.45;
  const vy =
    ((walkingSurface(target.x, target.z) + 0.92 + (target.lift || 0) - y) * speed) / max(2, dist(n, target));
  const vel = vec(sin(heading) * speed, vy, cos(heading) * speed);
  const core = spit(q, n, vel);
  (g.orbs ??= []).push({ q, n, vel, core, ttl: 3.82 });
}
function advanceOrbs(g, dt) {
  recede(g, dt);
  for (let i = (g.orbs || []).length - 1; i >= 0; i--) {
    const orb = g.orbs[i],
      q = orb.q.position;
    orb.ttl -= dt;
    q.addScaledVector(orb.vel, dt);
    orb.core.rotation.y += dt * 4.7;
    orb.core.rotation.x += dt * 3.7;
    if (world.near(q.x, q.z, 0.073, q.y) || q.y < surface(q.x, q.z) + 0.06) orb.ttl = 0;
    const p = g.p;
    if (dist(p, q) < 0.89 && abs(q.y - walkingSurface(p.x, p.z) - p.lift - (g.mount ? 1.48 : 0.9)) < 1.14) {
      g.damage(p, orb.n.boss ? 16 : 9, false, orb.n);
      g.spark(p, bestiary[orb.n.species].tint, 5);
      orb.ttl = 0;
    }
    if (orb.ttl <= 0) {
      clearThrown(orb.q);
      g.orbs.splice(i, 1);
    }
  }
}
function beastHit(g, n, target) {
  const a = g.actors.get(n),
    info = bestiary[n.species],
    p = g.p;
  clearMarks(a);
  a.anim = 0.54;
  n.delay = 0;
  if (n.act === 'dash') {
    n.dash = n.dashLength / 12.4;
    n.collided = false;
    ui.audio.play('swing');
  } else if (n.act === 'bubble' || n.act === 'volley') {
    const amount = n.act === 'volley' ? (n.boss ? 2 : 1) : n.boss ? 1 : 0;
    for (let i = -amount; i <= amount; i++) castOrb(g, n, n.yaw + 0.254 * i, target);
    ui.audio.play('pulse');
  } else {
    if (dist(n, p) < 24) ui.audio.play('bump');
    let hit = new Set();
    for (const mark of n.targets) {
      if (dist(mark, p) < 25) standingWave(g, n, mark);
      g.spark(mark, info.tint, 6);
      for (const q of [p, ...g.s.entities]) {
        if (hit.has(q) || (q !== p && (g.hostile(q) || q.hp <= 0))) continue;
        if (dist(mark, q) < mark.radius + 0.157 && (q.lift || 0) < 0.74 && world.clear(n, q, 0.046)) {
          hit.add(q);
          g.damage(q, n.boss ? (n.species === 3 ? 25 : 19) : 12, false, n, n.bypass ? 'red' : 'enemy');
          if (q === p && !g.guard && !g.dodge) g.shake = 0.14;
        }
      }
    }
  }
}
function beastAI(g, n, a, dt) {
  const p = g.p,
    near = dist(n, p),
    spec = bestiary[n.species],
    close = n.boss ? 2.58 : 1.71;
  if (n.final && n.hp < n.maxHp * 0.51 && !n.fury) {
    n.fury = true;
    n.ward = 2;
    n.open = n.breakage = n.stun = n.delay = n.dash = 0;
    clearMarks(a);
    n.moves = 0;
    g.s.weather.flash = 0.89;
    g.p.resonance = min(100, g.p.resonance + 36);
    ui.audio.play('thunder');
    ui.notify('Буран в ярости · пробейте щит заново');
  }
  if (n.stun > 0) {
    n.stun -= dt;
    n.delay = n.dash = 0;
    clearMarks(a);
    return;
  }
  if (wardOff(g, n, dt)) return;
  if (n.keeper && !n.awake && p.z > -0.06 && n.hp === n.maxHp) return;
  if (near > 55 && !n.awake) return;
  let target = p,
    best = near;
  if (!n.boss)
    for (const other of g.s.entities) {
      if (!g.hostile(other) && other.hp > 0 && dist(n, other) < best) {
        target = other;
        best = dist(n, other);
      }
    }
  if (n.dash > 0) {
    const x = n.x,
      z = n.z,
      k = dt * 12.4;
    world.move(n, sin(n.yaw) * k, cos(n.yaw) * k, 0.533);
    n.dash -= dt;
    a.speed = Math.hypot(n.x - x, n.z - z) / max(0.00001, dt);
    if (Math.hypot(n.x - x, n.z - z) < 0.07 * k) {
      n.stun = 1.74;
      if (n.final) shatter(g, n, 2);
      n.dash = 0;
      g.spark(n, '#ffe467', 12);
      if (near < 18) ui.notify('Оглушение · атакуйте!');
    }
    if (!n.collided && best < close * 0.9 && !((target.lift || 0) > 0.941)) {
      n.collided = true;
      g.damage(target, n.boss ? 23 : 11, false, n);
    }
    return;
  }
  if (n.delay > 0) {
    n.delay -= dt;
    if (!n.cued && n.delay < 0.214 && target === p && n.act !== 'volley' && n.act !== 'bubble' && near < 14) {
      n.cued = true;
      n.cue = 0.24;
      g.duel.chord(n.bypass ? 'danger' : 'signal');
    }
    if (n.delay <= 0) {
      beastHit(g, n, target);
      n.cue = 0;
      n.bypass = false;
    }
    return;
  }
  if (best < 0.945 && best > 0.001) world.move(n, (n.x - target.x) * dt * 4.6, (n.z - target.z) * dt * 4.6);
  const view = n.keeper ? 38 : n.boss ? 30 : n.fight > 0 ? 25 : n.species === 1 && afterDusk(g) ? 14 : 10;
  if (best > view || (!n.boss && dist(n, n.origin) > 19 && n.fight <= 0)) {
    if (dist(n, n.origin) > 5) {
      g.steer(n, n.origin, spec.speed, 0.96, dt);
      n.awake = false;
    } else if (!n.boss && near < 35) {
      const u = g.s.time * 0.27 + n.id * 2.4,
        goal = { x: n.origin.x + sin(u) * 2.9, z: n.origin.z + cos(u) * 2.51 };
      if (world.clear(n, goal, 0.48)) g.steer(n, goal, 0.84, 0.869, dt);
    }
    return;
  }
  if (!n.awake) {
    n.awake = true;
    if (n.boss) ui.audio.roar(n);
  }
  const casting = n.species === 0 || n.species === 2;
  let attackRange = casting ? 11.32 : n.species === 3 ? 14.43 : 7.12;
  const visible = world.clear(n, target, 0.077);
  if (n.cool <= 0 && best < attackRange && visible) startBeastAttack(g, n, target, best);
  else if (!visible || best > max(close, casting ? 6.087 : 0))
    g.steer(n, target, spec.speed, close * 0.742, dt);
  else {
    n.yaw = turn(n.yaw, angle(n, target), 1 - Math.exp(-8 * dt));
    if (casting && best < 4.5) world.move(n, -sin(n.yaw) * dt * 1.08, -cos(n.yaw) * dt * 1.08, 0.392);
  }
}
function beastDeath(g, n) {
  clearMarks(g.actors.get(n));
  const s = g.s;
  if (n.boss) {
    g.p.gold += 38;
    g.p.potions++;
    ui.notify(beastLabel(n) + ' повержен · +38 золота');
    ui.audio.play('victory');
    if (n.keeper && inside) inside.progress.guardianDead = true;
    if (n.final) g.tales?.endBattle();
  } else {
    s.herbs++;
    if (n.nest != null && s.nests) s.nests[n.nest] = s.time + 137;
    if (dist(n, g.p) < 14) ui.notify('В сумку · целебная трава');
  }
  if (n.species === 3) g.p.stam = 100;
  g.spark(n, bestiary[n.species].tint, n.boss ? 19 : 8);
}

function shatter(g, n, num) {
  if (!n.ward) return;
  n.ward = max(0, n.ward - num);
  g.spark(n, '#7af6fe', 12);
  ui.audio.play('resonance');
  if (n.ward) {
    ui.notify('Остался один оберег');
    return;
  }
  n.delay = n.dash = 0;
  n.stun = 2.71;
  ui.notify('Щит разбит · Буран оглушён');
  clearMarks(g.actors.get(n));
}
