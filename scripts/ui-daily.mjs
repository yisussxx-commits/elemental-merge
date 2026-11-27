// Thử thách ngày: thẻ Home, sheet, khóa hệ, kết quả + thưởng sao. node scripts/ui-daily.mjs [portrait|landscape]
import { launch, sleep, shot } from './ui-test.mjs';
const t = await launch(); const { page } = t;
const orient = process.argv[2] || 'portrait';
const [w, h] = orient === 'portrait' ? [540, 960] : [960, 540];
await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
await page.evaluate(async (o) => { const ST = await import('./js/game/state.js'); ST.S.settings.orient = o; ST.S.login.pending = false; ST.S.settings.autostart = false; ST.S.cleared.easy = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [i + 1, 1])); (await import('./js/game/dom.js')).closeAllModals(); window.__app.applyOrientation(true); window.__app.backHome(); }, orient);
await sleep(500);
const a = await page.evaluate(async () => {
  const o = {}; const ST = await import('./js/game/state.js');
  o.unlocked = ST.endlessUnlocked(); o.card = !!document.querySelector('.daily-card:not(.locked)');
  window.__app.home.dailySheet(); o.sheet = document.querySelector('.modal-box')?.textContent.slice(0, 120);
  return o;
});
console.log(JSON.stringify(a)); await shot(page, `daily_sheet_${orient}`);
await page.evaluate(async () => { (await import('./js/game/dom.js')).closeAllModals(); window.__app.startDaily(); }); await sleep(900);
const b = await page.evaluate(async () => {
  (await import('./js/game/dom.js')).closeAllModals();
  const bs = window.__app.battle, r = bs.run, o = {}; const d = r.daily;
  o.title = bs.elTitle.textContent; o.wave = bs.elWave.textContent; o.els = d.elements;
  const other = ['fire', 'water', 'earth', 'wind', 'lightning'].find((e) => !d.elements.includes(e));
  r.xu = 500; bs.refresh(); o.otherLocked = bs.buyBtns[other].classList.contains('locked-el'); o.otherBuy = r.buy(other, -1);
  o.allowedBuy = r.buy(d.elements[0], -1) >= 0;
  return o;
});
console.log(JSON.stringify(b)); await shot(page, `daily_battle_${orient}`);
// kết thúc giả: gọi thẳng màn kết quả với 12 wave → 2 sao + thưởng; lần 2 với 5 wave → không thưởng
const c = await page.evaluate(async () => {
  const ST = await import('./js/game/state.js'); const o = {}; const g0 = ST.S.gold;
  const r1 = ST.applyDailyResult(12); o.r1 = { stars: r1.stars, before: r1.before, items: r1.items.length };
  const r2 = ST.applyDailyResult(5); o.r2 = { stars: r2.stars, items: r2.items.length };
  const r3 = ST.applyDailyResult(15); o.r3 = { stars: r3.stars, before: r3.before, items: r3.items.length };
  o.goldGain = ST.S.gold - g0; o.total = ST.S.challenge.total;
  window.__app.battle.stop(); window.__app.dailyResult({ wavesWon: 15 }, null, { daily: {} });
  o.modal = document.querySelector('.modal-box')?.textContent.slice(0, 80);
  return o;
});
console.log(JSON.stringify(c)); await shot(page, `daily_result_${orient}`);
console.log('lỗi console:', t.errors.length ? t.errors.slice(0, 3) : 'không');
await t.browser.close(); process.exit(0);
