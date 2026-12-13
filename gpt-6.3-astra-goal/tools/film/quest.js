'use strict';
// Authored camera moves and a single unbroken final encounter. The setup
// places a party at each chapter, the fight uses the regular input layer.
const film = [
  ['embers', 5],
  ['a-promise', 6],
  ['the-river', 5.75],
  ['in-the-forge', 5.25],
  ['the-herd', 4.5],
  ['uglekryl', 33],
  ['home', 7.5],
];
let book;
function press(key) {
  ui.press(key);
  delete ui.keys[key];
}
function setup(i) {
  ui.audio.on = false;
  ui.start(3);
  ui.audio.stopSpeech();
  ui.keys = {};
  clock = 22.04;
  const g = game,
    s = g.s,
    p = g.p;
  s.time = 60.4;
  s.raid = s.nextEvent = g.tales.nestTimer = 1e5;
  s.sold = 1;
  s.byre.bell = i !== 0;
  s.hunt.oath = i > 1;
  s.fragments = [0, 0, 0, 3, 7, 7, 7][i];
  p.health = p.maxHp = 110 + 12 * popcount(s.fragments);
  p.potions = 6;
  const hour = [17.21, 15.76, 9.28, 13.669, 8.291, 15.884, 17.37][i];
  Object.assign(s.weather, {
    hour,
    wind: 0.71,
    cloud: 0.128,
    left: 600,
    season: 1,
    thunder: 236,
    wet: 0.244,
  });
  dateFire(s, i === 0 ? 23.27 : 80);
  s.byre.bell = i !== 0;
  const at = (x, z, yaw) => {
    Object.assign(p, { x, z, yaw, lift: 0, vy: 0 });
    s.yaw = yaw;
    s.pitch = 0.107;
    g.place(0);
    g.placeHerds();
    g.updateCamera(0);
    world.update(p, s.time);
    g.findPrompt();
  };
  const mount = (x, z, a) => {
    const h = s.herds[0];
    g.caravans.hijack(h, h);
    Object.assign(h, { x, z, yaw: a, speed: 0, heading: 0, vy: 0, lift: 0 });
    lineUp(h, true);
    g.seatChange = null;
    h.seatY = seatHeight(h, s.time);
    at(x, z, a);
  };
  book = { g, s, p, acts: [], cut: null };
  if (i === 0) {
    at(-18.56, 22.673, PI * 0.48);
    book.voice = Object.assign(Object.create(ui.audio), {
      speaking: true,
      playing: { buffer: window.takes.ashBell },
      started: 0.584,
      lineCode: 'ashBell',
      voiceMeter: {},
      ctx: { currentTime: 0 },
    });
    ui.keys = { KeyW: true };
  } else if (i === 1 || i === 6) {
    const q = g.people.local(0),
      code = i === 1 ? 'ashOath' : 'ashAfter';
    Object.assign(q, { x: -12.42, z: -16.52, yaw: 0.15 });
    at(q.x + 0.28, q.z + 2.094, PI);
    g.people.meet(q);
    ui.audio.stopSpeech();
    book.actor = ui.conversation.actor;
    const buffer = window.takes[code];
    book.voice = Object.assign(Object.create(ui.audio), {
      playing: { buffer },
      started: 0.174,
      lineCode: code,
      ctx: { currentTime: 0 },
    });
  } else if (i === 2) {
    at(-3.76, 8.816, PI);
    ui.keys = { KeyW: true, ShiftLeft: true };
  } else if (i === 3) {
    s.halls.forge = {
      done: false,
      visits: 1,
      unlocked: true,
      guardianDead: true,
      stones: [4, 3],
      notes: [],
      turns: [0, 1, 0],
    };
    enterRoom(
      g,
      g.tales.portals.find((q) => q.id === 'forge')
    );
    at(0.46, -11.11, PI);
    ui.keys = { KeyW: true };
  } else if (i === 4) {
    mount(0.387, -14.811, 0);
    ui.keys = { KeyW: true };
  } else {
    // Unlocks and supplies from the three shrines and the saddler. No
    // action after the bell writes health, damage, input timers or a result.
    s.perks.ram = true;
    p.power = 6;
    mount(0.338, 72.448, 0);
    g.interact();
    if (!g.hunt || g.hunt.n.hp !== 819) throw Error('The hunt did not start.');
  }
  $('subtitle').hidden = true;
  $('toast').classList.remove('show');
}
function frameScene(a, b, fov) {
  camera.clearViewOffset();
  camera.position.set(...a);
  camera.lookAt(...b);
  camera.fov = fov;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  if (!inside) {
    world.dome.position.copy(camera.position);
    world.grove.update(camera.position, game.p);
    game.caravans.draw();
    reins(game);
    detailStreets(world);
    world.stones.update();
  }
}
function playHunt(t) {
  const { g, s, p } = book,
    n = g.hunt?.n;
  if (!n || n.dead || ui.screen) return;
  const m = n.mode,
    d = dist(n, p);
  ui.keys = {};
  const key = (k) => {
    press(k);
    book.acts.push([+t.toFixed(3), k]);
  };
  if (!g.lockedEnemy) key('KeyO');
  if (p.health < 65) key('KeyH');
  if (m === 'shower') {
    if (n.delay < 0.26 && n.delay > 0.226 && !g.dodge) {
      ui.keys.KeyD = true;
      key('KeyX');
    }
  } else if (g.hunt.window()) {
    if (m === 'breath' && n.clock > (n.grounds === 0 ? 0.769 : 0.346) && p.resonance >= 50) key('KeyZ');
    else if (p.resonance < 50) {
      if (!p.range) key('Digit2');
      ui.keys.KeyJ = true;
    }
  } else if (m === 'fall') {
    if (g.mount && n.clock < 0.028) key('KeyT');
    if (!g.mount && p.range) key('Digit1');
  } else if (m === 'down' || m === 'lunge' || m === 'claw') {
    if (g.mount) {
      const h = g.mount;
      if (n.rammed) {
        if (h.speed > 1.81) ui.keys.KeyS = true;
        else key('KeyE');
      } else if (!h.rush && n.clock > 0.143 && h.chargeCD <= 0) {
        if (cos(h.yaw - angle(h, n)) < 0.979) key('KeyT');
        else key('KeyX');
      }
    } else if (m === 'lunge' && n.delay < 0.274 && !g.dodge) key('KeyX');
    else if (g.prompt?.kind === 'execute') key('KeyE');
    else if (d > 2.41) {
      ui.keys.KeyW = true;
      if (!world.clear(n, p, 0.363)) ui.keys.KeyD = true;
    } else if (!g.duel.action || g.duel.t > 0.64) {
      ui.keys.KeyJ = true;
    }
  }
}
function inhaleClock(n) {
  return n.mode === 'inhale' ? n.clock : n.clock + chimeStage.inhale;
}
function battleView(t, dt) {
  const { g, s, p } = book,
    n = g.hunt.n,
    v = g.hunt.view.wing;
  const m = n.mode,
    age = n.clock,
    k = clamp(n.clock / chimeStage[m], 0, 1);
  const y = surface(chimeHill.x, chimeHill.z);
  const yaw = angle(n, p);
  const spot = (q, d, a, h) => [q.x + d * sin(a), y + h, q.z + d * cos(a)];
  const trio = vec(mix(p.x, n.x, 0.547), y + 1.828, mix(p.z, n.z, 0.547));
  const mouth = v.mouth;
  if (m === 'arrive') {
    const pan = smooth(0, 1, k);
    frameScene(
      [-0.743 - 1.146 * pan, y + 2.543 - 0.417 * pan, 70.213 + 0.607 * pan],
      [mix(n.x, p.x, 0.271), mix(mouth.y, y + 2.473, 0.31), n.z - 0.918],
      49.8 + 4 * pan
    );
  } else if (m === 'inhale' || m === 'breath') {
    const theta = -0.681;
    const focus = [mix(n.x, p.x, 0.44), mix(mouth.y, y + 1.421, 0.517), mix(n.z, p.z, 0.44)];
    if (!n.grounds)
      frameScene([11.369 - 0.37 * inhaleClock(n), 19.411, 73.503], [2.042, 19.931, 76.52], 57.909);
    else frameScene(spot(p, 7.873, yaw + theta, 2.793), focus, 56.236);
  } else if (m === 'fall') {
    const eye = n.grounds === 0 ? [-0.627 + 0.268 * k, y + 2.661, 70.673] : spot(p, 6.71, yaw + 0.677, 3.739);
    frameScene(eye, [n.x, mix(mouth.y, y + 1.53, 0.294), n.z], 55.7);
  } else if (m === 'rage' || m === 'shower' || m === 'embers' || m === 'leap' || m === 'circle') {
    const focus = [mix(n.x, p.x, 0.484), mix(y + dragonAimHeight(n), y + 1.619, 0.57), mix(n.z, p.z, 0.484)];
    frameScene(spot(p, 6.886, yaw - 0.63, 3.19), focus, 56.2);
  } else if (m === 'fallen') {
    const u = smooth(0, 1, k);
    const keep = (book.death ??= yaw);
    frameScene(
      spot(n, 6.683 + 2.714 * u, keep + 1.093 - 0.341 * u, 1.737 + 1.67 * u),
      [n.x, y + 1.46, n.z],
      53
    );
  } else if (g.mount) {
    frameScene(spot(n, 9.146, yaw - 1.119, 2.743), trio.toArray(), 48.6);
  } else {
    if (n.grounds > 1 && book.axis == null) book.axis = yaw;
    const a = book.axis || yaw;
    const theta =
      n.grounds === 1 ? 1.78 - 0.301 * smooth(0.69, 3.9, age) : a + 0.975 - 0.324 * smooth(0, 5, age);
    frameScene(
      spot({ x: trio.x, z: trio.z }, n.grounds === 1 ? 4.946 : 5.917, theta, n.grounds === 1 ? 1.92 : 1.431),
      [trio.x, y + 1.443, trio.z],
      47.8
    );
  }
  rizzi.root.visible = true;
}
function frameOfFilm(i, j, count, dt, draw) {
  const { g, p, s } = book,
    t = j * dt,
    u = j / (count - 1),
    v = smooth(0, 1, u);
  clock += dt;
  if (i === 1 || i === 6) {
    const original = ui.audio;
    ui.audio = book.voice;
    ui.audio.ctx.currentTime = t;
    ui.conversation.update(dt);
    ui.audio = original;
  } else if (i === 5) {
    const n = g.hunt?.n;
    if (n && book.cut !== n.mode) {
      book.cut = n.mode;
      book.acts.push([
        +t.toFixed(3),
        n.mode,
        n.hp,
        Math.round(p.health),
        Math.round(p.resonance),
        +dist(n, p).toFixed(2),
      ]);
    }
    if (!s.won) {
      playHunt(t);
      g.tick(dt);
    }
    if (j % 60 === 0 || j === count - 1)
      (book.stills ??= []).push(
        [j, n.mode, n.clock, n.x, n.z, p.x, p.z, n.yaw, p.yaw].map((v) =>
          Number.isFinite(v) ? +v.toFixed(3) : v
        )
      );
    if (ui.screen === 'death') throw Error('Rizzi fell ' + JSON.stringify(book.acts));
  } else {
    if (
      (i === 0 || i === 3) &&
      ((i === 0 && g.prompt?.kind === 'cinder') || (i === 3 && g.prompt?.q?.kind === 'shard'))
    ) {
      ui.keys = {};
      press('KeyE');
      if (ui.screen === 'fragment') ui.close();
    }
    if (i === 2 && u > 0.581) {
      ui.keys = { KeyW: true };
      s.yaw = PI + 0.939 * smooth(0.561, 0.774, u);
    }
    if (i === 0) {
      const real = ui.audio;
      book.voice.ctx.currentTime = t;
      ui.audio = book.voice;
      g.tick(dt);
      ui.audio = real;
    } else g.tick(dt);
  }
  if (!draw) return;
  const floor = surface(p.x, p.z);
  if (i === 0) {
    const q = world.barn.clue;
    if (t < 1.48)
      frameScene(
        [p.x - 2.724 + 0.911 * v, floor + 1.722 - 0.661 * v, p.z - 1.538 + 0.703 * v],
        [q.x - 0.596, floor + 0.803, q.z],
        46.6
      );
    else {
      const w = smooth(1.48, 4.98, t);
      frameScene(
        [p.x + 1.33 + 0.134 * w, floor + 1.35 + 0.106 * w, p.z + 0.673 - 0.372 * w],
        [p.x + 0.111, floor + 1.232, p.z + 0.052],
        33.9
      );
    }
  }
  if (i === 1 || i === 6) {
    const a = book.actor,
      base = a.root.position;
    const depth = i === 1 ? 1.391 - 0.246 * v : 1.183 + 0.513 * v;
    const target = base.y + 1.528;
    frameScene(
      [base.x - 0.376 + 0.316 * v, target + 0.091, base.z + depth],
      [base.x + (i === 1 ? 0.096 : -0.141), target, base.z],
      i === 1 ? 29.33 : 31.744
    );
    a.avatar.lod(0);
    rizzi.root.visible = false;
  }
  if (i === 2)
    frameScene(
      [p.x + 2.56 - 1.81 * v, floor + 1.416 + v * 1.158, p.z + 3.68],
      [p.x - 1.1, floor + 1.087 + 0.141 * v, p.z - 1.414],
      45.37
    );
  if (i === 3)
    frameScene([p.x - 2.661 + 2.313 * v, floor + 1.532 + 1.22 * v, p.z + 3.44], [0, 2.06, -16.794], 42.51);
  if (i === 4)
    frameScene(
      [
        p.x + 4.916 - 1.472 * v,
        max(floor + 1.996 + 1.621 * v, surface(p.x + 4.916 - 1.472 * v, p.z - 5.75 + 10.021 * v) + 2.041),
        p.z - 5.75 + 10.021 * v,
      ],
      [p.x, floor + 1.023, p.z - 1.006],
      54
    );
  if (i === 5) battleView(t, dt);
  drawScene();
  return $('scene').toDataURL('image/jpeg', 0.962).split(',')[1];
}
