'use strict';
// The underlayer keeps the exact VRM skin weights, including the gloves
// and articulated fingers. Added leather, linen and plates use the same
// daylight, wetness and image-based reflections as the world.
const dye = { hide: 1, plate: 2, gilt: 3, weave: 4, linen: 5, dark: 6 };
function fieldDress(base = false) {
  const m = new T.MeshStandardMaterial({ vertexColors: !base, roughness: 0.75, side: T.DoubleSide });
  m.userData.finishes = true;
  m.customProgramCacheKey = () => (base ? 'coatBase' : 'coatGear');
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      pigments,
      fineNormal: reliefMap,
      paintDetail,
      wetWeather: climate.rain,
      stain: { value: grain() },
    });
    s.vertexShader =
      (base ? '' : 'attribute float finishCode;\n') +
      'varying vec3 restPosition; flat varying float coverKind;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n restPosition=position; coverKind=' + (base ? '0.' : 'finishCode') + ';'
      );
    s.fragmentShader =
      swatchGLSL +
      'uniform sampler2D stain;uniform float wetWeather;varying vec3 restPosition; flat varying float coverKind;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
    #include <color_fragment>
    vec3 drape=restPosition;
    vec3 N=abs(normalize(cross(dFdx(drape),dFdy(drape))));
    vec2 fold=N.y>.689?drape.xz:vec2(N.z>N.x?drape.x:drape.z,drape.y);
    vec3 weathering=texture2D(stain,fold*.983+drape.z*.31).rgb;
    float kind=coverKind;
    if(coverKind<.1){
      kind=6.;
      float reach=abs(drape.x);
      float ochre=smoothstep(.126,.17,reach)*(1.-smoothstep(.416,.491,reach));
      float boot=1.-smoothstep(.327,.416,drape.y);
      float sleeve=ochre*smoothstep(1.,1.157,drape.y);
      vec3 base=mix(vec3(.036,.026,.024),vec3(.018,.016,.014),boot);
      base=mix(base,vec3(.428,.314,.208),sleeve);
      if(sleeve>.5)kind=5.;
      if(reach>.475&&drape.y>1.1)base=vec3(.04,.02,.011);
      if(drape.y>1.333)base=vec3(.065,.027,.014);
      diffuseColor.rgb=base;
    }
    float sheen=float(kind==2.||kind==3.);
    float linen=float(kind==4.||kind==5.);
    float id=sheen>.5?16.:kind==4.?17.:kind==5.?18.:kind==1.?19.:8.;
    fold*=sheen>.5?2.336:linen>.5?3.39:2.17;
    vec3 photo=albedo(fold,id);
    vec3 texNormal=facet(fold,id);
    float wear=dot(photo,vec3(.242,.654,.104));
    float baseTone=sheen>.5?.112:kind==4.?.206:kind==5.?.562:kind==1.?.113:.057;
    float grainAmt=clamp(wear/baseTone,.064,2.43);
    float detail=mix(.81,grainAmt,.68);
    float mud=smoothstep(.37,.868,weathering.r*.467+weathering.g*.368+weathering.b*.35);
    vec3 patina=vec3(.16,.097,.065)*(.524+weathering.g);
    diffuseColor.rgb*=detail*(.573+.74*weathering.r+.217*weathering.g);
    diffuseColor.rgb=mix(diffuseColor.rgb,patina,mud*.216);
    diffuseColor.rgb+=sheen*vec3(.201,.177,.127)*smoothstep(.186,.413,wear);
    diffuseColor.rgb*=1.-wetWeather*.21;
    texNormal.xy*=.57+sheen*.463+linen*.231;
   `
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(.681+linen*.103-.36*sheen+.176*(weathering.g-.5)-.23*wetWeather,.186,.893);
   `
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
      #include <metalnessmap_fragment>
      metalnessFactor=sheen*.694;
   `
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      normal=mappedNormal(normal,fold,texNormal,-vViewPosition);
   `
        )
        .replace(
          '#include <opaque_fragment>',
          `
      float edge=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
      outgoingLight+=edge*(.186+sheen*.369)*diffuseColor.rgb;
      #include <opaque_fragment>
   `
        );
  };
  return m;
}
let clothMat;
function tailored(p, finish = dye.hide) {
  if (!clothMat) clothMat = fieldDress();
  p.traverse((q) => {
    if (!q.isMesh || q.userData.finish != null) return;
    const c = q.material.color;
    const code =
      c.r > 0.297 && c.g > 0.214 && c.b < 0.228
        ? dye.gilt
        : c.r < c.b * 1.23 && c.b > 0.081
          ? dye.plate
          : finish;
    clad(q, code);
  });
  return bake(p, clothMat);
}
function clasp(p, side) {
  const pin = group(p, side * 0.084, 0.111, 0.106);
  pin.rotation.set(-0.31, side * 0.757, side * 0.287);
  const bronze = '#b98646';
  for (let i = 0; i < 2; i++) {
    const gold = group(pin, 0, 0.009 * i, 0);
    gold.rotation.z = 0.374 + i * 0.562;
    const body = clad(cyl(gold, '#681715', 0, 0, 0, 0.0025, 0.0031, 0.054, 9), dye.gilt);
    body.rotation.z = PI * 0.5;
    for (let dir of [-1, 1]) clad(rock(gold, bronze, dir * 0.027, 0, 0, 0.0031, 0.0031, 0.0021, 1), dye.gilt);
  }
  const gem = clad(rock(pin, '#cf2016', 0.006, 0.001, 0.002, 0.0066, 0.0081, 0.0051, 2), dye.gilt);
  gem.rotation.z = 0.291;
}
function auburn() {
  const c = canvas(768, 1024),
    ctx = c.getContext('2d'),
    r = rng(3313);
  for (let i = 0; i < 413; i++) {
    const t = r(),
      x = 384 + (t - 0.5) * 620,
      wide = abs(t - 0.5) * 2;
    const depth = 0.216 + 0.762 * r(),
      end = 1024 * (0.862 + 0.181 * r() - 0.106 * wide);
    ctx.lineWidth = 1.13 + r() * 2.713;
    const lum = 0.326 + 0.737 * depth;
    ctx.strokeStyle = 'rgb(' + [123, 78, 53].map((c) => Math.floor(c * lum)).join(',') + ')';
    ctx.beginPath();
    ctx.moveTo(x, -16);
    ctx.bezierCurveTo(
      x - 63 + 60 * r(),
      154,
      x + (r() - 0.5) * 337,
      526,
      384 + (x - 384) * (0.292 + 0.418 * r()) + (r() - 0.5) * 164,
      end
    );
    ctx.stroke();
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = lowDetail ? 1 : 4;
  return tex;
}
// A parting slightly off centre, three overlapping layers of swept locks
// and a combed underlayer. Each strand strip spans ten segments, including
// in the reduced index list used by the single-pass renderer.
function ridingHair(h, tex, head) {
  const positions = [],
    colours = [],
    tangents = [],
    directions = [],
    uv = [],
    index = [];
  const random = rng(77752);
  const scatter = () => random() - 0.5;
  const part = 0.017;
  function lock(nodes, width, angle, lum, stiffness = 1) {
    const start = positions.length / 3;
    const bend = new T.CatmullRomCurve3(nodes.map((v) => vec(...v)));
    const bias = scatter() * 0.61,
      wave = TAU * random(),
      drift = 1 + scatter() * 0.231;
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const v = bend.getPoint(t),
        dir = bend.getTangent(t);
      const tint = lum * (0.73 + 0.379 * sin(t * 3.26));
      const guide = vec(cos(angle), 0, -sin(angle));
      guide.addScaledVector(dir, -dir.dot(guide)).normalize();
      guide.applyAxisAngle(dir, bias + 0.36 * sin(4.1 * t + wave));
      const radius = width * (0.723 + 0.556 * sin(t * 3.456) - 0.326 * t * t);
      const n = vec(v.x, Math.max(-0.014, v.y - 0.101), v.z + 0.007).normalize();
      for (const sign of [-1, 1]) {
        const at = v.clone().addScaledVector(guide, sign * radius);
        positions.push(...at);
        uv.push(0.5 + sign * 0.5, 1 - t);
        colours.push(tint, tint * 0.938, tint * 0.93);
        const normal = n
          .clone()
          .addScaledVector(guide, 0.317 * sign)
          .normalize();
        tangents.push(dir.x, dir.y, dir.z, stiffness * t * t * drift);
        directions.push(...normal);
      }
      if (i) {
        const a = start + 2 * i;
        index.push(a - 2, a - 1, a, a, a - 1, a + 1);
      }
    }
  }
  // The roots stay against the crown. Curves turn back towards the neck
  // at jaw level and flare slightly around the ears and the clasp.
  for (let j = 0; j < 318; j++) {
    const a = (j % 2 === 0 ? 1 : -1) * (0.822 + random() * 2.31);
    const s = sin(a),
      c = cos(a),
      crown = 0.009 * scatter();
    const thickness = (j < 211 ? 1.0 : 1.058) + 0.067 * scatter(),
      w = 0.009 + random() * 0.016;
    const rear = 1 - smooth(-0.916, 0.18, c),
      f = 1 - rear;
    const lead = smooth(0.443, 0.725, c);
    const k = 1 + 0.043 * sin(a * 8.412) + scatter() * 0.14;
    const z = 0.019 * c + 0.026 * scatter(),
      x = scatter() * 0.005;
    const tip = -0.065 + 0.038 * scatter() + 0.013 * rear + 0.023 * sin(a * 3.287) + 0.019 * lead;
    const angle = a - 0.12 * c;
    const lockPath = [
      [part + x, 0.212 + crown, z],
      [part * 0.632 + s * 0.043, 0.21 + crown, 0.047 * c + 0.008 * scatter()],
      [part * 0.35 + s * 0.078 * thickness, 0.18 + crown, 0.087 * c],
      [s * 0.098 * thickness, 0.138 + c * 0.009, 0.119 * c],
      [s * 0.103 * thickness, 0.086 + c * 0.011, 0.132 * c],
      [s * 0.105 * thickness * k, 0.042, 0.131 * c + 0.006 * f],
      [s * 0.103 * k * thickness, tip * 0.47, 0.128 * c + 0.018 * f + 0.012 * scatter()],
      [s * 0.088 * k * thickness + x + 0.012 * scatter(), tip, 0.101 * c + 0.018 * f + 0.037 * scatter()],
    ];
    lock(lockPath, w, angle, 0.295 + 0.366 * random() + (j > 211 ? 0.091 : 0), 0.847 + 0.283 * random());
  }
  // Side-swept fringe: major locks split at different heights above the brow.
  for (let j = 0; j < 184; j++) {
    const side = j % 3 ? -1 : 1;
    const t = random(),
      level = random(),
      x = side * (0.021 + t * 0.062);
    const f = 1 + 0.039 * scatter(),
      y = 0.115 - 0.023 * t - 0.032 * t * t + 0.029 * scatter();
    const depth = 0.115 + 0.0049 * scatter() + 0.007 * level;
    const w = 0.005 + random() * 0.012;
    lock(
      [
        [part + 0.009 * scatter(), 0.212 + 0.004 * scatter(), 0.023],
        [part * 0.893 + x * 0.317, 0.201 + 0.009 * level, 0.071 + 0.005 * scatter()],
        [part * 0.69 + x * 0.61, 0.173 + 0.009 * level, 0.094 - 0.011 * t],
        [part * 0.618 + x * 0.787, 0.143 + 0.009 * level, 0.109 - 0.016 * t],
        [part * 0.49 + x * f, 0.122, 0.117 - 0.022 * t * t],
        [x + 0.011 * side + 0.006 * scatter(), y + 0.004, depth - 0.031 * t * t],
        [x + side * 0.018 + 0.017 * scatter(), y - 0.009 - 0.017 * random(), depth - 0.04 * t * t - 0.005],
      ],
      w,
      0.52 * side,
      0.285 + 0.323 * random(),
      0.136 + 0.177 * random()
    );
  }
  for (let i = 0; i < 107; i++) {
    const side = i % 2 ? 1 : -1,
      spread = scatter(),
      x = 0.087 + 0.013 * spread;
    const y = -0.04 + 0.068 * random();
    lock(
      [
        [part, 0.211, 0.014],
        [side * 0.047, 0.203, 0.053],
        [side * 0.078, 0.166, 0.079],
        [side * x, 0.118, 0.084 + 0.031 * spread],
        [side * (x + 0.004), 0.079, 0.073 + 0.037 * spread],
        [side * (x + 0.006), y + 0.046, 0.062 + 0.029 * spread],
        [side * x * 0.948, y, 0.066 + 0.038 * spread],
      ],
      0.0012 + 0.006 * random(),
      0.707 * side,
      0.472 + 0.412 * random(),
      0.641 + 0.32 * random()
    );
  }
  // Finer single locks sweep across the parting and temple.
  for (let i = 0; i < 57; i++) {
    const side = i % 4 ? -1 : 1;
    const t = random(),
      x = side * (0.003 + 0.069 * t);
    const y = 0.113 + 0.024 * scatter() - 0.026 * t * t,
      d = 0.12 + 0.012 * scatter() - 0.028 * t * t;
    lock(
      [
        [part, 0.213, 0.028],
        [part + x * 0.278, 0.199, 0.077],
        [part + x * 0.67, 0.161, 0.104 - 0.017 * t],
        [part + 0.842 * x, 0.123, 0.119 - 0.023 * t * t],
        [x + 0.008, y + 0.007, d],
        [x - 0.006 * side + 0.014 * scatter(), y - 0.017 * random(), d - 0.008 * random()],
      ],
      0.0004 + random() * 0.00271,
      0.371 * side,
      0.452 + random() * 0.548,
      0.23 + random() * 0.349
    );
  }
  const hair = sculptBase(positions, index);
  hair.setAttribute('normal', new T.Float32BufferAttribute(directions, 3));
  hair.setAttribute('comb', new T.Float32BufferAttribute(tangents, 4));
  hair.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
  hair.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  const mat = new T.MeshStandardMaterial({
    map: tex,
    alphaTest: 0.309,
    side: T.DoubleSide,
    vertexColors: true,
    roughness: 0.879,
  });
  const inertia = { value: vec() },
    accel = vec(),
    target = vec();
  h.resetHair = () => {
    accel.set(0, 0, 0);
    inertia.value.set(0, 0, 0);
  };
  h.combMotion = (dt, g, speed) => {
    // Critically damped spring in head space, driven by turning and travel.
    const driver = h.motion;
    const twist = driver.yawRate || 0;
    const lateral = cos(driver.yaw) * 0.014 * climate.wind.value;
    target.set(
      lateral - 0.0037 * twist,
      clamp(-0.0015 * g.p.vy, -0.009, 0.008),
      -0.00189 * min(15, speed) - 0.011 * climate.wind.value * sin(driver.yaw)
    );
    const step = clamp(dt || 0, 0, 0.05),
      a = 1 - Math.exp(-14.4 * step);
    accel.lerp(target, a);
    inertia.value.lerp(accel, a * 1.18);
  };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      gale: climate.wind,
      tick: climate.time,
      wetHair: climate.rain,
      direct: climate.sun,
      hairLight: climate.light,
      lag: inertia,
    });
    s.vertexShader =
      'attribute vec4 comb; uniform vec3 lag; uniform float tick,gale; varying vec3 fibres;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
        vec3 transformed=position;
        float sway=tick*3.568+4.71*position.y+13.429*position.z;
        vec3 wind=vec3((.002+.014*gale)*sin(sway),.0017*cos(tick*4.68+position.x*21.29),(.003+.011*gale)*sin(sway*.91+position.x*9.61));
        transformed.xyz+=comb.w*(wind+lag);
        fibres=normalMatrix*normalize(comb.xyz+comb.w*4.*(wind+lag));
      `
      );
    s.fragmentShader =
      'uniform vec3 direct; uniform float hairLight,wetHair;varying vec3 fibres;\n' +
      s.fragmentShader
        .replace(
          '#include <normal_fragment_maps>',
          '#include <normal_fragment_maps>\n normal*=faceDirection;'
        )
        .replace(
          '#include <opaque_fragment>',
          `
        vec3 T=normalize(fibres);
        vec3 V=normalize(vViewPosition);
        vec3 L=normalize(mat3(viewMatrix)*direct);
        vec3 H=normalize(L+V);
        float band=dot(T,H)+.036*sin(vMapUv.x*19.91);
        float light=clamp(dot(normal,L)+.4,0.,1.);
        float rough=mix(1.,1.614,wetHair);
        float a=exp(-87.*rough*pow(abs(band+.117),2.));
        float b=exp(-192.*rough*pow(abs(band-.076),2.));
        float gloss=.19+min(.83,diffuseColor.r*8.);
        float rim=pow(1.-clamp(abs(dot(normal,V)),0.,1.),4.);
        vec3 curve=vec3(.862,.578,.353)*.143*a+vec3(1.,.911,.719)*.127*b;
        outgoingLight=outgoingLight*.884+diffuseColor.rgb*.182;
        outgoingLight+=hairLight*gloss*(light*(curve+.163*rim*vec3(1.,.443,.162)));
        #include <opaque_fragment>
       `
        );
  };
  const node = new T.Mesh(hair, mat);
  node.name = 'Ветер';
  head.add(node);
  h.windHair = node;
}

function darkHair(h) {
  const mat = new T.MeshStandardMaterial({
    color: '#502d1e',
    roughness: 0.662,
    metalness: 0.077,
    side: T.DoubleSide,
  });
  const tex = auburn();
  mat.onBeforeCompile = (s) => {
    s.uniforms.shower = climate.rain;
    s.vertexShader =
      'varying vec2 rootHair;varying vec3 strand;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n rootHair=uv;strand=position;'
      );
    s.fragmentShader =
      'uniform float shower;varying vec2 rootHair; varying vec3 strand;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
     #include <color_fragment>
     float A=rootHair.x*113.71;
     float streak=sin(A*12.+.19*sin(rootHair.y*12.));
     float tint=.72+.171*sin(A*2.7)+.336*streak+.173*sin(A*15.79);
     vec3 result=diffuseColor.rgb*tint*vec3(.626,.798,.707);
     diffuseColor.rgb=result*(.83+.59*smoothstep(1.287,1.544,strand.y));
   `
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
     #include <roughnessmap_fragment>
     roughnessFactor=.655+.064*streak-shower*.173;
   `
        );
  };
  h.avatar.vrm.scene.traverse((q) => {
    if (!q.isMesh || !q.name.startsWith('Hair001baked')) return;
    q.material = mat;
    // Original sprung underlayer, recessed below the new swept locks.
    const attr = q.geometry.attributes.position;
    for (let i = 0; i < attr.count; i++) {
      const x = attr.getX(i),
        y = attr.getY(i),
        z = attr.getZ(i);
      const front = smooth(-0.052, -0.107, z) * smooth(1.508, 1.399, y);
      const bangs = front * (1 - smooth(0.043, 0.074, abs(x))) * smooth(1.392, 1.421, y);
      attr.setXYZ(
        i,
        0.913 * (x + bangs * (0.016 + 0.003 * sin(y * 79.1))),
        y + bangs * 0.049 - 0.008 * smooth(1.459, 1.546, y),
        z * 0.92 + bangs * 0.019
      );
    }
    attr.needsUpdate = true;
  });
  const head = h.likeness.head;
  ridingHair(h, tex, head);
  const pin = group(head);
  clasp(pin, 1);
  tailored(pin, dye.gilt);
}
function commission(h) {
  const base = fieldDress(true);
  h.avatar.vrm.scene.traverse((q) => {
    if (!q.isMesh || !q.name.startsWith('Bodybaked')) return;
    if (q.visible) q.material = base;
  });
  darkHair(h);
  armour(h);
}

// Assemble the extra riding leathers at rest, then bind them into a single
// skinned surface with the avatar's raw joints. Rivets share the same draw.
function armour(h) {
  const palette = {
    iron: '#635d53',
    rim: '#967b54',
    brass: '#c1995a',
    boot: '#3f271c',
    leather: '#593a27',
    ink: '#28242a',
    wool: '#483a34',
    rimDark: '#4d362a',
    linen: '#cbb997',
  };
  const { iron, rim, brass, boot, leather, ink, wool, rimDark, linen } = palette;
  const { plate, hide, gilt, weave, dark } = dye;
  const root = group(),
    parts = [],
    bones = [],
    book = new Map();
  const mount = (name) => {
    if (book.has(name)) return book.get(name);
    const bone = h.avatar.vrm.humanoid.getRawBoneNode(name);
    if (!bone) throw Error('Привязка костюма ' + name);
    bones.push(bone);
    book.set(name, bones.length - 1);
    return bones.length - 1;
  };
  function part(where) {
    const attach = group(root);
    parts.push({ attach, where });
    return attach;
  }
  const tip = (o, f) => clad(o, f);
  const stud = (p, x, y, z, s = 0.0045, f = gilt) =>
    tip(rock(p, f === plate ? iron : brass, x, y, z, s, s, s, 0), f);
  const casing = (p, col, levels, code = hide, res = 24) => tip(lathe(p, col, levels, res), code);
  function loop(p, x, y, z, w, d, H, col, code) {
    return casing(
      p,
      col,
      [
        [y - H / 2, w * 0.984, d * 0.984, x, z],
        [y - H * 0.369, w, d, x, z],
        [y + H * 0.39, w, d, x, z],
        [y + H / 2, w * 0.981, d * 0.98, x, z],
      ],
      code
    );
  }
  function clasp(p, x, y, z, w, H, ang = 0) {
    const q = group(p, x, y, z);
    q.rotation.z = ang;
    for (let s of [-1, 1]) {
      tip(box(q, rim, s * w * 0.5, 0, 0, 0.0052, H, 0.0045), gilt);
      tip(box(q, brass, 0, s * H * 0.5, 0, w + 0.0046, 0.0045, 0.0042), gilt);
    }
    tip(rod(q, brass, [0, -H * 0.603, 0.003], [0, H * 0.31, 0.004], 0.0029), gilt);
  }
  function bound(p, c, pts, w, d, kind = hide) {
    for (let j = 1; j < pts.length; j++) {
      const a = vec(...pts[j - 1]),
        b = vec(...pts[j]),
        v = b.clone().sub(a);
      const m = tip(box(p, c, ...a.clone().lerp(b, 0.5), w, v.length() + 0.004, d), kind);
      m.quaternion.setFromUnitVectors(vec(0, 1, 0), v.normalize());
    }
  }
  const mixSpine = (x, y) => {
    if (y < 0.954) return ['hips', 'spine', smooth(0.904, 0.954, y)];
    if (y < 1.081) return ['spine', 'chest', smooth(0.954, 1.081, y)];
    return ['chest', 'upperChest', smooth(1.081, 1.187, y)];
  };
  const body = part(mixSpine);
  casing(
    body,
    '#302a26',
    [
      [0.842, 0.134, 0.094, 0, 0],
      [0.851, 0.141, 0.104, 0, 0],
      [0.897, 0.136, 0.097, 0, 0.007],
      [0.956, 0.125, 0.101, 0, 0.017],
      [1.037, 0.115, 0.094, 0, 0.026],
      [1.089, 0.127, 0.103, 0, 0.032],
      [1.148, 0.135, 0.105, 0, 0.034],
      [1.204, 0.147, 0.099, 0, 0.019],
      [1.239, 0.133, 0.088, 0, 0.009],
      [1.271, 0.102, 0.07, 0, 0],
    ],
    dark,
    34
  );
  // Vented gambeson over thigh panels, with brass studding down the centre.
  for (const s of [-1, 1]) {
    const top = group(body);
    top.scale.x = s;
    bound(
      top,
      leather,
      [
        [0.096, 1.25, 0.061],
        [0.107, 1.206, 0.094],
        [0.098, 1.14, 0.11],
        [0.063, 1.014, 0.108],
        [0.071, 0.917, 0.099],
      ],
      0.034,
      0.012
    );
    bound(
      top,
      rimDark,
      [
        [0.064, 0.939, -0.086],
        [0.097, 1.1, -0.071],
        [0.108, 1.209, -0.069],
        [0.097, 1.256, -0.042],
      ],
      0.039,
      0.012
    );
    for (let i = 0; i < 5; i++) stud(top, 0.066 + i * 0.007, 1.022 + i * 0.036, 0.119 - 0.002 * i, 0.0034);
    clasp(top, 0.097, 1.151, 0.121, 0.036, 0.042, -0.126);
    for (let j = 0; j < 3; j++) {
      const y = 1.105 + j * 0.054;
      tip(rod(top, leather, [0, y, 0.133], [0.061, y + 0.006, 0.128], 0.0091, 0.008, 8), hide);
      stud(top, 0.042, y + 0.004, 0.139);
    }
  }
  for (let j = 0; j < 4; j++) {
    const y = 1.027 + j * 0.0182;
    tip(rod(body, rimDark, [-0.063, y, 0.109], [0.063, y + 0.014, 0.11], 0.0051, 0.0051), hide);
  }
  const belt = part('hips');
  loop(belt, 0, 0.939, 0.011, 0.138, 0.112, 0.068, boot, hide);
  for (let s of [-1, 1]) loop(belt, 0, 0.939 + s * 0.029, 0.011, 0.14, 0.114, 0.0051, rim, hide);
  clasp(belt, 0, 0.94, 0.129, 0.061, 0.067);
  for (let i = 0; i < 22; i++) {
    const a = ((i + 1) * TAU) / 23;
    stud(belt, 0.139 * sin(a), 0.941, 0.011 + 0.115 * cos(a), 0.0052);
  }
  for (let side of [-1, 1]) {
    const key = side > 0 ? 'left' : 'right';
    const bag = group(belt, 0.14 * side, 0.894, -0.024);
    bag.rotation.set(0.067, side * 1.907, side * 0.168, 'YXZ');
    casing(
      bag,
      leather,
      [
        [-0.06, 0.055, 0.015],
        [-0.048, 0.067, 0.028],
        [0.035, 0.069, 0.033],
        [0.046, 0.051, 0.022],
      ],
      hide,
      16
    );
    tip(box(bag, rimDark, 0, 0.014, 0.031, 0.126, 0.058, 0.009), hide);
    tip(box(bag, boot, 0, -0.003, 0.037, 0.022, 0.093, 0.011), hide);
    clasp(bag, 0, -0.02, 0.044, 0.026, 0.02);
    const thigh = part(key + 'UpperLeg');
    const leg = group(thigh, 0.068 * side, 0.861, 0.001);
    leg.rotation.z = -0.043 * side;
    casing(
      leg,
      '#43332e',
      [
        [-0.224, 0.063, 0.069],
        [-0.203, 0.069, 0.088],
        [-0.093, 0.082, 0.102],
        [-0.014, 0.071, 0.094],
        [0.029, 0.061, 0.081],
      ],
      weave
    );
    loop(leg, 0, -0.224, 0, 0.063, 0.072, 0.029, leather, hide);
    loop(leg, 0, -0.239, 0, 0.063, 0.072, 0.004, rim, gilt);
    const mail = group(leg, 0.059 * side, -0.137, 0);
    mail.rotation.y = (side * PI) / 2;
    for (let i = 0; i < 3; i++) {
      const x = group(mail, 0, i * 0.047, 0);
      x.rotation.x = -0.123;
      const color = i === 2 ? rimDark : '#504f4d';
      casing(
        x,
        color,
        [
          [-0.043, 0.081, 0.018],
          [-0.038, 0.096, 0.019],
          [0.021, 0.087, 0.017],
          [0.049, 0.074, 0.008],
        ],
        i === 2 ? hide : plate,
        12
      );
      tip(rod(x, rim, [-0.078, -0.038, 0.017], [0.078, -0.038, 0.017], 0.0037, 0.004), gilt);
      for (let k of [-1, 1]) stud(x, k * 0.071, -0.025, 0.019);
    }
    const shin = part(key + 'LowerLeg');
    const gaiter = group(shin, side * 0.048, 0.498, -0.005);
    gaiter.rotation.x = 0.079;
    casing(
      gaiter,
      boot,
      [
        [-0.409, 0.049, 0.057],
        [-0.356, 0.038, 0.047],
        [-0.339, 0.044, 0.05],
        [-0.273, 0.041, 0.05],
        [-0.24, 0.047, 0.055],
        [-0.195, 0.046, 0.062],
        [-0.157, 0.054, 0.074],
        [-0.087, 0.054, 0.067],
        [-0.053, 0.045, 0.058],
        [-0.023, 0.049, 0.069],
      ],
      hide
    );
    for (let y of [-0.354, -0.302, -0.104, -0.068]) {
      const w = y < -0.24 ? 0.045 : 0.056;
      loop(gaiter, 0, y, 0.001, w, w * 1.28, 0.022, leather, hide);
      stud(gaiter, side * w, y, 0, 0.0062);
    }
    const cap = group(gaiter, 0, -0.026, 0.048);
    cap.rotation.x = -0.179;
    casing(
      cap,
      iron,
      [
        [-0.072, 0.011, 0.009],
        [-0.057, 0.048, 0.017],
        [-0.012, 0.057, 0.029],
        [0.027, 0.049, 0.021],
        [0.043, 0.019, 0.012],
      ],
      plate,
      18
    );
    stud(cap, 0, -0.01, 0.031);
    const foot = part(key + 'Foot');
    const sole = group(foot, 0.039 * side, 0.047, -0.021);
    casing(
      sole,
      boot,
      [
        [-0.045, 0.047, 0.113, 0, 0.038],
        [-0.021, 0.047, 0.118, 0, 0.038],
        [0.016, 0.045, 0.11, 0, 0.032],
        [0.058, 0.039, 0.052],
        [0.098, 0.034, 0.046],
      ],
      hide,
      19
    );
    loop(sole, 0, -0.038, 0.041, 0.048, 0.119, 0.018, '#211714', dark);
    loop(sole, 0, 0.012, 0.065, 0.047, 0.077, 0.024, leather, hide);
    const arm = part(key + 'UpperArm');
    const down = group(arm, side * 0.0822, 1.247, -0.004);
    down.rotation.z = (-side * PI) / 2;
    casing(
      down,
      linen,
      [
        [0.042, 0.058, 0.068],
        [0.114, 0.056, 0.061],
        [0.124, 0.053, 0.057],
        [0.133, 0.054, 0.061],
        [0.181, 0.042, 0.05],
        [0.204, 0.048, 0.048],
        [0.226, 0.046, 0.048],
        [0.234, 0.039, 0.052],
      ],
      dye.linen,
      18
    );
    // Wide overlapping shell plates. A rolled rim and six fasteners
    // articulate as one with the raw upper-arm transform.
    for (let j = 2; j >= 0; j--) {
      const joint = group(down, 0, 0.021 + j * 0.042, 0);
      const R = 0.098 - j * 0.008;
      const coord = (k, v) => {
        const a = side * (-2.083 + 4.166 * k);
        const bulge = R * (0.688 + 0.469 * v - 0.129 * v * v);
        return [-side * bulge * cos(a), -0.043 + 0.079 * v + 0.029 * sin(PI * k), bulge * 1.161 * sin(a)];
      };
      for (let k = 0; k < 18; k++) {
        const u = k / 18,
          w = (k + 1) / 18;
        for (let l = 0; l < 4; l++) {
          const a = l * 0.25,
            b = a + 0.25;
          tip(
            quad(joint, j === 0 ? '#93918a' : '#7a7973', coord(u, a), coord(u, b), coord(w, b), coord(w, a)),
            plate
          );
        }
        tip(rod(joint, brass, coord(u, 1), coord(w, 1), 0.0034, 0.0034, 5), gilt);
        if (k % 4 === 1) stud(joint, ...coord(u, 0.821), 0.0031);
      }
    }
    const forearm = part(key + 'LowerArm');
    const glove = group(forearm, side * 0.322, 1.236, -0.0028);
    glove.rotation.z = (-side * PI) / 2;
    glove.rotation.y = 0.075;
    casing(
      glove,
      '#513224',
      [
        [0.024, 0.046, 0.053],
        [0.045, 0.049, 0.052],
        [0.095, 0.043, 0.047],
        [0.151, 0.037, 0.041],
        [0.181, 0.031, 0.033],
        [0.212, 0.031, 0.033],
      ],
      hide,
      18
    );
    for (let i = 0; i < 3; i++) {
      const y = 0.037 + i * 0.076,
        w = 0.052 - i * 0.009;
      loop(glove, 0, y, 0.001, w, w * 1.077, 0.024, ink, dark);
      if (i < 2) loop(glove, 0, y - 0.012, 0.001, w, w * 1.077, 0.0043, rim, plate);
      stud(glove, w * side, y, 0.005, 0.0042);
    }
  }
  const strip = [];
  for (const q of parts) {
    q.attach.traverse((m) => {
      if (m.isMesh) q.n = (q.n || 0) + (m.geometry.index || m.geometry.attributes.position).count;
    });
    if (q.n) strip.push([q.n, q.where]);
  }
  const made = tailored(root),
    g = made.geometry,
    pos = g.attributes.position;
  const jointIDs = new Uint8Array(pos.count * 4),
    influence = new Float32Array(pos.count * 4);
  let j = 0;
  for (const [count, where] of strip) {
    const end = j + count;
    for (; j < end; j++) {
      const link = typeof where === 'string' ? [where, where, 0] : where(pos.getX(j), pos.getY(j));
      jointIDs[4 * j] = mount(link[0]);
      jointIDs[4 * j + 1] = mount(link[1]);
      influence[4 * j] = 1 - link[2];
      influence[4 * j + 1] = link[2];
    }
  }
  g.setAttribute('skinIndex', new T.BufferAttribute(jointIDs, 4));
  g.setAttribute('skinWeight', new T.BufferAttribute(influence, 4));
  h.root.updateMatrixWorld(true);
  const armourMesh = new T.SkinnedMesh(g, clothMat);
  armourMesh.bind(new T.Skeleton(bones));
  armourMesh.frustumCulled = false;
  armourMesh.receiveShadow = armourMesh.castShadow = true;
  armourMesh.name = 'Кожа и чеканка';
  h.root.add(armourMesh);
  h.armour = armourMesh;
}

// Scarf constrained to the nape. The back hem lags acceleration and
// fast turns. Its individual panels keep their UVs through every bend.
function winterScarf(h) {
  const p = h.scarf,
    knot = group(p);
  h.scarfBind = new T.Quaternion(0, 1, 0, 0);
  h.scarfJoint = new T.Quaternion();
  // A continuous cowl with a tucked, stitched hem and overlapping folds.
  // Keep the normals smooth where the cloth curves over the collarbones.
  const v = [],
    ca = [],
    idx = [],
    material = [];
  const ink = new T.Color('#8a1919'),
    wine = new T.Color('#54121b'),
    gold = new T.Color('#b06b39');
  const colsBand = 84,
    folds = 49;
  for (let j = 0; j <= folds; j++)
    for (let i = 0; i <= colsBand; i++) {
      const u = j / folds,
        a = (TAU * i) / colsBand + PI,
        s = sin(a),
        c = cos(a);
      const front = smooth(-0.067, 0.837, c);
      const gathered = 0.277 * sin(a * 2 + 0.939) + 0.135 * cos(5 * a + u);
      const sweep = front * (0.476 * sin(1.3 + a + u * 4.11) + 0.995 * s - 0.48 * c + 0.19);
      const fold = u * 3.6 + gathered + sweep;
      const roll = 0.5 + 0.5 * cos(TAU * fold);
      const ripple = 0.0078 * roll + 0.0027 * sin(4 * fold) + 0.0031 * cos(12 * a + 0.798 * fold);
      const rad = 0.134 - 0.039 * u + 0.013 * sin(u * PI) + ripple;
      const wrap = 0.85 + 0.136 * c + 0.176 * front * (1 - u);
      const y =
        -0.039 +
        0.078 * u +
        0.0051 * sin(a * 3 + 0.69) -
        0.0031 * s -
        (0.035 - 0.018 * u) * front * (0.966 - 0.227 * cos(3 * a + 1.928)) +
        0.0019 * cos(TAU * fold - 0.312);
      const x = rad * s - 0.006 + 0.005 * sin(a * 2) * front,
        z = rad * wrap * c - 0.002 + 0.024 * front;
      v.push(x, y, z);
      const thread = (j === 3 || j === 5 || j === 47) && (j !== 5 || i % 2 === 0);
      const colour = thread ? gold : ink.clone().lerp(wine, 0.242 + 0.374 * cos(8.76 * u + 0.59 * a));
      const lit = 0.214 + 0.821 * roll + 0.117 * sin(24 * a + 4 * fold) + 0.088 * u;
      ca.push(colour.r * lit, colour.g * lit, colour.b * lit);
      material.push(dye.weave);
      const k = v.length / 3 - 1;
      if (i && j) idx.push(k - colsBand - 2, k - colsBand - 1, k, k - colsBand - 2, k, k - 1);
    }
  const cowl = sculptBase(v, idx);
  cowl.setAttribute('finishCode', new T.Uint8BufferAttribute(material, 1));
  cowl.setAttribute('color', new T.Float32BufferAttribute(ca, 3));
  h.cowl = { g: cowl, full: cowl.index, simple: coarseGrid(colsBand, folds, 3, 3) };
  const fabric = new T.Mesh(cowl, clothMat);
  fabric.receiveShadow = true;
  p.add(fabric);
  const brooch = group(knot, 0.099, -0.016, 0.125);
  brooch.rotation.y = 0.768;
  for (let j = 0; j < 3; j++) {
    const s = 0.027 - j * 0.007;
    clad(
      cyl(brooch, ['#76512e', '#352925', '#bb9466'][j], 0, 0, j * 0.0042, s, s + 0.0017, 0.008, 19),
      dye.gilt
    ).rotation.x = PI / 2;
  }
  for (let i = 0; i < 8; i++)
    clad(
      rock(brooch, '#b69c6a', 0.021 * sin((i * PI) / 4), 0.021 * cos((i * PI) / 4), 0.006, 0.0025),
      dye.gilt
    );
  tailored(knot, dye.weave);
  const rows = 32,
    cols = 24,
    points = [],
    indices = [],
    uv = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const k = j * (cols + 1) + i;
      points.push(0, 0, 0);
      uv.push(i / cols, j / rows);
      if (i && j) indices.push(k - cols - 2, k - 1, k, k - cols - 2, k, k - cols - 1);
    }
  const g = new T.BufferGeometry();
  const pos = new T.Float32BufferAttribute(points, 3).setUsage(T.DynamicDrawUsage);
  g.setAttribute('position', pos);
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  const mat = new T.MeshStandardMaterial({ color: '#861c1e', side: T.DoubleSide, roughness: 0.864 });
  const song = { value: new T.Vector4() },
    needle = { value: riderBrocade() };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      pigments,
      fineNormal: reliefMap,
      paintDetail,
      stain: { value: grain() },
      wet: climate.rain,
      needle,
      song,
    });
    s.vertexShader =
      'varying vec2 clothUV;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n clothUV=uv;');
    s.fragmentShader =
      swatchGLSL +
      'varying vec2 clothUV;uniform sampler2D stain,needle;uniform vec4 song;uniform float wet;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec2 st=clothUV,apron=st*vec2(.756,1.386);
      vec3 marks=texture2D(stain,apron*.79).rgb;
      float hem=min(st.x,1.-st.x);
      float wear=marks.r*.362+marks.g*.268+marks.b*.37;
      if(st.y>.942+wear*.114||(hem<.017&&wear<.296)||(st.y>.87&&wear<.191))discard;
      float wool=albedo(apron,17.).g;
      float pleat=sin(21.67*st.x+1.44*st.y+.274*cos(15.73*st.x+3.47*st.y));
      float volume=.818+.181*pleat+.091*max(0.,cos(38.12*st.x+st.y));
      float dust=smoothstep(.697,1.15,st.y+.213*(marks.b-.57));
      float binding=min(hem,(1.-st.y)*1.81);
      float border=1.-smoothstep(.007,.013,abs(binding-.037));
      float stitches=smoothstep(.15,.779,sin(st.y*411.+st.x*.37));
      border+=.75*stitches*(1.-smoothstep(.001,.007,abs(hem-.061)));
      vec3 stitch=vec3(.393,.206,.061);
      float snag=1.-smoothstep(.29,.611,wear);
      diffuseColor.rgb*=.67+.33*smoothstep(.013,.053,binding);
      diffuseColor.rgb=mix(diffuseColor.rgb,stitch,.716*border);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.034,.012,.01),snag*.289);
      vec3 weave=texture2D(needle,st).rgb;
      float tracery=weave.r*.748;
      float dragon=weave.g*song.w;
      float knot=weave.b;
      vec3 jewel=st.y<.562?vec3(.076,.682,.826)*song.x:st.y<.617?vec3(.227,.643,.213)*song.y:vec3(.971,.249,.057)*song.z;
      float thread=.76+.31*wear+.41*marks.g;
      vec3 foil=mix(vec3(.573,.269,.091),vec3(.816,.516,.213),dragon);
      float silk=max(tracery,dragon);
      diffuseColor.rgb=mix(diffuseColor.rgb,foil*thread,silk);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.062,.019,.02)+jewel,knot);
      
      diffuseColor.rgb*=(.376+.654*wear+wool*3.36)*volume*(1.-.25*wet-.278*dust);
    `
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
          #include <metalnessmap_fragment>
          metalnessFactor=silk*.357+knot*.153;
        `
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
          #include <roughnessmap_fragment>
          roughnessFactor=clamp(.864-.44*silk-.491*knot-.164*wet,.237,.864);
        `
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      normal=mappedNormal(normal,apron,facet(apron,17.),-vViewPosition);
    `
        );
  };
  const cloth = new T.Mesh(g, mat);
  cloth.frustumCulled = false;
  cloth.receiveShadow = true;
  p.add(cloth);
  cloth.castShadow = true;
  cloth.name = 'Риззи · дорожный плащ';
  const mantle = new TravellerCloth(h, cloth, cols, rows);
  h.fabric = (game) => {
    const s = game.s,
      f = s.fragments || 0;
    song.value.set(f & 1, (f >> 1) & 1, (f >> 2) & 1, s.hunt?.slain ? 1 : 0);
    mantle.step(h, game);
  };
}
