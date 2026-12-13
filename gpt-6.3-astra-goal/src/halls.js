'use strict';
// Shared props have visual pivots separate from interaction points. A raised
// chest lid, an empty altar or a dimmed sigil is visible on subsequent visits.
const cabinPalettes = [
  ['#123d37', '#27967a', '#71412b', '#ac7641', '#ede185'],
  ['#17346c', '#3366b2', '#694732', '#c58042', '#ffd065'],
  ['#541727', '#a82b32', '#382635', '#77503b', '#dc8d49'],
  ['#0a5260', '#219291', '#83432b', '#c0834c', '#ffdb7b'],
];
function coffer(c, x, y, z, yaw = 0) {
  const root = group(c.root, x, y, z);
  root.rotation.y = yaw;
  const lid = group(root, 0, 0.604, -0.369);
  fitShell(root, 'chest', 0, 0.031, 0, 1.39, 0.596, 0.758);
  fitShell(lid, 'lid', 0, 0, 0.378, 1.34, 0.293, 0.754);
  fitShell(lid, 'lock', 0, -0.249, 0.772, 0.159, 0.253, 0.017);
  const contents = group(root, 0, 0.511, 0);
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4;
    clad(
      cyl(contents, '#b79452', 0.33 * sin(a), i * 0.004, 0.19 * cos(a), 0.139, 0.143, 0.026, 13),
      dye.gilt
    );
  }
  tailored(contents, dye.gilt);
  const light = c.glow(x, y + 0.69, z, '#ffdc62', 2.25, 0.46);
  lid.rotation.x = c.progress.chest ? -1.862 : 0;
  c.dynamic.push((t) => {
    lid.rotation.x = mix(lid.rotation.x, c.progress.chest ? -1.862 : 0, 0.21);
    light.visible = c.available({ kind: 'chest' });
  });
  c.block(x, z, 0.75, 0.41, 0.93, 'prop');
  c.marker({ x, z }, 'Открыть сундук', 'chest', 2.31);
}
function wallLamp(c, x, y, z, tint = '#ffad46', k = 1) {
  const a = group(c.bakeRoot, x, y, z);
  a.scale.setScalar(k);
  rod(a, '#372331', [0, -0.5, 0], [0, 0.22, 0], 0.061, 0.078);
  clad(cyl(a, '#4b3531', 0, -0.082, 0, 0.235, 0.124, 0.218, 14), inlay.bark);
  cyl(a, '#6e593b', 0, 0.019, 0, 0.246, 0.246, 0.032, 15);
  for (let j = 0; j < 7; j++) {
    const k = (j * TAU) / 7;
    rod(
      a,
      '#403431',
      [sin(k) * 0.165, -0.041, cos(k) * 0.165],
      [sin(k) * 0.221, 0.141, cos(k) * 0.221],
      0.017,
      0.011,
      6
    );
  }
  const flame = kindle(c.root, x, y + 0.05 * k, z, 0.54 * k, 0.834 * k, 'torch');
  // Keep a fixed lighting budget even when many lamps are visible.
  c.lanterns.push({ x, y: y + 0.271 * k, z, flame });
  c.dynamic.push(() => (flame.visible = dist(flame.position, c.g.p) < (lowDetail ? 15 : 34)));
}
function books(p, x, y, z, shelfColor, trim, r, w = 2.75) {
  const b = group(p, x, y, z);
  box(b, '#38232b', 0, 1.52, -0.257, w, 3.11, 0.18);
  for (const s of [-1, 1]) box(b, shelfColor, (s * w) / 2, 1.54, 0.023, 0.154, 3.19, 0.71);
  for (let i = 0; i < 6; i++) {
    const y = i * 0.567 + 0.18;
    box(b, trim, 0, y, 0.022, w, 0.116, 0.65);
    if (i === 5) break;
    let h = -w * 0.5 + 0.1;
    while (h < w * 0.5 - 0.2) {
      const d = 0.078 + 0.153 * r(),
        u = 0.225 + 0.261 * r();
      const color = ['#286466', '#b65036', '#956233', '#b3905c', '#60406b', '#633431', '#385d75'][
        floor(7 * r())
      ];
      box(b, color, h + d / 2, y + 0.053 + u / 2, 0.069, d, u, 0.43);
      box(b, '#f5c780', h + d / 2, y + 0.104, 0.291, d * 0.78, 0.017, 0.019);
      h += d + 0.019 + max(0, r() - 0.93);
    }
  }
}
function glassWindow(...params) {
  archedGlass(...params);
}
function makeGuide(c, x, z, side) {
  const n = localActor(residentIndex(side, c.door.theme), side);
  const name = n.identity.name;
  n.root.position.set(x, c.height(x, z), z);
  n.root.scale.setScalar(0.962);
  c.root.add(n.root);
  c.guide = n;
  c.block(x, z, 0.288, 0.323, 1.84, 'prop');
  c.marker({ x, z }, 'Поговорить · ' + name, 'host', 2.46, name);
  const sh = shadow(c.root, 1.16, 1.05);
  sh.position.set(x, c.height(x, z) + 0.047, z);
}
function crockery(p, x, y, z, drink = false) {
  if (drink) {
    cyl(p, '#5b2918', x, y + 0.099, z, 0.098, 0.084, 0.21, 10);
    cyl(p, '#ffc358', x, y + 0.204, z, 0.101, 0.101, 0.022, 10);
    cyl(p, '#fff3cf', x, y + 0.207, z, 0.088, 0.088, 0.035, 9);
    return;
  }
  cyl(p, '#e1b88a', x, y + 0.028, z, 0.268, 0.227, 0.044, 16);
  cyl(p, '#fff5da', x, y + 0.053, z, 0.22, 0.219, 0.017, 16);
  cyl(p, '#ffd142', x, y + 0.136, z, 0.147, 0.16, 0.159, 10);
  cyl(p, '#e89124', x, y + 0.121, z, 0.16, 0.16, 0.043, 10);
  for (let i = 0; i < 5; i++)
    cyl(p, '#d48327', x + 0.087 * cos(i * 2), y + 0.218, z + 0.092 * sin(i * 3.35), 0.021, 0.02, 0.009, 7);
}
function stoneArch(p, x, y, z, w, h, stone, trim) {
  const a = group(p, x, y, z);
  for (const s of [-1, 1]) {
    box(a, stone, s * w * 0.5, h * 0.5, 0, 0.444, h, 0.617);
    box(a, trim, s * w * 0.5, h, 0, 0.588, 0.181, 0.7);
  }
  for (let j = 0; j <= 14; j++) {
    let phi = (j * PI) / 14;
    box(
      a,
      j % 2 ? stone : trim,
      w * 0.5 * cos(phi),
      h + w * 0.5 * sin(phi),
      0,
      0.48,
      w * 0.124,
      0.604,
      0,
      0,
      phi
    );
  }
}
function doorTrim(c) {
  const d = group(c.bakeRoot, 0, 0, c.long - 0.084);
  d.rotation.y = PI;
  box(d, '#482933', 0, 1.63, 0, 2.24, 3.26, 0.21);
  for (let i = -4; i <= 4; i++) box(d, '#885237', i * 0.214, 1.512, 0.151, 0.197, 2.96, 0.135);
  for (const s of [-1, 1]) {
    box(d, '#e6aa55', 0, 1.62 + s * 0.93, 0.262, 2.14, 0.135, 0.079);
    rock(d, '#ffcb52', s * 0.132, 1.526, 0.281, 0.096);
  }
  rock(d, '#83ebd8', 0, 3.477, 0.212, 0.234, 0.345, 0.072);
  c.glow(0, 3.477, c.long - 0.399, '#80ffdd', 1.57, 0.61);
}
function cottage(c) {
  const { door: d, rng: r, half: w, long: l, bakeRoot: p } = c;
  chamberDust(c, 3, 56);
  sunbeams(c, 3);
  const [dark, light, wood, trim, gold] = cabinPalettes[d.f],
    s = d.theme % 2 ? -1 : 1;
  for (let j = 0; j < 36; j++) {
    const z = -l + 0.2 + j * 0.4;
    box(p, shade(trim, 0.55 + r() * 0.29), 0, -0.076, z, w * 2, 0.148, 0.398);
    for (let i = 0; i < 2; i++) box(p, wood, (r() - 0.5) * w * 2, 0, z, 0.009, 0.006, 0.391);
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 14; i++) {
      box(p, shade(trim, 0.87 + 0.27 * r()), side * (w + 0.084), 0.193 + i * 0.392, 0, 0.303, 0.39, 2 * l);
      box(p, shade(trim, 0.85 + 0.32 * r()), 0, 0.193 + i * 0.392, side * (l + 0.084), 2 * w, 0.39, 0.303);
    }
    c.block(0, side * l, w, 0.206, 9);
    c.block(side * w, 0, 0.206, l, 9);
    for (let i = -2; i <= 2; i++) {
      box(p, wood, w * 0.964 * side, 2.62, i * 3.401, 0.319, 5.21, 0.35);
      box(p, wood, i * 3.171, 2.61, l * 0.957 * side, 0.382, 5.22, 0.28);
      if (side === 1) box(p, wood, 0, 5.216, i * 3.402, w * 2, 0.35, 0.281);
      rod(p, wood, [side * (w - 0.218), 3.19, i * 3.402], [side * (w - 2.19), 5.22, i * 3.402], 0.11);
    }
    glassWindow(c, side * 6.41, 2.45, 0.2, (-side * PI) / 2, 1.36);
    glassWindow(c, side * 4.49, 2.42, 6.97, PI, 1.17);
    box(p, wood, 0, 4.58, l * 0.957 * side, w * 2, 0.246, 0.296);
    wallLamp(c, side * 2.16, 2.612, -6.38);
  }
  box(p, '#582e27', 0, 5.598, 0, 2 * w + 0.2, 0.35, 2 * l + 0.2);
  doorTrim(c);
  carpet(p, 0, 0.018, 0.566, 4.23, 7.946, d.f);
  ironHearth(c);
  c.marker({ x: 0, z: -4.967 }, 'Котелок · приготовить настой', 'stove', 2.14);
  // Bed with a quilt. The floor plan mirrors between neighbouring houses.
  const bed = group(p, -4.834 * s, 0, 3.841);
  box(bed, wood, 0, 0.287, 0, 2.361, 0.431, 3.401);
  box(bed, '#ffeac3', 0, 0.57, 0, 2.28, 0.198, 3.19);
  clad(box(bed, light, 0, 0.721, -0.288, 2.33, 0.149, 2.245), inlay.weave);
  box(bed, gold, 0, 0.811, 0.686, 2.327, 0.023, 0.073);
  box(bed, wood, 0, 0.695, 1.698, 2.469, 1.326, 0.132);
  for (let k of [-1, 1]) rock(bed, '#fff6de', k * 0.55, 0.781, 1.226, 0.529, 0.189, 0.318, 1);
  c.block(-4.834 * s, 3.841, 1.21, 1.82, 0.81, 'prop');
  c.marker({ x: -4.834 * s, z: 3.841 }, 'Отдохнуть до рассвета или вечера', 'bed', 2.537);
  chamberProps(c, s);
  c.block(s * 4.51, -6.386, 1.59, 0.476, 3.06);
  c.marker({ x: 4.51 * s, z: -5.855 }, 'Прочитать записку', 'book', 2.15);
  coffer(c, -4.71 * s, 0, -5.612);
  // Table service and cheese wheels.
  const a = group(p, 4.3 * s, 0, 1.462);
  box(a, trim, 0, 1.023, 0, 1.688, 0.16, 3.57);
  for (let k of [-1, 1]) for (let j of [-1, 1]) box(a, wood, k * 0.71, 0.496, j * 1.54, 0.156, 1.003, 0.172);
  dressHome(c, a, s);
  c.block(4.3 * s, 1.462, 0.882, 1.81, 1.17, 'prop');
  c.block(-4.61 * s, -1.964, 1.16, 1.25, 1, 'prop');
  makeGuide(c, s * 2.271, -2.691, d.f);
}

