'use strict';
function hangLight(c, x, y, z, w, H) {
  const lamp = fitShell(c.root, 'light', x, y, z, w, H, w);
  const fire = group(c.root, x, y, z);
  const bob = group(c.root, x, y + H, z);
  for (let i = 0; i < 8; i++) {
    const a = (i * PI) / 4,
      r = i % 2 ? 0.439 : 0.438;
    const dx = (i % 2 ? 0.346 * Math.sign(sin(a)) : r * sin(a)) * w;
    const dz = (i % 2 ? 0.268 * Math.sign(cos(a)) : r * cos(a)) * w;
    const flame = kindle(fire, dx, 0.254 * H, dz, 0.098 * w, 0.218 * w, 'torch', i * 0.53 + z * 1.1);
    flame.children[1].scale.setScalar(0.381 * w);
  }
  const chain = c.kind === 'castle' ? 11.2 - y - H : 5.641 - y - H;
  if (chain > 0.027) {
    for (let i = 0; i < Math.ceil(chain / 0.163); i++) {
      const link = mesh(
        bob,
        geo('linkSmall', () => new T.TorusGeometry(0.071, 0.017, 6, 11)),
        '#564330',
        0,
        i * 0.163,
        0
      );
      link.scale.y = 1.617;
      link.rotation.y = (i * PI) / 2;
    }
    tailored(bob, dye.plate);
  }
  const light = c.glow(x, y + 0.184 * H, z, '#f6af5c', w * 1.424, 0.19);
  c.dynamic.push((t) => {
    const yaw = 0.036 * sin(t * 0.573 + z);
    lamp.rotation.y = fire.rotation.y = yaw;
    fire.visible = dist(c.g.p, fire.position) < (lowDetail ? 7 : 18);
    light.visible = dist(c.g.p, fire.position) < 23;
  });
}
function archedGlass(c, x, y, z, turn = 0, scale = 1) {
  const outer = group(c.bakeRoot, x, y, z);
  outer.rotation.y = turn;
  outer.scale.setScalar(scale);
  const tall = c.kind === 'castle',
    shade = c.door.f === 2;
  const frame = tall ? '#91806b' : '#34281f';
  const material = tall ? inlay.sandstone : inlay.beam;
  const rim = (a, b, w) => clad(rod(outer, frame, a, b, w, w, 8), material);
  for (let s of [-1, 1]) rim([s * 0.788, -1.171, 0.036], [s * 0.788, 0.609, 0.036], 0.116);
  for (let j = 0; j < 12; j++) {
    const arch = (k) => [0.79 * cos((k * PI) / 12), 0.591 + 0.817 * sin((k * PI) / 12), 0.042];
    rim(arch(j), arch(j + 1), 0.113);
  }
  for (let j = -2; j <= 2; j++) {
    const x = j * 0.329;
    rim([x, -1.061, 0.13], [x, 0.553 + sqrt(0.713 ** 2 - x * x), 0.13], 0.027);
  }
  for (const y of [-1.114, 0.571]) rim([-0.87, y, 0.143], [0.87, y, 0.143], 0.096);
  const glass = roomPaint(
    c,
    `
    vec2 p=(at-.5)*vec2(1.558,2.461);
    if(p.y>.481&&length(p-vec2(0.,.481))>.75)discard;
    vec3 tint=texture2D(brush,p*.391).rgb;
    vec2 angles=vec2(p.x*6.284+p.y*4.771,p.x*6.284-p.y*4.771);
    vec2 tile=abs(fract(angles)-.5);
    float wire=smoothstep(.037,.071,min(tile.x,tile.y));
    float raindrop=smoothstep(.164,.712,tint.g+.09*sin(tint.b*65.2));
    vec3 glass=mix(vec3(` +
      (shade ? '.163,.024,.013' : '.237,.321,.389') +
      `),vec3(` +
      (shade ? '1.014,.266,.069' : '1.152,1.122,.986') +
      `),tint.r*.51+.44*raindrop);
    float night=` +
      (shade ? '.091' : 'daylight') +
      `;
    float centre=1.-.36*abs(p.x);
    vec3 stained=mix(vec3(.033,.041,.046),glass,wire);
    gl_FragColor=vec4(stained*centre*(.157+night*1.113),.982);
 `
  );
  const face = panelLight(
    c,
    glass,
    x + 0.082 * scale * sin(turn),
    y + 0.102 * scale,
    z + 0.082 * scale * cos(turn),
    1.53 * scale,
    2.46 * scale,
    0,
    turn
  );
  const glow = c.glow(
    x + 0.38 * sin(turn),
    y,
    z + 0.38 * cos(turn),
    shade ? '#ff913a' : '#e7e9d3',
    2.89 * scale,
    0.172
  );
  c.dynamic.push(() => {
    glow.visible = shade || climate.light.value > 0.18;
  });
}
function roseWindow(c, y, z, f) {
  const frame = group(c.bakeRoot, 0, y, z);
  const back = group(c.root, 0, y, z + 0.125);
  for (const r of [2.276, 2.441, 0.811, 0.627]) {
    const rim = mesh(frame, new T.TorusGeometry(r, r > 1 ? 0.11 : 0.051, 8, 66), '#7d603f', 0, 0, 0.173);
    clad(rim, inlay.sandstone);
  }
  for (let j = 0; j < 12; j++) {
    const a = group(frame);
    a.rotation.z = (j * TAU) / 12;
    const rim = mesh(
      a,
      geo('lead', () => new T.TorusGeometry(0.421, 0.042, 6, 22)),
      '#634535',
      0,
      1.497,
      0.189
    );
    rim.scale.y = 1.85;
    rod(a, '#91785b', [0, 0.158, 0.143], [0, 2.425, 0.143], 0.021);
  }
  const color = panels[f];
  const windowPane = new T.MeshBasicMaterial({ color: '#957b59', map: color });
  windowPane.userData.dispose = false;
  const canvasMesh = mesh(back, new T.CircleGeometry(2.384, 69), windowPane);
  canvasMesh.castShadow = false;
  canvasMesh.receiveShadow = false;
  c.dynamic.push((t) => {
    const v = f === 2 ? 0.533 + 0.04 * sin(t * 2.341) : 0.249 + 0.82 * climate.light.value;
    windowPane.color.setRGB(v * 1.178, v * 1.016, v * 0.863);
  });
  c.releases ??= [];
  c.releases.push(windowPane);
  c.glow(0, y, z + 0.552, c.door.f === 2 ? '#ff8e59' : '#ffcf8e', 4.889, 0.14);
}
function chamberProps(c, s) {
  const groupRoot = group(c.root),
    p = group(c.bakeRoot);
  const wood = '#58453a';
  const decor = (key, x, y, z, w, h, d, yaw = 0) => fitShell(groupRoot, key, s * x, y, z, w, h, d, yaw * s);
  const q = group(groupRoot, s * 4.5, 0, -6.531);
  q.scale.x = s;
  // A double bay of old wood, bound spines, gutters between shelves.
  const r = rng(22317 + c.door.f);
  for (let j of [-1, 1]) {
    const x = 0.714 * j;
    fitShell(q, 'shelf', x, 0.006, 0, 1.423, 2.926, 0.766);
    for (let k = 0; k < 5; k++) {
      const y = 0.18 + 0.541 * k;
      const base = group(p, s * (x + 4.496), y, -6.412);
      let xx = -0.571;
      while (xx < 0.566) {
        const w = 0.077 + r() * 0.121,
          h = 0.227 + r() * 0.224;
        const tone = ['#602821', '#735137', '#4e4e3e', '#423835', '#3f2413', '#6a523e'][floor(r() * 6)];
        clad(box(base, tone, xx + w * 0.5, h * 0.5, 0.06, w - 0.006, h, 0.364), inlay.weave);
        for (let n of [-1, 1])
          box(base, '#a27c44', xx + w * 0.5, h * (0.517 + 0.327 * n), 0.257, w - 0.012, 0.012, 0.017);
        xx += w;
        if (r() < 0.043) break;
      }
    }
  }
  decor('chair', 5.476, 0.011, 1.849, 0.726, 1.406, 0.714, -1.473);
  decor('chair', 5.484, 0.01, 0.46, 0.706, 1.294, 0.69, -1.614);
  decor('mesa', -4.74, 0.003, -1.837, 1.874, 1.011, 1.877, 0.615);
  decor('chair', -5.263, 0.01, -0.753, 0.713, 1.3, 0.681, 2.692);
  decor('chair', -5.637, 0.01, -2.586, 0.675, 1.216, 0.667, 0.862);
  decor('urn', -4.917, 1.009, -2.061, 0.612, 0.428, 0.529, 0.224);
  decor('bowl', -4.286, 1.01, -1.62, 0.512, 0.14, 0.42, 0.076);
  for (let j = 0; j < 3; j++)
    decor(
      'apple',
      -4.292 + 0.088 * cos(j * 2.1),
      1.092,
      -1.62 + 0.087 * sin(j * 2.1),
      0.141,
      0.146,
      0.145,
      j * 2.64
    );
  decor('copper', -4.187, 1.012, -2.18, 0.212, 0.28, 0.211, 0.321);
  for (let j = 0; j < 2; j++) {
    decor('keg', -5.69 + j * 0.831, 0.022, -3.42, 0.772, 0.958, 0.791, r() * 1.522);
  }
  // The hearth is a common landmark. Home workshops keep their own tools.
  hangLight(c, 0, 3.866, 1.681, 1.97, 1.592);
}
function crownRoom(c) {
  const f = c.door.f;
  fitShell(c.root, 'throne', 0, 1.531, -13.931, 2.091, 4.613, 1.88);
  roseWindow(c, 7.542, -15.546, f);
  for (const z of [1.27, 11.5, -8.71]) hangLight(c, 0, 6.42, z, 3.73, 3.991);
  for (const s of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      const z = 8.86 - j * 5.651;
      if (j === 2 && s === 1) continue;
      const y = c.height(s * 7.59, z) + 1.035;
      fitShell(c.root, j % 2 ? 'urn' : 'copper', s * 7.64, y, z, 0.417, 0.437, 0.361, s * 0.829);
      fitShell(c.root, 'chair', s * 7.99, y - 1, z + 0.908, 0.71, 1.597, 0.713, 3.16 + s * 0.176);
    }
    const stake = group(c.bakeRoot, s * 1.537, 1.504, -13.334);
    for (let j = 0; j < 3; j++) {
      const y = j * 0.159;
      clad(cyl(stake, '#605243', 0, y, 0, 0.473 - j * 0.068, 0.496 - j * 0.068, 0.143, 14), inlay.sandstone);
    }
    wallLamp(c, s * 1.545, 2.351, -13.329, '#f2ab59', 1.246);
  }
}

