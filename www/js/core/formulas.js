// Công thức cân bằng (FINAL_SPEC Mục 2, 4, 5, 6). Mọi hằng số lấy từ data/*.json.
import { counterOf } from './data.js';

export const ELS = ['fire', 'water', 'earth', 'wind', 'lightning'];
const r5 = (v, step) => Math.round(v / step) * step;

export function zeroMeta() { return { fire: 0, water: 0, earth: 0, wind: 0, lightning: 0 }; }

// Giá trị Xu của 1 quân: cấp t = 10 × 2^(t-1); hệ lai (cấp 4) = 80
export function unitValue(db, def) { return db.rules.board.buyCost * Math.pow(2, def.tier - 1); }

// Bonus HP/ATK của meta (hệ lai = trung bình bonus 2 hệ cha)
export function metaBonus(db, def, meta) {
  const s = def.elements.reduce((a, e) => a + (meta[e] || 0), 0) / def.elements.length;
  return s * db.meta.bonusPerLevel;
}
export function playerStats(db, defId, meta) {
  const def = db.units[defId];
  const b = metaBonus(db, def, meta);
  const lv = {};
  for (const e of def.elements) lv[e] = meta[e] || 0;
  return { hp: def.hp * (1 + b), atk: def.atk * (1 + b), as: def.as, lv };
}

// Hệ số sức mạnh tổng M(L) tại cấp L (nội suy tuyến tính, M(0)=1)
export function metaMultAt(db, L) {
  const t = [1, ...db.meta.mult];
  if (L <= 0) return 1;
  if (L >= t.length - 1) return t[t.length - 1];
  const i = Math.floor(L);
  return t[i] + (t[i + 1] - t[i]) * (L - i);
}
// Đảo ngược: tìm cấp L (thực) ứng với M cho trước
export function levelForMult(db, m) {
  const t = [1, ...db.meta.mult];
  if (m <= 1) return 0;
  for (let i = 0; i < t.length - 1; i++) {
    if (m <= t[i + 1]) return i + (m - t[i]) / (t[i + 1] - t[i]);
  }
  return t.length - 1;
}
// Phân phối cấp meta cho 4 hệ sao cho M trung bình ≈ m (dùng cho bot/mô phỏng)
export function metaFromMult(db, m) {
  const L = levelForMult(db, m);
  const base = Math.floor(L);
  const extra = Math.round((L - base) * ELS.length);
  const meta = zeroMeta();
  ELS.forEach((e, i) => { meta[e] = Math.min(10, base + (i < extra ? 1 : 0)); });
  return meta;
}

export function stageOf(db, stageNo) { return db.stages[stageNo - 1]; }
export function isTutorial(db, stageNo, diff) { return diff === 'easy' && stageNo <= db.rules.tutorialStages; }

export function templateFor(db, stageNo, diff) {
  if (stageNo === 1 && diff === 'easy') return db.rules.templates.tutorial1;
  return db.rules.templates[stageOf(db, stageNo).type];
}
export function xuFactor(db, n) { return 1 + db.rules.xuGrowth * (n - 1); }
export function mExp(db, diff, n) {
  const m = db.rules.difficulty[diff].mExp;
  return m.base + m.perStage * n;
}
export function waveCount(db, stageNo, diff) { return templateFor(db, stageNo, diff).waveTypes.length; }
export function waveType(db, stageNo, diff, w) { return templateFor(db, stageNo, diff).waveTypes[w]; }

// Xu cấp trước wave w (làm tròn bội 5; ải hướng dẫn 1 cố định)
export function waveXu(db, stageNo, diff, w) {
  const tpl = templateFor(db, stageNo, diff);
  if (tpl === db.rules.templates.tutorial1) return tpl.xu[w];
  return r5(tpl.xu[w] * xuFactor(db, stageNo), db.rules.xuRoundTo);
}

