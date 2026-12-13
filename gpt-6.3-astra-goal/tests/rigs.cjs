// Verify deformed geometry on the actual Three.js skeletons. Highly
// stretched triangles reveal a hand weight in a boot or a loose base.
const { testPage } = require('./browser.cjs');
testPage(async ({ page: p, start, assert, shot }) => {
  await start(3);
  await p.keyboard.press('t');
  const result = await p.evaluate(() => {
    const g = game;
    ui.audio.stopSpeech();
    ui.screen = 'check';
    const check = (ok, reason) => {
      if (!ok) throw Error(reason);
    };
    const vertices = (rig, key) => {
      const mesh = rig.mesh;
      mesh.updateWorldMatrix(true, true);
      mesh.updateMatrixWorld(true);
      mesh.skeleton.update();
      const geo = mesh.geometry,
        src = geo.attributes.position,
        weights = geo.attributes.skinWeight.array;
      const rest = [],
        pose = [];
      for (let i = 0; i < src.count; i++) {
        const offset = i * 4,
          t = weights[offset] + weights[offset + 1] + weights[offset + 2] + weights[offset + 3];
        check(abs(t - 1) < 0.0001, 'weight sum ' + key);
        const v = vec().fromBufferAttribute(src, i);
        rest.push(v);
        const q = mesh.applyBoneTransform(i, v.clone());
        check(Number.isFinite(q.x + q.y + q.z), 'nonfinite ' + key);
        pose.push(q);
      }
      let worst = 0,
        delta = 0,
        example;
      const ix = geo.index.array;
      for (let j = 0; j < ix.length; j += 3)
        for (let k = 0; k < 3; k++) {
          const a = ix[j + k],
            b = ix[j + ((k + 1) % 3)];
          const stretch = pose[a].distanceTo(pose[b]) - rest[a].distanceTo(rest[b]);
          if (stretch > worst) {
            worst = stretch;
            example = [a, b].map((j) => [
              ...rest[j].toArray().map((q) => +q.toFixed(3)),
              mesh.skeleton.bones[geo.attributes.skinIndex.getX(j)].name,
            ]);
          }
          delta = max(delta, pose[a].distanceTo(rest[a]));
        }
      return {
        edges: ix.length,
        worst: +worst.toFixed(4),
        offset: +delta.toFixed(4),
        example: worst > 0.264 ? example : undefined,
      };
    };
    const figures = [],
      monsters = [];
    for (const key of Object.keys(castRig)) {
      const rig = rigSurface(key, biped),
        b = rig.bones;
      for (const s of [-1, 1]) {
        b['thigh' + s].rotation.x = -0.511 * s;
        b['calf' + s].rotation.x = 0.29;
        b['arm' + s].rotation.x = 0.392 * s;
      }
      figures.push([key, vertices(rig, key)]);
      rig.mesh.skeleton.dispose();
    }
    for (let k = 0; k < 4; k++) {
      const n = g.spawnBeast({ x: -23.8, z: 23.14 }, k, true),
        a = g.actors.get(n);
      startBeastAttack(g, n, g.p, dist(g.p, n));
      n.delay = n.windup * 0.176;
      n.ward = k === 3 ? 2 : 0;
      a.root.position.set(n.x, surface(n.x, n.z), n.z);
      a.pose(1.161, 0.731, 0.13, false, false, {}, 0, 0);
      a.ward?.(n, 1.2);
      const area = vertices(a.rig, a.rig.asset.key);
      monsters.push([a.rig.asset.key, a.rig.mesh.skeleton.bones.length, area]);
      if (k === 3) {
        shatter(g, n, 1);
        a.ward(n, 2.14);
        check(n.ward === 1, 'first ward');
        shatter(g, n, 1);
        a.ward(n, 2.21);
        check(n.stun > 0 && n.ward === 0, 'second ward');
      }
      g.s.entities.splice(g.s.entities.indexOf(n), 1);
      g.actors.delete(n);
      clearMarks(a);
      disposeTree(a.root);
      a.contact.removeFromParent();
    }
    const combat = [];
    for (const key of Object.keys(window.actorJoints)) {
      const a = makeActor(1, false, null, 2, 'rival', key);
      const record = { key, poses: 0, worst: [0, 0, 0], arc: 0 };
      const holds =
        key === 'ranger'
          ? [
              ['loose', 0.47],
              ['loose', 0.99],
            ]
          : [
              ['weight', 0.612],
              ['reply', 0.607],
              ['slash', 0.556],
              ['slash', 0.999],
              ['lunge', 0.871],
            ];
      const points = [];
      for (const [intent, t] of holds) {
        a.pose(0, 0, 0);
        const n = { intent, delay: 1 - t, windup: 1, fight: 4, id: 1 };
        poseRival(n, a, 0.484, 2.41);
        record.poses++;
        for (let i = 0; i < 3; i++) {
          detailOf(a.rig.mesh, a.rig.asset, i);
          const stats = vertices(a.rig, key);
          record.worst[i] = max(record.worst[i], stats.worst);
        }
        if (a.edge) {
          const end = a.edge.grip.localToWorld(a.edge.tip.clone());
          for (const v of points) record.arc = max(record.arc, +end.distanceTo(v).toFixed(3));
          points.push(end);
        }
      }
      disposeTree(a.root);
      combat.push(record);
    }
    const face = rizzi.likeness;
    const talk = face.face.geometry.morphAttributes.position[0];
    const blink = face.face.geometry.morphAttributes.position[5];
    check(talk.getY(14) < -0.006 && blink.getY(159) < -0.002, 'inactive lips/lids');
    const different = new Set(playhouse.map((a) => a.face.material.map.uuid));
    const visual = g.caravans.paint.stand;
    const herd = g.caravans.live[0],
      tag = herd.tag;
    g.caravans.hijack(herd, herd);
    ui.screen = '';
    g.p.stealth = false;
    for (let i = 0; i < 52; i++) g.tick(1 / 60);
    const item = visual.get(tag);
    const gap = [];
    for (let i = 0; i < 2; i++) {
      const ring = item.rig.bones.head.localToWorld(cheekRing(item.key, i ? 1 : -1));
      const end = rizzi.cords[i * 4 + 3].localToWorld(vec(0, 0.5, 0));
      gap.push(+end.distanceTo(ring).toFixed(6));
    }
    return { figures, monsters, combat, heads: different.size, gap };
  });
  console.log('Wardrobe edges, poses, monsters, halter gap', JSON.stringify(result));
  assert.equal(result.figures.length, 20);
  assert.equal(result.heads, 24);
  assert.equal(result.combat.length, 8);
  for (const q of result.combat) {
    assert.ok(q.worst[0] < 0.267 && q.worst.every((x) => x < 0.51), JSON.stringify(q));
    if (q.key !== 'ranger') assert.ok(q.arc > 1.01, JSON.stringify(q));
  }
  assert.ok(result.figures.every(([, q]) => q.worst < 0.191 && q.offset > 0.064));
  assert.deepEqual(
    result.monsters.map((m) => m[0]),
    ['arachnid', 'hound', 'drake', 'aurochs']
  );
  assert.ok(result.monsters.every(([, j, q]) => j >= 16 && q.offset > 0.031 && q.worst < 0.334));
  assert.ok(result.gap.every((q) => q < 0.003));
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
