// Soak test tool: chạy bot vài ván, kiểm nhật ký/overlay, mô phỏng "app bị kill" rồi đọc báo cáo phiên trước. node scripts/ui-soak.mjs
import { launch, sleep } from './ui-test.mjs';
const t = await launch(); const { page } = t;
await page.setViewport({ width: 540, height: 960, deviceScaleFactor: 1 });
await page.evaluate(async () => { const ST = await import('./js/game/state.js'); ST.S.login.pending = false; ST.S.settings.autostart = false; (await import('./js/game/dom.js')).closeAllModals(); localStorage.removeItem('em_soak_v1'); });
await page.evaluate(async () => { const m = await import('./js/game/soak.js'); window.__app.soak = new m.Soak(window.__app); window.__app.soak.start(); });
await sleep(45000);
const a = await page.evaluate(() => { const s = window.__app.soak; return { active: s.active, runs: s.st.runs, best: s.st.best, errors: s.st.errors, stuck: s.st.stuck, overlay: s.ovTxt.textContent, speed: window.__app.battle.speed, logTail: s.st.log.slice(-4) }; });
console.log(JSON.stringify(a));
// mô phỏng app bị kill: KHÔNG gọi stop → báo cáo phải nói "CHƯA bấm Stop"
const rep = await page.evaluate(async () => { window.__app.soak.beat(); const m = await import('./js/game/soak.js'); return m.Soak.previousReport().split('\n').slice(0, 6).join(' | '); });
console.log('báo cáo khi chưa Stop:', rep);
await page.evaluate(() => window.__app.soak.stop());
const rep2 = await page.evaluate(async () => { const m = await import('./js/game/soak.js'); return m.Soak.previousReport().split('\n')[2]; });
console.log('sau Stop:', rep2);
console.log('lỗi console:', t.errors.length ? t.errors.slice(0, 3) : 'không');
await t.browser.close(); process.exit(0);
