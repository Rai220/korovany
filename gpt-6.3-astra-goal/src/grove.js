'use strict';
// Each species shares a trunk, a crown of living branches, and a cached
// projection of that exact geometry for the far forest.
const orchard = [
  { base: '#82a85b', tip: '#d1ea83', height: 8.6, width: 3.95 },
  { base: '#466655', tip: '#95b484', height: 12.9, width: 2.73, fir: true },
  { base: '#a84b19', tip: '#ffbd45', height: 9.28, width: 3.55 },
  { base: '#73814e', tip: '#d0c76e', height: 7.92, width: 3.71 },
  { base: '#3e6144', tip: '#91a354', height: 10.12, width: 3.24, fir: true },
];
// Splay photographed individual needles and leaves over forked twigs.
// Preserve veins and highlights across changes of palette.
function leafyBrush(fir, winter) {
  const src = fir ? botany.spruce : botany.woodland,
    r = rng(fir ? 8590 : 31741);
  const c = canvas(768, 768),
    ctx = c.getContext('2d', { willReadFrequently: true });
  // One source atlas contains UV padding islands. Isolate single broad
  // leaves along their midribs so the padding never floats between twigs.
  const leafSet = [
    [288, 170, 436, 300],
    [277, 778, 432, 828],
    [65, 227, 183, 178],
    [721, 413, 868, 393],
  ].map(([x0, y0, x1, y1]) => {
    const img = canvas(124, 208),
      g = img.getContext('2d');
    g.moveTo(62, 207);
    g.bezierCurveTo(48, 177, -53, 97, 62, 2);
    g.bezierCurveTo(159, 86, 93, 171, 62, 207);
    g.clip();
    g.translate(62, 205);
    g.scale(1.45, 1.46);
    g.rotate(Math.atan2(x0 - x1, y0 - y1));
    g.drawImage(src, -x1, -y1, 1024, 1024);
    return img;
  });
  const crops = fir
    ? [
        [0.194, 0.048, 0.229, 0.26],
        [0.658, 0.046, 0.26, 0.314],
        [0.312, 0.403, 0.331, 0.369],
        [0.643, 0.456, 0.307, 0.374],
      ]
    : [];
  const limb = (x, y, angle, H, W, depth) => {
    const step = (t, s = 0) => [
      x + H * t * sin(angle) + W * s * cos(angle),
      y - H * t * cos(angle) + W * s * sin(angle),
    ];
    ctx.strokeStyle = depth ? '#433c23' : '#625338';
    ctx.lineWidth = depth ? 5 : 9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(...step(0.38, 0.058), ...step(0.93));
    ctx.stroke();
    const n = depth ? 6 : fir ? 7 : 10;
    for (let j = 0; j < n; j++) {
      const t = j / (n - 1),
        size = (1.03 - 0.39 * t) * (0.978 + 0.165 * r());
      const w = W * size,
        h = H * (fir ? 0.55 : depth ? 0.436 : 0.486) * size;
      const sign = j % 2 === 0 ? -1 : 1;
      let a = angle + sign * (0.965 - 0.715 * t) * (0.68 + 0.614 * r());
      const [cx, cy] = step(0.056 + 0.765 * t, sign * (depth ? 0.077 : 0.021));
      if (!depth) limb(cx, cy, a, h, w, 1);
      else {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(a);
        ctx.scale(sign, 1);
        if (fir) {
          const [u, v, s, b] = crops[floor(crops.length * r())];
          ctx.drawImage(
            src,
            u * src.width,
            v * src.height,
            s * src.width,
            b * src.height,
            -w * 0.5,
            -h * 0.95,
            w,
            h
          );
        } else {
          ctx.drawImage(leafSet[floor(r() * 4)], -h * 0.265, -h, 0.53 * h, h);
        }
        ctx.restore();
      }
    }
  };
  limb(384, 759, 0, 573, 159, 0);
  if (!fir) limb(398, 707, -0.431, 494, 141, 0);
  if (!fir) limb(368, 699, 0.523, 440, 156, 0);
  const pic = ctx.getImageData(0, 0, 768, 768);
  for (let i = 0; i < pic.data.length; i += 4) {
    const d = pic.data,
      grey = d[i] * 0.225 + d[i + 1] * 0.664 + d[i + 2] * 0.111;
    for (let k = 0; k < 3; k++)
      d[i + k] = Math.min(249, (winter ? grey : mix(grey, d[i + k], 0.213)) * (fir ? 1.99 : 1.75));
  }
  ctx.putImageData(pic, 0, 0);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = lowDetail ? 1 : 2;
  return tex;
}
// Only open a sightline in the fragments between the camera and the
// traveller. Branches above the lens and trunks beside it stay in the draw.
const sightCentre = { value: vec() },
  forestBands = { value: vec(23, 28, 148) };
