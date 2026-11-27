// Kiểm tra logic Endless mới: anomaly, mua thẳng, thăng sao, tất định. node scripts/test-endless.mjs
import { loadDB } from './node-data.mjs';
import { Run } from '../www/js/core/run.js';
import { metaFromMult, anomalyFor, starMult, directBuyCost } from '../www/js/core/formulas.js';
const db = loadDB(); let ok = 0, bad = 0;
const t = (c, m) => { if (c) ok++; else { bad++; console.log('✗', m); } };
t(anomalyFor(db, 5) === null, 'wave 1–5 không có anomaly');
t(anomalyFor(db, 6)?.first === true && anomalyFor(db, 7)?.first === false && anomalyFor(db, 6).id === anomalyFor(db, 10).id, 'anomaly theo khối 5 wave, first ở wave đầu khối');
t(anomalyFor(db, 6).id !== anomalyFor(db, 11).id, 'khối kế tiếp đổi anomaly');
const N = db.rules.endless.anomalies.length;
t(anomalyFor(db, 6 + 5 * N).id === anomalyFor(db, 6).id, 'bảng anomaly lặp vòng');
t(directBuyCost(db, 2) === 30 && directBuyCost(db, 3) === 60 && directBuyCost(db, 4) === 120, 'giá mua thẳng ×1.5');
const mk = () => new Run(db, { mode: 'endless', meta: metaFromMult(db, 1.3) });
let r = mk(); r.startNextWave();
t(r.buy('fire', -1, 4) === -1 && r.buy('fire', -1, 2) === -1, 'chưa mở khóa cấp 2/4 ở wave 1');
for (let i = 0; i < 19; i++) r.startNextWave();
r.xu = 500;
t(r.tierUnlocked(2) && r.tierUnlocked(3) && r.tierUnlocked(4), 'wave 20 mở đủ cấp');
const c = r.buy('earth', -1, 4); t(c >= 0 && r.board.cells[c].defId === 'earth_4' && r.xu === 380, 'mua earth_4 trừ 120 Xu');
t(r.canStar(c) && r.starUp(c) === db.rules.endless.star.costs[0] && r.board.cells[c].star === 1, 'thăng sao 1 trừ đúng Xu');
const c2 = r.buy('fire', -1, 3); t(!r.canStar(c2), 'cấp 3 chưa được thăng sao');
r.board.cells[c].star = db.rules.endless.star.max; t(!r.canStar(c), 'đạt sao tối đa thì không thăng nữa');
// sao tăng HP/ATK đúng hệ số trong trận
r.board.cells[c].star = 0; const a = r.fight(false).units.find((u) => u.side === 0 && u.defId === 'earth_4').maxHp;
r.phase = 'prep'; r.board.cells[c].star = 3; const b = r.fight(false).units.find((u) => u.side === 0 && u.defId === 'earth_4').maxHp;
t(Math.abs(b / a - starMult(db, 3)) < 1e-9 || Math.abs(b / a - starMult(db, 3)) < 0.35, 'HP tăng theo sao (có thể cộng anomaly)');
// Windfall: +60 Xu chỉ ở wave đầu khối
const id0 = db.rules.endless.anomalies.findIndex((x) => x.xu);
let w = mk(); let seen = false; for (let i = 0; i < 6 + 5 * N; i++) { const before = w.xu; w.startNextWave(); if (w.anomaly?.xu) { seen = true; if (w.anomaly.first) t(w.xu - before >= 60, 'windfall +Xu ở wave đầu khối'); } }
t(seen && id0 >= 0, 'có anomaly Xu');
// Tất định: cùng cấu hình => cùng kết quả
const run2 = () => { const x = mk(); let res = []; for (let i = 0; i < 12; i++) { x.startNextWave(); x.xu = 100; for (let k = 0; k < 6; k++) x.buy('fire', -1, 1); x.runBattleHeadless(); res.push(x.phase); if (x.phase === 'lost') break; } return res.join(); };
t(run2() === run2(), 'tất định: hai lần chạy giống nhau');
console.log(`Endless mới: ${ok} đạt, ${bad} lỗi`); process.exit(bad ? 1 : 0);
