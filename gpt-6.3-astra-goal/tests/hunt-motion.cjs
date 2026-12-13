// Real browser clock and renderer. Prepare a late-game save at the belfry
// and then use only player commands until the normal victory display.
async function playHunt() {
  const g = game,
    p = g.p,
    s = g.s,
    h = g.mount;
  const stamps = [],
    calls = [],
    counts = [],
    marks = [],
    events = [],
    sizes = new Set();
  Object.assign(s, { fragments: 7, sold: 1, nextEvent: s.time + 800, raid: 800 });
  s.hunt.oath = s.byre.bell = s.perks.ram = true;
  p.health = p.maxHp = 146;
  p.power = 6;
  p.potions = 6;
  Object.assign(h, { x: 0.338, z: 72.448, yaw: 0, lift: 0, vy: 0, speed: 0 });
  lineUp(h, true);
  h.seatY = seatHeight(h, s.time);
  Object.assign(p, { x: h.x, z: h.z, lift: 0, vy: 0, yaw: h.yaw });
  s.pitch = 0.116;
  s.yaw = 0;
  g.seatChange = null;
  g.place();
  g.placeHerds();
  g.updateCamera(0);
  g.findPrompt();
  ui.audio.stopSpeech();
  let last, stage, programs;
  const begin = performance.now();
  const key = (k) => {
    ui.press(k);
    delete ui.keys[k];
  };
  key('KeyE');
  const n = g.hunt?.n;
  if (!n) throw Error('Did not summon Uglekryl');
  while (performance.now() - begin < 110000) {
    await new Promise(requestAnimationFrame);
    const t = performance.now();
    if (last) stamps.push(+(t - last).toFixed(3));
    last = t;
    const q = lowDetail ? renderer.info.render : cinema.stats;
    const pixels = lowDetail ? renderer.domElement : cinema.main;
    calls.push(q.calls);
    counts.push(q.triangles || 0);
    sizes.add(pixels.width + 'x' + pixels.height);
    const c = renderer.info.programs.length;
    if (n.mode !== stage || programs !== c) {
      stage = n.mode;
      programs = c;
      marks.push({ stage, frame: stamps.length, t: +n.age.toFixed(3), n: c, hp: n.hp, hero: p.health });
    }
    if (ui.screen) {
      if (ui.screen !== 'victory') events.push(ui.screen);
      break;
    }
    const d = dist(p, n),
      m = n.mode;
    ui.keys = {};
    if (n.dead) continue;
    if (!g.lockedEnemy) key('KeyO');
    if (p.health < 65 && p.potions) key('KeyH');
    if (m === 'shower') {
      if (n.delay < 0.258 && n.delay > 0.139 && !g.dodge) {
        ui.keys.KeyD = true;
        key('KeyX');
      }
    } else if (g.hunt.window()) {
      if (m === 'breath' && n.clock > (n.grounds === 0 ? 0.743 : 0.366) && p.resonance >= 50) key('KeyZ');
      else if (p.resonance < 50) {
        if (!p.range) key('Digit2');
        ui.keys.KeyJ = true;
      }
    } else if (m === 'fall') {
      if (g.mount && n.clock < 0.082) key('KeyT');
      if (!g.mount && p.range) key('Digit1');
    } else if (['down', 'lunge', 'claw'].includes(m)) {
      if (g.mount) {
        if (n.rammed) {
          if (h.speed > 1.81) ui.keys.KeyS = true;
          else key('KeyE');
        } else if (!h.rush && n.clock > 0.143 && h.chargeCD <= 0) {
          if (cos(h.yaw - angle(h, n)) < 0.979) key('KeyT');
          else key('KeyX');
        }
      } else if (m === 'lunge' && n.delay < 0.274 && !g.dodge) key('KeyX');
      else if (g.prompt?.kind === 'execute') key('KeyE');
      else if (d > 2.41) {
        ui.keys.KeyW = true;
        if (!world.clear(n, p, 0.363)) ui.keys.KeyD = true;
      } else if (!g.duel.action || g.duel.t > 0.64) ui.keys.KeyJ = true;
    }
  }
  if (!g.s.hunt.slain || !g.s.won || !n.fury || !n.rams || !n.rings || !loadSave()?.hunt?.slain)
    events.push('unfinished');
  return {
    stamps,
    calls,
    counts,
    events,
    marks,
    sizes: [...sizes],
    res: [...sizes],
    bout: { won: g.s.won, hero: p.health, dragon: n.hp, ...s.hunt.result },
  };
}
module.exports = { playHunt };
