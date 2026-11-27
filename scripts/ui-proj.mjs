// Chụp đạn / huy hiệu COUNTER / bảng vòng khắc chế ở Portrait + Landscape.
import { launch, shot, sleep } from './ui-test.mjs';
for (const [name, vw, vh, orient] of [['portrait', 540, 960, 'portrait'], ['landscape', 960, 540, 'landscape']]) {
  const t = await launch(); const { page } = t;
  await page.setViewport({ width: vw, height: vh, deviceScaleFactor: 1 });
  await page.evaluate(async (o) => { const ST = await import('./js/game/state.js'); ST.S.settings.orient = o; window.__app.applyOrientation(); document.getElementById('modal').innerHTML = ''; }, orient);
  await page.evaluate(() => { window.__app.startStage('medium', 2); window.__app.battle.run.xu = 100; });
  await sleep(900);
  for (const el of ['fire', 'water', 'earth', 'wind', 'fire', 'water']) { await page.click(`#buy-${el}`).catch(() => {}); await sleep(80); }
  await shot(page, `proj_${name}_prep`);
  await page.evaluate(() => window.__app.battle.counterWheel()); await sleep(300);
  await shot(page, `proj_${name}_wheel`);
  await page.evaluate(() => { document.getElementById('modal').innerHTML = ''; window.__app.battle.paused = false; });
  await page.click('.fight-btn').catch(() => {});
  for (let i = 0; i < 6; i++) { await sleep(180); await shot(page, `proj_${name}_f${i}`); }
  console.log(name, 'lỗi console:', t.errors.length ? t.errors.slice(0, 4) : 'không');
  await t.browser.close();
}
process.exit(0);
