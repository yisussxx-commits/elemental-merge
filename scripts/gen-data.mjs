// Sinh toàn bộ data/*.json theo FINAL_SPEC (Mục 0-9). Chạy: node scripts/gen-data.mjs
// Dữ liệu là nguồn sự thật cho game, mô phỏng và UI. Sửa số cân bằng ở data/*.json (hoặc ở đây rồi chạy lại).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'data');
fs.mkdirSync(OUT, { recursive: true });

const pretty = (o) =>
  JSON.stringify(o, null, 2).replace(/\[\n\s+([^\[\]{}]+?)\n\s+\]/g, (m, inner) => '[' + inner.replace(/\n\s+/g, ' ') + ']') + '\n';
import { harvestText } from '../www/js/core/data.js';
// Chữ hiển thị (tên, mô tả...) không nằm trong data/*.json mà ở data/lang_en.json (xem harvestText trong www/js/core/data.js).
const HARVESTED = {};
const write = (name, obj) => {
  const clone = JSON.parse(JSON.stringify(obj));
  const wrap = { [name.replace(/\.json$/, '')]: clone };
  Object.assign(HARVESTED, harvestText(wrap));
  fs.writeFileSync(path.join(OUT, name), pretty(clone));
};

// ---------- ELEMENTS ----------
// Vòng khắc chế: Lửa -> Gió -> Đất -> Nước -> Lửa (khắc x1.25, bị khắc x0.80)
const elements = [
  { id: 'fire', name: 'Fire', beats: 'wind', beatenBy: 'water', color: '#ff6a1a', palette: 'fire', crModel: { c0: 0.3, c1: 0 }, role: 'Damage + burn' },
  { id: 'water', name: 'Water', beats: 'fire', beatenBy: 'earth', color: '#3aa0ff', palette: 'water', crModel: { c0: 0.5, c1: 0 }, role: 'Heals allies' },
  { id: 'earth', name: 'Earth', beats: 'water', beatenBy: 'wind', color: '#c99a58', palette: 'earth', crModel: { c0: 0.12, c1: 0 }, role: 'Tank, taunt, stun' },
  { id: 'wind', name: 'Wind', beats: 'earth', beatenBy: 'fire', color: '#2fd6b4', palette: 'wind', crModel: { c0: 0, c1: 0.3 }, role: 'Fast attacks, splash' },
  // Lightning: hệ ĐỘC LẬP — không khắc ai, không bị ai khắc (không nằm trong vòng cycle). Mạnh nhờ cộng dồn "Static" khi tập trung 1 mục tiêu.
  { id: 'lightning', name: 'Lightning', beats: null, beatenBy: null, color: '#b46bff', palette: 'lightning', crModel: { dpsMult: 1.2 }, role: 'Charge-up burst, arcs to a second target', neutral: true },
];
write('elements.json', { counter: { beat: 1.5, beaten: 0.67, cycle: ['fire', 'wind', 'earth', 'water'] }, elements });

