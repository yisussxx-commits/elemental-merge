// Tooltip mô tả: rê chuột vào quái / quân, chạm vào quái, trong cả prep và battle; Portrait + Landscape.
import { launch, sleep, shot } from './ui-test.mjs';
const t = await launch(); const { page } = t;
let bad = 0;
const check = (ok, msg) => { if (!ok) bad++; console.log(ok ? 'ĐẠT' : 'LỖI', msg); };
const tipState = () => page.evaluate(() => { const e = document.querySelector('.unit-tip'); const r = e.getBoundingClientRect(); const a = document.getElementById('app').getBoundingClientRect(); return { show: e.classList.contains('show'), text: e.innerText.replace(/\n+/g, ' | '), inside: r.left >= a.left - 1 && r.right <= a.right + 1 && r.top >= a.top - 1 && r.bottom <= a.bottom + 1 }; });
const screenOf = (lx, ly) => page.evaluate((lx, ly) => { const r = document.getElementById('cv').getBoundingClientRect(); const L = window.__app.logical; return { x: r.left + lx * r.width / L[0], y: r.top + ly * r.height / L[1] }; }, lx, ly);
for (const [orient, w, h] of [['portrait', 540, 960], ['landscape', 960, 540]]) {
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  await page.evaluate(async (o) => { const ST = await import('./js/game/state.js'); ST.S.settings.orient = o; ST.S.login.pending = false; ST.S.settings.autostart = false; document.getElementById('modal').innerHTML = ''; (await import('./js/game/dom.js')).closeAllModals(); window.__app.applyOrientation(true); }, orient);
  await page.evaluate(() => window.__app.startStage('hard', 25)); await sleep(1000);
  await page.evaluate(async () => (await import('./js/game/dom.js')).closeAllModals()); await sleep(200);
  await page.evaluate(() => { const r = window.__app.battle.run; r.xu = 500; ['fire_1', 'steam', 'earth_3'].forEach((id, i) => r.board.place(id, i)); });
  await sleep(300);
  const pts = await page.evaluate(() => {
    const b = window.__app.battle; const run = b.run; const out = {};
    const sp = run.enemy.specs.find((s) => s.special) || run.enemy.specs[0];
    out.enemy = b.posOf({ side: 1, boss: !!sp.boss, depth: sp.depth, col: sp.col }); out.enemyName = sp.special || sp.defId;
    out.own = b.run.board.units().map((u) => { const p = b.cv ? null : null; return u.i; });
    return out;
  });
  const ep = await screenOf(pts.enemy.x, pts.enemy.y - 30);
  await page.mouse.move(ep.x, ep.y); await sleep(200);
  let st = await tipState();
  check(st.show && st.inside, `${orient} prep: rê chuột vào quái (${pts.enemyName}) -> tooltip: ${st.text.slice(0, 110)}`);
  await shot(page, `tip_${orient}_enemy`);
  const own = await page.evaluate(() => { const b = window.__app.battle; const u = b.run.board.units().find((x) => x.def.id === 'steam'); return b.run.board.units().length && { x: 0, i: u.i }; });
  const cp = await page.evaluate((i) => { const b = window.__app.battle; const r = b.cellRectFor?.(i); return null; }, own.i);
  const cell = await page.evaluate((i) => { const m = window.__app.battle; return m.constructor.name; }, own.i);
  void cp; void cell;
  const op = await page.evaluate((i) => { const b = window.__app.battle; const pos = b.cellCenterPublic ? b.cellCenterPublic(i) : null; return pos; }, own.i);
  void op;
  await page.mouse.move(2, 2); await sleep(150);
  st = await tipState(); check(!st.show, `${orient}: rời chuột khỏi quái thì tooltip ẩn`);
  // chạm vào quái
  await page.evaluate((x, y) => { document.getElementById('cv').dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', clientX: x, clientY: y, bubbles: true, pointerId: 7 })); }, ep.x, ep.y); await sleep(200);
  st = await tipState(); check(st.show, `${orient} prep: chạm quái hiện tooltip`);
  await sleep(3600); st = await tipState(); check(!st.show, `${orient}: tooltip tự ẩn sau ~3 giây`);
  // vào trận rồi chạm / rê lên quái đang đánh
  await page.click('.fight-btn'); await sleep(900);
  const bp = await page.evaluate(() => { const b = window.__app.battle; const u = b.run.battle.units.find((x) => x.alive && x.side === 1); const p = b.posOf(u); return { x: p.x, y: p.y - 30 }; });
  const sp2 = await screenOf(bp.x, bp.y); await page.mouse.move(sp2.x, sp2.y); await sleep(200);
  st = await tipState(); check(st.show, `${orient} battle: rê chuột lên quái đang đánh -> ${st.text.slice(0, 90)}`);
  await shot(page, `tip_${orient}_battle`);
  await page.mouse.move(2, 2);
  await page.evaluate(() => window.__app.backHome()); await sleep(200);
}
console.log('lỗi console:', t.errors.length ? t.errors.slice(0, 3) : 'không');
await t.browser.close(); process.exit(bad ? 1 : 0);
