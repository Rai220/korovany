'use strict';
// The underground registry is shared by all three dungeons. Descend after a
// guardian and come up through any temple already cleared in this campaign.
const bureauId = 'archive';
function archiveDoor(g) {
  const d = g.tales.portals.find((d) => d.id === g.s.archiveFrom) || g.tales.portals[0];
  return {
    id: bureauId,
    name: 'Подземный архив',
    gem: '#77e5ff',
    f: 3,
    theme: 0,
    kind: 'archive',
    x: d.x,
    z: d.z,
    turn: d.turn,
  };
}
function nextRoom(g, gate) {
  const last = inside;
  last.progress.guests = g.s.entities;
  g.s.entities = g.s.room.exterior;
  const y = gate.turn;
  Object.assign(g.p, { x: gate.x, z: gate.z, yaw: y, lift: 0, vy: 0 });
  g.s.yaw = y;
  g.s.room = null;
  world = last.outside;
  world.root.visible = true;
  inside = null;
  g.actors = last.actors;
  const a = g.actors.get(g.p);
  world.root.add(a.root, a.contact);
  last.disposeRoom();
  enterRoom(g, gate);
  g.save(false);
}
function descend(c) {
  const g = c.g;
  g.s.archiveFrom = c.door.id;
  nextRoom(g, archiveDoor(g));
  g.say('bureau', true);
}
const tunnelColors = ['#68f4db', '#ffb14d', '#ce98ff'];
function metroPortal(c, q, rotation, label, color, id) {
  const y = c.height(q.x, q.z);
  const a = group(c.bakeRoot, q.x, y, q.z);
  a.rotation.y = rotation;
  stoneArch(a, 0, 0, 0, 2.726, 2.08, '#567177', '#d3ab60');
  box(a, '#0b1731', 0, 1.51, -0.12, 2.578, 3.01, 0.173);
  tunnelMirror(c, q, rotation, color);
  const at = { x: q.x + sin(rotation) * 1.082, z: q.z + cos(rotation) * 1.082 };
  c.marker(at, label, id === bureauId ? 'below' : 'upper', 1.974, id);
  c.block(q.x, q.z, abs(sin(rotation)) > 0.5 ? 0.21 : 1.67, abs(sin(rotation)) > 0.5 ? 1.67 : 0.21, 6);
}
function inkDesk(c) {
  const p = c.bakeRoot;
  const oak = '#643d2e',
    amber = '#694029',
    gold = '#a8824d';
  clad(box(p, oak, 0, 0.57, 0, 5.07, 1.14, 2.116), inlay.beam);
  clad(box(p, amber, 0, 1.116, 0, 5.52, 0.226, 2.843), inlay.wood);
  for (let k = -3; k <= 3; k++) {
    box(p, k % 2 ? oak : '#8e5531', k * 0.657, 0.633, 1.064, 0.631, 0.76, 0.066);
    box(p, gold, k * 0.657, 0.783, 1.112, 0.244, 0.074, 0.058);
    if (abs(k) < 2) continue;
    for (let i = 0; i < 4; i++)
      box(
        p,
        i % 2 ? '#395451' : '#593025',
        k * 0.572,
        1.31 + i * 0.101,
        0.62,
        0.58,
        0.091,
        0.561,
        0,
        0.161 * sin(k + i)
      );
  }
  for (const s of [-1, 1]) {
    cyl(p, '#231e35', s * 0.886, 1.32, 0.875, 0.132, 0.156, 0.22, 7);
    rod(p, gold, [s * 0.89, 1.33, 0.88], [s * 1.2, 2.24, 0.76], 0.016, 0.004);
    rock(p, '#eee4be', s * 1.101, 1.957, 0.863, 0.079, 0.351, 0.066, 1).rotation.z = -s * 0.39;
  }
  box(p, '#c8a67c', 0, 1.25, 0.857, 1.104, 0.042, 0.671);
  for (let j = 0; j < 4; j++)
    box(p, '#60312b', -0.074, 1.272, 0.683 + j * 0.074, 0.803 - j * 0.089, 0.007, 0.016);
  c.block(0, 0, 2.53, 1.1, 1.31, 'prop');
  const front = c.marker({ x: 0, z: 1.793 }, 'Поговорить с начальницей архива', 'clerk', 2.93);
  c.clerk = front;
  // Bureaucratic deadpan. The keeper is a real pack cow from the
  // valley. No cartoon hat or duplicate outdoor caravan is required.
  const official = rigSurface('grey', quadruped);
  c.official = official;
  official.mesh.scale.setScalar(1.138);
  official.mesh.position.set(0, 0.124, -2.146);
  c.root.add(official.mesh);
  const lanyard = group(official.bones.trunk, 0, 0.164, 0.421);
  const strap = mesh(
    lanyard,
    geo('clerk-straps', () => new T.TorusGeometry(0.323, 0.027, 7, 32)),
    '#3c2c25'
  );
  strap.rotation.x = -0.587;
  strap.scale.x = 0.943;
  const medallion = group(lanyard, 0, -0.283, 0.218);
  clad(cyl(medallion, '#b88a49', 0, 0, 0, 0.107, 0.107, 0.024, 19), dye.gilt).rotation.x = PI * 0.5;
  clad(rock(medallion, '#5a2822', 0, 0, 0.037, 0.063, 0.063, 0.028, 1), dye.hide);
  tailored(medallion);
  c.dynamic.push((t) => {
    const b = official.bones;
    b.neck.rotation.x = -0.216 + 0.076 * cos(0.836 * t);
    b.head.rotation.x = -0.043 + 0.067 * sin(1.31 * t);
    b.head.rotation.y = 0.148 * sin(0.743 * t);
    b.tail.rotation.y = 0.277 * sin(t * 1.47);
    medallion.rotation.z = 0.051 * sin(t * 1.7);
  });
  for (let j = 0; j < 3; j++) {
    const stamp = mesh(
      c.root,
      geo('stamp', () => new T.OctahedronGeometry(0.21)),
      radiant(tunnelColors[j], 0.73),
      (j - 1) * 0.49,
      1.53,
      1.27
    );
    c.dynamic.push((t) => {
      stamp.rotation.y = t + j;
      stamp.visible = !!(c.progress.seals & (1 << j));
    });
  }
}
function storehouse(c) {
  const p = c.bakeRoot,
    j = c.progress,
    r = c.rng;
  j.seals ??= 0;
  j.lever ??= 0;
  const pale = '#c8b792',
    gold = '#dda95d',
    dark = '#253242',
    brick = '#405465';
  const wall = (x, z, w, d, col = brick) => {
    box(p, col, x, 3.511, z, w, 7.06, d);
    for (const h of [0.107, 1.04, 5.43, 6.614])
      box(p, h === 1.04 ? gold : pale, x, h, z, w + 0.098, h === 1.04 ? 0.096 : 0.217, d + 0.098);
    c.block(x, z, w * 0.5, d * 0.5, 8);
  };
  // A vaulted central hall connects four cardinal wings.
  for (let s of [-1, 1]) {
    wall(32 * s, 0, 0.59, 64);
    wall(0, 32 * s, 64, 0.59);
    for (let u of [-1, 1]) {
      wall(21.5 * s, 21.5 * u, 21, 21, dark);
      wall(11 * s, 7.31 * u, 1, 7.38);
      wall(7.31 * s, 11 * u, 7.38, 1);
    }
    for (let z of [-27, -20, -13, 13, 20, 27]) {
      const v = group(p, 0, 0, z);
      v.rotation.y = (s * PI) / 2;
      cyl(p, brick, s * 9.34, 3.63, z, 0.564, 0.712, 7.24, 9);
      for (let h of [0.883, 6.04]) cyl(p, pale, s * 9.34, h, z, 0.81, 0.824, 0.246, 9);
      wallLamp(c, s * 8.816, 2.638, z, z > 0 ? '#84efff' : '#ff9334', 1.21);
      c.block(s * 9.34, z, 0.71, 0.71, 9);
      rod(p, pale, [s * 9.34, 6.16, z], [0, 8.423, z], 0.239);
    }
    for (let x of [-29, -22, -15, 14, 24, 29])
      wallLamp(c, x, 2.216, s * 10.19, x > 0 ? tunnelColors[2] : tunnelColors[0], 1.13);
  }
  for (let i = 0; i < 4; i++) {
    const a = group(p);
    a.rotation.y = (i * PI) / 2;
    stoneArch(a, 0, 0, 10.72, 7.13, 3.856, brick, pale);
    box(a, '#194552', 0, 6.245, 10.25, 1.756, 1.756, 0.21, 0, 0, PI / 4);
    box(
      a,
      i === 0 ? gold : tunnelColors[i === 1 ? 2 : i === 2 ? 1 : 0],
      0,
      6.245,
      10.068,
      1.19,
      1.191,
      0.16,
      0,
      0,
      PI / 4
    );
  }
  for (let z = -32; z < 32; z += 2)
    for (let x = -32; x < 32; x += 2) {
      if (abs(x + 1) > 11 && abs(z + 1) > 11) continue;
      if (x >= 12 && x < 28 && z >= -8 && z < 8) continue;
      box(
        p,
        shade((z + x) % 4 ? '#586476' : '#636978', 0.794 + 0.29 * r()),
        x + 1,
        -0.113,
        z + 1,
        1.984,
        0.222,
        1.988
      );
    }
  box(p, '#193142', 0, 8.817, 0, 68, 0.41, 68);
  carpet(p, 0, 0.015, 18.58, 5.28, 14.56, 3);
  doorTrim(c);
  for (let i = 0; i < 3; i++) {
    const d = ruins[i],
      side = i === 1 ? -1 : 1;
    const x = i === 0 ? 9.287 : -9.287,
      z = i === 2 ? 23.22 : 16.745;
    if (c.g.s.halls[d.id]?.done)
      metroPortal(c, { x, z }, x > 0 ? -PI / 2 : PI / 2, 'Подняться · ' + d.name, d.gem, d.id);
    else {
      const a = group(p, x, 0, z);
      a.rotation.y = x > 0 ? -PI / 2 : PI / 2;
      stoneArch(a, 0, 0, 0, 2.65, 2.189, dark, brick);
      box(a, dark, 0, 1.75, 0, 2.693, 3.522, 0.223);
      c.block(x, z, 0.28, 1.68, 6);
    }
  }
  inkDesk(c);
  registryHall(c);
  for (let k = 0; k < 4; k++) {
    const a = group(p, 0, 0, 0);
    a.rotation.y = (k * PI) / 2;
    for (let z of [6.631, 8.17]) {
      cyl(a, brick, 6.83, 3.71, z, 0.357, 0.479, 7.44);
      for (let h of [0.786, 6.479]) cyl(a, gold, 6.83, h, z, 0.514, 0.54, 0.211, 8);
    }
    const u = (0.25 + k * 0.5) * PI;
    c.block(10 * sin(u), 10 * cos(u), 1.25, 1.25, 9);
    wallLamp(c, 8.71 * sin(u), 2.451, 8.71 * cos(u), '#ffcb62', 1.31);
  }
  // West: stacks form a continuous serpentine maze with a lever shortcut.
  for (const x of [-15, -20, -25]) {
    const z = x === -20 ? -3.291 : 3.291;
    wall(x, z, 0.781, 15.13, '#4b2b2d');
    for (const s of [-1, 1])
      for (let i = -2; i <= 2; i++) {
        const a = group(p, x + s * 0.537, 0, z + i * 2.71);
        a.rotation.y = (s * PI) / 2;
        books(a, 0, 0, 0, '#683b28', '#b47543', r, 2.37);
      }
  }
  const lock = c.block(-28.23, 4.636, 3.153, 0.186, 8.37);
  const gate = group(c.root, -28.23, 0, 4.636);
  for (let i = -6; i <= 6; i++) cyl(gate, brick, i * 0.521, 3.62, 0, 0.092, 0.089, 7.3);
  for (let y of [0.54, 2.782]) box(gate, gold, 0, y, 0, 6.523, 0.161, 0.239);
  bake(gate);
  lock.open = !!j.lever;
  c.guardBar = lock;
  gate.position.y = j.lever ? 7.581 : 0;
  c.dynamic.push(() => {
    gate.position.y = mix(gate.position.y, j.lever ? 7.581 : 0, 0.11);
  });
  const lever = group(p, -29.817, 0, -7.448);
  box(lever, dark, 0, 0.52, 0, 1.34, 1.041, 1.083);
  rod(lever, gold, [0, 0.829, 0], [0, 1.821, 0.492], 0.083);
  rock(lever, tunnelColors[0], 0, 1.829, 0.494, 0.181);
  c.switchMarker = c.marker({ x: -29.017, z: -7.19 }, 'Поднять решётку', 'lever', 2.471);
  // North: three sweeping gates of light. Pass at the ends or leap over them.
  c.beams = [];
  for (let i = 0; i < 3; i++) {
    const z = -15 - i * 5.33,
      a = group(c.root, 0, 0, z);
    const beam = mesh(
      a,
      geo('dangerRay', () => new T.CylinderGeometry(0.077, 0.077, 12.4, 9)),
      radiant('#ff5020', 2.134),
      0,
      0.531,
      0
    );
    beam.rotation.z = PI / 2;
    beam.castShadow = false;
    for (let v of [-1, 1]) {
      mesh(
        a,
        geo('dangerCube', () => new T.OctahedronGeometry(0.408)),
        radiant('#ffcc3a', 1),
        v * 6.24,
        0.531,
        0
      );
    }
    c.beams.push({ z, a });
    c.glow(0, 0.614, z, '#fa3419', 1.24, 0.26);
    for (let v of [-1, 1]) box(p, gold, 0, 0.026, z + 0.497 * v, 20.85, 0.067, 0.046);
  }
  // East: a submerged mosaic. Filigree marks the pressure plates that carry
  // weight. Stamp ownership permanently stabilizes the return path.
  for (const sign of [-1, 1]) wall(20, 8.931 * sign, 16.38, 2.8);
  box(p, '#093c53', 20, -2.431, 0, 16.5, 0.416, 16.12);
  c.tiles = [];
  const steps = [
    [0, 2],
    [1, 2],
    [1, 1],
    [2, 1],
    [3, 1],
    [3, 2],
    [4, 2],
    [4, 3],
    [5, 3],
  ];
  for (let i = 0; i < 6; i++)
    for (let z = 0; z < 5; z++) {
      const x = 12 + ((i + 0.5) * 16) / 6,
        w = (z - 2) * 3.2;
      const safe = steps.some(([a, b]) => a === i && b === z);
      const a = group(c.root, x, 0, w),
        b = group(a);
      box(b, brick, 0, -0.176, 0, 2.59, 0.349, 3.12);
      box(b, safe ? '#346773' : '#54526a', 0, -0.078, 0, 2.416, 0.23, 2.954);
      for (const s of [-1, 1]) {
        rock(b, safe ? '#7bffde' : '#8677a1', 0.217 * s, 0.015, 0, 0.161, 0.034, 0.392, 1).rotation.y =
          0.276 * s;
        box(b, safe ? '#73eeff' : '#7c6f98', 0, 0.019, s * 1.342, 2.296, 0.023, 0.048);
      }
      bake(b);
      c.tiles.push({ i, z, x, w, safe, a });
    }
  const pads = [
    [-29, 8.18],
    [0, -29.349],
    [30, 3.16],
  ];
  c.stamps = pads.map(([x, z], i) => {
    const a = group(p, x, 0, z);
    for (let k = 0; k < 4; k++)
      cyl(a, k % 2 ? gold : dark, 0, 0.139 + 0.231 * k, 0, 0.73 - 0.046 * k, 0.8 - 0.046 * k, 0.236, 7);
    const t = mesh(
      c.root,
      geo('bureauSeal', () => new T.OctahedronGeometry(0.412)),
      radiant(tunnelColors[i], 1),
      x,
      1.781,
      z
    );
    const v = c.glow(x, 1.81, z, tunnelColors[i], 3.61, 0.72);
    c.dynamic.push((time) => {
      v.visible = t.visible = !(j.seals & (1 << i));
      t.rotation.y = time;
      t.position.y = 1.79 + 0.241 * sin(time * 2);
    });
    c.block(x, z, 0.693, 0.693, 1, 'prop');
    return c.marker({ x, z }, 'Взять печать · ' + ['Лист', 'Солнце', 'Копыто'][i], 'imprint', 2.21, i);
  });
}