// ---------- UNITS (20) ----------
const T = 2.2;
const baseTbl = {
  fire: { hp: [75, 165, 363, 799], atk: [14, 30.8, 67.8, 149], as: 1.0, names: ['Ember', 'Firebird', 'Fire Whelp', 'Inferno Lord'] },
  water: { hp: [127, 278, 613, 1348], atk: [8.8, 19.4, 42.6, 93.7], as: 0.9, names: ['Droplet', 'Aqua Sprite', 'Tide Steed', 'Tide Lord'] },
  earth: { hp: [175, 385, 847, 1863], atk: [8, 17.6, 38.7, 85.2], as: 0.8, names: ['Pebble', 'Stoneling', 'Bedrock Guard', 'Terra Lord'] },
  wind: { hp: [70, 154, 339, 745], atk: [9, 19.8, 43.6, 95.8], as: 1.6, names: ['Breeze', 'Gale Sprite', 'Cyclone', 'Storm Lord'] },
  // atk của Lightning được TÍNH từ CR mục tiêu (= CR của Wind cùng cấp) để cùng ngân sách sức mạnh; xem vòng lặp bên dưới
  lightning: { hp: [66, 145, 319, 702], atk: null, as: 1.3, names: ['Spark', 'Arc Wisp', 'Thunderhorn', 'Volt Lord'] },
};
const skillDesc = {
  fire: 'Attacks burn for 30% ATK/s for 3 s',
  water: 'Every 3 s heals the lowest-HP ally for 1.5x ATK',
  earth: 'Taunts; every 4th hit stuns for 0.5 s',
  wind: 'Attacks splash 30% damage to an adjacent enemy',
  lightning: 'Hits build Static: +8% damage per consecutive hit on the same target (max +40%)',
  plasma: 'Every 3rd hit detonates: +60% ATK on the target and 50% ATK to enemies next to it',
  tesla: 'Hits arc to the lowest-HP other enemy for 40%; every 3 s heals the lowest-HP ally for 1x ATK',
  magnet: 'Taunts; every 4th hit shocks every enemy in the target\'s row for 35% ATK',
  tempest: 'Each hit grants +5% attack speed (max +40%); resets when stunned',
  wood: 'Regenerates 3% max HP/s, reflects 15% of damage taken',
  ice: 'Hits slow by 30% (2 s); every 3rd hit freezes for 1 s',
  lava: 'Hits leave a lava pool for 3 s dealing 40% ATK/s',
  firestorm: 'Hits chain to 1 more enemy at 50% + burn',
  steam: 'Hits scald for 20% ATK/s for 3 s; every 3rd hit bursts for 60% on enemies next to the target',
  sand: 'Splashes 40% to an adjacent enemy; every 4th hit stuns for 0.5 s',
};
const units = [];
// CR hiệu dụng của 1 hệ gốc (cùng công thức computeCR bên dưới) — dùng để cân Lightning theo Wind
const crOf = (hp, atk, as, m) => Math.sqrt(hp * (m.hpMult || 1) * atk * (as * (1 + (m.c1 || 0)) + (m.c0 || 0)) * (m.dpsMult || 1));
baseTbl.lightning.atk = baseTbl.lightning.hp.map((hp, i) => {
  const target = crOf(baseTbl.wind.hp[i], baseTbl.wind.atk[i], baseTbl.wind.as, elements.find((e) => e.id === 'wind').crModel);
  const m = elements.find((e) => e.id === 'lightning').crModel;
  return Math.round(((target * target) / (hp * (baseTbl.lightning.as) * (m.dpsMult))) * 10) / 10;
});
for (const el of ['fire', 'water', 'earth', 'wind', 'lightning']) {
  const b = baseTbl[el];
  for (let t = 1; t <= 4; t++) {
    units.push({
      id: `${el}_${t}`, name: b.names[t - 1], elements: [el], main: el, tier: t,
      hp: b.hp[t - 1], atk: b.atk[t - 1], as: b.as, skill: el, spriteSet: `${el}_${t}`, palette: el, desc: skillDesc[el],
    });
  }
}
const hybrids = [
  { id: 'wood', name: 'Verdant Spirit', a: 'water', b: 'earth', main: 'earth', hp: 1698, atk: 94, as: 0.85 },
  { id: 'ice', name: 'Frost Fox', a: 'water', b: 'wind', main: 'water', hp: 1084, atk: 100, as: 1.25 },
  { id: 'lava', name: 'Magma Beast', a: 'fire', b: 'earth', main: 'fire', hp: 1464, atk: 129, as: 0.9 },
  { id: 'firestorm', name: 'Firestorm', a: 'fire', b: 'wind', main: 'wind', hp: 849, atk: 135, as: 1.3 },
  { id: 'steam', name: 'Geyser Sprite', a: 'fire', b: 'water', main: 'fire', hp: 1100, atk: 119, as: 1.1 },
  { id: 'sand', name: 'Dune Golem', a: 'earth', b: 'wind', main: 'earth', hp: 1500, atk: 104, as: 0.9 },
  // 4 hybrid chứa Lightning: atk tính từ CR mục tiêu 415 (cùng mặt bằng 6 hybrid cũ) để không lệch cân bằng
  { id: 'plasma', name: 'Plasma Drake', a: 'fire', b: 'lightning', main: 'fire', hp: 1000, as: 1.0, cr: 415 },
  { id: 'tesla', name: 'Tesla Eel', a: 'water', b: 'lightning', main: 'water', hp: 1150, as: 1.1, cr: 415 },
  { id: 'magnet', name: 'Magnet Golem', a: 'earth', b: 'lightning', main: 'earth', hp: 1550, as: 0.85, cr: 415 },
  { id: 'tempest', name: 'Thunderbird', a: 'wind', b: 'lightning', main: 'wind', hp: 900, as: 1.4, cr: 415 },
];
const hybridCr = {
  wood: { hpMult: 1.24 }, // hồi 3% maxHP/s * 8s
  ice: { dpsMult: 1.3 }, // làm chậm 30%
  lava: { c0: 0.04 },
  firestorm: { c0: 0.3 },
  steam: { c0: 0.25 }, // bỏng 20% ATK/s + nổ hơi mỗi 3 đòn
  sand: { dpsMult: 1.15, hpMult: 1.1 }, // lan 40% + choáng mỗi 4 đòn
  plasma: { dpsMult: 1.25 }, // nổ mỗi 3 đòn: (0.6 + 0.5×~1) / 3 ≈ +37% sát thương trung bình, trừ hao vì phụ thuộc đội hình địch
  tesla: { dpsMult: 1.3, hpMult: 1.1 }, // nảy 40% + hồi máu
  magnet: { dpsMult: 1.2, hpMult: 1.1 }, // choáng-điện hàng ngang mỗi 4 đòn + khiêu khích
  tempest: { c1: 0.2 }, // tốc đánh tăng dần, trung bình ≈ +20%
};
for (const h of hybrids) {
  if (h.atk != null) continue;
  const m = hybridCr[h.id];
  h.atk = Math.round(((h.cr * h.cr) / (h.hp * (m.hpMult || 1) * (h.as * (1 + (m.c1 || 0)) + (m.c0 || 0)) * (m.dpsMult || 1))) * 10) / 10;
}
for (const h of hybrids) {
  units.push({
    id: h.id, name: h.name, elements: [h.a, h.b], main: h.main, tier: 4, hp: h.hp, atk: h.atk, as: h.as,
    skill: h.id, spriteSet: h.id, palette: `hybrid_${h.id}`, desc: skillDesc[h.id], crModel: hybridCr[h.id],
  });
}
// CR = sqrt(HP_hiệu_dụng × DPS_hiệu_dụng) (xem Mục 2)
function computeCR(u) {
  const el = elements.find((e) => e.id === u.main);
  const m = u.crModel || el.crModel;
  const hp = u.hp * (m.hpMult || 1);
  let dps = u.atk * (u.as * (1 + (m.c1 || 0)) + (m.c0 || 0));
  dps *= m.dpsMult || 1;
  return Math.sqrt(hp * dps);
}
for (const u of units) u.cr = Math.round(computeCR(u) * 10) / 10;
write('units.json', { tierMult: T, hybridBonus: 1.1, crBase: 36, units });

// ---------- RECIPES ----------
write('recipes.json', {
  requiredTier: 3,
  recipes: hybrids.map((h) => ({ idA: h.a, idB: h.b, requiredTier: 3, result: h.id, mainElement: h.main })),
  locked: [],
});

