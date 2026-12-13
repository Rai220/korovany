// Magnified inspection photos. Keep the player at the measured distance.
// Capture both the distant mesh and the close-up from the usual LOD pass.
// No collision fix, light or replacement model is added here.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const { launchOptions } = require('./browser.cjs');
const { records } = require('./results/profiles/field-after.json');
const output = path.resolve(process.env.SHOTS || 'raw/fields');
async function inspect(page, where, name) {
  const errors = [];
  page.on('pageerror', (q) => errors.push(q.message));
  page.on('console', (q) => {
    if (q.type() === 'error') errors.push(q.text().slice(0, 210));
  });
  await page.addInitScript(() => {
    let seed = 891533;
    Math.random = () => ((seed = (16807 * seed) % 2147483647) - 1) / 2147483646;
    const schedule = requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (fn) => (fn.name === 'frame' ? 0 : schedule(fn));
  });
  await page.goto(pathToFileURL(path.resolve(where, 'index.html')).href);
  await page.waitForFunction(() => $('loading').hidden);
  await page.evaluate(() => {
    ui.audio.on = false;
    budget.automatic = true;
    ui.start(2);
    ui.screen = 'hold';
    Object.assign(game.s.weather, {
      hour: 12.63,
      wind: 0.23,
      cloud: 0.12,
      rain: 0,
      wet: 0.09,
      season: 0,
      thunder: 100,
      left: 200,
    });
  });
  const layout = process.env.FIELD_PREVIEW
    ? [42, 85, 47, 39, 13, 54, 4, 5, 60, 40, 55].map((id) => [id, [0, 1, 2, 3]])
    : require('./field-shots.cjs').map(([id, view]) => [id, [view]]);
  for (const [id, angles] of layout) {
    const shots = await page.evaluate(
      ([id, pose, angles]) => {
        const g = game,
          p = g.p,
          standing = id === 42;
        const { key, x, z, yaw, impact, model, offset, big } = pose;
        const beast = model >= 10;
        clock = g.s.time = 26.18;
        Object.assign(p, { x: x + 2.267, z: z + 1.72, lift: 0 });
        camera.position.set(x + 4.26, surface(x, z) + 2.21, z);
        camera.lookAt(x, surface(x, z) + 0.49, z);
        camera.updateMatrixWorld();
        const n = beast ? g.spawnBeast({ x, z }, (model - 10) % 4, big) : g.spawn({ x, z }, 4, 'ambush');
        const a = g.actors.get(n);
        if (!beast && a.rig.asset.key !== key) {
          disposeTree(a.root);
          Object.assign(a, makeActor(1, false, null, 31 + model, 'ambush', key));
          world.root.add(a.root);
        }
        Object.assign(n, { id: 31 + model, x, z, yaw, lift: 0, hp: 100, ward: 0 });
        a.step = 0.409;
        a.speed = 0;
        g.place(0);
        if (!standing) {
          const source =
            impact === 'heat' ? null : { x: x + sin(yaw + offset) * 1.41, z: z + cos(yaw + offset) * 1.41 };
          g.damage(n, 900, false, source, impact);
          for (const t of [0.001, 0.219, 0.381, 0.542, 0.702, 0.912, 1.193, 1.504, 2.22]) {
            n.dead = t;
            g.place(1 / 60);
          }
          p.x = n.x + (n.x < 0 ? 55 : -55);
          p.z = n.z;
          camera.position.set(p.x, surface(p.x, p.z) + 2.6, p.z);
          camera.lookAt(a.root.position);
          camera.updateMatrixWorld();
          g.place(1 / 60);
        }
        budget.step = standing ? 0 : 2;
        world.update(p, g.s.time);
        for (const [u, q] of g.actors) if (u !== n) q.root.visible = q.contact.visible = false;
        for (const q of g.people.actors) q.root.visible = q.contact.visible = false;
        const actual = a.root.position.clone();
        const up = groundNormal(n.x, n.z, 0.72);
        const base = standing ? yaw : Math.atan2(up.x, up.z);
        const list = [];
        for (const i of angles) {
          if (!standing) {
            camera.position.set(p.x, surface(p.x, p.z) + 2.6, p.z);
            placeFallen(g, n, a);
          }
          const span = standing ? 3.01 : (model - 10) % 4 === 3 ? 6.2 : beast ? 4.62 : 3.6;
          const phi = base + (standing ? [0.1, -0.82, 0.82, 1.3] : [0, 1.07, -1.07, 0.4])[i];
          const centre = standing ? vec(x, surface(x, z), z) : actual.clone();
          centre.y += standing ? (i === 3 ? 0.52 : 1.01) : 0.034;
          const dy = standing ? (i === 3 ? 0.03 : 0.15) : span * [0.43, 0.59, 0.59, 1.16][i];
          camera.clearViewOffset();
          camera.position.set(centre.x + span * sin(phi), centre.y + dy, centre.z + span * cos(phi));
          camera.lookAt(centre);
          camera.fov = standing ? (i === 3 ? 26 : 43) : i === 3 ? 28 : 39;
          camera.updateProjectionMatrix();
          camera.updateMatrixWorld();
          world.dome.position.copy(camera.position);
          world.grove.update(camera.position, p);
          world.stones.update();
          detailStreets(world);
          drawScene();
          const saveFrame = (key) =>
            list.push([i + key, $('scene').toDataURL('image/jpeg', 0.955).split(',')[1]]);
          saveFrame('');
          if (!standing) {
            // The normal character controller changes its detail with the
            // camera, while gradeMeshes uses the position of the player.
            const rest = actual.clone();
            placeFallen(g, n, a);
            if (rest.distanceTo(a.root.position) > 0.0001) throw Error('Unexpected movement');
            drawScene();
            saveFrame('-close');
          }
        }
        disposeTree(a.root);
        disposeTree(a.contact);
        g.actors.delete(n);
        g.s.entities.splice(g.s.entities.indexOf(n), 1);
        return list;
      },
      [id, records[id], angles]
    );
    for (const [which, v] of shots) {
      assert.ok(v.length > 8000);
      fs.writeFileSync(path.join(output, name + '-' + id + '-' + which + '.jpg'), Buffer.from(v, 'base64'));
    }
    console.log('Rendered', name, id, angles.length);
  }
  assert.deepEqual(errors, []);
}
(async () => {
  if (!process.argv[2]) throw Error('Pass the directory made by baseline.cjs --field');
  fs.mkdirSync(output, { recursive: true });
  const b = await chromium.launch(launchOptions());
  try {
    for (const [name, where] of [
      ['before', process.argv[2]],
      ['after', path.join(__dirname, '..')],
    ]) {
      const page = await b.newPage({ viewport: { width: 1100, height: 780 } });
      await inspect(page, where, name);
      await page.close();
    }
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
