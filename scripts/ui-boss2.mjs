import { launch, shot, sleep } from './ui-test.mjs';
const t = await launch();
const { page } = t;
const ev = (fn, ...a) => page.evaluate(fn, ...a);
await ev(() => { [...document.querySelectorAll('button')].find((b) => b.textContent.startsWith('Claim'))?.click(); }); await sleep(300);
await ev(async () => {
  const ST = await import('/js/game/state.js'); const S = ST.S;
  S.stats.playMs = 20 * 60e3; S.meta = { fire: 6, water: 6, earth: 6, wind: 6 }; ST.persist();
  window.__app.home.hide();
  window.__app.battle.start({ mode: 'stage', stageNo: 10, diff: 'easy' });
});
await sleep(600);
await ev(() => {
  const b = window.__app.battle; b.run.waveIdx = 3; b.nextWave(); b.run.board.setOpen(12);
  for (const id of ['earth_4', 'water_4', 'fire_4', 'wind_4', 'earth_3', 'water_3', 'ice', 'lava']) b.run.board.place(id, -1);
});
await sleep(1500); await shot(page, 'c1_boss_prep');
await ev(() => window.__app.battle.startFight());
await sleep(2500); await shot(page, 'c2_boss_fight');
await sleep(2500); await shot(page, 'c3_boss_fight');
await ev(() => { window.__app.battle.speed = 3; });
for (let i = 0; i < 80; i++) { await sleep(400); if (await ev(() => !!document.querySelector('.result-title'))) break; }
await sleep(900); await shot(page, 'c4_result');
console.log('result:', await ev(() => document.querySelector('.result-title')?.textContent), 'errors:', t.errors.length ? t.errors : 'none');
await t.close();
