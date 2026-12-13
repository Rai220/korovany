'use strict';
// Four connected watercourses. Each step hands off to a ballistic cascade.
function riverMaterial() {
  const m = new T.ShaderMaterial({
    uniforms: {
      reflection: { value: null },
      refVP: { value: new T.Matrix4() },
      weight: { value: 0 },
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
function riverSheets(root, out) {
  const material = riverMaterial(),
    marks = [],
    r = rng(29212);
  const strips = group(root),
    bank = group(root);
  const geos = [],
    cascades = [],
    materials = fallsMaterials(material.uniforms);
  for (const spec of riverSpecs) {
    const { x, z, width, falls, dx, dz } = spec;
    const vertex = [],
      coords = [],
      attr = [],
      index = [];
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
        attr.push(max(0, depth), clamp((1.7 - depth) * 0.62, 0, 1), plume, 0);
        if (j > 0 && i > 0 && !drop) {
          const k = j * 21 + i;
          index.push(k - 22, k - 21, k, k - 22, k, k - 1);
        }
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
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertex, 3));
    geometry.setAttribute('channelData', new T.Float32BufferAttribute(attr, 4));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(coords, 2));
    geometry.setIndex(index);
    const simple = [],
      steps = [0, 2, 5, 9, 12, 16, 19, 20];
    for (let j = 0; j < FIELD * 2; j += 2)
      if (!falls.some((f) => f[0] * 2 === j))
        for (let i = 1; i < steps.length; i++) {
          const a = 21 * j + steps[i - 1],
            b = 21 * j + steps[i];
          simple.push(a, b, a + 42, b, b + 42, a + 42);
        }
    geos.push([geometry, geometry.index, new T.Uint16BufferAttribute(simple, 1)]);
    strips.add(new T.Mesh(geometry, material));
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
  const cloud = coldMist(root, marks);
  const mirror = waterMirror(material, strips, cloud);
  return {
    cascades,
    reflect: mirror.render,
    flat() {
      material.uniforms.weight.value = 0;
    },
    update(t, pos) {
      for (const [g, high, simple] of geos) g.index = lowDetail ? simple : high;
      for (const b of patches)
        b.visible = dist(b.geometry.boundingSphere.center, pos) < (lowDetail ? 47 : 98);
      material.uniforms.fogTint.value.copy(scene.fog.color);
      material.uniforms.fogDist.value = scene.fog.density;
      cloud.visible = !lowDetail;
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

// Reflect geometry, including the moving herds. An oblique near plane rejects
// submerged surfaces. Reuse both texture and projector between mirror frames.
function waterMirror(material, strips, foam) {
  const mirror = new T.PerspectiveCamera(),
    target = new T.WebGLRenderTarget(512, 288, { depthBuffer: true });
  const pos = vec(),
    dir = vec(),
    normal = vec(0, 1, 0),
    plane = new T.Plane(),
    clip = new T.Vector4(),
    q = new T.Vector4();
  let frame = 0,
    last = -1e5;
  const u = material.uniforms;
  u.reflection.value = target.texture;
  return {
    render() {
      const info = waterInfo(camera.position.x, camera.position.z);
      const height = info.level;
      const strength = (1 - smooth(10, 25, info.d)) * (1 - smooth(17, 37, camera.position.y - height));
      u.weight.value = camera.position.y > height + 0.117 ? strength : 0;
      if (u.weight.value <= 0.01) return;
      if (++frame % (budget.pressure ? 5 : 3) && abs(last - height) < 0.05 && !album) return;
      last = height;
      mirror.copy(camera, false);
      mirror.position.y = 2 * height - camera.position.y;
      mirror.up.set(0, -1, 0);
      camera.getWorldDirection(dir);
      dir.y *= -1;
      mirror.lookAt(pos.copy(mirror.position).add(dir));
      mirror.updateMatrixWorld();
      const P = mirror.projectionMatrix.elements;
      plane.set(normal, -height - 0.022);
      plane.applyMatrix4(mirror.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      q.set((Math.sign(clip.x) + P[8]) / P[0], (Math.sign(clip.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]);
      const dot = q.dot(clip);
      if (abs(dot) < 0.0001) {
        u.weight.value = 0;
        return;
      }
      clip.multiplyScalar(2 / dot);
      P[2] = clip.x;
      P[6] = clip.y;
      P[10] = clip.z + 1;
      P[14] = clip.w;
      mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
      u.reflectY.value = height;
      u.refVP.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
      const old = renderer.getRenderTarget(),
        prev = renderer.shadowMap.autoUpdate;
      const layer = world.meadows.root,
        drop = foam.visible;
      try {
        strips.visible = foam.visible = layer.visible = false;
        renderer.shadowMap.autoUpdate = false;
        const size = budget.pressure ? 344 : 512;
        target.setSize(size, max(100, Math.round(size / camera.aspect)));
        renderer.setRenderTarget(target);
        renderer.render(scene, mirror);
      } finally {
        renderer.shadowMap.autoUpdate = prev;
        strips.visible = layer.visible = true;
        foam.visible = drop;
        renderer.setRenderTarget(old);
      }
    },
    dispose() {
      target.dispose();
    },
  };
}
