import { loadDataWeb } from './core/data.js';
import { App, CONFIG } from './game/app.js';
import { loadFlags } from './game/buildflags.js';
import { spriteCanvas } from './game/ui_common.js';

const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

async function boot() {
  const boot = document.getElementById('boot');
  const bar = boot.querySelector('.boot-bar i'), msg = boot.querySelector('.boot-msg');
  const step = (pct, text) => { bar.style.width = `${pct}%`; msg.textContent = text; };
  const t0 = performance.now();
  try {
    step(10, 'Loading fonts…');
    try { await Promise.all(['400', '700'].map((w) => document.fonts.load(`${w} 16px "Jersey 10"`))); } catch (e) { /* dùng font dự phòng */ }
    step(30, 'Loading settings…');
    CONFIG.DEBUG = (await loadFlags()).debug;
    step(45, 'Loading game data…');
    const db = await loadDataWeb('data/');
    step(65, 'Starting…');
    await nextFrame();
    const app = new App(db);
    app.init();
    // Làm nóng cache sprite theo từng đợt nhỏ để Collection / trận đầu không bị khựng (tối đa ~60 ms mỗi đợt)
    step(75, 'Preparing sprites…');
    const jobs = [...Object.values(db.units).map((d) => [d.spriteSet, d.palette]), ...(db.enemyList || []).map((e) => [e.sprite, e.palette])];
    let i = 0;
    while (i < jobs.length) {
      const tb = performance.now();
      while (i < jobs.length && performance.now() - tb < 40) { try { spriteCanvas(jobs[i][0], jobs[i][1], 1, 0); } catch (e) { /* sprite thiếu: bỏ qua */ } i++; }
      step(75 + Math.round((i / jobs.length) * 20), 'Preparing sprites…');
      await nextFrame();
    }
    step(100, 'Ready');
    const wait = 500 - (performance.now() - t0);        // hiện logo tối thiểu 0,5 s để không nháy
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    boot.classList.add('gone');
    setTimeout(() => boot.remove(), 400);
  } catch (e) {
    console.error(e);
    msg.textContent = `Startup error: ${e.message}`;
    boot.classList.add('err');
  }
}
boot();
