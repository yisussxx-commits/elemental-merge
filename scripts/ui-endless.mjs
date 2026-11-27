// Endless: nút cấp mua, mua thẳng quân cấp cao, thăng sao, anomaly. node scripts/ui-endless.mjs [portrait|landscape]
import { launch, sleep, shot } from './ui-test.mjs';
const t = await launch(); const { page } = t;
const orient = process.argv[2] || 'portrait';
const [w, h] = orient === 'portrait' ? [540, 960] : [960, 540];
await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
await page.evaluate(async (o) => { const ST = await import('./js/game/state.js'); ST.S.settings.orient = o; ST.S.login.pending = false; ST.S.settings.autostart = false; (await import('./js/game/dom.js')).closeAllModals(); window.__app.applyOrientation(true); }, orient);
await page.evaluate(() => window.__app.startEndless()); await sleep(900);
const res = await page.evaluate(async () => {
  (await import('./js/game/dom.js')).closeAllModals();
  const b = window.__app.battle, r = b.run, out = {};
  out.tierBtnVisible = getComputedStyle(b.tierBtn).display !== 'none';
  // chưa mở khóa: bấm nút cấp phải ở lại T1
  b.cycleTier(); out.afterCycleWave1 = b.buyTier;
  // nhảy tới wave 21 (đã mở khóa T4), anomaly khối 4 (wave 21–25)
  for (let i = 0; i < 20; i++) { r.startNextWave(); }
  b.refresh(); out.wave = r.waveNo; out.anomaly = r.anomaly?.id; out.first = r.anomaly?.first;
  r.xu = 1000; b.refresh();
  b.cycleTier(); b.cycleTier(); b.cycleTier(); out.tierAfter3 = b.buyTier;
  out.costLabel = b.buyBtns.fire.querySelector('.cost').textContent;
  const ok = b.buy('fire'); out.boughtT4 = ok; out.cell0 = r.board.units().map((u) => u.defId);
  const i = r.board.units()[0].i; out.canStar = r.canStar(i);
  const x0 = r.xu; b.starUpCell(i); out.starAfter = r.board.cells[i].star; out.spent = x0 - r.xu;
  b.selected = i; b.updateUnitInfo();
  out.infoText = b.info.textContent.slice(0, 90);
  return out;
});
console.log(JSON.stringify(res));
await sleep(300); await shot(page, `en_${orient}`);
// chiến đấu: anomaly áp dụng, không lỗi
await page.click('.fight-btn').catch(() => {}); await sleep(1500); await shot(page, `en_${orient}_fight`);
const fin = await page.evaluate(() => { const r = window.__app.battle.run; return { phase: r.phase, starSpec: r.battle?.units.filter((u) => u.side === 0).map((u) => u.maxHp.toFixed(0)) }; });
console.log(JSON.stringify(fin), 'lỗi console:', t.errors.length ? t.errors.slice(0, 3) : 'không');
await t.browser.close(); process.exit(0);
