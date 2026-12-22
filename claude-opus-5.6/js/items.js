// Предметы, оружие, броня, протезы и товары.
import { pick, chance, randInt } from './core.js';
const I = {};
const def = (id, o) => { I[id] = { id, ...o }; };
// оружие ближнего боя: d — урон, r — досягаемость, s — длительность замаха, sv — шанс отсечения
def('dagger', { t: 'melee', n: 'Кинжал', mesh: 'dagger', d: 11, r: 1.5, s: .5, sv: .25, st: 8, p: 25, i: '🗡️' });
def('sword', { t: 'melee', n: 'Железный меч', mesh: 'sword', d: 19, r: 2.0, s: .72, sv: .5, st: 12, p: 90, i: '⚔️' });
def('elfsword', { t: 'melee', n: 'Эльфийский клинок', mesh: 'elfsword', d: 22, r: 2.05, s: .58, sv: .6, st: 10, p: 260, i: '⚔️' });
def('axe', { t: 'melee', n: 'Боевой топор', mesh: 'axe', d: 27, r: 1.9, s: .92, sv: .8, st: 17, p: 180, i: '🪓' });
def('mace', { t: 'melee', n: 'Булава', mesh: 'mace', d: 25, r: 1.8, s: .85, sv: 0, st: 16, p: 150, blunt: 1, i: '🔨' });
def('spear', { t: 'melee', n: 'Копьё', mesh: 'spear', d: 21, r: 2.75, s: .8, sv: .2, st: 13, p: 130, thrust: 1, i: '🔱' });
def('royal', { t: 'melee', n: 'Дворцовый меч', mesh: 'royal', d: 30, r: 2.1, s: .68, sv: .65, st: 12, p: 620, i: '⚔️' });
def('black', { t: 'melee', n: 'Чёрный двуручник', mesh: 'black', d: 38, r: 2.3, s: .95, sv: .9, st: 19, p: 700, i: '⚔️' });
def('hammer', { t: 'melee', n: 'Молот', mesh: 'hammer', d: 12, r: 1.4, s: .7, sv: 0, st: 10, p: 20, blunt: 1, i: '🔨' });
def('bow', { t: 'bow', n: 'Охотничий лук', mesh: 'bow', d: 24, dr: .95, p: 80, i: '🏹' });
def('elfbow', { t: 'bow', n: 'Эльфийский лук', mesh: 'elfbow', d: 34, dr: .75, p: 340, i: '🏹' });
def('shield', { t: 'shield', n: 'Щит охраны', mesh: 'shield', b: .92, p: 110, i: '🛡️' });
def('eshield', { t: 'shield', n: 'Лиственный щит', mesh: 'eshield', b: .9, p: 120, i: '🛡️' });
def('vshield', { t: 'shield', n: 'Шипастый щит', mesh: 'vshield', b: .94, p: 160, i: '🛡️' });
def('leather', { t: 'armor', n: 'Кожаный доспех', a: .16, p: 100, i: '🦺' });
def('chain', { t: 'armor', n: 'Кольчуга', a: .3, p: 320, i: '🦺' });
def('plate', { t: 'armor', n: 'Латы', a: .45, p: 850, slow: .06, i: '🦺' });
def('elfmail', { t: 'armor', n: 'Эльфийская кольчуга', a: .38, p: 900, i: '🦺' });
def('helm', { t: 'helm', n: 'Шлем с наносником', a: .4, p: 140, desc: 'Бережёт голову и глаза', i: '🪖' });
def('arrow', { t: 'ammo', n: 'Стрелы', p: 2, i: '➶' });
def('bandage', { t: 'use', n: 'Бинт', p: 12, desc: 'Останавливает кровь. Без него отрубленная рука — это смерть', i: '🩹' });
def('potion', { t: 'use', n: 'Зелье лечения', p: 35, desc: 'Восстанавливает 60 здоровья', i: '🧪' });
def('bread', { t: 'use', n: 'Хлеб', p: 4, desc: 'Немного здоровья и сил', i: '🍞' });
def('ale', { t: 'use', n: 'Квас «Джва года»', p: 6, desc: 'Выдержан два года. Восстанавливает силы', i: '🍺' });
// протезы и коляска
def('hook', { t: 'pro', for: 'arm', n: 'Протез-крюк', p: 160, q: .8, desc: 'Рука: можно держать оружие, удар слабее на 20%', i: '🪝' });
def('mecharm', { t: 'pro', for: 'arm', n: 'Механическая рука', p: 640, q: 1.15, desc: 'Рука: сильнее живой на 15%', i: '🦾' });
def('pegleg', { t: 'pro', for: 'leg', n: 'Деревянная нога', p: 140, q: .8, desc: 'Нога: ходить можно, но медленнее', i: '🦵' });
def('mechleg', { t: 'pro', for: 'leg', n: 'Механическая нога', p: 600, q: 1.1, desc: 'Нога: быстрее живой, прыжок выше', i: '🦿' });
def('glasseye', { t: 'pro', for: 'eye', n: 'Гномий глаз', p: 420, q: 1, desc: 'Глаз: возвращает вторую половину экрана', i: '👁️' });
def('chair', { t: 'chair', n: 'Коляска', p: 90, desc: 'Без ноги можно кататься, а не ползать. По дороге быстрее', i: '🦽' });
// товары
for (const [id, n, p, i] of [['silk', 'Шёлк', 48, '🧵'], ['spice', 'Пряности', 40, '🌶️'], ['wine', 'Вино', 26, '🍷'], ['iron', 'Слиток железа', 22, '🔩'], ['fur', 'Меха', 34, '🧥'], ['gem', 'Самоцвет', 120, '💎'], ['grain', 'Мешок зерна', 9, '🌾'], ['relic', 'Древняя реликвия', 210, '🏺'], ['ear', 'Вражеский трофей', 8, '🎖️']]) def(id, { t: 'good', n, p, i });
def('letter', { t: 'quest', n: 'Запечатанное письмо', p: 0, i: '✉️' });
export const ITEMS = I;

