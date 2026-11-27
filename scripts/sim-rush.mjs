// Boss Rush: bot đi qua 3 boss liên tiếp. node scripts/sim-rush.mjs --xu 500,350,350 --waves 10,20,30
import { loadDB } from './node-data.mjs';
import { Run } from '../www/js/core/run.js';
import { botPrep } from '../www/js/core/bot.js';
import { metaFromMult } from '../www/js/core/formulas.js';
const a = process.argv.slice(2); const g = (n, d) => { const i = a.indexOf(n); return i >= 0 ? a[i + 1] : d; };
const db = loadDB();
const waves = g('--waves', '10,20,30').split(',').map(Number), xu = g('--xu', '500,350,350').split(',').map(Number);
for (const m of [1.0, 1.3, 1.68]) {
  const res = [];
  for (const el of [null]) {
    const run = new Run(db, { mode: 'endless', meta: metaFromMult(db, m), rush: { waves, xu } });
    const pol = { kind: 'naive', focus: ['fire', 'water', 'earth', 'wind', 'lightning'], hybrid: true };
    while (run.waveNo < waves.length) { run.startNextWave(); botPrep(run, pol); run.runBattleHeadless(); if (run.phase === 'lost') break; }
    res.push(run.wavesWon);
  }
  console.log(`meta ×${m}: bosses beaten ${res[0]}/${waves.length}`);
}
