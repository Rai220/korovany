'use strict';
// The locks follow the scalp in the head joint's rest space. Each strand
// bundle is a tapered oval, with a continuous tangent down to the tip.
const copperHair = [
  '#65564a',
  '#934721',
  '#a64f27',
  '#241717',
  '#998473',
  '#a77443',
  '#88603c',
  '#543b2c',
  '#aeaa98',
  '#8c431f',
  '#49362a',
  '#824229',
  '#392719',
  '#695340',
  '#382119',
  '#61341e',
  '#754027',
  '#453329',
  '#281d1c',
  '#824020',
  '#65523f',
  '#281f1d',
  '#1d1714',
  '#8c7a69',
];
const studioLight = { value: 0 };
let fibreCoat;
function hairFinish() {
  if (fibreCoat) return fibreCoat;
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.634, side: T.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.portraitKey = studioLight;
    shader.uniforms.fibres = { value: grain() };
    shader.vertexShader =
      'attribute vec3 strandAxis; varying vec3 flowAxis; varying vec2 locks;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nflowAxis=normalize(normalMatrix*strandAxis);locks=uv;'
      );
    shader.fragmentShader =
      'uniform sampler2D fibres;uniform float portraitKey;varying vec3 flowAxis;varying vec2 locks;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      float twist=locks.x+.009*sin(locks.y*8.+locks.x*3.);
      vec2 sampleUV=vec2(twist*2.,locks.y*.076);
      vec3 line=texture2D(fibres,sampleUV).rgb;
      float width=fwidth(twist);
      float bristle=cos(twist*132.7+line.b*3.3)*(1.-smoothstep(.016,.069,width));
      float lengthwise=smoothstep(.0,.131,locks.y)*(1.-.266*smoothstep(.71,1.,locks.y));
      diffuseColor.rgb*= (.248+.719*lengthwise)*(.124+line.g*.517+line.r*1.13+.266*bristle);
    `
        )
        .replace(
          '#include <opaque_fragment>',
          `
      vec3 V=normalize(vViewPosition);
      vec3 dir=normalize(flowAxis);
      vec3 H=normalize(V+vec3(-.491,.666,.401));
      float halfT=dot(H,dir);
      float sheen=pow(max(0.,1.-halfT*halfT),34.);
      float rim=pow(1.-abs(dot(V,normal)),3.);
      float k=clamp(max(.0,dot(normal,vec3(-.672,.512,.237)))+.153,0.,1.);
      outgoingLight+=vec3(.092,.068,.045)*sheen*(.12+.62*k)*line.r;
      outgoingLight+=diffuseColor.rgb*portraitKey*(.098+.182*k);
      outgoingLight+=vec3(.18,.117,.061)*rim*(.066+.29*portraitKey);
      #include <opaque_fragment>
    `
        );
  };
  return (fibreCoat = mat);
}
class Tresses {
  constructor(seed, color) {
    this.r = rng(38432 + seed * 353);
    this.color = new T.Color(color);
    this.flex = [];
    this.street = [];
    this.p = [];
    this.c = [];
    this.n = [];
    this.flow = [];
    this.uv = [];
    this.index = [];
  }
  lock(line, width, depth, options = {}) {
    const curve = new T.CatmullRomCurve3(line.map((q) => (q.isVector3 ? q : vec(...q))));
    const r = this.r,
      rows = options.rows || 10,
      cols = options.cols || 6;
    const rowWidth = rows > 25 ? 2 : rows > 11 ? 3 : 2;
    if (width > 0.002134 && (rows < 35 || options.strand % 2 === 0))
      thinGrid(this.street, this.p.length / 3, cols, rows, rowWidth, cols >= 6 ? 2 : 1);
    const paint = options.color ? new T.Color(options.color) : this.color;
    const tint = paint.clone().multiplyScalar((options.light || 1) * (0.683 + 0.593 * r()));
    const seed = r() * 10,
      twist = (r() - 0.5) * 0.84;
    const side = vec(),
      normal = vec(),
      end = vec(),
      axis = vec(),
      tangent = vec(),
      point = vec(),
      bias = vec();
    for (let j = 0; j <= rows; j++) {
      const v = j / rows;
      curve.getPoint(v, point);
      curve.getTangent(v, tangent);
      if (j === 0 || !options.transport) {
        if (options.axis) axis.set(...options.axis);
        else axis.copy(point).sub(vec(0, 0.073, -0.01));
        bias.crossVectors(tangent, axis);
        if (bias.lengthSq() < 1e-8) bias.set(1, 0, 0);
        else bias.normalize();
        if (j && side.dot(bias) < 0) bias.negate();
        side.copy(bias);
      }
      side.addScaledVector(tangent, -side.dot(tangent)).normalize();
      normal.crossVectors(side, tangent).normalize();
      const phi = twist * v + seed;
      const taper =
        (0.081 + 0.919 * smooth(0, 0.163, v)) *
        (1 - (1 - (options.end || 0.031)) * smooth(options.tip ?? 0.54, 1, v));
      for (let i = 0; i <= cols; i++) {
        const u = i / cols,
          theta = TAU * u;
        const x = cos(theta),
          y = sin(theta);
        const w = taper * (1 + 0.057 * cos(theta * 3 + phi));
        const k = this.p.length / 3;
        end
          .copy(point)
          .addScaledVector(side, x * width * w)
          .addScaledVector(normal, y * depth * w);
        this.p.push(...end);
        this.flow.push(...tangent);
        if (options.follow) this.flex.push(...options.follow);
        end
          .copy(normal)
          .multiplyScalar(y)
          .addScaledVector(side, (x * depth) / width)
          .normalize();
        this.n.push(...end);
        this.uv.push(u + seed, v);
        const tone = 0.864 + 0.15 * cos(theta + phi) + 0.037 * sin(4 * theta + seed);
        this.c.push(tint.r * tone, tint.g * tone, tint.b * tone);
        if (j && i) this.index.push(k - cols - 2, k - 1, k, k - cols - 2, k, k - cols - 1);
      }
    }
  }
  bake(parent) {
    if (!this.index.length) return;
    const g = new T.BufferGeometry();
    for (const [name, src, n] of [
      ['position', this.p, 3],
      ['normal', this.n, 3],
      ['strandAxis', this.flow, 3],
      ['color', this.c, 3],
      ['uv', this.uv, 2],
    ])
      g.setAttribute(name, new T.Float32BufferAttribute(src, n));
    g.setIndex(this.index);
    if (this.flex.length) {
      g.morphTargetsRelative = true;
      g.morphAttributes.position = [new T.Float32BufferAttribute(this.flex, 3)];
    }
    g.userData.shared = true;
    shareStreetShape(g, this.street);
    const m = new T.Mesh(g, hairFinish());
    m.name = this.flex.length ? 'Борода' : 'Волосы';
    parent.add(m);
    return m;
  }
}

function sweptHair(h, p, t) {
  const long = t === 'braids' || t === 'crown',
    short = t === 'crop',
    cap = t === 'hat' || t === 'straw';
  const r = h.r;
  const part = long ? -0.018 + 0.014 * sin(p.id * 12.1) : short ? 0.026 : -0.039;
  const curl = p.has('curls') || p.id === 21;
  for (const sign of [-1, 1]) {
    // From the part down either side, leaving a pronounced forehead,
    // with a soft widow's peak and a few short temple hairs.
    for (let j = 0; j < (cap ? 19 : 34); j++) {
      const u = j / (cap ? 19 : 34),
        a = 0.17 + u * 2.784;
      const f = cos(a),
        b = sin(a),
        w = 0.004 * r(),
        v = r();
      const rad = 1 + w;
      const x = sign * (0.081 + w) * rad;
      const z = 0.095 * f * rad;
      const fringe = 0.064 * smooth(-0.23, 0.823, f);
      const lift = cap ? -0.032 : long ? -0.004 : -0.003;
      const hang = long ? 0.103 : short ? 0.018 : 0.048;
      const temple = sign * (0.069 + w) * rad;
      const endY = 0.044 + fringe * 0.681 - hang * (1 - smooth(-0.64, 0.49, f)) + 0.013 * r();
      const front = 0.013 * smooth(0.04, 0.82, f);
      const root = part * (1 - u * 0.9) + (r() - 0.5) * 0.015;
      const angle = long ? 0.139 : short ? 0.023 : 0.076;
      const swept = b * 1.041 + angle * f;
      const peak = 0.182 + 0.012 * v + lift;
      let line = [
        [root, 0.159 + 0.011 * b + lift * 0.75, z * 0.627 + 0.017],
        [root * 0.37 + sign * 0.029 * swept, peak - 0.032 * f * f, z * 0.874 + 0.006],
        [
          temple * swept,
          0.155 - 0.024 * f * f + lift * 0.96 + (curl ? 0.011 * sin(j * 2) : 0),
          z * 0.989 + front,
        ],
        [x * min(1.06, b + 0.42), 0.091 + 0.035 * f - 0.018 * b + lift * 0.45, z * 0.79 + 0.002],
        [x * (0.972 + v * 0.098), endY + 0.011, z * 0.54 - 0.014 - 0.039 * u],
        [x * (0.82 + 0.187 * v), endY - 0.023 * v, z * 0.32 - 0.039 - 0.036 * u],
      ];
      if (f > 0.42) {
        const a0 = smooth(0.4, 1, f);
        line = [
          [root, 0.138 + 0.009 * v + lift * 0.55, 0.078 + 0.003 * r()],
          [root + sign * (0.018 + 0.01 * r()), 0.151 + 0.013 * v + lift * 0.74, 0.086 + 0.011 * v],
          [temple * 0.843, 0.142 - 0.024 * a0 + 0.023 * v + lift * 0.51, 0.09 + 0.006 * v - 0.017 * u],
          [x * 0.97, 0.099 + 0.012 * v, 0.056 + 0.018 * a0],
          [x * (1.01 + 0.03 * v), 0.075 - 0.012 * v, 0.017],
          [x * 0.938, 0.044 - 0.018 * v, -0.026],
        ];
      }
      if (short) {
        if (f < 0.17) {
          for (let i = 3; i < line.length; i++) {
            const w = (i - 2) / 3;
            line[i][0] *= 1 - w * (0.16 + 0.576 * (1 - b));
            line[i][1] += 0.011 * w;
            line[i][2] = Math.min(line[i][2] + 0.041 * w, -0.018);
          }
        }
        const cut = 0.015;
        for (let k = 3; k < line.length; k++) {
          line[k][1] += cut;
          if (k >= 4 && f > 0.16) line[k][2] -= cut * 0.6;
        }
      }
      h.lock(line, 0.0089 + r() * 0.005, 0.0047 + r() * 0.002, { rows: 14, cols: 6, light: 1.02, tip: 0.63 });
      if (j % 3 === 0) {
        for (let k = 1; k < line.length; k++) {
          line[k][0] *= 1.042;
          line[k][1] += 0.004;
          line[k][2] += 0.003;
        }
        h.lock(line, 0.00124, 0.00109, { rows: 12, cols: 4, light: 1.43 });
      }
    }
    if (!cap) {
      for (let i = 0; i < 43; i++) {
        const u = i / 42;
        const root = part + 0.017 * (r() - 0.5);
        const v = r(),
          w = r() - 0.5;
        const end = long ? 0.013 + 0.057 * v : 0.05 + 0.032 * v;
        const hairline = 0.112 + 0.003 * sin(i * 0.79) + 0.005 * v + (short ? 0.003 : 0);
        const bend = 0.025 * u;
        const side = sign * (0.078 + 0.004 * r());
        const hair = [
          [root, 0.115 + 0.038 * u, 0.085 - 0.008 * u],
          [root * (0.78 - u * 0.7) + sign * 0.015, hairline + 0.025 * u, 0.099 - 0.002 * u + 0.002 * v],
          [
            sign * (0.048 + 0.007 * w),
            hairline - 0.01 + 0.031 * u + 0.003 * w,
            0.097 + 0.001 * r() - 0.006 * u,
          ],
          [side * 0.89, 0.094 + 0.032 * u + 0.008 * w, 0.067 + 0.009 * v],
          [side * 1.05, 0.059 + 0.014 * v + bend, 0.038 + 0.011 * w],
          [side * (0.966 + 0.093 * r()), end, 0.013 - 0.022 * v],
          [side * (0.97 + 0.063 * r()), end - 0.008, -0.01 - 0.041 * v],
        ];
        if (!long && sign > 0) {
          hair[1][0] -= 0.012;
          hair[1][1] += 0.014 * u;
          hair[2][1] += 0.012 * u;
          hair[3][1] += 0.011;
        }
        const flyaway = i % 3 === 0;
        if (flyaway)
          for (let k = 0; k < 5; k++) {
            hair[k][1] += 0.008 * w;
            hair[k][2] += 0.0025 * v;
          }
        h.lock(hair, flyaway ? 0.00077 : 0.0028 + 0.0021 * r(), flyaway ? 0.00042 : 0.0023, {
          cols: flyaway ? 4 : 6,
          light: 0.519 + 0.712 * v,
          rows: 17,
          tip: 0.63,
        });
      }
    }
    if (!cap && t !== 'crown') {
      const spiral = p.has('curls') || [21, 9].includes(p.id);
      // Comb from individual follicles at the hairline. The arcs first
      // roll forward, then turn back over the crown towards the nape.
      for (let i = 0; i < 37; i++) {
        const v = i / 36,
          vol = r(),
          lift = (long ? 0.016 : 0.008) * vol;
        const start = mix(part, sign * 0.073, v);
        const y = 0.109 - 0.019 * v * v + 0.003 * sin(v * 7) + 0.004 * r();
        const sweep = sign * (0.013 + 0.015 * vol) * (part * sign > 0 ? 0.583 : 1);
        const fringe = [
          [start, y - 0.001, 0.079 - 0.028 * v * v],
          [start + sweep * 0.174, y + 0.012 + lift * 0.422, 0.103 - 0.033 * v * v],
          [start + sweep * (1 - 0.69 * v), 0.155 - 0.028 * v + lift * 0.623, 0.094 - 0.038 * v * v],
          [
            mix(part * 0.257, sign * 0.089, v) + sweep * (0.78 - 0.63 * v),
            0.181 - 0.046 * v + lift * 0.446,
            0.04 - 0.023 * v,
          ],
          [sign * (0.03 + 0.051 * v), 0.148 - 0.047 * v + lift * 0.477, -0.032 - 0.016 * vol],
          [sign * (0.043 + 0.034 * v), 0.086 - 0.04 * v, -0.079 - 0.011 * vol],
        ];
        if (spiral || (long && i % 5 === 1)) {
          const curl = (spiral ? 0.012 : 0.004) * sin(15 * v);
          fringe[1][1] += curl;
          fringe[2][0] -= curl;
          fringe[3][0] += curl;
        }
        const fine = i % 3 === 1;
        if (fine)
          for (let j = 1; j < 4; j++) {
            fringe[j][1] += r() * 0.009;
            fringe[j][2] += r() * 0.007;
          }
        h.lock(fringe, fine ? 0.00048 : 0.0021 + 0.0029 * r(), fine ? 0.00041 : 0.0023, {
          cols: fine ? 4 : 6,
          rows: 16,
          light: 0.631 + 0.694 * vol,
          tip: 0.47,
        });
      }
    }
    if (long || curl) {
      // Fine, asymmetric loose locks, turning back just above the cheek.
      for (let j = 0; j < 9; j++) {
        const v = r(),
          left = sign < 0;
        const prob = 0.68 + r() * 0.44;
        const line = [
          [part, 0.148, 0.084],
          [0.056 * sign, 0.122 + 0.019 * v, 0.102],
          [(0.067 + 0.009 * v) * sign, 0.092, 0.08 + 0.018 * v],
          [(0.067 + 0.012 * v) * sign, 0.073 - 0.023 * v, 0.077 + 0.024 * v],
          [(0.075 + 0.016 * r()) * sign, 0.03 - 0.068 * v, 0.076 + 0.016 * r()],
          [(0.069 + 0.019 * v) * sign, 0.021 - 0.097 * prob + (left ? 0.042 : 0), 0.084 + 0.041 * v],
        ];
        h.lock(line, 0.00058 + r() * 0.00221, 0.00093, {
          light: 0.729 + 0.591 * r(),
          cols: 5,
          rows: 17,
          tip: 0.34,
        });
      }
    }
  }
}

function shoulderPlait(h, trim, side, scale) {
  const r = h.r;
  // Each lock passes alternately above and beneath the other two.
  function path(v, offset = 0) {
    const drift = smooth(0.103, 0.616, v);
    return vec(
      side * (0.074 + 0.023 * drift + 0.027 * sin(v * PI) - 0.01 * v) + offset,
      0.062 - 0.369 * v,
      0.032 + 0.104 * drift + 0.034 * smooth(0.45, 0.86, v) - 0.004 * smooth(0.84, 1, v)
    );
  }
  for (let j = 0; j < 3; j++) {
    for (let k = 0; k < 6; k++) {
      const line = [],
        a = k * 1.253;
      for (let i = 0; i <= 44; i++) {
        const v = i / 44,
          u = TAU * (v * 4.672 + j / 3),
          fade = scale * (1 - v * 0.43);
        const knot = path(v);
        const depth = cos(u * 2 + 0.39);
        knot.x += fade * (0.0156 * sin(u) + 0.0042 * cos(a + u));
        knot.z += fade * (0.007 * depth + 0.004 * sin(a + 0.28 * u) + 0.003);
        line.push(knot);
      }
      h.lock(line, 0.0071 * scale, 0.0058 * scale, {
        end: 0.48,
        tip: 0.4,
        axis: [0, 0, 1],
        transport: true,
        light: 0.94,
        cols: 5,
        rows: 53,
        strand: k,
      });
    }
  }
  const end = path(1);
  for (let i = 0; i < 4; i++) {
    const size = (i === 1 || i === 2 ? 0.0176 : 0.0185) * scale;
    clad(
      cyl(
        trim,
        i % 3 ? '#3b6655' : '#d19a4b',
        end.x,
        -0.301 - i * 0.0041,
        end.z + 0.004,
        size,
        size,
        0.004,
        13
      ),
      i % 3 ? dye.hide : dye.gilt
    );
  }
  for (let i = 0; i < 12; i++) {
    const a = r() * TAU,
      u0 = r();
    h.lock(
      [
        end.clone().add(vec(0.006 * sin(a), 0.011, 0.007 * cos(a))),
        end.clone().add(vec(0.013 * sin(a), -0.016, 0.011 * cos(a))),
        end.clone().add(vec(0.018 * sin(a) + side * 0.006, -0.031 - u0 * 0.022, 0.008 * cos(a))),
        end.clone().add(vec(side * 0.014 + 0.01 * sin(a), -0.051 - u0 * 0.016, 0.001 + 0.014 * cos(a))),
      ],
      0.005,
      0.003,
      { rows: 7, cols: 4, axis: [0, 0, 1] }
    );
  }
}
function headAccents(h, trim, p, t, scalp) {
  const r = h.r;
  if (p.has('lady') && t !== 'wimple' && t !== 'cowl') {
    for (const s of [-1, 1]) {
      const pendant = group(trim, s * 0.086, 0.026, 0.053);
      clad(rock(pendant, '#dfa451', 0, 0, 0, 0.0045, 0.005, 0.0034, 1), dye.gilt);
      clad(rod(pendant, '#bf8746', [0, 0, 0], [s * 0.003, -0.022, 0], 0.0011), dye.gilt);
      clad(
        rock(pendant, p.id === 5 ? '#ae2023' : '#248572', s * 0.004, -0.028, 0, 0.0048, 0.0081, 0.0048, 1),
        dye.gilt
      );
    }
  }
  if (t === 'braids' || t === 'crown') {
    const side = p.id === 1 || p.id === 14 ? -1 : 1;
    if (t === 'braids') {
      shoulderPlait(h, trim, side, p.id === 16 ? 0.991 : 0.886);
      if (p.id === 1) shoulderPlait(h, trim, -side, 0.86);
    }
    for (const s of [-1, 1]) {
      const lock = group(trim, s * 0.083, 0.094, 0.068);
      lock.rotation.y = s * 0.81;
      lock.rotation.z = s * 0.51;
      const metal = p.id === 5 ? '#d7ad5b' : '#b88446';
      for (let i = 0; i < 5; i++) {
        const j = i - 2,
          stem = group(lock, j * 0.009, 0, 0);
        stem.rotation.z = j * -0.483;
        clad(rock(stem, metal, 0, 0.009, 0, 0.004, 0.014, 0.0024, 1), dye.gilt);
        clad(rod(stem, '#492a1a', [0, -0.005, 0.002], [0, 0.019, 0.002], 0.00086, 0.0004), dye.hide);
      }
      if (p.has('flower') || p.id === 16)
        for (let i = 0; i < 5; i++) {
          const a = (TAU * i) / 5;
          const v = rock(lock, '#edce98', sin(a) * 0.0061, cos(a) * 0.0061, 0.004, 0.004, 0.007, 0.0026, 1);
          v.rotation.z = -a;
          clad(v, dye.linen);
        }
      clad(rock(lock, p.id === 5 ? '#ad1936' : '#1d836d', 0, 0, 0.006, 0.0053, 0.0071, 0.0053, 1), dye.gilt);
    }
  }
  if (p.has('beard') || p.has('moustache') || p.has('stubble') || p.id === 0) {
    const whiskers = new Tresses(p.id, copperHair[p.id]);
    const short = p.has('stubble') || p.has('moustache') || p.id === 0;
    const beard = short ? 0.001 : p.id === 8 ? 0.057 : p.id === 19 ? 0.004 : 0.019;
    const hair =
      p.id === 17 ? '#352821' : p.id === 18 ? '#211a1c' : p.id === 19 ? '#632f18' : copperHair[p.id];
    const skin = playhouse[p.id].face.geometry;
    const face = skin.attributes.position;
    // Root the beard on the reconstructed jawline, in front of the collar.
    for (const side of [-1, 1]) {
      const points =
        side < 0
          ? [234, 93, 132, 58, 172, 136, 150, 149, 176, 148, 152]
          : [454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152];
      const arc = new T.CatmullRomCurve3(points.map((i) => vec().fromBufferAttribute(face, i)));
      const jaw = new T.CatmullRomCurve3(
        points.map((i) => vec().fromBufferAttribute(skin.morphAttributes.position[0], i))
      );
      for (let j = 0; j < 78; j++) {
        const u = j / 77,
          a = arc.getPoint(u),
          l = beard * (0.53 + 0.49 * u) * (0.413 + 0.774 * r());
        const b = a.clone().add(vec((r() - 0.34) * 0.008, -0.002, 0.001 + 0.002 * r()));
        const follow = jaw.getPoint(u);
        whiskers.lock(
          [
            a.clone().add(vec(-side * 0.004, 0.019, 0.001)),
            b,
            b.clone().add(vec(-side * 0.004, -l * 0.61, 0.009 * u)),
            b.clone().add(vec((r() - 0.5) * 0.006, -l, 0.001 * u)),
          ],
          0.001 + 0.003 * r(),
          0.002,
          { color: hair, follow, rows: 6, cols: 4, light: 0.756 + 0.42 * r(), axis: [0, 0, 1] }
        );
      }
    }
    whiskers.bake(scalp);
  }
}

function sunDiadem(parent) {
  // Pivot each palmette around the elliptical band, with the stones in
  // relief, so that the openwork still reads from the side.
  const metal = '#e9b451',
    bronze = '#986230';
  for (let j = 0; j < 4; j++) {
    const rad = 0.102 + (j % 2) * 0.003;
    const a = cyl(
      parent,
      j % 2 ? metal : bronze,
      0,
      0.126 + j * 0.008,
      0,
      rad,
      rad,
      j % 2 ? 0.004 : 0.014,
      48,
      1.126
    );
    clad(a, dye.gilt);
  }
  for (let i = 0; i < 16; i++) {
    const a = (i * TAU) / 16,
      petal = group(parent, sin(a) * 0.103, 0.139, cos(a) * 0.117);
    petal.rotation.y = a;
    petal.rotation.x = -0.063 * cos(a);
    const h = i === 0 ? 0.066 : i % 2 ? 0.029 : 0.047;
    for (const s of [-1, 1]) {
      const start = [0, -0.012, 0.004],
        edge = [s * 0.013, 0.009, 0.002],
        tip = [0, h, 0.001];
      clad(rod(petal, metal, start, edge, 0.0026), dye.gilt);
      clad(rod(petal, metal, edge, tip, 0.0026, 0.0017), dye.gilt);
      const leaf = rock(petal, bronze, s * 0.007, 0.012, -0.001, 0.005, h * 0.56, 0.003, 1);
      leaf.rotation.z = -s * 0.351;
      clad(leaf, dye.gilt);
      clad(rock(petal, metal, s * 0.016, -0.006, 0.003, 0.0027), dye.gilt);
    }
    clad(rock(petal, metal, 0, h * 0.312, 0.006, 0.009, h * 0.459, 0.0045, 1), dye.gilt);
    clad(
      rock(petal, i % 2 ? '#ded2ab' : '#971629', 0, h * 0.283, 0.01, 0.006, h * 0.281, 0.0036, 1),
      dye.gilt
    );
    clad(rock(petal, '#d4ac6b', 0, h, 0.001, 0.0035), dye.gilt);
  }
}

function travelHat(parent, h, p, t, scalp) {
  const cap = group(scalp, 0, 0.121, -0.003);
  cap.rotation.set(0.039, 0, 0.056);
  const trim = group(parent);
  trim.position.copy(cap.position);
  trim.quaternion.copy(cap.quaternion);
  const straw = t === 'straw',
    fur = p.id === 19,
    flop = p.id === 2;
  const tone = straw ? '#ab8754' : fur ? '#4a271f' : flop ? '#344636' : '#473125';
  const cut = new Garment();
  cut.cut(80, 28, 1, tone, (a, v) => {
    const swell = 0.114 * sqrt(1 - v * v);
    const r = swell * (1 - 0.106 * sin(PI * v) * (straw ? 1 : -1)) + 0.002 * cos(9 * a + v) * sin(PI * v);
    const x = sin(a) * r + (flop ? 0.041 : -0.026) * v;
    return [
      x,
      v * (flop ? 0.084 : straw ? 0.109 : 0.096) + 0.008 * sin(4 * a + 1) * sin(PI * v),
      cos(a) * 1.174 * r,
      0.688 + 0.256 * v + 0.077 * cos(8 * a + v),
    ];
  });
  cut.cut(86, 19, straw ? 1 : 3, straw ? tone : flop ? '#32211c' : '#291a16', (a, v) => {
    const edge = sin(PI * v * 0.823);
    const r = 0.095 + (straw ? 0.107 : flop ? 0.028 : 0.034) * edge;
    const lift = straw ? 0.014 * (sin(3 * a + 1) + cos(a)) : 0.003 * sin(5 * a);
    return [
      sin(a) * r,
      (straw ? 0.018 : 0.042) * (v - 0.12) + lift * edge,
      cos(a) * r * (straw ? 1.099 : 1.188),
      0.801 + 0.198 * edge,
    ];
  });
  cut.attach(cap);
  const r = h.r;
  if (fur || p.id === 23) {
    for (let i = 0; i < 147; i++) {
      const a = (TAU * i) / 147;
      const curve = [];
      for (let j = 0; j <= 5; j++) {
        const w = j / 5,
          d = a + 0.043 * w + 0.048 * r(),
          radius = 0.122 + 0.012 * sin(w * 2.783) + 0.002 * r();
        curve.push([
          radius * sin(d),
          0.148 + 0.01 * sin(a) + 0.026 * (1 - w) - 0.046 * w + 0.012 * r(),
          radius * 1.149 * cos(d),
        ]);
      }
      h.lock(curve, 0.009, 0.006, {
        rows: 7,
        cols: 5,
        color: i % 7 ? '#4c3020' : '#6b4931',
        light: 0.5 + 0.806 * r(),
        tip: 0.17,
      });
    }
  }
  if (flop || straw) {
    const pin = group(trim, 0.089, 0.022, 0.095);
    pin.rotation.y = 1.016;
    clad(rock(pin, '#bd7b35', 0, 0, 0.008, 0.014, 0.014, 0.006, 1), dye.gilt);
    for (let i = 0; i < 2; i++) {
      const spine = group(pin);
      spine.rotation.z = -0.617 - i * 0.503;
      clad(rod(spine, '#a2713b', [0, 0, 0.002], [0, 0.131, 0.003], 0.0019, 0.001), dye.gilt);
      for (let j = 0; j < 17; j++) {
        const y = j / 16;
        const d = 0.014 * sin(0.524 + y * 2.579);
        for (const side of [-1, 1])
          clad(
            rod(
              spine,
              j % 3 ? '#8e7150' : '#d5b579',
              [0, 0.024 + 0.108 * y, 0.002],
              [d * side, 0.039 + 0.102 * y, 0.003],
              0.0033,
              0.001
            ),
            dye.weave
          );
      }
    }
  }
}
function hoodSeam(scalp, c, pts, rows, count, p) {
  const start = rows * (count + 1);
  // A velvet facing turned over the outer shell. Sampling the same closed
  // edge for both sides avoids gaps between separate trim segments.
  const path = [];
  for (let i = 0; i < count; i++) path.push(vec(...pts.slice((start + i) * 3, (start + i) * 3 + 3)));
  const line = new T.CatmullRomCurve3(path, true);
  const cut = new Garment();
  const v0 = vec(),
    tangent = vec(),
    lateral = vec(),
    towards = vec();
  const base = p.id === 3 ? '#5b283b' : p.id === 8 ? '#332c26' : shade(c, 0.787);
  cut.cut(146, 18, 1, base, (a, v) => {
    line.getPoint(a / TAU, v0);
    line.getTangent(a / TAU, tangent);
    towards.set(v0.x, v0.y - 0.061, 0.095).normalize();
    lateral.crossVectors(tangent, towards).normalize();
    towards.crossVectors(lateral, tangent).normalize();
    const r = 0.0096 + 0.0013 * sin(a * 13);
    v0.addScaledVector(lateral, r * cos(v * TAU)).addScaledVector(towards, r * sin(v * TAU));
    return [v0.x, v0.y, v0.z, 0.746 + 0.248 * sin(v * TAU) + 0.082 * sin(a * 123)];
  });
  cut.cut(138, 10, 1, p.id === 3 ? '#cc8754' : '#a37e4a', (a, v) => {
    line.getPoint(a / TAU, v0);
    line.getTangent(a / TAU, tangent);
    towards.set(v0.x, v0.y - 0.061, 0.095).normalize();
    lateral.crossVectors(tangent, towards).normalize();
    towards.crossVectors(lateral, tangent).normalize();
    v0.addScaledVector(lateral, 0.0015 * cos(v * TAU) + 0.0031).addScaledVector(
      towards,
      0.0015 * sin(v * TAU) + 0.0088 + 0.0013 * sin(a * 13)
    );
    return [v0.x, v0.y, v0.z, 0.9 + 0.224 * cos(a * 69)];
  });
  cut.attach(scalp);
}

// Keep the same person in frame as they pass from conversation distance
// into the street. Reducing whole parametric rows keeps the silhouette and
// UV seams; welding hair to adjacent ribbons would tear during speech.
const streetGeometry = new WeakMap();
function thinGrid(out, start, w, h, stride, around) {
  for (let j = 0; j < h; j += stride) {
    const row = start + j * (w + 1),
      next = start + min(h, j + stride) * (w + 1);
    for (let i = 0; i < w; i += around) {
      const x = min(i + around, w);
      out.push(row + i, next + i, next + x, row + i, next + x, row + x);
    }
  }
}
function shareStreetShape(g, indices) {
  if (!indices.length) return;
  const thin = new T.BufferGeometry();
  for (const [k, attr] of Object.entries(g.attributes)) thin.setAttribute(k, attr);
  thin.setIndex(indices);
  thin.userData.shared = true;
  thin.morphTargetsRelative = g.morphTargetsRelative;
  thin.morphAttributes = g.morphAttributes;
  streetGeometry.set(g, thin);
}
function wardrobeLevels(...pieces) {
  const kit = [];
  for (const part of pieces) {
    if (part)
      part.traverse((o) => {
        if (!o.isMesh) return;
        const street = streetGeometry.get(o.geometry);
        if (street) kit.push([o, o.geometry, street]);
      });
  }
  let small = false;
  return (d) => {
    const limit = lowDetail ? 2.97 : 4.88;
    const next = small ? d > limit - 0.586 : d > limit + 0.586;
    if (next === small) return;
    small = next;
    for (const [o, full, street] of kit) o.geometry = small ? street : full;
  };
}
