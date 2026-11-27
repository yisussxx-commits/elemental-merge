// Fuzz thao tác: sau mọi chuỗi bấm, khi không còn hộp thoại mở thì trận phải chạy (không treo).
import { launch, sleep } from './ui-test.mjs';
const t = await launch(); const { page } = t;
let seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
let bad = 0;
const acts = {
  counter: () => page.click('.counter-btn').catch(() => {}),
  esc: () => page.keyboard.press('Escape'),
  backdrop: () => page.mouse.click(4, 4),
  pause: () => page.click('.hud-btn:not(.speed)').catch(() => {}),
  speed: () => page.click('.hud-btn.speed').catch(() => {}),
  fight: () => page.click('.fight-btn').catch(() => {}),
  buy: () => page.click(`#buy-${['fire', 'water', 'earth', 'wind'][Math.floor(rnd() * 4)]}`).catch(() => {}),
  resume: () => page.evaluate(() => { const b = [...document.querySelectorAll('.modal-box .btn.primary')].find((x) => /resume/i.test(x.textContent)); b?.click(); }),
  close: () => page.evaluate(() => { const b = [...document.querySelectorAll('.modal-box .btn')].find((x) => /close/i.test(x.textContent)); b?.click(); }),
};
const names = Object.keys(acts);
for (let round = 0; round < 25; round++) {
  await page.evaluate(async () => { const ST = await import('./js/game/state.js'); ST.S.login.pending = false; ST.S.settings.autostart = false; document.getElementById('modal').innerHTML = ''; });
  await page.evaluate(() => window.__app.startStage('easy', 3)); await sleep(900);
  await page.evaluate(() => { window.__app.battle.run.xu = 200; });
  const log = [];
  for (let i = 0; i < 14; i++) { const n = names[Math.floor(rnd() * names.length)]; log.push(n); await acts[n](); await sleep(60 + rnd() * 120); }
  // dọn: đóng mọi hộp thoại bằng Back/Resume
  for (let k = 0; k < 4; k++) { await acts.resume(); await acts.esc(); await sleep(150); }
  await page.evaluate(() => { const m = document.getElementById('modal'); window.__stuck = m.children.length; });
  const s = await page.evaluate(() => ({ modals: document.getElementById('modal').children.length, phase: window.__app.battle.run.phase, ended: window.__app.battle.ended }));
  if (s.modals === 0 && s.phase === 'prep') { await acts.buy(); await acts.fight(); await sleep(150); }
  const a = await page.evaluate(() => window.__app.battle.run.battle?.t ?? -1);
  await sleep(1200);
  const st = await page.evaluate(() => { const b = window.__app.battle; return { t: b.run.battle?.t ?? -1, phase: b.run.phase, paused: b.paused, modals: document.getElementById('modal').children.length, ended: b.ended }; });
  const frozen = st.modals === 0 && !st.ended && st.phase === 'battle' && st.t <= a;
  if (frozen || (st.modals === 0 && st.paused)) { bad++; console.log('TREO', round, log.join(','), JSON.stringify(st)); }
}
console.log(`fuzz xong: ${bad} ca treo / 25 vòng | lỗi console:`, t.errors.length ? t.errors.slice(0, 3) : 'không');
await t.browser.close(); process.exit(bad ? 1 : 0);
