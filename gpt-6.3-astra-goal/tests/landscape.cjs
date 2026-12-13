// Reproduce the views from the high passes, then check topology and pixels.
// The total projected area alone is insufficient: check each one-metre
// join too, so a coarse neighbour cannot create a T-junction.
const { testPage } = require('./browser.cjs');
testPage(async ({ page, assert, start, shot }) => {
  await start(3);
  await page.keyboard.press('t');
  const report = await page.evaluate(() => {
    ui.screen = 'inspect';
    ui.audio.stopSpeech();
    game.opening?.stop(game);
    const g = game,
      w = world,
      p = g.p,
      forest = w.grove;
    const ensure = (ok, reason) => {
      if (!ok) throw Error(reason);
    };
    const area = (geometry, idx) => {
      const pos = geometry.attributes.position,
        index = idx.array;
      let total = 0;
      for (let j = 0; j < index.length; j += 3) {
        const a = index[j],
          b = index[j + 1],
          c = index[j + 2];
        const x = pos.getX(a),
          z = pos.getZ(a);
        const d = (pos.getX(b) - x) * (pos.getZ(c) - z) - (pos.getX(c) - x) * (pos.getZ(b) - z);
        ensure(Number.isFinite(d) && abs(d) > 1e-8, 'invalid triangle ' + j);
        total += 0.5 * abs(d);
      }
      return total;
    };
    const native = w.land[0].userData.nativeIndices;
    const squares = [native, w.mids, w.far].map((indices) => {
      const ids = new Set(indices.array),
        a = area(w.land[0].geometry, indices);
      for (let i = 0; i <= 22; i++)
        for (let k of [i, 22 * 23 + i, i * 23, i * 23 + 22]) ensure(ids.has(k), 'tile joint ' + k);
      return a;
    });
    const border = new Map(),
      metres = new Set();
    for (const obj of w.land) {
      const a = obj.geometry.attributes.position;
      for (const idx of [obj.userData.mid, obj.userData.low]) {
        const slots = new Set(idx.array);
        for (const v of obj.userData.supports) {
          if (v.index < 0) continue;
          ensure(
            slots.has(v.index) && abs(a.getY(v.index) - altitude(v.x, v.z)) < 0.0001,
            'lost footing ' + v.source
          );
        }
        ensure(abs(area(obj.geometry, idx) - 484) < 0.003, 'invalid support tessellation');
      }
      for (let j = 0; j < 23 * 23; j++) {
        if (j % 23 !== 0 && j % 23 !== 22 && j >= 23 && j < 23 * 22) continue;
        const x = a.getX(j),
          y = a.getY(j),
          z = a.getZ(j);
        const i = x + FIELD + (z + FIELD) * SIDE;
        if (border.has(i)) ensure(border.get(i) === y, 'seam ' + i);
        border.set(i, y);
        ensure(abs(y - altitude(x, z)) < 0.001, 'land height ' + i);
      }
    }
    const mountains = ['high', 'low'].map((k) => {
      let total = 0;
      for (const r of w.ranges) {
        const pos = r.geo.attributes.position;
        total += area(r.geo, r[k]);
        const width = (2 * FIELD) / 8 + 1;
        const ids = new Set(r[k].array);
        for (let j = 0; j < width; j++) {
          const x = pos.getX(j),
            z = pos.getZ(j),
            id = x + FIELD + (z + FIELD) * SIDE;
          ensure(
            ids.has(j) && border.has(id) && abs(border.get(id) - pos.getY(j)) < 0.0001,
            'broken mountain edge ' + k + ' ' + j
          );
          metres.add(id);
        }
      }
      return total;
    });
    const expected = 4 * ((FIELD + 267) ** 2 - FIELD ** 2);
    const all = Object.fromEntries(
      [...w.root.children].filter((q) => q.geometry).map((q) => [q.geometry.uuid, q])
    );
    const records = [];
    const summer = () =>
      Object.assign(g.s.weather, { season: 0, cloud: 0.06, rain: 0, mist: 0, hour: 11.61, wet: 0 });
    summer();
    for (const level of [0, 1, 2]) {
      lowDetail = level === 2;
      budget.automatic = true;
      budget.step = level === 1 ? 2 : 0;
      for (const [x, z] of [
        [-77, -126],
        [113, 122],
        [-113, 111],
        [113, -123],
        [0, 0],
      ]) {
        Object.assign(p, { x, z, lift: 11 });
        camera.position.set(x, walkingSurface(x, z) + 31, z);
        camera.lookAt(0, 11, 0);
        camera.updateMatrixWorld();
        w.update(p, g.s.time);
        const tiles = w.land.filter((tile) => tile.sheet.visible && tile.sheet.parent?.visible);
        ensure(tiles.length === 256, 'unloaded support tile');
        for (const r of w.ranges) {
          const obj = all[r.geo.uuid];
          ensure(obj?.visible, 'unloaded mountain');
          ensure(r.geo.index === (level === 0 ? r.high : r.low), 'stale index buffer');
        }
        // Inspect the actual submitted buffers as well as each source tile.
        let total = 0;
        for (const { sheet, tiles } of w.sheets) {
          const g = sheet.geometry,
            count = g.drawRange.count;
          ensure(count === tiles.reduce((n, t) => n + t.geometry.index.count, 0), 'bad page count');
          const pos = g.attributes.position;
          ensure(pos.count < 65536, 'index overflow');
          let j = 0,
            offset = 0;
          for (let k = 0; k < tiles.length; k++) {
            const item = tiles[k].geometry;
            for (const v of item.index.array) ensure(g.index.array[j++] === offset + v, 'wrong LOD slice');
            offset += item.attributes.position.count;
          }
          total += area(g, { array: g.index.array.subarray(0, count) });
        }
        ensure(abs(total - 4 * FIELD * FIELD) < 0.015, 'hole near ' + x + ' ' + z);
        const charts = w.ranges[0].material.uniforms;
        ensure(charts.valleyMist.value === scene.fog.density, 'mist seam');
        records.push([level, x, z, total]);
      }
    }
    const checkSave = { hero: { x: -16, z: 56.03, vy: 0, lift: 0 }, herds: [], mounted: -1 };
    restoreFooting(checkSave);
    ensure(
      !w.near(checkSave.hero.x, checkSave.hero.z, 0.38) && dist(checkSave.hero, { x: -16, z: 56.03 }) < 11,
      'stuck inside plinth'
    );
    for (const q of w.marks.isles) {
      const saved = {
        hero: { x: q.x, z: q.z, vy: 0, lift: q.y - walkingSurface(q.x, q.z) },
        herds: [],
        mounted: -1,
      };
      const start = JSON.stringify(saved);
      restoreFooting(saved);
      ensure(JSON.stringify(saved) === start, 'summit incorrectly relocated');
    }
    const piers = w.marks.isles.map((q) => {
      ensure(q.root.visible && q.crag.visible, 'missing pillar');
      q.crag.updateWorldMatrix(true, false);
      const pos = q.crag.geometry.attributes.position,
        v = vec();
      let base = 1000,
        cap = -1000,
        buried = 0;
      const cuts = new Set();
      for (let i = 0; i < pos.count; i += 3) {
        let low = 1000,
          high = -1000;
        for (let j = 0; j < 3; j++) {
          v.fromBufferAttribute(pos, i + j).applyMatrix4(q.crag.matrixWorld);
          const h = v.y - altitude(v.x, v.z);
          low = min(low, v.y);
          high = max(high, v.y);
          base = min(base, h);
          cap = max(cap, v.y - q.y);
          if (h < -0.3) buried++;
        }
        for (let y = Math.ceil(low * 2); y <= floor(high * 2); y++) cuts.add(y);
      }
      for (let y = Math.ceil(altitude(q.x, q.z) * 2) + 1; y < floor((q.y - 1.5) * 2); y++)
        ensure(cuts.has(y), 'gap under ' + q.title + ' at ' + y * 0.5);
      ensure(base < -0.891 && cap >= -1.44 && buried >= 12, 'pillar without foundation');
      return [q.title, buried, +base.toFixed(3), +cap.toFixed(3)];
    });
    const q =
      forest.list.find((n) => Math.hypot(n.x + 6.779, n.z - 39.878) < 0.17) ||
      forest.list.find((n) => n.s > 1 && !bridge(n.x, n.z));
    const hero = { x: q.x + 3.362, z: q.z - 2.816, lift: 0 };
    const copy = (layer, q, into) => {
      const m = new T.Matrix4();
      for (let j = 0; j < layer.count; j++) {
        layer.getMatrixAt(j, m);
        const v = m.elements;
        if (abs(v[12] - q.x) < 0.003 && abs(v[14] - q.z) < 0.003) {
          if (into) into.setMatrixAt(0, m);
          return true;
        }
      }
      return false;
    };
    const stage = new T.Scene();
    stage.background = new T.Color(0);
    stage.add(new T.AmbientLight(0xffffff, 2.7));
    const light = new T.DirectionalLight(0xffffff, 1.37);
    light.position.set(2, 4, 1);
    stage.add(light);
    const lens = new T.PerspectiveCamera(62, 1.4, 0.061, 511);
    const target = new T.WebGLRenderTarget(182, 130);
    const read = new Uint8Array(182 * 130 * 4);
    const drawn = [];
    const saved = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    const layers = forest.rings[q.k],
      bits = layers.map((src) => {
        const obj = new T.InstancedMesh(src.geometry, src.material, 1);
        obj.frustumCulled = false;
        stage.add(obj);
        return obj;
      });
    for (const tier of [0, 1, 2]) {
      lowDetail = tier === 2;
      budget.step = tier === 1 ? 2 : 0;
      const start = [22, 14, 9][tier],
        end = [28, 19, 12][tier];
      const places = [
        0.86,
        1.12,
        1.719,
        2.252,
        2.93,
        3.71,
        4.316,
        5.68,
        start - 0.361,
        start + 0.069,
        (start + end) / 2,
        end - 0.096,
        end + 0.331,
      ];
      const pixels = [];
      for (const range of places) {
        const cam = lens.position.set(q.x, q.y + 1.416, q.z + range);
        lens.lookAt(q.x, q.y + 1.649 + range * 0.103, q.z);
        lens.updateMatrixWorld();
        forest.update(cam, hero, lens);
        const present = layers.map((layer, i) => {
          const bit = bits[i];
          bit.visible = copy(layer, q, bit);
          bit.instanceMatrix.needsUpdate = true;
          return bit.visible;
        });
        ensure(present[0] === present[1], 'orphaned crown');
        ensure(range > start || present[0], 'missing nearby trunk');
        ensure(range < end || present[2], 'missing distant crown');
        ensure(present[0] || present[2], 'missing both representations');
        renderer.render(stage, lens);
        renderer.readRenderTargetPixels(target, 0, 0, 182, 130, read);
        let solid = 0;
        for (let i = 0; i < read.length; i += 4) if (read[i] + read[i + 1] + read[i + 2] > 4) solid++;
        ensure(solid > 14, 'empty tree at ' + range + ' in tier ' + tier);
        pixels.push(solid);
      }
      drawn.push(pixels);
    }
    // Compare the single-pass forest against the complete instance list
    // without moving the lens or clock. Trees can cross a frame edge with
    // their origin and most of their crown lying outside it.
    const beforeShadows = renderer.shadowMap.enabled;
    const cut = { treesVisible: 0, views: 0, submitted: 0, skipped: 0, worstChannel: 0, changed: 0 };
    const count = () => forest.rings.reduce((v, list) => v + list.reduce((c, m) => c + m.count, 0), 0);
    const ref = read.slice(),
      empty = read.slice();
    setFieldQuality(w, true);
    renderer.shadowMap.enabled = false;
    for (const [x, z] of [
      [-69, -19],
      [-39, -4],
      [q.x, q.z],
    ]) {
      for (const t of [0.214, 1.51, 2.714, 3.881, 4.663, 5.594]) {
        const h = surface(x, z) + 1.824;
        lens.position.set(x, h, z);
        lens.lookAt(x + sin(t), h - 0.06, z + cos(t));
        lens.updateMatrixWorld();
        forest.update(lens.position, hero, lens);
        const used = count();
        renderer.render(scene, lens);
        renderer.readRenderTargetPixels(target, 0, 0, 182, 130, read);
        forest.update(lens.position, hero, null);
        const total = count();
        renderer.render(scene, lens);
        renderer.readRenderTargetPixels(target, 0, 0, 182, 130, ref);
        // Positive control: prove the difference test sees missing trees.
        for (const list of forest.rings) for (const m of list) m.visible = false;
        renderer.render(scene, lens);
        renderer.readRenderTargetPixels(target, 0, 0, 182, 130, empty);
        for (const list of forest.rings) for (const m of list) m.visible = true;
        if (ref.some((v, k) => abs(v - empty[k]) > 2)) cut.treesVisible++;
        cut.views++;
        cut.submitted += used;
        cut.skipped += total - used;
        for (let k = 0; k < read.length; k++) {
          const v = abs(read[k] - ref[k]);
          cut.worstChannel = max(cut.worstChannel, v);
          if (v > 1) cut.changed++;
        }
      }
    }
    renderer.shadowMap.enabled = beforeShadows;
    ensure(cut.treesVisible >= 12 && cut.skipped > 50 && !cut.changed, 'tree clip ' + JSON.stringify(cut));
    renderer.setRenderTarget(saved);
    bits.forEach((m) => m.dispose());
    target.dispose();
    const arm = forest.clearance(vec(q.x, q.y + 1.35, q.z - 3), vec(0, 0, 1), 4.27);
    ensure(arm > 1.13 && arm < 3, 'boom collision');
    const plinths = w.views.filter((v) => v.asset.key === 'ruin');
    for (const v of plinths) {
      ensure(v.base?.visible === v.obj.visible, 'foundation culled');
      const bounds = new T.Box3().setFromObject(v.base);
      ensure(
        bounds.min.y < altitude(v.x, v.z) && bounds.max.y > v.obj.getWorldPosition(vec()).y,
        'foundation height'
      );
    }
    return {
      supports: w.supportPins,
      foundations: plinths.length,
      squares,
      mountains,
      expected,
      metres: metres.size,
      stages: records.length,
      piers,
      drawn,
      cut,
      arm,
    };
  });
  console.log('Ground joins, garden piers and rendered tree pixels', JSON.stringify(report));
  assert.ok(report.supports > 3000 && report.foundations === 4);
  assert.deepEqual(report.squares, [484, 484, 484]);
  assert.equal(report.stages, 15);
  assert.equal(report.metres, 1408);
  assert.ok(report.mountains.every((total) => Math.abs(total - report.expected) < 0.21));
  assert.equal(report.piers.length, 4);
  assert.ok(report.drawn.every((row) => row.length === 13));
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
