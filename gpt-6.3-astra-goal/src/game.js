'use strict';
const SAVE_KEY = 'korovany.gpt-6.3-astra-goal.v2';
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
function newCampaign(role) {
  let spawn = atBase(role, 0, 14.62),
    yaw = role === 2 ? 0 : PI;
  if (role === 3) {
    spawn = { x: -23.74, z: 29.22 };
    yaw = 3.06;
  }
  const hero = {
    ...spawn,
    f: role,
    yaw,
    health: 110,
    maxHp: 110,
    stam: 100,
    resonance: 55,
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
    thefts: 0,
    rideMeters: 0,
  };
  return {
    ...openStory(),
    version: 2,
    time: 0,
    hero,
    yaw,
    pitch: role === 3 ? 0.062 : role === 0 ? 0.065 : -0.016,
    entities: [],
    herds: openRoads(),
    mounted: -1,
    lastHerd: -1,
    sold: 0,
    courier: 2,
    yards: 0,
    collection: 0,
    perks: {},
    weather: morning(),
    halls: {},
    fragments: 0,
    herbs: 0,
    milk: 0,
    room: null,
    contract: null,
    deliveries: 0,
    next: 1,
    stage: 0,
    raid: role === 0 ? 6 : 0,
    defeated: 0,
    enemyCount: 0,
    conquered: [],
    won: false,
    order: { mode: role >= 2 ? 'follow' : 'hold', ...atBase(role, 0, 7), target: 1 },
    nextEvent: role === 2 ? 36 : 92,
  };
}
class Game {
  constructor(role, save = null) {
    this.s = save || newCampaign(role);
    this.s.visited ??= [];
    this.s.nests ??= {};
    this.s.forage ??= {};
    this.s.best ??= [];
    this.s.windAngle ??= 0;
    this.s.skyKeys ??= 0;
    this.s.secrets ??= 0;
    this.s.hero.resonance ??= 55;
    const legacy = save && !save.combatRevision && !save.trial;
    refreshRoster(this.s);
    if (this.s.room) this.restoreRoom = restoreOutside(this.s);
    if (legacy || (save && !save.trial && (!save.shoreline || !save.millSite))) restoreFooting(this.s);
    this.s.millSite = 1;
    this.s.shoreline = 1;
    this.p = this.s.hero;
    this.p.burning = clamp(this.p.burning || 0, 0, 2.617);
    this.p.heatTime = clamp(this.p.heatTime || 0, 0, 0.47);
    world.state = this.s;
    this.role = this.p.f;
    restoreHunt(this);
    this.actors = new Map();
    this.trails = [];
    this.fx = [];
    this.shots = [];
    this.cool = 0;
    this.attackTime = 0;
    this.attackDuration = 0.4;
    this.dodge = 0;
    this.sliding = 0;
    this.cliff = 0;
    this.travelMove = null;
    this.seatChange = null;
    this.immune = 0;
    this.combo = 0;
    this.shake = 0;
    this.didHit = false;
    this.hitPause = 0;
    this.duel = new Duel(this);
    this.lastSaved = this.s.time;
    this.prompt = null;
    this.target = null;
    this.focus = null;
    this.nextSound = 0;
    this.s.calves ??= createCalves();
    this.s.reunited ??= 0;
    this.caravans = new Korovans(this);
    this.tales = new Tales(this);
    this.people = new Inhabitants(this);
    this.attach(this.p, true);
    if (this.s.trial) {
      this.trial = new Trial(this, this.s.trial.index);
    } else if (!save) {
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
            ][i]
          );
          this.spawn(q, f, own ? 'ally' : role === 3 ? 'warden' : 'garrison', f);
        }
        if (!own && role !== 3) this.spawn(atBase(f, 0, 1.567), f, 'garrison', f, true);
      }
      if (role === 1) this.spawn(atBase(1, -1.87, 10.74), 1, 'commander', 1);
    } else for (let n of this.s.entities) this.attach(n);
    if (this.hunt && onTheHill(this) && this.hunt.n.hp > 0) this.lockedEnemy = this.hunt.n;
    this.stockade = !this.s.trial ? new Stockade(this) : null;
    if (riderQuest(this) && !this.s.practice) this.saga = new Pursuit(this);
    this.place();
    this.placeHerds();
    this.saga?.view.frame();
    this.updateCamera();
    world.update(this.p, this.s.time);
    this.findPrompt();
  }
  attach(n, hero = false) {
    const cast =
      n.type === 'commander'
        ? 17
        : n.title && n.type === 'ally'
          ? valleyFaces.findIndex((q) => q.name === n.title)
          : -1;
    const a = hero
      ? resetHero(n)
      : n.dragon
        ? (this.hunt = new DragonHunt(this, n)).scene
        : n.species != null
          ? makeBeast(n)
          : cast >= 0
            ? localActor(cast, n.f, true)
            : makeActor(
                n.f,
                !!n.elite,
                null,
                n.id,
                n.type,
                n.raider ? 'rogue' : n.challenger?.model
              );
    if (n.elite) a.root.scale.setScalar(1.139);
    if (n.type === 'commander') a.root.scale.setScalar(1.126);
    const contact = shadow(world.root, n.boss ? 3.77 : 1.57, n.boss ? 2.93 : 1.3);
    world.root.add(a.root);
    this.actors.set(n, { ...a, contact, step: 0, speed: 0, path: [], retry: 0, anim: 0, hurt: 0 });
  }
  spawnBeast(pos, species, boss = false) {
    const n = this.spawn({ ...pos, species, boss, moves: 0, stun: 0 }, 4, 'beast');
    const attr = bestiary[species];
    n.hp = n.maxHp = boss ? attr.bossHp : attr.hp;
    n.cool = 1.4;
    return n;
  }
  spawn(pos, f, type, home = -1, elite = false) {
    const hp = rosterHP({ type, elite });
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
        if (!world.near(x, z, 0.57) && abs(x) < EDGE - 1 && abs(z) < EDGE - 1) {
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
  say(code, once = false) {
    const s = this.s;
    s.voiceLog ??= {};
    if (code === 'steal' && this.p.thefts > 1) code = this.p.thefts % 2 ? 'steal3' : 'steal2';
    if (code === 'sale' && s.sold > 1) code = 'sale2';
    if (code === 'shard' && popcount(s.fragments) > 1) code += '' + popcount(s.fragments);
    if (once && s.voiceLog[code] != null) return;
    const delay = /^(host|join|answer|return|award|iva$|bron$|lavr$|ratmir$)/.test(code) ? 5 : 37;
    if (s.voiceLog[code] != null && s.time - s.voiceLog[code] < delay) return;
    s.voiceLog[code] = s.time;
    ui.audio.line(code);
    if (code === 'sale') this.say('myCow', true);
    if (code === 'shard3') this.say('three', true);
    if (code === 'bell') this.say('jewel', true);
  }
  get mount() {
    return this.s.herds[this.s.mounted] || null;
  }
  get fighters() {
    return this.s.entities.filter((n) => n.type === 'ally' && n.hp > 0);
  }
  get commander() {
    return this.s.entities.find((n) => n.type === 'commander');
  }
  hostile(n) {
    return n.type !== 'commander' && n.type !== 'ally' && n.type !== 'warden';
  }
  nearbyEnemy(range = 9) {
    return this.s.entities.some((n) => this.hostile(n) && n.hp > 0 && dist(n, this.p) < range);
  }
  objective() {
    if (this.s.trial) return { tag: 'Поединок', name: this.trial.stage.title, text: this.trial.stage.hint };
    if (inside) return inside.objective();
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
        'Оборона'
      );
    const cap = (i) =>
      task(
        'Захватите ' + ['Серебролесье', 'дворец', 'Чёрный форт'][i],
        'Победите гарнизон и поднимите своё знамя у ворот.',
        world.flags[i],
        'Штурм'
      );
    const follow = () =>
      task(
        'К командиру',
        'Подойдите к командиру и нажмите E, чтобы получить приказ.',
        this.commander,
        'Служба'
      );
    const work = s.contract;
    const taskHint =
      this.saga?.objective() ||
      relayGoal(this, task) ||
      this.stockade?.objective() ||
      this.people.task() ||
      this.tales.task();
    if (taskHint) return taskHint;
    if (this.mount?.flight)
      return task(
        'Летучий корован',
        'W — лететь, A и D — поворот, Shift — подъём, S — снижение. Пробел для посадки.',
        null,
        'Облака · ' + Math.round(this.p.lift) + ' м'
      );
    if (this.mount) {
      const h = this.mount,
        where = pens[h.delivery],
        count = h.cows.length + 1;
      return task(
        h.looted ? 'Свободный выпас' : where.title,
        h.looted
          ? 'Свежий груз через ' + Math.ceil(h.looted) + ' с.'
          : 'Доведите стадо под арку. Награда от ' + this.caravans.price(h, where) + ' зол.',
        h.looted ? null : where,
        cowName(h) + ' · ' + herdCountText(h)
      );
    }

    if (work)
      return task(
        work.started ? 'Охраняйте корован' : 'К коровану',
        !work.started
          ? 'Ватажная корова ждёт к северу от рынка. Подойдите к ней.'
          : 'Защищайте груз от разбойников. Прочность ' +
              Math.ceil(work.hp) +
              '% · осталось ' +
              Math.ceil(max(0, this.caravans.courier.z + 28)) +
              ' м.',
        this.caravans.courier,
        'Заказ купца'
      );
    if (s.won)
      return task('Свободная игра', 'Путешествуйте, торгуйте и защищайте свои земли.', null, 'Победа');
    if (role === 3) {
      if (!s.sold)
        return task(
          'Первый угон',
          'Корован — это караван из коров. Нажмите E рядом с любой из них.',
          this.caravans.nearest((v) => !v.looted),
          'Молочный путь'
        );
      return task(
        'Четыре двора',
        'Под каждой аркой можно продать груз. Дворов открыто ' +
          (s.yards.toString(2).split('1').length - 1) +
          ' из 4.',
        pens.find((v, i) => !(s.yards & (1 << i))),
        'Молочный путь'
      );
    }
    if (role === 0) {
      if (s.stage === 0) return def();
      if (s.stage === 1)
        return task(
          'Угоните корован',
          'E у любой коровы — угнать стадо. G — ограбить.',
          this.caravans.nearest(),
          'Добыча'
        );
      return cap(2);
    }
    if (role === 1) {
      if (s.stage === 1) return def();
      if (s.stage === 3) return cap(s.order.target);
      if (s.stage === 4)
        return task(
          'Вернитесь с победой',
          'Доложите командиру о захвате крепости.',
          this.commander,
          'Служба'
        );
      return follow();
    }
    if (s.order.mode === 'assault' && !s.conquered.includes(s.order.target)) return cap(s.order.target);
    return task(
      'Свергните императора',
      'Откройте приказы клавишей C или ведите войско ко дворцу сами.',
      world.flags[1],
      'Поход'
    );
  }
  escort() {
    const job = this.caravans.nearest((h) => !h.owned && !h.looted);
    if (!job || this.mount) return ui.notify('Нужен свободный корован');
    this.s.courier = job.id;
    const w = this.caravans.courier;
    if (this.s.contract || w.looted > 0) return;
    if (this.nearbyEnemy(9)) return ui.notify('Сначала оторвитесь от преследователей');
    Object.assign(w, { x: -48, z: 28, yaw: PI, wait: 0, speed: 0 });
    lineUp(w, true);
    this.s.contract = { hp: 100, started: false, wave: 0, away: 0 };
    this.focus = null;
    ui.close();
    this.say('escort');
    ui.notify('Встречайте корован на северном выезде');
  }
  endEscort(success, reason = '') {
    const s = this.s;
    if (!s.contract) return;
    s.contract = null;
    this.caravans.courier.wait = 11;
    this.caravans.courier.next = this.caravans.nearestNode(this.caravans.courier);
    for (let n of s.entities) if (n.type === 'bandit') n.type = 'ambush';
    if (success) {
      this.p.gold += 85;
      this.p.potions += 2;
      s.deliveries++;
      this.say('safe');
      ui.audio.play('reward');
      ui.notify('Груз доставлен · +85 золота и 2 настоя', 4);
    } else if (reason) {
      this.caravans.courier.looted = 58;
      ui.notify(reason, 4);
    }
  }
  escortStep(dt) {
    const s = this.s,
      w = this.caravans.courier,
      job = s.contract,
      d = dist(w, this.p);
    if (!job.started) {
      if (d > 7.8) return;
      job.started = true;
      ui.notify('В путь! Держитесь рядом со стадом');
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
      this.say(job.wave === 1 ? 'firstWave' : 'secondWave');
      ui.audio.play('order');
      ui.notify('Разбойники! Защитите коров');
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
          : 'Штурм начался · ' + factions[target].home
    );
    ui.audio.play('order');
  }
  receive(target = 2) {
    const s = this.s;
    if (s.stage === 0) {
      s.stage = 1;
      s.raid = 4;
      this.say('orders');
    } else if (s.stage === 2) {
      s.stage = 3;
      s.order = { mode: 'follow', target };
      this.reinforce(3);
      this.say('assault');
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
        this.role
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
          ][i]
        );
        const n = this.spawn(loc, side, 'raid', f);
        if (i === 3) {
          n.hunter = true;
          n.hp = n.maxHp = rosterHP(n);
        }
      });
      this.say('raid');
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
      if (f === 0 && p.loot + p.thefts > 0) {
        s.stage = 2;
        this.reinforce(2);
      }
    }
    if (!s.contract && !s.race && !s.bossActive && !p.gliding && s.time >= s.nextEvent) {
      s.nextEvent = s.time + 82 + Math.random() * 36;
      if (
        !this.nearbyEnemy(14) &&
        // Keep random road events separate from a calf escort, a camp
        // and the final bell. The resident patrols and nests still hunt.
        !s.calves.some((v) => v.rescued && !v.home && dist(v, p) < 22) &&
        !(s.fragments === 7 && dist(chimeHill, p) < 18) &&
        !this.travelMove &&
        zoneAt(p.x, p.z) !== 3 &&
        s.entities.filter((n) => n.type === 'ambush' && n.hp > 0).length < 4
      ) {
        let a = s.yaw + (Math.random() - 0.5);
        for (let k = 0; k < 2; k++) {
          let pos = {
            x: clamp(p.x + sin(a + 0.32 * k) * 14, 2 - EDGE, EDGE - 2),
            z: clamp(p.z + cos(a + 0.32 * k) * 14, 2 - EDGE, EDGE - 2),
          };
          this.spawn(pos, f === 0 ? (k ? 1 : 2) : k ? 0 : 4, 'ambush', f);
        }
        ui.notify('Засада! Рядом вражеский отряд');
        ui.audio.play('order');
      }
    }
  }
  save(loud = true) {
    this.opening?.stop(this);
    if (this.s.trial || this.s.practice || this.s.sprintTrial || this.p.health <= 0) return false;
    try {
      if (!saveJourney(this, loud)) {
        if (loud) ui.notify('Запись неполная · сохраняю предыдущую версию');
        return false;
      }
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
          leg: 'Травма ноги · H остановит кровь и разложит коляску',
          eye: 'Потерян глаз · У торговца есть протез',
        }[kind],
        4
      );
      break;
    }
  }
  medicine() {
    const p = this.p;
    if (!p.potions) return ui.notify('Нет настоев · Загляните к торговцу');
    if (p.health >= p.maxHp && !p.bleed) return ui.notify('Здоровье в норме');
    const blood = p.bleed,
      amount = min(this.s.errands[0] === 3 ? 70 : 45, p.maxHp - p.health);
    p.potions--;
    p.chairFolded = false;
    p.health += amount;
    p.bleed = 0;
    ui.audio.play('heal');
    if (blood) this.say('heal');
    if (blood && p.wounds.leg === 1 && !this.mount)
      return ui.notify('Кровь остановлена · коляска готова · 4 сложить');
    ui.notify(
      blood ? 'Настой выпит · Кровотечение остановлено' : 'Настой · +' + Math.ceil(amount) + ' здоровья'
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
    if (this.opening && (inside || this.mount || dist(this.p, this.opening) > 0.076)) this.opening.stop(this);
    if (this.opening?.raid) {
      this.prompt = {
        q: this.opening.raid.herd,
        d: 0,
        kind: 'ride',
        label: this.opening.time < 10 ? 'Пропустить и угнать' : 'Угнать корован',
      };
      return;
    }
    const p = this.p,
      s = this.s;
    if (this.travelMove) {
      this.prompt = this.travelMove.type === 'sit' ? { q: p, kind: 'stand', label: 'Встать' } : null;
      return;
    }
    if (this.saga?.run && !inside) {
      this.prompt = this.saga.prompt();
      return;
    }
    // Stable minimum: equal-priority ties keep the first offered action.
    // The broad phase also rejects faraway flowers and doors before sqrt.
    let candidate = null;
    const offer = (q, r, label, kind, priority = 0) => {
      if (abs(p.x - q.x) > r || abs(p.z - q.z) > r) return;
      const d = dist(p, q);
      if (d <= r && (!candidate || d - priority < candidate.d))
        candidate = { q, d: d - priority, label, kind };
    };
    const finish = readyFinisher(this);
    if (finish) {
      this.prompt = { q: finish, d: dist(finish, p), kind: 'execute', label: 'Последний звон' };
      return;
    }
    if (this.s.trial || this.duel.action?.finish) {
      this.prompt = null;
      return;
    }
    if (this.commander && [0, 2, 4].includes(s.stage) && !s.won)
      offer(this.commander, 3.42, s.stage === 4 ? 'Доложить командиру' : 'Получить приказ', 'talk', 4);
    for (let q of world.shops) offer(q, 3.36, 'Торговля и лечение', 'shop', 1.5);
    if (inside) inside.offer(offer);
    else {
      if (
        s.byre &&
        !s.byre.bell &&
        !this.mount &&
        !p.gliding &&
        p.lift < 1.15 &&
        world.barn?.bell.visible &&
        dist(p, world.barn.clue) < 2.181 &&
        world.clear(p, world.barn.clue, 0.095)
      )
        offer(world.barn.clue, 2.18, 'Поднять обгоревший бубенец', 'cinder', 2.15);
      this.caravans.offer(offer);
      this.caravans.youngPrompt(offer);
      this.tales.offer(offer);
      this.people.offer(offer);
      this.stockade?.offer(offer);
      if (!this.mount && p.lift < 1.18 && !p.gliding && !p.launch)
        for (const gate of world.doors)
          offer(gate, gate.kind === 'dungeon' ? 3.16 : 1.97, 'Войти · ' + gate.name, 'enter', 2.7);
    }
    for (let q of world.flags)
      if (
        p.f !== 3 &&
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
          s.entities.some((n) => n.hp > 0 && n.home === q.f && n.type === 'garrison') ? 0.74 : 4
        );
    for (let n of s.entities)
      if (n.dead && !n.looted && !n.dragon && this.hostile(n)) offer(n, 2.7, 'Обыскать', 'search');
    this.prompt = candidate;
  }
  interact() {
    if (this.duel.action?.finish || this.duel.buffer?.end) return;
    this.opening?.stop(this);
    this.findPrompt();
    const a = this.prompt,
      p = this.p,
      s = this.s;
    if (!a && s.trial) return ui.notify('Заполните золотую шкалу стойки');
    if (!a) return ui.notify('Подойдите ближе к цели');
    const q = a.q;
    if (a.kind === 'takeRaid') return this.caravans.hijack(s.herds[this.saga.run.herd], q);
    if (a.kind === 'deliverRaid') return this.saga.end(true);
    if (a.kind === 'cinder') {
      s.byre.bell = true;
      this.inspection = { start: s.time, active: 0, end: false };
      world.barn.bell.visible = false;
      p.resonance = min(100, p.resonance + 25);
      ui.audio.play('bell');
      if (this.focus === world.barn.gate) this.focus = null;
      ui.notify('В медь вплавлена чёрная чешуя · Покажите бубенец Иве', 4.17);
      s.hintAt = null;
      this.say('ashBell', true);
      this.save(false);
      this.findPrompt();
      return;
    }
    if (a.kind === 'execute') return this.duel.queue(false, true, q);
    if (a.kind === 'stand') return rizzi.motion.moves.beginStandUp();
    if (a.kind === 'fly') return beginWind(this, this.mount, windPad(this.mount));
    if (a.kind === 'land') {
      this.mount.flight.mode = 'land';
      return;
    }
    if (a.kind === 'stockade') return this.stockade.interact(q);
    if (a.kind === 'resident') return this.people.meet(q);
    if (a.kind === 'rescue') return this.caravans.rescue(q);
    if (a.kind === 'reunion') return this.caravans.reunite(q);
    if (a.kind === 'plant') return this.tales.harvest(q);
    if (a.kind === 'wake') return this.tales.startBattle();
    if (a.kind === 'secret') return this.tales.loot(q);
    if (a.kind === 'jewel') return this.tales.collectKey(q);
    if (a.kind === 'launch') return this.tales.launch(q);
    if (a.kind === 'camp') {
      this.tales.camp = q;
      return ui.open('camp');
    }
    if (a.kind === 'enter') return enterRoom(this, q);
    if (a.kind === 'room') return inside.interact(q);
    if (a.kind === 'shop' || a.kind === 'talk') return ui.open(a.kind);
    if (a.kind === 'search') {
      q.looted = true;
      p.gold += 9;
      if (q.id % 3 === 0) p.potions++;
      ui.notify('+9 золота' + (q.id % 3 === 0 ? ' · +1 настой' : ''));
      ui.audio.play('reward');
    }
    if (a.kind === 'ride') {
      const found = this.caravans.find(p, 4.42);
      if (found) return this.caravans.hijack(found.h, found.q);
    }
    if (a.kind === 'leave') return this.caravans.leave();
    if (a.kind === 'cash') return this.caravans.sell(q);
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
    if (this.travelMove) return ui.notify('Сначала закончите движение');
    if (this.mount) return ui.notify('Сначала спешьтесь');
    if (this.s.contract) return ui.notify('Завершите или отмените заказ на карте');
    if (this.nearbyEnemy(9)) return ui.notify('В бою перемещение недоступно');
    if (this.p.bleed) return ui.notify('Сначала остановите кровотечение');
    if (
      i !== this.role &&
      i !== 3 &&
      !this.s.conquered.includes(i) &&
      !(this.role === 3 && this.s.visited.includes(i))
    )
      return;
    this.lockedEnemy = null;
    this.duel.clear();
    this.p.gliding = false;
    this.p.launch = null;
    this.p.skyTarget = null;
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
    clearBurn(this);
    this.wantGlide = false;
    this.inspection = null;
    this.p.swimming = false;
    if (inside) leaveRoom(this);
    this.duel.clear();
    this.lockedEnemy = null;
    this.travelMove = this.seatChange = null;
    this.p.dive = 0;
    this.p.gliding = this.p.dance = false;
    this.p.launch = null;
    this.p.skyTarget = null;
    this.caravans.leave(true);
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
    this.say('revive');
  }

  faceGoal() {
    const q = this.focus || this.objective().where;
    if (!q) return;
    if (q.dragon && q.hp > 0 && onTheHill(this)) {
      this.lockedEnemy = q;
      if (this.mount) this.mount.face = angle(this.p, q);
      return;
    }
    this.lockedEnemy = null;
    this.s.yaw = angle(this.p, q);
    if (this.mount) {
      this.mount.face = this.s.yaw;
      this.orbitUntil = this.s.time + 1.31;
    }
    this.s.pitch = 0.106;
  }
  jump() {
    if (this.travelMove) {
      if (this.travelMove.type === 'sit') rizzi.motion.moves.beginStandUp();
      return;
    }
    if (this.p.dive || this.scree || this.duel.action?.finish) return;
    if (waterBound(this)) {
      this.wantGlide = false;
      return;
    }
    if (this.mount) return this.caravans.jump();
    const ledge = ledgeAhead(this);
    if (ledge && startTraverse(this, ledge)) return;
    this.p.dance = false;
    if (!inside) {
      const hero = this.p;
      if (hero.launch) return;
      if (hero.gliding) {
        hero.gliding = false;
        return;
      }
      if (hero.vy > 1 && hero.lift - world.support(hero) <= 0.179) {
        this.wantGlide = true;
        return;
      }
      if (hero.lift - world.support(hero) > 0.179 && hero.stam > 3) {
        hero.gliding = true;
        hero.vy = 0;
        ui.audio.play('glide');
        this.say('glide', true);
        return;
      }
      const site = world.marks.springs.find((v) => dist(hero, v) < 2.43 && hero.lift < 1);
      if (site) return this.tales.launch(site);
    }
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
    if (this.travelMove || this.scree || this.duel.stagger > 0 || this.duel.stepCD > 0) return;
    if (this.mount) return this.caravans.charge();
    if (immersion(this.p) > 0.349) return;
    if (this.sliding || this.dodge || this.p.lift > 0.15 || this.p.stam < 15 || chairReady(this)) return;
    const threat = dangerCue(this, this.lockedEnemy || this.duel.focus);
    const red = !!threat?.bypass;
    const steel = !this.p.range && this.duel.draw > 0.734;
    if ((red || steel) && this.p.stam < 21) return;
    if (this.duel.action) {
      if (this.duel.action.finish || (!red && this.duel.t < 0.29 && this.duel.action.heavy)) return;
      this.duel.cancel();
    }
    if (this.attackTime) return;
    const burning = this.p.burning > 0;
    const quick = !burning && steel && !red && !ui.keys.ShiftLeft && !ui.keys.ShiftRight;
    const k = ui.keys,
      x = Number(!!k.KeyD) - Number(!!k.KeyA) + ui.axis.x,
      z = Number(!!k.KeyW) - Number(!!k.KeyS) - ui.axis.y;
    const direction = Math.hypot(x, z) > 0.17 ? this.s.yaw - Math.atan2(x, z) : this.moveAngle;
    if (
      !burning &&
      !steel &&
      !red &&
      (k.ShiftLeft || k.ShiftRight) &&
      this.p.stam >= 15 &&
      direction != null
    ) {
      this.sliding = 0.746;
      this.dodgeAngle = direction;
      this.p.stam -= 15;
      this.immune = 0.51;
      this.duel.stepCD = 0.75;
      perfectStep(this);
      ui.audio.play('swing');
      return;
    }
    if (this.dodge || this.p.stam < 21 || this.p.wounds.leg === 1) return;
    this.p.stam -= 21;
    if (burning) clearBurn(this);
    this.quick = quick;
    this.dodge = quick ? DASH_TIME : ROLL_TIME;
    this.duel.stepCD = this.dodge + (quick ? 0.164 : 0.106);
    if (steel) this.duel.keep = max(1.71, this.duel.keep);
    this.combatRoll = !quick && (steel || red);
    if (this.combatRoll) {
      this.duel.events.rolls++;
      this.duel.buffer = null;
      this.duel.link = 0;
    }
    this.duel.resetGuard();
    this.immune = quick ? 0.273 : this.combatRoll ? 0.473 : 0.47;
    perfectStep(this);
    const away = red ? angle(this.p, threat) : this.s.yaw;
    this.dodgeAngle =
      direction ??
      (this.combatRoll ? away + PI * 0.51 : this.lockedEnemy || quick ? this.s.yaw + PI * 0.61 : this.s.yaw);
    ui.audio.play('swing');
  }
  acquire(range = this.p.range) {
    const p = this.p,
      lock = this.lockedEnemy;
    if (lock?.dragon && lock.hp > 0 && range && dist(p, lock) < 35) return lock;
    if (lock?.hp > 0 && dist(p, lock) < (range ? 35 : 3.4) && world.clear(p, lock, 0.042)) return lock;
    let best = Infinity,
      t = null;
    for (let n of this.s.entities) {
      if (!this.hostile(n) || n.hp <= 0) continue;
      const d = dist(n, p);
      if (d > (range ? 35 : 3.4)) continue;
      const delta = cos(angle(p, n) - this.s.yaw);
      if (range && delta < 0.694 && d > 4) continue;
      let score = d + (1 - delta) * (range ? 21 : 1.07);
      if (score < best && ((range && n.dragon) || world.clear(p, n, 0.04))) {
        best = score;
        t = n;
      }
    }
    return t;
  }
  attack(explicit = true) {
    const p = this.p;
    if (this.travelMove || this.sliding || p.launch || p.dive || this.duel.stagger > 0.101) return;
    if (this.saga?.cast(explicit)) return;
    const height = p.lift - world.support(p);
    if (
      !p.range &&
      height > max(0.984, 4.18 * (1 - this.duel.draw)) &&
      !this.mount &&
      !inside &&
      p.stam >= 8
    ) {
      p.dive = height;
      p.gliding = false;
      p.vy = -17.5;
      p.stam -= 8;
      this.combatPose = 1.46;
      ui.audio.play('glide');
      return;
    }
    if (!p.range) {
      this.duel.queue(!!(ui.keys.ShiftLeft || ui.keys.ShiftRight || ui.keys.Heavy), explicit);
      return;
    }
    if (this.duel.draw > 0.02 || this.duel.stagger > 0) return;
    if (this.cool > 0 || this.dodge > 0 || this.guard || p.stam < 6) return;
    p.stealth = false;
    this.attackDuration = 0.638;
    this.cool = this.attackDuration * (p.wounds.arm === 1 ? 1.32 : 1.06);
    this.attackTime = this.attackDuration;
    this.combatPose = 1.48;
    this.didHit = false;
    this.aiming = p.range;
    this.target = this.acquire();
    p.yaw = this.target ? angle(p, this.target) : this.s.yaw;
    p.stam -= 6;
    this.combo = (this.combo + 1) % 3;
  }
  strike() {
    if (!this.aiming) return;
    const p = this.p;
    const damage = ((this.role === 0 ? 40 : 30) + p.power) * (this.s.time < (this.flurryEnd || 0) ? 1.51 : 1);
    const t = this.target && this.target.hp > 0 ? this.target : null;
    let a = t ? angle(p, t) : p.yaw,
      y = walkingSurface(p.x, p.z) + (this.mount ? 1.983 : 1.32) + p.lift;
    const pitch = t
      ? Math.atan2(surface(t.x, t.z) + (t.dragon ? dragonAimHeight(t) : 1.14) - y, dist(p, t))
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
  }
  slash(n, power = false) {
    if (dist(n, this.p) > 25) return;
    const own = n === this.p || !this.hostile(n);
    const m = ringMesh(
      power ? 4.18 : 1.92,
      power ? 0.187 : 0.141,
      power ? TAU : 2.457,
      own ? '#fff1ac' : '#ff9a5c',
      0.81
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
        surface(p.x, p.z) + (p.lift || 0) + 1.116,
        p.z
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
  resonance() {
    if (this.hunt?.ring()) return;
    const p = this.p;
    if (p.resonance < 50) return ui.notify('Нужно 50 звона · атакуйте или парируйте');
    p.resonance -= 50;
    const strike = this.tales.shock;
    if (!inside && strike && dist(p, strike) < 3.23) {
      this.s.thunderGlass++;
      disposeTree(strike.a);
      this.tales.shock = null;
      this.s.weather.flash = 0.53;
      this.say('thunderGlass');
      ui.audio.play('reward');
      this.spark(p, '#7debff', 18);
      ui.notify('Пойманная молния · грозовое стекло');
      return;
    }
    this.immune = max(this.immune, 1.12);
    this.shake = 0.15;
    this.spark(p, '#78fff4', 22);
    ui.audio.play('resonance');
    const radius = 7.1 + popcount(this.s.fragments) * 0.85;
    for (let k = 0; k < 3; k++) {
      const m = ringMesh(radius - 0.23 * k, 0.16, TAU, k ? '#55ffee' : '#fffce1', 0.97);
      m.position.set(p.x, walkingSurface(p.x, p.z) + 0.36 + 0.41 * k + p.lift, p.z);
      this.trails.push({ m, power: true, time: -k * 0.062 });
    }
    let count = 0;
    for (const a of this.s.entities) {
      if (a.hp <= 0 || !this.hostile(a) || dist(a, p) > radius || !world.clear(a, p, 0.07)) continue;
      this.damage(a, 51 + p.power + popcount(this.s.fragments) * 12, true, null, 'ring');
      if (!a.ward && (!a.boss || this.s.time >= (a.recover ?? 0))) {
        a.stun = max(a.stun || 0, a.boss ? 0.71 : 1.91);
        a.delay = a.dash = 0;
        a.recover = this.s.time + 4.621;
      }
      count++;
    }
    for (const orb of this.orbs || []) if (dist(orb.q.position, p) < radius) orb.ttl = 0;
    p.health = min(p.maxHp, p.health + 9 + count * 3);
    ui.notify('Звон · оглушено врагов ' + count);
  }
  damage(n, value, fromPlayer = false, source = null, kind = 'hit') {
    if (n.dragon) return this.hunt?.hit(value, fromPlayer, kind);
    if (n === this.p) {
      if (this.mount?.flight && n.lift > 3.3) return;
      // A short fencing step clears a thrust. A red sweep still catches
      // someone standing inside its arc. Only the roll goes underneath it.
      const caught = kind === 'red' && this.quick && this.dodge > 0;
      if ((this.immune > 0 && !caught) || n.health <= 0) return;
      const d = this.duel;
      const block =
        kind !== 'red' &&
        this.guard &&
        (n.range || this.duel.draw > 0.793) &&
        (!source || cos(angle(n, source) - n.yaw) > -0.241);
      if (block && this.s.time - (this.guardStart ?? -1) < (this.s.errands[1] === 3 ? 0.299 : 0.198)) {
        this.immune = 0.287;
        this.guardStart = -10;
        n.resonance = min(100, n.resonance + (this.s.errands[2] === 3 ? 62 : 31));
        n.stam = min(100, n.stam + 12);
        const answer =
          source?.challenger &&
          source.line?.length &&
          (source.challenger.style === 3 || source.second) &&
          source.delay <= 0;
        if (source && source.hp > 0 && kind !== 'bolt') {
          if (!answer) {
            source.stun = max(0.744, source.stun || 0);
            source.intent = source.line = null;
          }
          source.cue = source.delay = source.dash = 0;
          this.damage(source, 14 + n.power, true, null, 'parry');
        }
        retaliation(this, source);
        if (answer && source.hp > 0 && !source.open) {
          d.counter = 0;
          d.buffer = null;
          d.guardCD = min(d.guardCD, 0.132);
          d.label(
            source.line[0] && intents[source.line[0]].bypass ? 'Готовьте перекат' : 'Ещё один удар',
            'strong',
            0.666
          );
        }
        return;
      }
      const cost = 10 + value * 0.494;
      if (block && n.stam >= cost) {
        n.stam -= cost;
        d.events.blocks++;
        d.recoil = 0.497;
        d.feedback(n, 'block');
        d.chord('guard');
        this.immune = 0.14;
        return;
      }
      if (cheeseGuard(this)) return;
      if (block) {
        n.stam = 0;
        d.label('Защита разбита', 'danger');
      }
      if (caught) {
        this.quick = false;
        this.dodge = 0;
      }
      d.cancel();
      d.resetGuard();
      d.stagger = block ? 0.649 : kind === 'red' ? 0.397 : 0.241;
      d.reelFrom = source ? angle(source, n) : n.yaw + PI;
      d.hurt = 1;
      d.counter = d.chain = 0;
      d.buffer = null;
      if (source) d.focus = source;
      if (!n.range) d.keep = max(3.4, d.keep);
      if (this.attackTime) {
        this.attackTime = 0;
        this.aiming = false;
      }
      d.feedback(n, 'reel');
      this.immune = 0.51;
      this.shake = 0.176;
      ui.flash();
      ui.audio.play('ouch');
      n.health = max(0, n.health - value);
      if (++n.hits % 6 === 0 && n.health > 0 && !this.s.trial) this.wound();
      this.spark(n, '#ce5727', 4);
      return;
    }
    if (n.hp <= 0) return;
    if (n.type === 'commander' || n.type === 'warden') {
      n.hp = max(1, n.hp - value);
      return;
    }
    if (n.ward) {
      if (kind === 'ring' || kind === 'parry' || kind === 'charge')
        shatter(this, n, kind === 'charge' ? 2 : 1);
      else {
        if (fromPlayer) {
          this.p.resonance = min(100, this.p.resonance + 12);
          this.spark(n, '#5defff', 3);
          ui.audio.play('block');
          ui.number(n, 'Щит');
        }
        return;
      }
      if (n.ward) return;
    }
    if (fromPlayer) value = cutResponse(this, n, value, kind);
    let damage = fromPlayer ? Math.round(value * (this.p.wounds.arm === 1 ? 0.64 : 1)) : value;
    n.hp = max(0, n.hp - damage);
    n.fight = 5;
    if (fromPlayer) this.p.resonance = min(100, (this.p.resonance || 0) + 9);
    if (n.elite) n.awake = true;
    this.actors.get(n).hurt = 0.21;
    if (kind !== 'heat' && dist(n, this.p) < 17) {
      if (!fromPlayer || kind === 'shot' || kind === 'hit' || kind === 'ring' || kind === 'charge') {
        this.spark(n, '#ffbf53', 6);
        ui.audio.play('hit');
      }
      if (fromPlayer) {
        this.hitPause = max(this.hitPause, 0.009);
        ui.number(n, kind==='cable'&&n.raider?'Из седла':damage);
      }
    }
    if (n.hp <= 0) {
      fallStart(this, n, source, fromPlayer, kind);
      if (n.raider && kind === 'cable') {
        n.fall.push = angle(n, this.p);
        n.fall.force = 1.38;
      }
      n.dead = 0.001;
      n.open = n.cover = n.delay = n.cue = 0;
      n.intent = n.line = null;
      if (n.challenger) return;
      if (n.species != null) this.s.beastBook |= 1 << n.species;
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
      if (n.species != null) beastDeath(this, n);
    }
  }
  particles(dt) {
    advanceOrbs(this, dt);
    for (let i = this.trails.length - 1; i >= 0; i--) {
      const t = this.trails[i];
      t.time += dt;
      const v = clamp(t.time / (t.power ? 0.34 : 0.195), 0, 1);
      t.m.material.opacity = 0.81 * (1 - v);
      t.m.scale.setScalar(t.power ? 0.26 + 0.92 * v : 0.781 + v * 0.452);
      if (!t.power) t.m.rotation.y += dt * 4.756;
      if (v >= 1) {
        returnTrail(t.m);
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
        if (a.owner) {
          const q = a.victim;
          if (
            (q === this.p || q.hp > 0) &&
            dist(q, v) < 0.593 &&
            abs(v.y - walkingSurface(q.x, q.z) - (q.lift || 0) - 1.072) < 0.915
          ) {
            this.damage(q, a.damage, false, a.owner, 'bolt');
            a.ttl = 0;
          }
          continue;
        }
        for (let n of this.s.entities)
          if (
            this.hostile(n) &&
            n.hp > 0 &&
            dist(n, v) < (n.dragon ? 2.058 : n.boss ? 1.56 : 0.76) &&
            abs(v.y - surface(n.x, n.z) - (n.dragon ? dragonAimHeight(n) : n.boss ? 1.85 : 1.13)) <
              (n.dragon ? 1.957 : n.boss ? 1.9 : 1.12)
          ) {
            this.damage(n, a.damage, true, null, 'shot');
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
    if (!this.dodge) this.quick = this.combatRoll = false;
    this.sliding = max(0, (this.sliding || 0) - dt);
    this.combatPose = max(0, (this.combatPose || 0) - dt);
    const left = k.ArrowLeft,
      right = k.ArrowRight;
    s.yaw += ((left ? 1 : 0) - (right ? 1 : 0)) * dt * 2.73;
    if (this.mount && (left || right)) {
      this.orbitUntil = s.time + 1.9;
      guideMount(this, 1);
    }
    s.pitch = clamp(s.pitch + ((k.ArrowDown ? 1 : 0) - (k.ArrowUp ? 1 : 0)) * dt * 1.48, -0.26, 1.07);
    targetStep(this, dt);
    const x = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0) + ui.axis.x,
      z = (k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0) - ui.axis.y;
    const moving = Math.hypot(x, z) > 0.17;
    this.moveAngle = moving ? s.yaw - Math.atan2(x, z) : null;
    this.cliff = 0;
    if (this.travelMove) {
      this.duel.cycle(dt);
      return traverseStep(this, dt, moving);
    }
    this.duel.defend(k);
    p.resonance = min(100, (p.resonance || 0) + dt * 0.65);
    if (p.stam < 1) this.exhausted = true;
    if (p.stam >= 19) this.exhausted = false;
    this.slopeStop = false;
    const supported =
      !inside &&
      !this.mount &&
      !p.gliding &&
      !p.launch &&
      p.lift < 0.075 &&
      p.vy <= 0 &&
      waterDepth(p.x, p.z) < 0.277;
    const slope = supported && moving ? strideProfile(this, this.moveAngle) : null;
    const sprint =
      moving &&
      (!slope || slope.steep < 0.393) &&
      !this.exhausted &&
      !this.mount &&
      !this.crouching &&
      (k.ShiftLeft || k.ShiftRight) &&
      p.stam > 1 &&
      !this.guard &&
      p.wounds.leg !== 1;
    p.stam = clamp(
      p.stam +
        dt * (sprint ? (s.fedUntil > s.time ? -6 : -13) : this.attackTime > 0 ? 3 : this.guard ? 6 : 22),
      0,
      100
    );
    if ((k.Mouse0 || k.KeyJ || k.Heavy) && !p.launch && !this.sliding) this.attack(false);
    this.duel.cycle(dt);
    if (this.attackTime > 0 && !this.duel.action) {
      this.attackTime = max(0, this.attackTime - dt);
      if (!this.didHit && this.attackTime < this.attackDuration * 0.548) {
        this.didHit = true;
        this.strike();
      }
    }
    this.crouching = !!(p.stealth && !p.gliding && !p.dive && !this.mount && !chairReady(this));
    if (this.mount) {
      this.actors.get(p).speed = 0;
      if (p.bleed) p.health = max(0, p.health - p.bleed * dt);
      return;
    }
    const y0 = walkingSurface(p.x, p.z),
      prevX = p.x,
      prevZ = p.z;
    if (p.launch) {
      p.vy = 17.1;
      p.lift += dt * p.vy;
      p.stam = 100;
      if (y0 + p.lift >= p.launch.top) {
        p.launch = null;
        p.gliding = true;
        p.vy = 0;
        this.say('glide', true);
      }
      return;
    }
    if (screeStep(this, dt)) {
      if (p.bleed) p.health = max(0, p.health - p.bleed * dt);
      return;
    }
    let speed = this.sliding
      ? 3.4 + this.sliding * 6.45
      : this.quick
        ? 1.41 + 6.37 * sin((PI * this.dodge) / DASH_TIME)
        : this.combatRoll
          ? 0.83 + 4.71 * sin((PI * this.dodge) / ROLL_TIME)
          : this.dodge
            ? this.dodge > 0.14
              ? 6.1
              : 0.94
            : p.wounds.leg === 1
              ? 0.82
              : this.guard
                ? 1.68
                : this.crouching
                  ? 0.76
                  : k.KeyV
                    ? 1.22
                    : sprint
                      ? 4.6
                      : 3.12;
    if (moving || this.dodge || this.attackTime || this.guard) p.dance = false;
    if (slope && !this.dodge && !this.sliding) {
      speed = min(speed, slope.speed);
      this.cliff = smooth(0.63, 0.986, slope.current) * 0.241;
      if (slope.current > 0.525) p.stam = max(0, p.stam - dt * 3 * smooth(0.525, 0.85, slope.current));
    }
    const depth = waterDepth(p.x, p.z);
    const wasSwimming = p.swimming;
    metWater(this, depth);
    if (p.swimming) speed = min(speed, 1.78);
    else if (depth > 0.19 && p.lift < 0.314) speed *= 0.71;
    if (p.gliding) {
      speed = 6.94 + s.weather.wind * 2.57;
      p.stam = max(0, p.stam - dt * (sprint ? 0 : 27));
      if (p.stam < 0.51) p.gliding = false;
    }
    if (wheelchair(this)) speed = k.ShiftLeft || k.ShiftRight ? 4.18 : 2.96;
    if (p.dive) speed *= 0.42;
    if (this.duel.stagger > 0 && !p.gliding) {
      speed = 0;
      const a = this.duel.reelFrom,
        slide = dt * 1.821 * smooth(0.028, 0.286, this.duel.stagger);
      if (slide > 0) world.move(p, sin(a) * slide, cos(a) * slide);
    }
    if (this.duel.action) speed *= this.duel.action.finish ? 0 : this.duel.action.heavy ? 0.299 : 0.449;
    if (this.lockedEnemy && this.moveAngle != null && !p.gliding && !this.dodge && !this.sliding)
      speed = min(speed, cos(this.moveAngle - s.yaw) > 0.737 ? 3.46 : 2.17);
    if (moving || this.dodge || this.sliding) {
      const a = this.dodge || this.sliding ? this.dodgeAngle : this.moveAngle;
      if (this.attackTime <= 0)
        p.yaw = turn(
          p.yaw,
          this.guard || this.quick || (this.lockedEnemy && !this.dodge) ? s.yaw : a,
          1 - Math.exp(-17 * dt)
        );
      world.move(p, sin(a) * speed * dt, cos(a) * speed * dt);
      if (supported || (!inside && !p.gliding && !p.swimming && p.lift < 0.224 && p.vy < 0 && !p.dive))
        terrainStep(this, p, prevX, prevZ, y0);
    } else if (this.attackTime <= 0) p.yaw = turn(p.yaw, s.yaw, 1 - Math.exp(-9 * dt));
    const a = this.actors.get(p);
    const travelled = Math.hypot(p.x - prevX, p.z - prevZ);
    a.speed = moving || this.quick ? travelled / dt : 0;
    this.chairTurn = ((this.chairTurn || 0) + travelled / 0.348) % TAU;
    if (!inside) {
      const change = y0 - walkingSurface(p.x, p.z);
      const drop = !this.slopeStop && change > 0.023 && change > travelled * 1.05;
      if (p.lift > 0.012 || drop || p.gliding) p.lift += change;
      if (change < -0.22 && p.lift < 0.21 && !p.gliding) {
        p.stam = max(0, p.stam - dt * 17);
        if (!p.stam) {
          p.x = prevX;
          p.z = prevZ;
        }
      }
    }
    const endDepth = travelled > 0 ? waterDepth(p.x, p.z) : depth;
    if (this.wantGlide && !inside && !immersion(p, endDepth) && p.lift - world.support(p) > 0.315) {
      this.wantGlide = false;
      p.gliding = true;
      p.vy = max(0.39, p.vy * 0.296);
      ui.audio.play('glide');
      this.say('glide', true);
    }
    if (p.gliding) p.vy = mix(p.vy, -1.31, 1 - Math.exp(-dt * 4));
    else p.vy -= dt * 19.8;
    p.lift += p.vy * dt;
    const support = world.support(p);
    if (p.lift <= support) {
      if (p.vy < -6.3) ui.audio.play(endDepth > 0.136 ? 'splash' : 'step');
      p.lift = support;
      p.gliding = false;
      this.wantGlide = false;
      p.skyTarget = null;
      if (p.dive) {
        if (endDepth > 0.31) {
          p.dive = 0;
          this.attackTime = 0;
        } else diveLand(this);
      }
      p.vy = 0;
    }
    metWater(this, endDepth);
    if (!wasSwimming && p.swimming && !this.nearbyEnemy()) this.say('wet', true);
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
    if (a.walk?.bearing != null) {
      speed *= mix(0.187, 1, smooth(-0.877, 0.671, cos(yaw - a.walk.bearing)));
    }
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
    prepareCompany(this, dt);
    let s = this.s,
      p = this.p,
      units = s.entities;
    for (let j = units.length - 1; j >= 0; j--) {
      const n = units[j],
        a = this.actors.get(n);
      a.anim = max(0, a.anim - dt);
      a.hurt = max(0, a.hurt - dt);
      if (n.dragon) {
        if (n.dead > 13) {
          this.hunt.view.dispose();
          clearMarks(a);
          disposeTree(a.contact);
          this.actors.delete(n);
          units.splice(j, 1);
          this.hunt = null;
        } else this.hunt.tick(dt);
        continue;
      }
      if (n.dead) {
        n.dead += dt;
        if (n.dead > (n.looted ? 16 : 95)) {
          clearMarks(a);
          disposeTree(a.root);
          disposeTree(a.contact);
          if (a.ring) {
            disposeTree(a.ring);
            disposeTree(a.area);
          }
          this.actors.delete(n);
          units.splice(j, 1);
        }
        continue;
      }
      if (n.type === 'chaser' && n.until < s.time) {
        n.hp = 0;
        n.dead = 96;
        continue;
      }
      const enemy = this.hostile(n),
        dp = dist(n, p);
      rivalStep(n, dt);
      n.cool -= dt;
      n.fight = max(0, n.fight - dt);
      a.speed = 0;
      if (n.species != null) {
        if (this.stockade?.distract(n, dt)) continue;
        beastAI(this, n, a, dt);
        continue;
      }
      if (n.stun > 0) {
        n.stun = max(0, n.stun - dt);
        n.delay = n.cue = n.cover = 0;
        n.line = n.intent = null;
        n.bypass = false;
        continue;
      }
      if (n.raider && this.saga?.run) {
        this.saga.ride(n, a, dt);
        continue;
      }
      if (n.stock && this.stockade?.guide(n, a, dt)) continue;
      let target = enemy ? p : null,
        best = enemy ? dp : Infinity;
      // Separation and the nearest hostile share one scan. Reject pairs
      // outside both ranges before evaluating the more expensive norm.
      // Preserve simulation order: each push changes the next search centre.
      const seek = !n.hunter || dp > 16;
      let reach = seek ? max(best, 0.862) : 0.862;
      for (const other of units) {
        if (other === n || other.hp <= 0) continue;
        const dx = n.x - other.x;
        if (abs(dx) >= reach) continue;
        const dz = n.z - other.z;
        if (abs(dz) >= reach) continue;
        const near = abs(dx) < 0.862 && abs(dz) < 0.862;
        const opponent = seek && this.hostile(other) !== enemy;
        if (!near && !opponent) continue;
        const d = Math.hypot(dx, dz);
        if (d < 0.862 && d > 0.00001) world.move(n, dx * 5 * dt, dz * 5 * dt);
        if (opponent && d < best) {
          best = d;
          target = other;
          reach = max(best, 0.862);
        }
      }
      if (dp < 1.066 && dp > 0.0001 && n.type !== 'commander')
        world.move(n, (n.x - p.x) * dt * 6, (n.z - p.z) * dt * 6);
      if (n.type === 'bandit' && s.contract && best > 3.33) {
        this.steer(n, this.caravans.courier, 3.774, 1.962, dt);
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
      const aware =
        n.type === 'commander'
          ? 3.06
          : n.type === 'garrison'
            ? this.crouching
              ? 6
              : 16
            : n.type === 'ally'
              ? 11
              : n.challenger
                ? 50
                : 22;
      if (enemy && (n.intent || n.delay <= 0) && hostileMind(this, n, a, target, best, aware, dt)) continue;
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
                this.damage(q, q === p ? 26 : 34, false, n);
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
            this.damage(
              target,
              target === p ? (n.type === 'raid' ? 10 : n.elite ? 18 : 14) : enemy ? 14 : 17,
              false,
              n
            );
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
        } else if (n.type !== 'commander')
          this.steer(n, target, n.type === 'chaser' ? 5.3 : enemy ? 2.916 : 3.881, 1.714, dt);
        continue;
      }
      if (n.type === 'commander') {
        n.yaw = angle(n, p);
        continue;
      }
      if (n.type === 'raid') this.steer(n, world.flags[this.role], 2.98, 2.5, dt);
      else if (n.type === 'chaser') this.steer(n, p, 5.1, 1.67, dt);
      else if (n.type === 'ambush') this.steer(n, p, 3.364, 1.876, dt);
      else if (n.type === 'garrison' || n.type === 'warden') this.steer(n, n.origin, 2.1, 0.516, dt);
      else if (n.type === 'ally') guideCompanion(this, n, a, dt);
    }
  }
  placeHerds() {
    if (this.trial) {
      if (!this.trial.painted) {
        this.caravans.draw();
        this.trial.painted = true;
      }
      return;
    }
    if (!inside) {
      this.caravans.draw();
      reins(this);
      this.tales.paint();
      this.people.draw();
    }
  }
  place(dt = 0) {
    for (let [n, a] of this.actors) {
      if (n.species != null) {
        trackDanger(n, a);
        a.ward?.(n, this.s.time);
      }
      if (n.dragon) {
        this.hunt.view.update(this.hunt, a);
        continue;
      }
      if (n.elite && (a.ring || n.smash)) warned(n, a);
      const hero = n === this.p,
        visible = hero || dist(n, this.p) < (lowDetail ? 32 : 58);
      a.root.visible = a.contact.visible = visible;
      if (!visible) continue;
      if (hero) {
        animateHero(this, dt);
        const land = world.support(n);
        a.contact.position.set(n.x, walkingSurface(n.x, n.z) + land + 0.054, n.z);
        a.contact.visible = !this.mount && n.lift - land < 2;
        if (a.contact.visible) heelShade(a.contact, n.x, n.z);
        continue;
      }
      if (n.dead) {
        a.speed = 0;
        if (a.warg) {
          a.arrow.visible = a.bow.visible = a.sight.visible = a.beacon.visible = false;
          this.saga?.view.releaseWolf(a, n);
        }
        placeFallen(this, n, a);
        continue;
      }
      const y = surface(n.x, n.z);
      a.root.position.set(n.x, y + (n.lift || 0), n.z);
      a.root.rotation.set(0, a.walk?.bearing ?? n.yaw, 0);
      a.contact.position.set(n.x, y + 0.043, n.z);
      heelShade(a.contact, n.x, n.z);
      if (n.raider) {
        drawRaider(n, a, dt);
        continue;
      }
      if (!a.walk) a.step += dt * (4.6 + a.speed * 1.654);
      const hit =
        a.anim > 0
          ? 1 - a.anim / (n.species != null ? 0.54 : n.smash ? 1.34 : this.hostile(n) ? 0.721 : 0.522)
          : 0;
      a.pose(
        a.step,
        a.walk?.weight ?? min(1, a.speed * 0.18),
        hit,
        false,
        false,
        n.wounds,
        0,
        n.lift || 0,
        dt
      );
      if (a.walk) plantCompanionFeet(a, n, dt);
      if (n.species == null && this.hostile(n)) poseRival(n, a, dt, this.s.time);
      if (n.species === 3) {
        if (a.hurt > 0) a.rig.bones.chest.rotation.x -= a.hurt * 0.731;
      } else if (a.hurt > 0) a.body.rotation.x -= a.hurt * 0.756;
      if (n.stun > 0 && n.species != null && n.species !== 3) a.body.rotation.z += 0.087 * sin(clock * 15);
      stanceOnBank(a, n, dt);
    }
  }
  updateCamera(dt = 0) {
    const s = this.s,
      p = this.p;
    let a = s.yaw,
      tilt = s.pitch,
      h =
        walkingSurface(p.x, p.z) +
        (this.mount ? 2.065 : chairReady(this) ? 1.129 : 1.421) +
        (p.lift > 2 ? p.lift - 0.26 : p.lift * 0.87);
    const view = steadyView(this, dt, h);
    // Lift the tracking shot above the second cow's panniers. Never
    // change sides with the target, even when riders cross behind us.
    const pursuit = this.saga?.run?.phase === 'chase' && this.mount;
    const chase = (this.chaseMix = mix(
      this.chaseMix || 0,
      pursuit ? 1 : 0,
      dt ? 1 - Math.exp(-dt * 4.57) : 1
    ));
    tilt += chase * 0.103;
    const weight = view.amount;
    a += view.orbit;
    tilt += 0.074 * weight;
    const gaze = a - view.orbit * 0.19;
    const duel = onTheHill(this) && this.hunt.n;
    const framing = (this.dragonFrame = mix(
      this.dragonFrame || 0,
      duel ? 1 : 0,
      dt ? 1 - Math.exp(-dt * 3.62) : 1
    ));
    let dir = vec(sin(gaze) * cos(tilt), -sin(tilt), cos(gaze) * cos(tilt));
    let pivot = view.point.clone(),
      back = vec(-sin(a) * cos(tilt), sin(tilt) + 0.066, -cos(a) * cos(tilt));
    let length = inside
      ? 3.47
      : p.gliding || p.launch
        ? 6.4
        : this.mount?.flight
          ? 9.33
          : this.mount
            ? 6.9
            : 4.27;
    length -= chase * 1.14;
    length += weight * (inside ? 0.593 : 0.749) + framing * 1.293;
    pivot.y += framing * 0.663;
    pivot.y += weight * 0.074;
    for (let i = 0.43; i < length; i += 0.178) {
      let x = pivot.x + i * back.x,
        y = pivot.y + i * back.y,
        z = pivot.z + i * back.z;
      if (y < surface(x, z) + 0.39 || world.near(x, z, 0.244, y - 0.266, true)) {
        length = max(0.31, i - 0.24);
        break;
      }
    }
    if (!inside && world.grove && !this.restView) length = world.grove.clearance(pivot, back, length);
    // The camera yields to a wall immediately, then eases back out of a gate.
    this.boom =
      dt > 0 && this.boom != null ? min(length, mix(this.boom, length, 1 - Math.exp(-dt * 5.8))) : length;
    length = this.boom;
    const speed = this.mount ? abs(this.mount.speed) : this.actors.get(p).speed;
    const lens =
      (inside ? 54 : 52) +
      framing * 8.61 +
      chase * 6.36 +
      smooth(4.36, 12, speed) * 5.33 * (1 - weight) +
      2.36 * weight +
      (this.mount?.flight ? 4.12 : 0);
    const next = dt > 0 ? mix(camera.fov, lens, 1 - Math.exp(-dt * 5.22)) : lens;
    if (abs(camera.fov - next) > 0.001) {
      camera.fov = next;
      camera.updateProjectionMatrix();
    }
    const offset =
      (inside ? 0.249 : this.mount ? 0.366 + chase * 0.41 : 0.413 + 0.078 * weight) *
      smooth(1.611, 3.831, length) *
      smooth(0.711, 1.637, camera.aspect);
    const shoulder = vec(-cos(a), 0, sin(a));
    camera.position.copy(pivot).addScaledVector(back, length);
    let available = offset;
    if (offset > 0) {
      const { x, y, z } = camera.position;
      // Slide the shoulder towards the centre at a doorway. Avoid toggling
      // a half-metre offset each time a post grazes the edge of the lens.
      for (let ratio = 1; ratio > 0; ratio -= 0.25) {
        const u = x + shoulder.x * ratio * offset,
          v = z + shoulder.z * ratio * offset;
        if (world.near(u, v, 0.31, y - 0.17, true) || y < surface(u, v) + 0.22)
          available = offset * (ratio - 0.25);
        else break;
      }
    }
    view.offset = dt > 0 ? min(available, mix(view.offset, available, 1 - Math.exp(-dt * 8))) : available;
    camera.position.addScaledVector(shoulder, view.offset);
    pivot.addScaledVector(shoulder, view.offset);
    this.actors.get(p).root.visible = length > 1.136;
    const lift = herdClearance(this, dt);
    const look = pivot.clone().addScaledVector(dir, 6.12);
    if (lift > 0) {
      camera.position.y += lift;
      look.y -= (lift * 6.12) / max(length, 1.22);
    }
    if (this.hunt) frameHunt(this, dt, pivot, look);
    camera.lookAt(look);
    camera.updateMatrixWorld();
  }
  tick(dt, presentation = dt) {
    if (ui.screen) return;
    if (this.trial) {
      this.trial.watch(this, dt);
      if (ui.screen) return;
    }
    const realStep = dt;
    if (this.hitPause > 0) {
      const pause = min(this.hitPause, dt);
      this.hitPause -= pause;
      dt -= pause;
      if (dt < 0.00001) {
        this.updateCamera(realStep);
        return;
      }
    }
    if (this.slow > 0) {
      this.slow -= dt;
      dt *= 0.31;
    } else if (this.p.gliding && this.p.range && (ui.keys.KeyJ || ui.keys.Mouse0)) dt *= 0.56;

    let remaining = dt;
    while (remaining > 0) {
      const d = min(remaining, 1 / 45);
      remaining -= d;
      this.s.time += d;
      weatherStep(this, d);
      if (inside) inside.tick(d);
      else if (this.trial) this.trial.update(this, d);
      else {
        this.event(d);
        this.caravans.tick(d);
        this.tales.tick(d);
        this.people.tick(d);
        if (!this.saga?.run) this.stockade?.tick(d);
        this.saga?.tick(d);
      }
      this.updatePlayer(d);
      if (!this.trial) burnStep(this, d);
      if (this.trial?.salute > 0) this.trial.salute -= d;
      else if (!this.trial?.done || this.trial.victory) this.updateUnits(d);
      this.saga?.rescue();
      this.particles(d);
      if (ui.screen) break;
      if (!inside && !this.trial) {
        this.caravans.avoid(this.p);
        for (const n of this.s.entities) {
          if (n.dead) continue;
          if (!n.dragon) this.caravans.avoid(n);
          if (n.type === 'ally' || n.type === 'warden') gaitFromMotion(this.actors.get(n), n, d);
        }
      }
      if (this.s.practice && !this.hunt?.n.dead && dist(this.p, chimeHill) > ashRange && !this.s.won) {
        ui.open('withdraw');
        break;
      }
      if (this.trial) this.trial.score(this);
      else if (this.p.health <= 0) {
        if (this.saga?.run) this.saga.end(false, 'Риззи пала');
        ui.open('death');
        break;
      }
    }
    this.opening?.advance(this, presentation);
    overflight(this);
    this.place(dt);
    this.saga?.view.frame();
    this.updateCamera(realStep);
    this.duel.fx.render();
    frameCamp(this, dt);
    this.opening?.frame(this);
    this.placeHerds();
    world.update(this.p, this.s.time);
    this.findPrompt();
    if (!this.trial && this.s.time - this.lastSaved >= 55 && !this.nearbyEnemy(12) && !this.p.bleed)
      this.save(false);
    ui.draw();
  }
}

const captains = ['Ильва Следопытка', 'Маршал Астор', 'Морок Железный'];
// Telegraphs and blade trails are short-lived geometry in world coordinates.
// A short slash often finishes before the next one starts. Retain a
// bounded set of idle meshes so the last reference to that GL program
// isn't released and recompiled on every strike.
const idleTrails = [];
function returnTrail(m) {
  if (!m.userData.arc || idleTrails.length >= 32) {
    disposeTree(m);
    return;
  }
  m.removeFromParent();
  idleTrails.push(m);
}
function ringMesh(radius, width, arc, color, alpha) {
  let ring = idleTrails.pop();
  if (!ring) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute(
      'position',
      new T.BufferAttribute(new Float32Array(48 * 6 * 3), 3).setUsage(T.DynamicDrawUsage)
    );
    const m = new T.MeshBasicMaterial({ transparent: true, side: T.DoubleSide, depthWrite: false });
    m.forceSinglePass = true;
    m.userData.dispose = true;
    ring = new T.Mesh(geometry, m);
    ring.userData.arc = true;
    ring.receiveShadow = ring.castShadow = false;
  }
  // A landing shockwave has continuously varying radius. Its vertices
  // belong to this lease, so even hundreds of landings use bounded memory.
  const g = ring.geometry,
    points = g.attributes.position;
  const profile = ring.userData;
  if (radius !== profile.radius || width !== profile.width || arc !== profile.sweep) {
    const vertex = (k, j, r) => {
      const a = (j / 48 - 0.5) * arc;
      points.setXYZ(k, r * sin(a), 0, r * cos(a));
    };
    for (let i = 0; i < 48; i++) {
      const j = i * 6;
      vertex(j, i, radius);
      vertex(j + 1, i, radius - width);
      vertex(j + 2, i + 1, radius - width);
      vertex(j + 3, i, radius);
      vertex(j + 4, i + 1, radius - width);
      vertex(j + 5, i + 1, radius);
    }
    Object.assign(profile, { radius, width, sweep: arc });
    points.needsUpdate = true;
    g.computeBoundingSphere();
  }
  ring.position.set(0, 0, 0);
  ring.rotation.set(0, 0, 0, 'XYZ');
  ring.scale.setScalar(1);
  ring.visible = true;
  ring.material.color.set(color);
  ring.material.opacity = alpha;
  world.root.add(ring);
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