/** Доля цены товара по местам: где-то он в дефиците. */
export const DEMAND = { village: { grain: .7, silk: 1, wine: 1.1, fur: 1.2, iron: 1, spice: .9 }, palace: { silk: 1.5, spice: 1.4, wine: 1.4, gem: 1.3, grain: 1.2, relic: 1.2 }, elf: { silk: 1.1, iron: 1.6, wine: 1.5, gem: 1.1, spice: 1.3, fur: .6, relic: 1.5 }, fort: { iron: 1.5, fur: 1.5, wine: 1.6, grain: 1.7, gem: 1.2 }, tavern: { wine: 1.3, grain: 1.3, spice: 1.2 } };
export const SHOPS = {
  trader: ['silk', 'spice', 'wine', 'fur', 'grain', 'iron', 'bread', 'bandage', 'arrow', 'chair'], armorer: ['dagger', 'sword', 'axe', 'mace', 'spear', 'bow', 'arrow', 'shield', 'leather', 'chain', 'helm'], smith: ['sword', 'axe', 'mace', 'plate', 'chain', 'helm', 'hook', 'mecharm', 'mechleg', 'iron'],
  alchemist: ['potion', 'bandage', 'spice', 'glasseye'], healer: ['bandage', 'potion', 'hook', 'pegleg', 'mecharm', 'mechleg', 'glasseye', 'chair'], innkeeper: ['bread', 'ale', 'wine', 'bandage'],
  q_elf: ['elfsword', 'elfbow', 'eshield', 'arrow', 'leather', 'elfmail', 'spear', 'bandage', 'potion'], q_palace: ['sword', 'royal', 'spear', 'bow', 'arrow', 'shield', 'chain', 'plate', 'helm', 'bandage', 'potion'], q_fort: ['axe', 'mace', 'black', 'vshield', 'bow', 'arrow', 'chain', 'plate', 'helm', 'bandage', 'potion'],
};
export function caravanLoot(rich = 1) { const o = {}; const n = 4 + randInt(0, 3); for (let i = 0; i < n; i++) { const k = pick(['silk', 'spice', 'wine', 'fur', 'iron', 'grain', 'silk', 'spice', 'gem']); o[k] = (o[k] || 0) + randInt(1, 3); } if (chance(.5)) o.potion = randInt(1, 3); if (chance(.6)) o.arrow = randInt(8, 24); if (chance(.35)) o[pick(['hook', 'pegleg', 'chair', 'glasseye', 'mechleg'])] = 1; if (chance(.3)) o[pick(['chain', 'axe', 'elfsword', 'helm', 'elfbow'])] = 1; return { gold: Math.round((90 + randInt(0, 140)) * rich), items: o }; }
export function chestLoot(tier) { const o = {}; o[pick(['bandage', 'potion', 'bread'])] = randInt(1, 2); if (tier > 1) { o[pick(['gem', 'silk', 'spice', 'wine'])] = randInt(1, tier); o.potion = 1; } if (tier > 2) { o.relic = 1; o[pick(['mecharm', 'mechleg', 'glasseye', 'elfmail', 'royal', 'plate'])] = 1; } return { gold: randInt(10, 40) * tier * tier, items: o }; }