const foliageVertex = `
 uniform vec3 forestBands;
 varying vec3 inWood;
 varying vec2 forestCoverage;
 void portraitDistance(vec3 point){
   inWood=point;
   vec3 stem=(modelMatrix*instanceMatrix[3]).xyz;
   float d=length(stem.xz-cameraPosition.xz);
   // Trees attached to the four summit gardens have no flat stand-in.
   bool garden=abs(modelMatrix[3].y)>.1;
   float blend=garden?0.:smoothstep(forestBands.x,forestBands.y,d);
   float fade=garden?1.:1.-smoothstep(forestBands.z-17.,forestBands.z,d);
   forestCoverage=vec2(blend,fade);
 }
`;
const foliageFragment = `
 uniform vec3 sightCentre;
 varying vec3 inWood;
 varying vec2 forestCoverage;
 void woodlandMask(){
   float pattern=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
   #ifdef DISTANT_CROWN
     if(pattern>forestCoverage.x*forestCoverage.y)discard;
   #else
     if(pattern<forestCoverage.x)discard;
     vec3 eye=sightCentre-cameraPosition;
     vec3 p=inWood-cameraPosition;
     float d=dot(p,p);
     if(d>64.)return;
     float t=dot(p,eye)/max(.001,dot(eye,eye));
     if(t>1.144)return;
     vec3 rel=p-clamp(t,.0,1.)*eye;
     rel.y*=.674;
     float u=clamp(t,0.,1.);
     float core=mix(.194,.561,u);
     float edge=core+.317;
     float kept=smoothstep(core*core,edge*edge,dot(rel,rel));
     kept=mix(kept,1.,smoothstep(.934,1.144,t));
     float near=smoothstep(.009,.488,d);
     if(min(near,kept)<pattern)discard;
   #endif
 }
`;
function woodlandMaterial(s) {
  s.uniforms.forestBands = forestBands;
  s.uniforms.sightCentre = sightCentre;
  s.vertexShader =
    foliageVertex +
    s.vertexShader.replace(
      '#include <project_vertex>',
      'portraitDistance((modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz);\n#include <project_vertex>'
    );
  s.fragmentShader =
    foliageFragment +
    s.fragmentShader.replace(
      '#include <alphatest_fragment>',
      '#include <alphatest_fragment>\n woodlandMask();'
    );
}
let woodedStem;
function barkShader() {
  if (!woodedStem) {
    woodedStem = craftMat.clone();
    woodedStem.userData.trunk = true;
    woodedStem.onBeforeCompile = (shader) => {
      craftMat.onBeforeCompile(shader);
      woodlandMaterial(shader);
    };
  }
  return woodedStem;
}

