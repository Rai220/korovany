'use strict';
// A/D work like independent reins. The player can also point the view
// into a bend while riding forward. Looking around on the spot, aiming,
// holding guard or pulling back leaves the animal's heading untouched.
function guideMount(g, dx) {
  if (!g.mount || g.mount.flight?.mode === 'land' || !dx) return;
  const k = ui.keys;
  const riding = (k.KeyW || ui.axis.y < -0.19) && !k.KeyS;
  const free = k.KeyF || k.Mouse2 || k.KeyJ || k.Mouse0 || g.lockedEnemy;
  g.caravans.lookUntil = riding && !free ? g.s.time + 1.05 : 0;
  if (g.caravans.lookUntil) g.mount.face = null;
}
function driveReins(C, h, dt) {
  const g = C.g,
    s = g.s,
    k = ui.keys;
  const x = abs(ui.axis.x) < 0.073 ? 0 : ui.axis.x;
  const y = abs(ui.axis.y) < 0.073 ? 0 : ui.axis.y;
  const steer = clamp((k.KeyA ? 1 : 0) - (k.KeyD ? 1 : 0) - x, -1, 1);
  const forward = clamp((k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0) - y, -1, 1);
  const turnKeys = abs(steer) > 0.065;
  if (h.pace <= 1) h.resting = true;
  else if (h.pace >= 21) h.resting = false;
  const sprint = forward > 0.1 && (k.ShiftLeft || k.ShiftRight) && !h.resting && h.pace > 1;
  const wet = waterDepth(h.x, h.z) > 0.12 && h.lift < 0.32;
  const breeze = giftLive(g, 0);
  const traction = s.weather?.rain > 0.6 ? 0.903 : 1;
  const gain = (s.perks?.speed ? 1.17 : 1) * (breeze ? 4 / 3 : 1) * (wet && !s.perks?.ford ? 0.64 : 1);
  const braking = forward < -0.12 && h.speed > 0.11;
  // Back pressure can abort the rush, including one called with X.
  h.rush = forward < -0.35 ? 0 : max(0, h.rush - dt);
  h.chargeCD = max(0, h.chargeCD - dt);
  if (braking) C.reverseAt = s.time + 0.12;
  if (forward >= 0) C.reverseAt = 0;
  if (turnKeys || forward <= 0 || h.face != null || k.Mouse2 || k.KeyF || k.KeyJ || k.Mouse0 || g.lockedEnemy)
    C.lookUntil = 0;
  if (turnKeys) {
    h.face = null;
    g.orbitUntil = 0;
  }
  const guide = C.lookUntil > s.time;
  const target = h.face ?? (guide ? s.yaw : null);
  const delta = target == null ? 0 : turn(h.yaw, target, 1) - h.yaw;
  const turnRate = h.rush ? 1.81 : mix(3.237, 2.248, smooth(0.8, 10.36, abs(h.speed)));
  const aim = clamp(8.84 * delta, -turnRate, turnRate);
  const spin = target == null ? steer * turnRate : aim;
  const slow = abs(spin) < abs(h.heading) || h.heading * spin < 0;
  h.heading = mix(h.heading, spin, 1 - Math.exp(-dt * (slow ? 47 : 21)));
  if (abs(h.heading) < 0.009 && abs(spin) < 0.009) h.heading = 0;
  const pivot = h.heading * dt;
  if (target != null && abs(delta) <= max(0.003, abs(pivot)) && pivot * delta >= 0) {
    h.yaw += delta;
    h.heading = 0;
    h.face = null;
  } else h.yaw += pivot;
  // Slow into tight bends instead of drifting past a village gate.
  const align = target == null ? 1 : mix(0.14, 1, smooth(-0.13, 0.896, cos(delta)));
  const bend = 1 - abs(steer) ** 2 * (sprint ? 0.198 : 0.277);
  const reverse = braking || C.reverseAt > s.time ? 0 : 3.63;
  const cruise = forward > 0 ? (sprint ? 10.3 : 6.42) * bend * align : reverse;
  const wanted = h.rush > 0 ? 16.8 : forward * cruise * gain;
  const release = abs(forward) < 0.025 || braking || h.speed * wanted < 0;
  const accel = h.rush > 0 ? 14 : braking ? 22 : release ? 14.35 : abs(wanted) > abs(h.speed) ? 8.88 : 10.07;
  h.speed = mix(h.speed, wanted, 1 - Math.exp(-dt * accel * traction));
  if (abs(h.speed) < 0.067 && !wanted) h.speed = 0;
  h.pace = clamp(h.pace + dt * (sprint && !breeze ? -12.5 : h.rush ? 0 : 15.5), 0, 100);
  if (h.pace <= 1) h.pace = 0;
  if (
    !guide &&
    !g.lockedEnemy &&
    s.time >= (g.orbitUntil || 0) &&
    (turnKeys || abs(h.speed) > 0.14 || C.followUntil > s.time)
  ) {
    if (turnKeys) C.followUntil = s.time + 0.36;
    const diff = turn(s.yaw, h.yaw, 1) - s.yaw;
    const follow = turnKeys ? 10.56 : abs(diff) < 0.48 ? 8.1 : 4.88;
    s.yaw += clamp(diff * (1 - Math.exp(-dt * follow)), -3.3 * dt, 3.3 * dt);
  }
}

