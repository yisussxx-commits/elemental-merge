// Đội 2 hệ cố định (có hybrid): node scripts/sim-pair.mjs fire lightning
import { loadDB } from './node-data.mjs';
import { Run } from '../www/js/core/run.js';
import { botPrep } from '../www/js/core/bot.js';
import { stageOf, metaFromMult, mExp } from '../www/js/core/formulas.js';
const [a = 'fire', b = 'lightning'] = process.argv.slice(2);
const db = loadDB();
function play(stageNo, diff, focus) {
  const meta = metaFromMult(db, mExp(db, diff, stageNo));
  const run = new Run(db, { mode: 'stage', stageNo, diff, meta });
  const pol = { kind: 'naive', focus, hybrid: true };
  while (run.waveNo < run.totalWaves) { run.startNextWave(); botPrep(run, pol); run.runBattleHeadless(); if (run.phase === 'lost') return false; }
  return true;
}
const teams = { [`${a}+${b} (hybrid)`]: [a, b], [`chỉ ${a}`]: [a], [`chỉ ${b}`]: [b] };
for (const d of ['easy', 'medium', 'hard']) {
  const row = {};
  for (const [name, f] of Object.entries(teams)) {
    let w = 0, n = 0, bw = 0, bn = 0;
    for (let s = 1; s <= 30; s++) { const boss = stageOf(db, s).type === 'boss'; const k = f.length > 1 ? 1 : 1; for (let i = 0; i < 6; i++) { const r = play(s, d, f); n++; if (r) w++; if (boss) { bn++; if (r) bw++; } } void k; }
    row[name] = `${Math.round(w / n * 100)}% (boss ${Math.round(bw / bn * 100)}%)`;
  }
  console.log(d.padEnd(7), JSON.stringify(row));
}
