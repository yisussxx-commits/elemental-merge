// Chụp wave có quái đặc biệt ở cả Portrait và Landscape.
import { launch, shot, sleep } from './ui-test.mjs';
for (const [name, vw, vh, orient] of [['portrait', 540, 960, 'portrait'], ['landscape', 960, 540, 'landscape']]) {
  const t = await launch(); const { page } = t;
  await page.setViewport({ width: vw, height: vh, deviceScaleFactor: 1 });
  await page.evaluate(async (o) => { const ST = await import('./js/game/state.js'); ST.S.settings.orient = o; window.__app.applyOrientation(); }, orient);
  await page.evaluate(() => { document.getElementById('modal').innerHTML = ''; });
  // tìm 1 wave có đủ nhiều loại quái đặc biệt
  const pick = await page.evaluate(async () => {
    const { genEnemyWave } = await import('./js/core/enemy.js');
    const db = window.__app.db; let best = null;
    for (let n = 8; n <= 30; n++) for (let w = 0; w < 3; w++) { const g = genEnemyWave(db, { mode: 'stage', stageNo: n, diff: 'hard', wave: w }); const c = new Set(g.specs.filter((s) => s.special).map((s) => s.special)).size; if (!best || c > best.c) best = { n, w, c }; }
    return best;
  });
  console.log(name, 'wave chọn:', JSON.stringify(pick));
  await page.evaluate((p) => { window.__app.startStage('hard', p.n); window.__app.battle.run.waveIdx = p.w - 1; window.__app.battle.nextWave(); window.__app.battle.run.xu = 100; }, pick);
  await sleep(800);
  for (const el of ['fire', 'water', 'earth', 'wind', 'earth', 'water', 'fire', 'wind']) { await page.click(`#buy-${el}`).catch(() => {}); await sleep(100); }
  await shot(page, `special_${name}_prep`);
  await page.click('.fight-btn').catch(() => {}); await sleep(2500);
  await shot(page, `special_${name}_fight`);
  await sleep(2500);
  await shot(page, `special_${name}_fight2`);
  console.log(name, 'lỗi console:', t.errors.length ? t.errors.slice(0, 4) : 'không');
  await t.browser.close();
}
process.exit(0);
