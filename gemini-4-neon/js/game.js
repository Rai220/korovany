// Main Game Engine for Korovany 3D Action (Gemini 4 Neon)
window.KorovanyGame = (() => {
  const { clamp, dist2D, randRange } = window.Math3D;
  const UI = window.GameUI;
  const ENT = window.Entities;

  const glCanvas = document.getElementById('gl-canvas');
  const fpCanvas = document.getElementById('fp-canvas');
  const minimapCanvas = document.getElementById('minimap-canvas');
  const fullmapCanvas = document.getElementById('fullmap-canvas');
  const interactPrompt = document.getElementById('interact-prompt');
  const bloodOverlay = document.getElementById('blood-overlay');

  const renderer = window.Renderer3D.create(glCanvas);
  const world = window.World.buildWorld(renderer);

  const game = {
    renderer,
    world,
    running: false,
    lodDebug: false,
    lodStats: { trees3D: 0, trees2D: 0 },
    player: null,
    npcs: [],
    caravans: [],
    projectiles: [],
    currentOrderText: '',
    commanderOrder: null,
    villainCommand: 'follow',
    eventTimer: 16,
    caravanRespawnTimer: 0,
    keys: {},
    pointerLocked: false,
    lastTime: 0,
    stepDist: 0,
    hitFlashTimer: 0,
    swingAnim: 0,
    attackCooldown: 0,
    rangeCooldown: 0,
    interactTarget: null
  };

  function createPlayer(faction) {
    const spawns = {
      elf:     { x: -66, z: -60, yaw: 0.4,  weapon: { name: 'Эльфийский клинок и лук', dmg: 18, rangeDmg: 20 }, gold: 55 },
      guard:   { x:  55, z:  66, yaw: -1.5, weapon: { name: 'Меч стража и арбалет', dmg: 20, rangeDmg: 16 }, gold: 65 },
      villain: { x:  65, z: -58, yaw: 3.14, weapon: { name: 'Клинок Злого и тёмный шар', dmg: 22, rangeDmg: 18 }, gold: 75 }
    };
    const sp = spawns[faction] || spawns.elf;
    const y = world.getTerrainHeight(sp.x, sp.z);
    return {
      faction,
      x: sp.x,
      y,
      z: sp.z,
      vy: 0,
      onGround: true,
      yaw: sp.yaw,
      pitch: 0,
      hp: 100,
      maxHp: 100,
      stamina: 100,
      gold: sp.gold,
      kills: 0,
      caravansRobbed: 0,
      bleeding: false,
      weapon: { ...sp.weapon },
      armor: faction === 'guard'
        ? { name: 'Кираса охраны', defense: 0.18 }
        : { name: 'Походная одежда', defense: 0.05 },
      body: {
        eye: 'ok',         // 'ok' | 'gouged' | 'prosthetic'
        blindSide: 'left',
        arm: 'ok',         // 'ok' | 'severed' | 'prosthetic'
        leg: 'ok'          // 'ok' | 'severed' | 'wheelchair' | 'prosthetic'
      },
      inv: {
        bandages: 2,
        potions: 1,
        wheelchair: false,
        prosthetics: { eye: 0, arm: 0, leg: 0 }
      }
    };
  }

  function startNewGame(faction) {
    game.player = createPlayer(faction);
    const spawned = ENT.spawnInitialEntities(world, faction);
    game.npcs = spawned.npcs;
    game.caravans = spawned.caravans;
    game.projectiles = [];
    game.eventTimer = 14;
    game.villainCommand = 'follow';
    game.running = true;

    if (faction === 'guard') {
      assignCommanderOrder();
    } else if (faction === 'villain') {
      game.currentOrderText = 'Вы сам себе командир! Нажмите 1–4, чтобы вести войско в атаку.';
    } else {
      game.currentOrderText = 'Защищайте лес от набегов и грабьте корованы на дорогах!';
    }

    UI.notify(`Вы начали игру! Фракция: ${faction === 'elf' ? 'Лесные эльфы' : faction === 'guard' ? 'Охрана дворца' : 'Злой'}`, 'good');
    UI.updateHUD(game);
    requestPointerLock();
  }

  function assignCommanderOrder() {
    const orders = [
      { type: 'defend_palace', text: 'Охраняйте Дворец от Злого и шпионов-эльфов! (Поговорите с командиром [E] за наградой)', reward: 45 },
      { type: 'raid_elves', text: 'Идите в набег на Зону эльфов (Северо-Запад) и уничтожьте партизан!', targetZone: 'elf', killsNeeded: 2, progress: 0, reward: 65 },
      { type: 'raid_villain', text: 'Совершите набег на Старый форт Злого в горах (Северо-Восток)!', targetZone: 'villain', killsNeeded: 2, progress: 0, reward: 75 }
    ];
    const ord = orders[Math.floor(Math.random() * orders.length)];
    game.commanderOrder = ord;
    game.currentOrderText = ord.text;
    UI.notify(`Командир отдал приказ: ${ord.text}`, 'gold');
  }

  function issueVillainCommand(cmd) {
    if (!game.player || game.player.faction !== 'villain') return;
    game.villainCommand = cmd;
    window.AudioFX.horn();

    document.querySelectorAll('.cmd-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.cmd === cmd);
    });

    let msg = '';
    for (const n of game.npcs) {
      if (n.dead || n.faction !== 'villain') continue;
      if (cmd === 'palace') {
        n.aiMode = 'raid';
        n.targetX = 54 + randRange(-8, 8);
        n.targetZ = 66 + randRange(-8, 8);
      } else if (cmd === 'elves') {
        n.aiMode = 'raid';
        n.targetX = -65 + randRange(-10, 10);
        n.targetZ = -65 + randRange(-10, 10);
      } else if (cmd === 'caravan') {
        n.aiMode = 'raid';
        const c = game.caravans.find(x => !x.robbed);
        n.targetX = c ? c.x : 10;
        n.targetZ = c ? c.z : 55;
      } else {
        n.aiMode = 'follow';
      }
    }

    if (cmd === 'palace') msg = 'В атаку на Дворец Императора! Войско идёт с вами!';
    else if (cmd === 'elves') msg = 'Набег на Эльфийский лес! Вперёд!';
    else if (cmd === 'caravan') msg = 'Перехватываем и грабим корованы на тракте!';
    else msg = 'Войско следует за вами и прикрывает вас!';

    game.currentOrderText = msg;
    UI.notify(msg, 'gold');
    UI.updateHUD(game);
  }

  function requestPointerLock() {
    if (glCanvas.requestPointerLock) {
      glCanvas.requestPointerLock();
    }
  }

  function toggleLodDebug() {
    game.lodDebug = !game.lodDebug;
    UI.notify(game.lodDebug
      ? 'Подсветка LOD деревьев ВКЛ: бирюзовые = 2D спрайт, зелёные = 3D дерево'
      : 'Подсветка LOD деревьев ВЫКЛ', 'good');
  }

  function useBandage() {
    const p = game.player;
    if (!p || p.inv.bandages <= 0) {
      UI.notify('Нет бинтов! Купите у торговца или лекаря [B].', 'danger');
      return;
    }
    p.inv.bandages--;
    p.bleeding = false;
    p.hp = Math.min(p.maxHp, p.hp + 15);
    window.AudioFX.heal();
    UI.notify('Рана перевязана! Кровотечение остановлено (+15 HP).', 'good');
    UI.updateHUD(game);
  }

  function usePotion() {
    const p = game.player;
    if (!p || p.inv.potions <= 0) {
      UI.notify('Нет зелий лечения! Купите у торговца [B].', 'danger');
      return;
    }
    p.inv.potions--;
    p.hp = Math.min(p.maxHp, p.hp + 45);
    window.AudioFX.heal();
    UI.notify('Вы выпили эликсир лечения (+45 HP).', 'good');
    UI.updateHUD(game);
  }

  function damagePlayer(amount, sourceName, canMaim = true) {
    const p = game.player;
    if (!p || !game.running) return;

    const dmg = Math.max(2, Math.round(amount * (1 - p.armor.defense)));
    p.hp -= dmg;
    game.hitFlashTimer = 0.25;
    bloodOverlay.classList.add('hit-flash');
    window.AudioFX.hit();

    // Chance to sever a limb or gouge an eye!
    if (canMaim && p.hp > 0) {
      const maimChance = 0.16 * (1 - p.armor.defense * 0.7);
      if (Math.random() < maimChance) {
        const intact = [];
        if (p.body.eye === 'ok') intact.push('eye');
        if (p.body.arm === 'ok') intact.push('arm');
        if (p.body.leg === 'ok') intact.push('leg');

        if (intact.length > 0) {
          const pick = intact[Math.floor(Math.random() * intact.length)];
          window.AudioFX.dismember();
          if (pick === 'eye') {
            p.body.eye = 'gouged';
            p.body.blindSide = Math.random() < 0.5 ? 'left' : 'right';
            UI.notify(`⚠️ ${sourceName} выколол вам глаз! Пол-экрана темно — купите или добудьте протез глаза!`, 'danger');
          } else if (pick === 'arm') {
            p.body.arm = 'severed';
            p.bleeding = true;
            UI.notify(`⚠️ ${sourceName} отрубил вам руку! Сильное кровотечение — перевяжитесь [H] или умрёте!`, 'danger');
          } else if (pick === 'leg') {
            p.body.leg = 'severed';
            p.bleeding = true;
            UI.notify(`⚠️ ${sourceName} отрубил вам ногу! Вы ползаете и истекаете кровью — нужен бинт [H], коляска или протез ноги!`, 'danger');
          }
        }
      }
    }

    if (p.hp <= 0) {
      p.hp = 0;
      triggerDeath(`Вас сразил ${sourceName}.`);
    }
    UI.updateHUD(game);
  }

  function triggerDeath(reason) {
    game.running = false;
    window.AudioFX.death();
    document.getElementById('death-reason').textContent = reason;
    UI.showModal('death-modal');
  }

  function playerMeleeAttack() {
    if (game.attackCooldown > 0) return;
    const p = game.player;
    game.attackCooldown = p.body.arm === 'severed' ? 0.65 : 0.42;
    game.swingAnim = 1.0;
    window.AudioFX.swing();

    const dmgMult = p.body.arm === 'severed' ? 0.55 : 1.0;
    const dmg = Math.round(p.weapon.dmg * dmgMult);
    const fx = Math.sin(p.yaw), fz = -Math.cos(p.yaw);

    // Hit NPCs in front arc
    let hitSomething = false;
    for (const n of game.npcs) {
      if (n.dead || n.role === 'merchant') continue;
      const dx = n.x - p.x, dz = n.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d < 4.2) {
        const dot = (dx * fx + dz * fz) / (d || 1);
        if (dot > 0.35) {
          damageNPC(n, dmg, true);
          hitSomething = true;
        }
      }
    }

    // Hit Caravans in front arc
    for (const c of game.caravans) {
      if (c.robbed) continue;
      const dx = c.x - p.x, dz = c.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d < 5.2) {
        damageCaravan(c, dmg);
        hitSomething = true;
      }
    }

    if (hitSomething) window.AudioFX.hit();
  }

  function playerRangedAttack() {
    if (game.rangeCooldown > 0) return;
    const p = game.player;
    game.rangeCooldown = p.body.arm === 'severed' ? 0.95 : 0.55;
    window.AudioFX.bow();

    const cp = Math.cos(p.pitch), sp = Math.sin(p.pitch);
    const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw);
    const speed = 44;
    const dmgMult = p.body.arm === 'severed' ? 0.65 : 1.0;

    game.projectiles.push({
      x: p.x + sy * 0.8,
      y: getPlayerEyeY() - 0.15,
      z: p.z - cy * 0.8,
      vx: sy * cp * speed,
      vy: sp * speed,
      vz: -cy * cp * speed,
      fromPlayer: true,
      faction: p.faction,
      dmg: Math.round(p.weapon.rangeDmg * dmgMult),
      life: 2.2,
      col: p.faction === 'villain' ? [0.85, 0.25, 0.95] : [0.95, 0.85, 0.45]
    });
  }

  function damageNPC(n, dmg, fromPlayer) {
    n.hp -= dmg;
    n.hitFlash = 0.2;
    if (n.hp <= 0 && !n.dead) {
      n.dead = true;
      n.hp = 0;
      if (fromPlayer) {
        game.player.kills++;
        UI.notify(`Побеждён: ${n.name}! Подойдите к 3D-трупу и нажмите [E], чтобы обыскать.`, 'good');
        // Progress Commander raid order if Guard
        if (game.player.faction === 'guard' && game.commanderOrder && game.commanderOrder.targetZone) {
          const z = world.getZone(n.x, n.z).id;
          if (z === game.commanderOrder.targetZone) {
            game.commanderOrder.progress++;
            if (game.commanderOrder.progress >= game.commanderOrder.killsNeeded) {
              game.player.gold += game.commanderOrder.reward;
              window.AudioFX.coin();
              UI.notify(`Приказ командира выполнен! Награда: +${game.commanderOrder.reward} зол.`, 'gold');
              assignCommanderOrder();
            }
          }
        }
      }
      UI.updateHUD(game);
    }
  }

  function damageCaravan(c, dmg) {
    if (c.robbed) return;
    c.hp -= dmg;
    c.hitFlash = 0.2;
    // Alert caravan guards
    for (const n of game.npcs) {
      if (!n.dead && n.caravanId === c.id) {
        n.faction = 'caravan';
      }
    }
    if (c.hp <= 0) {
      robCaravan(c);
    }
  }

  function robCaravan(c) {
    if (c.robbed) return;
    c.robbed = true;
    const p = game.player;
    p.gold += c.goldLoot;
    p.caravansRobbed++;
    p.inv.bandages += 1;
    let bonus = '';
    if (Math.random() < 0.45) {
      const parts = ['eye', 'arm', 'leg'];
      const part = parts[Math.floor(Math.random() * parts.length)];
      p.inv.prosthetics[part]++;
      const names = { eye: 'протез глаза', arm: 'протез руки', leg: 'протез ноги' };
      bonus = ` + найден ${names[part]}!`;
    }
    window.AudioFX.coin();
    UI.notify(`🐪 КОРОВАН ОГРАБЛЕН! Добыча: +${c.goldLoot} зол., +1 бинт${bonus}`, 'gold');
    UI.updateHUD(game);
  }

  function getPlayerEyeY() {
    const p = game.player;
    if (p.body.leg === 'severed') return p.y + 0.62;
    if (p.body.leg === 'wheelchair') return p.y + 1.22;
    return p.y + 1.75;
  }

  function resolveCollisions(x, z, radius = 0.65) {
    let nx = clamp(x, -world.HALF_SIZE + 3, world.HALF_SIZE - 3);
    let nz = clamp(z, -world.HALF_SIZE + 3, world.HALF_SIZE - 3);
    for (const c of world.colliders) {
      const dx = nx - c.x;
      const dz = nz - c.z;
      const ox = (c.hx + radius) - Math.abs(dx);
      const oz = (c.hz + radius) - Math.abs(dz);
      if (ox > 0 && oz > 0) {
        if (ox < oz) nx += dx > 0 ? ox : -ox;
        else nz += dz > 0 ? oz : -oz;
      }
    }
    return [nx, nz];
  }

  function spawnFactionEvent() {
    const p = game.player;
    if (!p) return;

    // Limit total active NPCs for smooth performance
    const aliveCount = game.npcs.filter(n => !n.dead).length;
    if (aliveCount > 36) return;

    if (p.faction === 'elf') {
      // Palace soldiers & Villain raiders invade the Elf Forest!
      const isGuard = Math.random() < 0.5;
      const sx = isGuard ? -12 : 5;
      const sz = isGuard ? -8 : -45;
      for (let i = 0; i < 2; i++) {
        game.npcs.push(ENT.createNPC({
          name: isGuard ? 'Набегающий солдат дворца' : 'Злодей-налётчик',
          faction: isGuard ? 'guard' : 'villain',
          x: sx + randRange(-5, 5),
          z: sz + randRange(-5, 5),
          hp: 60,
          dmg: 11,
          aiMode: 'raid',
          targetX: -66 + randRange(-12, 12),
          targetZ: -66 + randRange(-12, 12),
          palette: isGuard ? ENT.PALETTES.guard : ENT.PALETTES.villain
        }));
      }
      UI.notify(isGuard
        ? '⚔️ Набег! Солдаты дворца набигают на Эльфийский лес!'
        : '⚔️ Тревога! Воины Злого набигают на деревянные домики эльфов!', 'danger');
    } else if (p.faction === 'guard') {
      // Villain warriors or Elf spies/partisans attack the Palace!
      const isElf = Math.random() < 0.5;
      const sx = isElf ? 25 : 50;
      const sz = isElf ? 42 : 20;
      for (let i = 0; i < 2; i++) {
        game.npcs.push(ENT.createNPC({
          name: isElf ? 'Эльф-шпион (партизан)' : 'Штурмовик Злого',
          faction: isElf ? 'elf' : 'villain',
          role: isElf ? 'spy' : 'fighter',
          x: sx + randRange(-5, 5),
          z: sz + randRange(-5, 5),
          hp: 58,
          dmg: 11,
          ranged: isElf,
          aiMode: 'raid',
          targetX: 56 + randRange(-10, 10),
          targetZ: 66 + randRange(-10, 10),
          palette: isElf ? ENT.PALETTES.elf : ENT.PALETTES.villain
        }));
      }
      UI.notify(isElf
        ? '🏹 Эльфы-шпионы и партизаны пробираются ко Дворцу!'
        : '💀 Войска Злого атакуют Дворец Императора!', 'danger');
    } else {
      // Villain: Elf spies & partisans infiltrate the Mountain Fort!
      for (let i = 0; i < 2; i++) {
        game.npcs.push(ENT.createNPC({
          name: 'Эльф-шпион (партизан)',
          faction: 'elf',
          role: 'spy',
          x: 34 + randRange(-4, 4),
          z: -36 + randRange(-4, 4),
          hp: 55,
          dmg: 11,
          ranged: true,
          aiMode: 'raid',
          targetX: 65 + randRange(-8, 8),
          targetZ: -60 + randRange(-8, 8),
          palette: ENT.PALETTES.elf
        }));
      }
      UI.notify('🏹 В старый форт пробрались шпионы и партизаны эльфов!', 'danger');
    }
  }

  function findInteractTarget() {
    const p = game.player;
    let best = null;
    let bestD = 5.2;

    // 1. Caravans to rob
    for (const c of game.caravans) {
      if (c.robbed) continue;
      const d = dist2D(p.x, p.z, c.x, c.z);
      if (d < 5.5 && d < bestD) {
        bestD = d;
        best = { type: 'caravan', ref: c, label: `[E] Грабить корован! (💰 ~${c.goldLoot} зол.)` };
      }
    }

    // 2. NPCs: Merchants, Commander, or 3D Corpses to loot
    for (const n of game.npcs) {
      const d = dist2D(p.x, p.z, n.x, n.z);
      if (d > bestD) continue;
      if (n.dead && !n.looted) {
        bestD = d;
        best = { type: 'corpse', ref: n, label: `[E] Обыскать 3D-труп (${n.name})` };
      } else if (!n.dead && n.role === 'merchant') {
        bestD = d;
        best = { type: 'merchant', ref: n, label: `[E] Торговля / Лекарь / Протезы (${n.name})` };
      } else if (!n.dead && n.role === 'commander' && p.faction === 'guard') {
        bestD = d;
        best = { type: 'commander', ref: n, label: `[E] Доложить Командиру охраны` };
      }
    }

    return best;
  }

  function handleInteract() {
    const target = game.interactTarget;
    if (!target) return;
    const p = game.player;

    if (target.type === 'caravan') {
      robCaravan(target.ref);
    } else if (target.type === 'corpse') {
      const n = target.ref;
      n.looted = true;
      p.gold += n.lootGold;
      let extra = '';
      if (Math.random() < 0.35) {
        p.inv.bandages++;
        extra = ' и 1 бинт';
      } else if (Math.random() < 0.18) {
        const parts = ['eye', 'arm', 'leg'];
        const part = parts[Math.floor(Math.random() * parts.length)];
        p.inv.prosthetics[part]++;
        extra = ' и трофейный протез!';
      }
      window.AudioFX.coin();
      UI.notify(`Вы обыскали труп (${n.name}): +${n.lootGold} зол.${extra}`, 'gold');
      UI.updateHUD(game);
    } else if (target.type === 'merchant') {
      UI.renderShop();
      UI.showModal('shop-modal');
    } else if (target.type === 'commander') {
      if (game.commanderOrder && game.commanderOrder.type === 'defend_palace') {
        p.gold += 35;
        window.AudioFX.coin();
        UI.notify('Командир: «Отличная служба, солдат! Вот жалование +35 зол. Новый приказ!»', 'gold');
      }
      assignCommanderOrder();
      UI.updateHUD(game);
    }
  }

  function update(dt) {
    if (!game.running || !game.player || UI.anyModalOpen()) return;
    const p = game.player;

    // Timers
    if (game.attackCooldown > 0) game.attackCooldown -= dt;
    if (game.rangeCooldown > 0) game.rangeCooldown -= dt;
    if (game.swingAnim > 0) game.swingAnim = Math.max(0, game.swingAnim - dt * 4.5);
    if (game.hitFlashTimer > 0) {
      game.hitFlashTimer -= dt;
      if (game.hitFlashTimer <= 0) bloodOverlay.classList.remove('hit-flash');
    }

    // Bleeding ticks down HP until healed or dead!
    if (p.bleeding) {
      p.hp -= 3.2 * dt;
      if (p.hp <= 0) {
        p.hp = 0;
        triggerDeath('Вы истекли кровью после отрубания конечности! В следующий раз перевяжитесь [H] или сходите к лекарю.');
        return;
      }
    }

    // Keyboard turn fallback (Arrow Left / Right)
    if (game.keys['ArrowLeft']) p.yaw -= 2.1 * dt;
    if (game.keys['ArrowRight']) p.yaw += 2.1 * dt;

    // Movement speed based on leg state (ok / prosthetic / wheelchair / severed crawl)
    let baseSpeed = 8.5;
    let canSprint = true;
    let canJump = true;
    let stepMode = 'walk';

    if (p.body.leg === 'severed') {
      baseSpeed = 2.9;
      canSprint = false;
      canJump = false;
      stepMode = 'crawl';
    } else if (p.body.leg === 'wheelchair') {
      baseSpeed = 6.4;
      canSprint = false;
      canJump = false;
      stepMode = 'wheelchair';
    }

    const sprinting = canSprint && (game.keys['ShiftLeft'] || game.keys['ShiftRight']) && p.stamina > 5;
    const speed = sprinting ? baseSpeed * 1.52 : baseSpeed;

    let fwd = 0, strafe = 0;
    if (game.keys['KeyW'] || game.keys['ArrowUp']) fwd += 1;
    if (game.keys['KeyS'] || game.keys['ArrowDown']) fwd -= 1;
    if (game.keys['KeyA']) strafe -= 1;
    if (game.keys['KeyD']) strafe += 1;

    if (fwd !== 0 || strafe !== 0) {
      const len = Math.hypot(fwd, strafe);
      fwd /= len; strafe /= len;
      const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw);
      const vx = (sy * fwd + cy * strafe) * speed;
      const vz = (-cy * fwd + sy * strafe) * speed;
      const [nx, nz] = resolveCollisions(p.x + vx * dt, p.z + vz * dt, 0.7);
      const moved = Math.hypot(nx - p.x, nz - p.z);
      p.x = nx;
      p.z = nz;

      if (sprinting) p.stamina = Math.max(0, p.stamina - 22 * dt);
      else p.stamina = Math.min(100, p.stamina + 14 * dt);

      game.stepDist += moved;
      const stepStride = stepMode === 'crawl' ? 1.4 : (stepMode === 'wheelchair' ? 2.6 : 2.2);
      if (game.stepDist > stepStride && p.onGround) {
        game.stepDist = 0;
        window.AudioFX.step(stepMode);
      }
    } else {
      p.stamina = Math.min(100, p.stamina + 20 * dt);
    }

    // Jumping & Gravity
    if (game.keys['Space'] && p.onGround) {
      if (canJump) {
        p.vy = 8.4;
        p.onGround = false;
        window.AudioFX.jump();
      } else {
        game.keys['Space'] = false;
        UI.notify(p.body.leg === 'wheelchair'
          ? 'На коляске нельзя прыгать! Купите протез ноги.'
          : 'Без ноги нельзя прыгать! Нужна коляска или протез ноги.', 'danger');
      }
    }

    p.vy -= 21 * dt;
    p.y += p.vy * dt;
    const groundY = world.getTerrainHeight(p.x, p.z);
    if (p.y <= groundY) {
      p.y = groundY;
      p.vy = 0;
      p.onGround = true;
    }

    // Update Caravans
    let activeCaravans = 0;
    for (const c of game.caravans) {
      if (c.hitFlash > 0) c.hitFlash -= dt;
      if (c.robbed) continue;
      activeCaravans++;
      const route = world.caravanRoutes[c.routeIdx];
      const wp = route[c.wpIndex];
      const dx = wp.x - c.x, dz = wp.z - c.z;
      const d = Math.hypot(dx, dz);
      if (d < 2.2) {
        c.wpIndex = (c.wpIndex + 1) % route.length;
      } else {
        c.x += (dx / d) * c.speed * dt;
        c.z += (dz / d) * c.speed * dt;
        c.yaw = Math.atan2(dx, dz);
        c.y = world.getTerrainHeight(c.x, c.z);
      }
    }

    // Respawn robbed caravans after a delay
    if (activeCaravans < 2) {
      game.caravanRespawnTimer += dt;
      if (game.caravanRespawnTimer > 18) {
        game.caravanRespawnTimer = 0;
        const rIdx = Math.floor(Math.random() * world.caravanRoutes.length);
        const newC = ENT.createCaravan(world.caravanRoutes[rIdx], rIdx, world);
        game.caravans.push(newC);
        for (let g = 0; g < 2; g++) {
          game.npcs.push(ENT.createNPC({
            name: 'Охранник корована',
            faction: 'caravan',
            role: 'caravanGuard',
            x: newC.x + (g === 0 ? -3 : 3),
            z: newC.z + 2,
            hp: 55,
            dmg: 10,
            aiMode: 'caravanEscort',
            caravanId: newC.id,
            palette: ENT.PALETTES.caravanGuard
          }));
        }
        UI.notify('🐪 На торговый тракт вышел новый корован!', 'gold');
      }
    }

    // Update NPCs
    for (const n of game.npcs) {
      if (n.hitFlash > 0) n.hitFlash -= dt;
      if (n.attackAnim > 0) n.attackAnim = Math.max(0, n.attackAnim - dt * 3.5);
      if (n.atkCooldown > 0) n.atkCooldown -= dt;
      if (n.dead || n.role === 'merchant') continue;

      // Find nearest hostile target (player or another NPC)
      let target = null;
      let targetDist = 28;
      let targetIsPlayer = false;

      if (ENT.isHostile(n.faction, p.faction)) {
        const dp = dist2D(n.x, n.z, p.x, p.z);
        if (dp < targetDist) {
          targetDist = dp;
          target = p;
          targetIsPlayer = true;
        }
      }

      for (const other of game.npcs) {
        if (other === n || other.dead || other.role === 'merchant') continue;
        if (!ENT.isHostile(n.faction, other.faction)) continue;
        const d = dist2D(n.x, n.z, other.x, other.z);
        if (d < targetDist) {
          targetDist = d;
          target = other;
          targetIsPlayer = false;
        }
      }

      if (target) {
        const dx = target.x - n.x, dz = target.z - n.z;
        n.yaw = Math.atan2(dx, -dz);
        const attackRange = n.ranged ? 14 : 2.6;
        if (targetDist > attackRange) {
          const mx = (dx / targetDist) * n.speed * dt;
          const mz = (dz / targetDist) * n.speed * dt;
          const [nx, nz] = resolveCollisions(n.x + mx, n.z + mz, 0.55);
          n.x = nx; n.z = nz;
          n.animPhase += dt * 9;
        } else if (n.atkCooldown <= 0) {
          n.atkCooldown = n.ranged ? 1.55 : 1.05;
          n.attackAnim = 1.0;
          if (n.ranged) {
            const dy = (targetIsPlayer ? getPlayerEyeY() - 0.3 : target.y + 1.2) - (n.y + 1.4);
            const len3 = Math.hypot(dx, dy, dz) || 1;
            const pSpd = 32;
            game.projectiles.push({
              x: n.x, y: n.y + 1.4, z: n.z,
              vx: (dx / len3) * pSpd, vy: (dy / len3) * pSpd, vz: (dz / len3) * pSpd,
              fromPlayer: false,
              faction: n.faction,
              sourceName: n.name,
              dmg: n.dmg,
              life: 2.0,
              col: [0.95, 0.45, 0.35]
            });
          } else {
            if (targetIsPlayer) damagePlayer(n.dmg, n.name, true);
            else damageNPC(target, n.dmg, false);
          }
        }
      } else {
        // Non-combat movement: follow player (Villain troops), raid destination, caravan escort, or guard home
        let gx = n.homeX, gz = n.homeZ;
        if (n.aiMode === 'follow' && n.faction === p.faction) {
          gx = p.x + Math.cos(n.id * 1.7) * 4.5;
          gz = p.z + Math.sin(n.id * 1.7) * 4.5;
        } else if (n.aiMode === 'raid') {
          gx = n.targetX; gz = n.targetZ;
        } else if (n.aiMode === 'caravanEscort') {
          const c = game.caravans.find(x => x.id === n.caravanId && !x.robbed);
          if (c) {
            gx = c.x + (n.id % 2 === 0 ? -3.4 : 3.4);
            gz = c.z + 2.5;
          }
        }
        const dx = gx - n.x, dz = gz - n.z;
        const d = Math.hypot(dx, dz);
        if (d > 2.2) {
          n.yaw = Math.atan2(dx, -dz);
          const [nx, nz] = resolveCollisions(n.x + (dx / d) * n.speed * 0.85 * dt, n.z + (dz / d) * n.speed * 0.85 * dt, 0.55);
          n.x = nx; n.z = nz;
          n.animPhase += dt * 7;
        }
      }
      n.y = world.getTerrainHeight(n.x, n.z);
    }

    // Update Projectiles
    for (let i = game.projectiles.length - 1; i >= 0; i--) {
      const pr = game.projectiles[i];
      pr.life -= dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.z += pr.vz * dt;
      pr.vy -= 4.5 * dt;

      let remove = pr.life <= 0 || pr.y < world.getTerrainHeight(pr.x, pr.z);

      if (!remove && pr.fromPlayer) {
        for (const n of game.npcs) {
          if (n.dead || n.role === 'merchant') continue;
          if (dist2D(pr.x, pr.z, n.x, n.z) < 1.1 && Math.abs(pr.y - (n.y + 1.2)) < 1.3) {
            damageNPC(n, pr.dmg, true);
            window.AudioFX.hit();
            remove = true;
            break;
          }
        }
        if (!remove) {
          for (const c of game.caravans) {
            if (!c.robbed && dist2D(pr.x, pr.z, c.x, c.z) < 2.4) {
              damageCaravan(c, pr.dmg);
              window.AudioFX.hit();
              remove = true;
              break;
            }
          }
        }
      } else if (!remove && !pr.fromPlayer) {
        if (ENT.isHostile(pr.faction, p.faction) && dist2D(pr.x, pr.z, p.x, p.z) < 1.0 && Math.abs(pr.y - (p.y + 1.2)) < 1.2) {
          damagePlayer(pr.dmg, pr.sourceName || 'Стрелок', true);
          remove = true;
        } else {
          for (const n of game.npcs) {
            if (n.dead || n.role === 'merchant' || !ENT.isHostile(pr.faction, n.faction)) continue;
            if (dist2D(pr.x, pr.z, n.x, n.z) < 1.0) {
              damageNPC(n, pr.dmg, false);
              remove = true;
              break;
            }
          }
        }
      }

      if (remove) game.projectiles.splice(i, 1);
    }

    // Periodic Faction Events (raids & spies)
    game.eventTimer -= dt;
    if (game.eventTimer <= 0) {
      game.eventTimer = 26;
      spawnFactionEvent();
    }

    // Interaction check
    game.interactTarget = findInteractTarget();
    if (game.interactTarget) {
      interactPrompt.textContent = game.interactTarget.label;
      interactPrompt.classList.remove('hidden');
    } else {
      interactPrompt.classList.add('hidden');
    }

    UI.updateHUD(game);
  }

  function renderFirstPersonOverlay() {
    const w = fpCanvas.width = window.innerWidth;
    const h = fpCanvas.height = window.innerHeight;
    const ctx = fpCanvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    if (!game.running || !game.player) return;

    const p = game.player;
    const bob = Math.sin(game.stepDist * 2.5) * (p.body.leg === 'severed' ? 14 : 6);
    const swing = Math.sin(game.swingAnim * Math.PI);

    // Wheelchair armrests & wheel rims at bottom corners when rolling in a wheelchair!
    if (p.body.leg === 'wheelchair') {
      ctx.fillStyle = '#3b2b1d';
      ctx.fillRect(0, h - 76, 110, 76);
      ctx.fillRect(w - 110, h - 76, 110, 76);
      ctx.strokeStyle = '#9aa2ad';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(38, h - 10, 68, Math.PI, Math.PI * 1.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w - 38, h - 10, 68, Math.PI * 1.1, Math.PI * 2);
      ctx.stroke();
    }

    // Right hand + Weapon (changes if arm is severed or prosthetic!)
    ctx.save();
    ctx.translate(w * 0.74 - swing * 120, h * 0.86 + bob - swing * 75);
    ctx.rotate(-0.25 - swing * 0.75);

    if (p.body.arm === 'severed') {
      // Bandaged stump
      ctx.fillStyle = '#d8d0c0';
      ctx.fillRect(-26, -30, 52, 130);
      ctx.fillStyle = '#a81e1e';
      ctx.fillRect(-22, -30, 44, 24);
    } else {
      // Weapon blade
      ctx.fillStyle = p.faction === 'villain' ? '#a82a38' : '#cfd8e3';
      ctx.beginPath();
      ctx.moveTo(-10, -220);
      ctx.lineTo(14, -220);
      ctx.lineTo(18, -30);
      ctx.lineTo(-14, -30);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#222';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Crossguard
      ctx.fillStyle = '#d4a63c';
      ctx.fillRect(-38, -36, 76, 14);
      // Hilt
      ctx.fillStyle = '#4f331c';
      ctx.fillRect(-10, -22, 20, 54);

      // Hand or Iron Prosthetic Hook
      if (p.body.arm === 'prosthetic') {
        ctx.fillStyle = '#738294';
        ctx.fillRect(-22, 18, 44, 110);
        ctx.strokeStyle = '#bcd0e6';
        ctx.lineWidth = 3;
        ctx.strokeRect(-22, 18, 44, 110);
      } else {
        ctx.fillStyle = '#d9b18e';
        ctx.fillRect(-22, 16, 44, 44);
        ctx.fillStyle = p.faction === 'elf' ? '#245e2e' : (p.faction === 'guard' ? '#254a8a' : '#2e1d36');
        ctx.fillRect(-26, 54, 52, 95);
      }
    }
    ctx.restore();
  }

  function render3D() {
    const p = game.player;
    if (!p) {
      // Menu background scenic camera circling the world
      const t = performance.now() * 0.00018;
      const cx = Math.cos(t) * 55;
      const cz = Math.sin(t) * 55;
      renderer.beginFrame([cx, 28, cz], t + Math.PI * 0.5, -0.35, [0.55, 0.70, 0.82]);
      renderer.drawMesh(world.terrainMesh, 0, 0, 0);
      renderer.drawMesh(world.archMesh, 0, 0, 0);
      for (const h of world.elfHuts) renderer.drawMesh(renderer.meshes.elfHut, h.x, h.y, h.z, 0, h.rot, 0);
      for (const h of world.humanHouses) renderer.drawMesh(renderer.meshes.humanHouse, h.x, h.y, h.z, 0, h.rot, 0);
      for (const tr of world.trees) renderer.drawTreeBillboard(tr.x, tr.y, tr.z, 5.4 * tr.scale, 8.6 * tr.scale);
      return;
    }

    const zone = world.getZone(p.x, p.z);
    const crawlBob = p.body.leg === 'severed' ? Math.abs(Math.sin(game.stepDist * 2.5)) * 0.14 : 0;
    const eyePos = [p.x, getPlayerEyeY() + crawlBob, p.z];

    renderer.beginFrame(eyePos, p.yaw, p.pitch, zone.sky);

    // 1. Terrain & Architecture
    renderer.drawMesh(world.terrainMesh, 0, 0, 0);
    renderer.drawMesh(world.archMesh, 0, 0, 0);

    // 2. Wooden Elf Huts & Neutral Village Houses
    for (const h of world.elfHuts) {
      renderer.drawMesh(renderer.meshes.elfHut, h.x, h.y, h.z, 0, h.rot, 0);
    }
    for (const h of world.humanHouses) {
      renderer.drawMesh(renderer.meshes.humanHouse, h.x, h.y, h.z, 0, h.rot, 0);
    }

    // 3. Mountain Rocks
    for (const r of world.rocks) {
      renderer.drawMesh(renderer.meshes.rock, r.x, r.y, r.z, 0, r.rot, 0, r.sx, r.sy, r.sz);
    }

    // 4. Caravans
    for (const c of game.caravans) {
      if (c.robbed) continue;
      const tint = c.hitFlash > 0 ? [1.6, 0.6, 0.6] : [1, 1, 1];
      renderer.drawMesh(renderer.meshes.wagon, c.x, c.y, c.z, 0, c.yaw, 0, 1, 1, 1, tint);
    }

    // 5. 3D Enemies, Allies, Merchants & 3D Corpses!
    for (const n of game.npcs) {
      if (dist2D(p.x, p.z, n.x, n.z) > 140) continue;
      renderer.drawHumanoid(n);
    }

    // 6. Projectiles
    for (const pr of game.projectiles) {
      const yaw = Math.atan2(pr.vx, pr.vz);
      renderer.drawMesh(renderer.meshes.projectile, pr.x, pr.y, pr.z, 0, yaw, 0, 1, 1, 1, pr.col);
    }

    // 7. SIGNATURE ENGINE FEATURE: Trees are 2D pictures far away, and transform into 3D trees when you approach!
    let count3D = 0;
    let count2D = 0;
    const lodDist = world.TREE_LOD_DIST;

    for (const tr of world.trees) {
      const d = dist2D(p.x, p.z, tr.x, tr.z);
      if (d > 165) continue;
      if (d < lodDist) {
        count3D++;
        const tint = game.lodDebug ? [0.45, 1.35, 0.45] : [1, 1, 1];
        renderer.drawMesh(renderer.meshes.tree3D, tr.x, tr.y, tr.z, 0, tr.rot, 0, tr.scale, tr.scale, tr.scale, tint);
      } else {
        count2D++;
        const tint = game.lodDebug ? [0.45, 1.25, 1.45] : [1, 1, 1];
        renderer.drawTreeBillboard(tr.x, tr.y, tr.z, 5.4 * tr.scale, 8.6 * tr.scale, tint);
      }
    }
    game.lodStats.trees3D = count3D;
    game.lodStats.trees2D = count2D;

    // 8. First-person hands/weapon/wheelchair + Minimap
    renderFirstPersonOverlay();
    UI.drawMap(minimapCanvas, game, false);
    if (!document.getElementById('map-modal').classList.contains('hidden')) {
      UI.drawMap(fullmapCanvas, game, true);
    }
  }

  function saveGame(slotId = 'quick') {
    if (!game.player) return false;
    const payload = {
      savedAt: new Date().toLocaleTimeString('ru-RU'),
      player: game.player,
      currentOrderText: game.currentOrderText,
      commanderOrder: game.commanderOrder,
      villainCommand: game.villainCommand,
      npcs: game.npcs.map(n => ({
        id: n.id, name: n.name, faction: n.faction, role: n.role,
        x: n.x, y: n.y, z: n.z, yaw: n.yaw, hp: n.hp, maxHp: n.maxHp,
        dmg: n.dmg, speed: n.speed, ranged: n.ranged, scale: n.scale,
        homeX: n.homeX, homeZ: n.homeZ, targetX: n.targetX, targetZ: n.targetZ,
        aiMode: n.aiMode, caravanId: n.caravanId, dead: n.dead, looted: n.looted,
        lootGold: n.lootGold, palette: n.palette
      })),
      caravans: game.caravans
    };
    try {
      localStorage.setItem(UI.SAVE_PREFIX + slotId, JSON.stringify(payload));
      UI.notify(`Игра сохранена (${slotId === 'quick' ? 'Быстрое сохр.' : 'Слот ' + slotId})!`, 'good');
      return true;
    } catch (e) {
      UI.notify('Не удалось сохранить игру.', 'danger');
      return false;
    }
  }

  function loadGame(slotId = 'quick') {
    const raw = localStorage.getItem(UI.SAVE_PREFIX + slotId);
    if (!raw) {
      UI.notify('Сохранение не найдено.', 'danger');
      return false;
    }
    try {
      const d = JSON.parse(raw);
      game.player = d.player;
      game.currentOrderText = d.currentOrderText || '';
      game.commanderOrder = d.commanderOrder || null;
      game.villainCommand = d.villainCommand || 'follow';
      game.npcs = (d.npcs || []).map(n => ({ ...n, atkCooldown: 0, attackAnim: 0, animPhase: 0, hitFlash: 0 }));
      game.caravans = d.caravans || [];
      game.projectiles = [];
      game.running = true;
      document.getElementById('hud').classList.remove('hidden');
      UI.updateHUD(game);
      UI.notify(`Сохранение загружено (${slotId === 'quick' ? 'Быстрое сохр.' : 'Слот ' + slotId})!`, 'good');
      return true;
    } catch (e) {
      UI.notify('Ошибка чтения сохранения.', 'danger');
      return false;
    }
  }

  // Input handlers
  window.addEventListener('keydown', (e) => {
    game.keys[e.code] = true;

    if (e.code === 'F5') {
      e.preventDefault();
      if (game.player) saveGame('quick');
      return;
    }
    if (e.code === 'F9') {
      e.preventDefault();
      loadGame('quick');
      return;
    }
    if (e.code === 'Escape') {
      if (!document.getElementById('main-menu').classList.contains('hidden')) return;
      if (UI.anyModalOpen()) {
        UI.closeAllSubModals();
      } else if (game.running) {
        UI.showModal('pause-modal');
      }
      return;
    }

    if (!game.running || !game.player) return;

    if (e.code === 'KeyI' || e.code === 'Tab') {
      e.preventDefault();
      if (!document.getElementById('inv-modal').classList.contains('hidden')) {
        UI.hideModal('inv-modal');
      } else if (!UI.anyModalOpen()) {
        UI.renderInventory();
        UI.showModal('inv-modal');
      }
      return;
    }

    if (e.code === 'KeyM') {
      if (!document.getElementById('map-modal').classList.contains('hidden')) {
        UI.hideModal('map-modal');
      } else if (!UI.anyModalOpen()) {
        UI.showModal('map-modal');
        UI.drawMap(fullmapCanvas, game, true);
      }
      return;
    }

    if (e.code === 'KeyB') {
      if (!document.getElementById('shop-modal').classList.contains('hidden')) {
        UI.hideModal('shop-modal');
      } else if (!UI.anyModalOpen()) {
        UI.renderShop();
        UI.showModal('shop-modal');
      }
      return;
    }

    if (UI.anyModalOpen()) return;

    if (e.code === 'KeyE') handleInteract();
    if (e.code === 'KeyF') playerMeleeAttack();
    if (e.code === 'KeyR') playerRangedAttack();
    if (e.code === 'KeyH') useBandage();
    if (e.code === 'KeyQ') usePotion();
    if (e.code === 'KeyL') toggleLodDebug();

    // Villain troop commands (1-4)
    if (game.player.faction === 'villain') {
      if (e.code === 'Digit1') issueVillainCommand('palace');
      if (e.code === 'Digit2') issueVillainCommand('elves');
      if (e.code === 'Digit3') issueVillainCommand('caravan');
      if (e.code === 'Digit4') issueVillainCommand('follow');
    }
  });

  window.addEventListener('keyup', (e) => {
    game.keys[e.code] = false;
  });

  document.addEventListener('pointerlockchange', () => {
    game.pointerLocked = document.pointerLockElement === glCanvas;
  });

  window.addEventListener('mousemove', (e) => {
    if (!game.pointerLocked || !game.running || !game.player || UI.anyModalOpen()) return;
    game.player.yaw += e.movementX * 0.0024;
    game.player.pitch = clamp(game.player.pitch - e.movementY * 0.0022, -1.2, 1.2);
  });

  glCanvas.addEventListener('mousedown', (e) => {
    if (!game.running || UI.anyModalOpen()) return;
    if (!game.pointerLocked) {
      requestPointerLock();
      return;
    }
    if (e.button === 0) playerMeleeAttack();
    else if (e.button === 2) playerRangedAttack();
  });

  glCanvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // Expose public actions on game object for UI
  game.startNewGame = startNewGame;
  game.requestPointerLock = requestPointerLock;
  game.toggleLodDebug = toggleLodDebug;
  game.useBandage = useBandage;
  game.usePotion = usePotion;
  game.issueVillainCommand = issueVillainCommand;
  game.saveGame = saveGame;
  game.loadGame = loadGame;

  UI.init(game);

  function loop(now) {
    const dt = Math.min(0.05, (now - (game.lastTime || now)) / 1000);
    game.lastTime = now;
    update(dt);
    render3D();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  return game;
})();
