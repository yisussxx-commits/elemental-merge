// Mô phỏng cân bằng headless (FINAL_SPEC Mục 10). Chạy: node scripts/sim.mjs [--runs 60] [--calibrate]
import fs from 'node:fs';
import path from 'node:path';
import { loadDB, ROOT } from './node-data.mjs';
import { playStage, playEndless } from '../www/js/core/bot.js';
import { enemyBudget, waveCount, xuFactor, mExp, stageOf, metaFromMult } from '../www/js/core/formulas.js';
import { genEnemyWave } from '../www/js/core/enemy.js';
import { Battle } from '../www/js/core/battle.js';

const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(n); return i >= 0 ? (args[i + 1] && !args[i + 1].startsWith('--') ? Number(args[i + 1]) : true) : d; };
const RUNS = flag('--runs', 60);
const CAL = args.includes('--calibrate');
const db = loadDB();
const DIFFS = ['easy', 'medium', 'hard'];
const pct = (x) => (x * 100).toFixed(0).padStart(3) + '%';
const out = [];
const log = (s = '') => { console.log(s); out.push(s); };
const t0 = Date.now();

function winRate(stageNo, diff, kind, extra = {}) {
  let w = 0;
  for (let s = 0; s < RUNS; s++) if (playStage(db, { stageNo, diff, kind, seed: s, ...extra }).win) w++;
  return w / RUNS;
}

log('# Báo cáo mô phỏng cân bằng — Elemental Merge');
log(`Số lần chạy mỗi ải/cấu hình: ${RUNS}. Bot "naive" = không biết khắc chế (lần thử đầu); "counter" = dùng đúng hệ khắc chế.\n`);

// ---------- (b) tỷ lệ thắng lần đầu + (a) clear được Easy/Medium ----------
log('## (b) Tỷ lệ thắng lần đầu theo độ khó (bot naive, meta = M_exp của ải)');
const table = {};
for (const d of DIFFS) {
  const byType = { normal: [], mini: [], boss: [] };
  const all = [];
  table[d] = {};
  for (let n = 1; n <= 30; n++) {
    const p = winRate(n, d, 'naive');
    const pc = winRate(n, d, 'counter');
    table[d][n] = { naive: p, counter: pc };
    byType[stageOf(db, n).type].push(p);
    all.push(p);
  }
  const avg = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
  table[d].summary = { all: avg(all), normal: avg(byType.normal), mini: avg(byType.mini), boss: avg(byType.boss) };
  log(`- ${d.padEnd(6)}: trung bình ${pct(avg(all))} | ải thường ${pct(avg(byType.normal))} | mini-boss ${pct(avg(byType.mini))} | boss ${pct(avg(byType.boss))}`);
}
const tgt = { easy: '≥85%', medium: '55–65%', hard: '30–40%' };
const okB = {
  easy: table.easy.summary.all >= 0.85,
  medium: table.medium.summary.all >= 0.55 && table.medium.summary.all <= 0.65,
  hard: table.hard.summary.all >= 0.3 && table.hard.summary.all <= 0.4,
};
log('\nĐối chiếu mục tiêu: ' + DIFFS.map((d) => `${d} ${pct(table[d].summary.all)} (mục tiêu ${tgt[d]}) ${okB[d] ? 'ĐẠT' : 'LỆCH'}`).join(' · '));

log('\n## (a)/(b2) Sau 3 lần thử có khắc chế đúng (bot counter): P(thắng ≤3 lần) = 1-(1-p)^3');
for (const d of DIFFS) {
  const p3 = [];
  for (let n = 1; n <= 30; n++) { const p = table[d][n].counter; p3.push(1 - Math.pow(1 - p, 3)); }
  const avg = p3.reduce((a, b) => a + b, 0) / 30;
  const min = Math.min(...p3);
  const low = p3.map((v, i) => [i + 1, v]).filter(([, v]) => v < 0.95).map(([i, v]) => `${i}:${pct(v)}`);
  log(`- ${d.padEnd(6)}: trung bình ${pct(avg)}, thấp nhất ${pct(min)}; ải <95%: ${low.length ? low.join(' ') : 'không'}`);
  table[d].p3 = { avg, min };
}
const okA = { easy: table.easy.p3.min >= 0.95, medium: table.medium.p3.min >= 0.95 };
log(`Tiêu chí (a) clear toàn bộ Easy + Medium không mua gì (≥95% sau 3 lần thử ở mọi ải): Easy ${okA.easy ? 'ĐẠT' : 'LỆCH'}, Medium ${okA.medium ? 'ĐẠT' : 'LỆCH'}`);
log('Hard sau 3 lần thử: mục tiêu ≥70% → ' + (table.hard.p3.avg >= 0.7 ? 'ĐẠT' : 'LỆCH') + ` (trung bình ${pct(table.hard.p3.avg)})`);

