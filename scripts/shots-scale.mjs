// Chụp bố cục trận ở Portrait và Landscape để so kích thước quân/quái với ô lưới.
import { launch, sleep, shot } from './ui-test.mjs';
const t = await launch(); const { page } = t;
const tag = process.argv[2] || 'now';
for (const [orient, w, h] of [['portrait', 540, 960], ['landscape', 960, 540]]) {
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  await page.evaluate(async (o) => { const ST = await import('./js/game/state.js'); ST.S.settings.orient = o; ST.S.login.pending = false; ST.S.settings.autostart = false; document.getElementById('modal').innerHTML = ''; window.__app.applyOrientation(true); }, orient);
  await page.evaluate(() => window.__app.startStage('hard', 25)); await sleep(1100);
  await page.evaluate(() => { const r = window.__app.battle.run; r.xu = 500; const b = r.board; ['fire_1', 'water_2', 'earth_3', 'wind_4', 'wood', 'ice', 'lava', 'steam', 'sand', 'firestorm'].forEach((id, i) => { try { b.place(id, i); } catch (e) {} }); });
  await sleep(500); await shot(page, `${tag}_${orient}_prep`);
  await page.click('.fight-btn').catch(() => {}); await sleep(1500); await shot(page, `${tag}_${orient}_battle`);
  await page.evaluate(() => window.__app.backHome()); await sleep(200);
}
console.log('ok', t.errors.slice(0, 2));
await t.browser.close(); process.exit(0);
