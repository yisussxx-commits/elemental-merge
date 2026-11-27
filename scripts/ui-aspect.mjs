// Ma trận tỉ lệ màn hình: kiểm tra game nằm gọn, căn giữa, viền đồng màu, không tràn, ở nhiều tỉ lệ (Portrait + Landscape).
// node scripts/ui-aspect.mjs  -> build/shots/aspect_*.png + báo cáo
import { launch, sleep, shot } from './ui-test.mjs';
const SETS = [
  ['portrait', 'p_9x16', 540, 960], ['portrait', 'p_10x16_tablet', 1000, 1600], ['portrait', 'p_3x4', 900, 1200], ['portrait', 'p_9x20', 450, 1000],
  ['landscape', 'l_16x9', 1280, 720], ['landscape', 'l_16x10_pad6', 1440, 900], ['landscape', 'l_4x3', 1200, 900], ['landscape', 'l_20x9', 1600, 720], ['landscape', 'l_21x9', 1680, 720],
];
const t = await launch(); const { page } = t;
let bad = 0;
for (const [orient, name, w, h] of SETS) {
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  await page.evaluate(async (o) => { const ST = await import('./js/game/state.js'); ST.S.settings.orient = o; ST.S.login.pending = false; window.__app.applyOrientation(true); document.getElementById('modal').innerHTML = ''; window.__app.backHome?.(); }, orient);
  await sleep(350);
  const r = await page.evaluate(() => {
    const a = document.getElementById('app').getBoundingClientRect();
    const vw = innerWidth, vh = innerHeight, c = (a.left + a.right) / 2 - vw / 2, d = (a.top + a.bottom) / 2 - vh / 2;
    return { vw, vh, app: [Math.round(a.width), Math.round(a.height)], off: [Math.round(c), Math.round(d)], inside: a.left >= -1 && a.top >= -1 && a.right <= vw + 1 && a.bottom <= vh + 1, landscape: window.__app.landscape, scale: +window.__app.scale.toFixed(3) };
  });
  await page.evaluate(() => window.__app.startStage('easy', 3)); await sleep(1100);
  await page.evaluate(() => { window.__app.battle.run.xu = 90; });
  for (const el of ['fire', 'water', 'earth', 'wind', 'fire', 'water']) { await page.click(`#buy-${el}`).catch(() => {}); await sleep(80); }
  await page.click('.fight-btn').catch(() => {}); await sleep(1800);
  await shot(page, `aspect_${name}`);
  const corner = await page.evaluate(() => { const c = document.createElement('canvas'); return getComputedStyle(document.body).backgroundColor; });
  const ok = r.inside && Math.abs(r.off[0]) <= 1 && Math.abs(r.off[1]) <= 1 && r.landscape === (orient === 'landscape');
  if (!ok) bad++;
  console.log(`${ok ? 'ĐẠT ' : 'LỖI '} ${name.padEnd(16)} ${w}x${h}  khung ${r.app.join('x')}  lệch tâm ${r.off.join(',')}  scale ${r.scale}  landscape=${r.landscape}  nền ${corner}`);
  await page.evaluate(() => window.__app.backHome()); await sleep(200);
}
console.log('lỗi console:', t.errors.length ? t.errors.slice(0, 3) : 'không', '| lỗi bố cục:', bad);
await t.browser.close(); process.exit(bad ? 1 : 0);
