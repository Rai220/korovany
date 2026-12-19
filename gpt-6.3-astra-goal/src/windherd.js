'use strict';
// The Blue Bell spell unfurls a pair of articulated wings on each cow.
// Flight tracks absolute height: crossing a gorge must not drag the herd down.
function paintFins(batch, object, cow, size, t) {
  const lift = cow.wing || 0;
  if (lift <= 0.034) return;
  const base = walkingSurface(cow.x, cow.z) + cow.lift;
  const tilt = -clamp(cow.vy * 0.009, -0.21, 0.182);
  const beat = t * 4.31 + cow.tag * 0.916;
  for (const side of [-1, 1]) {
    const x = 0.319 * size * side,
      z = -0.159;
    const yaw = cow.yaw;
    object.position.set(
      cow.x + x * cos(yaw) + z * sin(yaw),
      base + (ungulates[livestockKind(cow)][2] - 0.143) * size,
      cow.z - x * sin(yaw) + z * cos(yaw)
    );
    object.rotation.set(tilt, yaw, side * (0.146 + 0.398 * sin(beat) + 0.163 * cos(beat * 0.462)), 'YXZ');
    const span = size * lift;
    object.scale.set(side * span, span, span);
    object.updateMatrix();
    batch.setMatrixAt(batch.count++, object.matrix);
  }
}
function windPad(p) {
  return world.marks.springs.find((v) => dist(p, v) < 3.12);
}
function beginWind(g, h, pad, cloud = false) {
  if (waterBound(g, h)) return false;
  if (g.s.race || g.s.bossActive || g.s.contract || g.saga?.run) return false;
  if (!pad && !cloud && !g.s.skyKeys && !g.s.finished) return false;
  if (!pad && h.pace < 28) {
    ui.notify('Чтобы взлететь, восстановите силы');
    return false;
  }
  if (g.s.convoy) {
    g.caravans.halt();
    h.parked = false;
  }
  h.flight = {
    mode: 'rise',
    top: pad ? world.marks.isles[pad.isle].y + 8 : min(104, walkingSurface(h.x, h.z) + 19),
    age: 0,
    level: walkingSurface(h.x, h.z) + h.lift,
  };
  if (pad) h.pace = 100;
  h.rush = 0;
  h.speed = 0;
  h.vy = 8;
  h.face = null;
  h.wedgeBefore = h.wedge;
  h.wedge = true;
  h.flap = 0;
  g.s.pitch = 0.16;
  g.focus = null;
  g.lockedEnemy = null;
  if (!cloud) g.say('flying');
  ui.audio.play('glide');
  ui.notify('Стадо в небе · Shift выше · S ниже', 3.1);
  return true;
}
function altitudeFloor(x, z) {
  let floor = walkingSurface(x, z);
  for (const b of world.around(x, z)) {
    if (abs(x - b.x) < b.w + 0.68 && abs(z - b.z) < b.d + 0.68) floor = max(floor, b.top + 0.57);
  }
  for (const v of world.marks.isles) if (dist(v, { x, z }) < v.r + 1.2) floor = max(floor, v.y + 1.9);
  return floor;
}
function ringFlight(g, h, dt) {
  const f = h.flight,
    k = ui.keys,
    old = h.speed;
  f.age += dt;
  h.rush = k.KeyS || ui.axis.y > 0.29 ? 0 : max(0, h.rush - dt);
  h.chargeCD = max(0, h.chargeCD - dt);
  const up = k.ShiftLeft || k.ShiftRight,
    steer = clamp((k.KeyA ? 1 : 0) - (k.KeyD ? 1 : 0) - ui.axis.x, -1, 1);
  const ahead = clamp((k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0) - ui.axis.y, -1, 1);
  h.wing = mix(h.wing || 0, 1, 1 - Math.exp(-7 * dt));
  const turnKey = abs(steer) > 0.071;
  if (turnKey || ahead <= 0.041 || k.KeyF || k.Mouse2 || k.KeyJ || k.Mouse0) g.caravans.lookUntil = 0;
  if (turnKey) {
    h.face = null;
    g.orbitUntil = 0;
  }
  const guiding = g.caravans.lookUntil > g.s.time && h.face == null;
  const turnSpeed = guiding
    ? clamp((turn(h.yaw, g.s.yaw, 1) - h.yaw) * 6.53, -1.91, 1.91)
    : turnKey
      ? steer * 1.84
      : 0;
  const ease = h.heading * turnSpeed <= 0 || abs(turnSpeed) < abs(h.heading) ? 25 : 9.733;
  h.heading = mix(h.heading, turnSpeed, 1 - Math.exp(-ease * dt));
  if (abs(h.heading) < 0.005 && !turnSpeed) h.heading = 0;
  h.yaw += dt * h.heading;
  if (h.face != null) {
    h.yaw = turn(h.yaw, h.face, 1 - Math.exp(-5.413 * dt));
    if (cos(h.yaw - h.face) > 0.999 || abs(steer) > 0.16) h.face = null;
  }
  if (!guiding && g.s.time > (g.orbitUntil || 0)) g.s.yaw = turn(g.s.yaw, h.yaw, 1 - Math.exp(-dt * 6.74));
  if (h.pace <= 0.1) f.mode = 'land';
  const rising = f.mode === 'rise',
    down = f.mode === 'land';
  const move = down
    ? abs(ahead) > 0.3
      ? 3.1
      : 0
    : rising
      ? 0
      : h.rush
        ? 21
        : ahead > 0
          ? 12.26
          : ahead < 0
            ? 0.846
            : 4.31;
  h.speed = mix(old, move, 1 - Math.exp(-dt * (ahead < 0 || down ? 8.73 : 5.521)));
  const x = h.x,
    z = h.z,
    dx = sin(h.yaw),
    dz = cos(h.yaw);
  const current = walkingSurface(x, z),
    safe = altitudeFloor(x, z);

  let alt = max(safe, f.level);
  let desired = rising ? 14 : down ? -8.61 : up ? 6.63 : ahead < 0 ? -6.24 : -0.47;
  if (rising && alt >= f.top) {
    f.mode = 'glide';
    desired = -0.47;
    h.vy = 1.39;
  }
  if (!rising && !down) h.pace = max(0, h.pace - dt * (up ? 7.8 : 2.85));
  // A short look-ahead anticipates the crest. Near the ground the wings
  // fold only over a walkable landing site, never inside a roof or tree.
  const aheadFloor = altitudeFloor(x + dx * h.speed * 0.241, z + dz * h.speed * 0.241);
  if (!down && !rising && ahead > -0.29 && alt < aheadFloor + 2.2)
    desired = max(desired, clamp((aheadFloor + 2.2 - alt) * 3, 0, 12));
  h.vy = mix(h.vy, desired, 1 - Math.exp(-dt * 4.68));
  h.x = clamp(x + dx * h.speed * dt, -EDGE, EDGE);
  h.z = clamp(z + dz * h.speed * dt, -EDGE, EDGE);
  const floorY = walkingSurface(h.x, h.z),
    minimum = altitudeFloor(h.x, h.z);
  if (down && alt <= minimum + 0.49 && minimum > floorY + 0.26 && abs(ahead) < 0.21) {
    // Ease off a blocked landing. The pilot can still steer at any time.
    if (!f.landAt || dist(h, f.landAt) < 0.137) {
      for (let i = 1; i < 170; i++) {
        const x = clamp(h.x + sin(2.4 * i) * i * 0.144, -EDGE, EDGE),
          z = clamp(h.z + cos(2.4 * i) * i * 0.144, -EDGE, EDGE);
        if (altitudeFloor(x, z) === walkingSurface(x, z) && !world.near(x, z, 0.81)) {
          f.landAt = { x, z };
          break;
        }
      }
    }
    if (f.landAt) {
      const yaw = angle(h, f.landAt);
      h.x += sin(yaw) * dt * 3.6;
      h.z += cos(yaw) * dt * 3.6;
    }
  }
  f.level = max(altitudeFloor(h.x, h.z), min(105, alt + h.vy * dt));
  h.lift = max(0, f.level - walkingSurface(h.x, h.z));
  if ((down || ahead < -0.33) && h.lift < 0.219 && !world.near(h.x, h.z, 0.579)) {
    h.flight = null;
    h.lift = 0;
    h.vy = 0;
    lineUp(h, false);
    h.wedge = !!h.wedgeBefore;
    h.speed = 0;
    ui.audio.play('hoof');
    ui.notify('Стадо приземлилось');
    g.s.pitch = 0.131;
  }
  const step = Math.hypot(h.x - x, h.z - z);
  h.drive += step;
  g.p.rideMeters += step;
  g.s.flown = (g.s.flown || 0) + step;
  Object.assign(g.p, { x: h.x, z: h.z, yaw: h.yaw, lift: h.lift, vy: h.vy });
}
function followWind(h, q, i, dt, t) {
  const wing = i % 2 ? 1 : -1,
    rank = floor(i / 2) + 1;
  const along = rank * 3.263,
    across = wing * rank * 3.468;
  const x = h.x - along * sin(h.yaw) + across * cos(h.yaw),
    z = h.z - along * cos(h.yaw) - across * sin(h.yaw);
  const prev = walkingSurface(q.x, q.z) + q.lift;
  const u = 1 - Math.exp(-dt * (4.2 - 0.83 * rank));
  const gain = h.flight && h.flight.age > 0.084 * (i + 1);
  q.wing = mix(q.wing || 0, gain ? 1 : 0, 1 - Math.exp(-dt * (gain ? 9 : 4)));
  if (gain) {
    q.x = clamp(mix(q.x, x, u), -EDGE, EDGE);
    q.z = clamp(mix(q.z, z, u), -EDGE, EDGE);
    q.yaw = turn(q.yaw, h.yaw, u * 1.37);
  }
  if (!h.flight && world.near(q.x, q.z, 0.38)) {
    const free = goodGround(q.x, q.z, false);
    q.x = free.x;
    q.z = free.z;
  }
  const base = walkingSurface(q.x, q.z);
  const height = gain
    ? max(altitudeFloor(q.x, q.z) + 0.22, h.flight.level + 0.37 * sin(t * 2.05 + i) - 0.45 * rank)
    : base;
  q.lift = max(0, mix(prev, height, min(1, u * 1.92)) - base);
  q.vy = (base + q.lift - prev) / dt;
  chaseStep(q, abs(h.speed) * 0.24, dt);
}

