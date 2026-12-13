'use strict';
// Preparing a hidden, tiny first frame avoids compiling the saddle, grass,
// translucent spells and mirrored river at the instant of the first turn.
let shadersPrepared = false,
  softwareReady = false;
// A software rasterizer can queue seconds of translation after its first
// draw. Complete the portrait and trail passes behind the loading screen
// before starting the opening line. Do not force a readback on a GPU.
function primeSoftware() {
  if (softwareReady || inside || !softwareGraphics) return;
  travelDetail();
  const { face, eyes, teeth } = rizzi.likeness;
  const parts = [face, eyes, teeth, rizzi.windHair, rizzi.rigging, ...game.caravans.pads];
  const saved = parts.map((m) => m.visible),
    dust = world.tracks.sprites,
    count = dust.count;
  const cameraCopy = camera.clone();
  const keeper = world.merchants[game.role],
    patron = game.people.actors[game.role];
  const drops = world.root.getObjectByName('rainfall');
  const dry = drops && !drops.visible,
    drawCount = drops?.geometry.drawRange.count;
  try {
    for (const m of parts) m.visible = true;
    if (!count) {
      dust.setMatrixAt(
        0,
        new T.Matrix4().makeTranslation(game.p.x, walkingSurface(game.p.x, game.p.z) + 0.217, game.p.z)
      );
      dust.instanceMatrix.needsUpdate = true;
      dust.count = 1;
    }
    if (drops) {
      drops.visible = true;
      drops.geometry.setDrawRange(0, 360);
    }
    world.river?.flat();
    for (const key of ['pied', 'grey', 'red', 'young', 'hound', 'wheelhouse', 'hut', 'cabin', 'apple'])
      renderer.initTexture(relics.get(key).mat.map);
    renderer.render(scene, camera);
    // The first ride exposes the fire, counter and saddle in the same shot.
    // Draw from that viewpoint with the same simulation time and poses.
    if (game.role === 3 && game.s.mounted < 0) {
      const h = game.opening?.raid.cattle[0].original || game.s.herds[0],
        dest = pens[3],
        yaw = angle(h, dest);
      camera.position.set(h.x - 3.513 * sin(yaw), walkingSurface(h.x, h.z) + 2.963, h.z - 3.513 * cos(yaw));
      camera.lookAt(dest.x, surface(dest.x, dest.z) + 1.96, dest.z);
      camera.fov = 94;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      detailStreets(world);
      game.placeHerds();
      for (const pad of game.caravans.pads) pad.visible = true;
      for (const shop of world.provisions) if (dist(shop.centre, h) < 25) shop.detailed.visible = true;
      renderer.render(scene, camera);
      // Morph targets are first visible when a keeper turns to greet us.
      // Use the square's real coordinates and the same view on both sides.
      const square = factions[game.role];
      const exit = Math.sign(square.z);
      camera.position.set(square.x, walkingSurface(square.x, square.z) + 1.91, square.z - exit * 14.1);
      camera.lookAt(square.x, camera.position.y - 0.26, square.z - exit * 6.1);
      camera.updateMatrixWorld();
      detailStreets(world);
      keeper.avatar.lod(2);
      patron.avatar.lod(2);
      renderer.render(scene, camera);
    }
    if (game.opening) {
      // The software driver specialises programs for the output colour
      // space. Use the same screen target under the opaque loading panel,
      // with a tiny scissor instead of a linear offscreen target.
      const view = renderer.getViewport(new T.Vector4()),
        clip = renderer.getScissor(new T.Vector4());
      const clipped = renderer.getScissorTest();
      try {
        renderer.setScissorTest(true);
        renderer.setScissor(0, 0, 96, 54);
        renderer.setViewport(0, 0, 96, 54);
        game.opening.raid.warm(game, camera.clone());
      } finally {
        renderer.setScissorTest(clipped);
        renderer.setScissor(clip);
        renderer.setViewport(view);
      }
    }
    const gl = renderer.getContext();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    softwareReady = true;
  } finally {
    if (drops) {
      drops.visible = !dry;
      drops.geometry.setDrawRange(0, drawCount);
    }
    camera.copy(cameraCopy);
    camera.updateMatrixWorld();
    detailStreets(world);
    keeper.avatar.lod(dist(camera.position, keeper.root.position));
    patron.avatar.lod(dist(camera.position, patron.root.position));
    game.placeHerds();
    dust.count = count;
    parts.forEach((m, i) => (m.visible = saved[i]));
  }
}
function primeGraphics() {
  if (lowDetail) return primeSoftware();
  if (inside || (shadersPrepared && !game.opening)) return;
  const dust = world.tracks.sprites,
    dustCount = dust.count;
  const pads = game.caravans.pads.map((q) => q.visible);
  const before = renderer.getRenderTarget(),
    visible = rizzi.rigging.visible;
  const target = new T.WebGLRenderTarget(96, 54, {
    type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
  });
  try {
    // The same surfaces enter view abruptly at the ford, during the
    // prologue and when turning back toward the forest in a storm.
    for (const name of ['trunk', 'portal', 'granite', 'stump']) {
      const m = relics.get(name).mat;
      renderer.initTexture(m.map);
      if (m.normalMap) renderer.initTexture(m.normalMap);
    }
    if (shadersPrepared) {
      renderer.setRenderTarget(target);
      game.opening.raid.warm(game, camera.clone());
      return;
    }
    // The inn, pack yard and its two shopkeepers are the first port
    // of call on foot or in the saddle, even in a skip-intro start.
    for (const key of ['dealer', 'pilgrim', 'hut', 'cart', 'cliff', 'young', 'hound']) {
      const mat = relics.get(key).mat;
      renderer.initTexture(mat.map);
      if (mat.normalMap) renderer.initTexture(mat.normalMap);
    }
    for (const i of [19, 23]) renderer.initTexture(playhouse[i].face.material.map);
    renderer.initTexture(world.tracks.prints.material.map);
    // Submit the first coloured puff to the tiny offscreen target. The
    // normal run starts with an empty instance count and clean trails.
    if (!dustCount) {
      dust.setMatrixAt(
        0,
        new T.Matrix4().makeTranslation(game.p.x, walkingSurface(game.p.x, game.p.z) + 0.27, game.p.z)
      );
      dust.instanceMatrix.needsUpdate = true;
      dust.count = 1;
    }
    rizzi.rigging.visible = true;
    for (const pad of game.caravans.pads) pad.visible = true;
    renderer.setRenderTarget(target);
    renderer.compile(scene, camera);
    renderer.render(scene, camera);
    if (game.role === 3) {
      // Mounted FOV sees the inn and roadside braziers behind the player.
      // Issue those draws once before the first keypress. This view never
      // changes the real camera, gameplay, or the save being restored.
      const h = game.opening?.raid.cattle[0].original || game.s.herds[0],
        destination = pens[3],
        yaw = angle(h, destination);
      const eye = camera.clone();
      const y = walkingSurface(h.x, h.z);
      eye.position.set(h.x - 6.91 * sin(yaw), y + 3.117, h.z - 6.91 * cos(yaw));
      eye.lookAt(destination.x, surface(destination.x, destination.z) + 1.96, destination.z);
      eye.fov = 62;
      eye.updateProjectionMatrix();
      eye.updateMatrixWorld();
      detailStreets(world, eye);
      world.stones.update(eye);
      renderer.render(scene, eye);
      detailStreets(world);
      world.stones.update();
      game.opening?.raid.warm(game, eye);
    }
    shadersPrepared = true;
  } finally {
    dust.count = dustCount;
    game.caravans.pads.forEach((q, i) => (q.visible = pads[i]));
    rizzi.rigging.visible = visible;
    renderer.setRenderTarget(before);
    target.dispose();
  }
}
// Upload the most common shared maps while the title screen is open. Stop
// immediately when play starts, including on a quick keyboard start.
function streamClothes() {
  const candidates = new Set([
    pigments.value,
    reliefMap.value,
    rapids,
    flameField,
    botany.field,
    ...skyLibrary,
  ]);
  for (const [key, a] of relics) {
    if (a.group === 'animals' || a.group === 'crags') {
      candidates.add(a.mat.map);
      candidates.add(a.mat.normalMap);
    }
  }
  const drake = relics.get('drake');
  candidates.add(drake.mat.map);
  candidates.add(drake.mat.normalMap);
  const stack = Array.from(candidates);
  let index = 0;
  const pump = () => {
    if (!menuView || lowDetail || index >= stack.length) return;
    const tex = stack[index++];
    if (tex) renderer.initTexture(tex);
    requestAnimationFrame(pump);
  };
  requestAnimationFrame(pump);
}

