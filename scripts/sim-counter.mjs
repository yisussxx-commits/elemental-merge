// Thử các mức khắc chế (beat/beaten): tỉ lệ thắng lần đầu của bot naive (không biết khắc chế) vs bot counter. node scripts/sim-counter.mjs [--runs 30]
import { loadDB } from './node-data.mjs';
import { playStage } from '../www/js/core/bot.js';
const i = process.argv.indexOf('--runs'); const RUNS = i >= 0 ? Number(process.argv[i + 1]) : 30;
const db = loadDB();
const rate = (d, kind) => { let w = 0, n = 0; for (let s = 1; s <= 30; s++) for (let k = 0; k < RUNS; k++) { n++; if (playStage(db, { stageNo: s, diff: d, kind, seed: k }).win) w++; } return w / n; };
const pct = (x) => `${(x * 100).toFixed(0).padStart(3)}%`;
console.log('beat/beaten | easy naive/counter | medium naive/counter | hard naive/counter');
for (const [a, b] of [[1.25, 0.8], [1.4, 0.7], [1.5, 0.67], [1.6, 0.6]]) {
  db.counter.beat = a; db.counter.beaten = b;
  console.log(`${a}/${b} | ${['easy', 'medium', 'hard'].map((d) => `${pct(rate(d, 'naive'))}/${pct(rate(d, 'counter'))}`).join(' | ')}`);
}
