// Dựng đội địch từ ngân sách CR (FINAL_SPEC Mục 6): tất định theo seed (ải + độ khó + wave).
import { RNG, hashSeed } from './rng.js';
import { enemyBudget, endlessBudget, stageOf, waveType, isTutorial } from './formulas.js';

const FRONT_COLS = [1, 2, 0, 3];

function slotList(hasBoss) {
  const slots = [];
  const take = (depth, cols) => cols.forEach((c) => slots.push({ col: c, depth }));
  take(0, FRONT_COLS);
  if (hasBoss) { take(1, [0, 3]); take(2, [0, 3]); }
  else { take(1, FRONT_COLS); take(2, FRONT_COLS); }
  return slots;
}
const priority = (def) => (def.main === 'earth' || def.id === 'wood' ? 0 : def.id === 'lava' || def.main === 'fire' ? 1 : 2);

function pickDef(db, el, targetCR) {
  let best = null, bestD = Infinity;
  for (let t = 1; t <= 4; t++) {
    const d = db.units[`${el}_${t}`];
    const dist = Math.abs(Math.log(d.cr / targetCR));
    if (dist < bestD) { bestD = dist; best = d; }
  }
  return best;
}

function mkSpec(def, scale, col, depth) {
  return {
    side: 1, col, depth, defId: def.id, name: def.name, elements: def.elements, main: def.main, skill: def.skill, tier: def.tier,
    hp: def.hp * scale, atk: def.atk * scale, as: def.as, lv: {}, scale,
  };
}

// ---- Quái đặc biệt: chỉ số = quái gốc × hệ số; CR hiệu dụng = sqrt(hp·atk·as)·(1+bonus). Trả lại đúng phần ngân sách c. ----
function specialFactor(a) { return Math.sqrt(a.hpm * a.atkm * a.asm) * (1 + a.bonus); }
function mkSpecial(db, a, c, col, depth) {
  const base = pickDef(db, a.base, c);
  const raw = Math.sqrt(base.hp * base.atk * base.as);          // CR thuần chỉ số (không tính hồi của hệ Nước)
  const scale = c / (raw * specialFactor(a));
  const hp = base.hp * scale * a.hpm, atk = base.atk * scale * a.atkm, as = base.as * a.asm;
  return {
    side: 1, col, depth, defId: base.id, name: a.name, elements: [a.base], main: a.base, skill: 'special', tier: base.tier,
    hp, atk, as, lv: {}, scale, special: a.id, sprite: a.sprite, pal: a.palette,
    crEff: Math.sqrt(hp * atk * as) * (1 + a.bonus),
  };
}
function specialsActive(db, cfg) {
  const sp = db.specials;
  if (!sp || !db.enemyList.length) return false;
  if (cfg.mode === 'endless') return cfg.endlessWave >= sp.unlockEndlessWave && cfg.endlessWave % 2 === 1;
  return cfg.stageNo >= sp.unlockStage && (cfg.stageNo + cfg.wave) % 2 === 0;   // xuất hiện xen kẽ giữa các wave
}

/**
 * Sinh danh sách spec địch cho 1 wave.
 * cfg: { mode:'stage'|'endless', stageNo, diff, wave, endlessWave }
 */
