'use strict';
// Offline art catalogue. Mesh data and WebP maps live inside same-origin
// classic scripts, so even a copied file:// folder can load all characters.
const relics = new Map();
const rigTemplates = new Map();
const linearByte = Uint8Array.from({ length: 256 }, (_, i) =>
  Math.round(255 * ((i / 255 + 0.055) / 1.055) ** 2.4)
);
const unitsToBytes = (encoded) =>
  Uint8Array.fromBase64
    ? Uint8Array.fromBase64(encoded)
    : Uint8Array.from(atob(encoded), (v) => v.charCodeAt(0));
async function surfaceImage(source, linear = false, flip = false) {
  const img = new Image();
  img.src = 'data:image/webp;base64,' + source;
  await img.decode();
  const tex = new T.Texture(img);
  tex.flipY = flip;
  tex.colorSpace = linear ? T.NoColorSpace : T.SRGBColorSpace;
  tex.anisotropy = lowDetail ? 1 : 2;
  tex.needsUpdate = true;
  return tex;
}
async function surfaceMesh(spec, level) {
  const [count, indexCount, encoded] = spec.lod[level];
  const compressed = unitsToBytes(encoded);
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate'));
  const raw = await new Response(stream).arrayBuffer();
  const g = new T.BufferGeometry();
  const pos = new Float32Array(3 * count),
    values = new Uint16Array(raw, 0, 3 * count);
  const [w, h, d] = spec.size;
  for (let i = 0; i < pos.length; i += 3) {
    pos[i] = (values[i] / 65535 - 0.5) * w;
    pos[i + 1] = (values[i + 1] / 65535) * h;
    pos[i + 2] = (values[i + 2] / 65535 - 0.5) * d;
  }
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.BufferAttribute(new Int8Array(raw, 6 * count, count * 3), 3, true));
  // Keep one decompressed backing store per LOD. Odd vertex counts can
  // leave 16-bit fields unaligned, in which case only that slice is copied.
  const words = (at, n) =>
    at % 2 ? new Uint16Array(raw.slice(at, at + n * 2)) : new Uint16Array(raw, at, n);
  if (level === 0) g.setAttribute('uv', new T.BufferAttribute(words(9 * count, 2 * count), 2, true));
  else {
    const colors = new Uint8Array(raw, 9 * count, count * 3);
    for (let i = 0; i < colors.length; i++) colors[i] = linearByte[colors[i]];
    g.setAttribute('color', new T.BufferAttribute(colors, 3, true));
  }
  const offset = (level ? 12 : 13) * count;
  if (offset + 2 * indexCount !== raw.byteLength) throw Error('Повреждена геометрия ' + spec.src);
  g.setIndex(new T.BufferAttribute(words(offset, indexCount), 1));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  g.userData.shared = true;
  return g;
}
function rawCoat(map, normalMap, spec) {
  const metal = /knight|paladin|armor|rogue/.test(spec.src);
  const flesh = /spider|dragon|minotaur/.test(spec.src);
  const land = /rock|cliff|boulder/.test(spec.src);
  const m = new T.MeshStandardMaterial({
    map,
    normalMap,
    roughness: metal ? 0.474 : land ? 0.842 : 0.742,
    metalness: metal ? 0.36 : flesh ? 0.167 : 0.019,
  });
  m.normalScale.setScalar(land ? 1.12 : metal ? 0.94 : 0.728);
  m.userData.type = spec.src;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.rainSheen = climate.rain;
    shader.fragmentShader =
      'uniform float rainSheen;\n' +
      shader.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      float bright=dot(diffuseColor.rgb,vec3(.26,.652,.088));
      diffuseColor.rgb=mix(vec3(bright),diffuseColor.rgb,.827);
      diffuseColor.rgb*=1.-.127*rainSheen;
      roughnessFactor=clamp(roughnessFactor-.182*rainSheen+(.134-bright)*.242,.19,.962);
    `
        )
        .replace(
          '#include <opaque_fragment>',
          `
      float sheen=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.2);
      outgoingLight+=diffuseColor.rgb*vec3(.217,.247,.281)*sheen;
      #include <opaque_fragment>`
        );
  };
  chasedIron(m, spec.src);
  trailMaterial(m, spec.src);
  return m;
}
async function prepareCollection() {
  const jobs = Object.entries(window.wildPacks).flatMap(([group, pack]) =>
    Object.entries(pack).map(([name, data]) => ({ group, name, data }))
  );
  let i = 0;
  const textures = new Map();
  const run = async () => {
    while (i < jobs.length) {
      const { name, data, group } = jobs[i++];
      if (!textures.has(data.src))
        textures.set(data.src, Promise.all(data.maps.map((d, i) => surfaceImage(d, i > 0))));
      const [maps, meshes] = await Promise.all([
        textures.get(data.src),
        Promise.all(data.lod.map((_, n) => surfaceMesh(data, n))),
      ]);
      const mat = rawCoat(maps[0], maps[1] || null, data);
      const distant = new T.MeshLambertMaterial({ vertexColors: true });
      const reduced = new T.MeshLambertMaterial({ map: maps[0] });
      relics.set(name, { key: name, group, size: data.size, meshes, mat, distant, reduced });
      delete window.wildPacks[group][name];
    }
  };
  await Promise.all(Array.from({ length: 5 }, run));
  delete window.wildPacks;
}
// Swap whole surfaces without recreating skeletons or wetness uniforms.
function detailOf(mesh, asset, level, lit = true) {
  if (mesh.userData.detail === level && mesh.userData.lit === lit) return;
  mesh.geometry = asset.meshes[level];
  mesh.material = level ? asset.distant : lit ? asset.mat : asset.reduced;
  mesh.userData.detail = level;
  mesh.userData.lit = lit;
}
function shell(parent, name, x = 0, y = 0, z = 0, turn = 0) {
  const model = relics.get(name),
    obj = new T.Mesh(model.meshes[0], model.mat);
  obj.name = name;
  obj.position.set(x, y, z);
  obj.rotation.y = turn;
  obj.castShadow = obj.receiveShadow = true;
  parent.add(obj);
  return obj;
}
function fitShell(parent, name, x, y, z, w, h, d, rotation = 0) {
  const a = shell(parent, name, x, y, z, rotation);
  const bounds = relics.get(name).size;
  a.scale.set(w / bounds[0], h / bounds[1], d / bounds[2]);
  return a;
}
class JointMap {
  constructor(asset) {
    this.asset = asset;
    this.names = {};
    this.joints = [];
    this.add('base', null, 0, 0, 0);
  }
  add(name, parent, x, y, z) {
    const n = this.joints.length;
    this.names[name] = n;
    this.joints.push({ name, parent, rest: vec(x, y, z) });
    return name;
  }
  skin(sample) {
    for (const g of this.asset.meshes) {
      const v = g.attributes.position;
      const ids = new Uint8Array(v.count * 4),
        weights = new Float32Array(ids.length);
      for (let j = 0; j < v.count; j++) {
        const [x, y, z] = [v.getX(j), v.getY(j), v.getZ(j)];
        const list = sample(x, y, z);
        let total = 0;
        for (let k = 0; k < Math.min(8, list.length); k += 2) {
          const i = 4 * j + k / 2,
            w = list[k + 1];
          if (w <= 0) continue;
          const idx = this.names[list[k]];
          if (idx === undefined || !Number.isFinite(w)) throw new Error(this.asset.key + ' : ' + list[k]);
          ids[i] = idx;
          weights[i] = w;
          total += w;
        }
        if (total < 0.00001) {
          weights[j * 4] = 1;
          ids[j * 4] = 0;
        } else for (let k = 0; k < 4; k++) weights[4 * j + k] /= total;
      }
      g.setAttribute('skinIndex', new T.BufferAttribute(ids, 4));
      g.setAttribute('skinWeight', new T.BufferAttribute(weights, 4));
    }
  }
  pose() {
    const asset = this.asset,
      o = new T.SkinnedMesh(asset.meshes[0], asset.mat);
    const joints = {};
    const all = this.joints.map(({ name, parent, rest }) => {
      const bone = new T.Bone();
      bone.name = name;
      bone.position.copy(rest);
      if (parent !== null) bone.position.sub(this.joints[this.names[parent]].rest);
      bone.userData.rest = bone.position.clone();
      (joints[parent] || o).add(bone);
      joints[name] = bone;
      return bone;
    });
    o.bind(new T.Skeleton(all));
    o.castShadow = o.receiveShadow = true;
    o.boundingSphere = asset.meshes[0].boundingSphere.clone();
    o.boundingSphere.radius *= 1.46;
    o.name = asset.key;
    o.userData.bespoke = true;
    return { mesh: o, asset, bones: joints };
  }
}
function rigSurface(key, create) {
  let template = rigTemplates.get(key);
  if (!template) {
    template = new JointMap(relics.get(key));
    create(template);
    rigTemplates.set(key, template);
  }
  return template.pose();
}
function weighted(a, b, t) {
  return [a, 1 - t, b, t];
}
function surfaceDetail(rig, distance, scale = 1) {
  const near = lowDetail ? 7.8 : 17.7;
  const level = distance < near * scale ? 0 : distance < (lowDetail ? 19 : 36) * scale ? 1 : 2;
  detailOf(rig.mesh, rig.asset, level, !lowDetail);
}

