// Chụp hiệu ứng ghép hybrid (3 khung) và hybrid đang đánh nhau.
import { launch, sleep, shot } from './ui-test.mjs';
const t = await launch(); const { page } = t;
const orient = process.argv[2] || 'portrait';
const [w, h] = orient === 'portrait' ? [540, 960] : [960, 540];
await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
await page.evaluate(async (o) => { const ST = await import('./js/game/state.js'); ST.S.settings.orient = o; ST.S.login.pending = false; ST.S.settings.autostart = false; (await import('./js/game/dom.js')).closeAllModals(); window.__app.applyOrientation(true); }, orient);
await page.evaluate(() => window.__app.startStage('hard', 25)); await sleep(1000);
await page.evaluate(async () => { (await import('./js/game/dom.js')).closeAllModals(); const r = window.__app.battle.run; r.xu = 500; ['fire_2', 'water_3', 'earth_3', 'wind_2'].forEach((id, i) => r.board.place(id, i)); r.board.place('steam', 5); r.board.place('ice', 6); r.board.place('lava', 9); r.board.place('sand', 10); r.board.place('firestorm', 8); r.board.place('wood', 7); });
await sleep(300);
await page.evaluate(() => window.__app.battle.afterDrop({ type: 'merge', result: 'steam' }, 1, 5));
for (const [i, ms] of [[1, 120], [2, 250], [3, 400]]) { await sleep(ms); await shot(page, `hy_${orient}_merge${i}`); }
await sleep(1500);
await page.click('.fight-btn').catch(() => {}); await sleep(1100);
for (let i = 1; i <= 3; i++) { await shot(page, `hy_${orient}_fight${i}`); await sleep(350); }
console.log('ok', t.errors.slice(0, 3));
await t.browser.close(); process.exit(0);