export function genEnemyWave(db, cfg) {
  const R = db.rules;
  let budget, type, stage, dominant, pool, hybrids, bossId;
  if (cfg.mode === 'endless') {
    const w = cfg.endlessWave;
    budget = endlessBudget(db, w);
    type = w % R.endless.bossEvery === 0 ? 'boss' : 'normal';
    const cyc = ['fire', 'earth', 'water', 'wind', 'lightning'];   // wave 1–12 giữ nguyên như trước; Lightning chủ đạo từ wave 13
    dominant = cyc[Math.floor((w - 1) / 3) % cyc.length];
    pool = ['fire', 'water', 'earth', 'wind', 'lightning'];
    hybrids = w >= 15;
    bossId = ['boss_fire_dragon', 'boss_earth_golem', 'boss_elem_lord'][Math.floor(w / R.endless.bossEvery - 1) % 3];
  } else {
    stage = stageOf(db, cfg.stageNo);
    budget = enemyBudget(db, cfg.stageNo, cfg.diff, cfg.wave);
    type = waveType(db, cfg.stageNo, cfg.diff, cfg.wave);
    dominant = stage.dominant; pool = stage.pool; hybrids = stage.hybrids; bossId = stage.bossId;
  }
  const seed = cfg.mode === 'endless' ? hashSeed('endless', cfg.endlessWave) : hashSeed('stage', cfg.stageNo, cfg.diff, cfg.wave);
  const rng = new RNG(seed);
  const specs = [];
  const hasBoss = type === 'mini' || type === 'boss';
  let regularBudget = budget;
  let bossSpec = null;
  if (hasBoss) {
    const share = type === 'boss' ? R.bossShare : R.miniBossShare;
    const bossCR = budget * share;
    regularBudget = budget - bossCR;
    const bdef = db.bosses[bossId];
    const ratio = R.bossHpDpsRatio;
    const hp = bossCR * Math.sqrt(ratio);
    const dps = bossCR / Math.sqrt(ratio);
    const diff = cfg.diff || 'easy';
    bossSpec = {
      side: 1, col: 1, depth: 1, defId: bdef.id, name: bdef.name + (type === 'mini' ? ' (Mini)' : ''), elements: [bdef.element], main: bdef.element,
      skill: 'boss', tier: 5, hp, atk: dps / R.bossAs, as: R.bossAs, lv: {}, boss: true, mini: type === 'mini', ability: bdef.ability,
      hard: diff === 'hard', p2cfg: (cfg.mode === 'endless' ? db.bossPhase2.endless : db.bossPhase2[diff]) || null, bossId: bdef.id, sprite: bdef.sprite, scale: 1, cr: bossCR,
    };
  }
  // số quân thường
  const slots = slotList(hasBoss);
  const k = Math.max(2, Math.min(slots.length, Math.round(2 + 0.9 * Math.sqrt(regularBudget / 36))));
  const w = Array.from({ length: k }, () => 0.65 + rng.next() * 0.7);
  const ws = w.reduce((a, b) => a + b, 0);
  const crs = w.map((x) => (x / ws) * regularBudget);
  const others = pool.filter((e) => e !== dominant);
  const elems = crs.map((c) => {
    if (hybrids && c >= 300 && rng.next() < 0.5) return { hybrid: rng.pick(db.recipeList) };
    return { el: rng.next() < 0.55 || !others.length ? dominant : rng.pick(others) };
  });
  const picked = crs.map((c, i) => {
    const e = elems[i];
    const def = e.hybrid ? db.units[e.hybrid.result] : pickDef(db, e.el, c);
    return { def, scale: c / def.cr, c };
  });
  picked.sort((a, b) => priority(a.def) - priority(b.def) || b.def.cr - a.def.cr);
  // quái đặc biệt: RNG riêng (seed 'special') nên các ải 1–7 và phần chọn quân thường không đổi
  const spIdx = new Set(), spPick = {};
  if (specialsActive(db, cfg)) {
    const r2 = new RNG(hashSeed('special', cfg.mode === 'endless' ? 1000 + cfg.endlessWave : cfg.stageNo * 100 + (cfg.wave || 0), cfg.diff || 'x'));
    const n = Math.max(1, Math.min(Math.floor(k * db.specials.maxShare), 3, k - 1));
    const off = r2.int ? r2.int(db.enemyList.length) : Math.floor(r2.next() * db.enemyList.length);
    const order = picked.map((_, i) => i).sort((a, b) => picked[a].c - picked[b].c);   // đổi các suất nhỏ trước, giữ quân mạnh nhất
    for (let j = 0; j < n; j++) { spIdx.add(order[j]); spPick[order[j]] = db.enemyList[(off + j) % db.enemyList.length]; }
  }
  picked.forEach((p, i) => { p.special = spIdx.has(i) ? spPick[i] : null; });
  picked.forEach((p, i) => specs.push(p.special ? mkSpecial(db, p.special, p.c, slots[i].col, slots[i].depth) : mkSpec(p.def, p.scale, slots[i].col, slots[i].depth)));
  if (bossSpec) specs.push(bossSpec);
  const crSum = specs.reduce((a, s) => a + (s.boss ? s.cr : s.crEff ?? db.units[s.defId].cr * s.scale), 0);
  return { specs, budget, crSum, type, dominant, tutorial: cfg.mode !== 'endless' && isTutorial(db, cfg.stageNo, cfg.diff) };
}
