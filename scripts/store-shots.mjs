// Ảnh chụp cho Google Play từ chính game (Chrome headless, bản dev). node scripts/store-shots.mjs
// Portrait 1080x1920 và Landscape 1920x1080 -> store/screenshots/{portrait,landscape}/NN_ten.png
import fs from 'node:fs';
import path from 'node:path';
import { launch, sleep } from './ui-test.mjs';
import { ROOT } from './node-data.mjs';

async function run(name, vw, vh) {
  const dir = path.join(ROOT, 'store', 'raw', name); fs.mkdirSync(dir, { recursive: true });
  const t = await launch(); const { page } = t;
  await page.setViewport({ width: vw, height: vh, deviceScaleFactor: 2 });
  await page.evaluate(async (o) => {
    const ST = await import('./js/game/state.js');
    ST.S.settings.orient = o; ST.S.login.pending = false;
    for (let i = 1; i <= 14; i++) ST.S.cleared.easy[i] = true;
    for (let i = 1; i <= 9; i++) ST.S.cleared.medium[i] = true;
    ST.S.gold = 12400; ST.S.gems = 860; ST.S.extraCells = 6;
    for (const e of ['fire', 'water', 'earth', 'wind']) ST.S.meta[e] = 3;
    ST.persist(); window.__app.applyOrientation(true);
  }, name);
  await sleep(500);
  const snap = async (n) => { await page.screenshot({ path: path.join(dir, `${n}.png`) }); console.log(' ', name, n); };
  const clickText = (txt) => page.evaluate((txt) => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim().startsWith(txt) && x.offsetParent); if (b) b.click(); return !!b; }, txt);
  await page.evaluate(() => { document.getElementById('modal').innerHTML = ''; });
  await page.evaluate(() => window.__app.home.show('campaign')); await sleep(400);
  await snap('01_campaign');
  const battle = async (diff, n, tag, wait, boss = false) => {
    await page.evaluate((d, n) => window.__app.startStage(d, n), diff, n); await sleep(1300);
    if (boss) await page.evaluate(() => { const b = window.__app.battle; b.run.waveIdx = 3; b.nextWave(); b.run.board.setOpen(12); }); // nhảy tới wave Boss
    await sleep(200);
    await page.evaluate(() => { window.__app.battle.run.xu = 400; });
    for (const el of ['fire', 'fire', 'water', 'water', 'earth', 'earth', 'wind', 'wind', 'fire', 'water', 'earth', 'wind']) { await page.click(`#buy-${el}`).catch(() => {}); await sleep(90); }
    await page.click('.fight-btn').catch(() => {}); await sleep(wait);
    await snap(tag);
    await page.evaluate(() => window.__app.backHome()); await sleep(300);
    await page.evaluate(() => { document.getElementById('modal').innerHTML = ''; });
  };
  await battle('easy', 6, '02_battle', 3200);
  await battle('medium', 10, '03_boss', 2300, true);
  await battle('hard', 14, '04_special_enemies', 4200);
  await page.evaluate(async () => { const ST = await import('./js/game/state.js'); for (const u of window.__app.db.unitList) ST.S.codex.seen[u.id] = true; ST.persist(); }); // Store: Collection đầy đủ cho đẹp
  for (const [tab, tag] of [['upgrade', '05_upgrades'], ['codex', '06_collection'], ['missions', '07_missions'], ['shop', '08_shop']]) {
    await page.evaluate((tab) => window.__app.home.show(tab), tab); await sleep(450); await snap(tag);
  }
  console.log(name, 'lỗi console:', t.errors.length ? t.errors.slice(0, 3) : 'không');
  await t.browser.close();
}
await run('portrait', 540, 960);
await run('landscape', 960, 540);
process.exit(0);
