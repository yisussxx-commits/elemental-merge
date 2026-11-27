// A/B quái đặc biệt: cùng seed, ải 8–30 (nơi quái mới xuất hiện), bật vs tắt. node scripts/sim-specials.mjs [--runs 60]
import { loadDB } from './node-data.mjs';
import { playStage } from '../www/js/core/bot.js';
const i = process.argv.indexOf('--runs');
const RUNS = i >= 0 ? Number(process.argv[i + 1]) : 60;
const db = loadDB();
const saved = db.specials;
const rate = (d, kind) => {
  let w = 0, n = 0;
  for (let s = 8; s <= 30; s++) for (let k = 0; k < RUNS; k++) { n++; if (playStage(db, { stageNo: s, diff: d, kind, seed: k }).win) w++; }
  return w / n;
};
const pct = (x) => `${(x * 100).toFixed(1)}%`;
const lines = ['## A/B quái đặc biệt (ải 8–30, bot naive; "tắt" = hành vi cũ)'];
for (const d of ['easy', 'medium', 'hard']) {
  db.specials = null; const off = rate(d, 'naive');
  db.specials = saved; const on = rate(d, 'naive');
  lines.push(`- ${d.padEnd(6)}: tắt ${pct(off)} → bật ${pct(on)} (${on - off >= 0 ? '+' : ''}${((on - off) * 100).toFixed(1)} điểm)`);
}
// từng loại một (chỉ bật 1 loại), Medium
lines.push('\nTừng loại (Medium, ải 8–30, naive):');
db.specials = null; const base = rate('medium', 'naive');
for (const e of saved ? db.enemyList : []) {
  db.specials = saved; const keep = db.enemyList; db.enemyList = [e];
  const r = rate('medium', 'naive'); db.enemyList = keep;
  lines.push(`- ${e.name.padEnd(15)}: ${pct(r)} (${r - base >= 0 ? '+' : ''}${((r - base) * 100).toFixed(1)} điểm so với không có quái mới)`);
}
db.specials = saved;
console.log(lines.join('\n'));
