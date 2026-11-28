// Soak test (CHỈ bản debug): bot tự chơi Endless liên tục để treo máy kiểm tra độ ổn định.
// Ghi nhật ký vào localStorage (sống sót qua crash/kill): thời gian chạy, số ván, wave, lỗi JS, khung hình giật, RAM, kẹt ván.
// Mở lại app sau khi bị kill vẫn xem được "lần chạy trước kết thúc lúc nào".
import { h, openModal, closeAllModals } from './dom.js';
import { botPrep, makePolicy } from '../core/bot.js';
import { RNG, hashSeed } from '../core/rng.js';

const KEY = 'em_soak_v1';
const LOG_MAX = 400;
const fmtDur = (ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 3600)}h${String(Math.floor(s / 60) % 60).padStart(2, '0')}m${String(s % 60).padStart(2, '0')}s`; };
const hhmm = (ts) => (ts ? new Date(ts).toLocaleString() : '-');
const heapMB = () => { try { const m = performance.memory; return m ? Math.round(m.usedJSHeapSize / 1048576) : null; } catch (e) { return null; } };
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
const save = (o) => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* đầy bộ nhớ: bỏ qua */ } };

export class Soak {
  constructor(app) {
    this.app = app;
    this.active = false;
    this.prev = load();            // phiên trước (nếu có)
    this.st = null;
  }

  static previousReport() {
    const p = load();
    if (!p) return 'Chưa có phiên soak nào.';
    const alive = p.running ? `CHƯA bấm Stop — app dừng/bị kill lúc ${hhmm(p.lastBeat)}` : `Dừng bình thường lúc ${hhmm(p.lastBeat)}`;
    return [`Bắt đầu: ${hhmm(p.startedAt)}`, `Thời gian chạy: ${fmtDur(p.lastBeat - p.startedAt)}`, alive,
      `Ván: ${p.runs} · wave tốt nhất ${p.best} · trung bình ${p.runs ? (p.sumWaves / p.runs).toFixed(1) : 0}`,
      `Lỗi JS: ${p.errors} · kẹt ván: ${p.stuck} · khung giật >250ms: ${p.longFrames} (dài nhất ${p.maxGap}ms)`,
      `RAM JS: ${p.heapStart ?? '?'}MB → ${p.heapNow ?? '?'}MB (đỉnh ${p.heapMax ?? '?'}MB)`,
      '--- nhật ký ---', ...(p.log || []).slice(-60)].join('\n');
  }

  start() {
    if (this.active) return;
    closeAllModals();
    const now = Date.now();
    this.st = { startedAt: now, lastBeat: now, running: true, runs: 0, sumWaves: 0, best: 0, errors: 0, stuck: 0, longFrames: 0, maxGap: 0, heapStart: heapMB(), heapNow: heapMB(), heapMax: heapMB(), log: [] };
    this.active = true;
    this.seed = 0;
    this.lastProg = { key: '', t: now };
    this.fpsAcc = { n: 0, t0: now };
    this.log(`START ua=${navigator.userAgent.slice(0, 90)}`);
    this.onErr = (e) => { this.st.errors++; this.log(`ERR ${e.message || e.reason || e}`); };
    window.addEventListener('error', this.onErr);
    window.addEventListener('unhandledrejection', this.onErr);
    this.onVis = () => { this.log(document.hidden ? 'APP HIDDEN (nền)' : 'APP VISIBLE'); if (!document.hidden) this.wake(); };
    document.addEventListener('visibilitychange', this.onVis);
    this.wake();
    this.overlay();
    this.newRun();
    this.timer = setInterval(() => this.tick(), 500);
    this.beatTimer = setInterval(() => this.beat(), 10000);
    this.frame = (ts) => {
      if (!this.active) return;
      if (this.lastTs && !document.hidden) {
        const gap = ts - this.lastTs;
        if (gap > 250) { this.st.longFrames++; this.st.maxGap = Math.max(this.st.maxGap, Math.round(gap)); if (gap > 1000) this.log(`FRAME GAP ${Math.round(gap)}ms`); }
        this.fpsAcc.n++;
      }
      this.lastTs = ts;
      this.raf = requestAnimationFrame(this.frame);
    };
    this.raf = requestAnimationFrame(this.frame);
    this.beat();
  }

  stop(reason = 'bấm Stop') {
    if (!this.active) return;
    this.log(`STOP (${reason})`);
    this.st.running = false;
    this.beat();
    this.active = false;
    clearInterval(this.timer); clearInterval(this.beatTimer); cancelAnimationFrame(this.raf);
    window.removeEventListener('error', this.onErr); window.removeEventListener('unhandledrejection', this.onErr);
    document.removeEventListener('visibilitychange', this.onVis);
    try { this.lock?.release(); } catch (e) { /* bỏ qua */ }
    this.ov?.remove(); this.ov = null;
    this.app.backHome();
  }

  async wake() {
    try { if (navigator.wakeLock && !document.hidden) { this.lock = await navigator.wakeLock.request('screen'); this.log('WAKELOCK ok'); } else if (!navigator.wakeLock) this.log('WAKELOCK không hỗ trợ — hãy bật "Stay awake" trong Developer options'); } catch (e) { this.log(`WAKELOCK lỗi: ${e.message}`); }
  }

  log(msg) {
    const line = `${new Date().toLocaleTimeString()} ${msg}`;
    this.st.log.push(line);
    if (this.st.log.length > LOG_MAX) this.st.log.splice(0, this.st.log.length - LOG_MAX);
  }

  beat() {
    const now = Date.now(), s = this.st;
    s.lastBeat = now; s.heapNow = heapMB();
    if (s.heapNow != null) s.heapMax = Math.max(s.heapMax ?? 0, s.heapNow);
    const secs = (now - this.fpsAcc.t0) / 1000;
    if (secs >= 55) { this.log(`FPS~${(this.fpsAcc.n / secs).toFixed(0)} heap=${s.heapNow ?? '?'}MB runs=${s.runs} best=${s.best}`); this.fpsAcc = { n: 0, t0: now }; }
    save(s);
    this.paint();
  }

  newRun() {
    const app = this.app;
    this.seed++;
    app.home.hide();
    app.battle.start({ mode: 'endless', stageNo: 1, diff: 'medium' });
    app.battle.speed = 3; app.battle.btnSpeed.textContent = '3×';
    this.rng = new RNG(hashSeed('soak', this.seed));
    this.pol = makePolicy(app.db, this.seed % 2 ? 'naive' : 'counter', this.rng, { dominant: 'fire' });
    this.lastProg = { key: '', t: Date.now() };
  }

  /** Gọi từ App.onRunEnd khi đang soak: ghi kết quả rồi chơi ván mới, không hiện popup */
  onRunEnd(run) {
    const w = run.wavesWon;
    this.st.runs++; this.st.sumWaves += w; this.st.best = Math.max(this.st.best, w);
    this.log(`RUN #${this.st.runs} wave ${w}`);
    closeAllModals();
    setTimeout(() => { if (this.active) this.newRun(); }, 800);
  }

  tick() {
    if (!this.active || document.hidden) return;
    const b = this.app.battle, run = b.run;
    if (!b.active || !run) return;
    const now = Date.now();
    const key = `${this.seed}:${run.waveNo}:${run.phase}`;
    if (key !== this.lastProg.key) this.lastProg = { key, t: now };
    else if (now - this.lastProg.t > 120000) {                 // 2 phút không tiến triển = kẹt
      this.st.stuck++; this.log(`STUCK ${key} — khởi động lại ván`);
      this.lastProg = { key: '', t: now }; closeAllModals(); this.newRun(); return;
    }
    if (run.phase === 'prep' && !b.ended) {
      try { botPrep(run, this.pol); b.refresh(); b.startFight(); } catch (e) { this.st.errors++; this.log(`BOT ERR ${e.message}`); }
    }
  }

  overlay() {
    this.ov = h('div', { style: 'position:fixed;left:4px;top:4px;z-index:99999;background:rgba(0,0,0,.72);color:#9f9;font:11px monospace;padding:4px 6px;border-radius:4px;max-width:70vw;white-space:pre' });
    this.ovTxt = h('span');
    this.ovBtn = h('button', { style: 'margin-left:6px;font:11px monospace;pointer-events:auto', onclick: () => this.stop() }, 'STOP');
    this.ov.append(this.ovTxt, this.ovBtn);
    document.body.append(this.ov);
  }

  paint() {
    if (!this.ovTxt) return;
    const s = this.st;
    this.ovTxt.textContent = `SOAK ${fmtDur(Date.now() - s.startedAt)} · ván ${s.runs} · best ${s.best} · lỗi ${s.errors} · kẹt ${s.stuck} · giật ${s.longFrames} · ${s.heapNow ?? '?'}MB`;
  }
}

export function openSoakMenu(app) {
  app.soak ||= new Soak(app);
  const ta = h('textarea', { class: 'backup', rows: 12, spellcheck: 'false' });
  ta.value = Soak.previousReport();
  const m = openModal([
    h('h3', null, 'Soak test (treo máy)'),
    h('p', { class: 'small-note' }, 'Bot tự chơi Endless liên tục ở tốc độ 3×, tự ván mới sau khi thua, ghi nhật ký. Cắm sạc, bật Developer options → Stay awake, tắt tiết kiệm pin cho app. Mở lại menu này để xem báo cáo.'),
    ta,
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn', onclick: async () => { try { await navigator.clipboard.writeText(ta.value); } catch (e) { ta.select(); } } }, 'Copy'),
      h('button', { class: 'btn danger', onclick: () => { try { localStorage.removeItem(KEY); } catch (e) { /* bỏ qua */ } ta.value = Soak.previousReport(); } }, 'Xóa log')),
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn', onclick: () => m.close() }, 'Đóng'),
      h('button', { class: 'btn primary', onclick: () => { m.close(); app.soak.start(); } }, 'BẮT ĐẦU')),
  ]);
}
