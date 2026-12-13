'use strict';
// Footprints, road dust and splashes share bounded, reusable buffers. A
// footprint is created by the actual foot contact from the VRM step planner.
class Tracks {
  constructor(root) {
    const mist = new T.MeshBasicMaterial({ map: blob, transparent: true, opacity: 0.41, depthWrite: false });
    const clay = new T.MeshBasicMaterial({
      color: '#422422',
      opacity: 0.39,
      transparent: true,
      depthWrite: false,
    });
    const foam = new T.MeshBasicMaterial({
      color: '#e0feff',
      transparent: true,
      opacity: 0.71,
      depthWrite: false,
    });
    const stamp = canvas(64, 64),
      c = stamp.getContext('2d');
    c.fillStyle = '#fff';
    c.beginPath();
    c.ellipse(21, 31, 10, 19, 0.116, 0, TAU);
    c.ellipse(44, 31, 10, 19, -0.116, 0, TAU);
    c.fill();
    clay.map = new T.CanvasTexture(stamp);
    this.cap = 94;
    this.planes = group(root);
    this.sprites = instances(
      this.planes,
      geo('plane', () => new T.PlaneGeometry(1, 1)),
      mist,
      this.cap,
      false
    );
    // Instance colour changes the shader variant. Allocate it before the
    // graphics warm-up, even while the emitter has no visible particles.
    this.sprites.setColorAt(0, new T.Color());
    this.sprites.renderOrder = 1;
    this.prints = instances(
      this.planes,
      geo('plane', () => new T.PlaneGeometry(1, 1)),
      clay,
      this.cap,
      false
    );
    this.ripple = instances(
      this.planes,
      geo('hoop', () => new T.RingGeometry(0.83, 1, 28)),
      foam,
      24,
      false
    );
    this.tmp = new T.Object3D();
    this.dust = [];
    this.marks = [];
    this.rings = [];
  }
  emit(x, z, yaw, t, fast = false, hoof = false, footY = null) {
    if (inside) return;
    const wet = waterDepth(x, z) > 0.121;
    const y = footY ?? surface(x, z);
    const water = wet ? waterInfo(x, z).level + 0.066 : 0;
    const snowy = y > 36;
    if (wet) {
      this.rings.unshift({ x, y: water, z, t });
      if (this.rings.length > 24) this.rings.pop();
    } else if (hoof && road(x, z) < 2.79 && !bridge(x, z) && !passBridge(x, z)) {
      const p = this.tmp;
      p.position.set(x, y + 0.029, z);
      const f = sin(yaw),
        h = cos(yaw);
      const gradeZ = surface(x - 0.1 * f, z - 0.1 * h) - surface(x + 0.1 * f, z + 0.1 * h);
      const gradeX = surface(x + 0.1 * h, z - 0.1 * f) - surface(x - 0.1 * h, z + 0.1 * f);
      p.rotation.set(-PI / 2 + Math.atan2(gradeZ, 0.2), yaw, Math.atan2(gradeX, 0.2), 'YXZ');
      p.scale.setScalar(1);
      p.updateMatrix();
      this.marks.unshift({ t, p: p.matrix.clone() });
      if (this.marks.length > this.cap) this.marks.pop();
    }
    const path = road(x, z) < 2.41,
      steep = !!game?.scree;
    if (!wet && !steep && (climate.rain.value > 0.41 || Math.random() < (fast ? (path ? 0.06 : 0.32) : 0.79)))
      return;
    for (let i = 0; i < (wet ? 4 : fast ? 3 : 1); i++) {
      const a = yaw + PI + Math.random() * 2 - 1,
        s = 0.1 + Math.random() * 0.88;
      this.dust.unshift({
        x,
        y: wet ? water : y + 0.062,
        z,
        dx: s * sin(a),
        dy: wet ? 1 + Math.random() * 1.19 : 0.41 + Math.random() * 0.721,
        dz: s * cos(a),
        t,
        life: wet ? 0.53 : steep ? 0.67 : 0.429,
        size: wet ? 1 : steep || hoof ? 1.056 : path ? 0.849 : 0.634,
        wet,
        tint: wet ? 0xd6faff : snowy ? 0xf3ffff : steep ? 0xa79286 : path ? 0xb99b71 : 0x97846c,
      });
    }
    this.dust.length = min(this.cap, this.dust.length);
  }
  update(t) {
    const p = this.tmp,
      shade = new T.Color();
    this.sprites.count = this.ripple.count = this.prints.count = 0;
    for (const a of this.dust) {
      const u = t - a.t;
      if (u > a.life) continue;
      p.position.set(a.x + a.dx * u, a.y + a.dy * u - (a.wet ? 3.419 : 0.468) * u * u, a.z + a.dz * u);
      p.quaternion.copy(camera.quaternion);
      const k = a.size * (a.wet ? 0.329 : 1) * (0.45 + u * 0.77) * smooth(1, 0.21, u / a.life);
      p.scale.set(k, k, 1);
      p.updateMatrix();
      this.sprites.setColorAt(
        this.sprites.count,
        shade.setHex(a.tint).multiplyScalar(0.3 + 0.7 * climate.light.value)
      );
      this.sprites.setMatrixAt(this.sprites.count++, p.matrix);
    }
    for (const a of this.marks) {
      if (t - a.t > 7.3) break;
      const k = 0.327 * smooth(7.3, 5.144, t - a.t);
      p.matrix.copy(a.p).scale(vec(k, k * 1.38, 1));
      this.prints.setMatrixAt(this.prints.count++, p.matrix);
    }
    for (const a of this.rings) {
      const d = t - a.t;
      if (d > 1.17) break;
      p.position.set(a.x, a.y - d * 0.048, a.z);
      p.rotation.set(-PI / 2, 0, 0);
      p.scale.setScalar(0.089 + d * 1.121);
      p.updateMatrix();
      this.ripple.setMatrixAt(this.ripple.count++, p.matrix);
    }
    if (this.sprites.instanceColor) this.sprites.instanceColor.needsUpdate = true;
    for (const batch of [this.sprites, this.prints, this.ripple]) batch.instanceMatrix.needsUpdate = true;
  }
  dispose() {
    this.prints.material.map.dispose();
    for (const m of [this.prints, this.sprites, this.ripple]) m.material.dispose();
  }
}
function footSound(g, motion) {
  if (!motion.sfxEvents.length) return;
  for (const step of motion.sfxEvents) {
    if (step.type !== 'step' || step.speed < 0.13 || step.crouch > 0.61 || g.mount || g.seatChange) continue;
    if (waterDepth(step.x, step.z) > 0.12) ui.audio.play('splash');
    else if (inside || bridge(step.x, step.z)) ui.audio.play('wood');
    else ui.audio.play('step');
    if (!inside && !(g.p.lift > 1))
      world.tracks.emit(step.x, step.z, g.p.yaw, g.s.time, step.speed > 3.64, false, step.y);
  }
  motion.sfxEvents.length = 0;
}
function perfectStep(g) {
  const p = g.p;
  let danger = g.s.entities.find(
    (n) =>
      n.hp > 0 &&
      g.hostile(n) &&
      n.delay > 0 &&
      n.delay < 0.243 &&
      (n.targets?.some((v) => dist(v, p) < v.radius + 0.216) ||
        (n.intent !== 'loose' &&
          (n.aimId === -1 || n.aimId == null) &&
          dist(n, p) < (intents[n.intent]?.distance || 2.634) + 0.549 &&
          cos(angle(n, p) - n.yaw) > cos(intents[n.intent]?.arc || 1.596)))
  );
  if (!danger)
    danger = g.shots.find((v) => v.owner && v.victim === p && dist(v.obj.position, p) < 3.69)?.owner;
  if (!danger) danger = g.orbs?.find((v) => v.ttl > 0 && dist(v.q.position, p) < 2.19)?.n;
  if (!danger) return;
  p.resonance = min(100, p.resonance + 24);
  g.flurryEnd = g.s.time + 1.757;
  g.immune = 0.772;
  retaliation(g, danger, true);
}
function diveLand(g) {
  const p = g.p;
  const power = min(1, (p.dive || 1) / 14);
  const radius = 3.58 + power * 3.63;
  p.dive = 0;
  g.immune = 0.674;
  g.shake = 0.212;
  g.combatPose = 0.41;
  for (let i = 0; i < 3; i++) {
    const m = ringMesh(radius - i * 0.16, 0.16, TAU, ['#fffce0', '#ffcd5a', '#44ebc9'][i], 1);
    m.position.set(p.x, walkingSurface(p.x, p.z) + 0.173 + i * 0.077, p.z);
    g.trails.push({ m, time: -0.036 * i, power: true });
  }
  for (const n of g.s.entities)
    if (n.hp > 0 && g.hostile(n) && dist(n, p) < radius && world.clear(p, n, 0.044)) {
      g.damage(n, 53 + power * 63 + p.power, true);
      n.stun = 1.06;
      n.delay = 0;
    }
  g.spark(p, '#7bffe2', 18);
  ui.audio.play('bump');
  ui.audio.play('resonance');
}
