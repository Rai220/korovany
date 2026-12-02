'use strict';

// The trail stores positions the leader actually crossed. Looking around while standing still
// leaves it untouched. All deltas use the outdoor world's wrapped coordinates.
let companionColumn = null;
function companionOffset(p, yaw, across, along) {
  return point(
    wrapped(p.x + Math.cos(yaw) * across + Math.sin(yaw) * along),
    wrapped(p.z - Math.sin(yaw) * across + Math.cos(yaw) * along),
  );
}
function companionTrace(a, b, r = 0.39) {
  const dx = wrapped(b.x - a.x),
    dz = wrapped(b.z - a.z),
    steps = Math.ceil(Math.hypot(dx, dz) / 0.53);
  let x = a.x,
    z = a.z;
  for (let n = 1; n <= steps; n++) {
    const nx = wrapped(a.x + (dx * n) / steps),
      nz = wrapped(a.z + (dz * n) / steps);
    if (!world.free(nx, nz, r) || !canClimbStep(x, z, nx, nz)) return false;
    x = nx;
    z = nz;
  }
  return true;
}
function companionTrailAt(column, back) {
  let p = column.leader,
    yaw = column.trail.yaw;
  const nodes = column.trail.nodes;
  for (let i = nodes.length - 1; i >= 0; i--) {
    const q = nodes[i],
      len = distance(p, q);
    if (len < 0.0001) continue;
    yaw = faceField(q, p);
    if (len >= back) return { ...companionOffset(p, yaw, 0, -back), yaw };
    p = q;
    back -= len;
  }
  return { ...companionOffset(p, yaw, 0, -back), yaw };
}
function companionOpenLane(p) {
  // Check along the whole approach to the shoulder, not just the nominal destination on the other side of a wall.
  return [-1, 1].every((s) => companionTrace(p, companionOffset(p, p.yaw, 1.65 * s, 0)));
}
function musterCompanions(dt) {
  const g = game,
    members = g.actors.filter((a) => a.team === 'friend' && a.hp > 0);
  if (!members.length) {
    companionColumn = null;
    return;
  }
  members.sort((a, b) => a.id - b.id);
  const used = new Set(),
    newcomers = [];
  for (const a of members) {
    const slot = a.company?.slot;
    if (Number.isInteger(slot) && slot >= 0 && slot < 49 && !used.has(slot)) used.add(slot);
    else newcomers.push(a);
  }
  if (newcomers.length) {
    // Keep the flank on which a recruit actually joined. A veteran added to an old save cannot
    // displace an assigned comrade. With three recruits the central one becomes the rearguard.
    const axis = g.companyTrail?.yaw ?? angles(g.yaw + Math.PI);
    const lateral = (a) => wrapped(a.x - g.x) * Math.cos(axis) - wrapped(a.z - g.z) * Math.sin(axis);
    const seats = [];
    for (let rank = 0; seats.length < newcomers.length; rank++) if (!used.has(rank)) seats.push(rank);
    const flank = (rank) => [-1, 1, 0][rank % 3];
    seats.sort((a, b) => flank(a) - flank(b) || a - b);
    newcomers.sort((a, b) => lateral(a) - lateral(b) || a.id - b.id);
    newcomers.forEach((a, i) => {
      a.company = { slot: seats[i] };
    });
  }
  const march = g.order === 'raid' && CENTERS[g.raid];
  const leader = march ? members.reduce((a, b) => (a.company.slot < b.company.slot ? a : b)) : g;
  const key = march ? 'raid' + g.raid + ':' + leader.id : g.order === 'hold' ? 'hold' : 'follow';
  const old = g.companyTrail;
  const relocated = key !== 'hold' && old?.nodes?.length && distance(leader, old.nodes.at(-1)) > 9;
  if (!old || old.key !== key || !Array.isArray(old.nodes) || !old.nodes.length || relocated) {
    g.companyTrail = {
      key,
      yaw: march ? faceField(leader, point(...march)) : angles(g.yaw + Math.PI),
      nodes: [point(leader.x, leader.z)],
    };
    for (const a of members) {
      const c = a.company;
      c.post = key === 'hold' ? point(a.x, a.z) : null;
      c.watch = a.angle;
      c.route = [];
      c.routeTimer = 0;
      c.stall = 0;
      c.vel = 0;
      c.file = 0;
      a.path = null;
    }
    companionColumn = null;
  }
  const trail = g.companyTrail,
    last = trail.nodes.at(-1);
  if (key !== 'hold' && distance(last, leader) >= 0.43) {
    trail.yaw = faceField(last, leader);
    trail.nodes.push(point(leader.x, leader.z));
    if (trail.nodes.length > 125) trail.nodes.shift();
  }
  if (!companionColumn || companionColumn.trail !== trail)
    companionColumn = { trail, clock: 0, targets: new Map() };
  const c = companionColumn;
  c.members = members;
  c.leader = leader;
  c.march = march;
  const leadPace = c.last ? Math.min(11, distance(c.last, leader) / Math.max(0.001, dt)) : 0;
  c.pace = (c.pace || 0) + (leadPace - (c.pace || 0)) * (1 - Math.exp(-dt * 8));
  c.last = point(leader.x, leader.z);
  c.clock -= dt;
  if (c.clock <= 0 || members.some((a) => !c.targets.has(a.id))) {
    c.clock = 0.13;
    const now = companionTrailAt(c, 0.1);
    const choke =
      !companionOpenLane(now) ||
      !companionOpenLane({ ...companionOffset(now, now.yaw, 0, 2.1), yaw: now.yaw });
    for (const a of members) {
      const state = a.company,
        rank = state.slot,
        group = Math.floor(rank / 3),
        seat = rank % 3;
      if (key === 'hold') {
        state.post ||= point(a.x, a.z);
        c.targets.set(a.id, state.post);
        continue;
      }
      if (leader === a) {
        const [x, z] = march,
          rally = point(x, z + 3.3);
        if (!c.rally || !world.free(c.rally.x, c.rally.z, bodyRadius(a)))
          c.rally = clearSpot(rally.x, rally.z, a);
        c.targets.set(a.id, c.rally);
        continue;
      }
      const flank = seat === 0 ? -1 : seat === 1 ? 1 : 0;
      const wideLag = group * 3.85 + [2.15, 2.76, 4.25][seat];
      // Rank in the file is consecutive even after a casualty or when the foremost soldier leads a raid.
      const position = members.filter((b) => b !== leader && b.company.slot < rank).length;
      const fileLag = 1.79 + 1.43 * position;
      const station = companionTrailAt(c, wideLag),
        single = companionTrailAt(c, fileLag);
      const narrow = choke || !companionOpenLane(station) || !companionOpenLane(single);
      // Re-open more slowly: the last member must clear the jamb before stepping back onto the flank.
      state.file = clamp((state.file || 0) + (narrow ? 0.48 : -0.19), 0, 1);
      const lag = wideLag + (fileLag - wideLag) * state.file;
      const center = companionTrailAt(c, lag);
      const lane = companionOffset(
        center,
        center.yaw,
        flank * (1.77 + 0.28 * actorTrait(a, 31)) * (1 - state.file),
        0,
      );
      c.targets.set(a.id, companionTrace(center, lane) ? lane : point(center.x, center.z));
    }
  }
}
function companionThreat(a, column) {
  const anchor = a.company.post,
    hold = game.order === 'hold',
    follow = !hold && !column.march;
  const isolated = follow && distance(a, game) > 14;
  let best = null,
    score = Infinity;
  for (const b of game.actors) {
    if (b.team !== 'hostile' || b.hp <= 0) continue;
    const gap = distance(a, b);
    if (gap > (hold ? 6.0 : isolated ? 2.9 : 13.5)) continue;
    if (hold && (distance(b, anchor) > 5.15 || (distance(a, anchor) > 5.4 && gap > 2.5))) continue;
    if (follow && !isolated && gap > 3.2 && distance(game, b) > 12.8) continue;
    if (gap > 2.8 && !visiblePath(a, b)) continue;
    // Prefer an attacker closing on the player, but allow spare soldiers to intercept a second threat.
    const engaged = column.members.filter(
      (s) => s !== a && (s.mind?.target === b.id || s.company?.foe === b.id),
    ).length;
    const priority =
      gap +
      0.98 * engaged -
      (a.mind?.target === b.id ? 0.56 : 0) -
      (b.mind?.target === 0 && distance(game, b) < 6 ? 2.2 : 0);
    if (priority < score) {
      score = priority;
      best = b;
    }
  }
  return best;
}
function companionGuide(a, goal, column, dt) {
  const c = a.company;
  c.routeTimer = (c.routeTimer || 0) - dt;
  if (c.route?.length && distance(a, c.route[0]) < 0.37) c.route.shift();
  const changed = !c.planned || distance(c.planned, goal) > 2.8;
  if (c.routeTimer <= 0 || changed) {
    c.routeTimer = 0.47 + 0.14 * actorTrait(a, 33);
    c.planned = point(goal.x, goal.z);
    const gap = distance(a, goal);
    if (gap < 0.6 || companionTrace(a, goal)) c.route = [];
    else {
      // When the leader has gone around a corner, rejoin their recorded, walkable line on this side.
      let waypoint = null,
        progressed = false;
      if (!column.march || column.leader !== a) {
        const trail = column.trail.nodes;
        const isRoute = game.order !== 'hold';
        if (isRoute) {
          let closest = 0,
            min = Infinity;
          for (let i = 0; i < trail.length; i++) {
            const near = distance(a, trail[i]);
            if (near < min) {
              min = near;
              closest = i;
            }
          }
          for (let i = closest; i < trail.length; i += 2) {
            const q = trail[i],
              near = distance(a, q);
            if (near > 0.38 && near < 12 && distance(q, goal) < gap - 0.25 && companionTrace(a, q)) {
              waypoint = q;
              progressed = true;
              if (distance(q, goal) < 0.7) break;
            } else if (progressed && near < 12) break;
          }
        }
      }
      if (waypoint) c.route = [point(waypoint.x, waypoint.z)];
      else if (!c.route?.length || c.stall > 0.52) {
        c.route = detour(a, goal);
        c.stall = 0;
        c.routeTimer = 1.15 + actorTrait(a, 36) * 0.36;
      }
    }
  }
  return c.route?.[0] || goal;
}
function companyWalk(a, goal, dt, maxSpeed, rest, column) {
  const c = a.company,
    gap = distance(a, goal);
  if (gap < rest) {
    c.vel = 0;
    c.stall = 0;
    return;
  }
  const guide = companionGuide(a, goal, column, dt),
    dx = wrapped(guide.x - a.x),
    dz = wrapped(guide.z - a.z);
  const len = Math.hypot(dx, dz);
  if (len < 0.02) return;
  const intended = Math.atan2(dx, dz),
    last = c.bearing ?? intended;
  if (c.vel > 0.4 && Math.abs(angles(last - intended)) > 1.6) c.vel = Math.max(0.3, c.vel - dt * 16);
  const following = game.order !== 'hold' && column.leader !== a && !c.foe;
  const along = following ? Math.max(0, Math.cos(angles(intended - column.trail.yaw))) * column.pace : 0;
  const pace = Math.min(
    maxSpeed,
    Math.max(0.28, Math.sqrt(8.8 * Math.max(0.005, gap - rest * 0.68)), along + 0.88 * (gap - rest)),
  );
  c.vel = clamp(pace, (c.vel || 0) - dt * 13, (c.vel || 0) + dt * (7.5 + actorTrait(a, 32)));
  const stride = Math.min(c.vel * dt, len),
    radius = bodyRadius(a);
  const side = c.passing || (c.slot % 3 === 0 ? -1 : 1);
  const probe = Math.min(len, clamp(0.34 + c.vel * 0.11, 0.42, 1.16));
  let best = null,
    bestScore = -Infinity;
  for (const turn of [0, side * 0.47, -side * 0.47, side * 0.96, -side * 0.96, side * 1.39, -side * 1.39]) {
    const yaw = intended + turn,
      sn = Math.sin(yaw),
      cs = Math.cos(yaw);
    const x = a.x + sn * stride,
      z = a.z + cs * stride;
    const contact = { dx: sn * stride, dz: cs * stride };
    if (!canClimbStep(a.x, a.z, x, z, contact) || !livingFree(x, z, radius, a, false, contact)) continue;
    const futureX = a.x + sn * probe,
      futureZ = a.z + cs * probe;
    const clear = livingFree(futureX, futureZ, radius + 0.08, a) && canClimbStep(x, z, futureX, futureZ);
    const score = (clear ? 4 : 0) + 1.3 * Math.cos(turn) + 0.36 * Math.cos(angles(yaw - last));
    if (score > bestScore) {
      bestScore = score;
      best = { yaw, sn, cs, turn, clear };
    }
    if (clear && !turn) break;
  }
  let travelled = 0;
  if (best) {
    const step = stride * (best.clear ? 1 : 0.6);
    travelled = move(a, step * best.sn, step * best.cs);
    if (travelled > 0.001) {
      a.angle = best.yaw;
      c.bearing = best.yaw;
      a.walk = true;
    }
    if (Math.abs(best.turn) > 0.7) c.passing = Math.sign(best.turn);
  }
  if (travelled < stride * 0.25) {
    c.stall = (c.stall || 0) + dt;
    c.vel = Math.max(0, c.vel - dt * 9);
    if (c.stall > 0.47) c.routeTimer = 0;
  } else c.stall = Math.max(0, (c.stall || 0) - dt);
}
function stepCompanion(a, dt) {
  const column = companionColumn;
  if (!column || !a.company) return;
  const enemy = companionThreat(a, column),
    state = a.company;
  if (enemy && !a.windup && distance(a, enemy) > 3.65 && (a.mind?.recover || 0) <= 0) {
    // Approach separate sides of an opponent. Once in measure the existing fighting system owns the feet and blade.
    const base = faceField(enemy, column.march ? a : game),
      side = [-0.8, 0.83, 0.12][state.slot % 3];
    const flank = companionOffset(enemy, base + side, 0, 1.82);
    const waypoint = world.free(flank.x, flank.z, 0.4) ? flank : enemy;
    if (state.foe !== enemy.id) {
      state.route = [];
      state.routeTimer = 0;
      state.foe = enemy.id;
    }
    companyWalk(a, waypoint, dt, 4.4 + 0.55 * actorTrait(a, 11), 0.3, column);
    return;
  }
  if (fieldCombat(a, dt, enemy)) {
    state.vel = 0;
    state.foe = enemy?.id || null;
    return;
  }
  if (state.foe) {
    state.foe = null;
    state.route = [];
    state.routeTimer = 0;
  }
  const goal = column.targets.get(a.id);
  if (!goal) return;
  const gap = distance(a, goal),
    holding = game.order === 'hold',
    leading = column.leader === a;
  const pace = holding ? 3.5 : leading ? 4.55 + 0.3 * actorTrait(a, 32) : clamp(5.6 + 0.44 * gap, 5.6, 9.8);
  const rest = holding ? 0.23 : leading ? 0.6 : 0.29;
  companyWalk(a, goal, dt, pace, rest, column);
  if (!a.walk && gap < rest) {
    const flank = [-1, 1, 0][state.slot % 3];
    const pause = countrySeconds(game) * (0.34 + 0.16 * actorTrait(a, 38)) + 9 * actorTrait(a, 39);
    a.angle = angles(
      (holding ? (state.watch ??= a.angle) : column.trail.yaw + flank * 0.23) + 0.15 * Math.sin(pause),
    );
  }
}