// ---------- META UPGRADES ----------
write('meta_upgrades.json', {
  maxLevel: 10,
  bonusPerLevel: 0.05, // +5% HP và +5% ATK mỗi cấp
  milestoneLevels: [3, 7, 10],
  goldBase: 100, goldGrowth: 1.55, essenceBase: 2, essenceGrowth: 1.45,
  gold: [100, 155, 240, 370, 575, 890, 1390, 2150, 3330, 5160],
  essence: [2, 3, 4, 6, 9, 13, 19, 27, 39, 57],
  mult: [1.05, 1.1, 1.18, 1.24, 1.29, 1.34, 1.44, 1.5, 1.55, 1.68],
  hybridRule: 'average', // bonus HP/ATK hệ lai = trung bình bonus 2 hệ cha
  elements: [
    { element: 'fire', milestones: [
      { level: 3, desc: 'Burn lasts 3→4 s' },
      { level: 7, desc: 'Burn spreads to an adjacent enemy when the target dies' },
      { level: 10, desc: 'Burning targets take +10% damage' } ] },
    { element: 'water', milestones: [
      { level: 3, desc: 'Heals 2 allies' },
      { level: 7, desc: 'Healing x1.25' },
      { level: 10, desc: 'Overheal becomes a shield (max 10% max HP)' } ] },
    { element: 'earth', milestones: [
      { level: 3, desc: 'Stun on every 3rd hit' },
      { level: 7, desc: 'Take 10% less damage' },
      { level: 10, desc: 'Take 15% less damage (replaces Lv 7; cap 40%)' } ] },
    { element: 'wind', milestones: [
      { level: 3, desc: 'Splash 30→40%' },
      { level: 7, desc: '+10% attack speed' },
      { level: 10, desc: 'Every 6th hit pierces the whole row' } ] },
    { element: 'lightning', milestones: [
      { level: 3, desc: 'Static stacks +10% per hit (max +50%)' },
      { level: 7, desc: 'Every 5th hit arcs to the lowest-HP enemy for 60% damage' },
      { level: 10, desc: 'Arc fires every 3rd hit' } ] },
  ],
});

// ---------- STAGE RULES ----------
write('stage_rules.json', {
  tierMult: 2.2,
  crPerTier1: 36,
  mergeEfficiency: 1.08,
  difficulty: {
    easy: { R: 0.7, goldMult: 1, essencePerClear: 1, mExp: { base: 1.0, perStage: 0.05 / 9 }, unlock: null },
    medium: { R: 0.92, goldMult: 2, essencePerClear: 2, mExp: { base: 1.175, perStage: 0.005 }, unlock: 'easy' },
    hard: { R: 1.05, goldMult: 4, essencePerClear: 3, mExp: { base: 1.325, perStage: 0.00417 }, unlock: 'medium' },
  },
  tutorialR: 0.5,
  tutorialStages: 2,
  omega: { normal: 1.0, mini: 1.08, boss: 1.15 },
  bossShare: 0.45,
  miniBossShare: 0.3,
  bossHpDpsRatio: 14,
  bossAs: 0.8,
  xuGrowth: 0.02,
  xuRoundTo: 5,
  templates: {
    normal: { waveTypes: ['normal', 'normal', 'normal'], xu: [60, 45, 45], cum: [60, 105, 150] },
    mini: { waveTypes: ['normal', 'normal', 'mini'], xu: [60, 45, 60], cum: [60, 105, 165] },
    boss: { waveTypes: ['normal', 'normal', 'normal', 'normal', 'boss'], xu: [60, 40, 40, 40, 60], cum: [60, 100, 140, 180, 240] },
    tutorial1: { waveTypes: ['normal', 'normal'], xu: [30, 30], cum: [30, 60] },
  },
  board: { cols: 4, rows: 3, startOpen: 6, openOrder: [0, 1, 2, 3, 5, 6, 4, 7, 9, 10, 8, 11], unlockEveryEasyStages: 5, buyCost: 10, sellRefund: 0.5, sellRefundWave1: 1, extraCellGems: [80, 120, 200, 300, 450, 650] },
  battle: { prepSeconds: 25, waveSeconds: 40, tickRate: 30 },
  caps: { dmgReduction: 0.4, slow: 0.4, bossSlow: 0.3, stunImmuneSec: 3, healPctPerSec: 0.08, attackSpeedMax: 2.5, healReduction: 0.4 },
  rewards: {
    goldBase: 80, goldPerStage: 5, replayGoldPct: 0.35, firstClearEssenceMult: 2,
    bossFirstClearGems: 50, vipGoldBonus: 0.2, piggyGemsPerWin: 3, piggyCap: 600,
    reinforceGems: 60, reinforceTier: 3, passFirstClearsPerMilestone: 3,
  },
  endless: {
    unlockAfter: 'easy_chapter1',
    baseCR: 300, growth: 1.07, bossEvery: 10, bossMult: 1.1,
    xuStart: 80, xuPerWave: 45,
    // Tiêu Xu thừa: (1) thăng sao quân đã đạt dạng cuối (cấp 4 / hybrid) (2) mua thẳng quân cấp 2/3/4 (đắt hơn, mở khóa theo wave)
    star: { max: 5, bonusPerStar: 0.12, costs: [40, 60, 85, 120, 170] },
    directBuy: { premium: 1.5, unlockWave: { 2: 5, 3: 12, 4: 20 } },
    // Anomaly: mỗi khối 5 wave (wave 6–10, 11–15, …) có 1 điều kiện cố định theo bảng (không RNG). mods áp cho phe 'both'|'player'|'enemy', el 'all' hoặc tên hệ (hybrid tính theo hệ thành phần)
    // Thử thách ngày: 15 wave kiểu Endless (độ khó dịch +waveOffset), chỉ được mua 2 hệ, 1 anomaly cố định cả ván; chọn theo số ngày (không RNG)
    daily: {
      rush: { waves: [10, 20, 40], xu: [900, 700, 700], rewards: [{ gold: 300 }, { gold: 400, gems: 10 }, { gold: 600, gems: 30, essenceChoice: 2 }] },
      waves: 15, waveScale: 3, xuBonus: 20, stars: [5, 12, 15],
      pairs: [['fire', 'water'], ['fire', 'earth'], ['fire', 'wind'], ['fire', 'lightning'], ['water', 'earth'], ['water', 'wind'], ['water', 'lightning'], ['earth', 'wind'], ['earth', 'lightning'], ['wind', 'lightning']],
      rewards: [{ gold: 300 }, { gold: 300, gems: 10, essenceChoice: 1 }, { gold: 400, gems: 20, essenceChoice: 2 }],
    },
    anomalyEvery: 5,
    anomalies: [
      { id: 'windfall', xu: 60, mods: [] },
      { id: 'surge_fire', mods: [{ who: 'both', el: 'fire', atk: 1.25 }] },
      { id: 'storm', mods: [{ who: 'both', el: 'all', as: 1.15 }] },
      { id: 'surge_water', mods: [{ who: 'both', el: 'water', hp: 1.3 }] },
      { id: 'brittle', mods: [{ who: 'enemy', el: 'all', hp: 0.85 }] },
      { id: 'surge_earth', mods: [{ who: 'both', el: 'earth', hp: 1.3 }] },
      { id: 'ironfog', mods: [{ who: 'both', el: 'all', atk: 0.8, hp: 1.25 }] },
      { id: 'surge_wind', mods: [{ who: 'both', el: 'wind', as: 1.2 }] },
      { id: 'surge_lightning', mods: [{ who: 'both', el: 'lightning', atk: 1.25 }] },
    ],
    goldPerWave: 8, fullRewardRunsPerDay: 3, extraRunPct: 0.1,
    milestoneEvery: 5, milestoneMax: 100, milestone5: { gems: 10, essenceChoice: 1 }, milestone10: { gems: 20, essenceChoice: 1 },
    // Mốc kỷ lục: thưởng MỘT LẦN khi lần đầu đạt wave (không phụ thuộc giới hạn run/ngày); lưu riêng trong save (S.endless.claimed)
    recordMilestones: [
      { wave: 15, gems: 30 },
      { wave: 25, gems: 50, essenceChoice: 5, boardTheme: 'storm' },
      { wave: 40, gems: 80, essenceChoice: 8 },
      { wave: 60, gems: 120, essenceChoice: 12 },
    ],
  },
  speed: { free: 1, freeAfterEasyCh1: 1.5, vip: [2, 3] },
  tutorial: { stage1Open: 6 },
});

