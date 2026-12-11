'use strict';
// Original landscape. The distant valley is painted into a single canvas, leaving
// the GPU free for the lit character, rocks and moving vegetation in front.
function paintValley() {
  const c = $('vista'),
    ctx = c.getContext('2d'),
    random = rng(762);
  c.width = 2400;
  c.height = 1350;
  ctx.scale(1.25, 1.25);
  const range = (a, b) => mix(a, b, random());
  function fill(color, x, y, w, h) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  function grad(y, h, ...colors) {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }
  function glow(x, y, r, ...colors) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c));
    fill(g, x - r, y - r, r * 2, r * 2);
  }
  function poly(color, points) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
    ctx.fill();
  }
  function stroke(color, width, pts) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.stroke();
  }
  const noiseTable = Float32Array.from({ length: 65536 }, random);
  function value(x, y) {
    let u = floor(x),
      v = floor(y),
      i = (u + 256 * v) & 65535,
      a = x - u,
      b = y - v;
    return mix(
      mix(noiseTable[i], noiseTable[(i + 1) & 65535], a),
      mix(noiseTable[(i + 256) & 65535], noiseTable[(i + 257) & 65535], a),
      b,
    );
  }
  function fractal(x, y) {
    let v = 0;
    for (let k = 0; k < 6; k++) {
      v += (value(x, y) - 0.5) / 2 ** k;
      x = x * 2.04 + 83;
      y = y * 2.03 - 47;
    }
    return v;
  }
  fill(grad(0, 565, '#347e95', '#76acb3', '#ffd69c', '#fff0bd'), 0, 0, 1920, 1080);
  glow(823, 306, 680, '#fff9caff', '#ffdd9cd0', '#ffd89855', '#ffcc8800');
  const cl = canvas(1600, 445),
    ct = cl.getContext('2d'),
    im = ct.createImageData(1600, 445);
  for (let y = 0; y < 445; y++)
    for (let x = 0; x < 1600; x++) {
      const v = fractal(x / 150, y / 56 + 45),
        w = fractal(x / 250 + 24, y / 122);
      let d = v * 0.58 + w * 0.69 + 0.11 * sin(y * 0.053) - 0.038,
        i = (x + y * 1600) * 4;
      let light = clamp(0.96 - d * 0.87 + v * 0.12, 0.06, 1);
      im.data[i] = mix(134, 255, light);
      im.data[i + 1] = mix(164, 232, light);
      im.data[i + 2] = mix(185, 183, light);
      im.data[i + 3] = smooth(-0.08, 0.12, d) * 211;
    }
  ct.putImageData(im, 0, 0);
  ctx.drawImage(cl, 0, 0, 1920, 534);
  glow(823, 297, 316, '#fffdeeff', '#ffedafab', '#ffcf7800');
  glow(823, 297, 104, '#fffef6', '#fffde9', '#fff1ae00');
  ctx.fillStyle = '#fffef1';
  ctx.beginPath();
  ctx.arc(823, 297, 38, 0, TAU);
  ctx.fill();
  function rangeLayer(id, base, high, back, shadow, snow) {
    const tops = [];
    let y = base,
      points = [];
    const fn = (x) =>
      base -
      high *
        (0.45 +
          0.21 * sin(x * 0.013 + id) +
          0.65 * fractal(x * 0.004, id * 12.643) +
          0.09 * fractal(x * 0.045, id * 33));
    for (let x = 0; x <= 1922; x += 2) {
      y = fn(x);
      tops.push(y);
      points.push(x, y);
    }
    poly(grad(base - high, high * 1.52, ...back), [...points, 1922, 900, 0, 900]);
    ctx.save();
    ctx.clip();
    for (let x = 0; x < 1920; x += 2) {
      const y = tops[x / 2],
        l = tops[x / 2 + 1] - y;
      if (l > 0) {
        const dx = range(18, 157),
          dy = range(0.43, 1.13) * high;
        poly(shadow, [x, y, x + range(3, 24), y + 9, x + dx, y + dy, x + dx * 0.47 - 7, y + dy * 0.44]);
      }
      if (snow && y < base - high * 0.63) {
        const h = (base - high * 0.47 - y) * range(0.17, 0.57);
        poly(l > 0 ? '#fff1c529' : '#fff0c868', [
          x - 2,
          y + 3,
          x + 2,
          y - 4,
          x + 13 + h * 0.5,
          y + h * 0.61,
          x + 6,
          y + 10,
          x - 10,
          y + h * 0.63,
        ]);
      }
    }
    ctx.restore();
  }
  rangeLayer(11, 512, 294, ['#7b8a9d', '#d6b9a6', '#ffe0a8'], '#4c627014', true);
  rangeLayer(7, 565, 215, ['#597b87', '#a09c97', '#f9d79e'], '#2b425512', true);
  rangeLayer(3, 626, 174, ['#54757b', '#8e9891', '#f5d79c'], '#233d4a10', false);
  glow(823, 310, 493, '#fff6c0d3', '#ffcc748a', '#ffe9ad00');
  function pine(x, y, h, color, full = 1, lean = 0) {
    const w = h * range(0.097, 0.19) * full;
    ctx.save();
    ctx.translate(x, y);
    ctx.transform(1, 0, lean, 1, 0, 0);
    fill(color, -w * 0.097, -h, w * 0.19, h);
    const pts = [0, -h];
    let branches = h < 80 ? 6 : h < 210 ? 12 : 22;
    for (let s of [-1, 1]) {
      let side = [];
      for (let j = 1; j <= branches; j++) {
        const v = j / branches,
          t = (-1 + 0.85 * v) * h,
          d = w * (0.14 + v * 0.91) * range(0.63, 1.11);
        if (h > 105)
          side.push(s * d * 0.46, t - h * 0.06, s * d * 0.86, t - h * 0.01, s * d * 0.57, t - h * 0.013);
        side.push(s * d, t, s * d * 0.275, t - h * 0.012);
        if (h > 150) {
          for (let i = 0; i < 6; i++) {
            const q = range(0.24, 1),
              a = d * s * q,
              b = t - (1 - q) * h * 0.093;
            poly(color, [
              a - d * s * 0.15,
              b - 13,
              a,
              b - 8,
              a + range(0.03, 0.23) * s * d,
              b + range(0, 19),
              a,
              b + 4,
            ]);
          }
        }
      }
      poly(color, [0, -h, ...side, 0, -h * 0.13]);
    }
    ctx.restore();
  }
  for (let i = 0; i < 4; i++) {
    const fn = (x) =>
      559 + 49 * i + 62 * fractal(x / 417, i * 1.39 + 9) + 21 * sin(x * 0.008 + i) - abs(x - 930) * 0.154;
    const color = ['#74887d', '#516e68', '#385c57', '#21474a'][i],
      pts = [];
    for (let x = -1; x <= 1930; x += 3) {
      let y = fn(x);
      pts.push(x, y);
      pine(x, y + 2, range(5, 28) + 5 * i, color);
    }
    poly(grad(414 + i * 65, 280, color, '#b6b68a'), [...pts, 1930, 1080, 0, 1080]);
    fill(grad(500 + 44 * i, 181, '#ffd78e00', '#ffdc936a', '#ffdf9200'), 0, 500 + 44 * i, 1920, 181);
  }
  // The river is built from banks at successive depths, with broken specular glints.
  const river = (t) => 1037 - 273 * t + sin(t * 16 - 0.38) * (53 + t * 139),
    width = (t) => 10 + 211 * t * t;
  for (let i = 0; i < 510; i++) {
    const t = i / 509,
      y = 607 + i,
      x = river(t),
      w = width(t),
      v = sin(t * 21);
    fill(i < 86 ? '#b7a968' : i < 176 ? '#949950' : '#737d41', x - w - 59, y, w * 2 + 136, 2);
    fill(i < 81 ? '#ffdd93' : i < 220 ? '#a3c1ae' : '#669da5', x - w, y, 2 * w, 2);
    for (let j = 0; j < 4; j++)
      fill(
        random() < 0.58 ? '#ffedbca3' : '#fff9d8c9',
        x + w * range(-1, 0.95),
        y,
        range(2, 22),
        range(0.3, 1.4),
      );
  }
  for (let i = 0; i < 3400; i++) {
    const t = random(),
      y = 621 + 460 * t,
      x = river(t) + (width(t) + range(13, 576)) * (random() > 0.5 ? 1 : -1);
    const color = t < 0.18 ? '#626f4a' : t < 0.5 ? '#425d42' : '#22423a';
    pine(x, y, range(0.21, 1.47) * (11 + 68 * t), color);
  }
  // Sun Palace, built in receding tiers.
  const X = 1042,
    Y = 526;
  const cliff = [
    X - 205,
    Y + 76,
    X - 157,
    Y + 45,
    X - 140,
    Y + 15,
    X - 88,
    Y + 4,
    X - 63,
    Y - 11,
    X + 78,
    Y - 18,
    X + 125,
    Y + 2,
    X + 160,
    Y + 28,
    X + 223,
    Y + 78,
  ];
  poly(grad(Y - 26, 155, '#88735a', '#494e47', '#7b8054'), [...cliff, X + 266, Y + 114, X - 147, Y + 115]);
  for (let j = 0; j < 160; j++) {
    let x = range(-148, 155),
      y = Y - 11 + abs(x) * 0.26 + range(-12, 49);
    poly(random() > 0.55 ? '#383e3f66' : '#b4997270', [
      X + x,
      y,
      X + x + range(7, 38),
      y + 4,
      X + x + range(-6, 28),
      y + range(42, 94),
    ]);
  }
  function tower(x, y, w, h, roof, distant = false, flag = false) {
    const base = y - h,
      a = x - w * 0.5,
      light = distant ? '#d5b78d' : '#ffe4ab',
      side = distant ? '#867a6b' : '#93735b',
      dark = distant ? '#646463' : '#534a45';
    fill(side, a, base, w, h);
    fill(light, a, base, w * 0.37, h);
    fill('#c8a47a', a + w * 0.37, base, w * 0.23, h);
    fill('#493d3780', a + w * 0.87, base, w * 0.13, h);
    for (let k = 0; k < h - 13; k += 21) {
      for (let i = 0; i < 3; i++) {
        let wx = a + w * (0.17 + i * 0.31),
          wy = base + k + 7;
        fill(i === 0 ? '#91684b' : dark, wx, wy, w * 0.084, 8);
        poly(dark, [wx, wy, wx + w * 0.042, wy - 3, wx + w * 0.084, wy]);
      }
    }
    for (let k of [0, h * 0.6, h * 0.84]) {
      fill(side, a - 2, base + k, w + 4, 3);
      fill(light, a - 2, base + k, w * 0.53, 2);
      fill('#4537336b', a, base + k + 3, w, 2);
    }
    if (roof) {
      const t = base - roof;
      poly(distant ? '#685b57' : '#3c5159', [
        a - 5,
        base + 1,
        x - 4,
        t + roof * 0.35,
        x,
        t,
        x + 5,
        t + roof * 0.44,
        x + w * 0.55 + 3,
        base + 1,
      ]);
      poly('#a77049', [a - 5, base + 1, x - 3, t + roof * 0.35, x, t, x - 2, base - 6]);
      poly('#e6ad65', [a - 5, base + 1, x - 4, t + roof * 0.35, x, t, x - 4, t + roof * 0.51]);
      fill('#825437', x - 0.62, t - 14, 1.24, 16);
      if (flag) {
        poly('#ad3825', [
          x,
          t - 14,
          x + 13,
          t - 14,
          x + 25,
          t - 11,
          x + 42,
          t - 13,
          x + 28,
          t - 6,
          x + 14,
          t - 7,
          x,
          t - 4,
        ]);
        fill('#ffe388', x - 1, t - 16, 2, 3);
      }
    } else for (let i = 0; i < 5; i++) fill(i < 2 ? light : side, a - 2 + (i * w) / 4, base - 5, w * 0.17, 6);
  }
  for (let i = 0; i < 32; i++) {
    let x = range(-103, 116),
      h = range(52, 119) - abs(x) * 0.21;
    tower(X + x, Y, range(11, 23), h, range(13, 52), true);
  }
  for (let [x, y, w, h, r, fl] of [
    [-42, -27, 23, 118, 64, 0],
    [37, -19, 23, 118, 63, 0],
    [0, -44, 37, 128, 90, 1],
    [-85, -1, 19, 100, 55, 1],
    [75, -14, 21, 89, 71, 0],
    [2, -10, 75, 94, 0, 0],
    [-23, -15, 21, 108, 56, 0],
    [29, -7, 17, 102, 42, 0],
    [2, -12, 31, 91, 57, 1],
    [-54, 0, 22, 77, 43, 0],
    [56, 1, 27, 79, 37, 1],
  ])
    tower(X + x, Y + y, w, h, r, false, !!fl);
  for (let i = -3; i <= 3; i++) tower(X + 36 * i, Y + 6, 37, 33 - abs(i) * 2, 0);
  for (let i = -3; i <= 3; i++)
    tower(X + 38 * i, Y + 7, 18, 53 - abs(i) * 3, abs(i) % 2 ? 27 : 0, false, i === 3);
  ctx.fillStyle = '#3f3635';
  ctx.beginPath();
  ctx.arc(X, Y - 12, 9, PI, TAU);
  ctx.fill();
  fill('#3f3635', X - 9, Y - 12, 18, 22);
  stroke('#c6a876', 8, [X, Y + 8, X - 22, Y + 23, X + 36, Y + 49, X + 55, Y + 73]);
  for (let j = 0; j < 610; j++) {
    let x = range(-292, 238),
      y = Y + range(8, 103) + min(42, abs(x) * 0.11);
    if (abs(x) < 45 || (y > 622 && x < 0)) continue;
    pine(X + x, y, range(10, 47), ['#304842', '#455745', '#575e3f', '#837b40'][j % 4]);
  }
  glow(836, 428, 412, '#ffdd9585', '#ffdd9000');
  fill(grad(512, 210, '#ffda8500', '#ffd3754b', '#fff29200'), 0, 512, 1920, 210);
  for (let j = 0; j < 30; j++) {
    let x = range(392, 792),
      y = range(644, 833);
    pine(x, y, range(78, 313), '#163936', 1.11);
  }
  for (let j = 0; j < 36; j++)
    pine(range(1332, 2077), range(701, 974), range(177, 542), j % 2 ? '#123638' : '#214743', 1.23);
  for (let [x, y, h] of [
    [1657, 901, 610],
    [1808, 880, 887],
    [1900, 952, 1150],
    [1622, 965, 502],
    [666, 950, 580],
    [492, 1030, 1093],
    [104, 1131, 1255],
  ])
    pine(x, y, h, '#0b292c', 1.19, 0.034);
  for (let i = 0; i < 16; i++) {
    const x = range(699, 946),
      y = range(160, 255) + sin(x * 0.021) * 29,
      w = range(4, 13);
    poly('#43433d', [
      x - w,
      y - 2,
      x - w * 0.4,
      y - 1,
      x,
      y + 3,
      x + w * 0.59,
      y - 2,
      x + w,
      y - 2,
      x + w * 0.51,
      y,
      x,
      y + 6,
      x - w * 0.4,
      y + 1,
    ]);
  }
  glow(771, 508, 341, '#ffe79870', '#ffe79800');
}

