// Dựng bộ hồ sơ Store: ảnh chụp có chú thích 1080x2160 (en-US, vi-VN) + feature graphic 1024x500.
// Cần chạy trước: node scripts/store-shots.mjs  (ảnh gốc ở store/raw/). node scripts/store-pack.mjs
import fs from 'node:fs';
import path from 'node:path';
import { launch, sleep } from './ui-test.mjs';
import { ROOT } from './node-data.mjs';

const CAPTIONS = [
  ['01_campaign', 'Conquer 30 stages on 3 difficulties', 'Chinh phục 30 ải, 3 độ khó'],
  ['02_battle', 'Buy, merge and watch them fight', 'Mua, ghép quân và xem đại chiến'],
  ['03_boss', 'Take down colossal bosses', 'Hạ gục những boss khổng lồ'],
  ['04_special_enemies', 'Counter the right element for +50% damage', 'Khắc chế đúng hệ, thêm 50% sát thương'],
  ['05_upgrades', 'Upgrade every element to level 10', 'Nâng cấp mỗi hệ lên cấp 10'],
  ['06_collection', 'Discover 22 creatures and hybrids', 'Khám phá 22 sinh vật và hệ lai'],
  ['07_missions', 'Daily missions and rewards', 'Nhiệm vụ và quà mỗi ngày'],
];
const out = path.join(ROOT, 'store');
const t = await launch(); const { page } = t;

// ---- ảnh chụp có chú thích
await page.setViewport({ width: 1080, height: 2160, deviceScaleFactor: 1 });
for (const [loc, idx] of [['en-US', 1], ['vi-VN', 2]]) {
  const dir = path.join(out, 'screenshots', loc); fs.mkdirSync(dir, { recursive: true });
  for (const c of CAPTIONS) {
    const b64 = fs.readFileSync(path.join(out, 'raw', 'portrait', `${c[0]}.png`)).toString('base64');
    await page.evaluate((b64, text) => {
      document.body.style.cssText = 'margin:0;background:#0b0e24';
      document.body.innerHTML = `<div style="width:1080px;height:2160px;position:relative;background:#0b0e24;overflow:hidden;font-family:Inter,'DejaVu Sans',sans-serif">
        <div style="height:240px;display:flex;align-items:center;justify-content:center;padding:0 60px;box-sizing:border-box;text-align:center;background:linear-gradient(#141a45,#0b0e24);border-bottom:6px solid #ffd45a">
          <div style="font-size:64px;line-height:1.15;font-weight:800;color:#fff;text-wrap:balance;text-shadow:0 4px 0 #000a">${text}</div></div>
        <img style="position:absolute;left:0;top:240px;width:1080px;height:1920px" src="data:image/png;base64,${b64}"></div>`;
    }, b64, c[idx]);
    await sleep(120);
    await page.screenshot({ path: path.join(dir, `${c[0].slice(0, 2)}.png`) });
  }
  console.log(loc, 'xong', CAPTIONS.length, 'ảnh');
}

// ---- feature graphic 1024x500
await page.setViewport({ width: 1024, height: 500, deviceScaleFactor: 1 });
await page.goto(t.url, { waitUntil: 'load' }); await sleep(800);
await page.evaluate(async () => {
  const { frameCanvas } = await import('./js/game/sprites.js');
  const db = window.__app.db;
  document.body.style.cssText = 'margin:0;background:#0b0e24;overflow:hidden';
  document.body.innerHTML = '<canvas id="fg" width="1024" height="500" style="display:block"></canvas>';
  await document.fonts.load('96px "Jersey 10"');
  const c = document.getElementById('fg'), x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  // nền
  const g = x.createLinearGradient(0, 0, 1024, 500); g.addColorStop(0, '#10153d'); g.addColorStop(0.55, '#0b0e24'); g.addColorStop(1, '#1b0f33');
  x.fillStyle = g; x.fillRect(0, 0, 1024, 500);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(255,255,255,${0.15 + rnd() * 0.5})`; const s = rnd() < 0.2 ? 3 : 2; x.fillRect(Math.floor(rnd() * 1024), Math.floor(rnd() * 500), s, s); }
  // 4 vòng sáng nguyên tố phía sau cụm quân
  const glow = (cx, cy, r, col) => { const rg = x.createRadialGradient(cx, cy, 0, cx, cy, r); rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = rg; x.fillRect(cx - r, cy - r, 2 * r, 2 * r); };
  glow(520, 120, 200, 'rgba(255,110,40,.35)'); glow(900, 130, 220, 'rgba(70,160,255,.30)'); glow(760, 400, 240, 'rgba(120,230,170,.25)');
  const spr = (id, pal, cx, cy, sc, frame = 0) => { const cv = frameCanvas(id, frame, pal, db.palettes); x.drawImage(cv, Math.round(cx - cv.width * sc / 2), Math.round(cy - cv.height * sc / 2), cv.width * sc, cv.height * sc); };
  const u = (id, cx, cy, sc, f = 0) => { const d = db.units[id]; spr(d.spriteSet, d.palette, cx, cy, sc, f); };
  // boss phía sau
  spr('boss_dragon', 'boss_dragon_1', 770, 190, 5, 0);
  // cụm quân phe ta
  u('wind_4', 585, 330, 6); u('earth_4', 705, 372, 6, 1); u('water_4', 845, 372, 6); u('fire_4', 965, 330, 6, 1);
  u('wood', 620, 455, 3); u('ice', 740, 462, 3); u('lava', 860, 462, 3); u('steam', 975, 455, 3);
  // tiêu đề
  x.textBaseline = 'alphabetic'; x.textAlign = 'left';
  const title = (txt, y, sz) => {
    x.font = `${sz}px "Jersey 10"`;
    const w = x.measureText(txt).width, gr = x.createLinearGradient(40, 0, 40 + w, 0);
    gr.addColorStop(0, '#ff8a3c'); gr.addColorStop(0.5, '#ffd45a'); gr.addColorStop(1, '#5fb4ff');
    x.lineWidth = 12; x.lineJoin = 'round'; x.strokeStyle = '#06081a'; x.strokeText(txt, 40, y);
    x.fillStyle = gr; x.fillText(txt, 40, y);
  };
  title('ELEMENTAL', 230, 124); title('MERGE', 340, 124);
  x.font = '40px "Jersey 10"'; x.lineWidth = 8; x.strokeStyle = '#06081a'; x.strokeText('ALCHEMY BATTLE', 46, 396); x.fillStyle = '#fff'; x.fillText('ALCHEMY BATTLE', 46, 396);
  x.font = '28px "Jersey 10"'; x.fillStyle = '#9fb0ff'; x.fillText('MERGE  ·  COUNTER  ·  CONQUER', 46, 440);
});
await sleep(200);
await page.screenshot({ path: path.join(out, 'feature-1024x500.png') });
console.log('feature graphic xong; lỗi console:', t.errors.length ? t.errors.slice(0, 3) : 'không');
await t.browser.close(); process.exit(0);
