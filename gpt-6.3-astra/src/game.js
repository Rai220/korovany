'use strict';
const SAVE_KEY = 'korovany.gpt-6.3-astra.v1';
const markets = [
  { name: 'Лечение', desc: 'Полное здоровье и остановка кровотечения', cost: 10, key: 'heal' },
  { name: 'Лечебный настой', desc: 'Восполняет 45 здоровья и останавливает кровь', cost: 12, key: 'potion' },
  { name: 'Стальной наруч', desc: 'Протез руки возвращает блок и силу удара', cost: 38, key: 'arm' },
  { name: 'Шарнирная нога', desc: 'Протез возвращает бег и прыжок', cost: 38, key: 'leg' },
  { name: 'Зоркий глаз', desc: 'Магический протез вернёт полный обзор', cost: 38, key: 'eye' },
  { name: 'Закалка оружия', desc: 'На 6 больше урона мечом и луком', cost: 48, key: 'power' },
  { name: 'Усиление доспеха', desc: 'На 15 больше запаса здоровья', cost: 40, key: 'armor' },
  { name: 'Наёмник', desc: 'Воин вашей стороны присоединится к отряду', cost: 32, key: 'recruit' },
];
const route = [
  { x: -28, z: -28 },
  { x: 0, z: 0 },
  { x: -28, z: 28 },
  { x: -48, z: 28 },
  { x: -48, z: -28 },
  { x: -28, z: -28 },
];
function newCampaign(role) {
  let spawn = atBase(role, 0, 14.62),
    yaw = role === 2 ? 0 : PI;
  const hero = {
    ...spawn,
    f: role,
    yaw,
    health: 110,
    maxHp: 110,
    stam: 100,
    lift: 0,
    vy: 0,
    wounds: { arm: 0, leg: 0, eye: 0 },
    bleed: 0,
    nextInjury: floor(Math.random() * 3),
    hits: 0,
    gold: 28,
    potions: 3,
    range: role === 0,
    power: 0,
    kills: 0,
    loot: 0,
    injuries: 0,
  };
  return {
    version: 1,
    time: 0,
    hero,
    yaw,
    pitch: role === 0 ? 0.065 : -0.016,
    entities: [],
    wagon: { ...route[0], yaw: PI * 0.25, index: 1, wait: 38, looted: 0, travel: 0 },
    contract: null,
    deliveries: 0,
    next: 1,
    stage: 0,
    raid: role === 0 ? 6 : 0,
    defeated: 0,
    enemyCount: 0,
    conquered: [],
    won: false,
    order: { mode: role === 2 ? 'follow' : 'hold', ...atBase(role, 0, 7), target: 1 },
    nextEvent: role === 2 ? 36 : 92,
  };
}
function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (
      s?.version === 1 &&
      s.hero?.health > 0 &&
      Array.isArray(s.entities) &&
      s.wagon &&
      s.order &&
      [0, 1, 2].includes(s.hero.f)
    )
      return s;
  } catch {}
  return null;
}
class Game {
  constructor(role, save = null) {
    this.s = save || newCampaign(role);
    this.p = this.s.hero;
    this.role = this.p.f;
    this.actors = new Map();
    this.trails = [];
    this.fx = [];
    this.shots = [];
    this.cool = 0;
    this.attackTime = 0;
    this.attackDuration = 0.4;
    this.dodge = 0;
    this.immune = 0;
    this.combo = 0;
    this.shake = 0;
    this.didHit = false;
    this.hitPause = 0;
    this.lastSaved = this.s.time;
    this.prompt = null;
    this.target = null;
    this.focus = null;
    this.nextSound = 0;
    this.attach(this.p, true);
    if (!save) {
      for (let f = 0; f < 3; f++) {
        const own = f === role,
          count = own ? (role === 2 ? 4 : role === 0 ? 2 : 2) : 4;
        for (let i = 0; i < count; i++) {
          let q = atBase(
            f,
            ...[
              [-1.6, 5.49],
              [2.181, 6.14],
              [-4.62, 3.58],
              [4.81, 3.07],
            ][i],
          );
          this.spawn(q, f, own ? 'ally' : 'garrison', f);
        }
        if (!own) this.spawn(atBase(f, 0, 1.567), f, 'garrison', f, true);
      }
      if (role === 1) this.spawn(atBase(1, -1.87, 10.74), 1, 'commander', 1);
    } else for (let n of this.s.entities) this.attach(n);
    this.place();
    this.placeWagon();
    this.updateCamera();
    world.update(this.p, this.s.time);
    this.findPrompt();
  }
  attach(n, hero = false) {
    const a = makeActor(n.f, hero || n.elite);
    if (n.elite) {
      a.root.scale.setScalar(1.254);
      rigid(a.skull, 'diadem' + n.f, (g) => {
        cyl(g, '#f8b24b', 0, 0.156, 0, 0.208, 0.192, 0.046, 10);
        for (let i = 0; i < 8; i++) {
          const b = group(g);
          b.rotation.y = (i * PI) / 4;
          cyl(b, '#ffda7c', 0, 0.223, 0.196, 0.006, 0.045, i % 2 ? 0.143 : 0.234, 4);
          rock(b, '#c03724', 0, 0.172, 0.213, 0.017, 0.026, 0.023);
        }
      });
    }
    if (n.type === 'commander') a.root.scale.setScalar(1.126);
    const contact = shadow(world.root, 1.57, 1.3);
    world.root.add(a.root);
    this.actors.set(n, { ...a, contact, step: 0, speed: 0, path: [], retry: 0, anim: 0, hurt: 0 });
  }
  spawn(pos, f, type, home = -1, elite = false) {
    const hp = elite ? 238 : type === 'commander' ? 280 : type === 'ally' ? 87 : type === 'garrison' ? 78 : 54;
    let n = {
      ...pos,
      f,
      type,
      home,
      elite,
      smash: false,
      smashTime: 0,
      id: this.s.next++,
      yaw: pos.z < 0 ? 0 : PI,
      hp,
      maxHp: hp,
      dead: 0,
      looted: false,
      origin: { x: pos.x, z: pos.z },
      cool: 0.85,
      delay: 0,
      fight: 0,
    };
    if (world.near(n.x, n.z, 0.48)) {
      for (let i = 0; i < 160; i++) {
        const x = pos.x + sin(i * 2.4) * i * 0.047,
          z = pos.z + cos(i * 2.4) * i * 0.047;
        if (!world.near(x, z, 0.57) && abs(x) < 94 && abs(z) < 94) {
          n.x = x;
          n.z = z;
          break;
        }
      }
    }
    n.origin = { x: n.x, z: n.z };
    this.s.entities.push(n);
    this.attach(n);
    return n;
  }
  get fighters() {
    return this.s.entities.filter((n) => n.type === 'ally' && n.hp > 0);
  }
  get commander() {
    return this.s.entities.find((n) => n.type === 'commander');
  }
  hostile(n) {
    return n.type !== 'commander' && n.type !== 'ally';
  }
  nearbyEnemy(range = 9) {
    return this.s.entities.some((n) => this.hostile(n) && n.hp > 0 && dist(n, this.p) < range);
  }
  objective() {
    const s = this.s,
      role = this.role;
    const task = (name, text, where, tag = 'Задача') => ({ name, text, where, tag });
    const raid = s.entities
      .filter((n) => n.type === 'raid' && n.hp > 0)
      .sort((a, b) => dist(this.p, a) - dist(this.p, b));
    const def = () =>
      task(
        role === 1 ? 'На страже дворца' : 'Защитите деревню',
        s.raid > 0
          ? 'До нападения ' + Math.ceil(s.raid) + ' с. Приготовьтесь к бою.'
          : 'Разбейте налётчиков. Побеждено ' + s.defeated + ' из ' + s.enemyCount + '.',
        raid[0] || world.flags[role],
        'Оборона',
      );
    const cap = (i) =>
      task(
        'Захватите ' + ['Серебролесье', 'дворец', 'Чёрный форт'][i],
        'Победите гарнизон и поднимите своё знамя у ворот.',
        world.flags[i],
        'Штурм',
      );
    const follow = () =>
      task('К командиру', 'Подойдите к командиру и нажмите E, чтобы получить приказ.', this.commander, 'Служба');
    const work = s.contract;
    if (work)
      return task(
        work.started ? 'Охраняйте корован' : 'К повозке',
        !work.started
          ? 'Повозка ждёт к северу от рынка. Подойдите к ней.'
          : 'Защищайте груз от разбойников. Прочность ' +
              Math.ceil(work.hp) +
              '% · осталось ' +
              Math.ceil(max(0, s.wagon.z + 28)) +
              ' м.',
        s.wagon,
        'Заказ купца',
      );
    if (s.won) return task('Свободная игра', 'Путешествуйте, торгуйте и защищайте свои земли.', null, 'Победа');
    if (role === 0) {
      if (s.stage === 0) return def();
      if (s.stage === 1)
        return task('Ограбьте корован', 'Догоните повозку и нажмите E у груза.', s.wagon, 'Добыча');
      return cap(2);
    }
    if (role === 1) {
      if (s.stage === 1) return def();
      if (s.stage === 3) return cap(s.order.target);
      if (s.stage === 4)
        return task('Вернитесь с победой', 'Доложите командиру о захвате крепости.', this.commander, 'Служба');
      return follow();
    }
    if (s.order.mode === 'assault' && !s.conquered.includes(s.order.target)) return cap(s.order.target);
    return task(
      'Свергните императора',
      'Откройте приказы клавишей C или ведите войско ко дворцу сами.',
      world.flags[1],
      'Поход',
    );
  }
  escort() {
    const w = this.s.wagon;
    if (this.s.contract || w.looted > 0) return;
    if (this.nearbyEnemy(9)) return ui.notify('Сначала оторвитесь от преследователей');
    Object.assign(w, route[3], { index: 4, yaw: PI, wait: 0 });
    this.s.contract = { hp: 100, started: false, wave: 0, away: 0 };
    this.focus = null;
    ui.close();
    ui.notify('Встречайте корован на северном выезде');
  }
  endEscort(success, reason = '') {
    const s = this.s;
    if (!s.contract) return;
    s.contract = null;
    s.wagon.wait = 11;
    for (let n of s.entities) if (n.type === 'bandit') n.type = 'ambush';
    if (success) {
      this.p.gold += 85;
      this.p.potions += 2;
      s.deliveries++;
      ui.audio.play('reward');
      ui.notify('Груз доставлен · +85 золота и 2 настоя', 4);
    } else if (reason) {
      s.wagon.looted = 58;
      ui.notify(reason, 4);
    }
  }
  escortStep(dt) {
    const s = this.s,
      w = s.wagon,
      job = s.contract,
      d = dist(w, this.p);
    if (!job.started) {
      if (d > 7.8) return;
      job.started = true;
      ui.notify('В путь! Держитесь рядом с повозкой');
    }
    if (d > 22) job.away += dt;
    else job.away = 0;
    if (job.away > 6) return this.endEscort(false, 'Заказ провален · Корован остался без охраны');
    if (d > 18) return;
    if (job.wave < 2 && w.z < [21, -3][job.wave]) {
      for (let i = 0; i < 2 + job.wave; i++) {
        const q = { x: w.x + (i % 2 ? 1 : -1) * (6 + i), z: w.z - 6.98 - i * 1.733 };
        this.spawn(q, 4, 'bandit');
      }
      job.wave++;
      ui.audio.play('order');
      ui.notify('Разбойники! Защитите повозку');
    }
    for (let n of s.entities) if (n.hp > 0 && n.type === 'bandit' && dist(n, w) < 3.16) job.hp -= dt * 9;
    if (job.hp <= 0) return this.endEscort(false, 'Заказ провален · Груз потерян');
    if (w.z <= -27.93) return this.endEscort(true);
    const step = dt * 2.21;
    w.z -= step;
    w.travel += step;
  }
  issue(mode, target = 1) {
    const s = this.s,
      p = this.p;
    if (this.role !== 2) return;
    s.order = { mode, target, x: p.x, z: p.z };
    ui.notify(
      mode === 'hold'
        ? 'Отряд удерживает позицию'
        : mode === 'follow'
          ? 'Отряд следует за вами'
          : 'Штурм начался · ' + factions[target].home,
    );
    ui.audio.play('order');
  }
  receive(target = 2) {
    const s = this.s;
    if (s.stage === 0) {
      s.stage = 1;
      s.raid = 4;
    } else if (s.stage === 2) {
      s.stage = 3;
      s.order = { mode: 'follow', target };
      this.reinforce(3);
      ui.notify('Приказ получен · ' + factions[target].home);
    } else if (s.stage === 4) this.win();
    ui.audio.play('order');
  }
  reinforce(count) {
    let n = this.fighters.length;
    for (; n < count; n++)
      this.spawn(
        { x: this.p.x + (n % 2 ? 1 : -1) * (1.43 + floor(n / 2)), z: this.p.z + 1.64 },
        this.role,
        'ally',
        this.role,
      );
  }
  victoryCheck(i) {
    const s = this.s;
    if ((this.role === 0 && s.stage >= 2 && i === 2) || (this.role === 2 && i === 1)) this.win();
    if (this.role === 1 && s.stage === 3 && s.order.target === i) {
      s.stage = 4;
      ui.notify('Крепость взята · Вернитесь к командиру');
    }
  }
  win() {
    if (this.s.won) return;
    this.s.won = true;
    this.p.gold += 100;
    ui.audio.play('victory');
    this.save(false);
    ui.open('victory');
  }
  event(dt) {
    let s = this.s,
      p = this.p,
      f = this.role;
    if (s.raid > 0 && (s.raid -= dt) <= 0) {
      let invaders = f === 0 ? [1, 2, 1, 2] : [4, 0, 2, 4, 0];
      s.enemyCount = invaders.length;
      s.defeated = 0;
      invaders.forEach((side, i) => {
        let loc = atBase(
          f,
          ...[
            [-11, 4.731],
            [11.79, 5.642],
            [9.962, 2.547],
            [6.773, 11.54],
            [-10.311, 8.92],
          ][i],
        );
        const n = this.spawn(loc, side, 'raid', f);
        if (i === 3) {
          n.hunter = true;
          n.hp = n.maxHp = 78;
        }
      });
      ui.notify(f === 0 ? 'На деревню напали!' : 'Шпионы и партизаны у ворот!');
      ui.audio.play('order');
    }
    if (
      ((f === 0 && s.stage === 0) || (f === 1 && s.stage === 1)) &&
      s.enemyCount &&
      s.defeated >= s.enemyCount
    ) {
      s.stage++;
      p.gold += 24;
      s.order.mode = f === 0 ? 'follow' : 'hold';
      ui.audio.play('reward');
      ui.notify('Оборона завершена · +24 золота');
      if (f === 0 && p.loot > 0) {
        s.stage = 2;
        this.reinforce(2);
      }
    }
    if (!s.contract && s.time >= s.nextEvent) {
      s.nextEvent = s.time + 82 + Math.random() * 36;
      if (
        !this.nearbyEnemy(14) &&
        zoneAt(p.x, p.z) !== 3 &&
        s.entities.filter((n) => n.type === 'ambush' && n.hp > 0).length < 4
      ) {
        let a = s.yaw + (Math.random() - 0.5);
        for (let k = 0; k < 2; k++) {
          let pos = {
            x: clamp(p.x + sin(a + 0.32 * k) * 14, -93, 93),
            z: clamp(p.z + cos(a + 0.32 * k) * 14, -93, 93),
          };
          this.spawn(pos, f === 0 ? (k ? 1 : 2) : k ? 0 : 4, 'ambush', f);
        }
        ui.notify('Засада! Рядом вражеский отряд');
        ui.audio.play('order');
      }
    }
  }
  save(loud = true) {
    if (this.p.health <= 0) return false;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.s));
      this.lastSaved = this.s.time;
      if (loud) ui.notify('Игра сохранена');
      return true;
    } catch {
      if (loud) ui.notify('Браузер не разрешил запись');
      return false;
    }
  }
  wound() {
    const p = this.p;
    for (let i = 0; i < 3; i++) {
      const kind = ['arm', 'leg', 'eye'][p.nextInjury++ % 3];
      if (p.wounds[kind]) continue;
      p.wounds[kind] = 1;
      p.injuries++;
      if (kind !== 'eye') p.bleed = 1.68;
      ui.notify(
        {
          arm: 'Потеряна рука · H остановит кровь',
          leg: 'Потеряна нога · H остановит кровь',
          eye: 'Потерян глаз · У торговца есть протез',
        }[kind],
        4,
      );
      break;
    }
  }
  medicine() {
    const p = this.p;
    if (!p.potions) return ui.notify('Нет настоев · Загляните к торговцу');
    if (p.health >= p.maxHp && !p.bleed) return ui.notify('Здоровье в норме');
    const blood = p.bleed,
      amount = min(45, p.maxHp - p.health);
    p.potions--;
    p.health += amount;
    p.bleed = 0;
    ui.audio.play('heal');
    ui.notify(
      blood ? 'Настой выпит · Кровотечение остановлено' : 'Настой · +' + Math.ceil(amount) + ' здоровья',
    );
  }
  canBuy(item) {
    let p = this.p,
      k = item.key;
    if (k in p.wounds) return p.wounds[k] === 1;
    if (k === 'heal') return p.health < p.maxHp || !!p.bleed;
    if (k === 'recruit') return this.fighters.length < 6;
    if (k === 'armor') return p.maxHp < 170;
    if (k === 'power') return p.power < 24;
    return true;
  }
  buy(index) {
    const item = markets[index],
      p = this.p,
      k = item.key;
    if (!this.canBuy(item) || p.gold < item.cost) return false;
    p.gold -= item.cost;
    if (k === 'heal') {
      p.health = p.maxHp;
      p.bleed = 0;
    }
    if (k === 'potion') p.potions++;
    if (k === 'power') p.power += 6;
    if (k === 'armor') {
      p.maxHp += 15;
      p.health += 15;
    }
    if (k === 'recruit') this.reinforce(this.fighters.length + 1);
    if (k in p.wounds) {
      p.wounds[k] = 2;
      if (k !== 'eye') p.bleed = 0;
    }
    ui.audio.play('reward');
    ui.notify(item.name + ' · Оплачено');
    return true;
  }
  findPrompt() {
    const p = this.p,
      s = this.s;
    let items = [];
    const offer = (q, r, label, kind, priority = 0) => {
      let d = dist(p, q);
      if (d <= r) items.push({ q, d: d - priority, label, kind });
    };
    if (this.commander && [0, 2, 4].includes(s.stage) && !s.won)
      offer(this.commander, 3.42, s.stage === 4 ? 'Доложить командиру' : 'Получить приказ', 'talk', 4);
    for (let q of world.shops) offer(q, 3.36, 'Торговля и лечение', 'shop', 1.5);
    if (!s.wagon.looted)
      offer(
        s.wagon,
        4.12,
        s.contract ? 'Сорвать заказ и ограбить' : 'Ограбить корован',
        'loot',
        s.contract ? -1 : 2.1,
      );
    for (let q of world.flags)
      if (
        q.f !== 3 &&
        q.f !== p.f &&
        !s.conquered.includes(q.f) &&
        (p.f === 2 ||
          (p.f === 0 && s.stage >= 2 && q.f === 2) ||
          (p.f === 1 && s.stage === 3 && s.order.target === q.f))
      )
        offer(
          q,
          3.2,
          'Поднять знамя',
          'capture',
          s.entities.some((n) => n.hp > 0 && n.home === q.f && n.type === 'garrison') ? 0.74 : 4,
        );
    for (let n of s.entities) if (n.dead && !n.looted && this.hostile(n)) offer(n, 2.7, 'Обыскать', 'search');
    items.sort((a, b) => a.d - b.d);
    this.prompt = items[0] || null;
  }
  interact() {
    this.findPrompt();
    const a = this.prompt,
      p = this.p,
      s = this.s;
    if (!a) return ui.notify('Подойдите ближе к цели');
    const q = a.q;
    if (a.kind === 'shop' || a.kind === 'talk') return ui.open(a.kind);
    if (a.kind === 'search') {
      q.looted = true;
      p.gold += 9;
      if (q.id % 3 === 0) p.potions++;
      ui.notify('+9 золота' + (q.id % 3 === 0 ? ' · +1 настой' : ''));
      ui.audio.play('reward');
    }
    if (a.kind === 'loot') {
      this.endEscort(false);
      if (this.focus === q) this.focus = null;
      q.looted = 86;
      p.gold += 64;
      p.potions += 2;
      p.loot++;
      q.wait = 1.5;
      if (p.f === 0 && s.stage === 1) {
        s.stage = 2;
        this.reinforce(3);
      }
      ui.notify('Корован ограблен · +64 золота и 2 настоя', 3);
      ui.audio.play('reward');
      for (let i of [-1, 1]) this.spawn({ x: q.x + i * 4.8, z: q.z + 4.6 }, this.role === 1 ? 4 : 1, 'ambush');
    }
    if (a.kind === 'capture') {
      let guards = s.entities.filter((n) => n.home === q.f && n.type === 'garrison' && n.hp > 0);
      if (guards.length) {
        this.focus = guards[0];
        return ui.notify('Осталось защитников · ' + guards.length);
      }
      s.conquered.push(q.f);
      p.gold += 60;
      this.raise(q.f);
      this.victoryCheck(q.f);
      if (!s.won) {
        ui.audio.play('reward');
        ui.notify(factions[q.f].home + ' · Захвачено! +60 золота');
      }
    }
    this.findPrompt();
  }
  raise(i) {
    let a = atBase(i, 0, 0.576),
      g = group(world.root, a.x, surface(a.x, a.z), a.z);
    if (i === 2) g.rotation.y = PI;
    banner(g, this.role, 0, 5.7, 0.561, 2.326, 3.357);
    bake(g);
  }
  travel(i) {
    if (this.s.contract) return ui.notify('Завершите или отмените заказ на карте');
    if (this.nearbyEnemy(9)) return ui.notify('В бою перемещение недоступно');
    if (this.p.bleed) return ui.notify('Сначала остановите кровотечение');
    if (i !== this.role && i !== 3 && !this.s.conquered.includes(i)) return;
    const p = this.p,
      s = this.s;
    Object.assign(p, atBase(i, 0, 13.93), { lift: 0, vy: 0, yaw: i < 2 ? PI : 0 });
    s.yaw = p.yaw;
    s.pitch = 0.074;
    if (s.order.mode === 'follow')
      this.fighters.forEach((n, k) => {
        Object.assign(n, atBase(i, (k % 2 ? 1 : -1) * (1.17 + floor(k / 2) * 0.826), 11.622));
        this.actors.get(n).path = [];
      });
    this.focus = null;
    this.target = null;
    this.immune = 1.2;
    ui.close();
    ui.notify(factions[i].home);
  }
  respawn() {
    let p = this.p,
      s = this.s;
    this.endEscort(false, 'Корован остался без охраны');
    Object.assign(p, atBase(this.role, 0, 14), {
      health: p.maxHp,
      stam: 100,
      bleed: 0,
      wounds: { arm: 0, leg: 0, eye: 0 },
      lift: 0,
      vy: 0,
      potions: max(2, p.potions),
      gold: max(0, p.gold - 15),
    });
    p.yaw = s.yaw = this.role === 2 ? 0 : PI;
    s.pitch = 0.074;
    this.immune = 4;
    this.hitPause = 0;
    this.reinforce(2);
    ui.close();
  }

  faceGoal() {
    const q = this.focus || this.objective().where;
    if (!q) return;
    this.s.yaw = angle(this.p, q);
    this.s.pitch = 0.106;
  }
  jump() {
    let p = this.p;
    if (p.wounds.leg === 1) return ui.notify('Для прыжка нужен протез ноги');
    if (p.lift <= world.support(p) + 0.01 && p.stam >= 10) {
      p.vy = 7.1;
      p.lift += 0.015;
      p.stam -= 10;
      ui.audio.play('step');
    }
  }
  roll() {
    if (this.dodge || this.p.stam < 21 || this.p.wounds.leg === 1) return;
    this.p.stam -= 21;
    this.dodge = 0.285;
    this.immune = 0.36;
    this.dodgeAngle = this.moveAngle ?? this.s.yaw;
    ui.audio.play('swing');
  }
  acquire(range = this.p.range) {
    const p = this.p;
    let best = Infinity,
      t = null;
    for (let n of this.s.entities) {
      if (!this.hostile(n) || n.hp <= 0) continue;
      const d = dist(n, p);
      if (d > (range ? 35 : 3.4)) continue;
      const delta = cos(angle(p, n) - this.s.yaw);
      if (range && delta < 0.694 && d > 4) continue;
      let score = d + (1 - delta) * (range ? 21 : 1.07);
      if (score < best && world.clear(p, n, 0.04)) {
        best = score;
        t = n;
      }
    }
    return t;
  }
  attack() {
    const p = this.p;
    if (this.cool > 0 || this.dodge > 0 || this.guard || p.stam < 6) return;
    this.attackDuration = p.range ? 0.638 : 0.454;
    this.cool = this.attackDuration * (p.wounds.arm === 1 ? 1.32 : 1.06);
    this.attackTime = this.attackDuration;
    this.didHit = false;
    this.aiming = p.range;
    this.target = this.acquire();
    p.yaw = this.target ? angle(p, this.target) : this.s.yaw;
    p.stam -= 6;
    this.combo = (this.combo + 1) % 3;
    if (!p.range) ui.audio.play('swing');
  }
  strike() {
    const p = this.p,
      damage =
        (this.aiming ? (this.role === 0 ? 40 : 30) : (this.role === 0 ? 31 : 39) + (this.combo === 0 ? 12 : 0)) +
        p.power;
    if (this.aiming) {
      const t = this.target && this.target.hp > 0 ? this.target : null;
      let a = t ? angle(p, t) : p.yaw,
        y = surface(p.x, p.z) + 1.493 + p.lift;
      const pitch = t
        ? Math.atan2(surface(t.x, t.z) + 1.14 - y, dist(p, t))
        : clamp(0.102 - this.s.pitch, -0.69, 0.52);
      const obj = group(world.root, p.x, y, p.z);
      rigid(obj, 'arrow', (g) => {
        rod(g, '#774322', [0, 0, -0.648], [0, 0, 0], 0.022);
        rod(g, '#e3dfc0', [0, 0, 0], [0, 0, 0.128], 0.055, 0.001);
        rod(g, '#ffcf56', [0, 0, -0.694], [0, 0, -0.493], 0.054, 0.027);
      });
      obj.rotation.order = 'YXZ';
      obj.rotation.set(-pitch, a, 0);
      this.shots.push({
        obj,
        damage,
        vel: vec(sin(a) * cos(pitch), sin(pitch), cos(a) * cos(pitch)).multiplyScalar(36),
        ttl: 1.8,
      });
      ui.audio.play('arrow');
    } else {
      this.slash(p);
      for (let n of this.s.entities) {
        if (
          !this.hostile(n) ||
          n.hp <= 0 ||
          dist(p, n) > 3.23 ||
          cos(angle(p, n) - p.yaw) < -0.07 ||
          !world.clear(p, n, 0.034)
        )
          continue;
        this.damage(n, damage, true);
      }
    }
  }
  slash(n, power = false) {
    if (dist(n, this.p) > 25) return;
    const own = n === this.p || !this.hostile(n);
    const m = ringMesh(
      power ? 4.18 : 1.92,
      power ? 0.187 : 0.141,
      power ? TAU : 2.457,
      own ? '#fff1ac' : '#ff9a5c',
      0.81,
    );
    m.position.set(n.x, surface(n.x, n.z) + (n.lift || 0) + (power ? 0.33 : 1.217), n.z);
    m.rotation.order = 'YXZ';
    m.rotation.set(0, n.yaw, power ? 0 : this.combo % 2 ? 0.267 : -0.251);
    this.trails.push({ m, power, time: 0 });
  }
  spark(p, c, count = 8) {
    for (let j = 0; j < count; j++) {
      const m = mesh(
        world.root,
        geo('spark', () => new T.IcosahedronGeometry(0.046)),
        c,
        p.x,
        surface(p.x, p.z) + 1.116,
        p.z,
      );
      let a = Math.random() * TAU;
      this.fx.push({
        m,
        dx: sin(a) * (2 + Math.random()),
        dy: Math.random() * 4,
        dz: cos(a) * 3,
        ttl: 0.24 + Math.random() * 0.18,
      });
    }
  }
  damage(n, value, fromPlayer = false) {
    if (n === this.p) {
      if (this.immune > 0 || n.health <= 0) return;
      if (this.guard && n.stam > 9) {
        n.stam -= 9;
        this.spark(n, '#fff2b7');
        ui.audio.play('block');
        this.immune = 0.19;
        return;
      }
      this.immune = 0.51;
      this.shake = 0.176;
      ui.flash();
      ui.audio.play('ouch');
      n.health = max(0, n.health - value);
      if (++n.hits % 4 === 0 && n.health > 0) this.wound();
      this.spark(n, '#ce5727', 4);
      return;
    }
    if (n.hp <= 0) return;
    if (n.type === 'commander') {
      n.hp = max(1, n.hp - value);
      return;
    }
    let damage = fromPlayer ? Math.round(value * (this.p.wounds.arm === 1 ? 0.64 : 1)) : value;
    n.hp = max(0, n.hp - damage);
    n.fight = 5;
    if (n.elite) n.awake = true;
    this.actors.get(n).hurt = 0.21;
    if (dist(n, this.p) < 17) {
      this.spark(n, '#ffbf53', 6);
      ui.audio.play('hit');
      if (fromPlayer) {
        this.hitPause = 0.036;
        ui.number(n, damage);
      }
    }
    if (n.hp <= 0) {
      n.dead = 0.001;
      n.delay = 0;
      if (n.type === 'raid') this.s.defeated++;
      if (n.elite) {
        this.p.gold += 30;
        ui.notify(captains[n.f] + ' · Победа! +30 золота');
        ui.audio.play('reward');
      }
      if (this.hostile(n)) {
        this.p.gold += 5;
        if (fromPlayer) this.p.kills++;
        if (dist(n, this.p) < 24) ui.number(n, '+5 ◈', true);
      }
      if (this.focus === n) this.focus = null;
    }
  }
  particles(dt) {
    for (let i = this.trails.length - 1; i >= 0; i--) {
      const t = this.trails[i];
      t.time += dt;
      const v = min(1, t.time / (t.power ? 0.34 : 0.195));
      t.m.material.opacity = 0.81 * (1 - v);
      t.m.scale.setScalar(t.power ? 0.26 + 0.92 * v : 0.781 + v * 0.452);
      if (!t.power) t.m.rotation.y += dt * 4.756;
      if (v >= 1) {
        disposeTree(t.m);
        this.trails.splice(i, 1);
      }
    }
    for (let j = this.shots.length - 1; j >= 0; j--) {
      const a = this.shots[j],
        v = a.obj.position,
        step = dt * 0.5;
      a.ttl -= dt;
      for (let i = 0; i < 2 && a.ttl > 0; i++) {
        v.addScaledVector(a.vel, step);
        a.vel.y -= step * 1.9;
        if (world.near(v.x, v.z, 0.01, v.y) || v.y < surface(v.x, v.z)) {
          a.ttl = 0;
          break;
        }
        for (let n of this.s.entities)
          if (this.hostile(n) && n.hp > 0 && dist(n, v) < 0.73 && abs(v.y - surface(n.x, n.z) - 1.13) < 1.106) {
            this.damage(n, a.damage, true);
            a.ttl = 0;
            break;
          }
      }
      if (a.ttl <= 0) {
        a.obj.removeFromParent();
        this.shots.splice(j, 1);
      }
    }
    for (let j = this.fx.length - 1; j >= 0; j--) {
      const a = this.fx[j];
      a.ttl -= dt;
      a.dy -= dt * 13;
      a.m.position.addScaledVector(vec(a.dx, a.dy, a.dz), dt);
      a.m.scale.setScalar(max(0.013, a.ttl * 3));
      if (a.ttl <= 0) {
        a.m.removeFromParent();
        this.fx.splice(j, 1);
      }
    }
  }
  updatePlayer(dt) {
    const p = this.p,
      s = this.s,
      k = ui.keys;
    this.immune = max(0, this.immune - dt);
    this.shake = max(0, this.shake - dt);
    this.cool = max(0, this.cool - dt);
    this.dodge = max(0, this.dodge - dt);
    const left = k.ArrowLeft || k.KeyQ,
      right = k.ArrowRight;
    s.yaw += ((left ? 1 : 0) - (right ? 1 : 0)) * dt * 2.73;
    s.pitch = clamp(s.pitch + ((k.ArrowDown ? 1 : 0) - (k.ArrowUp ? 1 : 0)) * dt * 1.48, -0.26, 1.07);
    const x = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0) + ui.axis.x,
      z = (k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0) - ui.axis.y;
    const moving = Math.hypot(x, z) > 0.17;
    this.moveAngle = moving ? s.yaw - Math.atan2(x, z) : null;
    this.guard = (k.Mouse2 || k.KeyF) && p.wounds.arm !== 1 && this.attackTime <= 0 && p.stam > 2;
    const sprint = moving && (k.ShiftLeft || k.ShiftRight) && p.stam > 1 && !this.guard && p.wounds.leg !== 1;
    p.stam = clamp(p.stam + dt * (sprint ? -13 : this.attackTime > 0 ? 3 : this.guard ? 6 : 22), 0, 100);
    if (k.Mouse0 || k.KeyJ) this.attack();
    if (this.attackTime > 0) {
      this.attackTime = max(0, this.attackTime - dt);
      if (!this.didHit && this.attackTime < this.attackDuration * 0.548) {
        this.didHit = true;
        this.strike();
      }
    }
    let speed = this.dodge ? 12 : p.wounds.leg === 1 ? 1.46 : this.guard ? 2.631 : sprint ? 8.931 : 5.216;
    if (!bridge(p.x, p.z) && channel(p.x, p.z) < -0.083 && p.lift < 0.314) speed *= 0.68;
    if (moving || this.dodge) {
      const a = this.dodge ? this.dodgeAngle : this.moveAngle;
      if (this.attackTime <= 0) p.yaw = turn(p.yaw, this.guard ? s.yaw : a, 1 - Math.exp(-17 * dt));
      world.move(p, sin(a) * speed * dt, cos(a) * speed * dt);
      if (p.lift <= 0.018 && s.time > this.nextSound) {
        this.nextSound = s.time + (sprint ? 0.23 : 0.322);
        ui.audio.play('step');
      }
    } else if (this.attackTime <= 0) p.yaw = turn(p.yaw, s.yaw, 1 - Math.exp(-9 * dt));
    const a = this.actors.get(p);
    a.speed = moving ? speed : 0;
    p.vy -= dt * 19.8;
    p.lift += p.vy * dt;
    const support = world.support(p);
    if (p.lift < support) {
      p.lift = support;
      p.vy = 0;
    }
    if (p.bleed) p.health = max(0, p.health - p.bleed * dt);
  }
  steer(n, goal, speed, stop, dt) {
    const a = this.actors.get(n);
    if (dist(n, goal) < stop) {
      a.speed = 0;
      return;
    }
    a.retry -= dt;
    if (a.retry <= 0) {
      a.retry = 0.51 + 0.047 * (n.id % 5);
      a.path = world.clear(n, goal, 0.42) ? [] : world.path(n, goal);
    }
    while (a.path.length && dist(n, a.path[0]) < 0.52) a.path.shift();
    const dest = a.path[0] || goal;
    let yaw = angle(n, dest);
    n.yaw = turn(n.yaw, yaw, 1 - Math.exp(-12 * dt));
    const dx = sin(yaw) * speed * dt,
      dz = cos(yaw) * speed * dt;
    const x = n.x,
      z = n.z;
    world.move(n, dx, dz);
    if (n.x === x && n.z === z && dt > 0) {
      if (!a.path.length) a.retry = 0;
      let side = n.id % 2 ? 1 : -1;
      world.move(n, -dz * side, dx * side);
    }
    a.speed = speed;
  }
  updateUnits(dt) {
    let s = this.s,
      p = this.p,
      units = s.entities;
    for (let j = units.length - 1; j >= 0; j--) {
      const n = units[j],
        a = this.actors.get(n);
      a.anim = max(0, a.anim - dt);
      a.hurt = max(0, a.hurt - dt);
      if (n.dead) {
        n.dead += dt;
        if (n.dead > (n.looted ? 16 : 95)) {
          a.root.removeFromParent();
          a.contact.removeFromParent();
          if (a.ring) {
            disposeTree(a.ring);
            disposeTree(a.area);
          }
          this.actors.delete(n);
          units.splice(j, 1);
        }
        continue;
      }
      const enemy = this.hostile(n),
        dp = dist(n, p);
      n.cool -= dt;
      n.fight = max(0, n.fight - dt);
      a.speed = 0;
      let target = enemy ? p : null,
        best = enemy ? dp : Infinity;
      for (let other of units) {
        if (other === n || other.hp <= 0) continue;
        const d = dist(n, other);
        if (d < 0.862 && d > 0.00001) world.move(n, (n.x - other.x) * 5 * dt, (n.z - other.z) * 5 * dt);
        if ((!n.hunter || dp > 16) && this.hostile(other) !== enemy && d < best) {
          best = d;
          target = other;
        }
      }
      if (dp < 1.066 && dp > 0.0001 && n.type !== 'commander')
        world.move(n, (n.x - p.x) * dt * 6, (n.z - p.z) * dt * 6);
      if (n.type === 'bandit' && s.contract && best > 3.33) {
        this.steer(n, s.wagon, 3.774, 1.962, dt);
        continue;
      }
      if (n.elite && !n.awake) {
        if (best > 8.27) continue;
        n.awake = true;
        if (dp < 23) {
          ui.notify(captains[n.f] + ' выходит на бой', 2.4);
          ui.audio.play('order');
        }
      }
      const aware = n.type === 'commander' ? 3.06 : n.type === 'garrison' ? 16 : n.type === 'ally' ? 11 : 22;
      if (n.delay > 0) {
        n.delay -= dt;
        if (n.delay <= 0) {
          this.slash(n, n.smash);
          if (n.smash) {
            for (let q of [p, ...units])
              if (
                (q === p || (q.hp > 0 && !this.hostile(q))) &&
                dist(n, q) < 4.22 &&
                world.clear(n, q, 0.06) &&
                !(q === p && p.lift > 0.71)
              )
                this.damage(q, q === p ? 26 : 34);
            if (dp < 9) {
              this.shake = 0.147;
              ui.audio.play('hit');
            }
          } else if (
            target &&
            best < 2.948 &&
            world.clear(n, target, 0.074) &&
            !(target === p && p.lift > 1.047)
          ) {
            this.damage(target, target === p ? (n.type === 'raid' ? 10 : n.elite ? 18 : 14) : enemy ? 14 : 17);
          }
        }
        continue;
      }
      if (target && best < max(aware, n.fight > 0 ? 34 : 0)) {
        if (best < 2.252 && world.clear(n, target, 0.06)) {
          n.yaw = angle(n, target);
          if (n.cool <= 0) {
            n.smash = n.elite && n.smashTime <= s.time;
            if (n.smash) n.smashTime = s.time + 4.248;
            n.cool = n.smash ? 1.97 : enemy ? 1.42 : 1.19;
            n.delay = n.smash ? 0.99 : enemy ? 0.393 : 0.26;
            a.anim = n.smash ? 1.34 : enemy ? 0.721 : 0.522;
          }
        } else if (n.type !== 'commander') this.steer(n, target, enemy ? 2.916 : 3.881, 1.714, dt);
        continue;
      }
      if (n.type === 'commander') {
        n.yaw = angle(n, p);
        continue;
      }
      if (n.type === 'raid') this.steer(n, world.flags[this.role], 2.98, 2.5, dt);
      else if (n.type === 'ambush') this.steer(n, p, 3.364, 1.876, dt);
      else if (n.type === 'garrison') this.steer(n, n.origin, 2.1, 0.516, dt);
      else if (n.type === 'ally') {
        const mode = s.order.mode,
          rad = n.id * 2.4;
        const goal = mode === 'follow' ? p : mode === 'hold' ? s.order : world.flags[s.order.target];
        let formation = {
          x: clamp(goal.x + sin(rad) * 2.41, -94, 94),
          z: clamp(goal.z + cos(rad) * 2.41, -94, 94),
        };
        if (world.near(formation.x, formation.z, 0.51)) formation = goal;
        this.steer(n, formation, mode === 'follow' && dp > 8 ? 8.321 : 4.751, 1.322, dt);
      }
    }
  }
  wagon(dt) {
    const w = this.s.wagon;
    if (this.s.contract) {
      this.escortStep(dt);
      return;
    }
    w.looted = max(0, w.looted - dt);
    if (w.wait > 0) {
      w.wait -= dt;
      return;
    }
    let q = route[w.index],
      d = dist(w, q);
    if (d < 0.18) {
      w.index = w.index === route.length - 1 ? 1 : w.index + 1;
      w.wait = w.looted ? 2 : 16;
      return;
    }
    const a = angle(w, q),
      speed = w.looted ? 3.1 : 1.686;
    w.yaw = turn(w.yaw, a, 1 - Math.exp(-3 * dt));
    w.travel += speed * dt;
    w.x += sin(a) * speed * dt;
    w.z += cos(a) * speed * dt;
  }
  // Resolve the cart and horse in the moving wagon's local frame.
  avoidWagon(n) {
    const w = this.s.wagon;
    if (n.dead || dist(n, w) > 4.64) return;
    const cs = cos(w.yaw),
      sn = sin(w.yaw),
      dx = n.x - w.x,
      dz = n.z - w.z;
    let u = cs * dx - sn * dz,
      v = sn * dx + cs * dz;
    const side = v > 0.895 ? 0.948 : 1.645,
      rear = -3.337,
      front = 3.612;
    if (abs(u) > side || v < rear || v > front) return;
    if (side - abs(u) < min(front - v, v - rear)) u = side * (u < 0 ? -1 : 1);
    else v = front - v < v - rear ? front : rear;
    world.move(n, w.x + u * cs + v * sn - n.x, w.z - u * sn + v * cs - n.z);
  }
  placeWagon() {
    const w = this.s.wagon,
      a = world.wagon;
    a.root.position.set(w.x, surface(w.x, w.z), w.z);
    a.root.rotation.y = w.yaw;
    for (let j of a.wheels) j.rotation.x = w.travel * 1.57;
    a.hooves.forEach((j, i) => (j.rotation.x = sin(w.travel * 3) * (i === 1 || i === 2 ? 0.53 : -0.53)));
  }
  place(dt = 0) {
    for (let [n, a] of this.actors) {
      if (n.elite && (a.ring || n.smash)) warned(n, a);
      const hero = n === this.p,
        visible = hero || dist(n, this.p) < 65;
      a.root.visible = a.contact.visible = visible;
      if (!visible) continue;
      const y = surface(n.x, n.z);
      a.root.position.set(n.x, y + (n.lift || 0), n.z);
      a.root.rotation.y = n.yaw;
      a.contact.position.set(n.x, y + 0.064, n.z);
      if (n.dead) a.speed = 0;
      a.step += dt * (4.6 + a.speed * 1.654);
      let hit = hero
        ? this.attackTime > 0
          ? 1 - this.attackTime / this.attackDuration
          : 0
        : a.anim > 0
          ? 1 - a.anim / (n.smash ? 1.34 : this.hostile(n) ? 0.721 : 0.522)
          : 0;
      a.pose(
        a.step,
        min(1, a.speed * 0.18),
        hit,
        hero && this.guard,
        hero && (this.attackTime ? this.aiming : n.range),
        n.wounds || {},
        min(1, (n.dead || 0) * 2.25),
        n.lift || 0,
      );
      if (a.hurt > 0) a.body.rotation.x -= a.hurt * 1.454;
      if (hero && this.dodge) {
        a.body.rotation.x += 0.97;
        a.body.position.y -= 0.39;
      }
    }
  }
  updateCamera() {
    const s = this.s,
      p = this.p;
    let a = s.yaw,
      tilt = s.pitch,
      h = surface(p.x, p.z) + 2.069 + p.lift * 0.73;
    let dir = vec(sin(a) * cos(tilt), -sin(tilt), cos(a) * cos(tilt));
    let pivot = vec(p.x, h, p.z),
      back = vec(-sin(a) * cos(tilt), sin(tilt) + 0.098, -cos(a) * cos(tilt));
    let length = 6.08;
    for (let i = 0.43; i < length; i += 0.178) {
      let x = p.x + i * back.x,
        y = h + i * back.y,
        z = p.z + i * back.z;
      if (y < surface(x, z) + 0.39 || world.near(x, z, 0.244, y - 0.266)) {
        length = max(0.31, i - 0.24);
        break;
      }
    }
    camera.position.copy(pivot).addScaledVector(back, length);
    this.actors.get(p).root.visible = length > 1.136;
    const look = pivot.clone().addScaledVector(dir, 6.12);
    if (this.shake > 0) look.y += sin(clock * 91) * this.shake;
    camera.lookAt(look);
    camera.updateMatrixWorld();
  }
  tick(dt) {
    if (ui.screen) return;
    if (this.hitPause > 0) {
      this.hitPause -= dt;
      return;
    }
    let remaining = dt;
    while (remaining > 0) {
      const d = min(remaining, 1 / 45);
      remaining -= d;
      this.s.time += d;
      this.event(d);
      this.wagon(d);
      this.updatePlayer(d);
      this.updateUnits(d);
      this.particles(d);
      this.avoidWagon(this.p);
      for (let n of this.s.entities) this.avoidWagon(n);
      if (this.p.health <= 0) {
        ui.open('death');
        break;
      }
    }
    this.place(dt);
    this.placeWagon();
    this.updateCamera();
    world.update(this.p, this.s.time);
    this.findPrompt();
    if (this.s.time - this.lastSaved >= 55 && !this.nearbyEnemy(12) && !this.p.bleed) this.save(false);
    ui.draw();
  }
}