// A rippling reflective film behind each of the underground archivist's
// arches. Ripple colour matches the destination without obscuring the path.
function tunnelMirror(c, q, angle, color) {
  const y = c.height(q.x, q.z);
  const mat = roomPaint(
    c,
    `
   vec2 v=at-.5;
   vec2 a=vec2(dot(v,v)*3.,atan(v.x,v.y)*.159);
   vec4 l=texture2D(roil,vec2(a.x*.346-.147*t,a.y+.026*t));
   vec4 g=texture2D(roil,v*.529-.042*t+l.ba*.126);
   float curve=length(v);
   float rim=smoothstep(.219,.542,curve);
   float inner=1.-smoothstep(.07,.428,curve);
   float glimmer=smoothstep(.53,.818,g.a*.71+l.z*.292);
   float curl=smoothstep(.038,.115,abs(fract(a.x*4.-t*.54+.386*g.a)-.5));
   vec3 reflection=vec3(.011,.018,.022)+vec3(` +
      new T.Color(color)
        .toArray()
        .map((v) => v.toFixed(4))
        .join(',') +
      `)*
       (.028+.146*l.a+.411*glimmer+.097*(1.-curl))*(.16+rim);
   gl_FragColor=vec4(reflection*(1.-.661*inner),.947);
 `
  );
  const pane = panelLight(
    c,
    mat,
    q.x + 0.014 * sin(angle),
    y + 1.458,
    q.z + 0.014 * cos(angle),
    2.472,
    2.84,
    0,
    angle
  );
  const ring = group(c.bakeRoot, q.x, y, q.z);
  ring.rotation.y = angle;
  for (let i = -5; i <= 5; i++) {
    const turn = (i * PI) / 11,
      v = group(ring, 0, 1.843, 0.053);
    v.rotation.z = turn;
    clad(box(v, '#84735e', 0, 1.33, 0, 0.351, 0.362, 0.138), inlay.cliff);
    clad(box(v, '#ab9164', 0, 1.321, 0.093, 0.038, 0.17, 0.047, 0, 0, PI * 0.25), inlay.bark);
  }
  for (let s of [-1, 1]) {
    const p = group(ring, s * 1.377, 0, 0.022);
    for (let j = 0; j < 6; j++)
      clad(
        box(p, j % 2 ? '#685c48' : '#756857', 0, 0.149 + j * 0.316, 0.017, 0.452, 0.291, 0.169),
        inlay.sandstone
      );
  }
  c.glow(q.x + 0.107 * sin(angle), y + 1.488, q.z + 0.107 * cos(angle), color, 2.327, 0.149);
}
function registryHall(c) {
  const stone = c.bakeRoot;
  hangLight(c, 0, 4.687, 1.214, 3.14, 2.93);
  for (const s of [-1, 1]) {
    const wall = group(stone, s * 7.01, 0, -7.11);
    wall.rotation.y = -s * 0.745;

    for (let j = 0; j < 2; j++) {
      const row = group(wall, 0, 3.036 * j, 0);
      books(row, 0, 0, 0, '#433529', '#715542', rng(981 + j + 4 * s), 2.371);
      for (let dx of [-1, 1]) clad(box(row, '#523b28', dx * 1.24, 1.529, 0, 0.223, 3.13, 0.772), inlay.beam);
    }
    banner(wall, s < 0 ? 0 : 3, 0, 5.73, 0.49, 1.611, 2.316);
    const desk = group(c.root, s * 1.865, 0, 0.521);
    fitShell(desk, 'urn', 0, 1.222, 0, 0.417, 0.306, 0.38, s);
    fitShell(desk, 'copper', -s * 0.51, 1.217, 0.119, 0.203, 0.311, 0.214, 0.448);
    for (let k = 0; k < 5; k++) {
      const x = s * (1.519 + 0.134 * k);
      clad(cyl(stone, '#bd996b', x, 1.294, 1.02, 0.063, 0.065, 0.374, 14), inlay.weave).rotation.x = PI / 2;
      cyl(stone, '#6a351e', x, 1.291, 1.04, 0.071, 0.071, 0.082, 12).rotation.x = PI / 2;
    }
    const pole = group(stone, s * 2.224, 0, -1.687);
    clad(cyl(pole, '#3e322a', 0, 1.428, 0, 0.087, 0.148, 3.223, 13), inlay.beam);
    wallLamp(c, s * 2.224, 3.042, -1.687, '#ffbe77', 1.169);
  }
}