// CR ngân sách địch ở wave w:  Xu cộng dồn × X(n) / 10 × 36 × 1.08 × M_exp × R × ω
export function enemyBudget(db, stageNo, diff, w) {
  const r = db.rules;
  const tpl = templateFor(db, stageNo, diff);
  const R = isTutorial(db, stageNo, diff) ? r.tutorialR : r.difficulty[diff].R;
  const omega = r.omega[tpl.waveTypes[w]];
  const cum = tpl.cum[w] * (tpl === r.templates.tutorial1 ? 1 : xuFactor(db, stageNo));
  return (cum / db.rules.board.buyCost) * r.crPerTier1 * r.mergeEfficiency * mExp(db, diff, stageNo) * R * omega;
}
export function endlessBudget(db, w) {
  const e = db.rules.endless;
  const base = e.baseCR * Math.pow(e.growth, w - 1);
  return w % e.bossEvery === 0 ? base * e.bossMult : base;
}
// ---- Endless: thăng sao, mua thẳng quân cấp cao, anomaly (tất định, không RNG) ----
export const starMult = (db, star) => 1 + (star || 0) * db.rules.endless.star.bonusPerStar;
export const isMaxForm = (def) => def.tier >= 4 || def.elements.length > 1;
export function starCost(db, star) { const c = db.rules.endless.star.costs; return star >= db.rules.endless.star.max ? null : c[Math.min(star, c.length - 1)]; }
export function directBuyCost(db, tier) { return Math.round((db.rules.board.buyCost * 2 ** (tier - 1) * (tier > 1 ? db.rules.endless.directBuy.premium : 1)) / 5) * 5; }
export function directBuyUnlockWave(db, tier) { return tier <= 1 ? 1 : db.rules.endless.directBuy.unlockWave[tier] ?? Infinity; }
/** Anomaly của wave w (1-based): khối 5 wave, khối 0 (wave 1–5) không có. first = wave đầu khối (hiện thông báo, nhận Xu thưởng) */
export function anomalyFor(db, w) {
  const e = db.rules.endless, k = Math.floor((w - 1) / e.anomalyEvery);
  if (k < 1 || !e.anomalies?.length) return null;
  return { ...e.anomalies[(k - 1) % e.anomalies.length], first: (w - 1) % e.anomalyEvery === 0 };
}
export function applyAnomaly(an, spec) {
  if (!an) return spec;
  for (const m of an.mods) {
    if (m.who !== 'both' && (m.who === 'player') !== (spec.side === 0)) continue;
    if (m.el !== 'all' && !spec.elements.includes(m.el)) continue;
    if (m.hp) spec.hp *= m.hp;
    if (m.atk) spec.atk *= m.atk;
    if (m.as) spec.as *= m.as;
  }
  return spec;
}
/** Thử thách ngày theo số ngày (UTC-day của dayKey): 2 hệ được phép + anomaly. Tất định, không RNG. */
export function dailyFor(db, dayNum) {
  const d = db.rules.endless.daily, an = db.rules.endless.anomalies;
  const pair = d.pairs[((dayNum % d.pairs.length) + d.pairs.length) % d.pairs.length];
  const a = an[(((dayNum * 3 + 1) % an.length) + an.length) % an.length];
  return { day: dayNum, elements: pair, anomalyId: a.id, maxWaves: d.waves, waveScale: d.waveScale, stars: d.stars };
}
export function endlessXu(db, w) { const e = db.rules.endless; return w === 0 ? e.xuStart : e.xuPerWave; }

export function openCellsFor(db, stageNo) {
  const b = db.rules.board;
  return Math.min(12, b.startOpen + Math.floor(stageNo / b.unlockEveryEasyStages));
}

// Phần thưởng clear
export function clearGold(db, stageNo, diff, first, vip) {
  const r = db.rules.rewards;
  let g = (r.goldBase + r.goldPerStage * stageNo) * db.rules.difficulty[diff].goldMult;
  if (!first) g *= r.replayGoldPct;
  if (vip) g *= 1 + r.vipGoldBonus;
  return Math.round(g);
}
export function clearEssence(db, diff, first) {
  const n = db.rules.difficulty[diff].essencePerClear;
  return first ? n * db.rules.rewards.firstClearEssenceMult : n;
}
// TC rơi = hệ khắc chế hệ chủ đạo của ải
// (ải Lightning không có hệ khắc chế -> rơi chính Tinh chất Lightning)
export function dropEssenceElement(db, stageNo) { const d = stageOf(db, stageNo).dominant; return counterOf(db, d) || d; }
