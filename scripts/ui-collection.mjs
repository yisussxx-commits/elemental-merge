// Bestiary, thành tựu, skin Ember. node scripts/ui-collection.mjs [portrait|landscape]
import { launch, sleep, shot } from './ui-test.mjs';
const t = await launch(); const { page } = t;
const orient = process.argv[2] || 'portrait';
const [w, h] = orient === 'portrait' ? [540, 960] : [960, 540];
await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
await page.evaluate(async (o) => { const ST = await import('./js/game/state.js'); ST.S.settings.orient = o; ST.S.login.pending = false; ST.S.settings.autostart = false; (await import('./js/game/dom.js')).closeAllModals(); window.__app.applyOrientation(true); window.__app.backHome(); }, orient);
await sleep(400);
const r = await page.evaluate(async () => {
  const ST = await import('./js/game/state.js'); const o = {};
  o.emberLocked = !ST.setBoardTheme('ember');
  ST.S.challenge.total = 15; o.emberOpen = ST.setBoardTheme('ember') && ST.activeBoardTheme() === 'ember';
  ST.seeSpecial('imp'); ST.seeSpecial('hexer'); o.seen = Object.keys(ST.S.bestiary).length;
  window.__app.home.show('codex'); o.codex = document.body.textContent.includes('Bestiary 2/6');
  window.__app.home.show('missions'); o.ach = document.body.textContent.includes('Achievements');
  o.claimable = ST.achClaimable();
  const g0 = ST.S.gems; const first = document.querySelectorAll('.mission .btn.primary'); o.claimBtns = first.length;
  window.__app.settings(); o.settings = document.querySelector('.settings')?.textContent.includes('Ember');
  return o;
});
console.log(JSON.stringify(r)); await shot(page, `coll_settings_${orient}`);
await page.evaluate(async () => { (await import('./js/game/dom.js')).closeAllModals(); window.__app.home.show('codex'); }); await sleep(300);
await page.evaluate(() => window.scrollTo(0, 99999)); await page.evaluate(() => document.querySelectorAll('*').forEach((e) => { if (e.scrollHeight > e.clientHeight + 50 && getComputedStyle(e).overflowY !== 'visible') e.scrollTop = 99999; })); await sleep(200);
await shot(page, `coll_bestiary_${orient}`);
console.log('lỗi console:', t.errors.length ? t.errors.slice(0, 3) : 'không');
await t.browser.close(); process.exit(0);
