// Boss Rush: thẻ, trận, kết quả. node scripts/ui-rush.mjs [portrait|landscape]
import { launch, sleep, shot } from './ui-test.mjs';
const t = await launch(); const { page } = t;
const orient = process.argv[2] || 'portrait';
const [w, h] = orient === 'portrait' ? [540, 960] : [960, 540];
await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
await page.evaluate(async (o) => { const ST = await import('./js/game/state.js'); ST.S.settings.orient = o; ST.S.login.pending = false; ST.S.settings.autostart = false; ST.S.cleared.easy = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [i + 1, 1])); (await import('./js/game/dom.js')).closeAllModals(); window.__app.applyOrientation(true); window.__app.backHome(); }, orient);
await sleep(400);
console.log(JSON.stringify(await page.evaluate(() => { window.__app.home.rushSheet(); return { card: !!document.querySelector('.daily-card.rush:not(.locked)'), sheet: document.querySelector('.modal-box')?.textContent.slice(0, 80) }; })));
await page.evaluate(async () => { (await import('./js/game/dom.js')).closeAllModals(); window.__app.startRush(); }); await sleep(900);
console.log(JSON.stringify(await page.evaluate(async () => {
  (await import('./js/game/dom.js')).closeAllModals();
  const b = window.__app.battle, r = b.run, o = {};
  o.title = b.elTitle.textContent; o.wave = b.elWave.textContent; o.xu = r.xu; o.boss = r.enemy.specs.some((s) => s.boss); o.t4 = r.tierUnlocked(4);
  b.buyTier = 4; r.buy('fire', -1, 4); o.bought = r.board.units().map((u) => u.defId);
  return o; })));
await shot(page, `rush_battle_${orient}`);
console.log(JSON.stringify(await page.evaluate(async () => {
  const ST = await import('./js/game/state.js'); const g0 = ST.S.gold, o = {};
  o.a = ST.applyRushResult(2).items.length; o.b = ST.applyRushResult(1).items.length; o.c = ST.applyRushResult(3).items.length; o.gold = ST.S.gold - g0;
  window.__app.battle.stop(); window.__app.rushResult({ wavesWon: 3 }); o.modal = document.querySelector('.modal-box')?.textContent.slice(0, 70); return o; })));
console.log('lỗi console:', t.errors.length ? t.errors.slice(0, 3) : 'không');
await t.browser.close(); process.exit(0);