const captains = ['Ильва Следопытка', 'Маршал Астор', 'Морок Железный'];
// Telegraphs and blade trails are short-lived geometry in world coordinates.
function ringMesh(radius, width, arc, color, alpha) {
  const v = [];
  for (let i = 0; i < 48; i++) {
    const polar = (j, r) => [r * sin((j / 48 - 0.5) * arc), 0, r * cos((j / 48 - 0.5) * arc)];
    const a = polar(i, radius),
      b = polar(i, radius - width),
      c = polar(i + 1, radius - width),
      d = polar(i + 1, radius);
    v.push(a, b, c, a, c, d);
  }
  const m = new T.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: alpha,
    side: T.DoubleSide,
    depthWrite: false,
  });
  m.userData.dispose = true;
  const ring = faces(world.root, m, v);
  ring.receiveShadow = ring.castShadow = false;
  return ring;
}
function warned(n, a) {
  if (!a.ring) {
    a.ring = ringMesh(4.2, 0.139, TAU, '#ff5831', 0.91);
    a.area = ringMesh(4.2, 4.18, TAU, '#fd6121', 0.18);
  }
  const y = surface(n.x, n.z) + 0.105;
  a.area.position.set(n.x, y, n.z);
  a.ring.position.set(n.x, y + 0.006, n.z);
  a.area.scale.setScalar(clamp(1 - n.delay / 0.99, 0.016, 1));
  a.ring.visible = a.area.visible = n.hp > 0 && n.delay > 0 && n.smash;
}
