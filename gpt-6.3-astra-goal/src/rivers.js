'use strict';
// Four connected watercourses. Each step hands off to a ballistic cascade.
function riverMaterial() {
  const m = new T.ShaderMaterial({
    uniforms: {
      reflection: { value: null },
      refVP: { value: new T.Matrix4() },
      weight: { value: 0 },
      refScale: { value: new T.Vector2(1, 1) },
      bedTrace: { value: 0 },
      riverMap: cloudChart,
      skyWater: { value: skyLibrary[0] },
      waterDetail: { value: 1 },
      mistScale: { value: 1 },
      waves: { value: rapids },
      wind: climate.wind,
      lightning: climate.flash,
      pigments,
      reflectY: { value: 0 },
      brush: { value: grain() },
      time: climate.time,
      lightAmt: climate.light,
      sun: climate.sun,
      rain: climate.rain,
      dusk: climate.dusk,
      fogTint: { value: new T.Color() },
      fogDist: { value: 0.0076 },
      actor: climate.player,
    },
    side: T.DoubleSide,
    vertexShader: streamVertex,
    fragmentShader: streamFragment,
  });
  m.userData.dispose = true;
  m.userData.river = true;
  return m;
}
const riverSpecs = [
  { x: (d) => d, z: (d) => riverZ(d), width: riverWidth, falls: riverFalls, dx: 0, dz: 1 },
  { x: (d) => -d, z: (d) => riverZ(-d), width: (d) => riverWidth(-d), falls: riverFalls, dx: 0, dz: 1 },
  { x: (d) => brookX(-d), z: (d) => -d, width: (d) => brookWidth(-d), falls: springFalls, dx: 1, dz: 0 },
  { x: (d) => southX(d), z: (d) => d, width: southWidth, falls: eastFalls, dx: 1, dz: 0 },
];
// The four courses share the same material. Keep the vertex buffers static
// and submit only the reaches in this camera's frustum. Each level uses
// exactly the same edge vertices to meet its neighbours at both ends.
function channelGrid(root, material) {
  const vertex = [],
    coords = [],
    attr = [],
    reaches = [];
  const seam = [0, 2, 5, 8, 10, 12, 15, 18, 20];
  const cuts = [Array.from({ length: 21 }, (_, i) => i), seam, [0, 3, 8, 12, 17, 20], [0, 5, 15, 20]];
  function tessellate(start, rows, lod) {
    const indices = [];
    let edge = seam;
    for (let r = 0; r < rows; ) {
      const end = min(r + (1 << lod), rows);
      const next = end === rows ? seam : cuts[lod];
      const a = start + r * 21,
        b = start + end * 21;
      // Stitch a dense row to a sparser row without a T junction.
      let u = 0,
        v = 0;
      while (u + 1 < edge.length || v + 1 < next.length) {
        if (v + 1 === next.length || (u + 1 < edge.length && edge[u + 1] <= next[v + 1])) {
          indices.push(a + edge[u], a + edge[u + 1], b + next[v]);
          u++;
        } else {
          indices.push(a + edge[u], b + next[v + 1], b + next[v]);
          v++;
        }
      }
      r = end;
      edge = next;
    }
    return new Uint16Array(indices);
  }
  let capacity = 0;
  function append(first, falls) {
    // No triangle may cross a drop. The ballistic jets occupy that gap.
    let start = 0;
    for (let j = 0; j <= falls.length; j++) {
      const last = (j === falls.length ? FIELD : falls[j][0]) * 2;
      while (start < last) {
        const end = min(start + 16, last);
        const id = first + start * 21;
        const samples = cuts.map((_, lod) => tessellate(id, end - start, lod));
        capacity += samples[0].length;
        const box = new T.Box3(),
          v = vec();
        for (let i = id; i <= first + end * 21; i += 21) {
          box.expandByPoint(v.fromArray(vertex, i * 3));
          box.expandByPoint(v.fromArray(vertex, (i + 20) * 3));
        }
        box.expandByScalar(0.085);
        reaches.push({ box, samples, level: -1, next: -1 });
        start = end;
      }
      start = last + 2;
    }
  }
  function build() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(vertex, 3));
    g.setAttribute('channelData', new T.Float32BufferAttribute(attr, 4));
    g.setAttribute('uv', new T.Float32BufferAttribute(coords, 2));
    // BufferAttributes own their typed copies. Drop the construction
    // arrays even on engines that keep the closure's outer context.
    vertex.length = coords.length = attr.length = 0;
    const ix = new T.BufferAttribute(new Uint16Array(capacity), 1).setUsage(T.DynamicDrawUsage);
    g.setIndex(ix);
    g.setDrawRange(0, 0);
    const sheet = new T.Mesh(g, material);
    sheet.name = 'Реки долины';
    sheet.frustumCulled = false;
    root.add(sheet);
    const frustum = new T.Frustum(),
      clip = new T.Matrix4(),
      nearest = vec();
    return function select(view) {
      view.updateMatrixWorld();
      frustum.setFromProjectionMatrix(clip.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse));
      const p = view.position;
      const near = lowDetail ? 0 : budget.pressure ? 12 : 24;
      const mid = lowDetail ? (budget.lean ? 7 : 13) : budget.pressure ? 33 : 55;
      const far = lowDetail ? 39 : budget.pressure ? 70 : 101;
      let dirty = false,
        nearestPool = Infinity;
      for (const part of reaches) {
        let level = -1;
        if (frustum.intersectsBox(part.box)) {
          part.box.clampPoint(p, nearest);
          const d = nearest.distanceToSquared(p);
          nearestPool = min(nearestPool, d);
          // Hysteresis stops a stationary rider toggling entire spans.
          if (near && d < (near + (part.level === 0 ? 3 : 0)) ** 2) level = 0;
          else if (d < (mid + (part.level === 1 ? 4 : 0)) ** 2) level = 1;
          else if (d < (far + (part.level === 2 ? 6 : 0)) ** 2) level = 2;
          else level = 3;
        }
        part.next = level;
        if (level !== part.level) dirty = true;
      }
      if (dirty) {
        let count = 0;
        for (const part of reaches) {
          part.level = part.next;
          if (part.level < 0) continue;
          const indices = part.samples[part.level];
          ix.array.set(indices, count);
          count += indices.length;
        }
        g.setDrawRange(0, count);
        sheet.visible = count > 0;
        ix.clearUpdateRanges();
        if (count) {
          ix.addUpdateRange(0, count);
          ix.needsUpdate = true;
        }
      }
      return nearestPool;
    };
  }
  return { vertex, coords, attr, append, build };
}
function riverSheets(root, out) {
  const material = riverMaterial(),
    marks = [],
    r = rng(29212);
  const strips = group(root),
    bank = group(root);
  const grid = channelGrid(strips, material),
    cascades = [],
    materials = fallsMaterials(material.uniforms);
  for (const spec of riverSpecs) {
    const { x, z, width, falls, dx, dz } = spec;
    const { vertex, coords, attr } = grid;
    const first = vertex.length / 3;
    for (let j = 0; j <= FIELD * 2; j++) {
      const u = j * 0.5,
        cx = x(u),
        cz = z(u),
        h = tiers(u, falls),
        w = width(u) + 0.58;
      let plume = 0,
        drop = 0;
      for (const [d, y] of falls) {
        plume = max(plume, 0.57 * gauss(u - d + 1.362, 3.4));
        if (u > d && u <= d + 1) drop = 1;
      }
      for (let i = 0; i <= 20; i++) {
        const shift = (i / 10 - 1) * w,
          xx = cx + dx * shift,
          zz = cz + dz * shift;
        const depth = h - altitude(xx, zz);
        vertex.push(xx, h + 0.014 * (spec === riverSpecs[2] ? 1 : 0), zz);
        coords.push(shift, u + (h + 0.12) * 0.84);
        attr.push(
          max(0, depth),
          clamp((1.7 - depth) * 0.62, 0, 1),
          plume,
          bridge(xx, zz) || passBridge(xx, zz) ? 0.32 : 1
        );
      }
      if (j % 2) continue;
      for (const side of [-1, 1]) {
        const xx = cx + side * dx * (w + r() - 0.26),
          zz = cz + side * dz * (w + r() - 0.26);
        if (road(xx, zz) < 3.5 || bridge(xx, zz) || passBridge(xx, zz)) continue;
        const y = altitude(xx, zz);
        if (r() < 0.408) {
          const s = 0.254 + r() * 0.85;
          out.plant(
            r() < 0.5 ? 'scree' : 'ledge',
            xx,
            y - 0.499 * s,
            zz,
            s * 1.88,
            0.921 * s,
            1.22 * s,
            r() * TAU,
            0,
            0.124 * sin(xx),
            0.842
          );
        }
        if (r() < 0.285 && y < h + 0.693 && !drop && plume < 0.74)
          for (let j = 0; j < 13; j++) {
            const a = xx + r() * 0.72,
              b = zz + r() * 0.784,
              h = 0.27 + r() * 0.571;
            const yy = altitude(a, b) - 0.101;
            faces(bank, j % 2 ? '#476241' : '#7b8638', [
              [a, yy, b],
              [a + 0.085, yy, b],
              [a + 0.24 - r() * 0.44, yy + h, b + 0.084],
            ]);
            if (j % 4 === 0)
              rod(bank, '#965439', [a, yy + h - 0.24, b], [a + 0.074, yy + h, b], 0.031, 0.024, 4);
          }
      }
    }
    grid.append(first, falls);
    for (const [d, height] of falls) {
      const h = tiers(d, falls),
        w = width(d);
      const jet = fallsChannel(strips, spec, d, height, materials, cascades.length);
      cascades.push(jet);
      if (!bankSills) out.banks = jet.banks;
      for (let k = 0; k < 99; k++) {
        const offset = (r() * 2 - 1) * w * 0.923;
        const dd = d - 1.14 - 1.672 * r();
        marks.push([x(dd) + dx * offset, h, z(dd) + dz * offset, r()]);
      }
      const theta = dx === 1 ? (z(d) > z(d + 1) ? 0 : PI) : x(d) > x(d + 1) ? PI / 2 : -PI / 2;
      for (const sign of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const q = d + 0.21 + (r() - 0.48) * 1.677;
          const offset = sign * (w + 0.821 + i * 1.54 + r() * 0.74);
          const xx = x(q) + dx * offset,
            zz = z(q) + dz * offset;
          const rise = height * (0.992 - 0.018 * i + 0.053 * r());
          out.plant(
            'granite',
            xx,
            h - 0.23,
            zz,
            2.83 + 0.846 * r(),
            rise + 0.313,
            2.341,
            theta + 0.357 * (r() - 0.5),
            0.007,
            0.083 * (r() - 0.5),
            1.207
          );
        }
        const offset = sign * (w + 4.57);
        out.plant(
          'cliff',
          x(d) + dx * offset,
          h - 1.204,
          z(d) + dz * offset,
          9.51,
          height * 0.921,
          4.18,
          theta + 0.094 * sign,
          0.071,
          0,
          1.112
        );
        for (let i = 0; i < 17; i++) {
          const b = d - r() * 4.23 - 1.546;
          const offset = sign * (w - 1.18 + 3.24 * r());
          const xx = x(b) + dx * offset,
            zz = z(b) + dz * offset,
            s = 0.431 + 1.594 * r();
          out.plant(
            i % 3 ? 'moss' : 'ledge',
            xx,
            min(h + 0.417, altitude(xx, zz)) - s * 0.421,
            zz,
            s * 1.528,
            s * 1.03,
            s * 1.381,
            r() * TAU
          );
        }
      }
      out.banks = null;
    }
  }
  const patches = splitScenery(bank, 32);
  const cloud = coldMist(root, marks, material.uniforms.mistScale);
  const select = grid.build();
  const mirror = waterMirror(material, strips, cloud);
  return {
    cascades,
    get mirrorBytes() {
      return mirror.bytes;
    },
    reflect() {
      const nearest = select(camera);
      material.uniforms.bedTrace.value = budget.rays ? 1 : 0;
      return mirror.render(nearest);
    },
    flat() {
      if (!inside) select(camera);
      mirror.release();
    },
    update(t, pos) {
      const u = material.uniforms;
      u.waterDetail.value = lowDetail ? 0 : budget.pressure ? 0.5 : 1;
      u.mistScale.value = clamp(
        (renderer.domElement.height * (lowDetail ? 1 : budget.ratio)) / 1374,
        0.28,
        1.27
      );
      for (const b of patches)
        b.visible = dist(b.geometry.boundingSphere.center, pos) < (lowDetail ? 47 : 98);
      material.uniforms.fogTint.value.copy(scene.fog.color);
      material.uniforms.fogDist.value = scene.fog.density;
      cloud.visible = !lowDetail && !budget.economy;
      for (const v of cascades) v.update(camera.position);
    },
    dispose() {
      cloud.material.dispose();
      mirror.dispose();
    },
  };
}
function passOverBrook(g, wld, deck) {
  const b = brookX(-48),
    wood = '#a45c39';
  for (let j = 0; j < 26; j++) {
    let x = b + (j - 12.5) * 0.456,
      y = outdoorSurface(x, -48);
    deck.slab(x, -48, 0.446, 4.3, false, true);
    clad(box(g, wood, x, y - 0.137, -48, 0.451, 0.128, 4.3), inlay.wood);
    if (j % 5 === 0)
      for (let s of [-1, 1]) {
        const z = -48 + s * 2.088;
        cyl(g, '#82401f', x, y + 0.29, z, 0.069, 0.117, 1.611);
        if (j < 25)
          rod(g, '#d3a354', [x, y + 0.836, z], [x + 2.28, outdoorSurface(x + 2.28, -48) + 0.836, z], 0.044);
      }
  }
  for (let s of [-1, 1]) wld.block(b, -48 + s * 2.08, 5.61, 0.122, 3.3, 'rail');
}

