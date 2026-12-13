'use strict';
// Leave time, stamina and combat untouched. Only the camera and, on request,
// Rizzi's original portrait gestures animate while the shutter is open.
let album = null;
const poses = ['wave', 'hip', 'cheer', 'thumbs', 'think', 'smirk', 'hairpin', 'shrug', 'nod'];
class Portrait {
  constructor() {
    ui.release();
    ui.audio.stopSpeech();
    ui.screen = 'photo';
    this.actor = rizzi.avatar;
    this.driver = this.actor.driver;
    this.prevFov = camera.fov;
    this.touch = null;
    this.pose = null;
    this.timer = 0;
    this.isMoving = false;
    const q = game.p;
    this.yaw = q.yaw + PI - 0.39;
    this.elevation = game.mount ? 0.18 : 0.108;
    this.distance = game.mount ? 5.08 : 3.37;
    this.height = game.mount ? 1.496 : 0.98;
    this.fov = game.mount ? 39 : 34;
    this.offset = 0;
    this.aperture = game.mount ? 0.14 : 0.47;
    this.ev = 0;
    this.available = !(
      chairReady(game) ||
      game.travelMove ||
      game.mount ||
      game.dodge ||
      game.sliding ||
      q.gliding ||
      q.swimming ||
      q.lift - world.support(q) > 0.073
    );
    $('hud').hidden = $('overlay').hidden = true;
    $('toast').classList.remove('show');
    $('postcard').hidden = false;
    $('postcard').innerHTML =
      '<div class="photoTop"><div class="label">Фоторежим</div><small>Ведите по миру для поворота</small><button id="photoBack">' +
      icon('close') +
      ' В игру</button></div>' +
      '<div class="photoDock"><label>Дистанция<input id="distance" type="range" min=".71" max="13" step=".01" value="' +
      this.distance +
      '"></label>' +
      '<label>Высота<input id="rise" type="range" min=".1" max="3.8" step=".01" value="' +
      this.height +
      '"></label>' +
      '<label>Угол обзора<input id="lens" type="range" min="18" max="76" step="1" value="' +
      this.fov +
      '"></label>' +
      '<label>Смещение<input id="offset" type="range" min="-1.92" max="1.92" step=".01" value="0"></label>' +
      (lowDetail
        ? ''
        : '<label>Размытие фона<input id="blurLens" type="range" min="0" max="1.4" step=".02" value="' +
          this.aperture +
          '"></label><label>Экспозиция<input id="lightLens" type="range" min="-1.5" max="1.5" step=".05" value="0"></label>') +
      (this.available
        ? '<select aria-label="Поза Риззи" id="emote"><option value="">Как в игре</option>' +
          poses
            .map(
              (k) =>
                '<option value="' +
                k +
                '">' +
                (k === 'hairpin' ? 'Заколка' : RizziRig.GESTURES[k].label) +
                '</option>'
            )
            .join('') +
          '</select>'
        : '') +
      '<button id="photoSnap" class="primary">' +
      icon('photo') +
      ' Сохранить PNG</button></div>';
    $('photoBack').onclick = () => this.close();
    $('photoSnap').onclick = () => this.save();
    if (this.available) $('emote').onchange = (e) => this.gesture(e.target.value);
    const bind = (name, knob) => ($(name).oninput = (e) => (this[knob] = +e.target.value));
    bind('distance', 'distance');
    bind('rise', 'height');
    bind('lens', 'fov');
    bind('offset', 'offset');
    if (!lowDetail) {
      bind('blurLens', 'aperture');
      bind('lightLens', 'ev');
    }
    this.heroWasVisible = rizzi.root.visible;
    rizzi.root.visible = true;
    this.update(0);
  }
  gesture(code) {
    const a = this.actor,
      c = rizzi.motion;
    this.pose = code;
    this.timer = 0;
    if (!code) {
      a.driver = this.driver;
      a.active.length = 0;
      game.place(0.016);
      return;
    }
    for (const n of Object.keys(c.clips)) c.clips[n].action.setEffectiveWeight(n === 'idle' ? 1 : 0);
    a.driver = null;
    a.active.length = 0;
    a.idle = c.clips.idle.action;
    a.setExpression(code === 'thumbs' ? 'wink' : code === 'smirk' ? 'smirk' : 'smile');
    a.talking = false;
    a.play(code);
  }
  move(dx, dy) {
    this.yaw -= dx * 0.007;
    this.elevation = clamp(this.elevation + dy * 0.005, -0.48, 1.33);
  }
  update(dt = 0) {
    const p = game.p;
    const centre = vec(p.x, walkingSurface(p.x, p.z) + p.lift + this.height, p.z);
    const right = vec(cos(this.yaw), 0, -sin(this.yaw));
    centre.addScaledVector(right, this.offset);
    const delta = vec(
      -sin(this.yaw) * cos(this.elevation),
      sin(this.elevation),
      -cos(this.yaw) * cos(this.elevation)
    );
    let distance = this.distance;
    for (let k = 0.35; k < distance; k += 0.109) {
      const v = centre.clone().addScaledVector(delta, k);
      if (v.y < surface(v.x, v.z) + 0.14 || world.near(v.x, v.z, 0.111, v.y - 0.154)) {
        distance = max(0.526, k - 0.124);
        break;
      }
    }
    camera.position.copy(centre).addScaledVector(delta, distance);
    camera.fov = this.fov;
    camera.lookAt(centre);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const a = this.actor;
    if (this.pose && dt > 0) {
      this.timer += dt;
      const gesture = RizziRig.GESTURES[this.pose];
      if (this.timer >= gesture.dur + 0.64) {
        this.timer = 0;
        a.play(this.pose);
      }
      a.focus.copy(camera.position);
      a.update(dt);
      rizzi.likeness.apply();
      equipment(rizzi, game, 0);
      const props = rizzi.handProps;
      scabbardFrame(rizzi);
      props.pos.copy(props.scabbard);
      props.rotation.copy(props.axis);
      showSteel(rizzi, game);
      rizzi.bow.visible = rizzi.barrier.visible = false;
    }
    if (this.pose) game.duel.fx.batch.root.visible = false;
    else game.duel.fx.render();
    if (!inside) {
      world.grove.update(camera.position, p);
      world.dome.position.copy(camera.position);
      game.caravans.draw();
      reins(game);
      detailStreets(world);
      world.stones.update();
    }
  }
  save() {
    this.update();
    const ratio = clamp(2432 / max(W, H), 1, 3);
    try {
      renderer.setPixelRatio(ratio);
      renderer.setSize(W, H, false);
      drawScene();
      $('scene').toBlob((blob) => {
        if (!blob) {
          ui.notify('Браузер не сохранил кадр');
          return;
        }
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = 'rizzi-' + new Date().toISOString().replace(/[:.]/g, '-') + '.png';
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 6000);
      }, 'image/png');
    } finally {
      resize();
    }
    ui.audio.play('click');
  }
  close() {
    this.actor.driver = this.driver;
    this.actor.active.length = 0;
    this.actor.idle = null;
    rizzi.root.visible = this.heroWasVisible;
    $('postcard').hidden = true;
    $('postcard').replaceChildren();
    $('hud').hidden = false;
    camera.fov = this.prevFov;
    camera.updateProjectionMatrix();
    album = null;
    ui.release();
    game.place(0.016);
    game.updateCamera();
    world.update(game.p, game.s.time);
    game.placeHerds();
    ui.close();
  }
}
function photoMode() {
  if (game && !album) album = new Portrait();
}