// ---------- (c) CR địch so với công thức ----------
log('\n## (c) CR địch dựng ra so với ngân sách công thức (mọi ải, mọi wave, 3 độ khó)');
let maxDev = 0, cnt = 0;
for (const d of DIFFS) for (let n = 1; n <= 30; n++) for (let w = 0; w < waveCount(db, n, d); w++) {
  const g = genEnemyWave(db, { mode: 'stage', stageNo: n, diff: d, wave: w });
  const dev = Math.abs(g.crSum / g.budget - 1);
  maxDev = Math.max(maxDev, dev); cnt++;
}
log(`- Lệch tối đa ${(maxDev * 100).toFixed(2)}% trên ${cnt} wave → ${maxDev <= 0.1 ? 'ĐẠT (≤10%)' : 'LỆCH'}`);
const sample = { 1: [411, 619, 853], 10: [509, 759, 1035], 20: [626, 924, 1247], 30: [753, 1099, 1470] };
let sdev = 0;
for (const n of [1, 10, 20, 30]) {
  DIFFS.forEach((d, k) => {
    const v = (150 * xuFactor(db, n)) / 10 * 36 * 1.08 * mExp(db, d, n) * db.rules.difficulty[d].R;
    sdev = Math.max(sdev, Math.abs(v - sample[n][k]));
  });
}
log(`- Đối chiếu bảng mẫu Mục 6 (ải thường, wave cuối): sai lệch tuyệt đối tối đa ${sdev.toFixed(1)} CR so với 12 giá trị trong spec.`);
// kiểm tra bất biến CR theo cấp
let invMax = 0;
for (const e of ['fire', 'water', 'earth', 'wind', 'lightning']) for (let t = 1; t <= 4; t++) invMax = Math.max(invMax, Math.abs(db.units[`${e}_${t}`].cr / (36 * Math.pow(2.2, t - 1)) - 1));
let hybMax = 0;
for (const h of ['wood', 'ice', 'lava', 'firestorm', 'steam', 'sand']) hybMax = Math.max(hybMax, Math.abs(db.units[h].cr / 421 - 1));
log(`- Bất biến CR đơn vị: lệch tối đa so với 36×2.2^(t−1) = ${(invMax * 100).toFixed(1)}% (cho phép ±5% ở cấp 1; cấp cao dùng chung công thức); hệ lai so với 421 = ${(hybMax * 100).toFixed(1)}% (cho phép ±8%).`);

// ---------- (d) đội đơn hệ vs Boss Hard khi meta thấp hơn kỳ vọng 15% ----------
log('\n## (d) Đội đơn hệ vs Boss Hard (ải 10/20/30), meta = 85% kỳ vọng');
let dFail = false;
for (const n of [10, 20, 30]) {
  const row = [];
  for (const el of ['fire', 'water', 'earth', 'wind', 'lightning']) {
    let w = 0;
    for (let s = 0; s < RUNS; s++) {
      const m = 1 + (mExp(db, 'hard', n) - 1) * 0.85; // meta thấp hơn 15% (so với mức tăng kỳ vọng)
      if (playStage(db, { stageNo: n, diff: 'hard', kind: 'mono', element: el, seed: s, mult: m }).win) w++;
    }
    row.push(`${el} ${pct(w / RUNS)}`);
    if (w > 0) dFail = true;
  }
  log(`- Ải ${n} Hard: ${row.join(' · ')}`);
}
log(`Tiêu chí (d) không đội đơn hệ nào thắng Boss Hard: ${dFail ? 'LỆCH (có đội thắng được)' : 'ĐẠT'}`);

