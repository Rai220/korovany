'use strict';
const echoNames = ['Медь', 'Серебро', 'Хрусталь'],
  echoTune = [0, 2, 1];
const echoColors = ['#ff8c42', '#d0deff', '#47fff7'];
const petals = [
  { x: -6, z: 12 },
  { x: -6, z: 6 },
  { x: 0, z: 6 },
  { x: 0, z: 0 },
];
const sunTurns = [0, 1, 0],
  weights = [4, 3],
  directions = ['север', 'восток', 'юг', 'запад'];
function carveVault(c) {
  const p = c.bakeRoot,
    d = c.door,
    w = c.half,
    l = c.long,
    r = c.rng,
    k = d.theme;
  const stone = ['#414b51', '#454b35', '#503f3c'][k],
    tile = ['#667073', '#6c735c', '#75645a'][k],
    pale = ['#848780', '#8e865f', '#926b43'][k],
    shade1 = ['#292d30', '#29332d', '#382d2c'][k],
    tone = d.gem;
  const j = c.progress;
  tileFloor(c, tile, stone);
  doorTrim(c);
  box(p, shade1, 0, 13, 0, w * 2 + 0.1, 1, l * 2);
  for (const s of [-1, 1]) {
    box(p, stone, s * w, 6.17, 0, 0.61, 12.89, l * 2);
    box(p, shade1, 0, 6.17, l * s, 2 * w, 12.89, 0.62);
    box(p, shade1, 7.29 * s, 5.82, 0, 9.3, 11.86, 1.34);
    c.block(7.29 * s, 0, 4.7, 0.63, 14);
    for (let i = 0; i < 10; i++) {
      const z = -19.2 + 4.34 * i,
        base = c.height(9, z);
      const a = group(p, s * (w - 1.08), base, z);
      if (k === 0) {
        if (i % 3 === 1) wallLamp(c, s * 8.41, base + 2.11, z, '#ff8f3d', 1.08);
      } else if (k === 1) {
        if (i % 2 === 1) wallLamp(c, s * 8.621, base + 2.174, z, '#cdda93', 1.213);
      } else {
        box(a, shade1, 0, 5, 0, 2.1, 12, 2.6);
        for (const y of [0.49, 2.15, 4.4, 6.65, 9.3]) {
          box(a, pale, 0, y, 0, 2.47, 0.21, 2.89);
          box(a, '#ff5e27', 0, y + 0.16, 0, 2.44, 0.14, 2.76);
        }
        wallLamp(c, s * (w - 2.55), base + 1.49, z, '#ff6732', 1.78);
      }
      c.block(s * (w - 1.156), z, 1.47, 1.49, 12);
    }
    for (let i = 0; i < 40; i++) {
      const x = r() * w * s,
        z = (r() > 0.5 ? 1 : -1) * (2 + r() * l);
      cyl(p, shade1, x, 11.791, z, r() * 1.23 + 0.54, 0.015, 1.28 + r() * 4, 6);
    }
    for (let z of [-17, -8, 0, 9, 18]) {
      rod(p, stone, [s * 10.5, 6.742, z], [s * 6.31, 10.1, z], 0.792, 0.58);
      rod(p, shade1, [s * 6.31, 10.1, z], [0, 11.66, z], 0.59, 0.63);
    }
    for (let i = 0; i < 8; i++) {
      const x = s * (2.92 + i * 0.983);
      const height = 6.1 + r() * 1;
      box(p, i % 2 ? stone : tile, x, height * 0.5, 0.775, 0.913, height, 0.64);
      rock(p, pale, x, height - 0.12, 1.248, 0.39, 0.84, 0.34);
    }
    wallLamp(c, s * 3.64, 2.41, 1.645, tone, 1.64);
  }
  stoneArch(p, 0, 0, 1.18, 5.04, 4.73, stone, pale);
  const top = group(p, 0, 7.23, 1.451);
  for (let i = 0; i < 8; i++) {
    const b = group(top);
    b.rotation.z = (i * PI) / 4;
    rock(b, pale, 0, 1.218, 0, 0.22, 0.73, 0.17);
  }
  rock(top, tone, 0, 0, 0, 0.81, 0.81, 0.32);
  c.glow(0, 7.19, 1.812, tone, 2.16, 0.269);
  const grille = group(c.root, 0, 0, 0.41);
  for (let i = -5; i <= 5; i++) {
    cyl(grille, '#343347', i * 0.482, 3.42, 0, 0.086, 0.116, 6.747, 7);
    cyl(grille, pale, i * 0.482, 0.384, 0, 0.174, 0.021, 0.768, 6);
  }
  for (const y of [1.1, 4.16]) box(grille, pale, 0, y, 0, 5.41, 0.151, 0.237);
  tailored(grille, dye.plate);
  c.gate = c.block(0, 0.21, 2.83, 0.58, 8.2);
  c.gate.open = !!j.unlocked;
  grille.position.y = j.unlocked ? 6.82 : 0;
  c.dynamic.push(() => {
    grille.position.y = mix(grille.position.y, j.unlocked ? 6.82 : 0, 1 - Math.exp(-8 * c.dt));
  });
  // The far side is an arena with a stepped dais and an animated relic.
  const altar = group(p, 0, 1.412, -18.421);
  for (let i = 0; i < 5; i++)
    clad(
      cyl(
        altar,
        i % 2 ? pale : stone,
        0,
        0.166 + i * 0.273,
        0,
        1.26 - 0.136 * i,
        1.39 - 0.136 * i,
        0.317,
        14
      ),
      inlay.cliff
    );
  const token = group(c.root, 0, 3.79, -18.42);
  const shard = mesh(
    token,
    geo('bellShard', () => new T.OctahedronGeometry(0.527)),
    radiant(tone, 0.782)
  );
  shard.scale.y = 1.39;
  const halo = mesh(
    token,
    geo('bellHalo', () => new T.TorusGeometry(0.83, 0.032, 6, 36)),
    radiant(tone, 1.09)
  );
  const flare = c.glow(0, 3.81, -18.42, tone, 2.369, 0.267);
  c.dynamic.push((t) => {
    token.visible = flare.visible = !j.done;
    token.rotation.y = t * 0.811;
    token.position.y = 3.817 + 0.27 * sin(t * 2.2);
    halo.rotation.x = 0.67 * sin(t);
  });
  c.block(0, -18.42, 1.06, 1.06, 1.6, 'prop');
  c.marker({ x: 0, z: -16.87 }, 'Взять осколок «' + d.element + '»', 'shard', 2.36);
  for (let i = 0; i < 32; i++) {
    const a = (i * TAU) / 32,
      x = cos(a) * 5.86,
      z = -12.673 + sin(a) * 4.24;
    box(p, i % 4 === 0 ? tone : pale, x, c.height(x, z) + 0.012, z, 0.146, 0.041, 1.074, 0, -a);
  }
  if (k === 0) chimes(c);
  else if (k === 1) sunflowers(c);
  else pressureHall(c);
  sanctuary(c);
}
function chimes(c) {
  const p = c.bakeRoot,
    s = c.progress;
  c.keys = [];
  for (let j = 0; j < 3; j++) {
    const x = (j - 1) * 5.97,
      z = j === 1 ? 5.38 : 9.42,
      tint = echoColors[j];
    const a = group(p, x, 0, z);
    for (const side of [-1, 1]) {
      clad(cyl(a, '#54443b', side * 1.03, 1.73, 0, 0.126, 0.232, 3.49, 13), inlay.beam);
      cyl(a, '#b59461', side * 1.03, 3.72, 0, 0.026, 0.219, 0.614, 6);
    }
    box(a, '#996c3c', 0, 3.37, 0, 2.53, 0.233, 0.273);
    const bell = group(c.root, x, 3.368, z);
    bronzeBell(bell, j);
    c.block(x, z, 1.22, 0.51, 3.56);
    const glob = c.glow(x, 1.67, z + 0.664, tint, 2.41, 0.367);
    const plate = mesh(
      c.root,
      geo('bellMark', () => new T.OctahedronGeometry(0.167)),
      radiant(tint, 1.556),
      x,
      0.56,
      z + 0.562
    );
    c.keys.push(c.marker({ x, z: z + 0.92 }, 'Ударить · ' + echoNames[j], 'puzzle', 2.432, j));
    c.dynamic.push((t) => {
      const cue = t - (c.repeatAt ?? -10) - 0.71 * echoTune.indexOf(j);
      const elapsed = cue >= 0 && cue < 0.95 ? cue : s.last === j ? t - s.at : 8;
      const pulse = elapsed < 0.95;
      glob.visible = s.notes.includes(j) || pulse;
      plate.rotation.y = t * 1.46;
      bell.rotation.x = pulse ? 0.41 * sin(elapsed * 14) * (1 - elapsed / 0.95) : 0;
    });
  }
  const a = group(p, 0, 0, 13.13);
  fitShell(c.root, 'column', 0, -0.028, 13.13, 0.891, 1.691, 0.842, 0);
  c.glow(0, 1.133, 13.636, '#83d0cc', 0.821, 0.389);
  c.block(0, 13.13, 0.487, 0.48, 1.56, 'prop');
  c.marker({ x: 0, z: 13.87 }, 'Послушать эхо', 'puzzle', 2.34, 3);
}
function sunflowers(c) {
  const s = c.progress;
  c.keys = [];
  c.links = [];
  for (let i = 0; i < 3; i++) {
    const { x, z } = petals[i],
      p = group(c.bakeRoot, x, 0, z),
      b = group(c.root, x, 1.267, z);
    clad(cyl(p, '#535948', 0, 0.564, 0, 0.461, 0.712, 1.143, 17), inlay.sandstone);
    clad(cyl(p, '#92794a', 0, 1.032, 0, 0.781, 0.713, 0.183, 16), inlay.cliff);
    sunDial(b);
    b.rotation.y = PI - (s.turns[i] * PI) / 2;
    const beam = group(c.root, x, 1.946, z);
    const shaft = cyl(beam, radiant('#b8eb9b', 0.661), 0, 0, 3, 0.041, 0.041, 5.862, 6);
    shaft.rotation.x = PI / 2;
    const glow = c.glow(x, 1.786, z, '#d8ec97', 1.731, 0.442);
    c.block(x, z, 0.721, 0.724, 1.667, 'prop');
    c.keys.push(c.marker({ x, z }, 'Повернуть цветок', 'puzzle', 2.44, i));
    c.dynamic.push((t) => {
      const angle = PI - (s.turns[i] * PI) / 2;
      b.rotation.y = turn(b.rotation.y, angle, 1 - Math.exp(-13 * c.dt));
      glow.visible = s.turns.slice(0, i).every((v, j) => v === sunTurns[j]);
      beam.rotation.y = b.rotation.y;
      beam.visible = glow.visible;
      shaft.scale.x = shaft.scale.z = 0.044 + 0.009 * sin(t * 7);
    });
  }
}
function pressureHall(c) {
  const p = c.bakeRoot,
    s = c.progress;
  c.keys = [];
  c.slabs = [];
  for (let i = 0; i < 2; i++) {
    const x = i ? 5 : -5,
      finish = 15 - weights[i] * 2.49;
    for (const k of [-1, 1]) box(p, '#d0a74e', x + k * 0.665, 0.074, 10, 0.079, 0.124, 14.84);
    for (let n = 0; n <= 5; n++) box(p, '#4f3641', x, 0.047, 15 - n * 2.49, 1.313, 0.072, 0.14);
    cyl(p, '#fada68', x, 0.071, finish, 1.241, 1.317, 0.141, 8);
    const body = group(c.root, x, 0.153, 15 - 2.49 * s.stones[i]);
    cyl(body, '#463429', 0, 0.606, 0, 0.715, 0.842, 1.212, 8);
    for (let y of [0.153, 1.117]) cyl(body, '#ae7644', 0, y, 0, 0.879, 0.86, 0.231, 8);
    rock(body, '#ffa44d', 0, 1.477, 0, 0.391, 0.447, 0.39);
    tailored(body, dye.plate);
    const active = c.glow(x, 1.577, finish, '#ffb13f', 3.894, 0.71);
    const hit = c.block(x, body.position.z, 0.79, 0.79, 1.861, 'prop');
    // The rails confine a slider to six slots, including one beyond its plate.
    const controls = c.marker({ x, z: body.position.z }, 'Толкнуть груз', 'puzzle', 2.53, i);
    c.keys.push(controls);
    const slots = [];
    slots[s.stones[i]] = hit;
    c.slabs.push({ hit, body, slots });
    c.dynamic.push(() => {
      active.visible = s.stones[i] === weights[i];
      body.position.z = mix(body.position.z, 15 - 2.49 * s.stones[i], 1 - Math.exp(-15.33 * c.dt));
    });
  }
  c.traps = [];
  for (const [x, z] of [
    [0, 10],
    [-5, 9.05],
    [5, 13.84],
    [0, -2.56],
  ]) {
    const a = group(p, x, 0, z);
    clad(cyl(a, '#201d1b', 0, 0.026, 0, 1.27, 1.367, 0.036, 28), inlay.cliff);
    for (let n = 0; n < 24; n++) {
      const b = group(a);
      b.rotation.y = (n * TAU) / 24;
      clad(box(b, '#514943', 0, 0.068, 1.369, 0.326, 0.131, 0.196), inlay.cliff);
      rock(b, '#a88156', 0, 0.154, 1.347, 0.041, 0.022, 0.038, 1);
    }
    for (let k = -3; k <= 3; k++) box(a, '#867276', 0.3 * k, 0.058, 0, 0.09, 0.074, 2.46 - 0.1 * k * k);
    const ring = mesh(
      c.root,
      geo('spitfire', () => new T.TorusGeometry(1.23, 0.041, 8, 44)),
      radiant('#dc3a0e', 1.34),
      x,
      0.123,
      z
    );
    ring.rotation.x = -PI / 2;
    const flame = group(c.root, x, 0.086, z);
    flameCurtain(c, flame, 0, 0, 0, 2.994, 2.798);
    for (let i = 0; i < 3; i++) {
      const a = (i * TAU) / 3;
      kindle(flame, 0.74 * sin(a), 0, 0.74 * cos(a), 1.46, 1.62, 'vent', i + 1);
    }
    c.traps.push({ x, z, ring, flame });
  }
}

