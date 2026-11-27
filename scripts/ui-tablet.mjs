// Mô phỏng máy tính bảng 16:10 (Xiaomi Pad 6: 2880x1800 px, ~dpr 2 => 1440x900 CSS ngang / 900x1440 dọc). node scripts/ui-tablet.mjs
import { launch, shot, sleep } from './ui-test.mjs';
for (const [name, w, h, orient] of [['pad_portrait', 900, 1440, 'portrait'], ['pad_landscape', 1440, 900, 'landscape']]) {
  const t = await launch(); const { page } = t;
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  await page.evaluate(async (o) => { const ST = await import('./js/game/state.js'); ST.S.settings.orient = o; ST.S.login.pending = false; ST.persist(); window.__app.applyOrientation(true); }, orient);
  await sleep(400);
  await page.evaluate(() => { document.getElementById('modal').innerHTML = ''; });
  await shot(page, `${name}_home`);
  await page.evaluate(() => window.__app.startStage('easy', 1)); await sleep(1300);
  await page.evaluate(() => { window.__app.battle.run.xu = 80; });
  for (const el of ['fire', 'water', 'earth', 'wind']) { await page.click(`#buy-${el}`).catch(() => {}); await sleep(100); }
  await shot(page, `${name}_battle`);
  const info = await page.evaluate(() => { const a = document.getElementById('app'); const r = a.getBoundingClientRect(); return { app: [Math.round(r.width), Math.round(r.height)], win: [innerWidth, innerHeight], landscape: window.__app.landscape }; });
  console.log(name, JSON.stringify(info), 'lỗi:', t.errors.length ? t.errors.slice(0, 2) : 'không');
  await t.browser.close();
}
process.exit(0);
