// UI Controller: HUD, Shop/Healer/Prosthetics, Inventory, Save/Load, Minimap & Full Map
window.GameUI = (() => {
  const SAVE_PREFIX = 'korovany_gemini4neon_slot_';

  const SHOP_CATALOG = {
    gear: [
      { id: 'wep_steel', name: 'Стальной меч', price: 65, desc: 'Надёжный клинок (+24 урона в ближнем бою).', type: 'weapon', dmg: 24, rangeDmg: 16 },
      { id: 'wep_elfbow', name: 'Эльфийский длинный лук', price: 85, desc: 'Дальнобойный и смертоносный (+20 ближний, +28 дальний).', type: 'weapon', dmg: 20, rangeDmg: 28 },
      { id: 'wep_axe', name: 'Секира Злого', price: 110, desc: 'Тяжёлая секира (+34 урона, высокий шанс отрубить врага!).', type: 'weapon', dmg: 34, rangeDmg: 20 },
      { id: 'arm_leather', name: 'Кожаная броня', price: 55, desc: 'Снижает входящий урон на 20% и шанс расчленения.', type: 'armor', defense: 0.20 },
      { id: 'arm_plate', name: 'Имперские латы', price: 130, desc: 'Тяжёлая защита: -42% урона и редкие травмы.', type: 'armor', defense: 0.42 },
      { id: 'item_bandage', name: 'Бинт (остановить кровь)', price: 18, desc: 'Останавливает смертельное кровотечение и лечит +15 HP.', type: 'consumable', key: 'bandages', amount: 1 },
      { id: 'item_potion', name: 'Эликсир лечения', price: 28, desc: 'Восстанавливает +45 здоровья.', type: 'consumable', key: 'potions', amount: 1 }
    ],
    healer: [
      { id: 'heal_bleed', name: 'Перевязка и прижигание раны', price: 25, desc: 'Мгновенно останавливает кровотечение, чтобы вы не умерли.', type: 'service' },
      { id: 'heal_full', name: 'Полное исцеление у лекаря', price: 45, desc: 'Полностью восстанавливает здоровье и снимает кровотечение.', type: 'service' }
    ],
    prosthetics: [
      { id: 'pros_eye', name: 'Протез глаза (хрустальный)', price: 75, desc: 'Возвращает полный обзор, убирает слепоту на пол-экрана!', type: 'prosthetic', part: 'eye' },
      { id: 'pros_arm', name: 'Протез руки (железный крюк)', price: 85, desc: 'Заменяет отрубленную руку — возвращает силу и скорость удара.', type: 'prosthetic', part: 'arm' },
      { id: 'pros_wheelchair', name: 'Инвалидная коляска', price: 50, desc: 'Если отрубили ногу: позволяет кататься быстрее ползания (но нельзя прыгать).', type: 'wheelchair' },
      { id: 'pros_leg', name: 'Протез ноги (механический)', price: 105, desc: 'Лучший выбор при потере ноги: снова можно ходить, бегать и прыгать!', type: 'prosthetic', part: 'leg' }
    ]
  };

  let activeShopTab = 'gear';
  let gameRef = null;

  function el(id) { return document.getElementById(id); }

  function notify(text, kind = '') {
    const feed = el('notifications');
    if (!feed) return;
    const div = document.createElement('div');
    div.className = 'notif ' + kind;
    div.textContent = text;
    feed.appendChild(div);
    while (feed.children.length > 5) feed.removeChild(feed.firstChild);
    setTimeout(() => {
      if (div.parentNode) div.parentNode.removeChild(div);
    }, 4500);
  }

  function showModal(id) {
    el(id).classList.remove('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
  }

  function hideModal(id) {
    el(id).classList.add('hidden');
  }

  function anyModalOpen() {
    const ids = ['main-menu', 'pause-modal', 'save-modal', 'shop-modal', 'inv-modal', 'map-modal', 'controls-modal', 'death-modal'];
    return ids.some(id => !el(id).classList.contains('hidden'));
  }

  function closeAllSubModals() {
    ['pause-modal', 'save-modal', 'shop-modal', 'inv-modal', 'map-modal', 'controls-modal'].forEach(hideModal);
  }

  function updateHUD(game) {
    const p = game.player;
    const zone = game.world.getZone(p.x, p.z);
    el('zone-name').textContent = zone.name;
    const fNames = { elf: 'Лесные эльфы', guard: 'Охрана дворца', villain: 'Злой (сам себе командир)' };
    el('faction-badge').textContent = fNames[p.faction] || p.faction;

    // HP & Stamina
    const hpPct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100));
    el('hp-bar').style.width = hpPct + '%';
    el('hp-text').textContent = `${Math.ceil(p.hp)}/${p.maxHp}`;

    const stPct = Math.max(0, Math.min(100, p.stamina));
    el('stam-bar').style.width = stPct + '%';
    el('stam-text').textContent = `${Math.round(p.stamina)}`;

    el('gold-text').textContent = p.gold;
    el('caravans-text').textContent = p.caravansRobbed;
    el('kills-text').textContent = p.kills;
    el('bandage-count').textContent = p.inv.bandages;
    el('potion-count').textContent = p.inv.potions;

    // Weapon info
    el('weapon-name').textContent = p.weapon.name;
    const armNote = p.body.arm === 'severed' ? ' (рука отрублена: -45% урона!)' : '';
    el('weapon-stats').textContent = `Урон: ${p.weapon.dmg} / Дальн.: ${p.weapon.rangeDmg}${armNote}`;

    // Body parts badges
    const eyeEl = el('part-eye');
    if (p.body.eye === 'ok') { eyeEl.textContent = '👁️ Глаза целы'; eyeEl.className = 'part-badge ok'; }
    else if (p.body.eye === 'gouged') { eyeEl.textContent = '👁️ Выколот глаз!'; eyeEl.className = 'part-badge injured'; }
    else { eyeEl.textContent = '👁️ Протез глаза'; eyeEl.className = 'part-badge prosthetic'; }

    const armEl = el('part-arm');
    if (p.body.arm === 'ok') { armEl.textContent = '💪 Рука цела'; armEl.className = 'part-badge ok'; }
    else if (p.body.arm === 'severed') { armEl.textContent = '💪 Отрублена рука!'; armEl.className = 'part-badge injured'; }
    else { armEl.textContent = '🦾 Протез руки'; armEl.className = 'part-badge prosthetic'; }

    const legEl = el('part-leg');
    if (p.body.leg === 'ok') { legEl.textContent = '🦵 Ноги целы'; legEl.className = 'part-badge ok'; }
    else if (p.body.leg === 'severed') { legEl.textContent = '🦵 Ползание (нет ноги!)'; legEl.className = 'part-badge injured'; }
    else if (p.body.leg === 'wheelchair') { legEl.textContent = '♿ На коляске'; legEl.className = 'part-badge wheelchair'; }
    else { legEl.textContent = '🦿 Протез ноги'; legEl.className = 'part-badge prosthetic'; }

    const bleedEl = el('part-bleed');
    const bloodOv = el('blood-overlay');
    if (p.bleeding) {
      bleedEl.className = 'part-badge injured';
      bloodOv.classList.add('bleeding');
    } else {
      bleedEl.className = 'part-badge hidden';
      bloodOv.classList.remove('bleeding');
    }

    // Half-screen blind overlay when eye is gouged out
    const blindOv = el('blind-overlay');
    if (p.body.eye === 'gouged') {
      blindOv.classList.remove('hidden');
      blindOv.classList.toggle('right-eye', p.body.blindSide === 'right');
    } else {
      blindOv.classList.add('hidden');
    }

    // Order banner & Villain command bar
    const orderBanner = el('order-banner');
    if (game.currentOrderText) {
      orderBanner.classList.remove('hidden');
      el('order-label').textContent = p.faction === 'guard' ? 'Приказ командира:' : (p.faction === 'villain' ? 'Ваш приказ войску:' : 'Событие:');
      el('order-text').textContent = game.currentOrderText;
    } else {
      orderBanner.classList.add('hidden');
    }

    el('command-bar').classList.toggle('hidden', p.faction !== 'villain');

    // Tree LOD counters
    el('lod-3d-count').textContent = game.lodStats.trees3D;
    el('lod-2d-count').textContent = game.lodStats.trees2D;
  }

  function renderShop() {
    if (!gameRef) return;
    const p = gameRef.player;
    el('shop-gold-val').textContent = p.gold;
    const list = SHOP_CATALOG[activeShopTab] || [];
    const container = el('shop-content');
    container.innerHTML = '';

    for (const item of list) {
      const card = document.createElement('div');
      card.className = 'shop-item';
      const canAfford = p.gold >= item.price;

      card.innerHTML = `
        <div class="shop-item-head">
          <span>${item.name}</span>
          <span>💰 ${item.price}</span>
        </div>
        <div class="shop-item-desc">${item.desc}</div>
        <button class="btn primary small" ${canAfford ? '' : 'disabled'}>Купить</button>
      `;

      card.querySelector('button').addEventListener('click', () => {
        if (p.gold < item.price) return;
        let bought = false;

        if (item.type === 'weapon') {
          p.weapon = { name: item.name, dmg: item.dmg, rangeDmg: item.rangeDmg };
          bought = true;
          notify(`Куплено оружие: ${item.name}!`, 'gold');
        } else if (item.type === 'armor') {
          p.armor = { name: item.name, defense: item.defense };
          bought = true;
          notify(`Надета броня: ${item.name}!`, 'gold');
        } else if (item.type === 'consumable') {
          p.inv[item.key] += item.amount;
          bought = true;
          notify(`Куплено: ${item.name}`, 'good');
        } else if (item.type === 'service') {
          if (item.id === 'heal_bleed') {
            p.bleeding = false;
            p.hp = Math.min(p.maxHp, p.hp + 20);
            bought = true;
            notify('Лекарь остановил кровотечение!', 'good');
          } else {
            p.bleeding = false;
            p.hp = p.maxHp;
            bought = true;
            notify('Лекарь полностью исцелил ваши раны!', 'good');
          }
          window.AudioFX.heal();
        } else if (item.type === 'prosthetic') {
          if (p.body[item.part] === 'gouged' || p.body[item.part] === 'severed' || p.body[item.part] === 'wheelchair') {
            p.body[item.part] = 'prosthetic';
            if (item.part === 'arm' || item.part === 'leg') p.bleeding = false;
            notify(`Установлен ${item.name}!`, 'good');
          } else {
            p.inv.prosthetics[item.part] = (p.inv.prosthetics[item.part] || 0) + 1;
            notify(`${item.name} положен в сумку про запас.`, 'gold');
          }
          bought = true;
        } else if (item.type === 'wheelchair') {
          if (p.body.leg === 'severed') {
            p.body.leg = 'wheelchair';
            notify('Вы пересели в инвалидную коляску! Теперь можно кататься.', 'good');
          } else {
            p.inv.wheelchair = true;
            notify('Инвалидная коляска добавлена в инвентарь.', 'gold');
          }
          bought = true;
        }

        if (bought) {
          p.gold -= item.price;
          window.AudioFX.coin();
          renderShop();
          updateHUD(gameRef);
        }
      });

      container.appendChild(card);
    }
  }

  function renderInventory() {
    if (!gameRef) return;
    const p = gameRef.player;
    const bodyBox = el('inv-body-details');
    bodyBox.innerHTML = '';

    const parts = [
      {
        label: 'Глаз',
        state: p.body.eye === 'ok' ? 'Здоров' : (p.body.eye === 'gouged' ? 'Выколот (пол-экрана темно!)' : 'Хрустальный протез'),
        canFix: p.body.eye === 'gouged' && p.inv.prosthetics.eye > 0,
        fixLabel: 'Поставить протез глаза',
        onFix: () => { p.inv.prosthetics.eye--; p.body.eye = 'prosthetic'; notify('Протез глаза установлен! Зрение вернулось.', 'good'); }
      },
      {
        label: 'Рука',
        state: p.body.arm === 'ok' ? 'Цела' : (p.body.arm === 'severed' ? 'Отрублена (-45% урона)' : 'Железный протез'),
        canFix: p.body.arm === 'severed' && p.inv.prosthetics.arm > 0,
        fixLabel: 'Поставить протез руки',
        onFix: () => { p.inv.prosthetics.arm--; p.body.arm = 'prosthetic'; p.bleeding = false; notify('Протез руки установлен!', 'good'); }
      },
      {
        label: 'Нога',
        state: p.body.leg === 'ok' ? 'Целы' : (p.body.leg === 'severed' ? 'Отрублена (ползаете!)' : (p.body.leg === 'wheelchair' ? 'В инвалидной коляске' : 'Механический протез')),
        canFix: (p.body.leg === 'severed' || p.body.leg === 'wheelchair') && p.inv.prosthetics.leg > 0,
        fixLabel: 'Поставить протез ноги',
        onFix: () => { p.inv.prosthetics.leg--; p.body.leg = 'prosthetic'; p.bleeding = false; notify('Протез ноги установлен! Можно бегать и прыгать!', 'good'); }
      },
      {
        label: 'Кровотечение',
        state: p.bleeding ? 'ОПАСНО! Теряете кровь!' : 'Нет',
        canFix: p.bleeding && p.inv.bandages > 0,
        fixLabel: 'Перевязать бинтом',
        onFix: () => { gameRef.useBandage(); }
      }
    ];

    for (const part of parts) {
      const row = document.createElement('div');
      row.className = 'body-card';
      row.innerHTML = `<div><b>${part.label}:</b> ${part.state}</div>`;
      if (part.canFix) {
        const btn = document.createElement('button');
        btn.className = 'btn primary small';
        btn.textContent = part.fixLabel;
        btn.onclick = () => { part.onFix(); renderInventory(); updateHUD(gameRef); };
        row.appendChild(btn);
      }
      bodyBox.appendChild(row);
    }

    // Wheelchair quick equip if severed leg and own wheelchair
    if (p.body.leg === 'severed' && p.inv.wheelchair) {
      const row = document.createElement('div');
      row.className = 'body-card';
      row.innerHTML = `<div><b>Коляска:</b> В наличии</div>`;
      const btn = document.createElement('button');
      btn.className = 'btn secondary small';
      btn.textContent = 'Сесть в коляску';
      btn.onclick = () => { p.body.leg = 'wheelchair'; notify('Вы пересели в коляску!', 'good'); renderInventory(); updateHUD(gameRef); };
      row.appendChild(btn);
      bodyBox.appendChild(row);
    }

    // Items list
    const itemsBox = el('inv-items-list');
    itemsBox.innerHTML = `
      <div class="inv-item-row"><span>⚔️ Оружие: <b>${p.weapon.name}</b> (${p.weapon.dmg}/${p.weapon.rangeDmg})</span></div>
      <div class="inv-item-row"><span>🛡️ Броня: <b>${p.armor.name}</b> (-${Math.round(p.armor.defense * 100)}%)</span></div>
      <div class="inv-item-row">
        <span>🩹 Бинты: <b>${p.inv.bandages}</b></span>
        <button class="btn secondary small" id="inv-use-bandage" ${p.inv.bandages > 0 ? '' : 'disabled'}>Использовать</button>
      </div>
      <div class="inv-item-row">
        <span>🧪 Зелья лечения: <b>${p.inv.potions}</b></span>
        <button class="btn secondary small" id="inv-use-potion" ${p.inv.potions > 0 ? '' : 'disabled'}>Выпить</button>
      </div>
      <div class="inv-item-row"><span>👁️ Запасные протезы глаза: <b>${p.inv.prosthetics.eye}</b></span></div>
      <div class="inv-item-row"><span>🦾 Запасные протезы руки: <b>${p.inv.prosthetics.arm}</b></span></div>
      <div class="inv-item-row"><span>🦿 Запасные протезы ноги: <b>${p.inv.prosthetics.leg}</b></span></div>
      <div class="inv-item-row"><span>♿ Инвалидная коляска: <b>${p.inv.wheelchair || p.body.leg === 'wheelchair' ? 'Есть' : 'Нет'}</b></span></div>
    `;

    itemsBox.querySelector('#inv-use-bandage').onclick = () => { gameRef.useBandage(); renderInventory(); };
    itemsBox.querySelector('#inv-use-potion').onclick = () => { gameRef.usePotion(); renderInventory(); };
  }

  function renderSaveSlots(canSave = true) {
    const list = el('save-slots-list');
    list.innerHTML = '';
    const slotIds = ['quick', '1', '2', '3'];
    const labels = { quick: 'Быстрое сохранение (F5/F9)', '1': 'Слот 1', '2': 'Слот 2', '3': 'Слот 3' };

    for (const sid of slotIds) {
      const raw = localStorage.getItem(SAVE_PREFIX + sid);
      let meta = 'Пусто';
      if (raw) {
        try {
          const d = JSON.parse(raw);
          const fNames = { elf: 'Эльфы', guard: 'Охрана', villain: 'Злой' };
          meta = `${fNames[d.player.faction] || d.player.faction} | HP ${Math.ceil(d.player.hp)} | 💰${d.player.gold} | ${d.savedAt || ''}`;
        } catch {
          meta = 'Повреждено';
        }
      }
      const row = document.createElement('div');
      row.className = 'slot-row';
      row.innerHTML = `
        <div class="slot-info"><b>${labels[sid]}</b><br>${meta}</div>
        <div class="slot-btns">
          ${canSave ? `<button class="btn primary small save-btn">Сохранить</button>` : ''}
          <button class="btn secondary small load-btn" ${raw ? '' : 'disabled'}>Загрузить</button>
        </div>
      `;
      if (canSave) {
        row.querySelector('.save-btn').onclick = () => {
          gameRef.saveGame(sid);
          renderSaveSlots(canSave);
        };
      }
      row.querySelector('.load-btn').onclick = () => {
        if (gameRef.loadGame(sid)) {
          hideModal('save-modal');
          hideModal('pause-modal');
          hideModal('main-menu');
          hideModal('death-modal');
        }
      };
      list.appendChild(row);
    }
  }

  function drawMap(canvas, game, isFull = false) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    const S = game.world.HALF_SIZE * 2;
    const toX = (wx) => ((wx + game.world.HALF_SIZE) / S) * w;
    const toY = (wz) => ((wz + game.world.HALF_SIZE) / S) * h;

    // 4 zone quadrants
    const hw = w / 2, hh = h / 2;
    ctx.fillStyle = '#1f4a24'; ctx.fillRect(0, 0, hw, hh);        // NW: Elf Forest
    ctx.fillStyle = '#3a2d38'; ctx.fillRect(hw, 0, hw, hh);       // NE: Villain Mountain Fort
    ctx.fillStyle = '#486b3a'; ctx.fillRect(0, hh, hw, hh);       // SW: Neutral Human Zone
    ctx.fillStyle = '#4c6684'; ctx.fillRect(hw, hh, hw, hh);      // SE: Emperor's Palace

    // Zone borders
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(hw, 0); ctx.lineTo(hw, h);
    ctx.moveTo(0, hh); ctx.lineTo(w, hh);
    ctx.stroke();

    // Trade roads
    ctx.strokeStyle = 'rgba(205, 175, 115, 0.55)';
    ctx.lineWidth = isFull ? 5 : 2;
    ctx.beginPath();
    ctx.moveTo(toX(-90), toY(55)); ctx.lineTo(toX(66), toY(55));
    ctx.moveTo(toX(10), toY(-65)); ctx.lineTo(toX(10), toY(55));
    ctx.moveTo(toX(-65), toY(-10)); ctx.lineTo(toX(65), toY(-10));
    ctx.moveTo(toX(-65), toY(-55)); ctx.lineTo(toX(-65), toY(55));
    ctx.stroke();

    // Palace & Fort boxes
    ctx.strokeStyle = '#f2d06b';
    ctx.lineWidth = isFull ? 3 : 1.5;
    ctx.strokeRect(toX(40), toY(40), toX(92) - toX(40), toY(92) - toY(40));

    ctx.strokeStyle = '#d94848';
    ctx.strokeRect(toX(44), toY(-86), toX(86) - toX(44), toY(-44) - toY(-86));

    // Zone Labels on full map
    if (isFull) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText('3. Зона эльфов (Лес)', 12, 22);
      ctx.fillText('4. Зона Злого (Горы, форт)', hw + 12, 22);
      ctx.fillText('1. Зона людей (Нейтрал)', 12, hh + 22);
      ctx.fillText('2. Зона Императора (Дворец)', hw + 12, hh + 22);
    }

    // NPCs
    for (const n of game.npcs) {
      if (n.dead) continue;
      ctx.fillStyle = n.faction === 'elf' ? '#49d164'
        : n.faction === 'guard' ? '#4a9bf5'
        : n.faction === 'villain' ? '#e04848'
        : n.faction === 'caravan' ? '#e8c454'
        : '#d6a4ff';
      const r = isFull ? 4 : 2.3;
      ctx.beginPath();
      ctx.arc(toX(n.x), toY(n.z), r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Caravans
    for (const c of game.caravans) {
      if (c.robbed) continue;
      ctx.fillStyle = '#ffe14d';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 1;
      const r = isFull ? 6 : 3.6;
      ctx.beginPath();
      ctx.arc(toX(c.x), toY(c.z), r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Player arrow
    const px = toX(game.player.x);
    const py = toY(game.player.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(game.player.yaw);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1.5;
    const ps = isFull ? 8 : 5;
    ctx.beginPath();
    ctx.moveTo(0, -ps);
    ctx.lineTo(ps * 0.7, ps * 0.7);
    ctx.lineTo(-ps * 0.7, ps * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function init(game) {
    gameRef = game;

    // Faction start buttons
    document.querySelectorAll('.start-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const faction = btn.dataset.faction;
        hideModal('main-menu');
        el('hud').classList.remove('hidden');
        game.startNewGame(faction);
      });
    });

    el('btn-load-main').addEventListener('click', () => {
      renderSaveSlots(false);
      showModal('save-modal');
    });

    el('btn-controls-main').addEventListener('click', () => showModal('controls-modal'));
    el('btn-open-controls').addEventListener('click', () => showModal('controls-modal'));

    el('btn-resume').addEventListener('click', () => {
      hideModal('pause-modal');
      game.requestPointerLock();
    });

    el('btn-open-save').addEventListener('click', () => {
      renderSaveSlots(true);
      showModal('save-modal');
    });

    el('btn-toggle-lod').addEventListener('click', () => {
      game.toggleLodDebug();
      hideModal('pause-modal');
    });

    el('btn-back-menu').addEventListener('click', () => {
      closeAllSubModals();
      hideModal('death-modal');
      el('hud').classList.add('hidden');
      showModal('main-menu');
      game.running = false;
    });

    el('btn-death-load').addEventListener('click', () => {
      if (!game.loadGame('quick')) {
        renderSaveSlots(false);
        showModal('save-modal');
      } else {
        hideModal('death-modal');
      }
    });

    el('btn-death-respawn').addEventListener('click', () => {
      hideModal('death-modal');
      game.startNewGame(game.player.faction);
    });

    el('btn-death-menu').addEventListener('click', () => {
      hideModal('death-modal');
      el('hud').classList.add('hidden');
      showModal('main-menu');
      game.running = false;
    });

    // Close buttons
    document.querySelectorAll('.close-modal').forEach(btn => {
      btn.addEventListener('click', () => hideModal(btn.dataset.close));
    });

    // Shop tabs
    document.querySelectorAll('.tab-btn').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        activeShopTab = tab.dataset.tab;
        renderShop();
      });
    });

    // Villain command buttons
    document.querySelectorAll('.cmd-btn').forEach(btn => {
      btn.addEventListener('click', () => game.issueVillainCommand(btn.dataset.cmd));
    });
  }

  return {
    SAVE_PREFIX,
    init,
    notify,
    showModal,
    hideModal,
    anyModalOpen,
    closeAllSubModals,
    updateHUD,
    renderShop,
    renderInventory,
    renderSaveSlots,
    drawMap
  };
})();
