// Endless với bố cục cố định, "dựng lý tưởng": mỗi wave dựng theo thứ tự ưu tiên đến khi hết Xu tích lũy (không hao, ghép hoàn hảo).
// Đây là TRẦN LÝ THUYẾT cho bố cục, không phải bot thật. node scripts/sim-endless-layout.mjs
import { loadDB } from './node-data.mjs';
import { Run } from '../www/js/core/run.js';
import { metaFromMult } from '../www/js/core/formulas.js';
const db = loadDB();
const buy = db.rules.board.buyCost;
const cost = (id) => (db.units[id].elements.length > 1 ? 8 : Math.pow(2, db.units[id].tier - 1)) * buy;
const rep = (id, n) => Array(n).fill(id);
const L = {
  '4 Wood + 8 Lightning_3': [...rep('wood', 4), ...rep('lightning_3', 8)],
  '4 Wood + 8 Fire_3': [...rep('wood', 4), ...rep('fire_3', 8)],
  '4 hybrid sét + 8 Lightning_4': ['magnet', 'plasma', 'tesla', 'tempest', ...rep('lightning_4', 8)],
  '12 Lightning_4': rep('lightning_4', 12),
  '4 Wood + 4 hybrid sét + 4 Lightning_4': [...rep('wood', 4), 'magnet', 'plasma', 'tesla', 'tempest', ...rep('lightning_4', 4)],
};
function play(order, mult) {
  const run = new Run(db, { mode: 'endless', meta: metaFromMult(db, mult) });
  let bank = 0, guard = 0;
  while (guard++ < 300) {
    run.startNextWave();
    bank += run.mode === 'endless' ? (run.waveIdx === 0 ? 60 : 45) : 0;
    run.xu = 0;
    // dựng theo ưu tiên với tổng Xu tích lũy
    let spent = 0, n = 0;
    for (const id of order) { if (spent + cost(id) > bank) break; spent += cost(id); n++; }
    for (let i = 0; i < 12; i++) run.board.cells[i] = null;
    const army = order.slice(0, n);
    // phần Xu còn dư = quân đang dựng dở (cùng hệ chính của bố cục), lấp vào ô trống theo cấp cao nhất có thể
    let left = bank - spent; const fill = order.find((x) => x.startsWith('lightning') || x.startsWith('fire')) || 'lightning_1'; const el = fill.split('_')[0];
    for (const t of [3, 2, 1]) while (left >= buy * 2 ** (t - 1) && army.length < 12) { army.push(`${el}_${t}`); left -= buy * 2 ** (t - 1); }
    army.forEach((id, i) => run.board.place(id, i));
    run.runBattleHeadless();
    if (run.phase === 'lost') break;
  }
  return run.wavesWon;
}
for (const mult of [1.0, 1.3, 1.68]) {
  console.log(`\nmeta ×${mult}:`);
  for (const [name, order] of Object.entries(L)) console.log(`  ${name.padEnd(40)} wave ${play(order, mult)}`);
}