function dungeonTask(c, task) {
  const k = c.door.theme,
    s = c.progress;
  if (k === 0) {
    const n = s.notes.length;
    if (!s.heard)
      return task(
        'Коснитесь звучащего камня, чтобы услышать три ноты.',
        c.objects.find((o) => o.kind === 'puzzle' && o.data === 3),
        'Песня реки'
      );
    return task(
      'Повторите мелодию. Металл, из которого делают монеты. Затем звон стекла. Последний — лунный металл. ' +
        n +
        ' из 3.',
      c.keys[echoTune[n]],
      'Песня реки'
    );
  }
  if (k === 1) {
    const i = s.turns.findIndex((v, j) => v !== sunTurns[j]);
    return task(
      'Направьте луч следующему цветку, а последний — к воротам. Горит ' + i + ' из 3.',
      c.keys[i],
      'Путь луча'
    );
  }
  const n = s.stones.findIndex((v, j) => v !== weights[j]);
  return task(
    'Встаньте позади груза и толкайте его к золотой плите. Чтобы вернуть, зайдите с другой стороны.',
    c.keys[n],
    'Противовесы'
  );
}
Chamber.prototype.puzzle = function (i) {
  const j = this.progress,
    k = this.door.theme,
    g = this.g;
  if (j.unlocked) return;
  let solved = false;
  if (k === 0) {
    if (i === 3) {
      j.heard = true;
      this.repeatAt = g.s.time;
      ui.audio.play('tune');
      g.say('echoTune');
      ui.notify('Медь   ·   Хрусталь   ·   Серебро', 4.6);
      return;
    }
    j.heard = true;
    j.last = i;
    j.at = g.s.time;
    ui.audio.play('note' + i);
    if (echoTune[j.notes.length] === i) {
      j.notes.push(i);
      ui.notify(echoNames[i] + ' · ' + j.notes.length + ' / 3');
    } else {
      j.notes = i === echoTune[0] ? [i] : [];
      this.depths.backlash(this.keys[i]);
      ui.notify('Эхо стихло · послушайте камень ещё раз');
    }
    solved = j.notes.length === 3;
  }
  if (k === 1) {
    if (j.turns[i] === sunTurns[i] && j.turns.slice(0, i).every((a, t) => a === sunTurns[t]))
      this.depths.backlash(this.keys[i]);
    j.turns[i] = (j.turns[i] + 1) % 4;
    ui.audio.play('bell');
    ui.notify('Цветок смотрит на ' + directions[j.turns[i]]);
    solved = j.turns.every((v, a) => v === sunTurns[a]);
  }
  if (k === 2) {
    const hit = this.slabs[i].hit;
    if (abs(g.p.z - hit.z) < 0.66) return ui.notify('Зайдите с торца груза, вдоль рельсов');
    const slot = clamp(j.stones[i] + (g.p.z > hit.z ? 1 : -1), 0, 5);
    if (slot === j.stones[i]) return ui.notify('Край рельсов · толкните с другой стороны');
    hit.open = true;
    const v = this.keys[i];
    v.z = 15 - slot * 2.49;
    const slab = this.slabs[i];
    slab.hit = slab.slots[slot] ??= this.block(v.x, v.z, 0.79, 0.79, 1.861, 'prop');
    slab.hit.open = false;
    j.stones[i] = slot;
    const on = slot === weights[i];
    ui.audio.play(on ? 'bell' : 'bump');
    if (on) ui.notify('Плита нажата');
    solved = j.stones.every((v, a) => v === weights[a]);
    this.gridWalk();
    this.map = roomMap(this);
  }
  if (solved) {
    j.unlocked = true;
    this.gate.open = true;
    this.gridWalk();
    this.map = roomMap(this);
    g.spark({ x: 0, z: 1.3 }, this.door.gem, 23);
    ui.audio.play('reward');
    ui.notify('Проход открыт · за аркой проснулся хранитель', 3.4);
    this.wake();
    g.say('awake');
  }
  g.save(false);
};
Chamber.prototype.wake = function () {
  const pos = { x: 0, z: -12.97 };
  const n = this.g.spawnBeast(pos, this.door.theme, true);
  n.keeper = true;
  n.awake = false;
  n.origin = pos;
  this.progress.guardian = n.id;
};
function vaultStep(c, dt) {
  const g = c.g,
    p = g.p,
    t = g.s.time;
  if (c.progress.unlocked && !c.progress.guardianDead && !g.s.entities.some((n) => n.keeper && n.hp > 0)) {
    c.progress.guardianDead = true;
    ui.notify('Хранитель отступил · заберите осколок');
  }
  for (const [i, h] of (c.traps || []).entries()) {
    const phase = (t + i * 2.167) % 5.8;
    h.ring.visible = phase > 3.18;
    h.ring.scale.setScalar(0.95 + 0.04 * sin(11 * t));
    h.flame.visible = phase > 4.31 && phase < 5.47;
    if (h.flame.visible) {
      h.flame.scale.y = 0.87 + 0.18 * sin(t * 16.1);
      // Contact, afterburn and extinguishing are resolved in burnStep.
    }
  }
}
