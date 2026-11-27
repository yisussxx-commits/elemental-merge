// Chụp trận có Lightning + hybrid sét (plasma/tesla/magnet/tempest): node scripts/shots-lightning.mjs [portrait|landscape]
import { launch, sleep, shot } from './ui-test.mjs';
const t = await launch(); const { page } = t;
const orient = process.argv[2] || 'portrait';
const [w, h] = orient === 'portrait' ? [540, 960] : [960, 540];
await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
await page.evaluate(async (o) => { const ST = await import('./js/game/state.js'); ST.S.settings.orient = o; ST.S.login.pending = false; ST.S.settings.autostart = false; (await import('./js/game/dom.js')).closeAllModals(); window.__app.applyOrientation(true); }, orient);
await page.evaluate(() => window.__app.startStage('hard', 25)); await sleep(1000);
await page.evaluate(async () => {
  (await import('./js/game/dom.js')).closeAllModals();
  const r = window.__app.battle.run; r.xu = 500;
  ['lightning_3', 'plasma', 'tesla', 'magnet', 'tempest', 'lightning_2', 'lightning_1'].forEach((id, i) => r.board.place(id, 4 + i));
  window.__app.battle.refresh?.();
});
await sleep(500); await shot(page, `lt_${orient}_prep`);
await page.click('.fight-btn').catch(() => {}); await sleep(1300);
for (let i = 1; i <= 3; i++) { await shot(page, `lt_${orient}_fight${i}`); await sleep(400); }
console.log('ok', t.errors.slice(0, 3));
await t.browser.close(); process.exit(0);