// ---------- (e) cân bằng giữa các hệ: cùng CR thì phải ngang sức ----------
log('\n## (e) Cân bằng giữa 4 hệ (6 quân cấp 1 mỗi bên, TẮT khắc chế): số trận thắng của mỗi hệ trước 3 hệ còn lại');
function mkArmy(d0, el, n, side) {
  const d = d0.units[`${el}_1`];
  const slots = [[1, 0], [2, 0], [0, 0], [3, 0], [1, 1], [2, 1]];
  return slots.slice(0, n).map(([c, dp]) => ({ side, col: c, depth: dp, defId: d.id, name: d.name, elements: d.elements, main: d.main, skill: d.skill, tier: 1, hp: d.hp, atk: d.atk, as: d.as, lv: {} }));
}
function neutral(dbx) {
  const saved = dbx.counter;
  dbx.counter = { ...saved, beat: 1, beaten: 1 };
  const EL = ['fire', 'water', 'earth', 'wind', 'lightning'];
  const wins = {}, margin = {};
  for (const x of EL) {
    wins[x] = 0; margin[x] = [];
    for (const y of EL) if (x !== y) {
      const b = new Battle(dbx, [...mkArmy(dbx, x, 6, 0), ...mkArmy(dbx, y, 6, 1)], { emit: false, maxTime: 120 });
      while (!b.over) b.step();
      if (b.winner === 0) wins[x]++;
      const hp = b.alive(b.winner).reduce((a, u) => a + u.hp, 0) / b.units.filter((u) => u.side === b.winner).reduce((a, u) => a + u.maxHp, 0);
      margin[x].push(b.winner === 0 ? hp : -hp);
    }
  }
  dbx.counter = saved;
  return { wins, margin };
}
const n0 = neutral(db);
log('- Spec hiện tại: ' + Object.entries(n0.wins).map(([k, v]) => `${k} ${v}/3`).join(' · ') + '  (lý tưởng: mỗi hệ ~1.5/3; nếu có hệ 0/3 = hệ đó yếu hơn CR danh nghĩa)');
const weak = Object.entries(n0.wins).filter(([, v]) => v === 0).map(([k]) => k);
log(`- Hệ yếu hơn CR danh nghĩa: ${weak.length ? weak.join(', ') : 'không'}`);
if (weak.includes('water')) {
  log('- Nguyên nhân: công thức CR cộng giá trị hồi (c0=0.5) quá cao; thực tế hồi bị trần 8% maxHP/giây/quân và chỉ hồi 1 mục tiêu nên giá trị thật ≈ c0 0.23.');
  const trial = (name, mutate) => {
    const d2 = loadDB();
    mutate(d2);
    const nn = neutral(d2);
    let wc = 0, tc = 0;
    for (const n of [3, 5, 6, 7, 13, 15, 16, 17, 23, 25, 26, 27]) for (let s = 0; s < Math.max(15, Math.floor(RUNS / 2)); s++) { if (playStage(d2, { stageNo: n, diff: 'medium', kind: 'counter', seed: s }).win) wc++; tc++; }
    log(`  - ${name}: thắng đối đầu ${Object.entries(nn.wins).map(([k, v]) => `${k} ${v}`).join(' ')} | bot counter Medium thắng lần đầu ${pct(wc / tc)}`);
  };
  log('- Thử nghiệm phương án sửa (CHƯA áp dụng vào data):');
  trial('Gốc', () => {});
  trial('A. Nước HP/ATK ×1.10 (CR cấp 1: 35.9→39.5)', (d2) => { for (let t = 1; t <= 4; t++) { const u = d2.units[`water_${t}`]; u.hp *= 1.1; u.atk *= 1.1; u.cr *= 1.1; } });
  trial('B. Nước hồi mỗi 1.5s thay vì 3s', (d2) => { d2.rules.skills = { waterHealCoef: 1.5, waterHealEvery: 1.5 }; });
  trial('C. Nước hồi ×2 lượng (1.5→3.0×ATK) — bị trần 8%/giây chặn', (d2) => { d2.rules.skills = { waterHealCoef: 3.0, waterHealEvery: 3 }; });
}

// ---------- Endless ----------
log('\n## Endless (bot meta tối đa ×1.68, 12 ô)');
for (const kind of ['naive', 'counter']) {
  const ws = [];
  for (let s = 0; s < Math.max(10, Math.floor(RUNS / 3)); s++) ws.push(playEndless(db, { seed: s, kind }).wave);
  ws.sort((a, b) => a - b);
  log(`- ${kind}: wave đạt được trung vị ${ws[Math.floor(ws.length / 2)]} (min ${ws[0]}, max ${ws[ws.length - 1]}); spec kỳ vọng ~45–55.`);
}

// ---------- hiệu chuẩn R ----------
const cal = {};
if (CAL) {
  log('\n## Gợi ý hiệu chuẩn R (bisect để thắng lần đầu ≈ giữa dải mục tiêu; KHÔNG tự áp dụng)');
  const mid = { easy: 0.9, medium: 0.6, hard: 0.35 };
  for (const d of DIFFS) {
    const orig = db.rules.difficulty[d].R;
    let lo = 0.3, hi = 2.0;
    for (let k = 0; k < 9; k++) {
      const R = (lo + hi) / 2;
      db.rules.difficulty[d].R = R;
      let w = 0, tot = 0;
      for (let n = 3; n <= 30; n += 3) for (let s = 0; s < 20; s++) { if (playStage(db, { stageNo: n, diff: d, kind: 'naive', seed: s }).win) w++; tot++; }
      if (w / tot > mid[d]) lo = R; else hi = R;
    }
    db.rules.difficulty[d].R = orig;
    cal[d] = Number(((lo + hi) / 2).toFixed(2));
    log(`- ${d}: R hiện tại ${orig} → R gợi ý ${cal[d]} (để thắng lần đầu ≈ ${pct(mid[d])})`);
  }
}

log(`\n(Thời gian chạy: ${((Date.now() - t0) / 1000).toFixed(1)} giây)`);
fs.mkdirSync(path.join(ROOT, 'build'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'build', 'SIM_REPORT.md'), out.join('\n') + '\n');
fs.writeFileSync(path.join(ROOT, 'build', 'sim-report.json'), JSON.stringify({ runs: RUNS, table, okA, okB, maxDev, calibration: cal }, null, 1));
