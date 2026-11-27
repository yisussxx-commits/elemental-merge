// Chụp các màn hình chính (menu, shop, pass, popup, boss) để kiểm tra bằng mắt.
import { launch, shot, sleep } from './ui-test.mjs';
const t = await launch();
const { page } = t;
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const clickText = async (txt, sel = 'button') => ev((txt, sel) => { const b = [...document.querySelectorAll(sel)].find((x) => x.textContent.trim().startsWith(txt) && x.offsetParent !== null); if (b) { b.click(); return true; } return false; }, txt, sel);
await clickText('Claim'); await sleep(300);
// cho đủ tài nguyên + clear Easy chương 1 để mở nhiều thứ
await ev(async () => {
  const ST = await import('/js/game/state.js');
  const S = ST.S;
  for (let i = 1; i <= 10; i++) S.cleared.easy[i] = true;
  S.pass.clears = 12; S.gold = 5000; S.gems = 1500; S.essence = { fire: 8, water: 3, earth: 12, wind: 5 }; S.wild = 4; S.meta = { fire: 3, water: 1, earth: 0, wind: 7 };
  for (const id of ['fire_1', 'fire_2', 'water_1', 'earth_1', 'wind_1', 'fire_3', 'wood']) S.codex.seen[id] = true;
  S.daily.prog = { win: 3, merge: 7, tier3: 1 };
  S.piggy = 340; S.stats.playMs = 20 * 60e3; ST.persist();
  window.__app.home.show('campaign');
});
await sleep(400);
for (const tab of ['campaign', 'upgrade', 'codex', 'missions', 'shop']) {
  await ev((tab) => window.__app.home.show(tab), tab);
  await sleep(450);
  await shot(page, `t_${tab}`);
}
// shop cuộn xuống
await ev(() => { document.querySelector('.home-body').scrollTop = 900; });
await sleep(200); await shot(page, 't_shop2');
await ev(() => window.__app.home.openPass()); await sleep(300); await shot(page, 't_pass');
await ev(() => { document.querySelector('#modal .modal-wrap')?.remove(); window.__app.settings(); }); await sleep(300); await shot(page, 't_settings');
await ev(() => { document.querySelector('#modal').innerHTML = ''; });
// popup ưu đãi
await ev(async () => { const U = await import('/js/game/ui_common.js'); const PM = await import('/js/game/popups.js'); U.showOffer(PM.offerDef('T1'), { forced: true }); });
await sleep(300); await shot(page, 't_offer');
await ev(() => { document.querySelector('#modal').innerHTML = ''; });
// boss: ải 10 easy
await ev(() => { window.__app.home.hide(); window.__app.battle.start({ mode: 'stage', stageNo: 10, diff: 'hard' }); });
await sleep(1600); await shot(page, 't_boss_prep');
await ev(() => { const r = window.__app.battle.run; r.xu = 400; });
for (const el of ['earth', 'water', 'earth', 'water', 'fire', 'wind', 'earth', 'water']) { await ev((el) => window.__app.battle.buy(el), el); await sleep(60); }
await ev(() => window.__app.battle.startFight()); await sleep(4000); await shot(page, 't_boss_fight');
console.log('errors:', t.errors.length ? t.errors : 'none');
await t.close();
