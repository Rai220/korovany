'use strict';
// Measure the column of water above the feet, not the distance to a
// river line. Decks are dry, and a glider high over a lake is airborne.
function immersion(q, depth = waterDepth(q.x, q.z)) {
  return max(0, min(depth, 1.14) - max(0, q.lift || 0));
}
function waterBound(g, q = g.mount || g.p) {
  return !inside && !q.flight && !q.launch && immersion(q) > 0.027;
}
function metWater(g, depth) {
  const p = g.p;
  const wet = immersion(p, depth);
  p.swimming = wet > 1.037;
  if (wet > 0.027 && !p.launch) {
    g.wantGlide = false;
    p.gliding = false;
    if (p.swimming) {
      g.sliding = 0;
      g.dodge = 0;
      g.quick = g.combatRoll = false;
    }
  }
  return wet;
}
function clearBurn(g) {
  const p = g.p;
  p.burning = p.heatTime = 0;
  g.hot = 0;
  if (g.cinders) g.cinders.visible = false;
}

// One damage volume per actual source, even though several tongues, a
// glow, ash and a lamp may all be used to draw a single fire.
function exposure(g, q) {
  const x = q.x,
    z = q.z;
  const rider = q === g.p && g.mount;
  const y = walkingSurface(x, z) + (q.lift || 0);
  const top = y + (rider ? 2.537 : 1.58);
  const width = rider ? 0.361 : 0.232;
  let peak = 0;
  const zone = (u, v, base, radius, height, heat) => {
    if (heat <= peak || base > top || base + height < y + 0.04) return;
    const r = radius + width;
    const dx = u - x,
      dz = v - z;
    if (dx * dx + dz * dz > r * r) return;
    const edge = smooth(r, r * 0.64, sqrt(dx * dx + dz * dz));
    const above = smooth(base + height, base + height * 0.539, y);
    peak = max(peak, heat * (0.34 + 0.66 * edge) * above);
  };
  if (inside) {
    if (inside.hearth) {
      const a = inside.hearth.position;
      zone(a.x, a.z, a.y, 0.56, 1.134, 21);
    }
    for (const a of inside.lanterns || []) {
      if (abs(x - a.x) > 0.92 || abs(z - a.z) > 0.92) continue;
      const p = a.flame.position,
        scale = a.flame.children[0].scale;
      zone(p.x, p.z, p.y, scale.x * 0.37, scale.y * 0.82, 13);
    }
    for (const a of inside.traps || []) {
      if (a.flame.visible) zone(a.x, a.z, surface(a.x, a.z), 1.018, 1.42, 22);
    }
  } else {
    for (const a of g.tales.fires) zone(a.x, a.z, a.y + 0.136, 0.551, 1.528, 22);
    for (const a of world.blazes || []) {
      if (a.out) continue;
      if (abs(a.x - x) > 0.96 || abs(a.z - z) > 0.96) continue;
      const point = (a.atFire ??= a.item.getWorldPosition(vec()));
      const scale = a.item.children[0].scale;
      zone(point.x, point.z, point.y, scale.x * 0.387, scale.y * 0.834, 12);
    }
    for (const a of g.tales.braziers || []) {
      if (!a.root.visible || !a.fire.visible || a.fire.scale.x < 0.48) continue;
      const p = a.root.position;
      zone(p.x, p.z, p.y + 1.37, 0.491 * a.fire.scale.x, 1.76 * a.fire.scale.x, 17);
    }
    if (world.barn && abs(x - hayloft.x) < 9 && abs(z - hayloft.z) < 8) {
      const age = burnAge(g.s, g.s.time);
      const power = barnIntensity(age);
      if (power > 0.016)
        for (const a of world.barn.plumes) {
          const life = age - a.delay;
          if (life < 0) continue;
          const size = barnScale(life, power);
          const p = a.q.position;
          zone(
            hayloft.x + p.x,
            hayloft.z + p.z,
            hayloft.y + barnHeight(a.h, life) - 0.15 * size,
            a.width * 0.364 * size,
            a.f * size * 0.866,
            36 * min(1, size * 2)
          );
        }
    }
  }
  for (const a of g.faults || []) {
    if (a.k !== 0) continue;
    const p = a.root.position,
      scale = a.root.scale.x;
    zone(p.x, p.z, p.y, 1.006 * scale, 1.63 * scale, 22);
  }
  if (g.hunt) peak = max(peak, g.hunt.heatAt(q, y, top, width));
  return peak;
}
function burnStep(g, dt) {
  const p = g.p,
    t = g.s.time;
  if (p.health <= 0 || g.opening) return;
  const wet = immersion(p),
    rolling = g.dodge > 0 && !g.quick && !g.mount;
  const rain = inside ? 0 : g.s.weather.rain;
  const safe = g.travelMove?.type === 'sit' || wet > 0.187;
  const scale = g.s.hunt?.slain;
  const armor = scale ? 0.5 : riderQuest(g) && g.s.fragments & 1 ? 0.75 : 1;
  const damage = safe ? 0 : armor * exposure(g, p);
  const before = g.hot;
  g.hot = damage;
  if (damage > 0) {
    if (!before && t > (g.scorchSound ?? -10)) {
      ui.audio.rustle(1574, 0.284, 0.127);
      g.scorchSound = t + 0.771;
    }
    const resist = rolling ? 0.26 : 1;
    p.heatTime = clamp((p.heatTime || 0) + dt * resist, 0, 0.47);
    if (!scale && !rolling && p.heatTime > 0.354 && rain < 0.784) p.burning = 2.617;
    p.health = max(0, p.health - damage * resist * dt);
  } else if (p.heatTime) p.heatTime = max(0, p.heatTime - 3 * dt);
  if ((p.burning || 0) > 0) {
    if (rolling || safe || rain > 0.787) {
      clearBurn(g);
      ui.audio.rustle(4183, 0.248, 0.091);
    } else if (!damage) {
      p.health = max(0, p.health - 4.25 * min(dt, p.burning));
      p.burning = max(0, p.burning - dt * (1 + rain * 3.34));
    }
  }
  const glow = damage > 0 || p.burning > 0;
  if (glow && t >= (g.singeAt ?? 0)) {
    g.spark(p, '#ff9333', 3);
    g.singeAt = t + 0.256;
  }
  // Hostile non-fire creatures can be lured onto the same embers. Check
  // the nearby cast four times per second, without touching distant units.
  if (t >= (g.nextHeat ?? 0)) {
    g.nextHeat = t + 0.25;
    for (const n of g.s.entities) {
      if (
        n.hp <= 0 ||
        n.dead ||
        n.species === 2 ||
        n.ward ||
        !g.hostile(n) ||
        abs(n.x - p.x) > 17 ||
        abs(n.z - p.z) > 17
      )
        continue;
      if (immersion(n) > 0.187) continue;
      const heat = exposure(g, n);
      if (heat > 0) g.damage(n, max(1, Math.round(heat * 0.25)), false, null, 'heat');
    }
  }
}
function burnView(g) {
  const p = g.p;
  if (g.cinders && g.cinders.parent !== world.root) {
    clearThrown(g.cinders);
    g.cinders = null;
  }
  if (!p.burning || ui.conversation || p.health <= 0) {
    if (g.cinders) g.cinders.visible = false;
    return;
  }
  const ember = (g.cinders ??= kindle(world.root, 0, 0, 0, 0.435, 0.724, 'twig', 1.942));
  const spine = rizzi.avatar.bone('spine');
  const spot = spine.getWorldPosition(ember.position);
  spot.x -= 0.212 * sin(p.yaw) + 0.123 * cos(p.yaw);
  spot.z -= 0.212 * cos(p.yaw) - 0.123 * sin(p.yaw);
  ember.visible = rizzi.root.visible;
  ember.scale.setScalar(0.324 + 0.676 * smooth(0, 0.713, p.burning));
}
