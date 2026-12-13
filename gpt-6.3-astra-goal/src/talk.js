'use strict';
// Conversations leave the simulation paused. Only the interlocutor, their
// expressions, and the lens advance. The camera never mutates the save state.
class Conversation {
  static begin(screen) {
    if (!game || !['host', 'resident', 'talk'].includes(screen)) return null;
    const i = screen === 'talk' ? 1 : game.people.id;
    const a =
      screen === 'host'
        ? inside?.guide
        : i === 1 && game.role === 1
          ? game.actors.get(game.commander)
          : game.people.actors[i];
    if (!a?.identity) return null;
    if (!inside) {
      // An interaction and a village's first visible frame can coincide.
      const speaker = game.people.local(i);
      a.root.position.set(speaker.x, surface(speaker.x, speaker.z), speaker.z);
      a.root.visible = true;
      world.update(game.p, game.s.time);
    }
    let key =
      screen === 'host' ? hostLine(inside.door) : game.s.errands[i] >= 2 ? 'return' + i : patrons[i].speech;
    if (screen === 'resident' && i === 0 && showBell(game)) key = 'ashOath';
    if (screen === 'talk') key = game.s.stage === 0 ? 'guard' : game.s.stage === 2 ? 'orders' : 'assault';
    return new Conversation(a, key);
  }
  constructor(a, code) {
    this.actor = a;
    this.code = code;
    this.age = 0;
    if (inside) {
      this.room = inside;
      const lamp = inside.point;
      this.lighting = {
        color: lamp.color.clone(),
        intensity: lamp.intensity,
        pos: lamp.position.clone(),
        ambient: inside.ambient.intensity,
        glow: inside.ambient.color.clone(),
      };
      // Keep the hearth behind the listener. Borrow the carried lamp as
      // a neutral key light so the interlocutor isn't blown out at arm's length.
      lamp.color.set('#fff0df');
      lamp.intensity = 9.1;
      inside.ambient.intensity *= 0.537;
      inside.ambient.color.lerp(new T.Color('#ffdca5'), 0.286);
    }
    this.eye = a.root.position.clone();
    this.saved = { yaw: a.root.rotation.y, near: camera.near, fov: camera.fov, hero: rizzi.root.visible };
    a.root.rotation.y = angle(this.eye, game.p);
    this.size = a.root.scale.y;
    this.angle = this.findAngle(a.root.rotation.y);
    this.look = turn(a.root.rotation.y, this.angle, 1) - a.root.rotation.y;
    camera.near = 0.101;
    rizzi.root.visible = false;
    this.hidden = [];
    // A squad can be following the hero. Suppress bodies between lens and
    // subject rather than hiding every other character in the settlement.
    if (!inside) {
      const pos = vec(this.eye.x + 1.13 * sin(this.angle), 0, this.eye.z + 1.13 * cos(this.angle));
      for (const v of [...game.actors.values(), ...game.people.actors]) {
        if (v === a || !v.root.visible || dist(v.root.position, pos) > 1.34) continue;
        this.hidden.push(v.root);
        v.root.visible = false;
      }
    }
    $('overlay').classList.add('inTalk');
    document.body.classList.add('speakingScene');
    const h = $('panel').querySelector('h2');
    if (h && ui.audio.on && ui.audio.voicesOn) {
      const listen = document.createElement('button');
      listen.className = 'repeatLine';
      listen.dataset.action = 'repeatLine';
      listen.title = 'Прослушать ещё раз';
      listen.setAttribute('aria-label', listen.title);
      listen.innerHTML = icon('voices');
      h.appendChild(listen);
      this.button = listen;
    }
    this.update(0);
  }
  findAngle(yaw) {
    let best = yaw - 0.29,
      reach = -1;
    for (const shift of [-0.31, 0.31, 0, -0.59, 0.59, -0.93, 0.93, 1.23, -1.23]) {
      const phi = yaw + shift;
      let d = 0.71;
      for (; d < 2.09; d += 0.127) {
        const x = this.eye.x + d * sin(phi),
          z = this.eye.z + d * cos(phi);
        if (world.near(x, z, 0.13, this.eye.y + 1.15 * this.size) || surface(x, z) > this.eye.y + 0.867)
          break;
      }
      if (d > reach) {
        reach = d;
        best = phi;
      }
      if (d >= 2.08) break;
    }
    this.length = clamp(reach - 0.14, 0.85, 1.805);
    return best;
  }
  update(dt) {
    const a = this.actor;
    this.age += dt;
    const portrait = W / H < 0.97;
    const slide = 1 - Math.exp(-this.age * 1.86);
    const dist = this.length * (1 - 0.058 * slide);
    const target = this.eye.clone();
    target.y +=
      this.size * (castRig[a.rig.asset.key][2] - (portrait ? 0.073 : 0.038)) + sin(clock * 0.767) * 0.002;
    const phi = this.angle + 0.028 * slide;
    camera.position
      .copy(target)
      .add(vec(dist * sin(phi), this.size * 0.137 + 0.003 * sin(clock * 0.857), dist * cos(phi)));
    camera.lookAt(target);
    if (this.room) {
      const phiLight = phi + 0.823;
      this.room.point.position.copy(target).add(vec(1.783 * sin(phiLight), 0.942, 1.783 * cos(phiLight)));
    }
    const tall =
      ['dealer', 'forge', 'widow'].includes(a.rig.asset.key) ||
      ['hat', 'straw'].includes(hairstyles[a.identity.id]);
    const extent = (portrait ? (tall ? 2.034 : 1.836) : tall ? 0.926 : 0.809) * this.size;
    camera.fov = clamp((Math.atan((extent * 0.5) / this.length) * 360) / PI, 20, 79);
    camera.setViewOffset(W, H, portrait ? 0 : W * 0.212, portrait ? H * 0.265 : 0, W, H);
    camera.updateMatrixWorld();
    a.pose(0);
    a.perform(true);

    if (!inside) world.dome.position.copy(camera.position);
    if (this.button)
      this.button.classList.toggle('playing', !!ui.audio.playing && ui.audio.lineCode === this.code);
  }
  close() {
    this.actor.root.rotation.y = this.saved.yaw;
    if (this.room) {
      const saved = this.lighting,
        lamp = this.room.point;
      lamp.position.copy(saved.pos);
      lamp.intensity = saved.intensity;
      lamp.color.copy(saved.color);
      this.room.ambient.intensity = saved.ambient;
      this.room.ambient.color.copy(saved.glow);
    }
    for (const root of this.hidden) root.visible = true;
    camera.clearViewOffset();
    camera.near = this.saved.near;
    camera.fov = this.saved.fov;
    camera.updateProjectionMatrix();
    rizzi.root.visible = this.saved.hero;
    $('overlay').classList.remove('inTalk');
    document.body.classList.remove('speakingScene');
    if (game) {
      game.updateCamera();
      if (!inside) world.dome.position.copy(camera.position);
    }
  }
}