// ---------- STAGES (30) + BOSSES ----------
const ch3Dom = ['wind', 'water', 'fire', 'earth', 'lightning', 'water', 'fire', 'earth', 'lightning', 'water'];
const stages = [];
for (let n = 1; n <= 30; n++) {
  const chapter = Math.ceil(n / 10);
  const k = ((n - 1) % 10) + 1;
  const type = k === 10 ? 'boss' : k === 4 || k === 8 ? 'mini' : 'normal';
  const dominant = chapter === 1 ? 'fire' : chapter === 2 ? 'earth' : ch3Dom[k - 1];
  const pool = chapter === 1 ? ['fire', 'earth', 'wind'] : chapter === 2 ? ['earth', 'water', 'fire'] : ['fire', 'water', 'earth', 'wind', 'lightning'];
  stages.push({ id: n, chapter, index: k, type, dominant, pool, hybrids: chapter === 3, bossId: type === 'normal' ? null : ['boss_fire_dragon', 'boss_earth_golem', 'boss_elem_lord'][chapter - 1] });
}
const bosses = [
  { id: 'boss_fire_dragon', name: 'Fire Dragon', chapter: 1, element: 'fire', sprite: 'boss_dragon', palettes: ['boss_dragon_1', 'boss_dragon_2', 'boss_dragon_3'], ability: { type: 'aura_burn', intervalSec: 5, burnSec: 3, burnPctAtk: 0.15 }, desc: 'Burn aura on your whole team', phase2: 'Phase 2: the burn aura pulses faster' },
  { id: 'boss_earth_golem', name: 'Earth Golem', chapter: 2, element: 'earth', sprite: 'boss_golem', palettes: ['boss_golem_1', 'boss_golem_2', 'boss_golem_3'], ability: { type: 'shield', intervalSec: 10, shieldPct: 0.15 }, desc: 'Shield of 15% HP every 10 s', phase2: 'Phase 2: renews its shield faster' },
  { id: 'boss_elem_lord', name: 'Elemental Lord', chapter: 3, element: 'fire', sprite: 'boss_lord', palettes: ['boss_lord_1', 'boss_lord_2', 'boss_lord_3'], ability: { type: 'rotate', intervalSec: 8, cycle: ['fire', 'wind', 'earth', 'water'] }, desc: 'Changes element every 8 s along the counter cycle', phase2: 'Phase 2: changes element much faster' },
];
// ---- 6 quái đặc biệt (từ cuối Chương 1 và Endless): chỉ số = quái gốc × hệ số; ngân sách CR hiệu dụng = sqrt(hp·atk·as)·(1+bonus) ----
write('enemies.json', {
  specials: { unlockStage: 8, unlockEndlessWave: 5, maxShare: 0.4, slowPct: 0.25, slowSec: 3, poisonAtk: 0.25, poisonSec: 4, healReduce: 0.25, healReduceSec: 4,
    impCenter: 2.0, impAdjacent: 1.0, wardShield: 0.25, bruteHpPct: 0.4, bruteAs: 1.35, bruteAtk: 1.25 },
  enemies: [
    { id: 'imp', base: 'fire', hpm: 0.7, atkm: 1.0, asm: 1.0, bonus: 0.28, sprite: 'enemy_imp', palette: 'enemy_imp', name: 'Volatile Imp', role: 'Bomber', desc: 'Explodes on death: 200% ATK to its last target and 100% to units next to it' },
    { id: 'striker', base: 'wind', hpm: 0.75, atkm: 1.2, asm: 1.0, bonus: 0.26, sprite: 'enemy_striker', palette: 'enemy_striker', name: 'Shadow Striker', role: 'Assassin', desc: 'Hunts your lowest-HP unit in the back rows; ignores the front row unless an Earth unit taunts' },
    { id: 'warder', base: 'earth', hpm: 1.0, atkm: 0.8, asm: 1.0, bonus: 0.14, sprite: 'enemy_warder', palette: 'enemy_warder', name: 'Aegis Warder', role: 'Guardian', desc: 'At wave start shields itself and 1 adjacent ally for 25% of their max HP' },
    { id: 'hexer', base: 'water', hpm: 0.8, atkm: 0.9, asm: 1.0, bonus: 0.06, sprite: 'enemy_hexer', palette: 'enemy_hexer', name: 'Frost Hexer', role: 'Slower', desc: 'Each hit slows the target\'s attack speed by 25% for 3 s' },
    { id: 'spitter', base: 'earth', hpm: 0.9, atkm: 0.9, asm: 1.0, bonus: -0.12, sprite: 'enemy_spitter', palette: 'enemy_spitter', name: 'Blight Spitter', role: 'Poisoner', desc: 'Poison for 25% ATK/s over 4 s and 25% less healing received' },
    { id: 'brute', base: 'fire', hpm: 1.1, atkm: 1.0, asm: 0.9, bonus: 0.08, sprite: 'enemy_brute', palette: 'enemy_brute', name: 'Frenzy Brute', role: 'Berserker', desc: 'Below 40% HP: attacks 35% faster and deals 25% more damage' },
  ],
});
// Pha 2 của Boss: từ Medium trở lên (Easy không có). Mỗi boss có cơ chế riêng ở pha 2 (cảnh báo bằng chữ + vòng sáng khi vào pha).
// Giới hạn an toàn: atkMult ≤ 1.2, abilitySpeed ≥ 0.7 (kỹ năng nhanh hơn tối đa ~43%), không one-shot (đốt/khiên không cộng dồn).
write('stages.json', { stages, bosses, hardPhase2: { hpPct: 0.5, atkMult: 1.2 },
  bossPhase2: {
    medium: { hpPct: 0.45, atkMult: 1.1, abilitySpeed: 0.8 },
    hard: { hpPct: 0.5, atkMult: 1.2, abilitySpeed: 0.7 },
    endless: { hpPct: 0.5, atkMult: 1.2, abilitySpeed: 0.7 },
  } });

