'use strict';
const patrons = [
  {
    name: 'Ива',
    role: 'Травница Серебролесья',
    job: 'Четыре огонька',
    speech: 'iva',
    pay: 58,
    line: 'В холодные ночи у нас болеют даже сосны. Зорянка светится, как летний полдень. Принесёшь четыре цветка?',
    help: 'Соберите четыре зорянки. Золотые искры над травой заметны издалека.',
    reward: 'Настои восстанавливают на 25 больше здоровья.',
    progress: (s) => min(4, s.herbs) + ' / 4 цветка',
    ready: (s) => s.herbs >= 4,
  },
  {
    name: 'Ратмир',
    role: 'Командир Дворца Солнца',
    job: 'Обогнать сокола',
    speech: 'ratmir',
    pay: 78,
    line: 'Скауты уверяют, что видели на мосту летящую корову. Уверишь меня, что это возможно, если пройдёшь гонку на время.',
    help: 'Финишируйте в любой гонке. В седле нажмите Y или выберите трассу в журнале.',
    reward: 'Идеальное парирование доступно чуть дольше.',
    progress: (s) => (s.cups ? 'Есть финиш' : 'Нужна одна победа'),
    ready: (s) => !!s.cups,
  },
  {
    name: 'Брон',
    role: 'Кузнец Чёрного форта',
    job: 'Поймать грозу',
    speech: 'bron',
    pay: 95,
    line: 'Вам на равнине легко. У нас молния бьёт раз в одно и то же место. Поймай мне её голос, отолью новый язык для колокола.',
    help: 'В грозу встаньте в золотой круг и нажмите Z до удара. Погоду можно переждать у костра.',
    reward: 'Грозовое стекло удваивает заряд от точного парирования.',
    progress: (s) => (s.thunderGlass ? 'Стекло в сумке' : 'Нужно грозовое стекло'),
    ready: (s) => s.thunderGlass > 0,
  },
  {
    name: 'Лавр',
    role: 'Сыровар Вольного торга',
    job: 'Две пары копыт',
    speech: 'lavr',
    pay: 68,
    line: 'Мне бы помощника. Я утром считал стадо и дважды заснул. Теперь не хватает телят. Если встретишь их, проводи под арку!',
    help: 'Найдите двух потерявшихся телят и верните на любой двор. В меню C есть поиск.',
    reward: 'С каждого сданного корована вы получаете дополнительный настой.',
    progress: (s) => min(2, popcount(s.reunited)) + ' / 2 телёнка',
    ready: (s) => popcount(s.reunited) >= 2,
  },
];
function castArt(i) {
  return (
    '<div class="characterArt" style="--cx:' +
    (i % 2 ? 100 : 0) +
    '%;--cy:' +
    (i >= 2 ? 100 : 0) +
    '%" aria-hidden="true"></div>'
  );
}
function citizenModel(f) {
  const a = localActor(16 + f, f);
  a.root.scale.setScalar(f === 1 ? 1 : f === 2 ? 1.032 : 0.964);
  return a;
}
class Inhabitants {
  constructor(g) {
    this.g = g;
    const s = g.s;
    s.errands ??= [0, 0, 0, 0];
    s.thunderGlass ??= 0;
    s.locals ??= patrons.map((v, f) => ({ ...atBase(f, -4.7, 10.27), yaw: PI * 0.33, f, name: v.name }));
    this.locals = s.locals;
    this.actors = [];
    this.locals.forEach((q, f) => {
      const a = citizenModel(f);
      world.root.add(a.root);
      a.contact = shadow(world.root, 1.318, 1.48);
      a.step = 0;
      a.speed = 0;
      a.wait = 0;
      // The imperial commander already exists during the palace campaign.
      if (f === 1 && g.role === 1) a.root.visible = a.contact.visible = false;
      this.actors.push(a);
    });
  }
  local(f) {
    return f === 1 && this.g.role === 1 ? this.g.commander : this.locals[f];
  }
  tick(dt) {
    const s = this.g.s,
      p = this.g.p;
    for (const [i, v] of this.locals.entries()) {
      if (i === 1 && p.f === 1) continue;
      const a = this.actors[i],
        d = dist(p, v);
      a.speed = 0;
      if (i === 0 && riderQuest(this.g) && s.hunt.oath && s.fragments === 7) {
        const atPost = !s.hunt.slain || (v.atBell && dist(p, chimeHill) < 24);
        if (atPost && (s.hunt.summoned || v.atBell || d > 35)) {
          v.x = -1.919;
          v.z = chimeHill.z + 0.317;
          v.atBell = true;
          const n = this.g.hunt?.n;
          if (n?.hp > 0 || dist(p, v) < 9)
            v.yaw = turn(v.yaw, angle(v, n?.hp > 0 ? n : p), 1 - Math.exp(-dt * 5.62));
          continue;
        }
        if (!atPost && v.atBell) {
          Object.assign(v, atBase(0, -4.7, 10.27), { atBell: false });
          a.wait = 0;
          a.way = [];
        }
      }
      if (d > 54) continue;
      const schedule = [
        [-4.7, 10.27],
        [-2.1, 6.86],
        [2.57, 3.76],
        [3.41, 9.67],
        [-2.62, 12.61],
      ];
      const step = floor(s.time / 15 + i * 1.61) % schedule.length;
      const evening = s.weather.hour > 19.4 || s.weather.hour < 6.1;
      const [x, z] = schedule[evening ? 2 : step];
      const goal = atBase(i, x, z);
      if (d < 3.84) {
        v.yaw = turn(v.yaw, angle(v, p), 1 - Math.exp(-9 * dt));
        continue;
      }
      if (dist(v, goal) < 0.512) continue;
      if (a.wait <= s.time) {
        a.way = world.clear(v, goal, 0.39) ? [] : world.path(v, goal);
        a.wait = s.time + 1.629;
      }
      while (a.way?.length && dist(v, a.way[0]) < 0.52) a.way.shift();
      const yaw = angle(v, a.way?.[0] || goal);
      v.yaw = turn(v.yaw, yaw, 1 - Math.exp(-6 * dt));
      const speed = s.weather.rain > 0.51 ? 2.16 : 1.156;
      world.move(v, sin(yaw) * speed * dt, cos(yaw) * speed * dt);
      a.speed = speed;
    }
    for (const [i, v] of this.locals.entries()) {
      const a = this.actors[i];
      if (i === 1 && p.f === 1) continue;
      gaitFromMotion(a, v, dt);
      const nod = dist(p, v) < 5.26 && (p.dance || rizzi.emote || sin((s.time + i * 2) * 1.2) > 0.34);
      a.hello = mix(a.hello || 0, nod && a.speed < 0.18 ? 1 : 0, 1 - Math.exp(-dt * 6.36));
    }
  }
  draw() {
    const g = this.g,
      s = g.s,
      p = g.p;
    this.locals.forEach((v, f) => {
      if (f === 1 && p.f === 1) return;
      const a = this.actors[f],
        d = dist(p, v);
      a.root.visible = a.contact.visible = d < 37;
      if (d >= 37) return;
      a.root.position.set(v.x, surface(v.x, v.z), v.z);
      a.root.rotation.y = v.yaw;
      a.contact.position.set(v.x, a.root.position.y + 0.064, v.z);
      const t = s.time + f * 2;
      a.pose(a.step, a.walk?.weight || 0);
      a.skull.rotation.y = 0.136 * sin(t);
      a.skull.rotation.x = 0.083 * cos(t * 2.123);
      if (v.atBell && onTheHill(g)) {
        const n = g.hunt.n;
        a.skull.rotation.x = -0.061 - 0.31 * smooth(0.064, 4.67, n.lift);
        a.greet(0.286 + (n.mode === 'fall' ? 0.373 : 0.112) + 0.121 * sin(t * 2.446));
      } else if (a.hello > 0.001) {
        a.greet(a.hello * (0.633 + 0.157 * sin(t * 5.1)));
        if (p.dance) {
          a.body.rotation.z = 0.133 * sin(5.6 * t);
          a.body.position.y += abs(sin(5.6 * t)) * 0.076;
        }
      }
    });
  }
  offer(add) {
    const g = this.g;
    if (g.mount || g.p.lift > 0.61) return;
    for (let i = 0; i < 4; i++) {
      if (i === 0 && onTheHill(g)) continue;
      if (i === 1 && g.role === 1 && !g.s.won && [0, 2, 4].includes(g.s.stage)) continue;
      const q = this.local(i);
      if (!q || dist(g.p, q) > 2.624 || !world.clear(g.p, q, 0.037)) continue;
      const oath = i === 0 && showBell(g);
      add(
        q,
        2.624,
        oath ? 'Ива · показать бубенец' : 'Поговорить · ' + patrons[i].name,
        'resident',
        oath ? 5.7 : 2.08
      );
    }
  }
  meet(v) {
    this.id = v.f;
    const q = patrons[v.f],
      s = this.g.s,
      status = s.errands[v.f];
    ui.open('resident');
    if (v.f === 0 && showBell(this.g)) {
      (s.voiceLog ??= {}).ashOath = s.time;
      return ui.audio.speak('ashOath');
    }
    if (status >= 2) this.g.say('return' + this.id);
    else if (!q.ready(s) || !status) this.g.say(q.speech);
  }
  panel() {
    if (this.id === 0 && showBell(this.g)) return ivaOath(this.g);
    const s = this.g.s,
      i = this.id,
      q = patrons[i],
      state = s.errands[i],
      ready = q.ready(s);
    const content =
      '<div class="portraitTalk">' +
      castArt(i) +
      '<div>' +
      '<div class="label">' +
      q.role +
      '</div><h3>' +
      q.job +
      '</h3><p>«' +
      (window.lines[state < 2 ? q.speech : 'return' + i]?.[1] || q.line) +
      '»</p>' +
      (state < 2
        ? '<p class="request">' +
          q.help +
          '</p><span class="queststate ' +
          (ready ? 'done' : '') +
          '">' +
          q.progress(s) +
          '</span>'
        : '<p>Награда получена · ' + (state === 2 ? q.pay + ' золотых' : q.reward) + '</p>') +
      '</div></div>';
    const actions =
      state >= 2
        ? action('back', 'До встречи')
        : ready
          ? '<p>Выберите награду</p><div class="actions two">' +
            action('favor', 'Дар · ' + q.reward) +
            action('fee', icon('coin') + q.pay + ' золота') +
            '</div>'
          : '<div class="actions two">' +
            action('request', state ? 'Следить за заданием' : 'Я помогу!', 'primary') +
            action('back', 'Позже') +
            '</div>';
    return { label: 'Жители долины', h: q.name, body: content + actions, wide: true };
  }
  respond(id) {
    const g = this.g,
      s = g.s,
      i = this.id,
      q = patrons[i];
    if (!q || s.errands[i] >= 2) return;
    if (id === 'request') {
      if (s.errands[i] === 0) g.say('answer' + i, true);
      s.errands[i] = 1;
      s.tracking = i;
      g.focus = null;
      ui.close();
      ui.notify('Записано в журнал · ' + q.job);
      return;
    }
    if (!q.ready(s)) return;
    if (i === 0) s.herbs -= 4;
    if (i === 2) s.thunderGlass--;
    if (id === 'fee') g.p.gold += q.pay;
    s.errands[i] = id === 'fee' ? 2 : 3;
    s.tracking = null;
    g.focus = null;
    ui.close();
    ui.notify(id === 'fee' ? 'Награда · +' + q.pay + ' золота' : q.reward);
    ui.audio.play('reward');
    g.say('award' + i);
    g.save(false);
  }
  task() {
    const g = this.g,
      s = g.s,
      i = s.tracking;
    if (i == null || s.errands[i] !== 1 || s.race || s.bossActive || s.contract) return null;
    const q = patrons[i],
      done = q.ready(s);
    const nearest = (list) => list.slice().sort((a, b) => dist(g.p, a) - dist(g.p, b))[0];
    const objective = done
      ? this.local(i)
      : i === 0
        ? nearest(g.tales.flowers.filter((v) => (s.forage[v.id] || 0) < s.time))
        : i === 1
          ? g.mount
            ? null
            : g.caravans.nearest()
          : i === 2
            ? s.weather.season !== 3
              ? nearest(g.tales.fires)
              : g.tales.shock
            : s.calves.some((v) => v.rescued && !v.home)
              ? nearestPen(g.p)
              : nearest(s.calves.filter((v) => !v.rescued));
    return {
      name: q.job,
      where: objective,
      tag: q.name,
      text: done ? 'Пора за наградой. Вернитесь к заказчику.' : q.help + ' ' + q.progress(s),
    };
  }
  entries() {
    const s = this.g.s;
    return (
      '<div class="records">' +
      patrons
        .map((v, i) => {
          const state = s.errands[i],
            seen = state > 0;
          const label = state > 1 ? 'Выполнено' : seen ? v.progress(s) : factions[i].home;
          return (
            '<article class="citizen"><div class="portraitTalk">' +
            castArt(i) +
            '<div><div class="label">' +
            label +
            '</div><h3>' +
            v.name +
            '</h3><b>' +
            v.job +
            '</b></div></div><p>' +
            v.help +
            '</p>' +
            (inside
              ? ''
              : action(
                  'visit-' + i,
                  seen && state === 1
                    ? s.tracking === i
                      ? 'К главной цели'
                      : 'Следить за заданием'
                    : 'Где найти'
                )) +
            '</article>'
          );
        })
        .join('') +
      '</div>'
    );
  }
}
