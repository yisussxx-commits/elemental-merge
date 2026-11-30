// Bấm nâng cấp khi đã cuộn xuống: vị trí cuộn phải được giữ. node scripts/ui-scroll.mjs
import { launch, sleep } from './ui-test.mjs';
const t = await launch(); const { page } = t;
await page.evaluate(async () => { const ST = await import('/js/game/state.js'); const S = ST.S; S.gold = 90000; S.essence = { fire: 99, water: 99, earth: 99, wind: 99, lightning: 99 }; ST.persist(); window.__app.home.show('upgrade'); });
await sleep(500);
const r = await page.evaluate(async () => {
  const b = document.querySelector('.home-body'); b.scrollTop = 600; const y0 = b.scrollTop;
  const btns = [...document.querySelectorAll('.up-card .btn.primary')]; const target = btns[btns.length - 1] || btns[0];
  target.click(); await new Promise((r) => setTimeout(r, 400));
  const y1 = document.querySelector('.home-body').scrollTop;
  window.__app.home.show('shop'); await new Promise((r) => setTimeout(r, 300));
  return { y0, y1, shopTop: document.querySelector('.home-body').scrollTop, n: btns.length };
});
console.log(JSON.stringify(r)); console.log(r.y0 > 0 && Math.abs(r.y1 - r.y0) < 5 && r.shopTop === 0 ? 'ĐẠT' : 'LỖI');
await t.close();