// ---------- PALETTES / SKINS ----------
function hex2rgb(h) { const n = parseInt(h.slice(1, 7), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgb2hex([r, g, b]) { return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join(''); }
function rgb2hsl([r, g, b]) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, s = 0; const l = (mx + mn) / 2; if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; } return [h, s, l]; }
function hsl2rgb([h, s, l]) { h = ((h % 360) + 360) % 360; const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2; let r = 0, g = 0, b = 0; if (h < 60) [r, g, b] = [c, x, 0]; else if (h < 120) [r, g, b] = [x, c, 0]; else if (h < 180) [r, g, b] = [0, c, x]; else if (h < 240) [r, g, b] = [0, x, c]; else if (h < 300) [r, g, b] = [x, 0, c]; else [r, g, b] = [c, 0, x]; return [(r + m) * 255, (g + m) * 255, (b + m) * 255]; }
function shift(pal, dh, sMul, lMul, skip = [0, 11, 12, 15]) {
  return pal.map((c, i) => {
    if (i === 0 || skip.includes(i)) return c;
    const [h, s, l] = rgb2hsl(hex2rgb(c));
    return rgb2hex(hsl2rgb([h + dh, Math.min(1, s * sMul), Math.min(0.97, l * lMul)]));
  });
}
const T0 = '#00000000';
const P = {
  fire: [T0, '#3b0a0a', '#a3120c', '#e0300f', '#ff6a1a', '#ffb02e', '#6a1408', '#b32414', '#ff8a3c', '#ffd23f', '#fff2a0', '#ffffff', '#2a0808', '#ff9d00', '#ff4d2e', '#fffdf0'],
  water: [T0, '#06183d', '#1238a8', '#2a76ee', '#4fbcff', '#b4f0ff', '#0b2c7a', '#1e5fcf', '#46a8f0', '#6ff5ff', '#e8ffff', '#ffffff', '#081433', '#3ad0ff', '#8a7dff', '#ffffff'],
  earth: [T0, '#2a190a', '#6b4423', '#9b6a35', '#c99a58', '#ecc98a', '#4a3b2e', '#7b6b5a', '#a79684', '#1fbf6b', '#b8ffd2', '#ffffff', '#2a190a', '#ffd54a', '#ff9a3c', '#fff6d6'],
  wind: [T0, '#07332e', '#0f8f7a', '#22cfae', '#6dfbd4', '#d4fff0', '#0b6a5c', '#1aa890', '#52e0c4', '#ffe95a', '#fffbc8', '#ffffff', '#07332e', '#b6ffe9', '#7cc8ff', '#ffffff'],
  lightning: [T0, '#14083a', '#4a1fa8', '#7a3cf0', '#b06bff', '#e2c8ff', '#2a1470', '#5e34c8', '#9a74ff', '#ffe95a', '#fffbc8', '#ffffff', '#14083a', '#ffd23f', '#6fd6ff', '#ffffff'],
  hybrid_plasma: [T0, '#2a0a2a', '#6a1a6a', '#b02a8a', '#ff4a7a', '#ffa060', '#3a1a5a', '#7a3ad0', '#b08aff', '#ffe040', '#fff7a0', '#ffffff', '#2a0a2a', '#ff9d00', '#ffd23f', '#ffffff'],
  hybrid_tesla: [T0, '#08143a', '#1a3aa8', '#3a7aff', '#6fd6ff', '#d0f8ff', '#2a1a7a', '#6a4ae0', '#a88aff', '#ffe95a', '#fffbc8', '#ffffff', '#08143a', '#8af0ff', '#ffd23f', '#ffffff'],
  hybrid_magnet: [T0, '#241408', '#5a3a1f', '#8a5f32', '#b88a4e', '#dcb27a', '#2a1a6a', '#5a3ad0', '#9a7aff', '#ffe95a', '#fffbc8', '#ffffff', '#241408', '#ffd23f', '#b06bff', '#fff6d6'],
  hybrid_tempest: [T0, '#07262e', '#0f7a8f', '#22b4cf', '#6de0fb', '#d4f8ff', '#3a1a8a', '#7a4ae0', '#b08aff', '#ffe95a', '#fffbc8', '#ffffff', '#07262e', '#b6f0ff', '#ffd23f', '#ffffff'],
  hybrid_wood: [T0, '#2a190a', '#5c3a1c', '#8a5a2c', '#b8803e', '#e0aa66', '#1f6b2a', '#34b043', '#6fe05a', '#b4ff3a', '#e6ffa0', '#ffffff', '#2a190a', '#ffd54a', '#7cff7c', '#fff6d6'],
  hybrid_ice: [T0, '#0c1c4a', '#3a7bd8', '#7fc4ff', '#c2efff', '#f4ffff', '#2a56b0', '#5aa0f0', '#a0dcff', '#b388ff', '#e8dcff', '#ffffff', '#0c1c4a', '#8af0ff', '#d6c4ff', '#ffffff'],
  hybrid_lava: [T0, '#1a0a0a', '#3a2a2a', '#5a3f3a', '#7d5a50', '#a07a6a', '#c01c0c', '#ff4a14', '#ffa028', '#ffe040', '#fff7a0', '#ffffff', '#1a0a0a', '#ff9d00', '#ff4d2e', '#fffdf0'],
  hybrid_steam: [T0, '#2a1410', '#7a8aa8', '#aab8d0', '#d4e0f0', '#f4f8ff', '#8a3a10', '#d0601a', '#ff9a3c', '#ffd23f', '#fff2a0', '#ffffff', '#2a1410', '#ffb300', '#ff6a1a', '#ffffff'],
  hybrid_sand: [T0, '#2a1d0a', '#7a5a1e', '#b8902e', '#e0c05a', '#f8e8a0', '#4a6a3a', '#7aa05a', '#a8d080', '#2ad0b0', '#b8fff0', '#ffffff', '#2a1d0a', '#fff2a0', '#6dfbd4', '#ffffff'],
  hybrid_firestorm: [T0, '#3b0a0a', '#c8300a', '#ff6a1a', '#ffa82e', '#ffe27a', '#0b6a5c', '#1aa890', '#6dfbd4', '#ffffff', '#fff7c0', '#ffffff', '#3b0a0a', '#ffb300', '#7cffe0', '#ffffff'],
  enemy: [T0, '#1a0630', '#5b1a8c', '#8e34c9', '#bb5cf0', '#e2a4ff', '#3a1a5e', '#6a3a9a', '#9a6ac8', '#ff3b5c', '#ffb0c0', '#ffffff', '#330010', '#ff2e63', '#ffd1e0', '#ffffff'],
  enemy_imp: [T0, '#2a0a06', '#7a1a0a', '#c8300f', '#ff5a1a', '#ffa03a', '#3a1a12', '#6a2a1a', '#a0502a', '#ffe040', '#fff7a0', '#ffffff', '#1a0600', '#ff9d00', '#ff4d2e', '#fffdf0'],
  enemy_striker: [T0, '#06040f', '#1a1030', '#2e2058', '#4a3a8a', '#7a68c0', '#0e0a20', '#3a3a5a', '#9aa0c8', '#ff2ec8', '#ffb0ee', '#ffffff', '#1a0020', '#c04aff', '#ff4de0', '#ffffff'],
  enemy_warder: [T0, '#1a1408', '#5a4a1a', '#9a8030', '#d6b448', '#fbe48a', '#3a3a46', '#6a6e82', '#aab0c8', '#4ac8ff', '#c8f0ff', '#ffffff', '#1a1408', '#ffe27a', '#7cd6ff', '#fffbe0'],
  enemy_hexer: [T0, '#061a30', '#1a4a8a', '#3a82d0', '#7acaff', '#d6f4ff', '#0e2c5a', '#2a5ea8', '#a8dcff', '#e0b0ff', '#f4e0ff', '#ffffff', '#061a30', '#8af0ff', '#c8a0ff', '#ffffff'],
  enemy_spitter: [T0, '#0a1a06', '#2a5a10', '#4a9a1a', '#8ad02a', '#d0f870', '#1e3a0e', '#5a7a1e', '#a0c040', '#c04aff', '#ecc0ff', '#ffffff', '#0a1a06', '#b8ff3a', '#7cff4a', '#f4ffd0'],
  enemy_brute: [T0, '#240606', '#6a1010', '#b01e1a', '#e84a2a', '#ff9a5a', '#3a2010', '#7a4a28', '#c08a58', '#ffd23f', '#fff2a0', '#ffffff', '#240606', '#ff7a1a', '#ff3b1a', '#ffe0c0'],
  boss_dragon_1: [T0, '#2a0606', '#8a0d0d', '#d42a10', '#ff6a1a', '#ffb02e', '#6a5a4a', '#b8a58a', '#f0e2c4', '#ffd23f', '#fff2a0', '#ffffff', '#2a0808', '#ff9d00', '#ff4d2e', '#fffdf0'],
  boss_golem_1: [T0, '#1f1409', '#5a3a1f', '#8a5f32', '#b88a4e', '#dcb27a', '#4a3b2e', '#7b6b5a', '#a79684', '#ff8a1f', '#ffe08a', '#ffffff', '#2a190a', '#ffd54a', '#ff6a1a', '#fff6d6'],
  boss_lord_1: [T0, '#150a30', '#3a2a7a', '#6a4ad0', '#a58aff', '#e4dcff', '#8a7a5a', '#d8c28a', '#fff0b8', '#ff3b2e', '#ff9a6a', '#ffffff', '#150a30', '#3aa8ff', '#3affc8', '#ffffff'],
};
const palettes = { ...P };
// Biến thể độ khó của Boss: Medium = lệch hue, Hard = hue ngược + tối hơn
for (const b of ['dragon', 'golem', 'lord']) {
  const base = P[`boss_${b}_1`];
  palettes[`boss_${b}_2`] = shift(base, 38, 1.0, 1.0);
  palettes[`boss_${b}_3`] = shift(base, -42, 1.2, 0.82);
}
// Bộ skin mẫu "Pha lê" (Neon) cho 4 hệ gốc
const crystalShift = { fire: [-60, 1.2, 1.08], water: [55, 1.15, 1.1], earth: [140, 1.5, 1.05], wind: [75, 1.2, 1.08], lightning: [60, 1.2, 1.1] };
for (const el of ['fire', 'water', 'earth', 'wind', 'lightning']) {
  const [dh, s, l] = crystalShift[el];
  palettes[`crystal_${el}`] = shift(P[el], dh, s, l);
}
write('skins.json', {
  paletteSlots: ['transparent', 'outline', 'body1', 'body2', 'body3', 'body4', 'sec1', 'sec2', 'sec3', 'acc1', 'acc2', 'eyeWhite', 'pupil', 'fx1', 'fx2', 'sparkle'],
  palettes,
  skins: [
    { id: 'default', name: 'Default', free: true },
    { id: 'crystal', name: 'Neon Crystal', priceGems: 700, perElement: true, palettes: { fire: 'crystal_fire', water: 'crystal_water', earth: 'crystal_earth', wind: 'crystal_wind', lightning: 'crystal_lightning' } },
  ],
  board: {
    default: { a: '#2b3a67', b: '#26335c', line: '#4a5b94' },
    crystal: { a: '#3a2a67', b: '#32245c', line: '#7a5bd4' },
    storm: { a: '#23304f', b: '#1c2742', line: '#ffe95a', glow: '#b46bff' },
    ember: { a: '#4a2a2a', b: '#3c2222', line: '#ff8a3c', glow: '#ff6a1a' },
  },
  // Chủ đề bàn cờ: chỉ đổi màu/hiệu ứng ô, KHÔNG ảnh hưởng chỉ số chiến đấu. Mở khóa bằng tiến độ, không bán bằng tiền thật.
  boardThemes: [
    { id: 'default', name: 'Classic', unlock: null },
    { id: 'crystal', name: 'Neon Crystal', unlock: { type: 'skin', skin: 'crystal' }, hint: 'Own the Neon Crystal skin' },
    { id: 'storm', name: 'Stormglass', unlock: { type: 'endlessBest', value: 25 }, hint: 'Reach Endless wave 25' },
    { id: 'ember', name: 'Emberforge', unlock: { type: 'dailyStars', value: 15 }, hint: 'Earn 15 Daily Challenge stars in total' },
  ],
});