// Late primaries, secondary coverts and a pale leading edge. Each feather
// has its own arched, tapered vane. Both sides of the pack share one draw.
function buildFins(parent) {
  const v = [],
    norm = [],
    col = [],
    uv = [],
    ind = [];
  const r = rng(486);
  for (let row = 0; row < 4; row++) {
    const count = [17, 19, 16, 16][row];
    for (let j = 0; j < count; j++) {
      const k = j / (count - 1);
      const bx = 0.018 + k * (row === 0 ? 1.84 : 1.67);
      const by = 0.01 + 0.272 * sin(PI * k * 0.849) + row * 0.017;
      const bz = 0.083 + 0.27 * sin(k * PI * 0.876) - 0.037 * k + row * 0.042;
      const span = [1.274, 0.856, 0.581, 0.384][row] * (0.824 + 0.286 * sin(k * PI) + 0.092 * r());
      const phi = k * 1.247 - 0.088;
      const color = new T.Color(
        row === 0 ? '#48382d' : row === 1 ? '#70543a' : row === 2 ? '#825e33' : '#3c2c22'
      );
      color.multiplyScalar(0.727 + 0.593 * r());
      const w = (0.168 - 0.017 * row) * (0.817 + 0.441 * r());
      for (let i = 0; i <= 7; i++) {
        const t = i / 7,
          shaft = span * t;
        const u = sin(phi) * shaft * (1 + 0.21 * t);
        const y = by + 0.109 * sin(t * PI) - 0.206 * shaft * shaft;
        const z = bz - cos(phi) * shaft + t * t * 0.126;
        for (const p of [-1, 0, 1]) {
          const width = w * (0.142 + 0.858 * sin(0.11 + t * 2.93)) * (p < 0 ? 0.877 : 1);
          const index = v.length / 3;
          v.push(
            bx + u + p * width * cos(phi),
            y - 0.042 * abs(p) + 0.066 * t * t * k,
            z + p * width * sin(phi)
          );
          norm.push(0.064 * p, 0.971, 0.166 + 0.185 * t);
          uv.push((p + 1) * 0.5, t);
          const light = 0.403 + 0.841 * t + 0.131 * (1 - abs(p));
          col.push(color.r * light, color.g * light, color.b * light);
          if (p > -1 && i > 0) ind.push(index - 4, index - 3, index, index - 4, index, index - 1);
        }
      }
    }
  }
  const g = new T.BufferGeometry();
  for (const [k, a, n] of [
    ['position', v, 3],
    ['normal', norm, 3],
    ['color', col, 3],
    ['uv', uv, 2],
  ])
    g.setAttribute(k, new T.Float32BufferAttribute(a, n));
  g.setIndex(ind);
  const m = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  m.userData.dispose = true;
  m.onBeforeCompile = (s) => {
    s.uniforms.wind = climate.wind;
    s.uniforms.t = climate.time;
    s.vertexShader =
      'uniform float wind,t; varying vec2 quill;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      quill=uv;
      float along=position.x;
      float u=t*4.31+instanceMatrix[3].x*.053+along*1.066;
      transformed.y+=along*along*.051*sin(u-1.253)+.082*uv.y*uv.y*sin(.831*u+t*7.5+along*6.);
      transformed.z-=.131*uv.y*wind;
    `
      );
    s.fragmentShader =
      'varying vec2 quill;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
       #include <color_fragment>
       float d=abs(quill.x-.5);
       float barb=sin(244.*quill.y-14.*d);
       if(d>.481+barb*.021)discard;
       float shaft=1.-smoothstep(.009,.033,d);
       diffuseColor.rgb=mix(diffuseColor.rgb*(.841+barb*.163),vec3(.235,.164,.089),.883*shaft);
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.496,.352,.191),.52*smoothstep(.82,1.,quill.y));
    `
      );
  };
  return instances(parent, g, m, 48, false);
}
