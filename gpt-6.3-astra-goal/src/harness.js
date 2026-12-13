'use strict';
// Halter dimensions measured at the bridge of the nose of each breed.
// Position the cheek rings in the local space of the moving skull.
const snouts = {
  pied: [1.246, 1.065, 0.101, 0.122],
  red: [1.268, 1.073, 0.125, 0.155],
  hill: [1.093, 1.078, 0.128, 0.141],
  grey: [1.362, 1.073, 0.135, 0.156],
};
function leatherwork(parent, key, build) {
  if (!artCache.has(key)) {
    const parts = group();
    build(parts);
    const draw = tailored(parts);
    draw.geometry.userData.shared = true;
    artCache.set(key, draw.geometry);
  }
  const out = new T.Mesh(artCache.get(key), clothMat);
  out.castShadow = out.receiveShadow = true;
  parent.add(out);
  return out;
}
function cheekRing(key, s) {
  const [y, z, w, d] = snouts[key],
    raw = ungulates[key];
  return vec((w + 0.009) * s, y - 0.024 - raw[3], z - 0.015 - raw[4]);
}
function halter(rig, key) {
  const [y, z, w, d] = snouts[key],
    raw = ungulates[key],
    c = '#563522';
  return leatherwork(rig.bones.head, 'bridle-' + key, (p) => {
    const q = group(p, 0, y - raw[3], z - raw[4]);
    const bandAt = (a) => [w * sin(a), d * cos(a), -0.336 * d * cos(a)];
    for (let j = 0; j < 20; j++) {
      const start = (j * TAU) / 20,
        end = start + TAU / 20;
      const a = bandAt(start),
        b = bandAt(end);
      clad(rod(q, c, a, b, 0.016, 0.016, 7), dye.hide);
      if (j % 2 === 0) clad(rock(q, '#9e865e', ...a, 0.018, 0.019, 0.015), dye.gilt);
    }
    for (const s of [-1, 1]) {
      const pos = cheekRing(key, s),
        line = [
          [s * w, -0.016, -0.013],
          [s * (w + 0.018), 0.062, -0.118],
          [s * (w + 0.027), 0.161, -0.235],
          [s * (w + 0.008), 0.161, -0.351],
          [s * 0.036, 0.104, -0.391],
        ];
      line3(q, c, line, [0.019, 0.018, 0.016, 0.018, 0.017], 7);
      const buckle = mesh(
        p,
        geo('bridle-ring', () => new T.TorusGeometry(0.038, 0.006, 6, 18)),
        '#c89b5b',
        ...pos
      );
      buckle.rotation.y = PI / 2;
      clad(buckle, dye.gilt);
      clad(rock(q, '#c19159', s * (w + 0.027), 0.069, -0.127, 0.024, 0.026, 0.027, 1), dye.gilt);
    }
  });
}
const saddleRay = vec(),
  strideRay = vec(0, 1, 0);
function reins(g) {
  const h = rizzi;
  if (!h?.rigging.visible || !g.mount) return;
  const a = g.caravans.paint.stand.get(g.mount.tag);
  if (!a || !a.halter) return;
  const root = h.root;
  for (const side of [-1, 1]) {
    const hand = h.avatar.bone((side > 0 ? 'left' : 'right') + 'MiddleProximal');
    const start = root.worldToLocal(hand.getWorldPosition(vec()));
    const end = root.worldToLocal(a.rig.bones.head.localToWorld(cheekRing(a.key, side)));
    const turns = side < 0 ? 0 : 4;
    let last = start;
    const slack = 0.041 + 0.062 * (1 - clamp(g.mount.trot, 0, 1));
    for (let i = 0; i < 4; i++) {
      const t = (i + 1) * 0.25,
        path = start.clone().lerp(end, t);
      path.y -= slack * sin(t * PI);
      path.x += side * 0.138 * sin(t * PI);
      const v = h.cords[turns + i];
      saddleRay.subVectors(path, last);
      v.position.copy(last).lerp(path, 0.5);
      v.scale.y = saddleRay.length() + 0.003;
      v.quaternion.setFromUnitVectors(strideRay, saddleRay.normalize());
      last = path;
    }
  }
}
function coatAnimal(a) {
  if (a.groomed) return;
  a.groomed = true;
  const m = a.mat;
  const layer = m.onBeforeCompile;
  m.roughness = 0.824;
  m.metalness = 0.002;
  m.onBeforeCompile = (s) => {
    layer(s);
    s.uniforms.pigments = pigments;
    s.uniforms.coatGrain = { value: grain() };
    s.vertexShader =
      'varying vec3 coatRest;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ncoatRest=position;');
    s.fragmentShader =
      'varying vec3 coatRest; uniform sampler2D coatGrain;uniform highp sampler2DArray pigments;\n' +
      s.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `
       #include <roughnessmap_fragment>
       vec3 natural=abs(normalize(cross(dFdx(coatRest),dFdy(coatRest))));
       vec2 furUV=natural.y>.764?coatRest.xz:vec2(natural.z>natural.x?coatRest.x:coatRest.z,coatRest.y);
       vec3 dirt=texture2D(coatGrain,furUV*.77).rgb;
       float fur=texture2D(coatGrain,furUV*vec2(3.46,1.72)+dirt.r*.036).g;
       vec3 ground=texture(pigments,vec3(furUV*1.193,6.)).rgb;
       float stain=(1.-smoothstep(.0,.63,coatRest.y))*smoothstep(.34,.717,dirt.b);
       diffuseColor.rgb=mix(diffuseColor.rgb,ground,stain*.895+.094*dirt.g);
       float lengthwise=texture2D(coatGrain,furUV*vec2(5.39,.68)+dirt.g*.068).g;
       float tuft=texture2D(coatGrain,furUV.yx*vec2(5.26,1.173)+dirt.r*.038).g;
       float part=smoothstep(.5,1.396,coatRest.y);
       float hair=mix(lengthwise,tuft,part*.744);
       diffuseColor.rgb*=(.158+.701*fur+.493*dirt.r+.47*hair);
       roughnessFactor=clamp(.918-.276*hair,.393,.9);
    `
        )
        .replace(
          '#include <opaque_fragment>',
          `
       float velvet=pow(1.-min(1.,abs(dot(normal,normalize(vViewPosition)))),3.4);
       outgoingLight+=velvet*(.286*diffuseColor.rgb+vec3(.064,.054,.045)*hair);
       
       #include <opaque_fragment>
    `
        );
  };
}

