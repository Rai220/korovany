'use strict';
// Buildings and props retain their individual UVs, but share surface
// programs. Visibility changes never rebuild textures, ramps, or colliders.
const architectureCache = new Map();
function masonry(asset, tone) {
  const cacheKey = asset.key + '_' + tone;
  if (architectureCache.has(cacheKey)) return architectureCache.get(cacheKey);
  const model = { ...asset };
  const mat = (model.mat = asset.mat.clone());
  const small = (model.distant = asset.distant.clone()),
    reduced = (model.reduced = asset.reduced.clone());
  for (const q of [mat, small, reduced]) q.color.set(tone);
  mat.roughness = 0.854;
  mat.onBeforeCompile = (s) => {
    asset.mat.onBeforeCompile(s);
    s.uniforms.pigments = pigments;
    s.uniforms.lichen = { value: grain() };
    s.uniforms.morning = climate.light;
    s.uniforms.wallTime = climate.time;
    s.vertexShader =
      'varying vec3 masonry;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nmasonry=(modelMatrix*vec4(position,1.)).xyz;'
      );
    s.fragmentShader =
      'varying vec3 masonry; uniform highp sampler2DArray pigments; uniform sampler2D lichen;uniform float morning,wallTime;\n' +
      s.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      vec3 n=abs(normalize(cross(dFdx(masonry),dFdy(masonry))));
      vec2 st=n.y>.77?masonry.xz:vec2(n.x>n.z?masonry.z:masonry.x,-masonry.y);
      vec3 wash=texture2D(lichen,st*.185).rgb;
      vec3 relief=texture(pigments,vec3(st*vec2(.394,.299),14.)).rgb;
      float grey=dot(diffuseColor.rgb,vec3(.3,.61,.09));
      float chalk=dot(relief,vec3(.27,.642,.088));
      vec3 grain=texture(pigments,vec3(st*vec2(.252,.183),0.)).rgb;
      float wood=smoothstep(.017,.091,diffuseColor.r-diffuseColor.b);
      vec3 rough=mix(vec3(chalk),.26*grain+grain.g*.76,wood);
      vec3 glaze=clamp(.311+rough*4.133,.197,1.63);
      diffuseColor.rgb*=mix(vec3(.927),glaze,.719);
      diffuseColor.rgb*=.729+.398*wash.g+.175*wash.b;
      diffuseColor.rgb=mix(diffuseColor.rgb,relief*.59,(1.-wood)*smoothstep(.11,.516,grey)*.229);
   `
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
     #include <normal_fragment_maps>
     normal=normalize(normal+vec3(dFdx(chalk),dFdy(chalk),0.)*.63);
   `
        )
        .replace(
          '#include <opaque_fragment>',
          cloudShadow
            .replaceAll('vWorld', 'masonry')
            .replaceAll('seasonTime', 'wallTime')
            .replaceAll('daylight', 'morning')
            .replaceAll('brush', 'lichen') + '\n#include <opaque_fragment>'
        );
  };
  architectureCache.set(cacheKey, model);
  return model;
}
// These old towers sit on a shelf. Their stone plinths share exactly
// the same parent and visibility decision as the upper storeys.
function keepFoundation(wld, parent, obj, w, d, center, h) {
  const base = group(parent, ...obj.position.toArray());
  base.rotation.y = obj.rotation.y;
  base.updateWorldMatrix(true, false);
  let low = 0;
  for (const i of [-1, 0, 1])
    for (const j of [-1, 0, 1]) {
      const pt = base.localToWorld(vec(i * (w * 0.5 + 0.3), 0, j * (d * 0.5 + 0.3)));
      low = min(low, altitude(pt.x, pt.z) - center.y);
    }
  const bottom = low - 1.016;
  const color = '#716c5b',
    sand = '#655f50';
  const fill = (x, y, z, width, height, depth, tone = color) =>
    clad(box(base, tone, x, y, z, width, height, depth), inlay.sandstone);
  fill(0, (bottom + 0.63) * 0.5, 0, w + 0.124, 0.63 - bottom, d + 0.124);
  fill(0, 0.352, 0, w + 0.432, 0.231, d + 0.431, '#827666');
  fill(0, 0.08, 0, w + 0.266, 0.153, d + 0.266, sand);
  for (const side of [-1, 1]) {
    for (const k of [-1, 0, 1]) {
      fill(k * (w * 0.5 - 0.47), bottom * 0.5, d * 0.5 * side, 0.791, 0.134 - bottom, 0.719, sand);
      fill(k * (w * 0.5 - 0.47), bottom * 0.45, d * 0.5 * side, 0.931, 0.49, 0.811);
      fill(side * w * 0.5, bottom * 0.5, k * (d * 0.5 - 0.48), 0.726, 0.156 - bottom, 0.82);
    }
  }
  if (abs(center.x) < 22) {
    // The core is solid. Keep the strip along the northern road open.
    wld.block(center.x, center.z, w * 0.467, d * 0.492, center.y + h - altitude(center.x, center.z), 'ruin');
  }
  const foot = bakeCraft(base, 'hall');
  foot.castShadow = true;
  base.name = 'Основание руин';
  return base;
}
function facade(wld, parent, key, x, y, z, w, h, d, yaw = 0, tone = '#ffffff', span = 1) {
  const obj = fitShell(parent, key, x, y, z, w, h, d, yaw);
  const asset = masonry(relics.get(key), tone);
  obj.updateWorldMatrix(true, false);
  const p = obj.getWorldPosition(vec());
  const base = key === 'ruin' ? keepFoundation(wld, parent, obj, w, d, p, h) : null;
  wld.views.push({ obj, asset, x: p.x, y: p.y + h * 0.294, z: p.z, span, base });
  return obj;
}
function detailStreets(wld, view = camera) {
  const d0 = lowDetail ? 13.41 : 44.3,
    d1 = lowDetail ? 26.47 : 84.62,
    d2 = lowDetail ? 84 : 214;
  const eye = view.position;
  updateTrade(wld, eye);
  for (const v of wld.views) {
    const x = v.x - eye.x,
      z = v.z - eye.z,
      y = v.y - eye.y;
    const d = sqrt(x * x + z * z + y * y) / v.span;
    const m = v.obj;
    m.visible = d < d2;
    if (v.base) v.base.visible = m.visible;
    if (!m.visible) continue;
    const level = d < d0 + (m.userData.detail === 0 ? 3 : 0) ? 0 : d < d1 ? 1 : 2;
    detailOf(m, v.asset, min(level, v.asset.meshes.length - 1), !lowDetail);
    m.castShadow = d * v.span < 43;
    m.receiveShadow = d * v.span < 58;
  }
  for (const v of wld.blazes) {
    v.item.visible = !v.out && dist(eye, v) < (lowDetail ? 13 : 33);
  }
}
function beacon(wld, parent, x, y, z, size = 1) {
  const item = kindle(parent, x, y, z, 0.432 * size, 0.934 * size, 'torch', y + x * z);
  const centre = item.getWorldPosition(vec());
  wld.blazes.push({ item, x: centre.x, z: centre.z });
  return item;
}
// Each painted entrance sits on the walkable side of the wall. A threshold
// can be slightly proud of its house, e.g. at the two raised forest cabins.
function oakDoor(root, x, y, z, width, height, iron = false) {
  const p = group(root, x, y, z),
    frame = iron ? '#39322d' : '#4a3325';
  const w = width,
    h = height;
  clad(box(p, '#201c19', 0, h * 0.501, 0, w * 1.011, h, 0.099), inlay.beam);
  for (let j = 0; j < 9; j++) {
    const xx = ((j - 4) * w) / 9;
    clad(
      box(
        p,
        iron ? '#38281e' : j % 3 ? '#633f27' : '#4a361e',
        xx,
        0.483 * h,
        0.064,
        w * 0.108,
        h * 0.952,
        0.084
      ),
      inlay.beam
    );
  }
  for (let side of [-1, 1]) {
    clad(box(p, frame, side * w * 0.567, h * 0.504, 0.041, w * 0.141, h * 1.062, 0.269), inlay.beam);
    for (let j = 0; j < 2; j++) {
      const y = h * (j ? 0.786 : 0.243);
      box(p, iron ? '#4f4941' : '#362b21', side * w * 0.26, y, 0.114, w * 0.453, h * 0.051, 0.044);
      for (let k = 0; k < 4; k++)
        rock(p, '#877458', side * w * (0.061 + 0.127 * k), y, 0.146, 0.018, 0.021, 0.014);
    }
  }
  clad(box(p, frame, 0, 1.038 * h, 0.052, w * 1.368, h * 0.126, 0.312), inlay.wood);
  const ring = mesh(
    p,
    geo('ironRing', () => new T.TorusGeometry(0.069, 0.012, 7, 18)),
    '#a17d3a',
    -0.286 * w,
    0.456 * h,
    0.167
  );
  ring.castShadow = false;
  rock(p, '#6b5333', -0.286 * w, 0.456 * h + 0.061, 0.152, 0.037);
  clad(box(p, '#86745d', 0, 0.03, 0.249, w * 1.394, 0.163, 0.648), inlay.sandstone);
}
function dwelling(wld, stage, works, f, x, z, yaw, w = 5, d = 4, stilt = 0) {
  const rural = f === 0,
    main = x === 0,
    side = yaw !== 0;
  const key = rural && main ? 'byre' : !main && x < 0 !== side ? 'cabin' : 'hut';
  const tone = f === 2 ? '#cabcb6' : rural ? '#dedfce' : f === 1 ? '#fbf5eb' : '#fce4c9';
  const root = group(stage, x, 0, z);
  root.rotation.y = yaw;
  const aux = group(works, x, 0, z);
  aux.rotation.y = yaw;
  const H = main ? (rural ? 5.67 : 8.32) : key === 'hut' ? 6.18 : 6.8;
  const W = w * (key === 'hut' ? 1.398 : key === 'cabin' ? 1.138 : 1.01);
  const D = d * (key === 'hut' ? 1.416 : key === 'cabin' ? 1.278 : 1.294);
  const raised = stilt ? 0.692 : 0;
  facade(wld, root, key, 0, raised - (key === 'hut' ? 0.101 : 0.096), 0, W, H, D, 0, tone, 1.19);
  const lip = d * 0.5;
  clad(box(aux, '#6c6154', 0, raised - 0.531, 0, w * 1.022, 1.426, d * 1.026), inlay.sandstone);
  const post = '#4d3a27',
    R = rng(f * 171 + 319 + floor(x * 65));
  if (stilt) {
    for (let j = 0; j < 6; j++)
      clad(box(aux, '#75503b', 0, 0.687 - j * 0.135, lip + 0.141 + j * 0.311, 1.96, 0.146, 0.35), inlay.wood);
    for (const sign of [-1, 1]) {
      const side = group(aux, sign * 0.794, 0, lip);
      clad(rod(side, post, [0, 1.361, 0], [0, 0.716, 1.791], 0.049, 0.062), inlay.wood);
      for (let j = 0; j < 3; j++)
        clad(cyl(side, post, 0, 1.01 - 0.306 * j, j * 0.817, 0.065, 0.059, 0.941), inlay.beam);
    }
  }
  oakDoor(aux, 0, raised, d * 0.544, main ? 1.64 : 1.267, main ? 2.673 : 2.33);
  const awning = group(aux, 0, raised + (main ? 3.104 : 2.714), lip + 0.233);
  clad(box(awning, '#684f38', 0, 0.1, 0.031, 2.56, 0.142, 1.33, 0.246), inlay.wood);
  for (let j = -5; j <= 5; j++)
    clad(
      box(awning, j % 3 ? '#534c43' : '#635c50', j * 0.231, 0.181, 0.076, 0.224, 0.069, 1.395, 0.246),
      inlay.clay
    );
  for (const s of [-1, 1]) {
    clad(rod(awning, post, [s * 1.075, -0.89, -0.419], [s * 1.075, 0.027, 0.455], 0.061, 0.051), inlay.beam);
    if (main && key !== 'byre') {
      const casement = group(aux, s * w * 0.341, 1.871, d * 0.458);
      box(casement, post, 0, 0, 0, 1.338, 1.632, 0.146);
      for (let n = 0; n < 4; n++)
        for (let i = 0; i < 2; i++)
          box(casement, '#ffba50', (i - 0.5) * 0.512, (n - 1.5) * 0.34, 0.084, 0.467, 0.284, 0.056);
      for (let l = -1; l <= 1; l += 2)
        clad(box(casement, post, 0, 0.819 * l, 0, 1.49, 0.094, 0.28), inlay.wood);
    }
    if (!side && abs(x) > 6)
      facade(wld, root, 'keg', s * w * 0.352, 0, d * 0.54, 0.629, 0.874, 0.647, R() * TAU, '#dfcfb4', 0.51);
  }
  if (!side && !main)
    facade(wld, root, 'crate', -w * 0.312, 0.04, d * 0.66, 0.819, 0.537, 0.698, 0.192, '#dfcead', 0.483);
  if (main) {
    for (const s of [-1, 1]) {
      banner(aux, f, s * 2.324, 4.61, d * 0.534, 1.09, 1.96);
      if (rural) clad(cyl(aux, '#543728', s * 2.324, 2.321, d * 0.503, 0.079, 0.124, 4.737, 9), inlay.beam);
      clad(
        rod(aux, post, [s * 2.324, 4.599, d * 0.536], [s * 2.324, 4.611, d * 0.296], 0.051, 0.094),
        inlay.wood
      );
    }
  }
}
function citadel(wld, stage, works, f) {
  const pale = f === 1;
  const stone = pale ? '#918a78' : '#514b4a',
    rim = pale ? '#555b64' : '#242125',
    trim = pale ? '#a18c62' : '#80674d';
  const p = group(works);
  if (pale) {
    facade(wld, stage, 'fort', 0, -0.341, -9.191, 18.1, 22.46, 17.73, 0, '#f0e6cf', 2.41);
    facade(wld, stage, 'tower', 0, 9.2, -11.129, 6.157, 18.3, 6.631, 0, '#d9cfb6', 1.61);
  } else {
    facade(wld, stage, 'spire', 0, -11.6, -16.52, 28.595, 46.415, 24.199, 0, '#f8f3e8', 2.381);
    facade(wld, stage, 'fort', 0, -1.4, -8.76, 17.718, 15.9, 14.73, 0, '#9b9090', 1.881);
  }
  // Outer walls stop at the real collision line. Twin outworks and a
  // masonry lintel frame the entry, and the keep rises behind the parapet.
  for (const s of [-1, 1]) {
    const q = group(p, 7.276 * s, 0, -2.721);
    clad(box(q, stone, 0, 3.02, 0, 11.531, 6.91, 5.031), inlay.sandstone);
    for (let j = 0; j < 3; j++)
      clad(
        box(q, j === 0 ? rim : trim, 0, [0.48, 5.914, 6.33][j], 0, 11.731, j === 0 ? 0.581 : 0.211, 5.23),
        inlay.sandstone
      );
    for (let i = 0; i < 9; i++) {
      const x = (i - 4) * 1.289;
      clad(box(q, stone, x, 6.952, 1.816, 0.816, 0.996, 1.007), inlay.sandstone);
      if (i % 2 === 1) box(q, '#171819', x, 4.426, 2.491, 0.185, 1.028, 0.114);
    }
    for (const j of [0, 1]) {
      const x = s * (j ? 10.726 : 3.639),
        h = j ? 13.14 : 10.633;
      facade(
        wld,
        stage,
        'tower',
        x,
        -0.31,
        -2.936,
        5.153,
        h,
        5.633,
        j ? s * 0.119 : 0,
        pale ? '#d5cfc1' : '#867d76',
        1.417
      );
      const top = group(p, x, h - 0.669, -2.936);
      if (j || !pale)
        clad(cyl(top, pale ? '#454658' : '#35292d', 0, 2.167, 0, 0.063, 3.61, 4.76, 8), inlay.clay);
      banner(p, f, x, j ? 8.787 : 7.06, 0.13, j ? 1.328 : 1.614, j ? 4.731 : 3.568);
    }
    if (!pale) {
      const cliff = facade(
        wld,
        stage,
        'cliff',
        17.128 * s,
        -2.26,
        -11.63,
        18.082,
        13.819,
        11.91,
        s * 1.62,
        '#695f59',
        1.34
      );
      cliff.rotation.z = -0.026 * s;
      clad(box(p, '#554b3f', s * 17.226, 2.12, -11.371, 10.879, 7.811, 12.71), inlay.sandstone);
      facade(wld, stage, 'ruin', 17.2 * s, 5.198, -11.83, 10.452, 11.35, 11.73, s * 0.328, '#7d7167', 1.72);
    }
  }
  const arch = group(p);
  clad(box(arch, stone, 0, 6.501, -2.144, 5.56, 5.251, 4.387), inlay.sandstone);
  for (let i = 0; i < 5; i++)
    clad(box(arch, stone, (i - 2) * 1.174, 9.452, -0.276, 0.76, 0.776, 1.1), inlay.sandstone);
  clad(box(arch, stone, 0, 2.01, -0.91, 3.77, 4.114, 1.792), inlay.sandstone);
  oakDoor(arch, 0, 0, 0.111, 2.641, 3.753, true);
  const spiral = group(arch, 0, 3.51, 0.017);
  for (let j = 0; j <= 14; j++) {
    const a = (PI * j) / 14;
    clad(
      box(spiral, stone, 1.76 * cos(a), 1.761 * sin(a), 0.126, 0.526, 0.41, 0.608, 0, 0, a),
      inlay.sandstone
    );
  }
  for (const y of [5.617, 8.748]) clad(box(arch, trim, 0, y, -0.361, 5.86, 0.249, 1.174), inlay.sandstone);
  banner(arch, f, 0, 8.46, 0.416, 1.652, 2.43);
  portico(wld, stage, works, f);
}

