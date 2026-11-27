// Boss + thua + Tăng viện + thắng + Endless
import { launch, shot, sleep } from './ui-test.mjs';
const t = await launch();
const { page } = t;
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const log = console.log;
await ev(() => { [...document.querySelectorAll('button')].find((b) => b.textContent.startsWith('Claim'))?.click(); }); await sleep(300);
await ev(async () => {
  const ST = await import('/js/game/state.js'); const S = ST.S;
  for (let i = 1; i <= 10; i++) S.cleared.easy[i] = true;
  S.gems = 500; S.gold = 3000; S.stats.playMs = 20 * 60e3; ST.persist();
  window.__app.home.hide();
  window.__app.battle.start({ mode: 'stage', stageNo: 10, diff: 'medium' });
});
await sleep(800);
// nhảy thẳng tới wave boss (wave 5), mua đội mạnh
await ev(() => { const b = window.__app.battle; b.run.waveIdx = 3; b.nextWave(); b.run.xu = 400; b.run.board.setOpen(12); });
await sleep(1500);
for (const el of ['earth', 'earth', 'water', 'water', 'fire', 'fire', 'wind', 'wind', 'earth', 'water']) { await ev((el) => window.__app.battle.buy(el), el); await sleep(40); }
await shot(page, 'b1_boss_prep');
await ev(() => window.__app.battle.startFight());
await sleep(5000); await shot(page, 'b2_boss_fight');
await ev(() => { window.__app.battle.speed = 3; });
for (let i = 0; i < 80; i++) { await sleep(400); if (await ev(() => !!document.querySelector('.result-title'))) break; }
await sleep(800); await shot(page, 'b3_result');
log('result:', await ev(() => document.querySelector('.result-title')?.textContent));
await ev(() => { document.querySelector('#modal').innerHTML = ''; });
// thua có chủ đích: 1 quân yếu vs ải 10 hard
await ev(() => {
  window.__app.battle.stop(); window.__app.battle.start({ mode: 'stage', stageNo: 6, diff: 'medium' });
});
await sleep(600);
await ev(() => { window.__app.battle.buy('fire'); });
await ev(() => window.__app.battle.startFight());
await ev(() => { window.__app.battle.speed = 3; });
for (let i = 0; i < 80; i++) { await sleep(400); if (await ev(() => !!document.querySelector('.result-title'))) break; }
await sleep(500); await shot(page, 'b4_lose');
log('lose title:', await ev(() => document.querySelector('.result-title')?.textContent));
// Tăng viện
await ev(() => { [...document.querySelectorAll('button')].find((b) => b.textContent.startsWith('Reinforce'))?.click(); });
await sleep(700);
log('sau tăng viện:', JSON.stringify(await ev(() => { const r = window.__app.battle.run; return { phase: r.phase, units: r.board.units().map((u) => u.defId), gems: window.__ST_GEMS }; })));
await shot(page, 'b5_reinforced');
// Endless
await ev(() => { document.querySelector('#modal').innerHTML = ''; window.__app.battle.stop(); window.__app.startEndless(); });
await sleep(800); await shot(page, 'b6_endless');
console.log('errors:', t.errors.length ? t.errors : 'none');
await t.close();
