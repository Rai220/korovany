'use strict';
const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { mkdirSync, writeFileSync } = require('node:fs');

module.exports = async function weatherPass(
  browser,
  url = process.env.GAME_URL || pathToFileURL(resolve(__dirname, '../index.html')).href,
) {
  const page = await browser.newPage({ viewport: { width: 900, height: 560 } });
  const errors = [];
  page.setDefaultTimeout(120000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (/WebGLProgram: Shader Error|VALIDATE_STATUS false/.test(m.text())) errors.push(m.text());
  });
  try {
    await page.goto(url);
    await page.click('#begin:enabled');
    await page.waitForFunction(() => active && world?.renderer.info.render.frame);
    const shots = process.env.FRONT_SHOTS || process.env.SHOTS_DIR;
    const data = await page.evaluate(async (shots) => {
      cancelAnimationFrame(frame);
      window.requestAnimationFrame = () => 0;
      closeModal();
      realmVoice.stop();
      game.actors = [];
      game.bleed = 0;
      // Sample the same location in the same daylight on different dates.
      function dates() {
        const fair = [],
          storms = [];
        for (let d = 0; d <= 100; d++) {
          const t = (d + 0.53) * COUNTRY_DAY;
          const w = countryFront(game, t);
          if (w.cloud < 0.22 && w.wetness < 0.22) fair.push(t);
          if (w.rain > 0.77 && w.lightningRisk > 0.45) storms.push(t);
        }
        if (!fair.length || !storms.length) throw Error('No matching clear and stormy days');
        return [fair[0], storms[0]];
      }
      const gl = world.renderer,
        width = 256,
        height = 160;
      const target = new THREE.WebGLRenderTarget(width, height);
      target.texture.colorSpace = THREE.SRGBColorSpace;
      const paint = (v, c) => {
        gl.setRenderTarget(target);
        gl.render(v.scene, c);
        const bytes = new Uint8Array(width * height * 4);
        gl.readRenderTargetPixels(target, 0, 0, width, height, bytes);
        gl.setRenderTarget(null);
        return bytes;
      };
      function compare(a, b) {
        let diff = 0,
          pixels = 0;
        for (let i = 0; i < a.length; i += 4) {
          const d =
            (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 3;
          diff += d;
          if (d > 1) pixels++;
        }
        return { mean: diff / (a.length / 4), pixels };
      }
      const art = {};
      function captureScene(name, scene, camera) {
        if (!shots) return;
        gl.setRenderTarget(null);
        gl.render(scene, camera);
        art[name] = gl.domElement.toDataURL('image/jpeg', 0.87).split(',')[1];
      }
      let normalRegion;
      Object.assign(game, { x: 50, z: 7, yaw: 0.55, pitch: 0.08, air: 0 });
      const selected = dates();
      const sim = [];
      let last;
      for (let t = 0; t < 1100; t += 0.5) {
        const w = countryFront(game, t);
        if (last) sim.push(Math.abs(w.rain - last.rain));
        last = w;
      }
      const clear = selected[0],
        wet = selected[1];
      const c = world.camera;
      function tract(t) {
        game.worldSeconds = t;
        world.lod(game.x, game.z);
        world.display(game, t, 0, 0, null);
        c.position.set(50, walkingSurface(50, 7) + 2, 7);
        c.lookAt(47, walkingSurface(50, -45) + 3, -45);
        c.updateMatrixWorld(true);
      }
      tract(clear);
      const dry = paint(world, c);
      captureScene('road-clear', world.scene, c);
      let leadingEdge;
      for (let t = 420; t < 680; t += 2) {
        const here = countryFront(game, t);
        if (here.rain > 0.015) continue;
        for (const side of [-1, 1]) {
          const x = game.x + 64 * side,
            z = game.z - 64 * side;
          const there = countryFront(game, t, x, z);
          if (there.rain > 0.55) {
            leadingEdge = { t, x, z, here: here.rain, there: there.rain };
            break;
          }
        }
        if (leadingEdge) break;
      }
      if (!leadingEdge) throw Error('No approaching front on the test road');
      tract(leadingEdge.t);
      c.position.set(game.x, walkingSurface(game.x, game.z) + 8, game.z);
      c.lookAt(leadingEdge.x, 22, leadingEdge.z);
      c.updateMatrixWorld(true);
      const withCurtains = paint(world, c);
      captureScene('approaching-front', world.scene, c);
      world.frontCurtains.visible = false;
      const withoutCurtains = paint(world, c);
      const wall = {
        pixels: compare(withCurtains, withoutCurtains).pixels,
        here: leadingEdge.here,
        there: leadingEdge.there,
      };
      tract(wet);
      captureScene('road-squall', world.scene, c);
      const covered = paint(world, c);
      world.rain.visible = false;
      const noStreaks = paint(world, c);
      world.rain.visible = true;
      const strip = compare(covered, noStreaks);
      const rainCount = world.rain.geometry.drawRange.count / 6;
      normalRegion = {
        dryVsWet: compare(dry, covered),
        wall,
        streaks: strip,
        rainCount,
        film: world.airUniforms.groundFilm.value,
        pools: world.airUniforms.groundPool.value,
        weather: world.air.weather,
        range: world.air.front.visibility,
        tiers: [],
      };
      for (const quality of ['light', 'balanced', 'high']) {
        prefs.quality = quality;
        updateCountryAir(world, game, wet);
        normalRegion.tiers.push(world.rain.geometry.drawRange.count / 6);
      }
      prefs.quality = 'balanced';
      const copied = save() && readSlot();
      const saved =
        !!copied &&
        valid(copied) &&
        countryForecast(copied).summary === countryForecast(game).summary &&
        countryFront(copied).pools === countryFront(game).pools;

      // A real lightning channel has a world coordinate and a sound arrival strictly after the flash.
      let thunderAt;
      for (let base = Math.floor(wet / 14) - 20; base < Math.floor(wet / 14) + 120; base++) {
        const t = base * 14 + 3 + 4 * frontHash(base, 97, 56) + 0.049;
        const event = countryStrike(game, t);
        if (event && event.distance > 15 && event.distance < 155) {
          thunderAt = t;
          break;
        }
      }
      if (thunderAt === undefined) throw Error('No nearby lightning');
      tract(thunderAt);
      const bolt = world.frontBolt,
        flashEvent = countryStrike(game);
      const flash = world.airUniforms.skyFlash.value;
      const h = walkingSurface(flashEvent.x, flashEvent.z);
      c.position.set(flashEvent.x + 12, h + 7, flashEvent.z + 24);
      c.lookAt(flashEvent.x, h + 32, flashEvent.z);
      c.updateMatrixWorld(true);
      const withBolt = paint(world, c);
      captureScene('lightning', world.scene, c);
      bolt.visible = false;
      const noBolt = paint(world, c);
      const strike = {
        pixels: compare(withBolt, noBolt).pixels,
        vertices: bolt.geometry.drawRange.count,
        flash,
        delay: flashEvent.delay,
        age: flashEvent.age,
      };
      soundOn = true;
      prefs.effects = 0.8;
      scoreStart('play');
      if (audioCtx.state !== 'running') await audioCtx.resume();
      game.worldSeconds = wet;
      mixFrontAudio(game, false);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 2048;
      frontAudio.layers.rain.level.connect(analyser);
      await new Promise((r) => setTimeout(r, 350));
      const readings = new Float32Array(analyser.fftSize);
      analyser.getFloatTimeDomainData(readings);
      let rms = 0;
      for (const n of readings) rms += n * n;
      rms = Math.sqrt(rms / readings.length);
      frontAudio.layers.rain.level.disconnect(analyser);
      analyser.disconnect();
      game.worldSeconds = thunderAt + flashEvent.delay;
      mixFrontAudio(game, false);
      const heard = frontAudio.heard === flashEvent.id && frontAudio.thunder?.buffer.duration > 4;
      game.worldSeconds = wet;
      campWait();
      const chart = !!document.querySelector('.front-forecast svg path');
      const before = countrySeconds(game);
      document.getElementById('wait-front')?.click();
      const left = countryFront(game);
      const wait = {
        chart,
        elapsed: countrySeconds(game) - before,
        rain: left.rain,
        cloud: left.cloud,
        closed: !$('dialog').open,
      };
      closeModal();

      // Travel into the actual extended scene; the two coordinates belong to opposite banks.
      marchEnter();
      Object.assign(game.march, { x: 16, z: -255 });
      const marchDates = dates();
      const v = ensureMarchView(world);
      const camera = world.camera;
      function northern(t) {
        game.worldSeconds = t;
        renderMarch(world, game, t, 0, 0);
        camera.position.set(16, marchFloor(16, -255) + 2.3, -255);
        camera.lookAt(2, marchFloor(2, -275) + 4, -284);
        camera.updateMatrixWorld(true);
      }
      northern(marchDates[0]);
      // The March terrain binds its local tile atlas on first shader compilation.
      // Let the texture loader process its image events before reading the framebuffer.
      const keys = ['soil', 'meadow', 'road', 'scree', 'outcrop-atlas'];
      const deadline = performance.now() + 10000;
      while (keys.some((name) => !textures.get(name)?.image?.width)) {
        if (performance.now() > deadline) throw Error('March ground atlas did not decode');
        await new Promise((resolve) => setTimeout(resolve, 40));
      }
      northern(marchDates[0]);
      const northClear = paint(v, camera);
      northern(marchDates[1]);
      const northWet = paint(v, camera);
      captureScene('north-squall', v.scene, camera);
      const here = countryFront(game);
      const other = countryFront(game, undefined, 56, -792);
      const region = {
        sceneX: v.airUniforms.weatherSite.value.x,
        sceneZ: v.airUniforms.weatherSite.value.y,
        here: here.rain,
        other: other.rain,
        rain: v.rain.visible,
        drawn: v.rain.geometry.drawRange.count / 6,
        dryVsWet: compare(northClear, northWet),
      };
      target.dispose();
      return { normalRegion, region, maxChange: Math.max(...sim), saved, wait, strike, rms, heard, art };
    }, !!shots);
    if (shots) {
      mkdirSync(shots, { recursive: true });
      for (const [name, bytes] of Object.entries(data.art))
        writeFileSync(resolve(shots, name + '.jpg'), Buffer.from(bytes, 'base64'));
    }
    delete data.art;
    console.log('Weather measurements', JSON.stringify(data));
    assert.deepEqual(errors, []);
    const a = data.normalRegion;
    assert(
      a.dryVsWet.mean > 4 && a.streaks.pixels > 20 && a.rainCount > 450 && a.film > 0.42 && a.pools > 0.15,
    );
    assert(a.wall.pixels > 25 && a.wall.here < 0.015 && a.wall.there > 0.55);
    assert(a.tiers[2] > a.tiers[1] && a.tiers[1] > a.tiers[0] && a.tiers[0] > 190);
    assert(data.maxChange < 0.08 && data.saved);
    assert(
      data.strike.pixels > 4 &&
        data.strike.vertices >= 40 &&
        data.strike.flash > 0 &&
        data.strike.age < data.strike.delay,
    );
    assert(data.rms > 0.001 && data.heard);
    assert(
      data.wait.chart &&
        data.wait.elapsed > 0 &&
        data.wait.rain <= 0.11 &&
        data.wait.cloud < 0.53 &&
        data.wait.closed,
    );
    assert(
      data.region.sceneX === 16 &&
        data.region.sceneZ === -255 &&
        data.region.rain &&
        data.region.dryVsWet.mean > 4,
    );
  } finally {
    await page.close();
  }
};
