// Thử thách ngày: tỷ lệ đạt 1/2/3 sao của bot theo meta. node scripts/sim-daily.mjs [--scale 1.6]
import { loadDB } from './node-data.mjs';
import { Run } from '../www/js/core/run.js';
import { botPrep } from '../www/js/core/bot.js';
import { dailyFor, metaFromMult } from '../www/js/core/formulas.js';
const a = process.argv.slice(2); const g = (n, d) => { const i = a.indexOf(n); return i >= 0 ? a[i + 1] : d; };
const db = loadDB(); if (g('--scale')) db.rules.endless.daily.waveScale = Number(g('--scale'));
const D = db.rules.endless.daily;
function play(day, mult) {
  const cfg = dailyFor(db, day);
  const run = new Run(db, { mode: 'endless', meta: metaFromMult(db, mult), daily: cfg });
  const pol = { kind: 'naive', focus: cfg.elements, hybrid: true };
  while (run.waveNo < cfg.maxWaves) { run.startNextWave(); botPrep(run, pol); run.runBattleHeadless(); if (run.phase === 'lost') break; }
  return run.wavesWon;
}
for (const m of [1.0, 1.3, 1.68]) {
  const w = []; for (let d = 0; d < 60; d++) w.push(play(20000 + d, m));
  const st = (n) => Math.round(w.filter((x) => x >= n).length / w.length * 100);
  console.log(`meta ×${m}: ★1(≥${D.stars[0]}) ${st(D.stars[0])}% · ★2(≥${D.stars[1]}) ${st(D.stars[1])}% · ★3(${D.stars[2]}) ${st(D.stars[2])}% | trung vị ${w.sort((x, y) => x - y)[30]}`);
}
