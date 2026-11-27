import { loadDataWeb } from './core/data.js';
import { App, CONFIG } from './game/app.js';
import { loadFlags } from './game/buildflags.js';

async function boot() {
  const boot = document.getElementById('boot');
  try {
    try { await Promise.all(['400', '700'].map((w) => document.fonts.load(`${w} 16px "Jersey 10"`))); } catch (e) { /* dùng font dự phòng */ }
    CONFIG.DEBUG = (await loadFlags()).debug;
    const db = await loadDataWeb('data/');
    const app = new App(db);
    app.init();
    boot.classList.add('gone');
    setTimeout(() => boot.remove(), 400);
  } catch (e) {
    console.error(e);
    boot.querySelector('.boot-msg').textContent = `Startup error: ${e.message}`;
    boot.classList.add('err');
  }
}
boot();
