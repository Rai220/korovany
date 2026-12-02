'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

module.exports = async function checkNorthernRange(
  browser,
  url = process.env.GAME_URL || pathToFileURL(path.resolve(__dirname, '../index.html')).href,
) {
  const page = await browser.newPage({ viewport: { width: 1000, height: 620 } });
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (/WebGLProgram: Shader Error|GL_INVALID/.test(m.text())) errors.push(m.text());
  });
  const shots = process.env.SHOTS;
  try {
    await page.goto(url);
    await page.locator('#begin:enabled').click();
    await page.waitForFunction(() => active && world?.renderer.info.render.frame > 0);
    await page.evaluate(() => {
      cancelAnimationFrame(frame);
      window.requestAnimationFrame = () => 0;
      closeModal();
      realmVoice.stop();
      Object.assign(game, clearSpot(marchEntrance.x + 2.15, marchEntrance.z, game));
    });
    await page.keyboard.press('e');
    await page.waitForFunction(() => game.march);
    const tour = await page.evaluate(() => {
      const v = ensureMarchView(world);
      const lanes = [],
        visited = new Set();
      const walk = (p, road) => {
        for (const [x, z] of road) {
          const d = Math.hypot(p.x - x, p.z - z);
          if (!d) continue;
          const n = Math.ceil(d / 0.22),
            dx = (x - p.x) / n,
            dz = (z - p.z) / n;
          for (let i = 0; i < n; i++) marchMove(p, dx, dz);
          if (Math.hypot(p.x - x, p.z - z) > 0.018)
            throw Error('Blocked road ' + JSON.stringify({ to: [x, z], position: [p.x, p.z] }));
        }
      };
      for (const [i, road] of farlandRoads.entries()) {
        const p = { x: road[0][0], z: road[0][1] };
        walk(p, road);
        walk(p, [...road].reverse());
        lanes.push(
          Math.round(
            road
              .slice(1)
              .reduce((meters, q, i) => meters + Math.hypot(q[0] - road[i][0], q[1] - road[i][1]), 0),
          ),
        );
      }
      // Take the actual southern entrance at the lake all the way to the cape. Use the same player object,
      // the atlas' ordinary route and full world collisions through both valley and mountain pass.
      const p = game.march;
      const approach = farlandRoute(p, farlandSites.post);
      walk(
        p,
        approach.points.map((node) => [node.x, node.z]),
      );
      visited.add(marchAction()?.id);
      for (const i of [1, 3, 5, 7]) {
        walk(p, farlandRoads[i]);
        const a = marchAction();
        if (a) visited.add(a.id);
      }
      const oldx = p.x,
        oldz = p.z;
      game.yaw = Math.PI / 2;
      keys.add('KeyW');
      for (let i = 0; i < 5; i++) marchTick(0.035);
      keys.delete('KeyW');
      const walked = Math.hypot(p.x - oldx, p.z - oldz);
      const cape = farlandSites.beacon;
      return {
        lanes,
        walked,
        visited: [...visited],
        capeDistance: Math.hypot(p.x - cape.x, p.z - cape.z),
        valid: valid(game),
        edge: !marchLocalFree(0, -878),
        bedUnderBridge: marchDeck(112, -304.5) - marchGround(112, -304.5),
        wetFord: marchFloor(39, -530) < marchWater && marchLocalFree(39, -530),
        mesh: v.farlandTiles.length,
        sameMaterial: v.farlandTiles.every((m) => m.material === v.groundMaterial),
        northTrees: marchFlora().filter((t) => t.z < -240).length,
        signs: v.farlands.signs.length,
        water: (() => {
          const tiles = v.farlandTiles.map(({ geometry: g }) => {
            g.computeBoundingBox();
            return { g, box: g.boundingBox, pos: g.attributes.position };
          });
          // Interpolate the actual indexed draw triangles, including their lake-facing diagonal.
          function depth(x, z) {
            const { g, box, pos } = tiles.find(
              ({ box }) => x >= box.min.x && x < box.max.x && z >= box.min.z && z < box.max.z,
            );
            const nx = g.parameters.widthSegments,
              nz = g.parameters.heightSegments;
            const u = ((x - box.min.x) * nx) / (box.max.x - box.min.x),
              w = ((z - box.min.z) * nz) / (box.max.z - box.min.z);
            const i = Math.floor(w) * (nx + 1) + Math.floor(u),
              a = pos.getY(i),
              b = pos.getY(i + nx + 1);
            const d = pos.getY(i + 1),
              c = pos.getY(i + nx + 2),
              s = u % 1,
              t = w % 1;
            return (
              marchWater -
              (s + t < 1 ? a + (d - a) * s + (b - a) * t : c + (b - c) * (1 - s) + (d - c) * (1 - t))
            );
          }
          let channel = Infinity,
            passage = Infinity;
          for (let z = -874; z < -252; z += 0.25) {
            const d = depth(farlandRiver(z), z);
            channel = Math.min(channel, d);
            if (z >= -665.5 && z <= -537) passage = Math.min(passage, d);
          }
          const berths = [
            [-156.5, -665.5],
            [25, -537],
          ].map(([x, z]) => {
            let min = Infinity;
            for (let u = -1.1; u <= 1.1; u += 0.1)
              for (let t = -3.23; t < 3.23; t += 0.15) {
                min = Math.min(
                  min,
                  depth(
                    x + u * Math.cos(0.21) + t * Math.sin(0.21),
                    z - u * Math.sin(0.21) + t * Math.cos(0.21),
                  ),
                );
              }
            return min;
          });
          return { channel, passage, berths, secondBridge: marchDeck(-157, -646) - marchGround(-157, -646) };
        })(),
        roadGuide: (() => {
          const r = farlandRoute(farlandSites.post, farlandSites.stud);
          const viaBridge =
            r.points.some((n) => n.x === 92 && n.z === -291) &&
            r.points.some((n) => n.x === 132 && n.z === -318);
          return {
            viaBridge,
            metres: r.metres,
            turn: [r.waypoint.x, r.waypoint.z],
            fromLake: farlandRoute(marchSites.mouth, farlandSites.beacon)?.metres || 0,
          };
        })(),
      };
    });
    assert.ok(tour.lanes.length === 9 && tour.lanes.reduce((a, b) => a + b) > 2200, JSON.stringify(tour));
    assert.ok(
      tour.roadGuide.viaBridge &&
        tour.roadGuide.metres > 230 &&
        tour.roadGuide.metres < 240 &&
        tour.roadGuide.turn[0] === 50 &&
        tour.roadGuide.fromLake > 1000,
      JSON.stringify(tour.roadGuide),
    );
    assert.ok(
      tour.water.channel > 0.16 &&
        tour.water.passage > 1.7 &&
        tour.water.berths.every((d) => d > 0.9) &&
        tour.water.secondBridge > 4,
      JSON.stringify(tour.water),
    );
    assert.deepEqual(tour.visited, ['post', 'kiln', 'ford', 'haven', 'beacon']);
    assert.ok(tour.capeDistance < 2 && tour.walked > 0.25 && tour.valid && tour.edge, JSON.stringify(tour));
    assert.ok(
      tour.bedUnderBridge > 4 &&
        tour.wetFord &&
        tour.northTrees > 1000 &&
        tour.signs >= 12 &&
        tour.mesh >= 30 &&
        tour.sameMaterial,
      JSON.stringify(tour),
    );
    await page.keyboard.press('m');
    await page.locator('[data-march-mark="beacon"]').waitFor({ state: 'visible' });
    assert.equal(await page.locator('[data-lake-list]').count(), 6);
    await page.locator('[data-lake-sheet="lake"]').evaluate((el) => el.click());
    await page.locator('[data-march-mark="station"]').waitFor({ state: 'visible' });
    await page.locator('[data-lake-sheet="north"]').evaluate((el) => el.click());
    await page.locator('[data-lake-list="stud"]').evaluate((el) => el.click());
    await page.keyboard.press('m');
    assert.ok((await page.locator('[data-survey-route]').count()) === 1);
    assert.match(await page.locator('[data-road-distance]').innerText(), /До цели по дорогам/);
    await page.keyboard.press('Escape');
    await page.keyboard.press('k');
    const saved = await page.evaluate(() => {
      const snapshot = readSlot();
      return {
        valid: valid(snapshot),
        id: snapshot.march?.mark,
        z: snapshot.march?.z,
        route: navigationGoal().target === farlandSites.stud,
      };
    });
    assert.ok(saved.valid && saved.id === 'stud' && saved.z < -780 && saved.route, JSON.stringify(saved));
    await page.evaluate(() => menu());
    await page.locator('#resume:enabled').click();
    await page.waitForFunction(() => active && game.march?.z < -780 && game.march.mark === 'stud');
    await page.evaluate(() => {
      ensureMarchView(world);
      renderMarchCamera(world, world.camera, 1);
    });
    await page.waitForFunction(
      () =>
        ['meadow', 'road', 'scree', 'soil', 'outcrop-atlas', 'sky'].every(
          (name) => textures.get(name)?.image?.width > 1,
        ),
      null,
      { polling: 100, timeout: 60000 },
    );
    const stills = await page.evaluate(() => {
      cancelAnimationFrame(frame);
      closeModal();
      waitForCountryHour(game, 15);
      const v = ensureMarchView(world),
        images = {};
      for (const [name, eye, to] of [
        ['cape', [55, -766], [64, -800, 7]],
        ['haven', [-158, -662], [-122, -659, 1.9]],
        ['bridge', [132, -279], [112, -304, 5.8]],
        ['stud', [205, -427], [195, -405, 1.4]],
        ['kiln', [-99, -387], [-114, -402, 1.6]],
      ]) {
        const camera = world.camera;
        if (camera.parent !== v.scene) v.scene.add(camera);
        camera.position.set(eye[0], marchFloor(...eye) + 2.05, eye[1]);
        camera.lookAt(to[0], name === 'bridge' ? to[2] : marchFloor(to[0], to[1]) + to[2], to[1]);
        game.march.x = eye[0];
        game.march.z = eye[1];
        for (let day = 0; day < 8 && countryFront(game).rain > 0.18; day++) game.worldSeconds += COUNTRY_DAY;
        if (name === 'stud' && typeof horseRangeTick === 'function') {
          horseRangeTick(game, 0.03);
          drawHorseRange(world, game, 2);
        }
        if (typeof drawFrontierPeople === 'function') drawFrontierPeople(world, game, 2);
        renderMarchCamera(world, camera, 3 + Object.keys(images).length);
        images[name] = world.renderer.domElement.toDataURL('image/jpeg', 0.88).split(',')[1];
      }
      return images;
    });
    if (shots) {
      await fs.mkdir(shots, { recursive: true });
      for (const [id, data] of Object.entries(stills))
        await fs.writeFile(path.join(shots, 'farlands-' + id + '.jpg'), Buffer.from(data, 'base64'));
    }
    assert.ok(
      Object.values(stills).every((s) => s.length > 9000),
      'Blank scene capture',
    );
    assert.deepEqual(errors, []);
    console.log('PASS continuous Northern Range, ford, actual bridge, atlas and save', JSON.stringify(tour));
  } finally {
    await page.close();
  }
};
