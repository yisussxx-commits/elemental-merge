// Kiểm tra bố cục Portrait + Landscape bằng Chrome headless: chụp từng màn, dò chữ tràn / phần tử ra ngoài khung / khoá thiếu bản dịch.
//   node scripts/ui-orient.mjs   -> build/shots/orient_*.png + báo cáo
import { launch, shot, sleep } from './ui-test.mjs';

const results = [];
const OVERFLOW = () => {
  const app = document.getElementById('app');
  const ar = app.getBoundingClientRect();
  const bad = [];
  for (const el of app.querySelectorAll('*')) {
    if (!el.offsetParent && getComputedStyle(el).position !== 'fixed') continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.opacity === '0') continue;
    if (el.closest('#boot, .wave-banner, #toast:not(.show)')) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const label = `${el.tagName.toLowerCase()}.${(el.className || '').toString().split(' ')[0]} "${(el.textContent || '').trim().slice(0, 28)}"`;
    const clips = ['hidden', 'clip'].includes(cs.overflowX) && el.scrollWidth > el.clientWidth + 1 && el.children.length + (el.firstChild?.nodeType === 3 ? 1 : 0) > 0;
    const clipsY = ['hidden', 'clip'].includes(cs.overflowY) && el.scrollHeight > el.clientHeight + 1 && !el.matches('.home-body, .modal-box, #app, .screen, #screens, .timer-bar, .fight-btn');
    if ((cs.overflowX === 'visible' && el.scrollWidth > el.clientWidth + 1 && el.children.length === 0 && el.textContent.trim()) || clips) bad.push(`texto tràn ngang: ${label} (${el.scrollWidth}>${el.clientWidth})`);
    if (clipsY) bad.push(`bị cắt dọc: ${label} (${el.scrollHeight}>${el.clientHeight})`);
    if (!el.closest('.home-body, .modal-box, .pass-list') && (r.right > ar.right + 1 || r.left < ar.left - 1 || r.bottom > ar.bottom + 1 || r.top < ar.top - 1) && el.textContent.trim()) bad.push(`ra ngoài khung: ${label}`);
  }
  return [...new Set(bad)].slice(0, 14);
};

async function run(name, vw, vh, orient) {
  const t = await launch();
  const { page } = t;
  await page.setViewport({ width: vw, height: vh, deviceScaleFactor: 1 });
  await page.evaluate((o) => { window.__app.settingsTest = o; const S = window.__st; }, orient);
  await page.evaluate(async (o) => {
    const ST = await import('./js/game/state.js');
    ST.S.settings.orient = o; ST.persist();
    window.__app.applyOrientation();
  }, orient);
  await sleep(300);
  const rep = { name, issues: [], errors: t.errors };
  const check = async (tag) => {
    await shot(page, `orient_${name}_${tag}`);
    const bad = await page.evaluate(OVERFLOW);
    if (bad.length) rep.issues.push(`${tag}: ${bad.join(' | ')}`);
  };
  const clickText = (txt) => page.evaluate((txt) => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim().startsWith(txt) && x.offsetParent); if (b) b.click(); return !!b; }, txt);
  await clickText('Claim'); await sleep(250); await clickText('Close'); await sleep(250);
  await check('home');
  for (const tab of ['upgrade', 'codex', 'missions', 'shop']) {
    await page.evaluate((tab) => window.__app.home.show(tab), tab); await sleep(250);
    await check(tab);
  }
  await page.evaluate(() => window.__app.home.show('campaign')); await sleep(200);
  await page.evaluate(() => window.__app.settings()); await sleep(250); await check('settings');
  await page.evaluate(() => document.querySelector('.modal-box .btn:last-child')?.click());
  await page.evaluate(() => { document.getElementById('modal').innerHTML = ''; });
  for (const [tag, diff, n, extra] of [['prep', 'easy', 1], ['stage10', 'hard', 10], ['stage8', 'hard', 8], ['stage26', 'hard', 26]]) {
    await page.evaluate((diff, n) => { window.__app.startStage(diff, n); }, diff, n); await sleep(1300);
    await page.evaluate(() => { const r = window.__app.battle.run; r.xu = 80; });
    for (const el of ['fire', 'water', 'earth', 'wind', 'fire', 'water']) { await page.click(`#buy-${el}`).catch(() => {}); await sleep(120); }
    await check(`${tag}_prep`);
    await page.click('.fight-btn').catch(() => {}); await sleep(2600);
    await check(`${tag}_fight`);
    // xoay giữa chừng: trạng thái Run phải được giữ
    const before = await page.evaluate(() => ({ w: window.__app.battle.run.waveNo, t: Math.round(window.__app.battle.run.battle?.t || 0) }));
    await page.evaluate(() => { window.__app.backHome(); });
    await sleep(250);
  }
  // xoay khi đang đánh
  await page.evaluate(() => window.__app.startStage('easy', 2)); await sleep(1200);
  await page.evaluate(() => { window.__app.battle.run.xu = 50; });
  await page.click('#buy-fire'); await page.click('#buy-water'); await sleep(200);
  await page.click('.fight-btn'); await sleep(1500);
  const a = await page.evaluate(() => { const r = window.__app.battle.run; return [r.waveNo, r.battle?.units.length, r.phase]; });
  await page.setViewport({ width: vh, height: vw, deviceScaleFactor: 1 });
  await page.evaluate(async () => { const ST = await import('./js/game/state.js'); ST.S.settings.orient = 'auto'; window.__app.applyOrientation(); });
  await sleep(600);
  const b = await page.evaluate(() => { const r = window.__app.battle.run; return [r.waveNo, r.battle?.units.length, r.phase]; });
  rep.rotate = { before: a, after: b, same: JSON.stringify(a) === JSON.stringify(b), landscapeNow: await page.evaluate(() => window.__app.landscape) };
  await shot(page, `orient_${name}_rotated`);
  rep.missing = await page.evaluate(async () => { const m = await import("./js/game/i18n.js"); return [...m.missing]; });
  await t.browser.close();
  return rep;
}
const out = [];
out.push(await run('portrait', 540, 960, 'portrait'));
out.push(await run('landscape', 960, 540, 'landscape'));
for (const r of out) {
  console.log(`\n== ${r.name} ==`);
  console.log('lỗi console:', r.errors.length ? r.errors.slice(0, 5) : 'không');
  console.log('vấn đề bố cục:', r.issues.length ? '' : 'không');
  r.issues.forEach((i) => console.log('  -', i));
  console.log('xoay giữa trận:', JSON.stringify(r.rotate));
  console.log('khóa thiếu:', r.missing.length ? r.missing : 'không');
}
process.exit(0);
