'use strict';
const homesteads = [
  ['Зал Старой Ивы', 'Дом травницы', 'Дом следопыта', 'Ткацкая', 'Пекарня жёлудей'],
  ['Дворец Солнца', 'Дом картографа', 'Казарма стражи'],
  ['Чёрный форт', 'Кузница Морока', 'Дом звонаря'],
  ['Трактир «Джва года»', 'Сыроварня', 'Дом пастуха', 'Аптека', 'Гильдия погонщиков'],
];
const ruins = [
  {
    id: 'echo',
    x: -14.5,
    z: -29.2,
    turn: 0,
    name: 'Пещера эха',
    gem: '#42edff',
    element: 'Капля',
    goal: 'Спойте камням мелодию водопада.',
  },
  {
    id: 'roots',
    x: -86,
    z: -56,
    turn: PI * 0.5,
    name: 'Корневая крипта',
    gem: '#93f774',
    element: 'Росток',
    goal: 'Соедините светом три цветка.',
  },
  {
    id: 'forge',
    x: 56,
    z: 92,
    turn: PI,
    name: 'Кузня грозы',
    gem: '#ff8344',
    element: 'Искра',
    goal: 'Поставьте оба противовеса на золотые плиты.',
  },
];
const materialCache = new Map();
function radiant(color, power = 0.44) {
  const k = color + ':' + power;
  if (!materialCache.has(k))
    materialCache.set(
      k,
      new T.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: power, side: T.DoubleSide })
    );
  return materialCache.get(k);
}
function shine(parent, x, y, z, col, size = 1.4, alpha = 0.39) {
  const m = new T.SpriteMaterial({
    map: blob,
    color: col,
    transparent: true,
    depthWrite: false,
    opacity: alpha,
    blending: T.AdditiveBlending,
  });
  const s = new T.Sprite(m);
  s.position.set(x, y, z);
  s.scale.setScalar(size);
  s.userData.glow = true;
  parent.add(s);
  return s;
}
function releaseGlows(root) {
  root.traverse((o) => {
    if (o.userData.glow) o.material.dispose();
  });
}
function doorsForValley(wld) {
  const doors = [];
  for (let f = 0; f < 4; f++) {
    const castle = f === 1 || f === 2;
    const put = (j, x, z, dir, kind = 'house') => {
      const v = atBase(f, x, z);
      doors.push({
        ...v,
        f,
        id: f + '-' + j,
        name: homesteads[f][j],
        kind,
        turn: dir ?? (f < 2 ? 0 : PI),
        theme: j,
      });
    };
    put(0, 0, 0.83, undefined, castle ? 'castle' : 'house');
    for (let s of [-1, 1]) {
      const j = s < 0 ? 1 : 2;
      if (!castle) put(j, s * 9.053, f === 0 ? 2.82 : 0.69);
      put(castle ? j : j + 2, s * (castle ? 13.04 : 13.17), castle ? 4.62 : 6, (-s * PI) / 2);
    }
  }
  const frames = group(wld.root);
  for (const d of doors) {
    let x = d.x - sin(d.turn) * 0.58,
      z = d.z - cos(d.turn) * 0.58;
    const p = group(frames, x, altitude(d.x, d.z), z);
    p.rotation.y = d.turn;
    const tall = d.kind === 'castle',
      y = tall ? 3.94 : 2.63;
    const gem = d.f === 2 ? '#ff633f' : d.f === 0 ? '#6deec0' : '#ffde7c';
    box(p, '#4d3934', 0, y, 0, 0.299, 0.299, 0.095, 0, 0, 0.785);
    box(p, gem, 0, y, 0.056, 0.181, 0.181, 0.08, 0, 0, 0.785);
    shine(wld.root, x, p.position.y + y, z, gem, 0.611, 0.334);
    if (tall) {
      const b = group(p);
      for (let i = 0; i < 6; i++) {
        const a = group(b, 0, y, 0);
        a.rotation.z = (TAU * i) / 6;
        rock(a, '#e6b671', 0, 0.463, -0.02, 0.047, 0.161, 0.036);
      }
    }
  }
  bakeCraft(frames);
  for (const [j, t] of ruins.entries()) {
    const p = group(wld.root, t.x, altitude(t.x, t.z), t.z);
    p.rotation.y = t.turn;
    buriedGate(wld, p, t, j);
    wld.block(t.x, t.z, j === 1 ? 1.13 : 3.52, j === 1 ? 3.52 : 1.13, 5.1, 'portal');
    const v = { x: t.x + sin(t.turn) * 2.44, z: t.z + cos(t.turn) * 2.44 };
    doors.push({ ...t, ...v, f: zoneAt(t.x, t.z), kind: 'dungeon', theme: j });
  }
  return doors;
}
// A room owns its own colliders and draw list. Exterior entities stay in
// s.room.exterior so a save made inside also restores the exact herd outside.
class Chamber {
  constructor(outside, g, door, journal) {
    this.outside = outside;
    this.g = g;
    this.door = door;
    this.progress = journal;
    this.root = group(scene);
    this.objects = [];
    this.dynamic = [];
    this.lights = [];
    this.lanterns = [];
    this.grid = new Map();
    this.blocks = [];
    this.flags = [];
    this.shops = [];
    this.grove = {};
    this.bakeRoot = group(this.root);
    this.kind = door.kind;
    this.lower = this.kind === 'dungeon' && !!g.s.room?.depth;
    if (this.lower) this.door = { ...door, name: depthsLore[door.theme].title };
    this.half = this.kind === 'dungeon' ? 12 : this.kind === 'castle' ? 10 : 6.6;
    this.long = this.kind === 'dungeon' ? 22 : this.kind === 'castle' ? 16 : 7.2;
    if (this.kind === 'archive') this.half = this.long = 32;
    this.exit = { x: 0, z: this.long - 0.63, name: 'На улицу' };
    this.fog = scene.fog;
    this.spawn = { x: 0, z: this.long - 4.23, yaw: PI };
    this.pathGrid();
    this.rng = rng(473 + 173 * door.theme + 647 * door.f);
    this.marker(this.exit, this.lower ? 'Подняться в храм' : 'Выйти в долину', 'out', 2.26);
  }
  pathGrid() {
    this.access = this.outside.access.slice();
    this.prev = this.outside.prev;
    this.queue = this.outside.queue;
  }
  block(x, z, w, d, h = 6, kind = 'wall') {
    const b = { x, z, w, d, top: this.height(x, z) + h, kind };
    this.blocks.push(b);
    for (let j = floor((z - d - 1) / 5); j <= floor((z + d + 1) / 5); j++)
      for (let i = floor((x - w - 1) / 5); i <= floor((x + w + 1) / 5); i++) {
        const k = j * 100 + i;
        if (!this.grid.has(k)) this.grid.set(k, []);
        this.grid.get(k).push(b);
      }
    return b;
  }
  gridWalk() {
    this.access.fill(0);
    for (let z = Math.ceil(-this.long); z <= this.long; z++)
      for (let x = Math.ceil(-this.half); x <= this.half; x++)
        if (!this.near(x, z, 0.45)) this.access[(z + EDGE) * GRID + x + EDGE] = 1;
  }
  height(x, z) {
    if (this.lower) return depthHeight(this.door.theme, z);
    if (this.kind === 'castle') return clamp((-z - 6.4) * 0.38, 0, 1.52);
    if (this.kind === 'dungeon') return clamp((-z - 4.2) * 0.35, 0, 1.4);
    return 0;
  }
  near(x, z, r = 0.37, y = -99, cameraProbe = false, actor = null) {
    // Navigation routes stay on top of built bridges. The player may step
    // off, jump a gap or recover on the nearest unlocked landing.
    if (
      this.lower &&
      !actor &&
      !cameraProbe &&
      y === -99 &&
      this.depths?.spans &&
      !this.depths.support(x, z, r)
    )
      return true;
    return this.around(x, z).some(
      (b) => !b.open && abs(b.x - x) < b.w + r && abs(b.z - z) < b.d + r && b.top > y
    );
  }
  support(p) {
    let y = this.height(p.x, p.z),
      s = 0;
    for (const b of this.around(p.x, p.z)) {
      if (b.open || b.kind === 'wall' || abs(b.x - p.x) > b.w + 0.36 || abs(b.z - p.z) > b.d + 0.36) continue;
      if (b.top <= y + (p.lift || 0) + 0.31) s = max(s, b.top - y);
    }
    return s;
  }
  marker(q, label, kind, r = 2, data = null) {
    const a = { x: q.x, z: q.z, label, kind, r, data };
    this.objects.push(a);
    return a;
  }
  glow(x, y, z, color, size = 1.68, opacity = 0.53) {
    const p = shine(this.root, x, y, z, color, size, opacity);
    this.lights.push([p, opacity]);
    return p;
  }
  build() {
    const f = this.door.f,
      dungeon = this.kind === 'dungeon' || this.kind === 'archive',
      castle = this.kind === 'castle';
    const beam = new T.DirectionalLight(dungeon ? 0xcad7ff : 0xffe4a3, dungeon ? 1.18 : 1.85);
    beam.position.set(-5, 12, 7);
    beam.castShadow = true;
    beam.shadow.mapSize.set(1024, 1024);
    beam.shadow.normalBias = 0.022;
    Object.assign(beam.shadow.camera, { left: -14, right: 14, bottom: -14, top: 14, near: 0.1, far: 56 });
    this.sun = beam;
    this.root.add(beam);
    this.root.add(
      new T.HemisphereLight(
        dungeon ? 0xa5ceff : castle ? 0xe4edff : 0xffeac8,
        0x95717d,
        this.kind === 'dungeon' ? 1.696 : dungeon ? 1.02 : 1.54
      )
    );
    const tint = dungeon ? this.door.gem : f === 2 ? '#ff5b31' : '#ffc064';
    this.point = new T.PointLight(dungeon ? '#ffddbc' : tint, dungeon ? 11 : 18, 11, 1.68);
    this.root.add(this.point);
    this.ambient = new T.PointLight(
      dungeon ? new T.Color(tint).lerp(new T.Color('#f0c89f'), 0.569) : tint,
      dungeon ? 33 : 49,
      14,
      1.72
    );
    this.ambient.position.set(0, 3.63, this.kind === 'archive' ? -0.672 : -this.long * 0.63);
    if (this.kind === 'archive') this.ambient.color.set('#fbb969');
    this.root.add(this.ambient);
    this.halo = new T.PointLight('#ff8b30', 0, 6.13, 1.78);
    this.root.add(this.halo);
    if (this.kind === 'house') {
      this.ambient.color.set('#ff9039');
      this.ambient.position.set(0, 0.789, -5.193);
      this.point.color.set('#ffebcb');
      this.point.intensity = 8;
    }
    scene.fog = new T.FogExp2(dungeon ? 0x152036 : castle ? 0x533f44 : 0x744631, dungeon ? 0.026 : 0.013);
    if (this.kind === 'archive') storehouse(this);
    else if (dungeon) {
      this.depths = new VaultJourney(this);
      if (!this.lower) {
        carveVault(this);
        metroPortal(this, { x: 6.12, z: -20.37 }, 0, 'Спуститься в подземный архив', '#65ffe4', 'archive');
      }
      this.depths.awaken();
    } else if (castle) greatHall(this);
    else cottage(this);
    const shell = bakeCraft(this.bakeRoot, dungeon ? 'vault' : castle ? 'hall' : 'cabin');
    // The roof is part of this mesh. It must not shadow the entire
    // playable floor when the directional key enters through a skylight.
    if (this.depths) shell.castShadow = false;
    this.gridWalk();
    this.g.s.entities.forEach((n) => this.g.attach(n));
    if (
      this.g.s.entities.length === 0 &&
      this.kind === 'dungeon' &&
      !this.lower &&
      this.progress.unlocked &&
      !this.progress.guardianDead
    )
      this.wake();
    this.map = this.lower ? this.depths.map(roomMap(this)) : roomMap(this);
    return this;
  }
  available(a) {
    if (a.kind === 'depth') return this.depths.available(a.data);
    if (a.kind === 'below') return !!this.progress.done;
    if (a.kind === 'lever') return !this.progress.lever;
    if (a.kind === 'imprint') return !(this.progress.seals & (1 << a.data));
    if (a.kind === 'chest') return !this.progress.chest && (this.kind !== 'castle' || this.progress.sigil);
    if (a.kind === 'rune') return !this.progress.sigil;
    if (a.kind === 'puzzle') return !this.progress.unlocked;
    if (a.kind === 'shard') return this.progress.guardianDead && !this.progress.done;
    return true;
  }
  offer(add) {
    for (const o of this.objects)
      if (this.available(o))
        add(
          o,
          o.r,
          o.kind === 'depth' ? this.depths.label(o) : o.label,
          'room',
          o.kind === 'out' ? 3 : o.kind === 'depth' && !this.lower ? 1.43 : 2
        );
  }
  objective() {
    const d = this.door,
      p = this.progress,
      where = (key) => this.objects.find((a) => a.kind === key);
    const task = (text, goal, tag) => ({ name: d.name, text, where: goal, tag: tag || 'В помещении' });
    if (this.lower) return this.depths.objective(task);
    if (d.kind === 'archive') return registryTask(this, task);
    if (d.kind === 'dungeon') {
      if (p.done)
        return task(
          'За алтарём справа есть ход в архив. Главный выход ведёт обратно в долину.',
          this.exit,
          'Сокровище найдено'
        );
      if (!p.unlocked) return dungeonTask(this, task);
      if (!p.guardianDead)
        return task(
          'Заманите хранителя в светящийся круг и сорвите печать, чтобы оглушить его.',
          this.g.s.entities.find((n) => n.hp > 0),
          'Хранитель'
        );
      return task('Возьмите осколок с алтаря.', where('shard'), 'Небесный звон');
    }
    if (d.kind === 'castle' && !p.sigil)
      return task('Поднимитесь к трону. Найдите печать от сокровищницы.', where('rune'), 'Тронный зал');
    if (!p.chest)
      return task(
        'Найдите сундук и осмотрите зал.',
        where('chest'),
        d.kind === 'castle' ? 'Сокровищница' : 'Гостеприимство'
      );
    return task(
      d.kind === 'castle'
        ? 'Печать у вас. Возвращайтесь в долину.'
        : 'Здесь можно отдохнуть и приготовить настой.',
      this.exit
    );
  }
  interact(o) {
    const s = this.g.s,
      p = s.hero,
      j = this.progress;
    if (!this.available(o)) return;
    if (o.kind === 'out') return this.lower ? changeDepth(this, false) : leaveRoom(this.g);
    if (o.kind === 'depth') return this.depths.strike(o.data);
    if (o.kind === 'below') return descend(this);
    if (this.kind === 'archive') return archiveInteract(this, o);
    if (o.kind === 'chest') {
      j.chest = true;
      const cash = this.kind === 'castle' ? 81 : 12 + this.door.theme * 3;
      p.gold += cash;
      p.potions++;
      if (this.kind === 'castle') {
        p.maxHp += 10;
        p.health += 10;
      }
      this.g.spark(o, '#ffe070', 16);
      ui.audio.play('reward');
      ui.notify(
        'В сундуке ' + cash + ' золота и настой' + (this.kind === 'castle' ? ' · +10 здоровья' : ''),
        3
      );
    } else if (o.kind === 'rune') {
      j.sigil = true;
      this.g.say('seal', true);
      ui.audio.play('bell');
      this.g.spark(o, '#65ffdd', 21);
      ui.notify('Печать снята · сокровищница открыта');
    } else if (o.kind === 'puzzle') this.puzzle(o.data);
    else if (o.kind === 'shard') {
      j.done = true;
      s.fragments |= 1 << this.door.theme;
      p.maxHp += 12;
      p.health = p.maxHp;
      p.potions += 2;
      p.gold += 44;
      p.bleed = 0;
      clearBurn(this.g);
      this.g.spark(o, this.door.gem, 30);
      ui.audio.play('victory');
      relicLine(this.g);
      ui.open('fragment');
      this.g.save(false);
    } else if (['bed', 'stove', 'book', 'host'].includes(o.kind)) {
      this.current = o;
      ui.open(o.kind);
      if (o.kind === 'host') this.g.say(hostLine(this.door));
    }
    this.g.findPrompt();
  }
  update(p, t) {
    this.dt = clamp(t - (this.lastTick ?? t), 0, 0.11);
    this.lastTick = t;
    const height = this.height(p.x, p.z);
    const hour = this.g.s.weather.hour;
    climate.light.value = smooth(5.46, 7.03, hour) * (1 - smooth(17.093, 18.946, hour));
    this.point.position.set(p.x, 2.65 + height, p.z + 1);
    if (this.kind === 'castle') this.point.intensity = 8.7;
    this.sun.intensity =
      this.kind === 'dungeon' || this.kind === 'archive' ? 1.237 : 0.526 + climate.light.value * 1.242;

    this.ambient.intensity =
      this.kind === 'house'
        ? 10.6 * heatPulse(t, this.hearth?.userData.heat || 0)
        : (this.kind === 'dungeon' ? 27 : this.kind === 'archive' ? 33 : 21) + sin(t * 7.3) * 2.1;
    let nearest = null,
      near = Infinity;
    for (const v of this.lanterns) {
      const d = dist(v, p);
      if (d < near) {
        nearest = v;
        near = d;
      }
    }
    if (nearest) {
      this.halo.position.set(nearest.x, nearest.y, nearest.z);
      this.halo.intensity = 9.5 * (1 - smooth(2.5, 7, near)) * heatPulse(t, nearest.flame.userData.heat);
    }
    for (const v of this.traps || [])
      if (v.flame.visible && dist(v, p) < 6.4) {
        this.halo.position.set(v.x, 1.51, v.z);
        this.halo.intensity = 28.5 * heatPulse(t, 0.513);
        break;
      }
    this.dynamic.forEach((update) => update(t));
    this.depths?.update(t);
    for (const [glow, base] of this.lights)
      glow.material.opacity = base * (1 + 0.091 * sin(t * 6 + glow.position.x * 13));
    if (this.guide) {
      const a = this.guide;
      a.root.rotation.y = angle(a.root.position, p);
      a.pose(t, 0);
    }
  }
  tick(dt) {
    if (this.kind === 'dungeon') {
      if (!this.lower) vaultStep(this, dt);
      this.depths.tick(dt);
    }
    if (this.kind === 'archive') registryStep(this, dt);
  }
  disposeRoom() {
    this.depths?.dispose();
    for (const m of this.releases || []) m.dispose();
    this.sun.shadow.dispose();
    releaseGlows(this.root);
    disposeTree(this.root);
    scene.fog = this.fog;
  }
  dispose() {
    rizzi.root.removeFromParent();
    this.disposeRoom();
    inside = null;
    this.outside.dispose();
  }
}
for (const method of ['around', 'clear', 'move', 'path']) Chamber.prototype[method] = World.prototype[method];
function arrive(g) {
  (g.orbs || []).forEach((v) => clearThrown(v.q));
  (g.faults || []).forEach((v) => clearThrown(v.root));
  g.faults = [];
  g.orbs = [];
  g.shots.forEach((v) => v.obj.removeFromParent());
  g.fx.forEach((v) => v.m.removeFromParent());
  g.trails.forEach((v) => returnTrail(v.m));
  g.shots.length = g.trails.length = g.fx.length = 0;
  g.lockedEnemy = null;
  g.focus = g.target = null;
  g.hitPause = g.dodge = g.cool = g.shake = g.combatPose = g.attackTime = g.sliding = 0;
  g.immune = 1.4;
  g.guard = false;
  g.duel.clear();
  g.p.gliding = g.p.swimming = g.p.dance = false;
  ui.keys = {};
  ui.axis = { x: 0, y: 0 };
  ui.lastMap = -1;
  $('tags').replaceChildren();
  ui.markers = [];
  rizzi.ready = false;
  const a = g.actors.get(g.p);
  a.speed = 0;
  world.root.add(a.root, a.contact);
  g.place(0);
  g.updateCamera();
  world.update(g.p, g.s.time);
  g.findPrompt();
  ui.draw();
  $('scene').animate?.([{ filter: 'brightness(.15)' }, { filter: 'brightness(1)' }], { duration: 520 });
}
function enterRoom(g, door, restore = null) {
  if (inside) return;
  if (g.p.gliding || g.p.lift > 2 || g.p.launch) return;
  if (g.mount) return ui.notify('Сойдите с коровы у входа');
  if (g.s.contract) return ui.notify('Закончите сопровождение или отмените его на карте');
  const p = g.p,
    s = g.s;
  const state = (s.halls[door.id] ??= { visits: 0, notes: [], turns: [3, 3, 2], stones: [0, 0] });
  state.turns ??= state.unlocked ? [0, 1, 0] : [3, 3, 2];
  state.notes ??= state.unlocked ? [0, 2, 1] : [];
  state.stones ??= state.unlocked ? [4, 3] : [0, 0];
  if (!restore) state.visits = (state.visits || 0) + 1;
  s.room = { id: door.id, exterior: s.entities, home: { x: p.x, z: p.z, yaw: door.turn, lift: 0, vy: 0 } };
  if (door.kind === 'dungeon' && restore?.depth) s.room.depth = true;
  s.entities = state.guests || [];
  delete state.guests;
  inside = new Chamber(world, g, door, state);
  inside.actors = g.actors;
  g.actors = new Map([[p, g.actors.get(p)]]);
  world.root.visible = false;
  world = inside;
  if (restore)
    Object.assign(p, { x: restore.x, z: restore.z, lift: restore.lift, vy: restore.vy, yaw: restore.yaw });
  else Object.assign(p, { ...inside.spawn, lift: 0, vy: 0 });
  s.yaw = restore?.heading ?? p.yaw;
  s.pitch = restore?.pitch ?? (inside.kind === 'dungeon' ? 0.047 : 0.136);
  s.room.home.x = door.x;
  s.room.home.z = door.z;
  world.build();
  arrive(g);
  if (!restore) {
    if (door.kind !== 'dungeon') ui.notify(door.name, 2);
    ui.audio.play('door');
    if (door.kind === 'dungeon') g.say(door.id, true);
    else if (door.id === '3-0') g.say('welcome', true);
  }
}
function leaveRoom(g) {
  if (!inside) return;
  const place = inside,
    s = g.s,
    room = s.room;
  place.progress.guests = place.lower ? place.progress.upperGuard || [] : s.entities;
  delete place.progress.upperGuard;
  s.entities = room.exterior;
  s.room = null;
  Object.assign(g.p, room.home);
  s.yaw = g.p.yaw;
  s.pitch = 0.116;
  world = place.outside;
  world.root.visible = true;
  inside = null;
  g.actors = place.actors;
  if (s.companion && !s.companion.id) {
    const n = g.spawn(
      { x: g.p.x + 1.43, z: g.p.z + 1.83, title: s.companion.name },
      s.companion.side,
      'ally',
      g.role
    );
    n.title = s.companion.name;
    s.companion.id = n.id;
    s.order.mode = 'follow';
  }
  arrive(g);
  place.disposeRoom();
  ui.audio.play('door');
  ui.notify(peakView(g.p.x, g.p.z));
}
function restoreOutside(s) {
  const p = s.hero;
  const data = {
    id: s.room.id,
    pose: {
      x: p.x,
      z: p.z,
      lift: p.lift,
      yaw: p.yaw,
      vy: p.vy,
      heading: s.yaw,
      pitch: s.pitch,
      depth: !!s.room.depth,
    },
  };
  s.halls[s.room.id].guests = s.entities;
  s.entities = s.room.exterior;
  Object.assign(p, s.room.home);
  s.yaw = p.yaw;
  s.room = null;
  return data;
}