// Relax weights on the surface graph, across UV islands but never across
// a gap between a hand and a coat. Run once per mesh, before cloning a rig.
// Treat equal quantized positions as the same vertex at the seam.
function relaxSkin(g, n, iterations = 6) {
  const pos = g.attributes.position,
    N = pos.count,
    ids = g.attributes.skinIndex.array;
  const weights = g.attributes.skinWeight.array,
    faces = g.index.array;
  const box = g.boundingBox,
    span = box.getSize(vec()),
    ix = new Uint32Array(N);
  const lookup = new Map();
  for (let i = 0; i < N; i++) {
    const x = Math.round(((pos.getX(i) - box.min.x) * 65535) / span.x);
    const y = Math.round(((pos.getY(i) - box.min.y) * 65535) / span.y);
    const z = Math.round(((pos.getZ(i) - box.min.z) * 65535) / span.z);
    const key = x + y * 65536 + z * 4294967296;
    if (!lookup.has(key)) lookup.set(key, lookup.size);
    ix[i] = lookup.get(key);
  }
  const count = lookup.size,
    F = faces.length;
  const I = new Uint32Array(F),
    J = new Uint32Array(F);
  const factor = new Float32Array(F),
    amount = new Float32Array(count);
  for (let i = 0; i < F; i++) {
    const a = faces[i],
      b = faces[i % 3 === 2 ? i - 2 : i + 1];
    const u = ix[a],
      v = ix[b];
    const dx = pos.getX(a) - pos.getX(b),
      dy = pos.getY(a) - pos.getY(b),
      dz = pos.getZ(a) - pos.getZ(b);
    I[i] = u * n;
    J[i] = v * n;
    factor[i] = 1 / sqrt(0.00024 + dx * dx + dy * dy + dz * dz);
    amount[u] += factor[i];
    amount[v] += factor[i];
  }
  const A = new Float32Array(n * count),
    B = new Float32Array(n * count);
  for (let i = 0; i < N; i++)
    for (let j = 4 * i; j < i * 4 + 4; j++) if (weights[j]) A[ix[i] * n + ids[j]] = weights[j];
  for (let pass = 0; pass < iterations; pass++) {
    B.fill(0);
    for (let i = 0; i < F; i++) {
      const u = I[i],
        v = J[i],
        q = factor[i];
      for (let j = 0; j < n; j++) {
        B[u + j] += A[v + j] * q;
        B[v + j] += A[u + j] * q;
      }
    }
    for (let i = 0; i < count; i++) {
      const w = 0.713 / max(0.01, amount[i]);
      for (let j = i * n; j < (i + 1) * n; j++) A[j] = A[j] * 0.287 + B[j] * w;
    }
  }
  const bank = new Float32Array(4),
    order = new Uint8Array(4);
  for (let i = 0; i < N; i++) {
    bank.fill(0);
    for (let j = 0; j < n; j++) {
      const u = A[ix[i] * n + j];
      if (u < 0.001 || u <= bank[3]) continue;
      let p = 3;
      for (; p > 0 && u > bank[p - 1]; p--) {
        bank[p] = bank[p - 1];
        order[p] = order[p - 1];
      }
      bank[p] = u;
      order[p] = j;
    }
    const sum = bank[0] + bank[1] + bank[2] + bank[3];
    if (sum < 0.01) continue;
    for (let j = 0; j < 4; j++) {
      weights[4 * i + j] = bank[j] / sum;
      ids[4 * i + j] = order[j];
    }
  }
}
