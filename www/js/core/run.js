// Một lượt chơi (ải hoặc Endless): bàn cờ + Xu + tiến trình wave + trận đánh. Dùng chung UI / bot / mô phỏng.
import { Board } from './board.js';
import { Battle } from './battle.js';
import { genEnemyWave } from './enemy.js';
import { playerStats, waveCount, waveXu, endlessXu, openCellsFor, unitValue, zeroMeta, isTutorial, starMult, isMaxForm, starCost, directBuyCost, directBuyUnlockWave, anomalyFor, applyAnomaly } from './formulas.js';

export class Run {
  /** cfg: { mode:'stage'|'endless', stageNo, diff, meta, open?, emit? } */
  constructor(db, cfg) {
    this.db = db;
    this.cfg = cfg;
    this.mode = cfg.mode || 'stage';
    this.stageNo = cfg.stageNo || 1;
    this.diff = cfg.diff || 'easy';
    this.meta = cfg.meta || zeroMeta();
    const open = cfg.open ?? (this.mode === 'endless' ? 12 : openCellsFor(db, this.stageNo));
    this.board = new Board(db, open);
    this.waveIdx = -1;
    this.totalWaves = this.mode === 'endless' ? Infinity : waveCount(db, this.stageNo, this.diff);
    this.xu = 0;
    this.phase = 'idle'; // idle | prep | battle | won | lost | cleared
    this.enemy = null;
    this.battle = null;
    this.reinforced = false;
    this.stats = { merges: 0, tier3: 0, tier4: 0, hybrids: 0, buys: 0, sells: 0, firstTier4: false, seen: new Set() };
    this.tutorial = this.mode === 'stage' && isTutorial(db, this.stageNo, this.diff);
    this.wavesWon = 0;
    this.anomaly = null;
    this.daily = cfg.daily || null;
    this.rush = cfg.rush || null;
  }

  get waveNo() { return this.waveIdx + 1; }
  get isLastWave() { return this.mode === 'stage' ? this.waveIdx === this.totalWaves - 1 : (this.rush ? this.waveIdx === this.rush.waves.length - 1 : !!this.daily && this.waveIdx === this.daily.maxWaves - 1); }

  /** Wave 1: bán hoàn 100% (bấm nhầm không mất tiền); từ wave 2 hoàn theo luật (50%) */
  get sellRefund() { return this.waveIdx <= 0 ? (this.db.rules.board.sellRefundWave1 ?? 1) : this.db.rules.board.sellRefund; }
  startNextWave() {
    this.waveIdx++;
    this.board.refund = this.sellRefund;
    this.xu += this.rush ? this.rush.xu[this.waveIdx] : this.mode === 'endless' ? endlessXu(this.db, this.waveIdx) + (this.daily && this.waveIdx === 0 ? (this.db.rules.endless.daily.xuBonus || 0) : 0) : waveXu(this.db, this.stageNo, this.diff, this.waveIdx);
    this.enemy = genEnemyWave(this.db, this.mode === 'endless'
      ? { mode: 'endless', endlessWave: this.rush ? this.rush.waves[this.waveIdx] : 1 + Math.floor(this.waveIdx * (this.daily ? this.daily.waveScale : 1)) }
      : { mode: 'stage', stageNo: this.stageNo, diff: this.diff, wave: this.waveIdx });
    this.battle = null;
    this.anomaly = this.rush ? null : this.daily ? { ...this.db.rules.endless.anomalies.find((a) => a.id === this.daily.anomalyId), first: this.waveIdx === 0 }
      : this.mode === 'endless' ? anomalyFor(this.db, this.waveIdx + 1) : null;
    if (this.anomaly?.first && this.anomaly.xu) this.xu += this.anomaly.xu;
    this.phase = 'prep';
  }

