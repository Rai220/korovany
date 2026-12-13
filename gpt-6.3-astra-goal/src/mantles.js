'use strict';
// Indexed tailoring for close-ups. A single continuous surface follows the
// shoulder line, including the turned hem. Coordinates are in joint space.
const livery = [
  '#264336',
  '#64282a',
  '#294134',
  '#39263f',
  '#8a775a',
  '#611620',
  '#502e22',
  '#303d50',
  '#31252b',
  '#51332c',
  '#3c3036',
  '#966838',
  '#432920',
  '#79643b',
  '#27504e',
  '#64211b',
  '#194438',
  '#1b3049',
  '#3d2020',
  '#66381f',
  '#334632',
  '#533427',
  '#431f1b',
  '#61341f',
];
let brocade;
function mantleMaterial() {
  if (brocade) return brocade;
  const m = new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 0.82, vertexColors: true });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      pigments,
      fineNormal: reliefMap,
      paintDetail,
      wet: climate.rain,
      mottle: { value: grain() },
      portraitKey: studioLight,
    });
    s.vertexShader =
      'attribute float stitch;varying vec2 panelUV; flat varying float stitchID;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n panelUV=uv;stitchID=stitch;'
      );
    s.fragmentShader =
      swatchGLSL +
      'uniform float wet,portraitKey;uniform sampler2D mottle;varying vec2 panelUV; flat varying float stitchID;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        vec2 p=panelUV;
        vec2 tex=p*vec2(1.,.393);
        vec3 bump=vec3(0.,0.,1.);
        float grain=texture2D(mottle,vec2(4.,1.)*p).g;
        float metal=0.;
        if(stitchID>.5) {
          float woven=1.-step(2.5,stitchID);
          float slot=mix(19.,17.,woven);
          float tooth=texture(pigments,vec3(tex,slot)).g;
          bump=facet(tex,slot);
          bump.xy*=.843;
          vec3 lint=texture2D(mottle,tex*vec2(3.,2.)).rgb;
          diffuseColor.rgb*=.474+.41*lint.g+.609*lint.r;
          float dye=texture2D(mottle,p*vec2(2.,.27)).r;
          vec2 ply=vec2(p.x*593.+p.y*38.,p.y*151.);
          float thread=(sin(6.28*ply.x)+.7*sin(6.28*ply.y))*(1.-smoothstep(.16,.89,fwidth(ply.x)));
          diffuseColor.rgb*=clamp(-.216+tooth*mix(6.27,3.48,woven)+.83*dye+.16*thread,.257,1.836);
          if(abs(stitchID-2.)<.1 || stitchID>3.5){
            vec2 hem=vec2(p.x*44.,(p.y-.898)*(stitchID>3.5?36.:24.));
            // Two paths of chain stitch enclosing a line of nested lozenges.
            float band=abs(hem.y),seam=abs(fract(p.x*22.)-.5);
            float dia=abs(abs(fract(hem.x)-.5)*1.94+band-.852);
            float aa=clamp(fwidth(hem.x)*.86,.016,.42);
            float line=min(dia,min(abs(band-1.17)*.813,abs(band-1.489)*1.37));
            float star=abs(fract(hem.x)-.5)+band*.53;
            metal=(1.-smoothstep(.044,.132+aa,line))*.89+.68*(1.-smoothstep(.05,.165+aa,star));
            metal*=1.-smoothstep(.125,.452,fwidth(p.x*19.));
            metal=clamp(metal,0.,.932)*(.48+.76*grain);
            vec3 floss=mix(vec3(.38,.183,.052),vec3(.788,.508,.209),.43*thread+.79*dye);
            diffuseColor.rgb=mix(diffuseColor.rgb,floss,metal);
          }
          diffuseColor.rgb*=1.-wet*.213;
        }else {
          diffuseColor.rgb*=.61+.41*grain+.29*texture2D(mottle,tex*6.).g;
        }
       `
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
          #include <normal_fragment_maps>
          normal=mappedNormal(normal,tex,bump,-vViewPosition);
       `
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
          #include <roughnessmap_fragment>
          roughnessFactor=.827-.162*wet-.384*metal-.137*step(2.5,stitchID);
       `
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
          #include <metalnessmap_fragment>
          metalnessFactor=metal*.392;
       `
        )
        .replace(
          '#include <opaque_fragment>',
          `
          vec3 n=normalize(normal);
          float edge=1.-abs(dot(n,normalize(vViewPosition)));
          float key=max(0.,dot(n,vec3(-.633,.523,.536)));
          outgoingLight+=diffuseColor.rgb*(.087+edge*edge*.296+portraitKey*(.147+.436*key));
          outgoingLight+=portraitKey*vec3(.021,.012,.008)*key*edge;
          #include <opaque_fragment>
       `
        );
  };
  return (brocade = m);
}

