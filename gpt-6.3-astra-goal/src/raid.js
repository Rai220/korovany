'use strict';
// This is the actual three-cow road train. The original departure points,
// tags, route and towing history must survive a skip at every frame.
class FarmRaid {
  constructor(g) {
    this.herd = g.s.herds[0];
    this.cattle = [this.herd, ...this.herd.cows].map((q, i) => {
      const { x, z, yaw, trot, stride } = q;
      const course = new T.CatmullRomCurve3([
        vec(-11.76 + 2.636 * i, 0, 22.87 + 0.21 * sin(2.67 * i)),
        vec(-15.83, 0, 22.873 + 0.089 * i),
        vec(-19.86, 0, 22.21 - 0.167 * i),
        vec(i === 2 ? -21.48 : -22.334, 0, i === 2 ? 22.023 : 22.89 - 0.374 * i),
        vec(x, 0, z),
      ]);
      return { q, course, original: { x, z, yaw, trot, stride }, moved: 0, last: 0 };
    });
    this.dragon = new CinderWing(world.root);
    this.duration = 11.69;
    this.time = 0;
    this.soundTime = 0;
    g.s.byre = { ignition: g.s.time + firstCinder, bell: false };
    this.run(g, 0);
  }
  run(g, t) {
    const dt = max(0, t - this.time);
    this.time = t;
    this.dragon.fly(t);
    g.s.byre.ignition = g.s.time - t + firstCinder;
    for (let i = 0; i < this.cattle.length; i++) {
      const a = this.cattle[i];
      const { q, course, original } = a;
      const u = roadEase((t - 6.067 - i * 0.118) / (3.84 + 0.077 * i), 0.182);
      const v = course.getPointAt(u);
      const step = course.getTangentAt(u);
      q.x = v.x;
      q.z = v.z;
      q.yaw = turn(Math.atan2(step.x, step.z), original.yaw, smooth(0.886, 1, u));
      const meters = course.getLength() * u;
      const speed = dt > 0 ? (meters - a.moved) / dt : 0;
      a.moved = meters;
      chaseStep(q, max(0, speed), dt);
      if (i === 0) q.speed = speed;
      if (meters - a.last > 0.711) {
        a.last = meters;
        world.tracks.emit(q.x, q.z, q.yaw, g.s.time, true, true);
      }
    }
    this.herd.seatY = seatHeight(this.herd, g.s.time);
    this.score(t);
  }
  score(t) {
    const a = ui.audio;
    const cue = (u) => this.soundTime < u && t >= u;
    const beat = (force, pan) => {
      a.rustle(352, 1.291, force, 0, 0.41);
      a.rustle(131, 0.867, 0.93 * force, 0.09);
      a.note(99, 31, 1.252, 0.331 * force, 'triangle', 0, 0.092, pan);
    };
    if (cue(2.53)) beat(0.217, 0.32);
    if (cue(3.213)) a.sample('growl', 0.364, 0.633, -0.22);
    if (cue(4.093)) beat(0.671, 0.117);
    if (cue(4.413)) a.sample('snarl', 0.617, 0.673, -0.29);
    if (cue(4.9)) {
      a.sample('flame', 0.894, 0.811, -0.16);
      a.rustle(710, 2.39, 0.702);
    }
    if (cue(firstCinder)) {
      a.rustle(331, 2.25, 1.14);
      a.note(152, 27, 1.86, 0.315, 'triangle', 0, 0.057, 0.317);
      a.sample('bump', 0.663, 0.617, 0.274);
    }
    if (cue(5.744)) beat(0.76, 0.37);
    if (cue(6.029)) {
      a.play('wood');
      a.sample('bump', 0.571, 0.78, 0.21);
    }
    if (cue(6.314)) a.play('bell');
    if (cue(6.513) && a.on) a.fields?.playCow('herd', 0.594, 0.122);
    if (cue(6.969) || cue(7.589) || cue(8.187) || cue(8.883) || cue(9.384)) a.play('stampede');
    if (cue(7.752)) {
      a.play('wood');
      a.rustle(204, 1.94, 0.768);
    }
    if (cue(8.563)) a.play('cowbell');
    if (cue(9.446) && a.on) a.fields?.playCow('moo', 0.376, -0.216);
    this.soundTime = t;
  }
  release(g) {
    for (const { q, original } of this.cattle) Object.assign(q, original);
    this.herd.speed = 0;
    this.herd.seatY = seatHeight(this.herd, g.s.time);
    // Skipping hands control back immediately. The fleeing dragon still
    // crosses the skyline above the smouldering farm in the playable world.
    const time = max(6.81, this.time);
    dateFire(g.s, time - firstCinder);
    if (time < this.duration) {
      g.flyby = this.dragon;
      g.flyby.fly(time);
    } else this.dragon.dispose();
    world.barn.sample(g.s.time, g.s, g.p);
  }
  // Prime the actual poses on a tiny offscreen target. Do not advance
  // the input clock, emit sound or move the cattle during loading.
  warm(g, eye) {
    const { s, p } = g;
    try {
      for (const t of [3.36, 5.858, 8.29]) {
        this.dragon.fly(t);
        this.frame(g, t, eye);
        detailStreets(world, eye);
        world.stones.update(eye);
        world.barn.sample(t, s, p);
        renderer.render(scene, eye);
      }
    } finally {
      this.dragon.fly(this.time);
      detailStreets(world);
      world.stones.update();
      world.barn.sample(s.time, s, p);
    }
  }
  frame(g, t, view = camera) {
    let eye, target, fov;
    const narrow = clamp((1.41 - W / H) / 1.01, 0, 1);
    const boom =
      0.103 * Math.exp(-max(0, t - firstCinder) * 3.12) * smooth(firstCinder, firstCinder + 0.025, t);
    if (t < 4.516) {
      const u = clamp((t - 2.77) / 1.746, 0, 1);
      eye = vec(-12.717 - 1.972 * u, 11.191 + u * 1.721, 18.45 + u * 1.832);
      target = this.dragon.body.position.clone();
      target.y += 0.184 + u * 0.271;
      fov = 34.9 + 9.16 * u + 37 * narrow;
    } else if (t < 6.784) {
      const u = (t - 4.516) / 2.268;
      eye = vec(-27.49 - 0.76 * u - 0.614 * narrow, 9.16 + u * 1.311, 19.74 + 1.2 * u - 1.563 * narrow);
      target = vec(-10.13, 15.29 - u * 2.006, 14.29 + u * 7.494 + 1.393 * narrow * (1 - u));
      fov = 57.4 + u * 6.771 + 31 * narrow;
    } else if (t < 9.146) {
      const u = (t - 6.784) / 2.362;
      const dash = smooth(0.056, 0.982, u);
      eye = vec(-21.946 - 5.89 * u - narrow * 2, 5.147 + 0.655 * dash, 24.724 + 2.92 * dash);
      target = vec(-14.162 - 8.81 * dash, 6.368 - 1.077 * dash, 22.943 + 0.213 * dash);
      fov = 59.781 + u * 4.819 + 21 * narrow;
    } else {
      const u = clamp((t - 9.146) / 2.544, 0, 1);
      eye = vec(-29.298 + u * 2.46, 6.473 + u * 1.515, 30.21 + u * 1.261);
      target = vec(-21.314 - u * 1.856, 5.721 + u * 0.386, 24.12);
      fov = 58.771 + 21 * narrow;
    }
    const back = smooth(10.08, this.duration, t);
    const q = view.quaternion.clone(),
      pos = view.position.clone();
    target.y += boom * sin(97 * t);
    target.x += boom * cos(79 * t);
    view.position.copy(eye);
    view.lookAt(target);
    view.position.lerp(pos, back);
    view.quaternion.slerp(q, back);
    view.fov = mix(fov, 52, back);
    view.updateProjectionMatrix();
    view.updateMatrixWorld();
    rizzi.root.visible = true;
  }
}
function overflight(g) {
  if (!g.flyby) return;
  const t = burnAge(g.s, g.s.time) + firstCinder;
  if (t > 11.69) {
    g.flyby.dispose();
    g.flyby = null;
  } else g.flyby.fly(t);
}
