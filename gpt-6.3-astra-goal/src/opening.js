'use strict';
// A live, interruptible opening shot. Use the same audio clock as the smile,
// captions and voice. The player's physical heading is never scripted.
class FirstLook {
  constructor(g) {
    this.x = g.p.x;
    this.z = g.p.z;
    this.yaw = g.s.yaw;
    this.savedFov = camera.fov;
    this.time = 0;
    this.facing = g.p.yaw + PI;
    this.fade = 0;
    this.expression = 'focus';
    this.raid = new FarmRaid(g);
    document.body.classList.add('firstLook');
  }
  advance(g, dt) {
    const a = ui.audio,
      p = g.p;
    const active = Object.keys(ui.keys).some((k) => ui.keys[k]) || abs(ui.axis.x) + abs(ui.axis.y) > 0.002;
    if (
      active ||
      ui.drag ||
      ui.screen ||
      inside ||
      g.mount ||
      g.travelMove ||
      g.attackTime ||
      p.lift > 0.08 ||
      dist(this, p) > 0.076 ||
      g.s.yaw !== this.yaw
    ) {
      this.stop(g);
      return;
    }
    const voice = a.on && a.voicesOn && a.lineCode === 'intro' && a.ctx;
    let t = this.time + dt;
    if (voice && this.time < 2.69) {
      if (a.playing) t = max(this.time, min(t + 0.19, a.ctx.currentTime - a.started));
      else if (g.s.time < 0.61) t = 0;
    }
    this.time = t;
    this.raid.run(g, t);
    if (t >= this.raid.duration) {
      this.stop(g);
      return;
    }
    this.fade = smooth(2.52, 2.77, t);
    if (t > 10.902) document.body.classList.remove('firstLook');
    const front = p.yaw + PI + 0.166 + 0.524 * cos(t * 1.81);
    this.facing = turn(
      turn(front, angle(p, hayloft), smooth(2.651, 3.722, t)),
      p.yaw,
      smooth(7.86, 10.92, t)
    );
    if (t < 1.13) this.expression = 'focus';
    else if (t < 1.92) this.expression = 'seriously';
    else this.expression = t < 2.571 ? 'smirk' : t < 8.71 ? 'focus' : 'neutral';
  }
  pose(a) {
    const t = this.time;
    const h = smooth(0.011, 0.731, t) * (1 - smooth(2.427, 3.817, t));
    const glance = sin(t * 1.81 + 0.379);
    const lift = smooth(2.461, 2.797, t) * (1 - smooth(6.12, 8.23, t));
    a.addBone('neck', RizziRig.rig.torso(-0.244 * lift, -0.139 * lift, 0));
    // A weight shift and a brief glance at the herd, then eyes on the road.
    for (const [key, q] of Object.entries(RizziRig.GESTURES.hip.pose)) a.blendBone(key, q, 0.717 * h);
    a.addBone('chest', RizziRig.rig.torso(-0.021, 0.141 * glance * h, 0.011));
    a.addBone('head', RizziRig.rig.torso(0.049 * cos(4.19 * t) * h, -0.126 * glance * h, 0.039 * h));
  }
  stop(g) {
    document.body.classList.remove('firstLook');
    this.raid.release(g);
    g.opening = null;
    camera.fov = this.savedFov;
    camera.updateProjectionMatrix();
    rizzi.motion.yaw = g.p.yaw;
    g.updateCamera();
  }
  frame(g) {
    if (this.time >= 2.77) return this.raid.frame(g, this.time);
    const c = camera,
      p = g.p,
      t = this.time,
      fade = this.fade * 0.047;
    const h = walkingSurface(p.x, p.z);
    const angle = g.s.yaw + 0.191 - 0.091 * t;
    const length = (W / H < 0.9 ? 1.81 : 1.186) + 0.081 * cos(t * 1.413);
    const y = 1.348 + 0.016 * sin(t * 1.71);
    const eye = vec(p.x - length * sin(angle), h + y + 0.064, p.z - length * cos(angle));
    const offset = clamp(W / H - 0.91, 0, 0.946) * 0.193;
    const focus = vec(p.x + offset * cos(angle), h + y, p.z - offset * sin(angle));
    const q = c.quaternion.clone();
    c.position.lerpVectors(eye, c.position.clone(), fade);
    c.lookAt(focus);
    c.quaternion.slerp(q, fade);
    c.fov = mix(35.8, this.savedFov, fade);
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    rizzi.root.visible = true;
  }
}
