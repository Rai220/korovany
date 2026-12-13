'use strict';
// 60 Hz camera pass through the running fire systems, with no painted frames.
const film = [
  ['kindling', 4.75],
  ['at-rest', 4.75],
  ['warm-meal', 3.5],
  ['kiln', 3.0],
  ['road-watch', 5.0],
];
let hearthState;
function setup(i) {
  ui.audio.on = false;
  ui.start(3);
  ui.audio.stopSpeech();
  ui.audio.on = false;
  ui.keys = {};
  const g = game,
    p = g.p,
    s = g.s;
  if (i === 2 || i === 3) {
    const d = world.doors.find((q) => q.id === (i === 2 ? '3-0' : 'forge'));
    Object.assign(p, { x: d.x, z: d.z, vy: 0, lift: 0 });
    enterRoom(g, d);
    Object.assign(p, { x: 0, z: i === 2 ? -1.121 : 14.36, yaw: PI });
    s.time = i === 2 ? 1.841 : 2.924;
  } else {
    const fire = g.tales.fires[0];
    Object.assign(p, { x: fire.x, z: fire.z + 1.924, lift: 0, vy: 0, yaw: PI });
    s.yaw = PI;
    Object.assign(s.weather, {
      hour: i === 0 ? 19.196 : i === 1 ? 18.91 : 21.163,
      season: 0,
      cloud: 0.1,
      rain: 0,
      mist: 0,
      wind: 0.408,
      left: 200,
      thunder: 80,
    });
    if (i === 1) {
      g.place();
      startTraverse(g, null, fire);
      for (let j = 0; j < 135; j++) g.tick(1 / 60);
      if (g.travelMove?.param.phase !== 'idle') throw Error('Failed to take a seat');
    }
    if (i === 4) {
      g.tales.camp = fire;
      startRelay(g);
      const h = s.herds[0];
      g.caravans.hijack(h, h);
      Object.assign(h, { x: -35.854, z: 28.174, yaw: -PI / 2, speed: 0, heading: 0 });
      Object.assign(p, { x: h.x, z: h.z, yaw: h.yaw });
      s.yaw = h.yaw;
      lineUp(h, true);
      g.seatChange = null;
      g.s.weather.hour = 21.336;
      s.nightRide.ambush = 1;
    }
  }
  g.s.raid = 1e5;
  g.updateCamera(0);
  g.place(0);
  g.tales.shock = null;
  $('toast').classList.remove('show');
  $('subtitle').hidden = true;
  hearthState = { g, p, s, fire: g.tales.fires[0] };
}
function frameOfFilm(i, j, count, dt, draw) {
  const { g, p, s, fire } = hearthState;
  clock += dt;
  const t = j * dt,
    v = j / (count - 1),
    u = smooth(0, 1, v);
  if (i === 0) s.weather.wind = 0.147 + 0.641 * u;
  if (i === 4 && t > 3.663) ui.keys.KeyW = true;
  g.tick(dt);
  if (!draw) return '';
  let eye,
    look,
    lens = 44;
  const { x, y, z } = fire;
  if (i === 0) {
    const a = 1.686 - 0.744 * u;
    const d = 3.246 - 0.451 * u;
    eye = [x + sin(a) * d, y + 1.163 - 0.436 * u, z + cos(a) * d];
    look = [x, y + 0.784 + 0.093 * v, z];
    lens = 44.6 - 0.64 * u;
  }
  if (i === 1) {
    eye = [x + 3.916 - 1.325 * u, y + 1.446 - 0.218 * v, z - 1.416 - 0.491 * u];
    look = [x, y + 0.791, z + 0.978];
    lens = 36.6 + 0.812 * u;
  }
  if (i === 2) {
    eye = [0.626 - 1.689 * u, 1.461 - 0.396 * u, -1.477 - 0.717 * u];
    look = [0, 0.996, -5.377];
    lens = 41.1;
  }
  if (i === 3) {
    eye = [0.724 - 2.733 * u, 1.379 + 0.716 * v, 13.823 + 0.589 * v];
    look = [-1.1 * u, 1.115 + 0.401 * u, 9.882 - 3.111 * u];
    lens = 49.7;
  }
  if (i === 4) {
    const height = surface(-36, 28);
    const leave = smooth(3.04, 5.24, t);
    eye = [
      -40.237 - 0.68 * u - leave * 2.352,
      height + 1.994 + 0.662 * u + leave * 1.891,
      31.733 + 0.273 * u - 0.302 * leave,
    ];
    look = [-36.481 - 0.457 * u - leave * 4.414, height + 1.597, 28.159 + 0.317 * u];
    lens = 46;
  }
  camera.position.set(...eye);
  camera.lookAt(...look);
  camera.fov = lens;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  rizzi.root.visible = i === 1 || i === 4;
  if (!inside) {
    world.dome.position.copy(camera.position);
    world.grove.update(camera.position, g.p);
    detailStreets(world);
    world.stones.update();
    g.placeHerds();
  }
  drawScene();
  return $('scene').toDataURL('image/jpeg', 0.954).split(',')[1];
}
