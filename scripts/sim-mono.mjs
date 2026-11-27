// Đội đơn hệ (spam 1 nguyên tố) vs bot naive, mọi ải. node scripts/sim-mono.mjs [--runs 20]
import { loadDB } from './node-data.mjs';
import { playStage } from '../www/js/core/bot.js';
const i = process.argv.indexOf('--runs'); const RUNS = i > 0 ? +process.argv[i + 1] : 20;
const db = loadDB();
const pct = (x) => (x * 100).toFixed(0).padStart(3) + '%';
for (const d of ['easy', 'medium', 'hard']) {
  console.log(`\n${d}: ải 1-30, thắng lần đầu (naive | fire | water | earth | wind)`);
  const tot = { naive: 0, fire: 0, water: 0, earth: 0, wind: 0 }; let cnt = 0;
  const boss = { naive: 0, fire: 0, water: 0, earth: 0, wind: 0 }; let bc = 0;
  for (let n = 1; n <= 30; n++) {
    const r = {};
    for (const k of Object.keys(tot)) {
      let w = 0;
      for (let s = 0; s < RUNS; s++) {
        const o = k === 'naive' ? { kind: 'naive' } : { kind: 'mono', element: k };
        if (playStage(db, { stageNo: n, diff: d, seed: s, ...o }).win) w++;
      }
      r[k] = w / RUNS; tot[k] += r[k]; if (n % 10 === 0) boss[k] += r[k];
    }
    cnt++; if (n % 10 === 0) { bc++; console.log(`  ải ${n} (boss): ` + Object.values(r).map(pct).join(' | ')); }
  }
  console.log('  TB 30 ải:     ' + Object.values(tot).map((v) => pct(v / cnt)).join(' | '));
}