// Local eye sockets measured on each breed's deformed head. Both eyes
// share a small curved surface with a closing lid, held by the head bone.
const sockets = {
  pied: [0.1267, 0.1287, 0.0484, 0.1535, 1.06, -0.12, 0.96],
  grey: [0.1681, 0.1618, 0.0878, 0.1722, 1.37, -0.226, 1.07],
  hill: [0.1529, 0.1601, 0.0762, 0.1784, 0.865, 0.13, 0.986],
  red: [0.1474, 0.1445, -0.0174, 0.1627, 1.24, -0.05, 1.083],
  young: [0.1048, 0.105, 0.0595, 0.109, 1.19, -0.084, 0.734],
};
let hornEye;
function cattleEyes(rig, key) {
  const [left, right, y, z, yaw, slope, size] = sockets[key];
  const g = geo('eyelid-' + key, () => {
    const p = [],
      faces = [],
      uv = [],
      blink = [],
      color = [];
    const socket = new T.Color(
      { pied: '#211a17', grey: '#554b49', hill: '#72402c', red: '#63402c', young: '#67391d' }[key]
    );
    const bands = 12,
      n = 24;
    const expBand = (x, d) => Math.exp(-(x * x) / (d * d));
    for (const s of [-1, 1]) {
      const origin = vec(s * (s < 0 ? left : right), y, z);
      const basis = new T.Euler(-slope, s * yaw, 0, 'YXZ');
      for (let row = 0; row <= bands; row++) {
        const r = sin((0.5 * PI * row) / bands);
        for (let j = 0; j <= n; j++) {
          const a = (j * TAU) / n,
            i = p.length / 3;
          const x = r * cos(a),
            v = r * sin(a);
          const w = size * 0.0394 * x;
          const height = size * (0.0232 * v * (1 - 0.38 * abs(x)) - 0.0042 * x * s);
          const depth = size * (0.0173 * sqrt(max(0, 1 - r * r)) - 0.006 + 0.005 * expBand(r - 0.78, 0.115));
          const spot = vec(w, height, depth).applyEuler(basis).add(origin);
          p.push(...spot);
          uv.push(x, v);
          const tone = 0.577 + 0.468 * smooth(-0.79, 0.861, v);
          color.push(socket.r * tone, socket.g * tone, socket.b * tone);
          blink.push(
            ...vec(0, -0.86 * (height + 0.0042 * x * s), -0.0063 * size * (1 - r)).applyEuler(basis)
          );
          if (row && j) faces.push(i - n - 2, i - 1, i, i - n - 2, i, i - n - 1);
        }
      }
    }
    const shape = sculptBase(p, faces);
    shape.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    shape.setAttribute('color', new T.Float32BufferAttribute(color, 3));
    shape.morphTargetsRelative = true;
    shape.morphAttributes.position = [new T.Float32BufferAttribute(blink, 3)];
    return shape;
  });
  if (!hornEye) {
    hornEye = new T.MeshStandardMaterial({ roughness: 0.396, side: T.DoubleSide, vertexColors: true });
    hornEye.onBeforeCompile = (s) => {
      s.uniforms.day = climate.light;
      s.vertexShader =
        'varying vec2 gaze;\n' +
        s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ngaze=uv;');
      s.fragmentShader =
        'varying vec2 gaze;uniform float day;\n' +
        s.fragmentShader
          .replace(
            '#include <color_fragment>',
            `
       #include <color_fragment>
       float radius=length(gaze);
       float pupil=length(gaze*vec2(1.87,3.96));
       float shade=.679-.45*gaze.y;
       float tint=.69+.23*sin(29.*atan(gaze.x,gaze.y)+radius*5.);
       vec3 iris=vec3(.141,.061,.019)*shade*tint*(1.-smoothstep(.47,.746,radius));
       vec3 lid=diffuseColor.rgb;
       diffuseColor.rgb=mix(vec3(.003,.002,.002),iris,smoothstep(.863,1.143,pupil));
       diffuseColor.rgb=mix(diffuseColor.rgb,lid,smoothstep(.692,.814,radius));
       `
          )
          .replace(
            '#include <opaque_fragment>',
            `
        float spark=1.-smoothstep(.026,.137,length(gaze-vec2(-.211,.191)));
        float moon=1.-smoothstep(.023,.081,length(gaze-vec2(.105,.154)));
        float sheen=smoothstep(.032,.595,gaze.y)*(1.-smoothstep(.614,.886,radius));
        outgoingLight=outgoingLight*.684+day*vec3(.816,.879,.939)*(.814*spark+.247*moon+.059*sheen);
        #include <opaque_fragment>
       `
          );
    };
  }
  const pair = new T.Mesh(g, hornEye);
  pair.name = 'Взгляд';
  rig.bones.head.add(pair);
  return pair;
}
