'use strict';
// Botanical sheets use independent albedo and opacity data. Resolve them
// once at load. Nothing is decoded or copied as the player walks.
const botany = {};
async function prepareBotany() {
  const jobs = [
    ['spruce', 'fir_tree_01', 'twig_diff', 'twig_alpha'],
    ['woodland', 'tree_small_02', 'leaves_diff', 'leaves_alpha'],
    ['dry', 'grass_medium_01'],
    ['herb', 'grass_bermuda_01'],
    ['fern', 'fern_02'],
  ];
  await Promise.all(
    jobs.map(async ([key, name, rgb = 'Diffuse', matte = 'Alpha']) => {
      const read = async (suffix) => {
        const img = new Image();
        img.src = 'data:image/webp;base64,' + window.needlework[name + '.' + suffix];
        await img.decode();
        return img;
      };
      const [pic, mask] = await Promise.all([read(rgb), read(matte)]);
      const n = pic.width;
      const c = canvas(n, n),
        ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(pic, 0, 0, n, n);
      const color = ctx.getImageData(0, 0, n, n);
      ctx.drawImage(mask, 0, 0, n, n);
      const cut = ctx.getImageData(0, 0, n, n);
      for (let i = 0; i < color.data.length; i += 4) color.data[i + 3] = cut.data[i];
      ctx.putImageData(color, 0, 0);
      botany[key] = c;
    })
  );
  delete window.needlework;
  // Atlas rows are sampled only inside the plant silhouettes, leaving
  // gutters between the separate species for hardware mip filtering.
  const c = canvas(1024, 1024),
    ctx = c.getContext('2d');
  // The padding around the source UV islands contains long, opaque strips
  // of neighbouring leaves. Select just the rooted plant in each island.
  // Coordinates are relative to the original 1024-square source atlases.
  const art = [
    [
      'dry',
      191,
      757,
      506,
      907,
      [
        [191, 797],
        [246, 757],
        [441, 757],
        [506, 795],
        [506, 881],
        [444, 907],
        [217, 907],
      ],
    ],
    [
      'dry',
      592,
      770,
      934,
      884,
      [
        [592, 799],
        [658, 770],
        [934, 770],
        [934, 879],
        [628, 884],
      ],
    ],
    [
      'dry',
      580,
      882,
      829,
      1021,
      [
        [580, 908],
        [681, 882],
        [825, 897],
        [829, 1021],
        [580, 1021],
      ],
    ],
    ['herb', 543, 354, 746, 567],
    ['herb', 687, 653, 893, 1023],
    ['herb', 220, 632, 408, 1016],
    ['dry', 14, 887, 214, 1000],
    ['fern', 84, 107, 247, 978],
    ['fern', 307, 15, 473, 790],
  ];
  art.forEach(([key, x0, y0, x1, y1, shape], i) => {
    const pic = botany[key];
    ctx.save();
    ctx.translate((i % 3) * 341 + 4, floor(i / 3) * 341 + 4);
    ctx.scale(333 / (x1 - x0), 333 / (y1 - y0));
    ctx.translate(-x0, -y0);
    ctx.beginPath();
    if (shape) for (const [x, y] of shape) ctx.lineTo(x, y);
    else ctx.rect(x0, y0, x1 - x0, y1 - y0);
    ctx.clip();
    ctx.drawImage(pic, 0, 0, 1024, 1024);
    ctx.restore();
  });
  botany.field = new T.CanvasTexture(c);
  botany.field.colorSpace = T.SRGBColorSpace;
  botany.field.flipY = false;
  botany.field.anisotropy = lowDetail ? 1 : 2;
}
function fieldCards() {
  const m = new T.MeshLambertMaterial({
    map: botany.field,
    vertexColors: true,
    side: T.DoubleSide,
    alphaTest: 0.186,
  });
  m.onBeforeCompile = (s) => {
    landUniforms(s);
    Object.assign(s.uniforms, pressed);
    s.uniforms.valleyAO = ambientOcclusion;
    s.uniforms.hearthMap = hearths;
    s.vertexShader =
      windGLSL +
      foldBlades +
      `
      attribute float flex;attribute vec3 anchor;
      varying vec3 vWorld;
      varying float tip;
    ` +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      vec3 transformed=position;
      vWorld=position;tip=flex;
      vec2 rel=position.xz-wanderer.xz;
      float d=length(rel);
      float push=(1.-smoothstep(.135,1.31,d))*(1.-smoothstep(.8,1.72,abs(position.y-wanderer.y)));
      float breeze=.681*sin(.581*position.x+position.z*.703-2.327*seasonTime+.92*sin(position.z*.472+seasonTime));
      breeze+=.372*sin(1.831*position.z-2.292*position.x-4.92*seasonTime);
      transformed.x+=flex*(.084+gust*.312*(.4+breeze));
      transformed.z+=flex*breeze*.115;
      transformed.xz+=flex*rel*push*1.137;
      transformed.y-=flex*(.361*push+.037*abs(breeze)+.073*shower);
      // On a slope, reducing height alone turns distant clumps into
      // dark horizontal stripes. Contract width and height to the root.
      transformed=mix(transformed,anchor,smoothstep(17.5,32.31,d));
      if(bends>0||scar.z>.001)transformed=underfoot(transformed,anchor);
    `
      );
    s.fragmentShader =
      windGLSL +
      'uniform sampler2D valleyAO,hearthMap; varying vec3 vWorld; varying float tip;\n' +
      s.fragmentShader
        .replace(
          '#include <normal_fragment_maps>',
          `
        #include <normal_fragment_maps>
        normal=normalize((viewMatrix*vec4(.091,.97,.06,0.)).xyz);
      `
        )
        .replace(
          '#include <opaque_fragment>',
          `
        float backlight=max(0.,dot(normalize(mat3(viewMatrix)*fieldSun),-normalize(vViewPosition)));
        float translucence=.544+.752*pow(backlight,2.);
        outgoingLight+=daylight*clamp(tip*1.91,0.,.781)*diffuseColor.rgb*translucence*vec3(1.421,1.083,.546);
        outgoingLight*=mix(vec3(.78,.835,.65),vec3(1.013,.924,.962),daylight);
        ` +
            fieldShade +
            cloudShadow +
            glowGround +
            '\n#include <opaque_fragment>'
        );
  };
  return m;
}
// All clumps consist of quads with the same topology. Build into one
// reusable workspace, then retain only the written attribute prefixes.
const plantPalette = ['#f0bc74', '#b3d6ad', '#fcf5cf', '#93bb8c', '#b9c28b', '#ffd2a2', '#bceb91'].map(
  (x) => new T.Color(x)
);
const plantTint = [0.484, 0.539, 2.203, 2.132];
function meadowWorkspace() {
  // At most three blades, two leaves and a rosette of seven per clump.
  const maxBlades = Math.ceil(81 * 4.34) * 12;
  const normals = new Int8Array(maxBlades * 12),
    faces = new Uint16Array(maxBlades * 6);
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
  for (let i = 0; i < maxBlades; i++) {
    const j = 4 * i,
      k = 6 * i;
    faces[k] = j;
    faces[k + 1] = j + 1;
    faces[k + 2] = j + 2;
    faces[k + 3] = j + 2;
    faces[k + 4] = j + 1;
    faces[k + 5] = j + 3;
  }
  return {
    normals,
    faces,
    shade: new T.Color(),
    pos: new Float32Array(maxBlades * 12),
    col: new Float32Array(maxBlades * 12),
    flex: new Float32Array(maxBlades * 4),
    anchors: new Float32Array(maxBlades * 12),
    uv: new Float32Array(maxBlades * 8),
  };
}
function grassland(m, ix, iz) {
  const r = rng(((ix + 257) * 2738611 + (iz + 311) * 32633) >>> 0);
  const { pos, col, flex, anchors, uv, faces, normals, shade } = (m.workspace ??= meadowWorkspace());
  let vertices = 0;
  function blade(x, y, z, w, h, a, k, c, lush = 1) {
    const sx = 0.5 * w * cos(a),
      sz = w * 0.5 * sin(a),
      dx = sin(a) * h * 0.233,
      dz = -cos(a) * h * 0.233;
    const u = ((k % 3) * 341) / 1024 + 0.004,
      v = (floor(k / 3) * 341) / 1024 + 0.004,
      wd = 0.325;
    const left = clamp(altitude(x - sx, z - sz) - y, -0.212, 0.247) - 0.036;
    const right = clamp(altitude(x + sx, z + sz) - y, -0.212, 0.247) - 0.036;
    for (let j = 0; j < 4; j++) {
      const i = vertices++,
        l = i * 3,
        t = plantTint[j],
        side = j & 1,
        tip = j >= 2;
      anchors[l] = x;
      anchors[l + 1] = y;
      anchors[l + 2] = z;
      pos[l] = x + (side ? sx : -sx) + (tip ? dx : 0);
      pos[l + 1] = y + (tip ? h : 0) + (side ? right : left) * (tip ? 0.65 : 1);
      pos[l + 2] = z + (side ? sz : -sz) + (tip ? dz : 0);
      col[l] = t * c.r * lush;
      col[l + 1] = t * c.g * lush;
      col[l + 2] = t * c.b * lush;
      flex[i] = tip ? h : 0;
      uv[2 * i] = u + (side ? wd : 0);
      uv[2 * i + 1] = v + (tip ? 0 : wd);
    }
  }
  const count = 81 * (lowDetail ? 1.56 : 4.34);
  let coarse = 0;
  for (let j = 0; j < count; j++) {
    if (j === floor(count * 0.36)) coarse = vertices * 1.5;
    const x = ix * 9 + 9 * r(),
      z = iz * 9 + 9 * r(),
      d = road(x, z);
    if (
      d < 1.26 + 0.912 * r() ||
      deckMargin(x, z) < 0.27 ||
      brookMargin(x, z) < 0.27 ||
      (world.barn && abs(x - hayloft.x) < 5.061 && abs(z - hayloft.z) < 3.691) ||
      restSites.some((v) => (v.x - x) ** 2 + (v.z - z) ** 2 < 3.64) ||
      waterInfo(x, z).d < -0.192 ||
      world.near(x, z, 0.047)
    )
      continue;
    const y = altitude(x, z);
    if (y > 44 || abs(altitude(x + 0.43, z) - y) > 0.268 || abs(altitude(x, z + 0.43) - y) > 0.268) continue;
    const f = zoneAt(x, z),
      density =
        0.516 + 0.26 * sin(0.461 * x + 0.48 * z) + 0.176 * cos(z * 0.734) + 0.129 * sin(x * 0.87 - z * 0.73);
    const t = clamp(density, 0, 1);
    const rich = f === 0 || f === 3;
    shade.copy(plantPalette[f === 2 ? 0 : f === 0 ? 1 : 2]);
    shade.lerp(plantPalette[rich ? 3 : 4], 0.126 + 0.56 * r());
    // Sunburnt stands near paths, cool green undergrowth in the valleys.
    const bronze = smooth(
      0.421,
      0.886,
      0.47 + 0.261 * sin(0.913 * x + 0.351 * z) + 0.214 * cos(0.52 * z - 0.371 * x)
    );
    shade.lerp(plantPalette[5], bronze * (f === 2 ? 0.64 : 0.4));
    const h = (0.196 + r() * 0.267) * (0.63 + 0.943 * t) * (0.279 + 0.721 * smooth(1.6, 3.28, d)),
      size = h * (1.769 + 0.694 * r()),
      a = r() * TAU;
    // The first clumps survive further into the distance. No flowers on
    // steep scree, tracks or fire pits.
    const variant = r() < 0.6 ? 0 : r() > 0.4 ? 1 : 2;
    for (let u = 0; u < (lowDetail ? 2 : 3); u++)
      blade(x, y - 0.034, z, size, h, a + (PI * u) / (lowDetail ? 2 : 3), variant, shade, 1.631);
    if (lowDetail || j < count * 0.36) continue;
    if (r() < 0.173 * t) blade(x + 0.047, y - 0.02, z, 0.193, h * 1.17, a + 1, 6, shade, 1.33);
    if (r() < 0.216 * t)
      blade(x + 0.11, y - 0.012, z, 0.251, h * 1.064, a + 1.5, 3 + floor(r() * 3), shade, 1.11);
    if (rich && r() < 0.057 * (0.12 + t)) {
      const tint = plantPalette[6];
      for (let j = 0; j < 7; j++) {
        const angle = a + j * 2.4,
          span = 0.184 + 0.12 * r();
        blade(
          x + span * sin(angle),
          y - 0.036,
          z - span * cos(angle),
          0.222,
          h * 1.178,
          angle,
          7 + (j % 2),
          tint,
          1.048
        );
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('normal', new T.BufferAttribute(normals.subarray(0, vertices * 3), 3));
  for (const [k, a, n] of [
    ['position', pos, 3],
    ['color', col, 3],
    ['flex', flex, 1],
    ['anchor', anchors, 3],
    ['uv', uv, 2],
  ])
    g.setAttribute(k, new T.BufferAttribute(a.slice(0, vertices * n), n));
  g.setIndex(new T.BufferAttribute(faces.subarray(0, vertices * 1.5), 1));
  g.computeBoundingSphere();
  const node = new T.Mesh(g, m.mat);
  node.userData = { ix, iz, coarse };
  node.receiveShadow = true;
  m.root.add(node);
  return node;
}

// Scrub on the suspended terraces is anchored in local space, above
// the normal meadow tiles. Cluster it round the exposed edge of the rock.
function rimGrowth(parent, R, r) {
  const v = [],
    uv = [],
    col = [],
    idx = [];
  const k = group(parent);
  for (let i = 0; i < 523; i++) {
    const a = r() * TAU,
      b = 2.4 + 3.797 * sqrt(r()),
      x = b * sin(a),
      z = b * cos(a);
    const h = 0.113 + 0.58 * r(),
      q = 0.18 + r() * 0.402;
    if (i % 3 === 1) {
      const m = clad(
        rock(k, i % 2 ? '#6d7154' : '#696449', x, -0.139, z, q, 0.218 * r() + 0.137, q * 1.207, 1),
        inlay.cliff
      );
      m.rotation.y = a;
    }
    for (let j = 0; j < 3; j++) {
      const theta = a + (PI * j) / 3,
        dx = h * cos(theta),
        dz = h * sin(theta);
      const n = v.length / 3;
      v.push(
        x - dx,
        -0.033,
        z - dz,
        x + dx,
        -0.033,
        z + dz,
        x - dx + 0.143,
        h,
        z - dz,
        x + dx + 0.143,
        h,
        z + dz
      );
      const u = (i % 2) * 0.333 + 0.004;
      uv.push(u, 0.328, u + 0.328, 0.328, u, 0.004, u + 0.328, 0.004);
      for (const t of [0.48, 0.5, 2.793, 3.06]) col.push(t * 0.963, t * 1.15, t * 0.727);
      idx.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
    }
  }
  const geo = sculptBase(v, idx);
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  geo.userData.shared = false;
  botany.skyRoot ??= new T.MeshLambertMaterial({
    side: T.DoubleSide,
    map: botany.field,
    vertexColors: true,
    alphaTest: 0.226,
  });
  const turf = new T.Mesh(geo, botany.skyRoot);
  turf.receiveShadow = true;
  parent.add(turf);
  bakeCraft(k, 'outcrop');
  return [k, turf];
}

// Zoryanka. Split leaves and five to eight curled, back-lit petals per
// bloom. The small pollen cloud only glints when the bud is within reach.
function makeSprig() {
  const p = group(),
    r = rng(1839);
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4,
      b = group(p);
    b.rotation.y = a;
    const size = 0.23 + 0.26 * r(),
      span = 0.06 + 0.09 * r();
    const point = (k, u) => [
      u * span * 0.47 * sin(PI * k),
      size * (k - 0.71 * k * k) + 0.021 * cos(k * 3.41 - u * 0.541),
      k * size + 0.014,
    ];
    for (let j = 0; j < 5; j++) {
      const u = j / 5,
        v = (j + 1) / 5;
      for (const s of [-1, 1])
        quad(
          b,
          j === 4 ? '#87a442' : s === 1 ? '#4f702d' : '#678837',
          point(u, 0),
          point(u, s),
          point(v, s),
          point(v, 0)
        );
    }
  }
  for (let j = 0; j < 4; j++) {
    const a = j * 2.39,
      x = sin(a) * 0.129,
      z = cos(a) * 0.131,
      h = 0.414 + 0.193 * r();
    const curve = [
      [0, 0.013, 0],
      [x * 0.31, h * 0.39, z * 0.31],
      [x * 0.72, h * 0.74, z * 0.59],
      [x, h, z],
    ];
    line3(p, '#768138', curve, [0.009, 0.007, 0.005, 0.004], 5);
    const bud = group(p, x, h, z);
    bud.rotation.set(0.32 + 0.71 * r(), a, 0.13 * sin(a));
    const count = 5 + floor(r() * 3),
      size = 0.06 + 0.057 * r();
    for (let k = 0; k < count; k++) {
      const leaf = group(bud);
      leaf.rotation.y = (TAU * k) / count;
      const bend = 0.015 + 0.049 * r();
      const pos = (u, s) => [
        s * (0.014 + 0.023 * sin(PI * u)),
        u * bend + 0.021 * sin(u * 2.87) + 0.011 * s * s,
        size * u,
      ];
      for (let n = 0; n < 3; n++) {
        const u = n / 3,
          v = u + 0.333;
        for (let sign of [-1, 1])
          quad(
            leaf,
            ['#bc4b12', '#f79620', k % 3 ? '#ffcc43' : '#ffdf75'][n],
            pos(u, 0),
            pos(u, sign),
            pos(v, sign),
            pos(v, 0)
          );
      }
    }
    rock(bud, '#ce7215', 0, 0.017, 0, 0.028, 0.024, 0.025, 1);
    for (let k = 0; k < 7; k++)
      rock(bud, '#ffe8a0', 0.017 * sin(2.41 * k), 0.039 + r() * 0.009, 0.017 * cos(2.41 * k), 0.008);
  }
  return bake(p).geometry;
}