  // ----- thao tác ở pha chuẩn bị -----
  /** tier>1 chỉ ở Endless, mở khóa theo số wave; giá = giá cấp 1 × 2^(tier-1) × premium */
  tierUnlocked(tier) { return tier <= 1 || !!this.rush || (this.mode === 'endless' && this.waveNo >= directBuyUnlockWave(this.db, tier)); }
  buyCostOf(tier = 1) { return tier <= 1 ? this.db.rules.board.buyCost : directBuyCost(this.db, tier); }
  buy(element, cell, tier = 1) {
    const cost = this.buyCostOf(tier);
    if (this.daily && !this.daily.elements.includes(element)) return -1;
    if (this.phase !== 'prep' || this.xu < cost || !this.tierUnlocked(tier)) return -1;
    const c = this.board.place(`${element}_${tier}`, cell);
    if (c < 0) return -1;
    this.xu -= cost;
    this.stats.buys++;
    this.stats.seen.add(`${element}_${tier}`);
    return c;
  }
  /** Thăng sao 1 quân dạng cuối (Endless). Trả về chi phí đã trả, hoặc -1 */
  canStar(cell) { const c = this.board.cells[cell]; return this.mode === 'endless' && !!c && isMaxForm(this.board.def(cell)) && starCost(this.db, c.star || 0) != null; }
  starUp(cell) {
    if (this.phase !== 'prep' || !this.canStar(cell)) return -1;
    const c = this.board.cells[cell], cost = starCost(this.db, c.star || 0);
    if (this.xu < cost) return -1;
    this.xu -= cost; c.star = (c.star || 0) + 1;
    return cost;
  }
  drop(from, to) {
    const r = this.board.drop(from, to);
    if (r.type === 'merge') this.noteMerge(r.result);
    return r;
  }
  noteMerge(defId) {
    const d = this.db.units[defId];
    this.stats.merges++;
    this.stats.seen.add(defId);
    if (d.tier >= 3) this.stats.tier3++;
    if (d.tier >= 4) { this.stats.tier4++; if (!this.stats.firstTier4) this.stats.firstTier4 = true; }
    if (d.elements.length > 1) this.stats.hybrids++;
  }
  sell(cell) {
    if (this.phase !== 'prep' || !this.board.cells[cell]) return 0;
    const v = this.board.sell(cell);
    this.xu += v;
    this.stats.sells++;
    return v;
  }
  armyCount() { return this.board.units().length; }

  // ----- chiến đấu -----
  fight(emit = false) {
    const specs = [];
    for (const u of this.board.units()) {
      const st = playerStats(this.db, u.defId, this.meta);
      const sm = starMult(this.db, u.star);
      st.hp *= sm; st.atk *= sm;
      const d = u.def;
      specs.push({
        side: 0, col: this.board.col(u.i), depth: this.board.row(u.i), defId: d.id, name: d.name, elements: d.elements, main: d.main,
        skill: d.skill, tier: d.tier, hp: st.hp, atk: st.atk, as: st.as, lv: st.lv, cell: u.i, boardUid: u.uid, star: u.star || 0,
      });
    }
    for (const s of this.enemy.specs) specs.push({ ...s });
    for (const s of specs) applyAnomaly(this.anomaly, s);
    this.battle = new Battle(this.db, specs, { emit: emit || this.cfg.emit });
    this.battle.units.forEach((u, i) => { u.spec = specs[i]; }); // UI cần spec gốc (ô lưới, sprite)
    this.phase = 'battle';
    return this.battle;
  }
  // chạy 1 bước; trả về true nếu trận vừa kết thúc
  tick() {
    const b = this.battle;
    b.step();
    if (!b.over) return false;
    if (b.winner === 0) {
      this.wavesWon++;
      if (this.isLastWave) this.phase = 'cleared';
      else this.phase = 'won';
    } else this.phase = 'lost';
    return true;
  }
  runBattleHeadless() {
    this.fight(false);
    let guard = 0;
    while (!this.battle.over && guard++ < 5000) this.tick();
    return this.phase;
  }
  // Tăng viện: tặng 1 quân cấp 3 hệ khắc chế vào ô trống, chơi lại wave vừa thua
  reinforce(element) {
    if (this.reinforced || this.phase !== 'lost') return -1;
    const id = `${element}_${this.db.rules.rewards.reinforceTier}`;
    const c = this.board.place(id, -1);
    if (c < 0) return -1;
    this.reinforced = true;
    this.noteMerge(id);
    this.stats.merges--; // quân tặng không tính là lần ghép
    this.phase = 'prep';
    this.battle = null;
    return c;
  }
  totalValue() { return this.board.units().reduce((a, u) => a + unitValue(this.db, u.def), 0); }
}