// A single slow upload or returning from a hidden tab must not change the
// detail level. Descend quickly on sustained pressure, recover cautiously.
// Only the 3D buffers change size, the HUD and photo exports retain their DPI.
class FrameBudget {
  constructor() {
    this.step = 0;
    this.automatic = true;
    this.ratios = [1, 0.878, 0.762, 0.663, 0.575, 0.51];
    this.counter = false;
    this.resetSamples();
    this.resolution = 1;
    this.change = 0;
    this.clear();
  }
  read() {
    try {
      const prefs = JSON.parse(localStorage.getItem('korovany-optics') || '{}');
      if (prefs.lite === true) lowDetail = true;
      this.automatic = prefs.auto !== false;
    } catch {}
    this.clear();
  }
  save() {
    try {
      localStorage.setItem('korovany-optics', JSON.stringify({ lite: lowDetail, auto: this.automatic }));
    } catch {}
  }
  clear() {
    this.count = this.elapsed = this.slow = this.cost = this.stable = 0;
    this.skip = 13;
    this.last = null;
  }
  choose(level) {
    const step = clamp(level, 0, this.ratios.length - 1);
    if (step !== this.step) this.change++;
    this.step = step;
    this.resolution = this.ratios[step];
    this.clear();
  }
  measure(ms, work) {
    if (ms <= 1.5 || !Number.isFinite(ms + work)) return;
    if (this.counter) this.sample(ms);
    if (this.skip-- > 0) return;
    this.count++;
    this.elapsed += min(77, ms);
    this.cost += work;
    if (ms > 24.64) this.slow++;
    if (this.count < 19 && this.elapsed < 614) return;
    const avg = this.elapsed / this.count,
      busy = this.cost / this.count,
      miss = this.slow / this.count;
    this.fps = 1000 / avg;
    this.cpu = busy;
    this.count = this.elapsed = this.slow = this.cost = 0;
    if (!this.automatic) return;
    if (lowDetail) {
      // A software renderer competes directly with other heavy processes.
      // Lower only the 3D buffer after sustained pressure. Limit how far
      // this can go, and restore resolution slowly to avoid oscillation.
      if (!softwareGraphics) return;
      const over = avg > 48.7 && miss > 0.71;
      const calm = avg < 30.8 && busy < 19.76;
      this.stable = calm ? this.stable + 1 : 0;
      if ((over && this.step < 2) || (this.stable > 12 && this.step > 0)) {
        this.choose(this.step + (over ? 1 : -1));
        resize();
      }
      return;
    }
    if (avg > 23.81 || miss > 0.376) {
      this.choose(this.step + (avg > 37.1 ? 2 : 1));
      return;
    }
    if (avg < 17.816 && miss < 0.053 && busy < 11.434) {
      if (++this.stable >= 14 && this.step) this.choose(this.step - 1);
    } else this.stable = max(0, this.stable - 2);
  }
  // Keep wall-clock presentation separate from the outlier-resistant
  // resolution controller. In particular a 400 ms frame must read as
  // 2.5 FPS, not 13 FPS, even at the smallest allowed drawing buffer.
  resetSamples() {
    this.samples = [];
    this.windowMS = this.elapsedUI = 0;
  }
  sample(ms) {
    const values = this.samples;
    this.windowMS += ms;
    this.elapsedUI += ms;
    values.push(ms);
    if (values.length > 90) this.windowMS -= values.shift();
    if (this.elapsedUI >= 348 || values.length === 1) {
      this.elapsedUI = 0;
      this.label();
    }
  }
  label() {
    if (!this.node) {
      this.node = document.createElement('div');
      this.node.id = 'performanceReadout';
      this.node.innerHTML =
        '<div><b></b><span></span></div><canvas width="360" height="44" aria-hidden="true"></canvas><small></small>';
      $('hud').append(this.node);
    }
    this.node.hidden = !this.counter;
    if (!this.counter) return;
    const target = lowDetail ? renderer.domElement : cinema?.main;
    const quality = lowDetail ? 'Скорость' : this.automatic ? 'Авто' : 'Полная';
    const values = this.samples,
      count = values.length;
    const p95 = count ? values.slice().sort((a, b) => a - b)[Math.round((count - 1) * 0.95)] : 0;
    const fps = (count * 1000) / (this.windowMS || 1);
    const format = (v) => v.toFixed(1).replace('.', ',');
    this.node.querySelector('b').textContent = (count ? format(fps) : '…') + ' FPS';
    this.node.querySelector('span').textContent = 'P95 ' + (count ? format(p95) : '…') + ' мс';
    this.node.querySelector('small').textContent =
      quality + ' · ' + (target?.width || 0) + '×' + (target?.height || 0);
    const c = this.node.querySelector('canvas').getContext('2d');
    c.clearRect(0, 0, 360, 44);
    c.fillStyle = '#fff1cc62';
    for (const y of [15, 30]) c.fillRect(0, y, 360, 1);
    for (let j = 0; j < count; j++) {
      const t = values[j],
        height = clamp(Math.round(t * 0.86), 2, 44);
      c.fillStyle = t > 40 ? '#ff8b6c' : t > 24.6 ? '#eec373' : '#98d9bc';
      c.fillRect((j + 90 - count) * 4, 44 - height, 3, height);
    }
  }
  get ratio() {
    return !this.automatic || album ? 1 : this.resolution;
  }
  get economy() {
    return !!(lowDetail || (this.automatic && this.step >= 3 && !album));
  }
  get pressure() {
    return !!(lowDetail || (this.automatic && this.step >= 2 && !album));
  }
}
const budget = new FrameBudget();