function tileFloor(c, tint, ink) {
  const p = c.bakeRoot,
    r = c.rng;
  const l = c.long,
    w = c.half;
  const n = c.kind === 'castle' ? 6.4 : 4.2;
  const h = c.kind === 'castle' ? 1.52 : 1.4;
  for (let i = -w; i < w; i += 2) {
    const top = (a, b, y) => {
      for (let z = a; z < b; z += 2) {
        const dz = min(2, b - z);
        box(
          p,
          shade((i + floor(z)) % 4 ? ink : tint, 0.81 + 0.31 * r()),
          i + 1,
          y - 0.116,
          z + dz * 0.5,
          1.991,
          0.226,
          dz - 0.008
        );
      }
    };
    top(-l, -n - 4, h);
    top(-n, l, 0);
  }
  for (let j = 0; j < 16; j++) {
    const y = h * (1 - (j + 0.5) / 16),
      z = -n - 4 + (j + 0.5) * 0.25;
    box(p, shade(tint, 0.9 + (j % 2) * 0.11), 0, y - 0.114, z, w * 2, 0.241, 0.254);
    box(p, shade(ink, 0.66), 0, y - 0.048, z + 0.128, w * 2, 0.079, 0.014);
  }
  for (const s of [-1, 1]) {
    c.block(w * s, 0, 0.32, l, 13);
    c.block(0, l * s, w, 0.277, 13);
  }
}
function greatHall(c) {
  chamberDust(c, 3, 192);
  sunbeams(c, 3);
  const p = c.bakeRoot,
    w = c.half,
    l = c.long,
    f = c.door.f,
    night = f === 2,
    r = c.rng;
  const stone = night ? '#534b45' : '#a29985',
    cut = night ? '#302a2e' : '#82745c',
    tile = night ? '#594a42' : '#b2a693';
  const [dark, bright, wood, trim, gold] = cabinPalettes[f];
  tileFloor(c, tile, cut);
  carpet(p, 0, 0.023, 3.54, 4.58, 19.241, f);
  carpet(p, 0, 1.551, -12.672, 6.54, 4.22, f);
  doorTrim(c);
  for (const s of [-1, 1]) {
    box(p, cut, 0, 5.4, l * s, 2 * w, 0.2 + 11, 0.31);
    box(p, stone, s * w, 5.4, 0, 0.34, 11.2, l * 2);
    for (let y of [1.185, 2.19, 8.445, 9.33, 10.05]) {
      box(p, cut, s * (w - 0.19), y, 0, 0.472, 0.233, l * 2);
      box(p, stone, 0, y, s * (l - 0.27), 2 * w, 0.239, 0.6);
    }
    for (let i = 0; i < 5; i++) {
      const z = 11.81 - i * 5.64,
        x = s * 4.812,
        h = c.height(x, z);
      cyl(p, stone, x, 4.27 + h * 0.5, z, 0.384, 0.553, 8.64 - h, 12);
      for (const y of [0.15 + h, 0.55 + h, 6.941, 7.64, 8.13]) {
        cyl(p, cut, x, y, z, 0.733, 0.767, 0.352, 10);
        cyl(p, gold, x, y + 0.206, z, 0.65, 0.661, 0.087, 10);
      }
      c.block(x, z, 0.55, 0.55, 11);
      banner(p, f, x, 6.91, z + 0.762, 2.1, 3.704);
      wallLamp(c, x - s * 0.74, 2.03 + h, z, night ? '#ff7034' : '#ffe197', 1.27);
      glassWindow(c, s * 9.66, 5.427, z, (-s * PI) / 2, 1.89);
      for (let j = 0; j < 4; j++) {
        const v = group(p, x, 7.957, z);
        v.rotation.y = (j * PI) / 2;
        box(v, stone, 0, 0.757, 0.624, 0.605, 2.07, 0.53, -0.49);
      }
    }
    for (let i = 0; i < 4; i++) {
      const z = 8.8 - i * 5.64;
      if (i === 2 && s === 1) continue;
      let a = group(p, s * 7.61, c.height(7.61, z), z);
      box(a, wood, 0, 0.914, 0, 2.96, 0.183, 1.054);
      for (const k of [-1, 1]) {
        box(a, trim, k * 1.21, 0.432, 0, 0.296, 0.864, 0.841);
        crockery(a, k * 0.842, 1.014, 0);
        crockery(a, k * 0.373, 1.014, 0.069, true);
      }
      c.block(s * 7.61, z, 1.51, 0.562, 1.17, 'prop');
    }
    for (let i = 0; i < 9; i++) {
      const z = -13.9 + 3.45 * i;
      rod(p, cut, [s * 4.85, 7.667, z], [0, 10.521, z], 0.21, 0.143);
      rod(p, cut, [s * 4.85, 7.667, z], [s * w, 9.461, z], 0.184);
    }
    banner(p, f, s * 3.12, 8.932, -14.98, 2.077, 4.586);
    glassWindow(c, s * 6.94, 6.43, -15.412, 0, 1.86);
  }
  box(p, night ? '#2c2136' : '#363754', 0, 11.3, 0, w * 2, 0.56, l * 2);
  crownRoom(c);
  c.block(0, -13.915, 1.293, 0.96, 4.221);
  const medal = mesh(
    c.root,
    geo('seal', () => new T.CylinderGeometry(0.234, 0.251, 0.084, 21)),
    radiant('#c49146', 0.42),
    0,
    3.57,
    -12.64
  );
  medal.rotation.x = 1.352;
  const flare = c.glow(0, 3.57, -12.64, '#ffbe64', 1.763, 0.294);
  c.dynamic.push((t) => {
    medal.rotation.y = t * 1.4;
    medal.position.y = 3.59 + 0.132 * sin(t * 2.7);
    medal.visible = flare.visible = !c.progress.sigil;
  });
  c.marker({ x: 0, z: -12.31 }, 'Взять печать', 'rune', 2.22);
  const side = night ? -1 : 1;
  coffer(c, side * 7.26, 1.52, -12.6);
  makeGuide(c, -1.952 * side, -10.821, f);
  stoneArch(p, side * 7.26, 1.52, -11.694, 3.49, 2.717, cut, gold);
  const bars = group(c.root, side * 7.26, 1.52, -11.69);
  for (let k = -4; k < 5; k++) cyl(bars, '#594644', k * 0.39, 1.53, 0, 0.049, 0.055, 3.077);
  bake(bars);
  c.dynamic.push(() => {
    bars.position.y = mix(bars.position.y, c.progress.sigil ? 5.723 : 1.52, 0.17);
  });
}
function roomMap(c) {
  const cv = canvas(800, 800),
    g = cv.getContext('2d'),
    w = c.long + 2,
    k = 400 / w;
  g.fillStyle = '#102633';
  g.fillRect(0, 0, 800, 800);
  g.translate(400, 400);
  g.scale(k, k);
  g.fillStyle = '#46564e';
  g.fillRect(-c.half, -c.long, c.half * 2, c.long * 2);
  g.fillStyle = '#b79f6e';
  for (const b of c.blocks) if (!b.open) g.fillRect(b.x - b.w, b.z - b.d, 2 * b.w, 2 * b.d);
  return cv;
}
function localAtlas(c, big) {
  const cv = $(big ? 'atlas' : 'radar'),
    g = cv.getContext('2d'),
    W = cv.width,
    k = W / (c.long + 2) / 2;
  g.drawImage(c.map, 0, 0, W, W);
  const point = (q, col, r) => {
    g.beginPath();
    g.arc(W / 2 + q.x * k, W / 2 + q.z * k, r, 0, TAU);
    g.fillStyle = col;
    g.fill();
  };
  for (const q of c.objects)
    if (c.available(q)) point(q, q.kind === 'out' ? '#92ffcd' : '#ffd56f', big ? 9 : 5);
  for (const q of c.g.s.entities) if (q.hp > 0) point(q, '#ff6057', big ? 10 : 5);
  const goal = c.g.objective().where;
  if (goal) {
    g.strokeStyle = '#fff2a5';
    g.lineWidth = 2.1;
    g.beginPath();
    g.arc(W / 2 + goal.x * k, W / 2 + goal.z * k, big ? 24 : 10, 0, TAU);
    g.stroke();
  }
  g.save();
  g.translate(W / 2 + c.g.p.x * k, W / 2 + c.g.p.z * k);
  g.rotate(PI - c.g.s.yaw);
  g.beginPath();
  g.moveTo(0, -14);
  g.lineTo(9, 10);
  g.lineTo(0, 6);
  g.lineTo(-9, 10);
  g.closePath();
  g.fillStyle = 'white';
  g.fill();
  g.restore();
}