const ACHIEVEMENTS = [
  { id: 'a_clear10', type: 'stages', value: 10, gems: 20 }, { id: 'a_clear30', type: 'stages', value: 30, gems: 40 }, { id: 'a_clear90', type: 'stages', value: 90, gems: 120 },
  { id: 'a_merge100', type: 'merges', value: 100, gems: 15 }, { id: 'a_merge1000', type: 'merges', value: 1000, gems: 40 },
  { id: 'a_end20', type: 'endless', value: 20, gems: 20 }, { id: 'a_end50', type: 'endless', value: 50, gems: 60 },
  { id: 'a_dstars6', type: 'dailyStars', value: 6, gems: 20 }, { id: 'a_dstars15', type: 'dailyStars', value: 15, gems: 40 },
  { id: 'a_rush3', type: 'rush', value: 3, gems: 50 },
  { id: 'a_bestiary6', type: 'bestiary', value: 6, gems: 30 },
];

// ---------- PRODUCTS (đúng 8 SKU; whale_max thay thế whale cũ 49,99$) ----------
write('products.json', {
  currency: 'USD',
  gemRate: '100 Gems ≈ $0.99 (≈101/$); large packs bonus up to ≈125/$',
  products: [
    { id: 'gems_s', price: 0.99, name: 'Small Gem Pack', type: 'consumable', grants: { gems: 100 } },
    { id: 'starter', price: 1.99, name: 'Starter Pack', type: 'once', grants: { gems: 200, gold: 4000, essenceChoice: 25, unlockCells: 1 }, repeatBonus: { gold: 800 } },
    { id: 'piggy', price: 4.99, name: 'Piggy Bank', type: 'consumable', grants: { piggy: true }, needs: { piggyMin: 300 } },
    { id: 'card30', price: 4.99, name: '30-Day Monthly Card', type: 'stackable', grants: { gems: 60 }, daily: { gems: 30, gold: 200, essenceChoice: 3 }, days: 30, maxDays: 60 },
    { id: 'vip', price: 9.99, name: 'Permanent VIP', type: 'once', grants: { vip: true }, perks: ['2x/3x speed', '+20% stage Gold'] },
    { id: 'pass', price: 9.99, name: 'Elemental Pass', type: 'once', grants: { pass: true } },
    { id: 'mastery', price: 19.99, name: 'Element Mastery', type: 'consumable', pickElement: true, grants: { gold: 30000, essenceOfElement: 120, skinOfElement: true, gems: 300 } },
    { id: 'whale_max', price: 99.99, name: 'Grandmaster Chest MAX', type: 'consumable', grants: { gems: 11000, gold: 90000, essenceChoice: 320 } },
  ],
  pass: {
    milestones: 30,
    free: { every: 5, gems: 25 },
    premium: { gems: 30, essenceChoice: 2, gold: 330, lastBonusGold: 100, skinChoiceAt: 30 },
  },
});

