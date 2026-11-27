// Mô hình kinh tế meta cho người chơi free: bao nhiêu ngày để max cả 5 hệ (71.8k Vàng + 895 Tinh chất)?
// node scripts/sim-economy.mjs [--m5 0] [--m10 1] [--rec 25:2,40:3,60:4] [--goldmult 1]
import { loadDB } from './node-data.mjs';
import { clearGold, clearEssence } from '../www/js/core/formulas.js';
const a = process.argv.slice(2); const g = (n, d) => { const i = a.indexOf(n); return i >= 0 ? a[i + 1] : d; };
const db = loadDB(); const R = db.rules, E = R.endless; if (g('--gpw')) E.goldPerWave = Number(g('--gpw'));
const m5 = g('--m5') != null ? Number(g('--m5')) : E.milestone5.essenceChoice;
const m10 = g('--m10') != null ? Number(g('--m10')) : E.milestone10.essenceChoice;
const rec = g('--rec') ? Object.fromEntries(g('--rec').split(',').map((x) => x.split(':').map(Number))) : Object.fromEntries((E.recordMilestones || []).map((r) => [r.wave, r.essenceChoice || 0]));
const needG = db.meta.gold.reduce((x, y) => x + y, 0) * 5, needE = db.meta.essence.reduce((x, y) => x + y, 0) * 5;
const mission = { g: 400, e: 6 };
const loginCycle = [100, 100, 300, 100, 100, 100, 0], loginE = [0, 0, 0, 0, 0, 0, 10];
// thứ tự mở: 30 easy -> 30 medium -> 30 hard
const order = []; for (const d of ['easy', 'medium', 'hard']) for (let n = 1; n <= 30; n++) order.push([n, d]);
function endlessRun(waves) {
  let gold = waves * E.goldPerWave, ess = 0;
  for (let m = E.milestoneEvery; m <= Math.min(waves, E.milestoneMax); m += E.milestoneEvery) ess += m % 10 === 0 ? m10 : m5;
  return { gold, ess };
}
function sim(p) {
  let G = 0, Es = 0, day = 0, fc = 0; const claimed = {}; let gd = null, ed = null;
  while (day < 400 && (gd == null || ed == null)) {
    day++;
    G += mission.g; Es += mission.e; G += loginCycle[(day - 1) % 7]; Es += loginE[(day - 1) % 7];
    for (let k = 0; k < p.stages; k++) {
      if (fc < order.length) { const [n, d] = order[fc++]; G += clearGold(db, n, d, true); Es += clearEssence(db, d, true); }
      else { G += clearGold(db, 15, p.replayDiff, false); Es += clearEssence(db, p.replayDiff, false); }
    }
    // Endless chỉ mở sau 10 ải easy đầu
    if (fc >= 10) for (let r = 0; r < p.endless; r++) {
      const w = p.wave(fc); const full = r < E.fullRewardRunsPerDay; const e = endlessRun(w); const k = full ? 1 : E.extraRunPct;
      G += e.gold * k; Es += e.ess * k;
      if (r === 0) for (const [rw, re] of Object.entries(rec)) if (w >= rw && !claimed[rw]) { claimed[rw] = 1; Es += re; }
    }
    if (gd == null && G >= needG) gd = day; if (ed == null && Es >= needE) ed = day;
  }
  return { gold: gd, ess: ed, max: Math.max(gd ?? 999, ed ?? 999) };
}
const players = {
  'ít chơi (1 buổi: 2 ải + 1 Endless)': { stages: 2, endless: 1, wave: (fc) => Math.min(30, 12 + fc / 4), replayDiff: 'hard' },
  'đều (3 ải + 3 Endless)': { stages: 3, endless: 3, wave: (fc) => Math.min(36, 14 + fc / 3), replayDiff: 'hard' },
  'cày nhiều (6 ải + 6 Endless)': { stages: 6, endless: 6, wave: (fc) => Math.min(40, 16 + fc / 3), replayDiff: 'hard' },
};
console.log(`Cần: ${needG} Vàng, ${needE} Tinh chất | Endless Tinh chất: mốc5=${m5}, mốc10=${m10}, kỷ lục=${JSON.stringify(rec)}`);
for (const [name, p] of Object.entries(players)) { const r = sim(p); console.log(`  ${name.padEnd(40)} đủ Vàng sau ${r.gold} ngày · đủ Tinh chất sau ${r.ess} ngày → MAX sau ${r.max} ngày`); }
