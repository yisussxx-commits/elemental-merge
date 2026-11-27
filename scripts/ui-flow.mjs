// Kịch bản kiểm thử: Easy ải 1 bằng thao tác chuột thật (mua, kéo-thả ghép, chiến đấu, kết quả).
import { launch, shot, sleep } from './ui-test.mjs';

const t = await launch();
const { page } = t;
const log = (...a) => console.log(...a);
const clickText = async (txt, sel = 'button') => {
  const ok = await page.evaluate((txt, sel) => { const b = [...document.querySelectorAll(sel)].find((x) => x.textContent.trim().startsWith(txt) && x.offsetParent !== null); if (b) { b.click(); return true; } return false; }, txt, sel);
  if (!ok) log('!! không thấy nút', txt);
  return ok;
};
await clickText('Claim');           // điểm danh
await sleep(300);
await clickText('Close');
await sleep(300);
await page.mouse.click(140, 400);  // ải 1 (lưới stage)
await sleep(300);
await shot(page, 'f1_sheet');
await clickText('START');
await sleep(1500);
await shot(page, 'f2_prep');
await page.click('#buy-fire'); await sleep(250);
await page.click('#buy-fire'); await sleep(250);
await shot(page, 'f3_bought');
const st = await page.evaluate(() => { const r = window.__app.battle.run; return { xu: r.xu, units: r.board.units().map((u) => [u.i, u.defId]) }; });
log('sau khi mua:', JSON.stringify(st));
// kéo-thả: đơn vị thứ nhất -> đơn vị thứ hai
const cc = (i) => [30 + (i % 4) * 120 + 58, 478 + Math.floor(i / 4) * 108 + 54];
const [a, b] = st.units.map((u) => u[0]);
const [ax, ay] = cc(a), [bx, by] = cc(b);
await page.mouse.move(ax, ay); await page.mouse.down();
for (let k = 1; k <= 8; k++) { await page.mouse.move(ax + ((bx - ax) * k) / 8, ay + ((by - ay) * k) / 8); await sleep(16); }
await shot(page, 'f4_dragging');
await page.mouse.up(); await sleep(150);
await shot(page, 'f5_merged');
log('sau ghép:', JSON.stringify(await page.evaluate(() => window.__app.battle.run.board.units().map((u) => [u.i, u.defId]))));
await page.click('#buy-fire'); await sleep(200);
await page.click('.fight-btn'); await sleep(2500);
await shot(page, 'f6_battle');
await page.evaluate(() => { window.__app.battle.speed = 3; });
for (let i = 0; i < 60; i++) {
  await sleep(500);
  const s = await page.evaluate(() => ({ ph: window.__app.battle.run.phase, w: window.__app.battle.run.waveNo, res: !!document.querySelector('.result-title') }));
  if (s.res) { log('kết quả sau', i * 0.5, 's', JSON.stringify(s)); break; }
  if (s.ph === 'prep') { log('wave tiếp: prep w', s.w); break; }
}
await sleep(1200);
await shot(page, 'f7_after');
log('errors:', t.errors.length ? t.errors : 'none');
await t.close();
