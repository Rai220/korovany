'use strict';

const northHands = {
  runner: {
    name: 'Гонец Яна',
    costume: ['merchant', 'runner'],
    lane: 2,
    shelter: 6,
    speed: 2.9,
    at: 0.17,
    detail: 'Под плащом лежат грамоты с тремя разными печатями.',
    pin: 'stud',
  },
  angler: {
    name: 'Рыбак Матвей',
    costume: ['witness', 'savva'],
    lane: 5,
    shelter: 4,
    speed: 1.72,
    at: 0.72,
    detail: 'Матвей носит связку сушёной рыбы между бродом и пристанью.',
    pin: 'ford',
  },
  wickman: {
    name: 'Смотритель Лев',
    costume: ['merchant', 'scribe'],
    lane: 7,
    shelter: 4,
    speed: 2.16,
    at: 0.38,
    detail: 'Из его сумки выглядывает длинная медная игла. Ею расправляют обгоревшие фитили.',
    pin: 'beacon',
  },
};
for (const item of Object.values(northHands)) dialogueCast[item.name] = item.costume;

const northWorkRoads = new Map();
function northernWorkRoad(id) {
  if (northWorkRoads.has(id)) return northWorkRoads.get(id);
  const job = northHands[id],
    points = farlandRoads[job.lane],
    distances = [0];
  for (let i = 1; i < points.length; i++)
    distances.push(
      distances[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]),
    );
  const a = points[job.shelter],
    b = points[job.shelter + 1];
  const angle = Math.atan2(b[0] - a[0], b[1] - a[1]);
  // Shelters stand on the verge. The map position and the actual bench share one survey.
  let verge = 3.9;
  if (!marchLocalFree(a[0] + Math.cos(angle) * verge, a[1] - Math.sin(angle) * verge, 0.45)) verge = -verge;
  const road = {
    points,
    distances,
    end: distances.at(-1),
    pause: distances[job.shelter],
    angle,
    bench: [a[0] + Math.cos(angle) * verge, a[1] - Math.sin(angle) * verge],
  };
  northWorkRoads.set(id, road);
  return road;
}
function northernHandState(g) {
  if (g.northHands) return g.northHands;
  const result = {};
  for (const [id, job] of Object.entries(northHands)) {
    const road = northernWorkRoad(id);
    result[id] = {
      along: road.end * job.at,
      dir: id === 'angler' ? -1 : 1,
      rest: 0,
      cover: 0,
      weatherAt: -1,
      sheltering: false,
      speed: 0,
    };
  }
  g.northHands = result;
  return result;
}
function validNorthernHands(g) {
  if (g.northHands == null) return true;
  return Object.keys(northHands).every((id) => {
    const h = g.northHands[id];
    return (
      h &&
      ['along', 'rest', 'cover', 'weatherAt', 'speed'].every((k) => Number.isFinite(h[k])) &&
      (h.dir === 1 || h.dir === -1) &&
      h.cover >= 0 &&
      h.cover <= 1 &&
      h.along >= 0 &&
      h.along <= 2000
    );
  });
}
function northernHandPosition(id, h) {
  const r = northernWorkRoad(id);
  let j = 1;
  while (j < r.points.length - 1 && r.distances[j] < h.along) j++;
  const a = r.points[j - 1],
    b = r.points[j],
    len = r.distances[j] - r.distances[j - 1];
  const u = Math.min(1, Math.max(0, (h.along - r.distances[j - 1]) / len));
  const dx = (b[0] - a[0]) / len,
    dz = (b[1] - a[1]) / len;
  let x = a[0] + dx * u * len + dz * 0.74,
    z = a[1] + dz * u * len - dx * 0.74;
  x += (r.bench[0] - x) * h.cover;
  z += (r.bench[1] - z) * h.cover;
  return { x, z, yaw: Math.atan2(h.dir * dx, h.dir * dz) };
}
function tickNorthernHands(dt) {
  const m = game.march;
  if (!m || m.z > -155) return;
  const state = northernHandState(game),
    now = countrySeconds(game);
  for (const [id, job] of Object.entries(northHands)) {
    const h = state[id],
      r = northernWorkRoad(id);
    if (h.weatherAt < now - 3.1 || h.weatherAt < 0 || h.weatherAt > now) {
      const p = northernHandPosition(id, h),
        front = countryFront(game, now, p.x, p.z);
      const hour = ((now % COUNTRY_DAY) * 24) / COUNTRY_DAY;
      const sleep = hour < 4.5 || hour > 22.3;
      h.sheltering = front.rain > (h.sheltering ? 0.28 : 0.54) || sleep;
      h.weatherAt = now;
    }
    const nearStop = Math.abs(h.along - r.pause) < 0.03;
    if (h.sheltering && nearStop) {
      h.cover = Math.min(1, h.cover + dt * 0.52);
      h.speed = h.cover < 1 ? 1.7 : 0;
      continue;
    }
    if (h.cover > 0) {
      h.cover = Math.max(0, h.cover - dt * 0.55);
      h.speed = 1.6;
      continue;
    }
    if (h.sheltering) {
      h.dir = h.along < r.pause ? 1 : -1;
      h.rest = 0;
    } else if (h.rest > 0) {
      h.rest = Math.max(0, h.rest - dt);
      h.speed = 0;
      continue;
    }
    h.speed = job.speed * (h.sheltering ? 1.35 : 1);
    // Leave room around the foreman's table and the ford signal at village stops.
    const goal = h.sheltering ? r.pause : h.dir > 0 ? r.end - 6.2 : 6.2;
    const move = Math.min(Math.abs(goal - h.along), h.speed * dt);
    h.along += Math.sign(goal - h.along) * move;
    if (!h.sheltering && Math.abs(goal - h.along) < 0.02) {
      h.dir = -h.dir;
      h.rest = 6 + (id === 'angler' ? 5 : 0);
    }
  }
}
function northernPasserAction() {
  if (!game.march || !game.northHands) return null;
  let pick = null,
    reach = 3.1;
  for (const [id, job] of Object.entries(northHands)) {
    const p = northernHandPosition(id, game.northHands[id]);
    const d = Math.hypot(game.march.x - p.x, game.march.z - p.z);
    if (d < reach) {
      reach = d;
      pick = {
        id: 'north-' + id,
        passer: id,
        label: 'Поговорить · ' + job.name,
        distance: d,
        facing: Math.abs(angles(Math.atan2(game.march.x - p.x, game.march.z - p.z) - game.yaw)),
      };
    }
  }
  return pick;
}
function northernPasserUse(action) {
  const id = action?.passer,
    job = northHands[id];
  if (!job || !game.march) return;
  const hand = game.northHands[id],
    place = northernHandPosition(id, hand);
  if (Math.hypot(game.march.x - place.x, game.march.z - place.z) > 3.5) return;
  const weather = countryFront(game, undefined, place.x, place.z);
  const options = [
    [
      'pin',
      'Попросить показать путь · ' + farlandSites[job.pin].title,
      () => {
        game.march.mark = job.pin;
        checkpoint();
        northWalk();
        notify('На карте отмечено · ' + farlandSites[job.pin].title);
      },
    ],
  ];
  if (id === 'angler' && game.coins >= 2 && game.stamina < 97)
    options.push([
      'fish',
      'Купить сушёного леща · 2 монеты',
      () => {
        if (game.coins >= 2 && game.stamina < 97) {
          game.coins -= 2;
          game.stamina = Math.min(100, game.stamina + 38);
          checkpoint();
        }
        northWalk();
        notify('Привал у дороги · силы восстановлены');
      },
    ]);
  northPage(
    job.name,
    job.detail + (hand.cover > 0.8 ? ' Под навесом сухо. Здесь можно открыть прогноз на привале.' : ''),
    [...options, northBack],
    id + (weather.rain > 0.4 ? '-wet' : '-fair'),
  );
}
function northernLeanTo(view, id) {
  const r = northernWorkRoad(id),
    [x, z] = r.bench;
  const shade = new THREE.Group(),
    wood = new THREE.MeshStandardMaterial({ color: 0x665744, roughness: 0.94 }),
    roof = new THREE.MeshStandardMaterial({ color: 0x5b5440, roughness: 0.93 });
  const plank = (w, h, d, x, y, z, mat, tilt = 0) => {
    const block = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    block.position.set(x, y, z);
    block.rotation.x = tilt;
    shade.add(block);
  };
  for (const x of [-1.34, 1.34]) {
    plank(0.12, 2.2, 0.14, x, 1.03, 0.65, wood);
    plank(0.13, 1.72, 0.14, x, 0.81, -0.78, wood);
  }
  for (let i = 0; i < 10; i++) plank(0.345, 0.105, 2.53, -1.48 + i * 0.325, 2.02, 0, roof, -0.31);
  plank(2.62, 0.15, 0.45, 0, 0.47, -0.51, wood);
  for (const x of [-1.04, 1.04]) plank(0.22, 0.48, 0.32, x, 0.22, -0.51, wood);
  shade.position.set(x, marchFloor(x, z), z);
  shade.rotation.y = r.angle + Math.PI * 0.5;
  view.scene.add(shade);
  return shade;
}
function drawNorthernHands(view, game, t) {
  if (game.march.z > -165 && !view.northWorkers) return;
  const layer = (view.northWorkers ||= { actors: {}, shelters: {} });
  const workers = northernHandState(game);
  for (const [id, job] of Object.entries(northHands)) {
    const h = workers[id],
      r = northernWorkRoad(id),
      p = northernHandPosition(id, h);
    const shelter = (layer.shelters[id] ||= northernLeanTo(view, id));
    shelter.visible = Math.hypot(game.march.x - r.bench[0], game.march.z - r.bench[1]) < 150;
    let actor = layer.actors[id];
    const nearby = Math.hypot(game.march.x - p.x, game.march.z - p.z) < 78;
    if (!nearby && !actor) continue;
    if (!actor) {
      actor = appearance(...job.costume, true);
      actor.userData.voiceNames = [job.name];
      view.scene.add(actor);
      layer.actors[id] = actor;
      const satchel = new THREE.Mesh(
        new THREE.BoxGeometry(0.27, 0.22, 0.13),
        new THREE.MeshStandardMaterial({
          color: id === 'wickman' ? 0x553d2a : id === 'angler' ? 0x866442 : 0x673c2e,
          roughness: 0.89,
        }),
      );
      const hips = actor.getObjectByName('Hips') || actor;
      satchel.position.set(-0.18, hips === actor ? 0.9 : -0.06, 0.12);
      satchel.rotation.z = -0.18;
      hips.add(satchel);
    }
    actor.visible = nearby;
    if (!nearby) continue;
    actor.position.set(p.x, marchFloor(p.x, p.z), p.z);
    actor.rotation.y = h.cover > 0.8 ? r.angle + Math.PI * 0.5 : p.yaw;
    poseCharacter(
      actor,
      h.cover > 0.99 ? 'sit' : h.speed > 0.1 ? 'walk' : 'idle',
      t + (id.length % 3) * 0.15,
      Math.min(1.4, Math.max(0.85, h.speed / 2)),
    );
  }
}