class Garment {
  constructor() {
    this.positions = [];
    this.compact = [];
    this.colors = [];
    this.uv = [];
    this.kind = [];
    this.faces = [];
    this.joins = [];
  }
  cut(columns, rows, kind, color, shape, repeats = 1) {
    thinGrid(this.compact, this.kind.length, columns, rows, rows > 11 ? 3 : 2, columns > 72 ? 3 : 2);
    const tone = new T.Color(color);
    for (let j = 0; j <= rows; j++) {
      const v = j / rows;
      for (let i = 0; i <= columns; i++) {
        const u = i / columns;
        const [x, y, z, brightness = 1, s = v] = shape(TAU * u, v, i, j);
        this.positions.push(x, y, z);
        this.colors.push(tone.r * brightness, tone.g * brightness, tone.b * brightness);
        this.uv.push(u * repeats, s);
        this.kind.push(kind);
        const k = this.kind.length - 1;
        if (i === 0) this.joins.push(k);
        if (i === columns) this.joins.push(k);
        if (i && j) this.faces.push(k - columns - 2, k - 1, k, k - columns - 2, k, k - columns - 1);
      }
    }
  }
  attach(to) {
    const g = sculptBase(this.positions, this.faces);
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('stitch', new T.Uint8BufferAttribute(this.kind, 1));
    const n = g.attributes.normal,
      dir = vec(),
      left = vec();
    for (let i = 0; i < this.joins.length; i += 2) {
      const a = this.joins[i],
        b = this.joins[i + 1];
      dir.fromBufferAttribute(n, a).add(left.fromBufferAttribute(n, b)).normalize();
      n.setXYZ(a, dir.x, dir.y, dir.z);
      n.setXYZ(b, dir.x, dir.y, dir.z);
    }
    shareStreetShape(g, this.compact);
    const q = new T.Mesh(g, mantleMaterial());
    q.receiveShadow = true;
    to.add(q);
    return q;
  }
}
function cloakPin(parent, p, at, normal) {
  const pin = group(parent, ...at);
  pin.quaternion.setFromUnitVectors(vec(0, 0, 1), normal.normalize());
  const gilt = '#cc9551',
    shade = '#693918',
    enamel = ['#0f5044', '#421c17', '#18425f', '#59132c'][p.id % 4];
  const noble = p.has('noble'),
    guard = p.has('knight'),
    herbalist = p.id === 16 || p.id === 1;
  const size = guard ? 1.163 : noble ? 1.29 : p.has('lady') ? 0.895 : 1;
  pin.scale.setScalar(size);
  const coin = (d, r1, r2, z, c, finish = dye.gilt) => {
    const disc = cyl(pin, c, 0, 0, z, r1, r2, d, 24);
    disc.rotation.x = PI * 0.5;
    clad(disc, finish);
  };
  coin(0.021, 0.032, 0.028, -0.004, shade);
  coin(0.0046, 0.031, 0.034, 0.007, gilt);
  coin(0.0026, 0.026, 0.029, 0.0104, '#392313', dye.hide);
  coin(0.004, 0.019, 0.022, 0.012, gilt);
  coin(0.002, 0.016, 0.018, 0.014, enamel, dye.hide);
  for (let i = 0; i < 16; i++) {
    const a = (TAU * i) / 16;
    const g = group(pin, 0.024 * sin(a), 0.024 * cos(a), 0.012);
    g.rotation.z = -a + PI * 0.25;
    clad(rock(g, i % 2 ? gilt : '#b59358', 0, 0, 0, 0.0026, 0.0051, 0.0023), dye.gilt);
  }
  const stone = clad(
    rock(
      pin,
      herbalist ? '#198b6c' : noble ? '#ab1829' : guard ? '#253654' : '#9c4123',
      0,
      0,
      0.016,
      0.012,
      0.015,
      0.0074,
      1
    ),
    dye.gilt
  );
  if (guard) stone.rotation.z = PI * 0.25;
  if (herbalist || noble) {
    for (let s of [-1, 1]) {
      const vine = group(pin, s * 0.008, 0.01, 0.004);
      vine.rotation.z = s * 0.83;
      for (let j = 0; j < 5; j++) {
        const knot = group(vine, 0, 0.024 + 0.012 * j, -j * 0.0013);
        const sign = j % 2 ? 1 : -1;
        const dir = j === 4 ? 0 : sign;
        clad(rod(knot, gilt, [0, -0.014, 0.001], [0, 0.01, -0.001], 0.0014), dye.gilt);
        const leaf = clad(rock(knot, gilt, dir * 0.005, 0.006, 0, 0.0044, 0.012, 0.0026, 1), dye.gilt);
        leaf.rotation.z = -dir * 0.783;
        clad(rod(knot, shade, [0, 0, 0.002], [dir * 0.011, 0.013, 0.002], 0.00067), dye.hide);
      }
    }
  }
}

