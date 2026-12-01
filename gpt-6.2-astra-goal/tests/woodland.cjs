'use strict';

const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

module.exports = async function checkWoodland(
  browser,
  url = process.env.GAME_URL || pathToFileURL(resolve(__dirname, '../index.html')).href,
) {
  const p = await browser.newPage({ viewport: { width: 800, height: 490 } });
  p.setDefaultTimeout(120000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error' && /WebGL|shader|THREE/i.test(m.text())) errors.push(m.text().slice(0, 900));
  });
  try {
    await p.goto(url);
    await p.click('#begin:enabled');
    await p.waitForFunction(() => active && world?.renderer.info.render.frame > 0 && world?.woodland?.relief);
    await p.waitForFunction(
      () => textures.get('albedo').image?.width === 1024 && textures.get('structure').image?.width === 1024,
    );
    const state = await p.evaluate(() => {
      cancelAnimationFrame(frame);
      window.requestAnimationFrame = () => 0;
      closeModal();
      realmVoice.stop();
      scoreStop();
      const { group, masonry, blocks, leaves, relief } = world.woodland;
      const x = aqueductSite.x,
        z = aqueductSite.z,
        floor = world.chipSurface(x, z);
      game.worldSeconds = (7.72 / 24) * COUNTRY_DAY;
      Object.assign(game, { x, z: z + 13, yaw: 0, pitch: 0.1 });
      world.lod(game.x, game.z);
      world.display(game, 7, 0, 0, null);
      group.updateWorldMatrix(true, true);
      const ray = new THREE.Raycaster();
      function at(u, y) {
        const a = group.localToWorld(new THREE.Vector3(u, y, 5)),
          b = group.localToWorld(new THREE.Vector3(u, y, 0));
        ray.set(a, b.sub(a).normalize());
        ray.far = 9;
        return ray.intersectObject(masonry).length;
      }
      const feet = [-1.8, 0, 1.8].every((dx) => [-3, 0, 3].every((dz) => world.free(x + dx, z + dz, 0.42)));
      const pier = group.localToWorld(new THREE.Vector3(4.37, 0, 0));
      const sill = at(0, 6.14),
        beneath = at(0, 1.65);
      moveWoodlandGrass(game, 8);
      game.x += 0.75;
      moveWoodlandGrass(game, 8.08);
      const footprint = woodlandPress.feet.value.slice(1, 6).find((f) => f.w > 0.8);
      for (let i = 0; i < 12; i++) moveWoodlandGrass(game, 8.1 + 0.42 * i);
      const recovered = footprint && footprint.w === 0;
      game.x -= 0.75;
      const alpine = world.trees.filter((tree) => zoneAt(tree.x, tree.z) === 3);
      const anchored = alpine.every(
        (tree) =>
          !tree.broadleaf &&
          tree.y < 11.2 &&
          Math.abs(tree.y - world.chipSurface(tree.x, tree.z)) < 0.03 &&
          world.rootCanSettle(tree.x, tree.z, 3),
      );
      // The previous stand placed a birch on this 35 degree face, directly in the pass vista.
      const clearFace =
        !world.rootCanSettle(72.1, 76.53, 3) &&
        !alpine.some((tree) => Math.hypot(tree.x - 72.1, tree.z - 76.53) < 0.6);
      const sample = relief.image.data;
      let canopy = 0,
        canyon = 0;
      for (let i = 0; i < sample.length; i += 4) {
        if (sample[i + 2] > 96) canopy++;
        if (sample[i + 3] < 235) canyon++;
      }
      const gl = world.renderer,
        c = world.camera;
      const old = prefs.quality;
      prefs.quality = 'balanced';
      applyGraphics();
      drawCountryFrame(world, c);
      const lens = !!world.countryLens,
        hdr = lens && world.countryLens.target.texture.type === THREE.HalfFloatType,
        depth = lens && world.countryLens.target.depthTexture?.isDepthTexture,
        calls = gl.info.render.calls;
      let contactPixels = 0;
      if (lens) {
        // Reproject the same saved HDR and depth after the camera has stopped. Lighting,
        // sky and mesh coverage stay exactly fixed across this contact shadow comparison.
        const pass = world.countryLens,
          width = 200,
          height = 122;
        const plate = new THREE.WebGLRenderTarget(width, height);
        const baseline = new Uint8Array(width * height * 4),
          shaded = new Uint8Array(baseline.length);
        const level = pass.uniforms.contactStrength.value;
        gl.setRenderTarget(plate);
        for (const [strength, pixels] of [
          [0, baseline],
          [level, shaded],
        ]) {
          pass.uniforms.contactStrength.value = strength;
          gl.render(pass.scene, pass.lensCamera);
          gl.readRenderTargetPixels(plate, 0, 0, width, height, pixels);
        }
        for (let i = 0; i < shaded.length; i += 4) {
          if (baseline[i] + baseline[i + 1] + baseline[i + 2] - shaded[i] - shaded[i + 1] - shaded[i + 2] > 4)
            contactPixels++;
        }
        gl.setRenderTarget(null);
        plate.dispose();
      }
      const target = gl.getRenderTarget();
      prefs.quality = 'light';
      applyGraphics();
      drawCountryFrame(world, c);
      prefs.quality = old;
      applyGraphics();
      return {
        blocks,
        leaves,
        anchored,
        clearFace,
        alpine: alpine.length,
        canopy,
        canyon,
        feet,
        sill,
        beneath,
        recovered,
        solid: !world.free(pier.x, pier.z, 0.31),
        lens,
        contactPixels,
        hdr,
        depth,
        supported: gl.capabilities.isWebGL2 && gl.extensions.has('EXT_color_buffer_float'),
        reset: target === null,
        calls,
        floor,
        albedo: textures.get('albedo').colorSpace,
        reliefLinear: textures.get('structure').colorSpace === THREE.NoColorSpace,
      };
    });
    assert.deepEqual(errors, []);
    assert(
      state.blocks > 150 && state.leaves > 1500 && state.canopy > 2200 && state.canyon > 700,
      JSON.stringify(state),
    );
    assert(state.recovered);
    assert(state.alpine > 0 && state.anchored && state.clearFace, JSON.stringify(state));
    assert(state.feet && state.solid && state.beneath === 0 && state.sill > 0, JSON.stringify(state));
    assert(state.reset && state.albedo === 'srgb' && state.reliefLinear);
    if (state.supported)
      assert(
        state.lens && state.hdr && state.depth && state.contactPixels > 35 && state.calls > 30,
        JSON.stringify(state),
      );
    console.log(
      'PASS — open forest arch, solid piers, horizon and foliage survey, material maps, HDR colour and depth.',
      state,
    );
  } finally {
    await p.close();
  }
};
if (require.main === module) {
  const { chromium } = require('playwright');
  (async () => {
    const browser = await chromium.launch({
      executablePath: process.env.BROWSER_EXECUTABLE,
      args: ['--enable-unsafe-swiftshader'],
    });
    try {
      await module.exports(browser);
    } finally {
      await browser.close();
    }
  })().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
}