function canopyMat(texture, far = false) {
  const m = new T.MeshLambertMaterial({
    map: texture,
    vertexColors: !far,
    side: T.DoubleSide,
    alphaTest: far ? 0.277 : 0.232,
  });
  m.defines = far ? { DISTANT_CROWN: 1 } : {};
  m.userData.canopy = true;
  m.userData.card = far;
  m.onBeforeCompile = (s) => {
    landUniforms(s);
    s.vertexShader =
      windGLSL +
      'varying vec3 vWorld, vBranch;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
     #include <begin_vertex>
     vWorld=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
     vBranch=mat3(instanceMatrix)*normal;
     #ifdef DISTANT_CROWN
       // The projected crown faces the camera. Its normal spans an
       // ellipsoid to preserve the sunny and shady sides as light moves.
       vec2 span=vec2((uv.x-.5)*2.07,(uv.y-.545)*2.08);
       vBranch=normalize(mat3(instanceMatrix)*vec3(span,1.));
     #endif
     float surge=sin(.49*vWorld.z+.382*vWorld.x-seasonTime*1.386);
     float quiver=cos(seasonTime*3.76+vWorld.y*4.36+vWorld.z*3.14);
     transformed.x+=gust*(.217*surge+.071*quiver)*smoothstep(1.8,10.,position.y);
     transformed.z+=gust*.064*surge*smoothstep(3.,8.,position.y);
     transformed.y+=gust*.047*quiver*smoothstep(1.5,4.8,position.y);
   `
      );
    s.fragmentShader =
      windGLSL +
      'varying vec3 vWorld, vBranch;\n' +
      s.fragmentShader
        .replace(
          '#include <normal_fragment_maps>',
          `
       #include <normal_fragment_maps>
       #ifdef DISTANT_CROWN
        normal=normalize(mat3(viewMatrix)*normalize(vBranch+vec3(0.,.764,0.)));
       #else
        normal=normalize(mat3(viewMatrix)*normalize(vBranch+vec3(0.,.514,0.)));
       #endif
     `
        )
        .replace(
          '#include <opaque_fragment>',
          `
       float rim=pow(1.-min(1.,abs(dot(normalize(vViewPosition),normal))),2.);
       vec3 sun=normalize(mat3(viewMatrix)*fieldSun);
       float behind=max(0.,dot(sun,-normalize(vViewPosition)));
       float lit=smoothstep(.03,.561,dot(normal,sun));
       float veil=daylight*(1.-.786*shower)*(.13+1.778*pow(behind,3.));
       vec3 glow=diffuseColor.rgb*vec3(1.732,1.117,.59)*veil*(.057+.583*rim+.391*lit);
       vec3 glimpse=texture2D(brush,vec2(vWorld.x*.121+vWorld.z*.082,vWorld.y*.227-vWorld.z*.168)).rgb;
       vec2 hue=texture2D(brush,vWorld.xz/19.+.27).rg;
       outgoingLight*=.199+1.152*glimpse.r+.436*glimpse.b;
       outgoingLight*=vec3(.746+.378*hue.r,.752+.282*hue.g,.962+.42*hue.g);
       outgoingLight+=diffuseColor.rgb*daylight*vec3(.148,.126,.079)*(.4+rim);
       #ifdef DISTANT_CROWN
        // Mips at the outline contain transparent black. Restore their
        // straight colour instead of drawing a dark frame round each leaf.
        float opacity=texture2D(map,vMapUv).a;
        outgoingLight*=min(2.411,1./max(.251,opacity));
        outgoingLight*=.634+smoothstep(.021,.89,vMapUv.y)*.647;
        outgoingLight*=.921+.31*lit;
        #endif
        outgoingLight+=glow;
        #ifdef DISTANT_CROWN
          outgoingLight*=vec3(.932,.976,1.043);
       #endif
       ` +
            cloudShadow +
            '\n#include <opaque_fragment>'
        );
    woodlandMaterial(s);
  };
  return m;
}
function treePortrait(stem, crown, texture, width, height, reuse = null) {
  const scene = new T.Scene(),
    eye = new T.OrthographicCamera(-width / 2, width / 2, height, 0, 0.1, 56);
  eye.position.z = 18;
  const grain = new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    uniforms: { pigments },
    vertexShader: `
      varying vec3 p,ink;
      void main(){
        p=position;
        ink=color*(.354+.481*max(0.,normal.z)+.125*normal.x+.227*normal.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      uniform highp sampler2DArray pigments;
      varying vec3 p,ink;
      void main(){
        vec3 bark=texture(pigments,vec3(p.xy*vec2(1.65,.358),7.)).rgb;
        gl_FragColor=vec4(ink*vec3(.674,.729,.846)*(.543+bark*5.86),1.);
      }`,
  });
  const leaf = new T.MeshBasicMaterial({
    map: texture,
    vertexColors: true,
    side: T.DoubleSide,
    alphaTest: 0.381,
  });
  scene.add(new T.Mesh(stem, grain), new T.Mesh(crown, leaf));
  const target =
    reuse ??
    new T.WebGLRenderTarget(416, 576, {
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
    });
  const bg = renderer.getClearColor(new T.Color()),
    a = renderer.getClearAlpha(),
    restore = renderer.getRenderTarget();
  try {
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x050703, 0);
    renderer.render(scene, eye);
  } finally {
    renderer.setRenderTarget(restore);
    renderer.setClearColor(bg, a);
    grain.dispose();
    leaf.dispose();
  }
  return target;
}
// Unlike source images, generated render targets lose their contents
// on a GL reset. Repaint in place so the direct and HDR materials both
// keep a valid reference. No campaign state is retained by the listener.
let portraitCanvas;
function restoreForestCards() {
  for (const { template } of orchard) {
    if (!template) continue;
    const { stem, geo, leaves, flat, pic } = template;
    treePortrait(stem, geo, leaves.map, flat.parameters.width, flat.parameters.height, pic);
  }
}
// Estimate how much skylight can reach a branch from above and both
// shoulders. Bake it into the five species, including their far silhouettes.
// No shadow maps are allocated per tree or rendered as the player moves.
function overstory(points, colours, width, fir) {
  const N = 48,
    xz = 16 / width;
  const heights = new Float32Array(N * N);
  const shade = new Float32Array(points.length / 3);
  for (const [dx, dz] of [
    [0, 0],
    [0.427, -0.264],
    [-0.479, 0.27],
  ]) {
    heights.fill(-2);
    const u = (x, y) => clamp(Math.round(24 + xz * (x + y)), 0, N - 1);
    for (let i = 0; i < points.length; i += 18) {
      const y = (points[i + 7] + points[i + 10]) * 0.5;
      const x = u((points[i + 6] + points[i + 9]) * 0.5, dx * (y - 5));
      const z = u((points[i + 8] + points[i + 11]) * 0.5, dz * (y - 5));
      const r = fir ? 3 : 4;
      for (let a = max(0, z - r); a <= min(N - 1, z + r); a++)
        for (let b = max(0, x - r); b <= min(N - 1, x + r); b++) {
          const h = y - ((a - z) ** 2 + (b - x) ** 2) * (fir ? 0.099 : 0.053);
          heights[a * N + b] = max(heights[a * N + b], h);
        }
    }
    for (let i = 0; i < points.length; i += 3) {
      const y = points[i + 1],
        x = u(points[i], dx * (y - 5)),
        z = u(points[i + 2], dz * (y - 5));
      const depth = max(0, heights[z * N + x] - y);
      shade[i / 3] += 1 / (3 + depth * (fir ? 1.016 : 1.054));
    }
  }
  for (let i = 0; i < points.length; i += 3) {
    const openness = shade[i / 3];
    colours[i] *= 0.139 + 0.927 * openness;
    colours[i + 1] *= 0.277 + 0.71 * openness;
    colours[i + 2] *= 0.579 + 0.484 * openness;
  }
}
function nurture(kind) {
  const r = rng(6391 + kind * 997),
    info = orchard[kind],
    fir = !!info.fir,
    H = info.height,
    W = info.width;
  const texture = fir
    ? (botany.needles ??= leafyBrush(true))
    : kind === 2
      ? (botany.autumn ??= leafyBrush(false, true))
      : (botany.leaves ??= leafyBrush(false));
  const trunk = group(),
    dark = new T.Color(info.base),
    bright = new T.Color(info.tip);
  const wood = (p, q, r0, r1, n = 5) => rod(trunk, r() < 0.34 ? '#524137' : '#594238', p, q, r0, r1, n);
  const S = fir ? 0.259 : 0.382;
  const sway = (t) => [sin(t * 8.6) * (fir ? 0.056 : 0.246), t * H, cos(t * 6.73) * (fir ? 0.038 : 0.154)];
  const stemT = [-0.067, 0, 0.049, 0.189, 0.342, 0.479, 0.672, 0.811, 0.965];
  // Connected rings follow the same centre line as the branches. One
  // continuous skin eliminates cylinder end-caps cutting across the bark.
  const sides = 14,
    rows = stemT.map((t) => {
      const [x, y, z] = sway(t);
      const radius =
        S * (1 - t) * (1.035 + 0.718 * (1 - smooth(0, 0.094, t)) - 0.159 * smooth(0.086, 0.487, t));
      return Array.from({ length: sides }, (_, i) => {
        const a = (i * TAU) / sides;
        const grow =
          radius *
          (1 +
            0.056 * sin(5 * a + 2 * t) +
            0.029 * cos(3 * a + 2.8 * t) +
            0.094 * cos(8 * a) * (1 - smooth(0.0, 0.187, t)));
        return [x + grow * sin(a), y, z + grow * cos(a)];
      });
    });
  const bark = ['#584136', '#553e31', '#594233', '#604635', '#543f31'];
  for (let j = 1; j < rows.length; j++) {
    const start = floor(r() * bark.length);
    for (let i = 0; i < sides; i++) {
      const a = rows[j - 1],
        b = rows[j],
        k = (i + 1) % sides;
      quad(trunk, bark[(start + i * 3) % bark.length], a[i], a[k], b[k], b[i]);
    }
  }
  for (let j = 0; j < 8; j++) {
    const a = j * 2.399,
      d = 0.67 + 0.594 * r();
    const q = [0.44 * d * sin(a), 0.137 + r() * 0.183, 0.44 * d * cos(a)];
    wood(sway(0.055 + 0.101 * r()), q, 0.146, 0.142);
    wood(q, [d * sin(a), -0.307, d * cos(a)], 0.153, 0.056);
  }
  const v = [],
    n = [],
    uv = [],
    col = [],
    idx = [];
  function shoot(base, dir, size, tint, bend) {
    const u = vec(dir.z, 0, -dir.x).normalize().applyAxisAngle(dir, bend);
    const k = v.length / 3,
      len = size * (0.78 + 0.27 * r()),
      half = size * (0.489 + 0.178 * r());
    for (const [side, t] of [
      [-1, 0],
      [1, 0],
      [-1, 0.52],
      [1, 0.52],
      [-1, 1],
      [1, 1],
    ]) {
      const pt = vec(...base)
        .addScaledVector(dir, len * t)
        .addScaledVector(u, half * side);
      pt.y -= len * 0.123 * sin(PI * t);
      v.push(pt.x, pt.y, pt.z);
      const nor = vec(
        pt.x / W + 0.123 * dir.x,
        0.212 + 0.51 * (pt.y / H) + 0.227 * dir.y,
        pt.z / W + 0.123 * dir.z
      ).normalize();
      n.push(nor.x, nor.y, nor.z);
      uv.push((side + 1) / 2, t);
      const lum = (0.299 + 1.081 * t) * (0.75 + 0.29 * r());
      col.push(lum * tint.r, lum * tint.g, lum * tint.b);
    }
    idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4, k + 3, k + 5, k + 4);
  }
  const count = fir ? 83 : 17;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1),
      e = (fir ? 0.143 : 0.276) + t * (fir ? 0.842 : 0.631);
    const a = 2.4 * i + r() * 0.295,
      root = sway(e);
    const L =
      W *
      (fir ? (1 - t) ** 0.867 * 1.067 + 0.042 : 0.393 + 0.594 * Math.sin(0.529 + t * 2.658)) *
      (0.563 + 0.534 * r());
    const dip = fir ? -0.206 - 0.166 * r() + 0.483 * t : 0.35 + 0.237 * r();
    const point = (k, side = 0, up = 0) => [
      root[0] + L * (k * sin(a) + side * cos(a)),
      root[1] + L * (k * dip - 0.118 * sin(k * PI) + up),
      root[2] + L * (k * cos(a) - side * sin(a)),
    ];
    const mid = point(0.41),
      end = point(0.723, 0.071, fir ? 0 : 0.133);
    const radius = (fir ? 0.051 : 0.123) * (1 - 0.765 * t);
    if (!fir || i % 3 === 1) wood(root, mid, radius, radius * 0.657);
    if (!fir) wood(mid, end, radius * 0.725, radius * 0.277);
    const spray = fir ? 6 : 24;
    for (let j = 0; j < spray; j++) {
      const k = j / (spray - 1),
        side = j % 2 ? -1 : 1;
      const u = fir ? 0.037 + 0.566 * k : 0.312 + 0.458 * r();
      const pt = point(
        u,
        fir ? 0.017 * side : side * (0.007 + 0.217 * r()),
        fir ? 0.004 : 0.046 + 0.318 * r()
      );
      const theta = a + side * (fir ? 1.057 - 0.923 * k : 0.172 + r() * 1.62);
      const rise = fir ? dip - 0.022 + 0.561 * r() : -0.038 + 0.997 * r();
      const dir = vec(sin(theta), rise, cos(theta)).normalize();
      const length = fir ? L * (0.69 - 0.121 * k) + 0.276 : 1.213 + 0.608 * r() + 0.104 * L;
      const tint = dark
        .clone()
        .lerp(bright, 0.037 + t * 0.38 + k * 0.167 + 0.296 * r())
        .multiplyScalar(fir ? 1.134 : 0.972);
      if (!fir && j % 4 === 0) wood(mid, pt, 0.035, 0.018, 4);
      shoot(pt, dir, length, tint, side * (fir ? 0.147 + r() * 0.946 : 0.107 + r() * 1.37));
    }
  }
  overstory(v, col, W, fir);
  const geo = new T.BufferGeometry();
  for (const [a, list, num] of [
    ['position', v, 3],
    ['normal', n, 3],
    ['uv', uv, 2],
    ['color', col, 3],
  ])
    geo.setAttribute(a, new T.Float32BufferAttribute(list, num));
  geo.setIndex(idx);
  const stem = bakeCraft(trunk, 'tree').geometry;
  const w = W * (fir ? 2.58 : 2.781),
    h = H * 1.193;
  const pic = treePortrait(stem, geo, texture, w, h);
  const flat = new T.PlaneGeometry(w, h);
  flat.translate(0, h / 2, 0);
  for (const g of [geo, stem, flat]) g.userData.shared = true;
  return { stem, geo, flat, pic, leaves: canopyMat(texture), distant: canopyMat(pic.texture, true) };
}
function forestKit(parent, kind, limit) {
  if (renderer && portraitCanvas !== renderer.domElement) {
    portraitCanvas?.removeEventListener('webglcontextrestored', restoreForestCards);
    portraitCanvas = renderer.domElement;
    portraitCanvas.addEventListener('webglcontextrestored', restoreForestCards);
  }
  const oak = (orchard[kind].template ??= nurture(kind));
  return [
    instances(parent, oak.stem, barkShader(), limit, true),
    instances(parent, oak.geo, oak.leaves, limit, true),
    instances(parent, oak.flat, oak.distant, limit, false),
  ];
}
class Grove {
  constructor(p, wld, r) {
    this.list = [];
    this.rings = [];
    const add = (x, z, k, s) => {
      const y = altitude(x, z);
      if (wld.near(x, z, 1.54) || abs(y - altitude(x + 1, z)) > 0.86 || abs(y - altitude(x, z + 1)) > 0.86)
        return;
      this.list.push({ x, z, y, k, s, t: r() * TAU });
      wld.block(x, z, 0.241 * s, 0.241 * s, 3.05 * s, 'tree');
    };
    for (let j = 0; j < 15400; j++) {
      const x = r() * 338 - 169,
        z = r() * 338 - 169,
        f = zoneAt(x, z),
        high = max(abs(x), abs(z)) > 80;
      if (
        r() > (high ? 0.082 : [0.665, 0.116, 0.073, 0.177][f]) ||
        keepClear(x, z) ||
        site({ x, z }) ||
        road(x, z) < 4.27 ||
        waterInfo(x, z).d < 1.51
      )
        continue;
      if (x > -33 && x < 10 && z > -23 && z < 35) continue;
      if (x > -77 && x < -35 && z > 14 && z < 32 && r() < 0.8) continue;
      const y = altitude(x, z);
      if (y > 36 || y < 0.08) continue;
      const k =
        high || (f === 0 && r() < 0.56)
          ? 1
          : f === 2
            ? r() > 0.37
              ? 2
              : 3
            : f === 1
              ? r() > 0.45
                ? 3
                : 0
              : r() < 0.28
                ? 4
                : r() < 0.67
                  ? 0
                  : 2;
      add(x, z, k, (0.51 + 0.79 * r()) * (f === 0 ? 1.07 : 1));
    }
    for (const [x, z, k, s] of [
      [-34, 23, 0, 1.29],
      [-15, 29, 2, 1.17],
      [-31, 12, 4, 0.81],
      [-12, 12, 3, 0.84],
      [-55, 21, 0, 1.16],
      [-37, 31, 2, 1.19],
      [25, -34, 3, 1.05],
      [28, -61, 3, 1.3],
      [-64, -63, 4, 1.43],
    ]) {
      if (!keepClear(x, z) && road(x, z) > 2.7) add(x, z, k, s);
    }
    for (const v of wld.villageTrees) this.list.push({ ...v, y: altitude(v.x, v.z), t: r() * TAU });
    for (let j = 0; j < orchard.length; j++)
      this.rings.push(forestKit(p, j, this.list.filter((o) => o.k === j).length));
    this.draws = this.rings.map(([stem, crown, card]) => ({
      tree: new FieldInstances([stem, crown]),
      flat: new FieldInstances([card], true),
    }));
    this.lod = { near: 0, far: 0 };
    // A single conservative cylinder contains the full crown, trunk and
    // distant card for every yaw. Include all three even in the crossfade.
    this.frustum = new T.Frustum();
    this.clip = new T.Matrix4();
    this.bounds = this.rings.map((ring) => {
      let reach = 0,
        top = 0,
        base = 0;
      for (const obj of ring) {
        const v = obj.geometry.attributes.position;
        for (let i = 0; i < v.count; i++) {
          const x = v.getX(i),
            y = v.getY(i),
            z = v.getZ(i);
          reach = max(reach, x * x + z * z);
          top = max(top, y);
          base = min(base, y);
        }
      }
      return { reach: sqrt(reach), base: base * 1.101, top: top * 1.101 };
    });
    this.cells = new Map();
    for (const q of this.list) {
      // Trees never move in world space. Only the billboard's two
      // horizontal axes turn, so retain the other twelve components.
      const x = q.s * cos(q.t),
        z = q.s * sin(q.t);
      q.stem = new Float32Array([
        x,
        0,
        -z,
        0,
        0,
        q.s * (1 + 0.1 * sin(q.t * 3)),
        0,
        0,
        z,
        0,
        x,
        0,
        q.x,
        q.y - 0.14,
        q.z,
        1,
      ]);
      q.card = q.stem.slice();
      const key = floor(q.x / 12) + floor(q.z / 12) * 64;
      if (!this.cells.has(key)) this.cells.set(key, []);
      this.cells.get(key).push(q);
    }
  }
  // Fold the camera arm on the approach to a solid trunk. Leave room for
  // a full view of the shoulders even if the player backs into the bark.
  clearance(p, back, length) {
    const width = Math.hypot(back.x, back.z);
    if (width < 0.05) return length;
    const vx = back.x / width,
      vz = back.z / width;
    let limit = length;
    const span = length + 4;
    for (let i = floor((p.x - span) / 12); i <= floor((p.x + span) / 12); i++)
      for (let j = floor((p.z - span) / 12); j <= floor((p.z + span) / 12); j++) {
        const list = this.cells.get(i + j * 64);
        if (!list) continue;
        for (const q of list) {
          const dx = q.x - p.x,
            dz = q.z - p.z;
          const along = (dx * vx + dz * vz) / width;
          if (along <= 0.08 || along > length + 2.6) continue;
          const y = p.y + back.y * along - q.y;
          if (y < -0.43 || y > orchard[q.k].height * q.s) continue;
          const r = (0.536 - 0.217 * smooth(0.8, 4, y)) * q.s + 0.423;
          const side = abs(dx * vz - dz * vx);
          const hit = max(1.631, along - r / width);
          const weight = (1 - smooth(r + 0.11, r + 1.244, side)) * smooth(0.08, 1.16, along);
          limit = min(limit, mix(length, hit, weight));
        }
      }
    return limit;
  }
  outside(view, item) {
    const shape = this.bounds[item.k],
      r = shape.reach * item.s + 0.457;
    for (const plane of view.planes) {
      const n = plane.normal,
        level = item.y - 0.14 + (n.y >= 0 ? shape.top : shape.base) * item.s;
      if (n.x * item.x + n.y * level + n.z * item.z + plane.constant + r * plane.flat < -0.23) return true;
    }
    return false;
  }
  update(pos, hero, view = camera) {
    const y = walkingSurface(hero.x, hero.z) + (hero.lift || 0);
    sightCentre.value.set(
      hero.x,
      y + (game?.mount ? 1.893 : game?.travelMove?.type === 'sit' ? 0.881 : 1.069),
      hero.z
    );
    const tier = lowDetail ? 2 : budget.pressure ? 1 : 0;
    // Only the direct renderer has one view. Shadow maps and mirrors on
    // the full renderer may legitimately use trees outside that view.
    const eye = view?.position === pos ? view : null;
    const single = lowDetail && !!eye;
    const last = this.last;
    // The single-pass renderer uses the current frustum even when the
    // player is standing still but rotates or zooms the camera.
    if (
      last &&
      last.eye === eye &&
      last.tier === tier &&
      last.x === pos.x &&
      last.y === pos.y &&
      last.z === pos.z &&
      (!eye || (last.projection.equals(eye.projectionMatrix) && last.pose.equals(eye.matrixWorldInverse)))
    )
      return;
    const record = (this.last ??= { projection: new T.Matrix4(), pose: new T.Matrix4() });
    record.x = pos.x;
    record.y = pos.y;
    record.z = pos.z;
    record.tier = tier;
    record.eye = eye;
    if (eye) {
      record.projection.copy(view.projectionMatrix);
      record.pose.copy(view.matrixWorldInverse);
      this.frustum.setFromProjectionMatrix(this.clip.multiplyMatrices(record.projection, record.pose));
      for (const plane of this.frustum.planes) plane.flat = Math.hypot(plane.normal.x, plane.normal.z);
    }
    const from = [22, 14, 9][tier],
      to = [28, 19, 12][tier],
      reach = [151, 118, 98][tier];
    forestBands.value.set(from, to, reach);
    for (const { tree, flat } of this.draws) {
      tree.reset();
      flat.reset();
    }
    this.lod.near = this.lod.far = this.lod.both = 0;
    const end2 = (reach + 0.21) ** 2,
      near2 = (to + 0.21) ** 2,
      card2 = (from - 0.21) ** 2;
    for (const item of this.list) {
      const dx = pos.x - item.x,
        dz = pos.z - item.z,
        d2 = dx * dx + dz * dz;
      if (d2 > end2) continue;
      const inView = !eye || d2 < 3.21 * 3.21 || !this.outside(this.frustum, item);
      if (single && !inView) continue;
      const { tree, flat } = this.draws[item.k];
      item.near = d2 < near2;
      if (item.near) {
        tree.add(item.stem, inView);
        this.lod.near++;
      }
      if (d2 > card2) {
        const m = item.card,
          k = item.s / sqrt(d2);
        m[0] = m[10] = k * dz;
        m[8] = k * dx;
        m[2] = -m[8];
        flat.add(m, inView);
        this.lod.far++;
        if (item.near) this.lod.both++;
      }
    }
    for (const { tree, flat } of this.draws) {
      tree.submit(eye);
      flat.submit(eye);
    }
  }
}
