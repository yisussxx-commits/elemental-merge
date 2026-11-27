// Tái hiện lỗi "đứng hình": mở bảng khắc chế (COUNTER ?) rồi đóng bằng chạm nền / Back, bấm FIGHT -> trận phải chạy.
// node scripts/ui-freeze.mjs
import { launch, sleep } from './ui-test.mjs';
const t = await launch(); const { page } = t;
let bad = 0;
async function scenario(name, closer) {
  await page.evaluate(async () => { const ST = await import('./js/game/state.js'); ST.S.login.pending = false; ST.S.settings.autostart = false; document.getElementById('modal').innerHTML = ''; });
  await page.evaluate(() => window.__app.startStage('easy', 3)); await sleep(1000);
  await page.evaluate(() => { window.__app.battle.run.xu = 90; });
  for (const el of ['fire', 'water', 'earth', 'wind']) { await page.click(`#buy-${el}`).catch(() => {}); await sleep(60); }
  await page.click('.counter-btn'); await sleep(250);
  await closer(); await sleep(300);
  await page.click('.fight-btn'); await sleep(2500);
  const r = await page.evaluate(() => { const b = window.__app.battle; return { t: +(b.run.battle?.t || 0).toFixed(2), paused: b.paused, phase: b.run.phase }; });
  const ok = r.t > 1;
  if (!ok) bad++;
  console.log(`${ok ? 'ĐẠT' : 'LỖI'} ${name}: thời gian trận ${r.t}s, paused=${r.paused}, phase=${r.phase}`);
  await page.evaluate(() => window.__app.backHome()); await sleep(250);
}
await scenario('đóng bằng nút Close', async () => { await page.click('.modal-box .btn.primary'); });
await scenario('đóng bằng chạm nền', async () => { await page.mouse.click(5, 5); });
await scenario('đóng bằng phím Back (Esc)', async () => { await page.keyboard.press('Escape'); });
console.log('lỗi console:', t.errors.length ? t.errors.slice(0, 3) : 'không');
await t.browser.close(); process.exit(bad ? 1 : 0);
