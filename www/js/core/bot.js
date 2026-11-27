// Bot người chơi (dùng cho mô phỏng cân bằng và nút "Auto" ở Debug): mua/ghép theo heuristic đơn giản.
import { Run } from './run.js';
import { RNG, hashSeed } from './rng.js';
import { counterOf } from './data.js';
import { ELS, stageOf, metaFromMult, mExp, zeroMeta } from './formulas.js';

/** kind: 'naive' (không biết khắc chế) | 'counter' (đánh đúng hệ khắc chế) | 'mono' (đơn hệ) */
export function makePolicy(db, kind, rng, ctx = {}) {
  const hybridPairs = db.recipeList.map((r) => [r.idA, r.idB]);
  if (kind === 'mono') return { kind, focus: [ctx.element], hybrid: false };
  if (kind === 'counter') {
    const c = counterOf(db, ctx.dominant) || 'lightning';   // Lightning không bị khắc: bot chơi Lightning
    // chọn hệ phụ tạo được hệ lai với hệ khắc chế
    const partners = hybridPairs.filter((p) => p.includes(c)).map((p) => p.find((e) => e !== c));
    return { kind, focus: [c, rng.pick(partners)], hybrid: true };
  }
  const pair = rng.next() < 0.5 ? rng.pick(hybridPairs) : (() => { const a = rng.shuffle(ELS); return [a[0], a[1]]; })();
  return { kind: 'naive', focus: pair, hybrid: true };
}

function countDef(board, id) { return board.cells.filter((c) => c && c.defId === id).length; }

export function botPrep(run, pol) {
  const b = run.board;
  const cost = run.db.rules.board.buyCost;
  for (let it = 0; it < 400; it++) {
    // 1) ghép
    const idx = b.cells.map((c, i) => (c ? i : -1)).filter((i) => i >= 0);
    let hy = null, tier = null;
    for (const i of idx) {
      for (const j of idx) {
        if (j <= i) continue;
        const m = b.mergeResult(i, j);
        if (!m) continue;
        if (m.kind === 'hybrid') { if (pol.hybrid && !hy) hy = [i, j]; }
        else {
          const t = run.db.units[m.result].tier;
          if (!tier || t < tier.t) tier = { t, ij: [i, j] };
        }
      }
    }
    const pick = hy || (tier && tier.ij);
    if (pick) { run.drop(pick[0], pick[1]); continue; }
    // 1b) Endless: bàn gần kín => mua thẳng quân cấp cao nhất đã mở khóa (tiết kiệm ô)
    if (run.mode === 'endless' && b.freeCount() > 0 && b.freeCount() <= 2) {
      let done = false;
      for (const t of [4, 3, 2]) {
        if (!run.tierUnlocked(t) || run.xu < run.buyCostOf(t)) continue;
        const el = pol.focus[0];
        if (run.buy(el, -1, t) >= 0) { done = true; break; }
      }
      if (done) continue;
    }
    // 2) mua
    if (run.xu >= cost && b.freeCount() > 0) {
      let best = null, bestScore = -1;
      for (const e of pol.focus) {
        const ones = countDef(b, `${e}_1`);
        const total = b.units().filter((u) => u.def.elements.includes(e)).length;
        const score = (ones === 1 ? 10 : 0) + (pol.focus.length > 1 ? 5 - total * 0.5 : 0) + (pol.kind === 'counter' && e === pol.focus[0] ? 1.5 : 0);
        if (score > bestScore) { bestScore = score; best = e; }
      }
      if (run.buy(best) < 0) break;
      continue;
    }
    break;
  }
  // 3) Xu thừa (Endless): thăng sao quân dạng cuối, ưu tiên quân ít sao nhất
  if (run.mode === 'endless') {
    for (let g = 0; g < 60; g++) {
      const cand = b.units().filter((u) => run.canStar(u.i)).sort((x, y) => (x.star || 0) - (y.star || 0) || x.i - y.i);
      if (!cand.length || run.starUp(cand[0].i) < 0) break;
    }
  }
}

/** Chơi trọn 1 ải (headless). cfg: { stageNo, diff, meta?, mult?, kind, element?, seed, open? } -> { win, wavesWon, waves } */
export function playStage(db, cfg) {
  const rng = new RNG(hashSeed('bot', cfg.stageNo, cfg.diff, cfg.seed ?? 0, cfg.kind));
  const stage = stageOf(db, cfg.stageNo);
  const meta = cfg.meta || (cfg.mult ? metaFromMult(db, cfg.mult) : metaFromMult(db, mExp(db, cfg.diff, cfg.stageNo)));
  const run = new Run(db, { mode: 'stage', stageNo: cfg.stageNo, diff: cfg.diff, meta, open: cfg.open });
  const pol = makePolicy(db, cfg.kind, rng, { dominant: stage.dominant, element: cfg.element });
  let ok = true;
  while (run.waveNo < run.totalWaves) {
    run.startNextWave();
    botPrep(run, pol);
    run.runBattleHeadless();
    if (run.phase === 'lost') { ok = false; break; }
  }
  return { win: ok, wavesWon: run.wavesWon, waves: run.totalWaves, run };
}

export function playEndless(db, cfg) {
  const rng = new RNG(hashSeed('endless-bot', cfg.seed ?? 0));
  const meta = cfg.meta || metaFromMult(db, cfg.mult ?? 1.68);
  const run = new Run(db, { mode: 'endless', meta });
  const pol = makePolicy(db, cfg.kind || 'naive', rng, { dominant: 'fire', element: cfg.element });
  let guard = 0;
  while (guard++ < 200) {
    run.startNextWave();
    botPrep(run, pol);
    run.runBattleHeadless();
    if (run.phase === 'lost') break;
  }
  return { wave: run.wavesWon };
}
export { zeroMeta };