// Project a sparse camera-space grid onto the water plane. Reject samples
// on dry land, behind the bank or under a bridge. This test only schedules
// the optional mirror; missed slivers retain sky reflections and ripples.
function waterWindow(view, height, box, ray) {
  const p = view.position;
  let left = 1,
    right = -1,
    bottom = 1,
    top = -1,
    count = 0;
  for (let j = -4; j <= 4; j++)
    for (let i = -5; i <= 5; i++) {
      const x = i * 0.184,
        y = j * 0.222;
      ray.set(x, y, 0).unproject(view).sub(p);
      if (ray.y >= -0.00001) continue;
      ray.multiplyScalar((height - p.y) / ray.y);
      const dx = ray.x,
        dz = ray.z;
      const span = dx * dx + dz * dz;
      if (span > 72 * 72) continue;
      const wx = p.x + dx,
        wz = p.z + dz;
      if (abs(wx) > FIELD || abs(wz) > FIELD || bridge(wx, wz) || passBridge(wx, wz)) continue;
      const water = waterInfo(wx, wz);
      if (abs(water.level - height) > 0.05 || water.d > 0.07 || altitude(wx, wz) > height + 0.04) continue;
      let blocked = false;
      // Each probe only needs to detect a significant intervening ridge.
      const n = clamp(Math.ceil(sqrt(span) / 2.4), 3, 12);
      for (let k = 1; k < n; k++) {
        const t = k / n,
          qx = p.x + dx * t,
          qz = p.z + dz * t;
        if (outdoorSurface(qx, qz) > p.y + ray.y * t + 0.071) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;
      left = min(left, x);
      right = max(right, x);
      bottom = min(bottom, y);
      top = max(top, y);
      count++;
    }
  // Overscan includes the distorted UVs, sub-frame camera motion and the
  // footprint between the probes. Coordinates are in main-camera NDC.
  box.set(
    max(-1.09, left - 0.327),
    min(1.09, right + 0.327),
    max(-1.13, bottom - 0.382),
    min(1.13, top + 0.382)
  );
  return count;
}
// Only render the rectangle carrying visible reflections. The projector
// stays paired with its texture, even when the player moves between updates.
function waterMirror(material, strips, foam) {
  const mirror = new T.PerspectiveCamera();
  const target = new T.WebGLRenderTarget(1, 1, { depthBuffer: true });
  const pos = vec(),
    dir = vec(),
    normal = vec(0, 1, 0);
  const plane = new T.Plane(),
    clip = new T.Vector4(),
    q = new T.Vector4(),
    box = new T.Vector4();
  const lastEye = vec(),
    lastFacing = new T.Quaternion();
  const u = material.uniforms;
  let stamp = -Infinity,
    area = 0,
    level = Infinity,
    aspect = 0,
    fov = 0,
    pressure = false;
  function skip() {
    stamp = -Infinity;
    area = u.weight.value = 0;
    return false;
  }
  function release() {
    skip();
    if (u.reflection.value) {
      target.dispose();
      u.reflection.value = null;
    }
  }
  renderer.domElement.addEventListener('webglcontextrestored', skip);
  return {
    release,
    get bytes() {
      return u.reflection.value ? target.width * target.height * 8 : 0;
    },
    render(nearest) {
      if (lowDetail || budget.economy || nearest > 43 * 43 || !strips.visible || !world.root.visible)
        return skip();
      const eye = camera.position;
      const info = waterInfo(eye.x, eye.z);
      const height = info.level;
      const rise = eye.y - height;
      const strength = (1 - smooth(10, 25, info.d)) * (1 - smooth(17, 37, rise));
      if (rise <= 0.117 || strength < 0.01) return skip();
      const now = climate.time.value;
      const age = now - stamp;
      const shift = lastEye.distanceToSquared(eye);
      const angle = 1 - abs(camera.quaternion.dot(lastFacing));
      const sameView =
        level === height && aspect === camera.aspect && fov === camera.fov && pressure === budget.pressure;
      // Refuse stale projectors after a turn, replay, cut, or teleport.
      const interval = (budget.pressure ? 0.142 : 0.064) + (1 - area) * 0.075;
      if (
        sameView &&
        age >= 0 &&
        age < interval &&
        shift < 0.132 &&
        angle < 0.0021 &&
        (!album || (shift < 0.00001 && angle < 0.000001))
      ) {
        u.weight.value = area * strength;
        return false;
      }
      const count = waterWindow(camera, height, box, pos);
      stamp = now;
      lastEye.copy(eye);
      lastFacing.copy(camera.quaternion);
      aspect = camera.aspect;
      fov = camera.fov;
      level = height;
      pressure = budget.pressure;
      area = smooth(1, 12, count);
      u.weight.value = area * strength;
      if (u.weight.value < 0.01) {
        area = u.weight.value = 0;
        return false;
      }

      mirror.position.copy(eye);
      mirror.position.y = 2 * height - eye.y;
      mirror.up.setFromMatrixColumn(camera.matrixWorld, 1).reflect(normal);
      camera.getWorldDirection(dir).reflect(normal);
      mirror.lookAt(pos.copy(mirror.position).add(dir));
      mirror.near = camera.near;
      mirror.far = camera.far;
      mirror.layers.mask = camera.layers.mask;
      mirror.updateMatrixWorld();
      const P = mirror.projectionMatrix.copy(camera.projectionMatrix).elements;
      const sx = 2 / (box.y - box.x),
        sy = 2 / (box.w - box.z);
      // Reflection reverses the horizontal basis of the right-handed camera.
      P[0] *= sx;
      P[5] *= sy;
      P[8] = (-P[8] - 0.5 * (box.x + box.y)) * sx;
      P[9] = (P[9] + 0.5 * (box.z + box.w)) * sy;
      plane.set(normal, -height - 0.022);
      plane.applyMatrix4(mirror.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      q.set((Math.sign(clip.x) + P[8]) / P[0], (Math.sign(clip.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]);
      const dot = q.dot(clip);
      if (dot < 0.0001) return skip();
      clip.multiplyScalar(2 / dot);
      P[2] = clip.x;
      P[6] = clip.y;
      P[10] = clip.z + 1;
      P[14] = clip.w;
      mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
      u.refScale.value.set(sx, sy);
      u.reflectY.value = height;
      u.refVP.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
      const old = renderer.getRenderTarget(),
        shadows = renderer.shadowMap,
        prev = shadows.autoUpdate,
        pending = shadows.needsUpdate;
      const layer = world.meadows.root,
        drop = foam.visible,
        grass = layer.visible;
      const size = pressure ? 256 : 448;
      let success = false;
      try {
        strips.visible = foam.visible = layer.visible = false;
        shadows.autoUpdate = shadows.needsUpdate = false;
        target.setSize(
          max(96, Math.round(size * min(aspect, 1))),
          max(96, Math.round(size / max(aspect, 1)))
        );
        renderer.setRenderTarget(target);
        renderer.render(scene, mirror);
        u.reflection.value = target.texture;
        success = true;
      } finally {
        if (!success) skip();
        shadows.autoUpdate = prev;
        shadows.needsUpdate = pending;
        strips.visible = true;
        layer.visible = grass;
        foam.visible = drop;
        renderer.setRenderTarget(old);
      }
      return true;
    },
    dispose() {
      renderer.domElement.removeEventListener('webglcontextrestored', skip);
      release();
    },
  };
}
