// Bàn cờ người chơi 4×3 (12 ô, mở dần): mua / bán / ghép / hoán đổi / đặt quân.
import { unitValue } from './formulas.js';

export class Board {
  constructor(db, openCount) {
    this.db = db;
    this.cols = db.rules.board.cols;
    this.rows = db.rules.board.rows;
    this.openOrder = db.rules.board.openOrder;
    this.cells = new Array(this.cols * this.rows).fill(null);
    this.uid = 1;
    this.setOpen(openCount);
  }
  setOpen(n) {
    this.openCount = Math.max(0, Math.min(this.cells.length, n));
    this.openSet = new Set(this.openOrder.slice(0, this.openCount));
  }
  isOpen(i) { return this.openSet.has(i); }
  col(i) { return i % this.cols; }
  row(i) { return Math.floor(i / this.cols); } // row 0 = hàng đầu (sát địch)
  def(i) { return this.cells[i] ? this.db.units[this.cells[i].defId] : null; }
  units() { const out = []; this.cells.forEach((c, i) => { if (c) out.push({ i, ...c, def: this.db.units[c.defId] }); }); return out; }
  emptyCells() { return this.openOrder.slice(0, this.openCount).filter((i) => !this.cells[i]); }
  freeCount() { return this.emptyCells().length; }

  // Vai trò: tank xếp hàng đầu, còn lại xếp hàng sau
  roleDepthOrder(def) {
    if (def.main === 'earth' || def.id === 'wood') return [0, 1, 2];
    if (def.id === 'lava' || def.id === 'sand') return [1, 0, 2];
    return [2, 1, 0];
  }
  autoCell(def) {
    const empties = this.emptyCells();
    if (!empties.length) return -1;
    const colPref = [1, 2, 0, 3];
    for (const r of this.roleDepthOrder(def)) {
      for (const c of colPref) {
        const i = r * this.cols + c;
        if (empties.includes(i)) return i;
      }
    }
    return empties[0];
  }
  place(defId, cell, star = 0) {
    if (cell == null || cell < 0) cell = this.autoCell(this.db.units[defId]);
    if (cell < 0 || !this.isOpen(cell) || this.cells[cell]) return -1;
    this.cells[cell] = { uid: this.uid++, defId, star };
    return cell;
  }
  buy(element, cell) { return this.place(`${element}_1`, cell); }

  // Ghép: trả về { result } hoặc null
  mergeResult(i, j) {
    if (i === j) return null;
    const a = this.def(i), b = this.def(j);
    if (!a || !b) return null;
    if (a.id === b.id && a.tier <= 3 && a.elements.length === 1) return { result: `${a.main}_${a.tier + 1}`, kind: 'tier' };
    if (a.tier === 3 && b.tier === 3 && a.elements.length === 1 && b.elements.length === 1 && a.main !== b.main) {
      const r = this.db.recipes[[a.main, b.main].sort().join('|')];
      if (r) return { result: r.result, kind: 'hybrid' };
    }
    return null;
  }
  merge(from, to) {
    const m = this.mergeResult(from, to);
    if (!m) return null;
    this.cells[from] = null;
    this.cells[to] = { uid: this.uid++, defId: m.result };
    return m;
  }
  swap(i, j) { const t = this.cells[i]; this.cells[i] = this.cells[j]; this.cells[j] = t; }
  move(i, j) { this.cells[j] = this.cells[i]; this.cells[i] = null; }
  sellValue(i) { const d = this.def(i); return d ? Math.floor(unitValue(this.db, d) * (this.refund ?? this.db.rules.board.sellRefund)) : 0; }
  sell(i) { const v = this.sellValue(i); this.cells[i] = null; return v; }

  // Thao tác kéo-thả: from -> to. Trả về { type, ... }
  drop(from, to) {
    if (from === to || !this.cells[from]) return { type: 'none' };
    if (!this.isOpen(to)) return { type: 'locked' };
    if (!this.cells[to]) { this.move(from, to); return { type: 'move' }; }
    const m = this.merge(from, to);
    if (m) return { type: 'merge', cell: to, ...m };
    this.swap(from, to);
    return { type: 'swap' };
  }
  anyMerge() {
    const idx = this.cells.map((c, i) => (c ? i : -1)).filter((i) => i >= 0);
    for (const i of idx) for (const j of idx) if (i < j && this.mergeResult(i, j)) return [i, j];
    return null;
  }
  snapshot() { return this.cells.map((c) => (c ? { ...c } : null)); }
}
