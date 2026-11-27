import { launch, shot, sleep } from './ui-test.mjs';
const t = await launch();
const { page } = t;
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const log = console.log;
let fails = 0; const ok = (c, m) => { if (!c) { fails++; log('  ✗', m); } else log('  ✓', m); };
await ev(() => { [...document.querySelectorAll('button')].find((b) => b.textContent.startsWith('Claim'))?.click(); }); await sleep(300);

// 1) co giãn trên điện thoại cao 20:9
await page.setViewport({ width: 412, height: 915, deviceScaleFactor: 1 }); await sleep(300);
await shot(page, 'x1_phone');
const sc = await ev(() => window.__app.scale);
ok(Math.abs(sc - Math.min(412 / 540, 915 / 960)) < 1e-6, `tỉ lệ co giãn ${sc.toFixed(3)} đúng`);
await page.setViewport({ width: 540, height: 960, deviceScaleFactor: 1 }); await sleep(300);

// 2) tutorial ải 2 và 3
for (const n of [2, 3]) {
  await ev((n) => { window.__app.home.hide(); window.__app.battle.start({ mode: 'stage', stageNo: n, diff: 'easy' }); }, n);
  await sleep(1300);
  const hint = await ev(() => document.querySelector('.hint-bubble').textContent);
  log(`  hint ải ${n}: ${hint}`);
  ok(hint.length > 10, `tutorial ải ${n} có gợi ý`);
  if (n === 2) await shot(page, 'x2_tut2');
}
// 3) bán quân bằng kéo vào ô BÁN
await ev(() => { window.__app.battle.stop(); window.__app.battle.start({ mode: 'stage', stageNo: 5, diff: 'easy' }); }); await sleep(900);
await ev(() => { window.__app.battle.buy('wind'); }); await sleep(200);
const cell = await ev(() => window.__app.battle.run.board.units()[0].i);
const cx = 30 + (cell % 4) * 120 + 58, cy = 478 + Math.floor(cell / 4) * 108 + 54;
const sell = await ev(() => { const r = document.querySelector('.sell-zone').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
const xu0 = await ev(() => window.__app.battle.run.xu);
await page.mouse.move(cx, cy); await page.mouse.down();
for (let k = 1; k <= 10; k++) { await page.mouse.move(cx + ((sell[0] - cx) * k) / 10, cy + ((sell[1] - cy) * k) / 10); await sleep(16); }
await shot(page, 'x3_sell_drag');
await page.mouse.up(); await sleep(200);
const after = await ev(() => ({ xu: window.__app.battle.run.xu, n: window.__app.battle.run.board.units().length }));
ok(after.n === 0 && after.xu === xu0 + 5, `bán hoàn 50% Xu (Xu ${xu0} -> ${after.xu})`);

// 4) tự bắt đầu sau 25s chuẩn bị (ép thời gian)
await ev(() => { window.__app.battle.buy('fire'); window.__app.battle.prepLeft = 0.2; }); await sleep(700);
ok(await ev(() => window.__app.battle.run.phase === 'battle'), 'hết giờ chuẩn bị => tự CHIẾN');
// 5) nút Back (Esc) mở menu tạm dừng khi đang đánh
await page.keyboard.press('Escape'); await sleep(300);
ok(await ev(() => document.querySelectorAll('.modal-wrap').length > 0 && document.body.textContent.includes('Paused')), 'Back trong trận => Tạm dừng');
await shot(page, 'x4_pause');
await ev(() => { [...document.querySelectorAll('button')].find((b) => b.textContent === 'Resume')?.click(); }); await sleep(200);
// 6) Endless: qua wave 1 -> wave 2 nhận thêm Xu
await ev(() => { document.querySelector('#modal').innerHTML = ''; window.__app.battle.stop(); window.__app.startEndless(); }); await sleep(800);
await ev(() => { const b = window.__app.battle; b.run.xu = 200; for (const e of ['earth', 'earth', 'water', 'fire', 'wind', 'wind', 'earth', 'water']) b.buy(e); b.speed = 3; b.startFight(); });
for (let i = 0; i < 40; i++) { await sleep(300); if (await ev(() => window.__app.battle.run.phase === 'prep' && window.__app.battle.run.waveNo === 2)) break; }
const e2 = await ev(() => ({ w: window.__app.battle.run.waveNo, xu: window.__app.battle.run.xu, ph: window.__app.battle.run.phase }));
ok(e2.w === 2, `Endless sang wave 2 (xu ${e2.xu})`);
// 7) lưu bền: đặt Vàng, tải lại trang
await ev(async () => { const ST = await import('/js/game/state.js'); ST.S.gold = 7777; ST.persist(); });
await page.reload({ waitUntil: 'load' }); await page.waitForFunction('window.__app'); await sleep(500);
const g = await ev(async () => (await import('/js/game/state.js')).S.gold);
ok(g === 7777, `lưu localStorage: Vàng sau tải lại = ${g}`);
// 8) khôi phục từ bản sao lưu khi bản chính hỏng
await ev(() => { localStorage.setItem('em_save_v1', '{hỏng'); });
await page.reload({ waitUntil: 'load' }); await page.waitForFunction('window.__app'); await sleep(500);
const g2 = await ev(async () => (await import('/js/game/state.js')).S.gold);
ok(g2 > 0, `bản chính hỏng => nạp bản sao lưu (Vàng ${g2})`);
// 9) Debug Menu
await ev(async () => { document.querySelector('#modal').innerHTML = ''; (await import('/js/game/debug.js')).openDebug(window.__app); }); await sleep(300);
await shot(page, 'x5_debug');
log('errors:', t.errors.length ? t.errors : 'none'); if (t.errors.length) fails++;
await t.close();
process.exit(fails ? 1 : 0);
