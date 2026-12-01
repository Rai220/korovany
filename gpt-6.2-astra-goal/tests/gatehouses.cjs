'use strict';
const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

module.exports = async function checkGatehouses(
  browser,
  url = process.env.GAME_URL || pathToFileURL(resolve(__dirname, '../index.html')).href,
) {
  const p = await browser.newPage({ viewport: { width: 850, height: 520 } }),
    errors = [];
  p.setDefaultTimeout(120000);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (/WebGLProgram: Shader Error/.test(m.text())) errors.push(m.text());
  });
  try {
    await p.goto(url);
    await p.click('#begin:enabled');
    await p.waitForFunction(() => active && world?.imperialRose && world.renderer.info.render.frame > 0);
    await p.waitForFunction(() =>
      ['ashlar', 'field-slate', 'timber'].every(
        (n) => textures.get(n)?.image?.width && textures.get(n + '-normal')?.image?.width,
      ),
    );
    const observations = await p.evaluate(() => {
      cancelAnimationFrame(frame);
      window.requestAnimationFrame = () => 0;
      closeModal();
      const rose = world.imperialRose,
        carving = rose.getObjectByName('Резной переплёт');
      const glass = rose.getObjectByName('Наборное стекло');
      rose.updateWorldMatrix(true, true);
      const through = new THREE.Raycaster();
      const throughAt = (xx, yy) => {
        through.set(rose.localToWorld(new THREE.Vector3(xx, yy, 2)), new THREE.Vector3(0, 0, -1));
        return through.intersectObject(rose, true).map((hit) => hit.object.name || 'gable');
      };
      const center = throughAt(0.08, 1.694),
        rim = throughAt(1.075, 2.69);
      const material = world.mat(0x969384);
      const meshes = [...world.hallDoors].map((group) => {
        const boards = group.getObjectByName('Створки');
        boards.geometry.computeBoundingBox();
        return {
          boards: boards.geometry.attributes.position.count,
          depth: boards.geometry.boundingBox.max.z - boards.geometry.boundingBox.min.z,
          pins: group.children.find((c) => c.isInstancedMesh)?.count,
        };
      });
      Object.assign(game, { x: 73, z: -37, yaw: 0, pitch: -0.13 });
      world.lod(game.x, game.z);
      world.display(game, 2, 0, 0, null);
      const surfaces = ['high', 'balanced', 'light'].map((quality) => {
        prefs.quality = quality;
        applyGraphics();
        world.camera.lookAt(68, ground(50, -50) + 6, -58);
        world.camera.updateMatrixWorld();
        drawCountryFrame(world, world.camera);
        return [facadeDetail.value, world.renderer.domElement.width];
      });
      return {
        center,
        rim,
        meshes,
        surfaces,
        stone: material.name,
        scanWidth: material.map.image.width,
        carvings: carving.geometry.attributes.position.count,
        panes: glass.geometry.attributes.position.count,
        roadOpen: [1, 3].every((side) => {
          const [x, z] = CENTERS[side];
          return world.free(x + 18, z - 5, 0.42);
        }),
      };
    });
    assert(
      observations.center.includes('Наборное стекло') && !observations.center.includes('gable'),
      'The rose must have a real opening',
    );
    assert(observations.rim.includes('Резной переплёт'));
    assert(observations.carvings > 4000 && observations.panes > 800);
    assert.equal(observations.stone, 'Measured surface / ashlar');
    assert.equal(observations.scanWidth, 1024);
    assert(observations.roadOpen && observations.meshes.length === 2);
    assert(
      observations.meshes.every((door) => door.boards >= 300 && door.depth > 0.08 && door.pins === 24),
    );
    assert.deepEqual(
      observations.surfaces.map((s) => s[0]),
      [1, 0.8, 0],
    );
    assert.deepEqual(errors, []);
    console.log(
      'PASS stained glass, open gate arches, deep door fittings and three rendered quality tiers',
      JSON.stringify(observations),
    );
  } finally {
    await p.close();
  }
};