// ---------- OFFERS (Popup/trigger, Mục 7.5) ----------
write('offers.json', {
  rules: {
    quietPlayMinutes: 5, minEasyStageCleared: 3, perSession: 1, perDay: 2, typeCooldownHours: 24,
    dismissStreakDisable: 2, dismissDisableDays: 7, afterPurchaseQuietHours: 24,
    surfaces: ['result', 'menu'], neverInBattle: true, neverSellOwned: true,
  },
  offers: [
    { id: 'T1', product: 'starter', trigger: 'firstTier4Merge', durationHours: 72, maxShows: 1, repeat: { afterDays: 7, bonusGoldPct: 20, offerId: 'T1b' }, title: 'Starter Pack', cond: 'First tier-4 merge + Easy stage 3 cleared' },
    { id: 'T2', product: 'gems_s', trigger: 'loseTwice', durationHours: 24, perDay: 1, bonus: { gems: 50 }, title: 'Power Boost', cond: 'Lose the same Medium/Hard stage twice in a row' },
    { id: 'T3', product: 'mastery', trigger: 'essenceShort', durationHours: 48, cooldownDays: 7, minDay: 3, shortBy: 5, nth: 3, title: 'Element Mastery', cond: 'Enough Gold but 5+ Essence short for an element (3rd time, from day 3)' },
    { id: 'T4', product: 'piggy', trigger: 'piggyFull', banner: true, cooldownDays: 3, minPiggy: 300, title: 'Piggy Bank', cond: 'Piggy Bank at 300+ Gems, after a win' },
    { id: 'T5', product: 'vip', trigger: 'clearEasyCh1', durationHours: 0, maxShows: 1, title: 'VIP', cond: 'Clear Easy Chapter 1' },
    { id: 'T6', product: 'pass', trigger: 'passMilestone5', durationHours: 48, cooldownDays: 5, title: 'Elemental Pass', cond: 'Reach Pass milestone 5' },
    { id: 'T7', product: 'card30', trigger: 'day3', durationHours: 0, cooldownDays: 14, title: 'Monthly Card', cond: 'Play day 3' },
  ],
});

