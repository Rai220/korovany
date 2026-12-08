// Entities: NPCs, Enemies, Allies, Spies, Partisans, Commander, Merchants, Caravans, Projectiles, 3D Corpses
window.Entities = (() => {
  const { dist2D, randRange } = window.Math3D;

  const PALETTES = {
    elf: {
      body: [0.18, 0.52, 0.24],
      legs: [0.34, 0.24, 0.14],
      skin: [0.92, 0.80, 0.68],
      hat:  [0.14, 0.42, 0.18],
      weapon: [0.58, 0.38, 0.18]
    },
    guard: {
      body: [0.22, 0.40, 0.78],
      legs: [0.32, 0.34, 0.42],
      skin: [0.90, 0.76, 0.64],
      hat:  [0.78, 0.78, 0.82],
      weapon: [0.80, 0.82, 0.88]
    },
    commander: {
      body: [0.82, 0.66, 0.20],
      legs: [0.22, 0.34, 0.68],
      skin: [0.90, 0.76, 0.64],
      hat:  [0.92, 0.76, 0.24],
      weapon: [0.90, 0.85, 0.55]
    },
    villain: {
      body: [0.22, 0.14, 0.24],
      legs: [0.15, 0.13, 0.16],
      skin: [0.74, 0.68, 0.66],
      hat:  [0.64, 0.12, 0.16],
      weapon: [0.55, 0.18, 0.18]
    },
    merchant: {
      body: [0.64, 0.38, 0.22],
      legs: [0.36, 0.26, 0.18],
      skin: [0.92, 0.78, 0.66],
      hat:  [0.74, 0.54, 0.20],
      weapon: null
    },
    caravanGuard: {
      body: [0.68, 0.56, 0.28],
      legs: [0.36, 0.30, 0.22],
      skin: [0.90, 0.76, 0.64],
      hat:  [0.58, 0.56, 0.52],
      weapon: [0.76, 0.78, 0.82]
    }
  };

  let nextId = 1;

  function createNPC(opts) {
    return {
      id: nextId++,
      name: opts.name || 'Воин',
      faction: opts.faction, // 'elf' | 'guard' | 'villain' | 'neutral' | 'caravan'
      role: opts.role || 'fighter', // 'fighter' | 'spy' | 'merchant' | 'commander' | 'caravanGuard'
      x: opts.x,
      y: opts.y || 0,
      z: opts.z,
      yaw: opts.yaw || 0,
      hp: opts.hp || 60,
      maxHp: opts.hp || 60,
      dmg: opts.dmg || 10,
      speed: opts.speed || 5.2,
      ranged: !!opts.ranged,
      palette: opts.palette || PALETTES[opts.faction] || PALETTES.neutral,
      scale: opts.scale || 1.0,
      homeX: opts.x,
      homeZ: opts.z,
      targetX: opts.targetX ?? opts.x,
      targetZ: opts.targetZ ?? opts.z,
      aiMode: opts.aiMode || 'guard', // 'guard' | 'raid' | 'follow' | 'caravanEscort'
      caravanId: opts.caravanId || null,
      atkCooldown: 0,
      attackAnim: 0,
      animPhase: Math.random() * 6.28,
      hitFlash: 0,
      dead: false,
      looted: false,
      lootGold: opts.lootGold ?? Math.floor(randRange(12, 32))
    };
  }

  function createCaravan(route, routeIdx, world) {
    const start = route[0];
    const id = nextId++;
    return {
      id,
      name: 'Торговый корован',
      x: start.x,
      y: world.getTerrainHeight(start.x, start.z),
      z: start.z,
      yaw: 0,
      routeIdx,
      wpIndex: 1,
      speed: 4.0,
      hp: 90,
      maxHp: 90,
      robbed: false,
      goldLoot: Math.floor(randRange(65, 130)),
      hitFlash: 0
    };
  }

  function isHostile(factionA, factionB) {
    if (factionA === factionB) return false;
    if (factionA === 'neutral' || factionB === 'neutral') return false;
    if (factionA === 'caravan' || factionB === 'caravan') {
      // Elves and Villain rob caravans; Guards protect caravans unless player attacks them
      return factionA === 'elf' || factionB === 'elf' || factionA === 'villain' || factionB === 'villain';
    }
    // Elf, Guard, Villain are all hostile to each other!
    return true;
  }

  function spawnInitialEntities(world, playerFaction) {
    const npcs = [];
    const caravans = [];

    // 1. Neutral Zone Merchants / Healer / Prosthetics Tinkerer
    npcs.push(createNPC({
      name: 'Торговец и Лекарь (Нейтрал)',
      faction: 'neutral',
      role: 'merchant',
      x: -64, z: 54,
      hp: 999,
      palette: PALETTES.merchant
    }));
    npcs.push(createNPC({
      name: 'Мастер протезов и колясок',
      faction: 'neutral',
      role: 'merchant',
      x: -56, z: 56,
      hp: 999,
      palette: PALETTES.merchant
    }));

    // 2. Emperor's Palace Commander + Merchant + Palace Guards
    npcs.push(createNPC({
      name: 'Командир охраны дворца',
      faction: 'guard',
      role: 'commander',
      x: 60, z: 66,
      hp: 260,
      dmg: 16,
      scale: 1.12,
      palette: PALETTES.commander
    }));
    npcs.push(createNPC({
      name: 'Интендант дворца (Торг/Лекарь)',
      faction: 'neutral',
      role: 'merchant',
      x: 52, z: 54,
      hp: 999,
      palette: PALETTES.merchant
    }));
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      npcs.push(createNPC({
        name: 'Солдат дворца',
        faction: 'guard',
        role: 'fighter',
        x: 56 + Math.cos(angle) * 14,
        z: 66 + Math.sin(angle) * 14,
        hp: 70,
        dmg: 12,
        speed: 5.0,
        palette: PALETTES.guard
      }));
    }

    // 3. Wood Elf Forest Defenders + Elf Merchant/Healer
    npcs.push(createNPC({
      name: 'Эльфийский знахарь и мастер',
      faction: 'neutral',
      role: 'merchant',
      x: -64, z: -64,
      hp: 999,
      palette: PALETTES.elf
    }));
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      npcs.push(createNPC({
        name: i % 2 === 0 ? 'Лесной эльф-лучник' : 'Эльф-партизан',
        faction: 'elf',
        role: 'fighter',
        x: -66 + Math.cos(angle) * 16,
        z: -66 + Math.sin(angle) * 16,
        hp: 58,
        dmg: 11,
        speed: 5.9,
        ranged: i % 2 === 0,
        palette: PALETTES.elf
      }));
    }

    // 4. Villain's Mountain Fort Garrison + Dark Tinkerer
    npcs.push(createNPC({
      name: 'Тёмный лекарь и кузнец протезов',
      faction: 'neutral',
      role: 'merchant',
      x: 60, z: -56,
      hp: 999,
      palette: PALETTES.merchant
    }));
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      npcs.push(createNPC({
        name: 'Воин Злого',
        faction: 'villain',
        role: 'fighter',
        x: 65 + Math.cos(angle) * 12,
        z: -60 + Math.sin(angle) * 12,
        hp: 75,
        dmg: 13,
        speed: 5.2,
        aiMode: playerFaction === 'villain' ? 'follow' : 'guard',
        palette: PALETTES.villain
      }));
    }

    // 5. Spawn 2 initial Caravans with escorts!
    for (let r = 0; r < 2; r++) {
      const route = world.caravanRoutes[r];
      const c = createCaravan(route, r, world);
      caravans.push(c);
      for (let g = 0; g < 2; g++) {
        npcs.push(createNPC({
          name: 'Охранник корована',
          faction: 'caravan',
          role: 'caravanGuard',
          x: c.x + (g === 0 ? -3.2 : 3.2),
          z: c.z + 2,
          hp: 55,
          dmg: 10,
          speed: 5.1,
          aiMode: 'caravanEscort',
          caravanId: c.id,
          palette: PALETTES.caravanGuard
        }));
      }
    }

    // Update initial Y heights
    for (const n of npcs) {
      n.y = world.getTerrainHeight(n.x, n.z);
    }

    return { npcs, caravans };
  }

  return {
    PALETTES,
    createNPC,
    createCaravan,
    isHostile,
    spawnInitialEntities
  };
})();