// Dungeon thresholds sit in the rock face. Decorative stones are recessed
// behind the navigable arch. The original entry trigger remains at the steps.
function buriedGate(wld, p, t, j) {
  const frame = group(p),
    r = rng(543 + j * 340);
  const face = j === 2 ? '#63564c' : j === 1 ? '#797454' : '#75726a';
  const tone = j === 0 ? '#afa696' : j === 1 ? '#b7b4a1' : '#9f8e85';
  facade(wld, p, 'portal', 0, -0.241, -0.192, 6.412, 5.882, 2.414, 0, tone, 1.243);
  // Split backing: exposed seams catch the water spray beside the west gate.
  for (const s of [-1, 1]) {
    facade(
      wld,
      p,
      'granite',
      s * 3.171,
      -1.44,
      -1.722,
      3.421,
      5.728 + r() * 1.289,
      3.317,
      0.169 * s,
      tone,
      1.356
    );
    for (let k = 0; k < 7; k++) {
      const a = (PI * (k + 0.312)) / 15.1,
        u = 3.81 * cos(a);
      const size = 1.16 + 0.931 * r();
      const y = 3.286 * sin(a) + 1.374;
      facade(
        wld,
        p,
        k % 2 ? 'ledge' : 'scree',
        s * u,
        y,
        -1.7,
        size * 1.51,
        size * 1.351,
        2.421,
        r() * TAU,
        tone,
        0.843
      );
    }
    facade(wld, p, 'moss', s * 2.981, -0.662, 0.381, 1.363, 1.493, 1.469, r() * PI, tone, 0.863);
    if (j !== 2)
      facade(wld, p, 'stump', s * 3.573, -0.26, 0.917, 1.212, 0.921, 1.269, r() * PI, '#e9e0b9', 0.747);
    const bracket = group(frame, s * 1.482, 1.731, 0.563);
    clad(rod(bracket, '#312c2b', [0, -0.444, -0.172], [0, 0.064, 0.214], 0.061, 0.038), inlay.beam);
    cyl(bracket, '#3d342f', 0, 0.087, 0.216, 0.188, 0.087, 0.211, 11);
    for (let j = 0; j < 7; j++)
      rod(
        bracket,
        '#55483e',
        [0.138 * sin(j * 0.9), 0.056, 0.217 + 0.138 * cos(j * 0.9)],
        [0.189 * sin(j * 0.9), 0.273, 0.217 + 0.189 * cos(j * 0.9)],
        0.019
      );
    beacon(wld, p, s * 1.482, 1.889, 0.788, 0.941);
  }
  for (let k = 0; k < 5; k++) {
    const y = -0.17 - k * 0.033;
    clad(
      box(frame, face, 0, y, 0.29 + k * 0.393, 3.642, 0.259, 0.471, 0, 0.017 * sin(k * 9)),
      inlay.sandstone
    );
  }
  for (let i = 0; i < 3; i++) {
    const u = (i - 1) * 0.281;
    const stone = box(frame, face, u, 3.688 - 0.073 * abs(i - 1), 0.542, 0.193, 0.202, 0.153, 0, 0, PI / 4);
    clad(stone, inlay.sandstone);
    const dot = mesh(
      p,
      geo('vestige', () => new T.OctahedronGeometry(0.083)),
      radiant(t.gem, 0.61),
      u,
      3.698 - 0.073 * abs(i - 1),
      0.639
    );
    dot.scale.y = 1.37;
  }
  bakeCraft(frame, 'vault');
}
