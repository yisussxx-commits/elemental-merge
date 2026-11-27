// Endless với bot (thăng sao + mua thẳng). node scripts/sim-endless.mjs [--costs 60,90,130,190,280] [--bonus 0.12] [--growth 1.085]
import { loadDB } from './node-data.mjs';
import { playEndless } from '../www/js/core/bot.js';
const a = process.argv.slice(2); const g = (n, d) => { const i = a.indexOf(n); return i >= 0 ? a[i + 1] : d; };
const db = loadDB(); const e = db.rules.endless;
if (g('--costs')) e.star.costs = g('--costs').split(',').map(Number);
if (g('--bonus')) e.star.bonusPerStar = Number(g('--bonus'));
if (g('--growth')) e.growth = Number(g('--growth'));
if (g('--bossmult')) e.bossMult = Number(g('--bossmult'));
if (g('--p2atk')) db.bossPhase2.endless.atkMult = Number(g('--p2atk'));
if (g('--xu')) e.xuPerWave = Number(g('--xu'));
for (const m of [1.3, 1.68]) for (const kind of ['naive', 'counter']) {
  const w = []; for (let s = 0; s < 24; s++) w.push(playEndless(db, { seed: s, kind, mult: m }).wave); w.sort((x, y) => x - y);
  console.log(`meta ×${m} ${kind.padEnd(7)} median ${w[12]} (min ${w[0]}, max ${w[23]})`);
}
