// Called inside both versions by the two local browser harnesses.
// Work only from skinned vertices, current indices and a vertical ray.
module.exports = (sweep = false) => {
  ui.screen = 'check';
  ui.audio.on = false;
  const g = game,
    p = g.p;
  const people = ['legion', 'ash', 'queen', 'dusk', 'lord', 'ranger', 'rogue', 'deserter', 'iron', 'pilgrim'];
  const beasts = ['arachnid', 'hound', 'drake', 'aurochs'];
  const ray = new T.Raycaster(vec(), vec(0, -1, 0), 0, 180);
  const ground = world.sheets.map((v) => v.sheet);
  ground.push(world.paving);
  for (const q of ground) q.updateWorldMatrix(true, false);
  let rays = 0,
    total = 0,
    live = 0,
    visibleSamples = 0;
  let nearest = Infinity,
    lowestLive = Infinity,
    deepestRay = Infinity;
  const bad = [],
    records = [],
    first = [];
  const round = (v) => +v.toFixed(5);
  const clear = (q) => {
    const a = g.actors.get(q);
    disposeTree(a.root);
    disposeTree(a.contact);
    g.actors.delete(q);
    g.s.entities.splice(g.s.entities.indexOf(q), 1);
  };
  function summon(key, x, z, yaw, big) {
    const k = beasts.indexOf(key);
    const n = k >= 0 ? g.spawnBeast({ x, z }, k, big) : g.spawn({ x, z }, 4, 'ambush');
    const a = g.actors.get(n);
    if (k < 0 && a.rig.asset.key !== key) {
      disposeTree(a.root);
      const body = makeActor(1, false, null, n.id, 'ambush', key);
      Object.assign(a, body);
      world.root.add(a.root);
    }
    Object.assign(n, { x, z, yaw, lift: 0, hp: 100, ward: 0 });
    return n;
  }
  function check(n, approach, t, cast, hero = false) {
    const a = g.actors.get(n),
      m = a.rig.mesh;
    a.root.updateMatrixWorld(true);
    const tags = m.skeleton.bones.map((q) => q.name);
    const part = m.geometry.attributes.skinIndex,
      wt = m.geometry.attributes.skinWeight;
    const ids = new Set(m.geometry.index.array);
    const v = vec(),
      point = vec();
    let low = Infinity,
      core = Infinity,
      under = 0,
      bodyCount = 0,
      foot = Infinity;
    const boots = [Infinity, Infinity];
    for (const i of ids) {
      m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld);
      const diff = v.y - surface(v.x, v.z);
      if (!Number.isFinite(diff)) throw Error('Bad skin ' + m.name);
      if (diff < low) {
        low = diff;
        point.copy(v);
      }
      if (diff < -0.02) under++;
      const name = tags[part.getX(i)];
      if (/^(hip|hips|trunk|chest|spine|abdomen|base)$/.test(name) && wt.getX(i) > 0.5)
        core = min(core, diff);
      if (/^(foot|hoof|claw)/.test(name)) foot = min(foot, diff);
      if (hero && sweep && (name === 'foot-1' || name === 'foot1')) {
        const k = name === 'foot-1' ? 0 : 1;
        boots[k] = min(boots[k], diff);
      }
      bodyCount++;
    }
    let attachments = Infinity;
    a.root.traverseVisible((o) => {
      if (o === m || !o.isMesh || o.material?.transparent || !o.geometry?.attributes.position) return;
      const pos = o.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld);
        const gap = v.y - surface(v.x, v.z);
        if (gap < attachments) attachments = gap;
      }
    });
    if (hero) {
      live += ids.size;
      lowestLive = min(lowestLive, low);
    } else {
      total += ids.size;
      nearest = min(nearest, low, attachments);
    }
    let visible;
    if (cast) {
      const hits = [];
      ray.ray.origin.set(point.x, 100, point.z);
      ray.intersectObjects(ground, false, hits);
      if (!hits.length) throw Error('Missing rendered terrain');
      visible = point.y - hits[0].point.y;
      deepestRay = min(deepestRay, visible);
      rays++;
      if (!hero) visibleSamples++;
    }
    if ((hero && foot < -0.02) || (!hero && (low < -0.008 || attachments < -0.015 || visible < -0.008)))
      bad.push([m.name, approach, t, round(low), round(attachments), round(visible ?? 1)]);
    return {
      low: round(min(low, attachments)),
      torso: round(core),
      points: bodyCount,
      under,
      mesh: round(low),
      ray: round(visible ?? 0),
      sole: round(foot),
      ...(hero && sweep && boots.every(Number.isFinite) ? { boots: boots.map(round) } : {}),
    };
  }
  const cases = [
    ['up', 48, 20.29, 0],
    ['down', 48, 20.29, PI],
    ['across', 48, 20.29, PI * 0.5],
    ['flat', 48, 34.6, -0.64],
    ['bridge', 0.412, 4.74, PI],
    ['ridge', -48, -18.4, 0.282],
  ];
  const variants = [...people, ...beasts, ...beasts];
  // Use a separate deterministic set of locations for the wider stress
  // test. Keep the original 108 reference poses identical between builds.
  const field = [];
  if (sweep) {
    const random = rng(41583);
    for (const [pass, impact] of ['hit', 'charge', 'ring', 'shot', 'heat'].entries()) {
      for (let model = 0; model < variants.length; ++model) {
        const steep = (model + pass) % 2;
        for (let i = 0; ; i++) {
          if (i === 10000) throw Error('No sample found on this grade');
          const x = 294 * random() - 147,
            z = 294 * random() - 147;
          if (waterDepth(x, z) > 0 || world.near(x, z, 1.33)) continue;
          const dx = surface(x + 0.5, z) - surface(x - 0.5, z);
          const dz = surface(x, z + 0.5) - surface(x, z - 0.5);
          const grade = (Math.atan(Math.hypot(dx, dz)) * 180) / PI;
          if (grade < (steep ? 29 : 15) || grade > (steep ? 43 : 29)) continue;
          if (field.some((q) => Math.hypot(q[1] - x, q[2] - z) < 4)) continue;
          const side = ['front', 'back', 'left', 'right'][(pass + model) % 4];
          const offset = { front: 0, back: PI, left: -PI / 2, right: PI / 2 }[side] + (random() - 0.5) * 0.56;
          field.push([
            'field-' + field.length,
            x,
            z,
            random() * TAU,
            { model, impact, grade, offset, side: impact === 'heat' ? 'none' : side },
          ]);
          break;
        }
      }
    }
  }
  for (const [name, x, z, yaw, spot] of sweep ? field : cases) {
    Object.assign(p, { x: x + 2.267, z: z + 1.72, lift: 0 });
    camera.position.set(x + 4.26, surface(x, z) + 2.21, z);
    camera.lookAt(x, surface(x, z) + 0.49, z);
    camera.updateMatrixWorld();
    gradeMeshes(world, p);
    for (const [id, key] of variants.entries()) {
      if (spot && id !== spot.model) continue;
      const big = id >= people.length + beasts.length;
      const n = summon(key, x, z, yaw, big),
        a = g.actors.get(n);
      n.id = 31 + id;
      a.step = 0.409;
      a.speed = 0;
      const dt = 1 / 60;
      g.place(0);
      const base = check(n, name, 0, false, true);
      const bearing = yaw + (spot?.offset ?? 0);
      const source =
        spot?.impact === 'heat' ? null : { x: x + sin(bearing) * 1.41, z: z + cos(bearing) * 1.41 };
      g.damage(n, 900, false, source, spot?.impact ?? 'hit');
      if (n.hp || !n.dead) throw Error('Expected knockdown ' + key);
      let previous = null,
        peak = 0;
      const motion = [];
      if (spot) {
        for (const t of [0.001, 0.219, 0.381, 0.542, 0.702, 0.912, 1.193, 1.504]) {
          n.dead = t;
          clock += dt;
          g.s.time += dt;
          g.place(dt);
          const state = check(n, name, t, true);
          motion.push([t, state.low, state.ray]);
        }
      }
      if (name === 'up' || name === 'across') {
        const sample = name === 'up' ? 30 : 17;
        for (let frame = 0; frame <= sample; frame++) {
          const t = (1.46 * frame) / sample;
          n.dead = 0.001 + t;
          clock += 1 / sample;
          g.s.time += 1 / sample;
          g.place(1 / sample);
          const state = check(n, name, t, frame % sample === 0);
          if (previous) peak = max(peak, previous.distanceTo(a.root.position));
          previous = a.root.position.clone();
          if (frame === 0) first.push([key, big, base.mesh, state.mesh]);
        }
      }
      n.dead = 2.22;
      g.place(dt);
      const q = check(n, name, n.dead, true);
      const resting = a.root.position.clone();
      const before = a.rig.bones.base.getWorldPosition(vec());
      const snap = a.rig.bones.skull || a.rig.bones.head || a.rig.bones.trunk;
      const head = snap.getWorldPosition(vec());
      const rep = [];
      for (const far of [27, 48, 3]) {
        camera.position.set(x + far, surface(x, z) + 1.93, z);
        camera.updateMatrixWorld();
        n.dead += 0.3;
        clock += 0.3;
        g.place(dt);
        rep.push(check(n, name, n.dead, false).mesh);
      }
      const shift =
        resting.distanceTo(a.root.position) +
        before.distanceTo(a.rig.bones.base.getWorldPosition(vec())) +
        head.distanceTo(snap.getWorldPosition(vec()));
      records.push({ name, key, big, shift: round(shift), maxStep: round(peak), base: base.mesh, ...q, rep });
      if (spot) {
        const prev = [p.x, p.z, lowDetail, budget.step, budget.automatic];
        const remote = {};
        for (const [mode, distance] of [
          ['full', 55],
          ['reduced', 55],
          ['speed', 30],
        ]) {
          lowDetail = mode === 'speed';
          budget.automatic = true;
          budget.step = mode === 'reduced' ? 2 : 0;
          p.x = n.x + (n.x < 0 ? distance : -distance);
          p.z = n.z;
          camera.position.set(p.x, surface(p.x, p.z) + 2.6, p.z);
          camera.lookAt(a.root.position);
          camera.updateMatrixWorld();
          g.place(dt);
          if (!a.root.visible) throw Error('No actor at ' + distance);
          gradeMeshes(world, p);
          const reading = check(n, name + ':' + mode, n.dead, true);
          remote[mode] = { mesh: reading.mesh, ray: reading.ray };
        }
        [p.x, p.z, lowDetail, budget.step, budget.automatic] = prev;
        Object.assign(records.at(-1), { x, z, yaw, ...spot, boots: base.boots, motion, remote });
      }
      clear(n);
    }
  }
  return {
    rays,
    total,
    live,
    visibleSamples,
    nearest: round(nearest),
    lowestLive: round(lowestLive),
    deepestRay: round(deepestRay),
    bad,
    records,
    first,
  };
};
