'use strict';
// Tapestries are true cloth geometry. The collision and baking passes
// keep them separate so the weave and the hanging edge can move in wind.
const panels = [],
  standards = [];
async function textiles() {
  const tex = await surfaceImage(window.faceLoom);
  delete window.faceLoom;
  const M = tex.image.width / 2;
  for (let f = 0; f < 4; f++) {
    const c = canvas(624, 624),
      ctx = c.getContext('2d');
    ctx.drawImage(tex.image, (f % 2) * M + 2, floor(f / 2) * M + 1, M - 4, M - 3, 0, 0, 624, 624);
    const map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    panels.push(map);
    const mat = new T.MeshStandardMaterial({ map, roughness: 0.841, side: T.DoubleSide });
    mat.onBeforeCompile = (s) => {
      s.uniforms.t = climate.time;
      s.uniforms.wind = climate.wind;
      s.vertexShader =
        'uniform float t,wind;varying vec2 fibres;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          `
         #include <begin_vertex>
         fibres=uv;
         float loose=(1.-uv.y)*(1.-uv.y);
         float a=modelMatrix[3].x*.48+modelMatrix[3].z*.53;
         float swell=sin(t*2.181+a+6.31*uv.y+uv.x*4.62);
         transformed.z+=loose*(.067+wind*.146)*(.79+swell);
         transformed.x+=loose*wind*(.143+.064*sin(t*2.31+a+4.72*uv.y));
       `
        );
      s.fragmentShader =
        'varying vec2 fibres;\n' +
        s.fragmentShader
          .replace(
            '#include <color_fragment>',
            `
          #include <color_fragment>
          float metal=smoothstep(.072,.469,diffuseColor.r);
          diffuseColor.rgb*=.75+.33*metal;
          diffuseColor.rgb+=vec3(.003,.002,.001);
        `
          )
          .replace(
            '#include <metalnessmap_fragment>',
            `
          #include <metalnessmap_fragment>
          metalnessFactor=metal*.228;
        `
          )
          .replace(
            '#include <normal_fragment_maps>',
            `
          #include <normal_fragment_maps>
          normal=normalize(normal+vec3(.137*cos(fibres.x*23.5+fibres.y*4.94),.061*sin(13.*fibres.y),.0));
        `
          );
    };
    standards.push(mat);
  }
}
function banner(g, f, x, y, z, w, h) {
  const holder = group(g, x, y, z);
  const size = max(0.025, w * 0.029);
  clad(rod(holder, '#714d2c', [-0.614 * w, 0, 0], [0.614 * w, 0, 0], size, size, 9), inlay.wood);
  for (let side of [-1, 1]) {
    rock(holder, '#9d7846', 0.618 * w * side, 0, 0, size * 1.59, size * 1.48, size * 1.48, 1);
    for (let i = 0; i < 3; i++)
      cyl(
        holder,
        '#997141',
        side * (0.468 - i * 0.179) * w,
        -0.033,
        0,
        size * 0.57,
        size * 0.74,
        size * 4.97,
        8
      );
  }
  const geo = new T.PlaneGeometry(w, h, 20, 18),
    pt = geo.attributes.position,
    uv = geo.attributes.uv;
  const r = rng((f + 13) * 227 + floor((x + z) * 13));
  for (let i = 0; i < pt.count; i++) {
    const a = uv.getX(i),
      b = uv.getY(i),
      t = 1 - b;
    const cut = t ** 6 * (abs(a - 0.5) * 0.33 + 0.042 * r() + 0.017 * cos(a * 41.82));
    const fold =
      sin(17.47 * a + 1.113 * b) * 0.035 + 0.029 * sin(36 * a - t * 1.71) + 0.032 * sin(a * 8 + t * 2.71);
    pt.setXYZ(i, (a - 0.5) * w, -h * (t - cut), 0.066 + (fold + 0.053 * t) * w);
  }
  geo.computeVertexNormals();
  const cloth = new T.Mesh(geo, standards[f]);
  cloth.receiveShadow = true;
  cloth.castShadow = false;
  holder.userData.hanging = cloth;
}
const fabricRolls = new Map();
function runnerAtlas(f, times) {
  const id = f + '-' + times;
  if (fabricRolls.has(id)) return fabricRolls.get(id);
  const row = canvas(512, 512 * times),
    g = row.getContext('2d'),
    src = panels[f].image;
  g.fillStyle = ['#213626', '#24283d', '#491c15', '#452d19'][f];
  g.fillRect(0, 0, row.width, row.height);
  for (let j = 0; j < times; j++) {
    g.save();
    g.translate(0, 512 * j);
    const half = times % 2 === 1 && j === floor(times / 2);
    if (half || times === 1 || j % 2 === 1 || times === 2) {
      if (j % 2 === 1) {
        g.translate(512, 512);
        g.rotate(PI);
      }
      g.drawImage(src, 0, 0, 512, 512);
    } else {
      g.drawImage(src, 0, 0, 62, 624, 0, 0, 63, 512);
      g.drawImage(src, 557, 0, 67, 624, 449, 0, 63, 512);
      g.translate(256, 256);
      g.rotate(PI * 0.25);
      g.drawImage(src, 0, 0, 289, 282, -143, -142, 286, 284);
      for (let j = 0; j < 4; j++) {
        g.strokeStyle = '#b68f52';
        g.lineWidth = 3;
        g.strokeRect(-149, -149, 298, 298);
        g.drawImage(src, 0, 0, 283, 274, 0, 0, 143, 142);
        g.rotate(PI * 0.5);
      }
    }
    g.restore();
  }
  const map = new T.CanvasTexture(row);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 6;
  const carpet = new T.MeshStandardMaterial({ map, roughness: 0.918, color: '#bba68f', side: T.DoubleSide });
  fabricRolls.set(id, carpet);
  return carpet;
}
function carpet(p, x, y, z, w, d, f) {
  const parent = group(p, x, y + 0.034, z);
  clad(box(parent, '#372316', 0, 0, 0, w + 0.023, 0.044, d + 0.015), inlay.weave);
  const pattern = runnerAtlas(f, max(1, Math.round(d / w)));
  const woven = new T.Mesh(new T.PlaneGeometry(w, d), pattern);
  woven.position.y = 0.027;
  woven.rotation.x = -PI / 2;
  woven.receiveShadow = true;
  parent.userData.hanging = woven;
  for (let k = 0; k < 54; k++)
    for (const s of [-1, 1]) {
      const knot = cos(k * 3.182) * 0.041;
      const u = w * (k / 54 - 0.49);
      rod(
        parent,
        '#987446',
        [u, 0.019, d * 0.499 * s],
        [u + 0.009, 0.003, (d * 0.5 + 0.092 + knot) * s],
        0.012,
        0.008,
        4
      );
    }
}