// ---------- MISSIONS ----------
write('missions.json', {
  achievements: ACHIEVEMENTS,
  daily: [
    { id: 'win3', desc: 'Win 3 stages', type: 'win', target: 3, reward: { gold: 150, essenceChoice: 2 } },
    { id: 'merge15', desc: 'Merge units 15 times', type: 'merge', target: 15, reward: { gold: 150, essenceChoice: 2 } },
    { id: 'tier3x3', desc: 'Create 3 tier-3+ units', type: 'tier3', target: 3, reward: { gold: 100, essenceChoice: 2, gems: 10 } },
  ],
  login: [
    { day: 1, reward: { gold: 100 } },
    { day: 2, reward: { gold: 100 } },
    { day: 3, reward: { gold: 300 } },
    { day: 4, reward: { gold: 100 } },
    { day: 5, reward: { gold: 100 } },
    { day: 6, reward: { gold: 100 } },
    { day: 7, reward: { essenceChoice: 10 } },
  ],
});

// ---------- CODEX ----------
write('codex.json', {
  rewardGems: 15,
  entries: units.map((u) => ({ id: `u_${u.id}`, kind: 'unit', unitId: u.id, reward: { gems: 15 } })),
  locked: [],
});

// Gộp chữ vừa gom vào data/lang_en.json: chỉ thêm khóa còn thiếu, không ghi đè chữ đã chỉnh tay.
const langPath = path.join(OUT, 'lang_en.json');
const lang = fs.existsSync(langPath) ? JSON.parse(fs.readFileSync(langPath, 'utf8')) : {};
let added = 0;
for (const [k, v] of Object.entries(HARVESTED)) if (!(k in lang)) { lang[k] = v; added++; }
fs.writeFileSync(langPath, JSON.stringify(lang, null, 2) + '\n');
console.log(`OK: data/*.json written; lang_en.json +${added} new keys (${Object.keys(lang).length} total)`);
const lines = units.map((u) => `${u.id.padEnd(10)} tier ${u.tier} HP ${String(u.hp).padStart(5)} ATK ${String(u.atk).padStart(6)} AS ${u.as}  CR ${u.cr}`);
console.log(lines.join('\n'));