class MenuView {
  constructor() {
    paintValley();
    $('vista').hidden = false;
    this.root = group(scene);
    this.id = -1;
    this.angle = 0;
    this.aim = 0;
    const r = rng(797),
      range = (a, b) => mix(a, b, r()),
      p = this.root;
    p.add(new T.HemisphereLight(0xfff5ef, 0x737b91, 1.52));
    let key = new T.DirectionalLight(0xffe495, 3.22);
    key.position.set(-3, 4, -2);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.2, far: 13 });
    key.shadow.normalBias = 0.005;
    key.shadow.bias = -0.0004;
    p.add(key);
    this.sun = key;
    let rim = new T.DirectionalLight(0xffb351, 3.13);
    rim.position.set(-3, 1, -5);
    p.add(rim);
    let cool = new T.DirectionalLight(0xb2ddff, 0.819);
    cool.position.set(2, 1, 2);
    p.add(cool);
    const floorGroup = group(p);
    for (let j = 0; j < 103; j++) {
      let x = range(-2.2, 3),
        z = range(-1.3, 1.49),
        s = range(0.17, 0.75),
        y = -0.145 - 0.079 * x * x - 0.158 * z * z;
      let b = rock(
        floorGroup,
        ['#3c4140', '#5b5650', '#515152', '#313735', '#343934'][j % 5],
        x,
        y - 0.41 * s,
        z,
        s,
        s * 0.476,
        s * 0.83,
      );
      b.rotation.set(range(-0.21, 0.21), range(0, 6), range(-0.24, 0.24));
    }
    lathe(
      floorGroup,
      '#504b43',
      [
        [-0.7, 1.44, 1.21],
        [-0.153, 1.146, 0.96],
        [-0.036, 0.79, 0.651],
      ],
      9,
    );
    for (let j = 0; j < 860; j++) {
      const x = range(-2.37, 2.4),
        z = range(-0.77, 1.5),
        y = -0.145 - 0.079 * x * x - 0.155 * z * z;
      if ((abs(x) < 0.53 && z < 0.78) || (x < -0.91 && r() < 0.36)) continue;
      const h = range(0.074, 0.547),
        color = ['#9a9b39', '#36532e', '#b77624', '#6a742a', '#334725'][j % 5];
      for (let k = 0; k < 6; k++) {
        let u = x + range(-0.07, 0.07),
          v = z + range(-0.057, 0.057);
        faces(floorGroup, color, [
          [u, y, v],
          [u + 0.027, y, v],
          [u + range(-0.16, 0.05), y + h * r(), v + range(-0.14, 0.14)],
        ]);
      }
      if (r() > 0.91) {
        rod(floorGroup, '#696429', [x, y, z], [x - 0.069, y + h, z], 0.005);
        for (let k = 0; k < 5; k++)
          rock(
            floorGroup,
            j % 2 ? '#ffb41b' : '#fff2bf',
            x - 0.069 + 0.022 * cos(1.256 * k),
            y + h + 0.021 * sin(1.256 * k),
            z,
            0.016,
            0.018,
            0.019,
          );
      }
    }
    bake(floorGroup);
    const contact = shadow(p, 1.61, 1.09);
    contact.position.y = -0.027;
    const b = new T.BufferGeometry(),
      pts = [];
    this.dust = [];
    for (let j = 0; j < 96; j++) {
      let x = range(-2.3, 1.29),
        y = range(-0.4, 2.59),
        z = range(0.26, 2.41);
      this.dust.push([x, y, z, r()]);
      pts.push(x, y, z);
    }
    b.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
    const pm = new T.PointsMaterial({
      map: blob,
      size: 0.034,
      color: 0xffca53,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    });
    this.motes = new T.Points(b, pm);
    p.add(this.motes);
    this.select(0);
    this.resize();
  }
  select(id) {
    if (this.id === id) return;
    if (this.actor) this.actor.root.removeFromParent();
    this.actor = makeActor(id, true);
    this.root.add(this.actor.root);
    this.actor.root.rotation.y = -2.38;
    this.id = id;
    this.since = clock;
    this.angle = this.aim = 0;
  }
  resize() {
    let ratio = W / H,
      mobile = ratio < 0.75;
    camera.position.set(0, 1.375, 4.7);
    camera.lookAt(0, 1.15, 0);
    camera.fov = mobile ? 56 : 36;
    let dx = ratio < 0.75 ? 0.177 : ratio < 1.2 ? 0.261 : 0.241;
    camera.setViewOffset(W, H, -W * dx, H * (mobile ? 0.209 : -0.016), W, H);
    camera.updateProjectionMatrix();
    $('vista').style.objectPosition = mobile ? '50% 50%' : ratio < 1.2 ? '56% center' : 'center';
  }
  update(t, dt) {
    let g = this.actor.root;
    this.angle = mix(this.angle, this.aim, 1 - Math.exp(-9 * dt));
    g.rotation.y = -2.532 + this.angle - 0.45 * Math.exp((this.since - t) * 6);
    g.position.y = -0.053;
    this.actor.portrait(t);
    let a = this.motes.geometry.attributes.position;
    this.dust.forEach(([x, y, z, s], i) =>
      a.setXYZ(
        i,
        x + 0.086 * sin(t * 0.83 + i),
        y + 0.159 * sin(s + t * 0.72 + i * 11),
        z + 0.321 * sin(t * 0.68 + i),
      ),
    );
    a.needsUpdate = true;
  }
  dispose() {
    this.sun.shadow.dispose();
    this.motes.material.dispose();
    disposeTree(this.root);
    $('vista').hidden = true;
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
}