function wrapNeck(neck, p) {
  const type = hairstyles[p.id],
    hood = type === 'cowl' || type === 'wimple';
  const broad = ['dealer', 'forge'].includes(p.model),
    guard = p.has('knight');
  const soft = p.has('lady') || hood || p.id === 0,
    formal = guard || soft || [10, 19, 23].includes(p.id);
  const skin = [3, 18, 22].includes(p.id) ? '#73442f' : [11, 5, 1].includes(p.id) ? '#c2886b' : '#a77152';
  const cloth = livery[p.id],
    trim = group(neck),
    part = new Garment();
  const sz = broad ? 1.128 : p.has('lady') ? 0.939 : 1;
  part.cut(48, 12, 0, skin, (a, v) => {
    const spread = smooth(0.5, 1, v),
      wide = sz * (0.053 + 0.031 * spread + 0.003 * cos(a * 2 + v));
    return [
      wide * sin(a),
      0.099 - 0.179 * v,
      0.023 - 0.018 * v + (0.054 + 0.008 * v + 0.011 * spread) * sz * cos(a),
      (0.43 + 0.31 * sin(PI * v) + 0.12 * cos(a * 2 + v)) * (0.72 + 0.24 * smooth(-0.1, 1, cos(a))),
    ];
  });
  const side = [1, 14, 17, 22, 11].includes(p.id) ? 1 : -1;
  const narrow = ['norse', 'iron'].includes(p.model);
  const wide = broad
    ? 0.36
    : p.model === 'legion'
      ? 0.301
      : hood
        ? 0.29
        : narrow
          ? 0.204
          : p.model === 'sage'
            ? 0.293
            : 0.282;
  const deep = broad
    ? 0.226
    : p.model === 'legion'
      ? 0.147
      : narrow
        ? 0.198
        : p.model === 'widow'
          ? 0.137
          : ['ranger', 'pilgrim', 'mystic'].includes(p.model)
            ? 0.217
            : 0.195;
  const back = ['sage', 'mystic', 'maid', 'iron', 'ranger'].includes(p.model) ? 0.219 : broad ? 0.36 : 0.285;
  // The opening lies behind the jaw. Pleats approach the fastening at
  // different angles and bunch up where the fabric is gathered.
  const cut = (a, v) => {
    const x = sin(a),
      z = cos(a),
      front = max(z, 0),
      rear = max(-z, 0),
      across = abs(x);
    const draped = p.id === 16 || p.id === 5 || p.id === 18 || p.id === 3;
    const forge = p.model === 'forge';
    const chest = forge ? 0.211 : draped ? 0.153 : guard ? 0.091 : broad ? 0.082 : p.id === 0 ? 0.041 : 0.056;
    const sag =
      chest * front ** (forge ? 1.36 : guard ? 3.8 : 2) +
      0.068 * rear * rear -
      (forge ? 0.019 : draped ? 0.042 : 0.021) * x * side +
      (forge ? 0.009 : 0.029 + 0.013 * sin(p.id)) * (sin(a * 2.0 + p.id) - 0.161);
    const skew = side * x * (0.169 + 0.073 * z);
    const corner = 1 - 0.74 * smooth(0.04, 0.896, v);
    const u = v + corner * (skew + 0.103 * sin(a * 2 + 0.719 * p.id) + 0.063 * z);
    const crinkle =
      sin(6 * a + 0.488 * p.id - 0.872 * v) + 0.377 * sin(11 * a + 0.647 * v) + 0.174 * sin(16 * a + v);
    const folds = sin(u * 18.65 + z) + 0.416 * sin(u * 36.97 - a * 2) + 0.293 * sin(u * 23.1 + a * 1);
    const drape = smooth(0, 0.234, v),
      fine = smooth(0.55, 1, v);
    const pleat = 0.0079 * folds * (1 - 0.79 * fine) * drape + 0.007 * crinkle * (0.23 + v);
    const curve = sin(PI * 0.48 * v);
    const delta = (wide - 0.063) * curve + across * 0.018 * sin(PI * v);
    const rad = 0.065 + delta + pleat;
    const thick = z > 0 ? deep : back;
    const outward = 0.066 + (thick - 0.066) * sin(PI * 0.493 * v) + pleat;
    const depth = sag * (0.718 * v + 0.282 * curve);
    const y =
      0.021 +
      0.022 * rear -
      0.028 * front -
      0.012 * side * x -
      (0.091 + 0.046 * v) * v -
      depth +
      pleat * (0.362 + 0.493 * across) +
      0.01 * sin(4 * a + v * 1.3) * v;
    const dark = smooth(0.003, 0.218, v);
    const dye =
      (0.343 + 0.508 * dark + 0.086 * v) * (0.841 + 0.217 * folds * (1 - 0.64 * fine) + 0.188 * crinkle);
    const border = 1 - 0.403 * smooth(0.816, 0.833, v) + 0.228 * smooth(0.963, 0.998, v);
    return [x * rad, y, z * outward + 0.013 - 0.017 * v, dye * border];
  };
  part.cut(104, 52, soft ? (formal ? 2 : 1) : formal ? 4 : 3, cloth, cut);
  part.cut(104, 6, 1, shade(cloth, 0.56), (a, v) => {
    const [x, y, z] = cut(a, 1),
      k = 1 - v * 0.061;
    return [x * k, y - 0.009 * sin(v * PI) + 0.012 * v * v, z * k];
  });
  // A rolled cowl visible inside the coat, with an unbroken top edge.
  const lining =
    type === 'wimple' ? '#a78459' : guard ? '#231f23' : p.id === 16 ? '#21352d' : shade(cloth, 0.69);
  part.cut(84, 26, 1, lining, (a, v) => {
    const x = sin(a),
      z = cos(a);
    const rear = max(-z, 0),
      front = max(z, 0);
    const rise = 0.043 + 0.022 * rear - 0.039 * front - 0.013 * side * x + 0.004 * sin(3 * a);
    const rho = 0.051 + 0.071 * v + 0.009 * sin(PI * v);
    const phase = (v - 0.127 * x * side - 0.107 * sin(2 * a)) * 21 + z;
    const pleat = sin(phase) + 0.291 * sin(phase * 2 - 0.722);
    const puff = 0.0038 * pleat * v + 0.0021 * sin(a * 8 + v * 4) * v + 0.004 * sin(PI * v * 1.47);
    const y = rise - 0.042 * v - 0.046 * v * v + 0.008 * sin(PI * v * 2) + puff - 0.021 * front * v;
    return [
      x * (rho + puff + 0.026 * v),
      y,
      0.011 + z * (rho + puff + 0.023 * rear * v),
      (0.557 + 0.313 * v + 0.189 * pleat) * (0.613 + 0.387 * smooth(0.03, 0.53, v)),
    ];
  });
  part.attach(neck);
  const a = side * (0.466 + 0.152 * cos(31 * p.id));
  const v = p.id === 16 ? 0.602 : 0.67;
  const sample = (t, u) => vec(...cut(t, u).slice(0, 3));
  const along = sample(a + 0.11, v)
    .sub(sample(a - 0.11, v))
    .normalize();
  const down = sample(a, v + 0.13)
    .sub(sample(a, v - 0.13))
    .normalize();
  const n = down.cross(along).normalize();
  const anchor = sample(a, v).addScaledVector(n, 0.004);
  if (formal || p.id === 15) cloakPin(trim, p, anchor, n);
  else {
    const knot = group(trim, ...anchor);
    knot.quaternion.setFromUnitVectors(vec(0, 0, 1), n);
    for (let j = -1; j <= 1; j++) {
      clad(rock(knot, '#9a7746', j * 0.013, 0.004 * j, 0.007, 0.006, 0.006, 0.004, 1), dye.gilt);
    }
  }
  tailored(trim, dye.hide).geometry.userData.shared = true;
}