const innTales = [
  [
    'Когда река впервые запела, старшая Ива спрятала первый отзвук под водопадом. Послушай колокола у стены.',
    'Полевой огонёк легко узнать по золотым искрам. Две горсти, немного воды и тихий огонь — так варят настой.',
    'Корова знает обратную дорогу даже в тумане. Свистни ей с дороги и подожди.',
    'Каменные цветы в Корневой крипте любят солнце. Поверни головки от одного к другому, от входа к решётке.',
    'Секрет эльфийского хлеба прост. Сделайте крендель в форме рогов и громко объявите, что это эльфийский хлеб.',
  ],
  [
    'В то утро корона не подошла ни одному из принцев. Она подошла Сметане. Так начались три самых сытых года империи.',
    'К северу от реки есть тропа за водопад. Дальше — Корневая крипта на западе и огненные печи на юге.',
    'На каждом тяжёлом щите свой звук. Прикройся в самый миг удара, и нападающий потеряет равновесие.',
  ],
  [
    'Грозовой бык спал на перевале, пока три ноты звенели вместе. Что случится, если вернуть их из подземелий?',
    'Когда погасли горны, мы оставили на плитах две гири. Верни их на место. По очереди, без спешки.',
    'Три удара. Медь, хрусталь, серебро. Первый открывает путь, второй зовёт дождь, третий будит камень.',
  ],
  [
    'Я джва года держала эту вывеску в сарае. Вчера пришли первые гости — пятеро. Четверо ели сено.',
    'Чем больше коров ведёшь, тем дороже корован. У Молочного двора рады всем. В другом дворе заплатят премию за нужный товар.',
    'В колонне удобно проходить мост. Клином хорошо разгонять разбойников. Перестраивай стадо на ходу.',
    'На высоких уступах ветер закручивает листья в спираль. Прыгни в неё, а наверху раскрой планер.',
    'Не путай караван и корован. У первого есть маршрут. У второго — своё мнение о маршруте.',
  ],
];
function hostLine(door, joining = false) {
  const key = String(door.f) + door.theme;
  return joining && key === '34' ? 'hired' : (joining ? 'join' : 'host') + key;
}
function indoorPanel(screen, c) {
  const d = c.door,
    p = c.g.p,
    s = c.g.s,
    j = c.progress;
  const end = action('back', 'Вернуться');
  const text = innTales[d.f][d.theme];
  if (screen === 'licence') return licenceDialogue(c);
  if (screen === 'map')
    return {
      label: d.name,
      h: 'План',
      wide: true,
      body:
        '<div class="mapview"><canvas width="960" height="960" id="atlas"></canvas><div class="maptext"><p>' +
        c.objective().text +
        '</p><p>Зелёная точка — выход. Золотые точки отмечают предметы и собеседников.</p>' +
        action('exitMark', 'Повернуться к выходу') +
        end +
        '</div></div>',
    };
  if (screen === 'fragment')
    return {
      label: d.name,
      h: 'Осколок «' + d.element + '»',
      body:
        (riderQuest(c.g) ? '<p>' + relicBoons[d.theme] + '</p>' : '') +
        '<p>В долину вернулась ещё одна нота. Риззи получает 12 к запасу здоровья, два настоя и 44 золотых.</p><p>Осколков собрано ' +
        popcount(s.fragments) +
        ' из 3.</p><div class="actions">' +
        action('below', 'Спуститься в подземный архив') +
        end +
        '</div>',
    };
  if (screen === 'bed')
    return {
      label: d.name,
      h: 'Передохнуть',
      body:
        '<p>Восстановите здоровье и переждите непогоду. Стадо дождётся вас за дверью.</p><div class="actions">' +
        action('dawn', 'До рассвета') +
        action('evening', 'До заката') +
        end +
        '</div>',
    };
  if (screen === 'stove')
    return {
      label: 'У очага',
      h: 'Рецепты',
      body:
        '<p>Травы в сумке · ' +
        s.herbs +
        ' &nbsp;  Молоко · ' +
        s.milk +
        '</p><div class="actions">' +
        action('brew', 'Настой · 2 травы') +
        action('porridge', 'Каша · 1 молоко и трава') +
        '<p>Каша восстанавливает здоровье и замедляет расход выносливости на две минуты.</p>' +
        end +
        '</div>',
    };
  if (screen === 'book') return { label: 'Записка на полке', h: d.name, body: '<p>«' + text + '»</p>' + end };
  if (screen === 'host') {
    const name = c.current.data,
      speech = window.lines[hostLine(d)]?.[1] || text;
    return {
      label: d.name,
      h: name,
      wide: true,
      body:
        '<div class="portraitTalk">' +
        housePortrait(d.f, d.theme) +
        '<div><p>«' +
        speech +
        '»</p><div class="actions">' +
        (j.gift ? '' : action('gift', 'Взять припасы')) +
        (s.companion ? '' : action('hire', 'Позвать в отряд · 18 зол.')) +
        end +
        '</div></div></div>',
    };
  }
  return null;
}
function indoorAction(c, which) {
  const g = c.g,
    p = g.p,
    s = g.s,
    j = c.progress;
  if (which === 'exitMark') {
    ui.close();
    g.s.yaw = angle(p, c.exit);
    g.s.pitch = 0.095;
    return;
  }
  if (which === 'hire') {
    if (s.companion || p.gold < 18) return ui.notify('Нужно 18 золотых');
    if (s.room.exterior.filter((a) => a.type === 'ally' && a.hp > 0).length >= 6)
      return ui.notify('Отряд уже полон');
    p.gold -= 18;
    s.companion = { name: c.current.data, side: c.door.f };
    g.say(hostLine(c.door, true));
    ui.close();
    ui.notify('Союзник ждёт за дверью');
    return;
  }
  if (which === 'gift' && !j.gift) {
    j.gift = true;
    s.herbs += 2;
    s.milk++;
    ui.close();
    g.say('gift', true);
    ui.notify('Припасы · 2 травы и крынка молока');
    ui.audio.play('reward');
    return;
  }
  if (which === 'brew' || which === 'porridge') {
    if (which === 'brew') {
      if (s.herbs < 2) return ui.notify('Нужно 2 травы. Ищите искры на лугах.');
      p.potions++;
      s.herbs -= 2;
      ui.notify('Лечебный настой готов');
    } else {
      if (!s.herbs || !s.milk) return ui.notify('Нужны трава и молоко');
      s.herbs--;
      s.milk--;
      p.health = p.maxHp;
      p.bleed = 0;
      s.fedUntil = s.time + 120;
      ui.notify('Сытный завтрак · 120 секунд бодрости');
    }
    ui.audio.play('heal');
    g.say('hearth');
    ui.open('stove');
    return;
  }
  if (['dawn', 'evening'].includes(which)) {
    const target = which === 'dawn' ? 6.32 : 18.16;
    if (s.weather.hour >= target) s.weather.day++;
    Object.assign(s.weather, morning(), { day: s.weather.day, hour: target });
    p.health = p.maxHp;
    p.stam = 100;
    p.bleed = 0;
    clearBurn(g);
    ui.close();
    ui.audio.play('heal');
    ui.notify('Здоровье восстановлено · ' + clockText(s.weather));
    g.save(false);
  }
}
function popcount(n) {
  let k = 0;
  for (; n; n &= n - 1) k++;
  return k;
}
