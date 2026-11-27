// Bố cục cố định: hàng 1 = 4 hybrid sét (Plasma/Tesla/Magnet/Tempest), 8 ô còn lại = Lightning cấp 4.
// Cho biết (1) thắng được không nếu đã dựng xong, (2) tổng Xu cần so với Xu kiếm được tới wave cuối.
import { loadDB } from './node-data.mjs';
import { Run } from '../www/js/core/run.js';
import { stageOf, metaFromMult, mExp, waveXu, openCellsFor, unitValue } from '../www/js/core/formulas.js';
const db = loadDB();
const layouts = {
  '4 hybrid sét (hàng 1) + 8 Lightning_4': ['plasma', 'tesla', 'magnet', 'tempest', ...Array(8).fill('lightning_4')],
  '12 Lightning_4': Array(12).fill('lightning_4'),
};
const need = (ids) => ids.reduce((a, id) => a + unitValue(db, db.units[id]) + (db.units[id].elements.length > 1 ? 0 : 0), 0);
// giá trị mua thật của hybrid = 2 quân cấp 3 (mỗi quân cấp 3 = 4 lần mua)
const buyCost = db.rules.board.buyCost;
const realCost = (id) => (db.units[id].elements.length > 1 ? 8 : Math.pow(2, db.units[id].tier - 1)) * buyCost;
for (const [name, ids] of Object.entries(layouts)) {
  const cost = ids.reduce((a, id) => a + realCost(id), 0);
  console.log(`\n# ${name} — tổng giá mua ≈ ${cost} Xu`);
  for (const diff of ['easy', 'medium', 'hard']) {
    let full = 0, win = 0, afford = 0, n = 0; const winAfford = [];
    for (let s = 1; s <= 30; s++) {
      const meta = metaFromMult(db, mExp(db, diff, s));
      const open = openCellsFor(db, s);
      const run = new Run(db, { mode: 'stage', stageNo: s, diff, meta, open: 12 });
      let income = 0, ok = true;
      for (let w = 0; w < run.totalWaves; w++) income += waveXu(db, s, diff, w);
      n++; if (open >= 12) full++;
      if (income >= cost) afford++;
      run.startNextWave();
      ids.forEach((id, i) => run.board.place(id, i));
      // chỉ đánh wave CUỐI (khó nhất) để xem có thắng nếu đã dựng xong
      run.waveIdx = run.totalWaves - 2; run.startNextWave();
      ids.forEach((id, i) => { if (!run.board.cells[i]) run.board.place(id, i); });
      run.runBattleHeadless(); if (run.phase !== 'lost') win++;
      if (run.phase !== 'lost' && income >= cost) winAfford.push(s);
    }
    console.log(`${diff.padEnd(7)} thắng wave cuối (nếu dựng xong): ${win}/${n} ải | đủ Xu để dựng xong trong ải: ${afford}/${n} | cả hai: ${winAfford.length}/${n}`);
  }
}