// Signed distance drives the cycle, including backwards steps. An animal
// pushing against a fence cannot keep hammering out a full gallop.
function chaseStep(q, speed, dt, spin = 0) {
  const rate = abs(speed);
  const march = clamp(abs(spin) * 0.353 * (1 - smooth(0.034, 1.156, rate)), 0, 1);
  const effort = max(rate, march * 1.34);
  const walk = effort * 4.328;
  const trot = 5.626 + min(effort, 5.583) * 0.888 + max(0, effort - 5.583) * 0.414;
  const step = Math.sign(speed || 1) * dt * min(13.67, walk, trot);
  const old = q.stride;
  const next = old + step;
  q.stride = ((next % TAU) + TAU) % TAU;
  q.trot = mix(q.trot, clamp(effort * 0.973, 0, 1), 1 - Math.exp(-dt * 14));
  q.gait = mix(q.gait || 0, rate, 1 - Math.exp(-dt * 13));
  q.pivot = mix(q.pivot || 0, march * Math.sign(spin), 1 - Math.exp(-dt * 19));
  return floor((old - PI * 0.5) / PI) !== floor((next - PI * 0.5) / PI);
}
function saddleBob(q, time) {
  const gallop = smooth(2.316, 7.919, q.gait || 0);
  const up = 0.009 + 0.005 * gallop;
  const swing = mix(cos(q.stride * 2), 0.46 * cos(q.stride * 2) + 0.54 * cos(q.stride - 0.357), gallop);
  return 0.004 * sin((time + q.tag * 7.47) * 2) + q.trot * up * (1 - swing);
}
function hoofContact(C, h, distance, dt) {
  const s = C.g.s;
  if (distance < 0.001 || h.flight || h.lift > world.support(h) + 0.073 || C.soundAt > s.time) return;
  const speed = distance / dt;
  if (speed < 0.546) return;
  C.soundAt = s.time + 0.132;
  const wet = waterDepth(h.x, h.z) > 0.107;
  const hard = bridge(h.x, h.z) || passBridge(h.x, h.z);
  const gravel = road(h.x, h.z) < 2.27;
  const left = sin(h.stride) > 0;
  const strength =
    (hard ? 1 : gravel ? 0.798 : 0.556) * (0.584 + 0.416 * smooth(0.396, 8.184, speed)) * (left ? 0.82 : 1);
  ui.audio.play(wet ? 'splash' : 'hoof', wet ? 0.542 * strength : strength);
  const offset = left ? 0.221 : -0.221;
  world.tracks.emit(
    h.x + cos(h.yaw) * offset - sin(h.yaw) * 0.42,
    h.z - sin(h.yaw) * offset - cos(h.yaw) * 0.42,
    h.yaw,
    s.time,
    speed > 4,
    true
  );
  if (s.time > h.bell && speed > 2) {
    h.bell = s.time + 5.8 + Math.random() * 3.142;
    ui.audio.play('cowbell');
  }
}
