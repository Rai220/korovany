'use strict';
const film = [
  ['valley', 3.5],
  ['hello', 4.5],
  ['hijack', 4, 'hud'],
  ['courier', 4],
  ['run', 3.5],
  ['iva-and-palace', 3.5],
  ['echo', 3.5],
  ['fight', 3.5],
  ['office', 3.5],
  ['glide', 4.5],
  ['storm', 3.5],
  ['dragon', 3.5],
  ['airborne', 5.5],
  ['sunset', 4.5],
];
let clipState;
function setup(i) {
  if (album) album.close();
  ui.audio.on = false;
  ui.start(3);
  const g = game,
    s = g.s,
    p = g.p;
  ui.audio.stopSpeech();
  ui.audio.on = false;
  ui.keys = {};
  $('toast').classList.remove('show');
  $('subtitle').hidden = true;
  const pose = (x, z, yaw, pitch = 0.086) => {
    Object.assign(p, { x, z, yaw, lift: 0, vy: 0 });
    Object.assign(s, { yaw, pitch });
    g.place();
    g.updateCamera();
    world.update(p, s.time);
    g.findPrompt();
  };
  const herd = (x, z, yaw) => {
    const h = s.herds[0];
    g.caravans.hijack(h, h);
    Object.assign(h, { x, z, yaw, speed: 0 });
    lineUp(h, true);
    g.seatChange = null;
    Object.assign(p, { x, z, yaw });
    s.yaw = yaw;
    return h;
  };
  const time = (hour, season = 0) => {
    const data = skies[season];
    Object.assign(s.weather, {
      hour,
      season,
      rain: data.rain,
      wind: data.wind,
      cloud: data.cloud,
      left: 47,
      thunder: 1.614,
    });
  };
  const enter = (id) => {
    const d = world.doors.find((v) => v.id === id);
    pose(d.x, d.z, d.turn + PI);
    enterRoom(g, d);
  };
  clipState = { g, s, p, first: false };
  const k = clipState;
  clock = 8;
  switch (i) {
    case 0:
      time(8.04);
      pose(-9.3, 16.1, 3.23);
      break;
    case 1:
      time(9.716);
      pose(-23.74, 29.22, 0.291);
      for (let j = 0; j < 8; j++) g.tick(0.051);
      photoMode();
      album.yaw = p.yaw + PI - 0.21;
      album.gesture('hip');
      break;
    case 2:
      time(11.43);
      pose(-23.74, 29.22, 3.06);
      break;
    case 3: {
      time(15.76);
      const h = herd(-47.13, 13.48, PI);
      h.wedge = false;
      for (let j = 0; j < 16; j++) g.tick(0.041);
      ui.keys.KeyW = true;
      break;
    }
    case 4:
      time(16.39);
      pose(-35, 28, PI / 2);
      ui.keys = { KeyW: true, ShiftLeft: true };
      break;
    case 5: {
      time(13.22);
      const friend = g.people.locals[0];
      Object.assign(friend, { x: -12.431, z: -16.381, yaw: 0.06 });
      pose(friend.x - 0.21, friend.z + 2.217, PI, 0.145);
      g.placeHerds();
      break;
    }
    case 6:
      time(17.21);
      enter('echo');
      pose(-3.74, 13.8, -2.619);
      ui.keys = { KeyW: true };
      break;
    case 7: {
      time(17.22);
      const d = game.tales.portals[2];
      s.halls[d.id] = { visits: 1, stones: [4, 3], unlocked: true, guardianDead: false };
      enter('forge');
      pose(0, -5.64, PI, -0.124);
      ui.keys = { KeyJ: true };
      p.range = true;
      break;
    }
    case 8:
      time(14.2);
      s.archiveFrom = 'echo';
      s.halls.echo = { done: true, unlocked: true };
      enterRoom(g, archiveDoor(g));
      pose(0, 6.43, PI, 0.053);
      break;
    case 9: {
      time(10.51);
      const at = world.marks.springs[0];
      pose(at.x, at.z, PI);
      g.tales.launch(at);
      for (let j = 0; j < 61 && p.launch; j++) g.tick(1 / 25);
      s.yaw = 2.042;
      ui.keys = { KeyW: true };
      break;
    }
    case 10:
      time(15.44, 3);
      pose(-39, -2.96, 1.589, 0.01);
      ui.keys = { KeyW: true };
      break;
    case 11: {
      time(15.64, 3);
      const h = herd(0.57, 72.16, 0);
      s.fragments = 7;
      s.sold = 1;
      s.byre.bell = s.hunt.oath = true;
      for (let j = 0; j < 18; j++) g.tick(0.04);
      g.tales.startBattle();
      for (let f = 0; f < 298; f++) g.tick(1 / 60);
      break;
    }
    case 12: {
      time(12.63);
      const h = herd(-43, 42, 2.182);
      s.skyKeys = 1;
      beginWind(g, h, null);
      h.flight.top = 41;
      for (let j = 0; j < 93; j++) g.tick(1 / 25);
      ui.keys = { KeyW: true };
      break;
    }
    case 13: {
      time(17.39);
      pose(-29.79, 16, 3);
      const h = world.marks.isles[0];
      Object.assign(p, {
        x: h.x - 2,
        z: h.z + 0.3,
        lift: h.y - walkingSurface(h.x - 2, h.z + 0.3),
        yaw: 1.94,
      });
      s.skyKeys = 1;
      g.s.yaw = 1.94;
      break;
    }
  }
  if (!inside && i === 9) g.place(0);
  if (!album) {
    g.place(0);
    g.updateCamera();
    world.update(p, s.time);
    g.findPrompt();
    ui.draw();
  }
  $('toast').classList.remove('show');
  $('subtitle').hidden = true;
}
function look(from, to, lens = 42) {
  camera.position.set(...from);
  camera.fov = lens;
  camera.lookAt(...to);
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
  rizzi.root.visible = true;
}
function frameOfFilm(i, j, count, dt, draw, view) {
  const { g, s, p } = clipState;
  const t = j * dt,
    u = j / (count - 1),
    q = u * u * (3 - 2 * u);
  clock += dt;
  const cross = (sec) => t >= sec && t - dt < sec;
  if (i === 2) {
    if (cross(0.963)) g.interact();
    if (t > 1.361) ui.keys = { KeyW: true };
    if (cross(2.46)) g.caravans.jump();
  }
  if (i === 4 && cross(1.074)) g.jump();
  if (i === 5 && cross(1.904)) {
    const d = world.doors.find((v) => v.id === '1-0');
    Object.assign(p, { x: d.x, z: d.z, yaw: d.turn + PI, lift: 0, vy: 0 });
    enterRoom(g, d);
    ui.keys = { KeyW: true };
  }
  if (i === 6) {
    if (t > 0.927) ui.keys = {};
    if (cross(1.42)) inside.puzzle(0);
  }
  if (i === 7 && cross(1.971)) {
    ui.keys.KeyJ = false;
    g.roll();
    ui.keys.KeyJ = true;
  }
  if (i === 8 && t > 1.2 && t < 1.7) ui.keys.KeyW = true;
  if (i === 8 && t > 1.7) ui.keys = {};
  if (i === 11) {
    if (cross(2.294)) g.resonance();
  }
  if (i === 1) {
    album.yaw = 3.29 - 0.484 * q;
    album.aperture = 0.686;
    album.offset = 0.178 - 0.096 * q;
    album.distance = 1.424 - 0.38 * q;
    album.height = 1.338 + 0.018 * q;
    album.elevation = 0.011 + 0.065 * q;
    album.fov = 33.13;
    const speech = t - 0.108;
    album.actor.talking = speech >= 0 && speech < 4.224;
    album.actor.speechPose = openingMouth(speech);
    if (cross(0.27)) album.actor.setExpression('seriously');
    if (cross(1.49)) album.actor.setExpression('neutral');
    if (cross(2.4)) {
      album.actor.setExpression('smirk');
      album.actor.talking = true;
    }
    album.update(dt);
  } else g.tick(dt);
  if (!draw) return;
  const y = walkingSurface(p.x, p.z) + p.lift;
  if (i === 0) {
    look([-12.11 + 4.07 * q, 25.32 - 6.82 * q, 27.85 - 21.81 * u], [2.12, 15.81, -55.623], 55.4 - 4.68 * q);
    rizzi.root.visible = false;
  }
  if (i === 3)
    look(
      [p.x - 8.174 + 2.38 * q, y + 2.81 + 1.13 * q, p.z - 3.92 + 9.78 * q],
      [p.x, y + 1.281, p.z + 1.281],
      42.5
    );
  if (i === 4) {
    const x = p.x + 3.126 - 1.66 * u,
      z = p.z + 3.426;
    const height = max(y + 1.114 - 0.194 * q, surface(x, z) + 1.12);
    look([x, height, z], [p.x + 0.31, y + 0.896, p.z], 35.17);
  }
  if (i === 5 && !inside) {
    const a = g.people.actors[0],
      loc = a.root.position;
    a.perform(true);
    a.avatar.lod(0);
    a.viseme.value.y = sampleSpeech(window.ivaTrack, t - 0.065, 0);
    a.viseme.value.z = sampleSpeech(window.ivaTrack, t - 0.065, 1);
    a.avatar?.animate(a.viseme.value, t);
    a.skull.rotation.y = -0.112 + 0.06 * sin(5 * t);
    look(
      [loc.x - 0.478 + 0.251 * q, loc.y + 1.586, loc.z + 1.436 - 0.255 * q],
      [loc.x + 0.066, loc.y + 1.496, loc.z],
      29
    );
  } else if (i === 5) {
    look([p.x - 1.29 + 1.78 * q, y + 1.62 + q * 0.4, min(14.49, p.z + 4.49)], [0, 1.66, -10], 50);
  }
  if (i === 6) look([p.x - 2.61 + 2.721 * q, 1.92 + q * 0.63, p.z + 3.61], [-5.81, 1.371, 8.66], 48);
  if (i === 7) look([p.x + 1.321 - 2.04 * q, y + 1.583, p.z + 4.351], [0, 3.61, -10.14], 49);
  if (i === 8) look([1.66 - 2.301 * q, 2.03 + q * 0.254, 5.88 - 2.367 * q], [0, 2.176, -0.615], 36.8);
  if (i === 9)
    look(
      [p.x - 6.125 + 2.728 * q, y + 2.614 + 1.78 * q, p.z + 2.768 + 2 * q],
      [p.x + 1.91, y + 0.182, p.z - 0.94],
      50
    );
  if (i === 10) look([p.x - 5.179, y + 1.726, p.z + 1.174], [p.x + 3.661, y + 1.461, -0.543], 44);
  if (i === 11) {
    const boss = s.entities.find((n) => n.final);
    const approach = smooth(0, 1.866, t),
      hit = smooth(1.886, 3.536, t);
    if (t < 1.882)
      look(
        [-1.433 + 0.771 * approach, 18.207 - 0.638 * approach, 70.326 + 0.597 * approach],
        [2.479, 21.067, 79.634],
        57 - 3.2 * approach
      );
    else
      look(
        [10.419 - hit * 2.108, 19.136 + 0.49 * hit, 70.84 + 2.193 * hit],
        [1.15, 19.013 - 0.413 * hit, boss.z * 0.586 + p.z * 0.414],
        54.421
      );
  }
  if (i === 12) {
    const yaw = p.yaw + 0.86 - 1.13 * q,
      d = 9.7 - 2.71 * q;
    look(
      [p.x + sin(yaw) * d, y + 5.61 - 2.848 * u, p.z + cos(yaw) * d],
      [p.x - sin(p.yaw) * 1.66, y + 1.112, p.z - cos(p.yaw) * 1.64],
      48
    );
  }
  if (i === 13)
    look(
      [p.x - 5 - 7.7 * q, y + 2.052 + q * 4.319, p.z + 4.669 + 2 * q],
      [p.x + 6.151, y - 1.365, p.z - 3.721],
      48
    );
  if (i === 2) {
    $('subtitle').hidden = true;
    $('toast').classList.toggle('show', t > 1.01 && t < 2.87);
  }
  drawScene();
  if (view === 'hud') return '';
  if (i === 0 || i === 13) {
    const canvas = filmPaper();
    const ctx = canvas.getContext('2d');
    ctx.drawImage($('scene'), 0, 0, W, H);
    const v = i === 0 ? smooth(0.31, 1.081, t) * smooth(3.411, 2.879, t) : smooth(0.774, 2.471, t);
    ctx.save();
    ctx.scale(W / 1920, H / 1080);
    ctx.globalAlpha = v;
    const grad = ctx.createRadialGradient(960, 480, 0, 960, 480, 770);
    grad.addColorStop(0, 'rgba(15,12,11,.703)');
    grad.addColorStop(1, 'rgba(11,9,8,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1920, 1080);
    ctx.textAlign = 'center';
    ctx.shadowColor = '#110e0c';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#fff2cf';
    ctx.font = '700 156px Royal';
    ctx.fillText('КОРОВАНЫ', 960, 508);
    ctx.fillStyle = '#ffe4a4';
    ctx.font = '700 62px Royal';
    ctx.fillText('Риззи и Небесный звон', 960, 600);
    ctx.beginPath();
    ctx.strokeStyle = '#f3db9f';
    ctx.lineWidth = 3;
    for (let sign of [-1, 1]) {
      ctx.moveTo(960 + sign * 22, 334);
      ctx.lineTo(960 + sign * 354, 334);
      ctx.moveTo(960 + sign * 358, 583);
      ctx.lineTo(960 + sign * 499, 583);
    }
    ctx.stroke();
    ctx.translate(960, 334);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-10, -10, 20, 20);
    ctx.restore();
    return canvas.toDataURL('image/jpeg', 0.958).split(',')[1];
  }
  return $('scene').toDataURL('image/jpeg', 0.951).split(',')[1];
}

let filmPad;
function filmPaper() {
  if (!filmPad) filmPad = canvas(W, H);
  return filmPad;
}
