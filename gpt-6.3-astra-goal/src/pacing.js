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
  const warning = warmWarning();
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
    warning.frustumCulled = true;
    recycleWarning(warning);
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