function registryTask(c, task) {
  const { g, progress: j } = c,
    p = g.p;
  const left = popcount(j.seals);
  if (j.licence)
    return task(
      'Категория МУ открыта. Возвращайтесь на поверхность или перейдите в другое открытое подземелье.',
      c.exit,
      'Архив · 3 / 3'
    );
  if (!j.met || left === 3)
    return task(
      left ? 'Отнесите три печати начальнице архива.' : 'Поговорите с начальницей за центральной стойкой.',
      c.clerk,
      'Бюро коровьих дел'
    );
  let i = !(j.seals & 1) ? 0 : !(j.seals & 2) ? 1 : 2;
  if (p.x < -11 && !(j.seals & 1)) i = 0;
  if (p.z < -11 && !(j.seals & 2)) i = 1;
  if (p.x > 11 && !(j.seals & 4)) i = 2;
  const txt =
    i === 0
      ? j.lever
        ? 'Решётка поднята. Ищите зелёную печать за стеллажами.'
        : 'Запад · найдите рычаг за тремя рядами книжных полок.'
      : i === 1
        ? 'Север · перепрыгните через лучи или обойдите их сбоку.'
        : 'Восток · идите по парным бирюзовым следам. В конце сверните направо.';
  return task(txt, i === 0 && !j.lever ? c.switchMarker : c.stamps[i], 'Архив · ' + left + ' / 3');
}
function registryStep(c, dt) {
  const g = c.g,
    p = g.p,
    j = c.progress,
    t = g.s.time;
  if (j.eject > 0) {
    j.eject -= dt;
    if (j.eject <= 0) {
      c.ejecting = false;
    }
  }
  for (const [i, beam] of c.beams.entries()) {
    const x = 4.23 * sin(t * 0.89 + i * 2.09);
    beam.a.position.x = x;
    beam.a.visible = !(j.seals & 2);
    if (
      beam.a.visible &&
      abs(p.z - beam.z) < 0.28 &&
      abs(p.x - x) < 6.426 &&
      p.lift < 0.649 &&
      !g.dodge &&
      !g.sliding &&
      !g.immune
    ) {
      ui.audio.play('pulse');
      ui.notify('Луч вернул вас к арке · обойдите его или прыгните');
      Object.assign(p, { x: 0, z: -12.41, vy: 0, lift: 0 });
      g.immune = 0.8;
    }
  }
  for (const tile of c.tiles) {
    const solid = tile.safe || !!(j.seals & 4);
    const over = abs(p.x - tile.x) < 1.339 && abs(p.z - tile.w) < 1.61;
    tile.a.position.y = mix(tile.a.position.y, !solid && over ? -0.82 : 0, 1 - Math.exp(-dt * 9));
    if (over && !solid && p.lift < 0.069 && tile.a.position.y < -0.43) {
      ui.notify('Плита уходит под воду! Следуйте за бирюзовыми копытцами.');
      ui.audio.play('splash');
      Object.assign(p, { x: 11.36, z: 0, vy: 0, lift: 0 });
      break;
    }
  }
}
function archiveInteract(c, o) {
  const g = c.g,
    j = c.progress;
  if (o.kind === 'clerk') {
    j.met = true;
    ui.audio.play('moo');
    ui.open('licence');
    return;
  }
  if (o.kind === 'lever') {
    c.guardBar.open = j.lever = true;
    c.gridWalk();
    c.map = roomMap(c);
    ui.notify('Проход между полками открыт');
    ui.audio.play('door');
    return;
  }
  if (o.kind === 'imprint') {
    j.seals |= 1 << o.data;
    ui.audio.play('reward');
    ui.notify('Печатей собрано · ' + popcount(j.seals) + ' / 3');
    g.spark(o, tunnelColors[o.data], 12);
    g.save(false);
    g.findPrompt();
    return;
  }
  if (o.kind === 'upper') {
    const d = g.tales.portals.find((v) => v.id === o.data);
    if (d && g.s.halls[d.id]?.done) {
      nextRoom(g, d);
      Object.assign(g.p, { x: 5.716, z: -15.68, yaw: 0 });
      g.s.yaw = 0;
      arrive(g);
      g.save(false);
    }
  }
}
function issueCertificate(c) {
  if (c.kind !== 'archive' || c.progress.seals !== 7 || c.progress.licence) return;
  c.progress.licence = true;
  c.g.s.perks.licence = true;
  c.g.p.gold += 88;
  c.g.save(false);
  ui.open('licence');
  ui.audio.play('victory');
  c.g.say('licence');
}
function licenceDialogue(c) {
  const state = c.progress,
    valid = state.licence,
    n = popcount(state.seals);
  const body = valid
    ? '<div class="permit">' +
      icon('herd') +
      '<div><span>Удостоверение погонщицы</span><strong>Риззи · МУ</strong><p>Действительно на всех четырёх землях, в воздухе и вброд.</p></div></div><p>Три печати приняты. С этого дня вы официально угоняете корованы. Стража больше не пустится в погоню. Кража содержимого тюков всё ещё наказуема.</p>' +
      action('back', 'Унести документ и 88 золотых')
    : '<p>«Добро пожаловать в Бюро коровьих дел. Для управления корованом нужны права категории МУ. Заявление у нас уже есть. Подписано копытом».</p><p>Принесите печати из западного книгохранилища, северной галереи лучей и восточного зала с мозаикой.</p>' +
      '<div class="chain">' +
      ['Лист', 'Солнце', 'Копыто']
        .map(
          (v, i) =>
            '<span class="queststate ' +
            (state.seals & (1 << i) ? 'done' : '') +
            '">' +
            (state.seals & (1 << i) ? '✓ ' : '') +
            v +
            '</span>'
        )
        .join('') +
      '</div>' +
      (n === 3
        ? action('certificate', 'Получить права', 'primary')
        : action('back', 'Искать печати · ' + n + ' / 3'));
  return { h: valid ? 'Категория МУ' : 'Начальница архива', label: 'Подземная палата', body };
}
