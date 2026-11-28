// Màn chiến đấu: vẽ canvas (bàn cờ + địch + hiệu ứng), kéo-thả bằng 1 tay, điều khiển Run (chuẩn bị -> đánh -> wave -> kết quả).
import { starMult, starCost } from '../core/formulas.js';
import { Run } from '../core/run.js';
import { DT } from '../core/battle.js';
import { counterOf } from '../core/data.js';
import { frameCanvas } from './sprites.js';
import { iconURL, icon } from './icons.js';
import { FX } from './fx.js';
import { sfx, haptic } from './audio.js';
import * as ST from './state.js';
import { S, EL_NAME } from './state.js';
import { h, $, toast, chip, openModal, modalOpen } from './dom.js';
import { makeTutorial } from './tutorial.js';
import { t } from './i18n.js';
const tr = t;   // alias: nhiều handler có biến cục bộ tên t

// ---- Bố cục theo hướng màn hình ----
// Dọc 540×960: địch ở trên (3 hàng độ sâu × 4 cột), quân ta ở dưới (4 cột × 3 hàng).
// Ngang 960×540: ta bên trái, địch bên phải; mỗi bên 3 cột (độ sâu, tiền tuyến sát giữa) × 4 hàng.
const PORTRAIT = {
  name: 'portrait', W: 540, H: 960, sc: 3, bossSc: 2.6, miniSc: 2.2, k: 1, hpW: 46, mid: { x: 270, y: 400 }, board: { x: 270, y: 600 },
  cell: (i) => ({ x: 30 + (i % 4) * 120, y: 478 + Math.floor(i / 4) * 108, w: 116, h: 104 }),
  enemy: (c, d) => ({ x: 30 + c * 120 + 58, y: 452 - 100 * d - 6 }),
  boss: (d) => ({ x: 270, y: 452 - 100 * d - 6 + 4 }),
};
const LAND_CW = 140, LAND_RH = 92, LAND_Y0 = 60;
const LANDSCAPE = {
  name: 'landscape', W: 960, H: 540, sc: 2.4, bossSc: 2, miniSc: 1.7, k: 0.8, hpW: 42, mid: { x: 480, y: 240 }, board: { x: 250, y: 240 },
  cell: (i) => ({ x: 480 - 16 - (Math.floor(i / 4) + 1) * LAND_CW + 4, y: LAND_Y0 + (i % 4) * LAND_RH, w: LAND_CW - 8, h: LAND_RH - 4 }),
  enemy: (c, d) => ({ x: 480 + 16 + d * LAND_CW + LAND_CW / 2 - 4, y: LAND_Y0 + c * LAND_RH + LAND_RH - 4 - 10 }),
  boss: (d) => ({ x: 480 + 16 + d * LAND_CW + LAND_CW / 2 - 4, y: LAND_Y0 + 2 * LAND_RH + 40 }),
};
let L = PORTRAIT;
export const setLayout = (landscape) => { L = landscape ? LANDSCAPE : PORTRAIT; return L; };
const W = () => L.W, HGT = () => L.H;
const SC = () => L.sc;
const EL_COLORS = { fire: '#ff8a3c', water: '#6fd6ff', earth: '#d9ab6a', wind: '#6dfbd4', lightning: '#b46bff' };
const SPECIAL_FX = {
  imp: ['#ff8a3c', '#ffe040', '#ff3b1a'], striker: ['#c04aff', '#ff2ec8', '#e0d0ff'], warder: ['#ffe27a', '#7cd6ff', '#ffffff'],
  hexer: ['#8af0ff', '#e0b0ff', '#ffffff'], spitter: ['#b8ff3a', '#7cff4a', '#c04aff'], brute: ['#ff3b1a', '#ffd23f', '#ff9a5a'],
};
// Hybrid: mỗi loại có bảng màu riêng (đòn đánh, va chạm, hào quang) để nhìn là biết ngay khác quân thường
const HYBRID_FX = {
  steam: ['#f4f8ff', '#ffb04a', '#9aa3c0'], lava: ['#ff5a14', '#ffd23f', '#5a1a10'], ice: ['#bff4ff', '#ffffff', '#6fd6ff'],
  sand: ['#e8c27a', '#b8893f', '#fff2c0'], firestorm: ['#ff8a3c', '#6dfbd4', '#ffe040'], wood: ['#7cdc4a', '#3fa02a', '#d9ab6a'],
  plasma: ['#ff4a7a', '#ffe040', '#b08aff'], tesla: ['#6fd6ff', '#ffe95a', '#ffffff'], magnet: ['#b88a4e', '#b06bff', '#ffe95a'], tempest: ['#6de0fb', '#ffe95a', '#b08aff'],
};
const imgCache = {};
function iconImg(name) {
  if (!imgCache[name]) { const i = new Image(); i.src = iconURL(name, 2); imgCache[name] = i; }
  return imgCache[name];
}
/** Hình thật của quân cấp thấp chỉ chiếm ~1/3 khung 32×32, nên phóng thêm theo cấp để quân/quái không bị "bé" so với ô. */
const TIER_BOOST = [1.4, 1.25, 1.1, 1.0];
function spriteBoost(id) {
  const m = /^(?:fire|water|earth|wind|lightning)_(\d)$/.exec(id);
  if (m) return TIER_BOOST[Number(m[1]) - 1] || 1;
  if (/^(?:wood|ice|lava|steam|sand|firestorm|plasma|tesla|magnet|tempest)$/.test(id)) return 1.05;
  return 1.2; // quái đặc biệt (Imp, Striker, Warder, Hexer, Spitter, Brute)
}
const cellRect = (i) => L.cell(i);
const cellCenter = (i) => { const r = cellRect(i); return { x: r.x + r.w / 2, y: r.y + r.h - 10 }; };
const enemyPos = (c, d) => L.enemy(c, d);
const bossPos = (d) => L.boss(d);

export class BattleScreen {
  constructor(db, app) {
    this.db = db; this.app = app;
    this.cv = $('#cv'); this.ctx = this.cv.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.fx = new FX();
    this.flashes = [];
    this.root = $('#screen-battle');
    this.active = false;
    this.t = 0;
    this.buildHUD();
    this.bindInput();
    this.bg = this.makeBackground();
    this.last = 0;
    requestAnimationFrame((ts) => this.loop(ts));
  }

  // ---------------- HUD (DOM) ----------------
  buildHUD() {
    const r = this.root;
    r.innerHTML = '';
    this.elTitle = h('div', { class: 'hud-title' });
    this.elWave = h('div', { class: 'hud-wave' });
    this.btnPause = h('button', { class: 'btn small hud-btn', onclick: () => { sfx('click'); this.pauseMenu(); } }, 'II');
    this.btnSpeed = h('button', { class: 'btn small hud-btn speed', onclick: () => this.cycleSpeed() }, '1×');
    this.info = h('div', { class: 'info-bar' });
    this.xuBox = h('div', { class: 'xu-box' });
    this.sellZone = h('div', { class: 'sell-zone' }, h('span', null, t('battleview.sell')), h('small', null, t('battleview.drag_units_here')));
    this.fightBtn = h('button', { class: 'btn fight-btn', onclick: () => this.startFight() }, h('span', null, t('battleview.fight')), h('i', { class: 'timer-bar' }));
    this.buyTier = 1;
    this.tierBtn = h('button', { class: 'tier-btn', onclick: () => this.cycleTier() }, h('small', null, t('battleview.buy_tier')), h('b', null, 'T1'));
    this.buyBtns = {};
    const buyRow = h('div', { class: 'buy-row' });
    for (const el of ['fire', 'water', 'earth', 'wind', 'lightning']) {
      const b = h('button', { class: `buy-btn el-${el}`, 'data-el': el, id: `buy-${el}` }, icon(el, 36), h('b', null, EL_NAME[el]), h('small', { class: 'cost' }, t('battleview.coins', { buyCost: this.db.rules.board.buyCost })));
      this.buyBtns[el] = b;
      buyRow.append(b);
    }
    this.banner = h('div', { class: 'wave-banner' });
    this.bossBar = h('div', { class: 'boss-bar' }, h('i'));
    this.hint = h('div', { class: 'hint-bubble' });
    this.tip = h('div', { class: 'unit-tip' });
    r.append(h('div', { class: 'hud-top' }, this.btnPause, h('div', { class: 'hud-mid' }, this.elTitle, this.elWave), this.btnSpeed),
      this.info, this.banner, this.hint, this.tip, h('div', { class: 'hud-bottom' }, h('div', { class: 'hud-row' }, this.xuBox, this.tierBtn, this.sellZone, this.fightBtn), buyRow));
  }

  makeBackground() {
    const W = L.W, H = L.H;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#1a1f4a'); g.addColorStop(0.5, '#2a2f66'); g.addColorStop(1, '#14173a');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 60; i++) { x.fillStyle = i % 5 ? '#4a5395' : '#fff'; x.fillRect((i * 97) % W, (i * 53) % (L.name === 'portrait' ? 440 : 500), 2, 2); }
    if (L.name === 'portrait') {
      x.fillStyle = '#1c2250'; x.fillRect(0, 140, W, 452 - 140 + 6);
      for (let i = 0; i < 36; i++) { x.fillStyle = (i + (i >> 2)) % 2 ? '#202858' : '#1a2048'; x.fillRect(((i % 9) * 60), 140 + Math.floor(i / 9) * 78, 60, 78); }
      x.fillStyle = '#ff5b6e'; for (let i = 0; i < W; i += 16) x.fillRect(i, 452 + 8, 8, 4);
      x.fillStyle = '#12163a'; x.fillRect(0, 452 + 14, W, H - 452 - 14);
    } else {
      const top = LAND_Y0 - 4, hh = LAND_RH * 4 + 4;
      x.fillStyle = '#12163a'; x.fillRect(0, top, 480, hh);
      x.fillStyle = '#1c2250'; x.fillRect(480, top, 480, hh);
      for (let i = 0; i < 24; i++) { x.fillStyle = (i + (i >> 2)) % 2 ? '#202858' : '#1a2048'; x.fillRect(480 + (i % 6) * 80, top + Math.floor(i / 6) * (hh / 4), 80, hh / 4); }
      x.fillStyle = '#ff5b6e'; for (let j = top; j < top + hh; j += 16) x.fillRect(476, j, 4, 8);
      x.fillStyle = '#0e1233'; x.fillRect(0, top + hh, W, H - top - hh);
    }
    return c;
  }
  /** Đổi hướng: dựng lại canvas/nền, giữ nguyên trạng thái Run (không nạp lại trận) */
  relayout(landscape) {
    setLayout(landscape);
    this.cv.width = L.W; this.cv.height = L.H;
    this.cv.style.width = `${L.W}px`; this.cv.style.height = `${L.H}px`;
    this.ctx.imageSmoothingEnabled = false;
    this.bg = this.makeBackground();
    if (this.fx) this.fx.clear();
    this.ghosts = []; this.projs = []; this.arcs = []; this.drag = null;
    this.root.classList.toggle('land', landscape);
  }

  // ---------------- Bắt đầu / kết thúc ----------------
  /** cfg: { mode:'stage'|'endless', stageNo, diff } */
  start(cfg) {
    this.cfg = cfg;
    const endless = cfg.mode === 'endless';
    const open = ST.openCells(cfg.stageNo || 1, endless);
    this.run = new Run(this.db, { mode: cfg.mode, stageNo: cfg.stageNo || 1, diff: cfg.diff || 'easy', meta: { ...S.meta }, open, daily: cfg.daily || null, rush: cfg.rush || null });
    this.buyTier = 1; this._hintKey = '';
    this.fx.clear();
    this.ghosts = []; this.projs = []; this.arcs = []; this.flashes = []; this.dmgT = new Map(); this.lblT = new Map();
    this.speed = Math.min(S.settings.speed || 1, Math.max(...ST.speedOptions()));
    if (!ST.speedOptions().includes(this.speed)) this.speed = 1;
    this.btnSpeed.textContent = `${this.speed}×`;
    this.active = true;
    this.drag = null; this.selected = null; this.idleT = 0;
    this.accum = 0; this.paused = false; this.ended = false; this.pendingEnd = null;
    this.tut = !endless && cfg.diff === 'easy' && cfg.stageNo <= 3 ? makeTutorial(cfg.stageNo) : null;
    this.runStartPlayMs = S.stats.playMs;
    this.elTitle.textContent = cfg.rush ? t('rush.title') : cfg.daily ? t('daily.title') : endless ? t('common.endless') : t('battleview.stage', { stageNo: cfg.stageNo, p1: ST.DIFF_NAME[cfg.diff] });
    $('#screens').classList.add('in-battle');
    this.info.classList.remove('hide'); this.root.classList.remove('boss-fight');
    this.root.classList.add('on');
    this.nextWave();
    sfx('click');
  }
  stop() {
    this.active = false;
    this.root.classList.remove('on');
    $('#screens').classList.remove('in-battle');
    this.clearHints();
  }

  nextWave() {
    const run = this.run;
    run.startNextWave();
    this.prepLeft = this.db.rules.battle.prepSeconds;
    this.selected = null;
    this.fx.clear(); this.ghosts = []; this.projs = []; this.arcs = [];
    const total = run.rush ? `/${run.rush.waves.length}` : run.daily ? `/${run.daily.maxWaves}` : run.mode === 'endless' ? '' : `/${run.totalWaves}`;
    this.elWave.textContent = t('battleview.wave_total', { n: run.waveNo, total });
    const isBoss = run.enemy.specs.some((s) => s.boss);
    for (const sp of run.enemy.specs) if (sp.special && ST.seeSpecial(sp.special)) toast(t('bestiary.new'), 'ok');
    const an = run.anomaly;
    this.showBanner(isBoss ? t('battleview.boss_banner') : t('battleview.wave_n', { n: run.waveNo }), isBoss ? 'boss' : '');
    if (an?.first) { toast(`${t(`anomaly.${an.id}.name`)}: ${t(`anomaly.${an.id}.desc`)}`, 'ok'); sfx('phase2'); }
    if (isBoss) { sfx('boss'); this.fx.shake(5, 0.4); }
    this.updateInfo();
    this.refresh();
  }
  showBanner(txt, cls = '') {
    this.banner.textContent = txt;
    this.banner.className = `wave-banner show ${cls}`;
    clearTimeout(this._bt);
    this._bt = setTimeout(() => { this.banner.className = 'wave-banner'; }, 1100);
  }
  enemyDominant() {
    const sp = this.run.enemy.specs;
    const cnt = {};
    sp.forEach((s) => { cnt[s.main] = (cnt[s.main] || 0) + (s.boss ? 3 : 1); });
    return Object.entries(cnt).sort((a, b) => b[1] - a[1])[0][0];
  }
  updateInfo() {
    const run = this.run;
    const cnt = {};
    run.enemy.specs.forEach((s) => { cnt[s.main] = (cnt[s.main] || 0) + 1; });
    const dom = this.enemyDominant();
    const counter = counterOf(this.db, dom);
    this.info.innerHTML = '';
    this.info.append(
      h('span', { class: 'info-l' }, t('battleview.enemy')),
      ...Object.entries(cnt).map(([el, n]) => h('span', { class: 'chip' }, icon(el, 18), h('b', null, `×${n}`))),
      ...this.specialChips(),
      ...this.anomalyChip(),
      h('button', { class: 'info-r counter-btn', onclick: () => { sfx('click'); this.counterWheel(); } }, t('battleview.counter'), counter ? icon(counter, 18) : null, h('b', { class: counter ? `c-${counter}` : 'c-any' }, counter ? EL_NAME[counter] : t('battleview.counter_any')), h('i', { class: 'qm' }, '?')),
    );
  }
  /** Bảng vòng khắc chế: Lửa → Gió → Đất → Nước → Lửa */
  counterWheel() {
    const was = this.paused; this.paused = true;
    const c = this.db.counter, cyc = c.cycle;
    const rows = cyc.map((el, i) => h('div', { class: 'wheel-row' }, icon(el, 28), h('b', { class: `c-${el}` }, EL_NAME[el]), h('span', null, '→'), icon(cyc[(i + 1) % 4], 28), h('b', { class: `c-${cyc[(i + 1) % 4]}` }, EL_NAME[cyc[(i + 1) % 4]]), h('em', null, `×${c.beat}`)));
    const m = openModal([
      h('h3', null, t('battleview.wheel_title')),
      h('p', { class: 'sub' }, t('battleview.wheel_text', { beat: c.beat, beaten: c.beaten })),
      h('div', { class: 'wheel' }, rows),
      h('p', { class: 'small-note' }, t('battleview.wheel_tip')),
      h('div', { class: 'btn-row' }, h('button', { class: 'btn primary', onclick: () => { sfx('click'); m.close(); } }, t('common.close'))),
    ], { onClose: () => { this.paused = was; } });
  }
  anomalyChip() {
    const an = this.run.anomaly;
    if (!an) return [];
    return [h('button', { class: 'chip sp an', onclick: () => { sfx('click'); toast(`${t(`anomaly.${an.id}.name`)}: ${t(`anomaly.${an.id}.desc`)}`); } }, h('b', null, `⚡ ${t(`anomaly.${an.id}.name`)}`))];
  }
  /** Chip cho quái đặc biệt trong wave: chạm để xem mô tả */
  specialChips() {
    const cnt = {};
    this.run.enemy.specs.forEach((s) => { if (s.special) cnt[s.special] = (cnt[s.special] || 0) + 1; });
    return Object.entries(cnt).map(([id, n]) => {
      const d = this.db.enemyDefs[id];
      return h('button', { class: 'chip sp', onclick: () => { sfx('click'); toast(`${d.name}: ${d.desc}`); } }, h('b', null, `${d.name} ×${n}`));
    });
  }
  /** Bàn đầy, không còn ô ghép được mà vẫn dư Xu: nhắc bán quân yếu (mỗi wave một lần) */
  fullBoardHint() {
    const run = this.run;
    if (run.phase !== 'prep' || run.board.freeCount() > 0 || run.board.anyMerge() || run.xu < this.db.rules.board.buyCost) return;
    if (this._hintKey === `${run.waveNo}:${run.mode}`) return;
    this._hintKey = `${run.waveNo}:${run.mode}`;
    toast(t('battleview.board_full_hint', { xu: run.xu }), 'ok');
    this.sellZone.classList.remove('shake'); void this.sellZone.offsetWidth; this.sellZone.classList.add('shake');
  }
  refresh() {
    this.fullBoardHint();
    const run = this.run;
    const cost = this.db.rules.board.buyCost;
    this.xuBox.innerHTML = '';
    this.xuBox.append(icon('xu', 22), h('b', null, String(run.xu)), h('small', null, t('battleview.coins_2')));
    if (!run.tierUnlocked(this.buyTier)) this.buyTier = 1;
    const bc = run.buyCostOf(this.buyTier);
    this.tierBtn.style.display = run.mode === 'endless' ? '' : 'none';
    this.tierBtn.lastChild.textContent = `T${this.buyTier}`;
    this.tierBtn.classList.toggle('on', this.buyTier > 1);
    this.tierBtn.classList.toggle('dis', run.phase !== 'prep');
    for (const [el, b] of Object.entries(this.buyBtns)) {
      b.classList.toggle('dis', run.phase !== 'prep' || run.xu < bc || (run.daily && !run.daily.elements.includes(el)));
      b.classList.toggle('locked-el', !!run.daily && !run.daily.elements.includes(el));
      b.querySelector('.cost').textContent = t('battleview.coins', { buyCost: bc });
      b.classList.toggle('hi-tier', this.buyTier > 1);
    }
    const ctr = run.enemy ? counterOf(this.db, this.enemyDominant()) : null;
    for (const [el, b] of Object.entries(this.buyBtns)) {
      b.classList.toggle('counter', el === ctr && run.phase === 'prep');
      let tag = b.querySelector('.ctag');
      if (el === ctr && !tag) { tag = h('i', { class: 'ctag' }, t('battleview.counter_tag')); b.append(tag); }
      else if (el !== ctr && tag) tag.remove();
    }
    const pctRefund = Math.round(run.board.sellValue ? (run.sellRefund * 100) : 50);
    this.sellZone.lastChild.textContent = run.waveIdx <= 0 ? t('battleview.sell_full') : t('battleview.sell_half', { pct: pctRefund });
    const prep = run.phase === 'prep';
    this.fightBtn.classList.toggle('dis', !prep);
    this.sellZone.classList.toggle('dis', !prep);
    this.fightBtn.firstChild.textContent = prep ? (run.board.units().length ? t('battleview.fight') : t('battleview.fight')) : '...';
  }

  // ---------------- Thao tác ----------------
  cycleSpeed() {
    const opts = ST.speedOptions();
    if (opts.length === 1) {
      sfx('error');
      toast(t('battleview.1_5x_speed_unlocks_after'), '');
      return;
    }
    this.speed = opts[(opts.indexOf(this.speed) + 1) % opts.length];
    S.settings.speed = this.speed; ST.persist();
    this.btnSpeed.textContent = `${this.speed}×`;
    sfx('click');
  }
  pauseMenu() {
    if (!this.active || this.ended) return;
    this.paused = true;
    this.app.pauseMenu(() => { this.paused = false; }, () => { this.quit(); });
  }
  quit() { this.ended = true; this.paused = false; this.stop(); this.app.onQuit(this.cfg); }

  buy(el, cell = -1) {
    const run = this.run;
    if (run.phase !== 'prep') return false;
    const tier = this.buyTier;
    if (run.xu < run.buyCostOf(tier)) { sfx('error'); this.flashBtn(el); toast(t('battleview.not_enough_coins')); return false; }
    if (run.board.freeCount() === 0) { sfx('error'); toast(t('battleview.no_free_cells_merge_or')); return false; }
    let c = cell;
    if (c >= 0 && run.board.cells[c]) {
      // thả lên quân cùng hệ cấp 1: mua vào ô trống rồi ghép luôn
      const occ = run.board.def(c);
      if (tier === 1 && occ && occ.id === `${el}_1`) {
        const nc = run.buy(el, -1);
        if (nc < 0) return false;
        this.afterBuy(nc, el);
        const r = run.drop(nc, c);
        this.afterDrop(r, nc, c);
        this.refresh();
        return true;
      }
      c = -1;
    }
    c = run.buy(el, c, tier);
    if (c < 0) { sfx('error'); this.flashBtn(el); toast(t('battleview.cant_place_there')); return false; }
    this.afterBuy(c, el, tier);
    this.refresh();
    return true;
  }
  afterBuy(c, el, tier = 1) {
    sfx('buy'); haptic(10);
    const p = cellCenter(c);
    this.fx.burst(p.x, p.y - 30, [EL_COLORS[el], '#fff'], 8, { speed: 70 });
    this.cellPop(c);
    if (ST.seeUnit(`${el}_${tier}`)) this.codexToast();
    this.updateInfo();
  }
  /** Chọn cấp quân khi mua (Endless): T1 → T2 → T3 → T4; cấp chưa mở hiện thông báo wave cần đạt */
  cycleTier() {
    const run = this.run;
    if (run.mode !== 'endless' || run.phase !== 'prep') { sfx('error'); return; }
    const next = this.buyTier >= 4 ? 1 : this.buyTier + 1;
    if (!run.tierUnlocked(next)) {
      if (next > 1) { sfx('error'); toast(t('battleview.tier_locked', { tier: next, wave: this.db.rules.endless.directBuy.unlockWave[next] })); }
      this.buyTier = 1;
    } else this.buyTier = next;
    sfx('click'); this.refresh();
  }
  cellPop(c) { (this.pops ||= {})[c] = 0.28; }
  codexToast() { toast(t('battleview.codex_new_entries_to_claim'), 'ok'); }
  flashBtn(el) { const b = this.buyBtns[el]; b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); }

  afterDrop(r, from, to) {
    const run = this.run;
    if (r.type === 'merge') {
      const def = this.db.units[r.result];
      const p = cellCenter(to);
      const el = def.main;
      const big = def.tier >= 4;
      this.fx.burst(p.x, p.y - 36, [EL_COLORS[el], '#fff', '#ffe27a'], big ? 26 : 14, { speed: big ? 150 : 100 });
      this.fx.ring(p.x, p.y - 36, EL_COLORS[el], big ? 80 : 56);
      this.fx.text(p.x, p.y - 80, def.name, '#ffe27a', { size: 14, life: 1.1 });
      this.cellPop(to);
      const isNew = !S.codex.seen[def.id];
      if (def.elements.length > 1) { this.hybridMerge(p, def, isNew); sfx('hybrid'); this.fx.shake(6, 0.35); haptic(40); }
      else if (big) { sfx('merge4'); this.fx.shake(4, 0.25); haptic(30); }
      else { sfx('merge'); haptic(15); }
      ST.noteEvent('merge', 1);
      if (def.tier >= 3) ST.noteEvent('tier3', 1);
      if (ST.seeUnit(def.id)) this.codexToast();
    } else if (r.type === 'move' || r.type === 'swap') {
      sfx('place');
    } else if (r.type === 'locked') {
      sfx('error'); toast(t('battleview.this_cell_is_locked_unlock'));
    }
    this.selected = null;
    this.updateInfo();
    this.refresh();
  }
  starUpCell(i) {
    const run = this.run;
    const c = run.starUp(i);
    if (c < 0) { sfx('error'); toast(t('battleview.not_enough_coins')); return; }
    const p = cellCenter(i);
    this.fx.text(p.x, p.y - 80, `★${run.board.cells[i].star}`, '#ffd23f', { size: 22, life: 0.9 });
    this.fx.burst(p.x, p.y - 40, ['#ffd23f', '#ffffff', '#fff2a0'], 14, { speed: 110, life: 0.6 });
    this.fx.ring(p.x, p.y - 40, '#ffd23f', 60, 0.4);
    sfx('merge'); this.cellPop(i);
    this.refresh(); this.updateUnitInfo();
  }
  sellCell(i) {
    const run = this.run;
    const v = run.sell(i);
    if (v) {
      const p = cellCenter(i);
      this.fx.text(p.x, p.y - 50, t('battleview.coins_3', { v }), '#ffd23f', { size: 16 });
      this.fx.burst(p.x, p.y - 30, ['#ffd23f', '#fff2a0'], 8);
      sfx('sell');
    }
    this.selected = null;
    this.refresh();
  }

  startFight() {
    const run = this.run;
    if (run.phase !== 'prep') return;
    if (!run.board.units().length) { sfx('error'); toast(t('battleview.buy_at_least_1_unit')); return; }
    this.selected = null; this.drag = null;
    this.hint.classList.remove('show');
    run.fight(true);
    this.hideTip();
    this.accum = 0; this.pops = {};
    this.fightBtn.style.setProperty('--t', 0);
    this.projs = []; this.ghosts = [];
    sfx('fight');
    this.refresh();
    this.info.classList.add('hide');
    if (run.enemy.specs.some((s) => s.boss)) $('#screen-battle').classList.add('boss-fight');
  }

  // ---------------- Input ----------------
  toLocal(e) {
    const r = this.cv.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * L.W) / r.width, y: ((e.clientY - r.top) * L.H) / r.height };
  }
  cellAt(x, y) {
    for (let i = 0; i < 12; i++) { const r = cellRect(i); if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return i; }
    return -1;
  }
  overSell(e) {
    const r = this.sellZone.getBoundingClientRect();
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  }
  bindInput() {
    this.cv.addEventListener('pointerdown', (e) => { this.touchTip(e); this.onDown(e); });
    this.cv.addEventListener('pointermove', (e) => this.hoverTip(e));
    this.cv.addEventListener('pointerleave', () => this.hideTip());
    window.addEventListener('pointermove', (e) => this.onMove(e));
    window.addEventListener('pointerup', (e) => this.onUp(e));
    window.addEventListener('pointercancel', () => { this.drag = null; });
    for (const [el, b] of Object.entries(this.buyBtns)) {
      b.addEventListener('pointerdown', (e) => {
        if (!this.active || this.run.phase !== 'prep') return;
        if (this.run.daily && !this.run.daily.elements.includes(el)) { e.preventDefault(); sfx('error'); toast(t('daily.element_locked')); return; }
        e.preventDefault();
        this.drag = { kind: 'buy', el, sx: e.clientX, sy: e.clientY, moved: false, pid: e.pointerId };
      });
    }
  }
  /** Va chạm riêng của từng hybrid (ít hạt để không nặng máy) */
  hybridImpact(skill, p, t) {
    const c = HYBRID_FX[skill], y = p.y - 40 * L.k;
    if (skill === 'ice') { this.fx.burst(p.x, y, c, 9, { speed: 130, life: 0.45, size: 3 }); this.fx.ring(p.x, y, '#bff4ff', 46 * L.k, 0.3); }
    else if (skill === 'lava') { this.fx.burst(p.x, y, c, 8, { speed: 90, life: 0.55, gravity: 320, up: 90 }); }
    else if (skill === 'steam') { this.fx.rise(p.x, y, c, 5, { w: 36 }); }
    else if (skill === 'sand') { this.fx.burst(p.x, y, c, 8, { speed: 110, life: 0.4, gravity: 120 }); this.fx.ring(p.x, y, '#e8c27a', 40 * L.k, 0.28); }
    else if (skill === 'firestorm') { this.fx.burst(p.x, y, c, 8, { speed: 120, life: 0.45 }); this.fx.ring(p.x, y, '#ff8a3c', 52 * L.k, 0.3); }
    else if (skill === 'wood') { this.fx.rise(p.x, y, c, 5, { w: 40 }); this.fx.burst(p.x, y, c, 4, { speed: 70, life: 0.4 }); }
    else if (skill === 'plasma') { this.fx.burst(p.x, y, c, 9, { speed: 130, life: 0.45 }); this.fx.ring(p.x, y, '#ff4a7a', 50 * L.k, 0.3); }
    else if (skill === 'tesla') { this.fx.burst(p.x, y, c, 8, { speed: 150, life: 0.3, size: 2 }); this.fx.ring(p.x, y, '#ffe95a', 42 * L.k, 0.22); }
    else if (skill === 'magnet') { this.fx.burst(p.x, y, c, 7, { speed: 80, life: 0.4, gravity: 160 }); this.fx.ring(p.x, y, '#b06bff', 48 * L.k, 0.3); }
    else if (skill === 'tempest') { this.fx.burst(p.x, y, c, 8, { speed: 140, life: 0.35 }); this.fx.ring(p.x, y, '#6de0fb', 44 * L.k, 0.28); }
    void t;
  }
  /** Ghép ra hybrid: vòng sáng hai màu, hai luồng hạt đối xứng, chớp trắng trên ô, chữ HYBRID! */
  hybridMerge(p, def, isNew) {
    const [a, b] = def.elements.map((e) => EL_COLORS[e]);
    const y = p.y - 36;
    this.fx.burst(p.x, y, [a, '#ffffff'], 16, { speed: 170, dir: 0, spread: 1.0, life: 0.7 });
    this.fx.burst(p.x, y, [b, '#ffffff'], 16, { speed: 170, dir: Math.PI, spread: 1.0, life: 0.7 });
    this.fx.burst(p.x, y, [a, b, '#ffe27a', '#ffffff'], 18, { speed: 90, life: 0.9, up: 120, gravity: 60 });
    this.fx.rise(p.x, y + 20, [a, b], 10, { w: 70 });
    this.fx.ring(p.x, y, '#ffffff', 46, 0.28);
    this.fx.ring(p.x, y, a, 96, 0.55);
    this.fx.ring(p.x, y, b, 70, 0.7);
    this.fx.text(p.x, p.y - 118, isNew ? t('battleview.new_hybrid') : t('battleview.hybrid'), '#ffe27a', { size: 24, life: 1.4, vy: -26 });
    this.flashes.push({ x: p.x, y: p.y, a, b, t: 0, life: 0.7 });
    setTimeout(() => {
      if (!this.active) return;
      this.fx.burst(p.x, y, [a, b, '#ffffff'], 20, { speed: 210, life: 0.6 });
      this.fx.ring(p.x, y, '#ffe27a', 118, 0.45);
    }, 170);
  }
  /** Hào quang hai màu dưới chân quân hybrid + vài hạt lấp lánh */
  hybridAura(x, y, def, id = 0) {
    const ctx = this.ctx;
    const [a, b] = def.elements.map((e) => EL_COLORS[e]);
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 4 + id);
    const rx = (30 + 3 * pulse) * (L.name === 'portrait' ? 1 : 0.85), ry = rx * 0.3;
    ctx.save();
    ctx.globalAlpha = 0.5 + 0.25 * pulse;
    ctx.fillStyle = a; ctx.beginPath(); ctx.ellipse(Math.round(x), Math.round(y), rx, ry, 0, Math.PI / 2, Math.PI * 1.5); ctx.fill();
    ctx.fillStyle = b; ctx.beginPath(); ctx.ellipse(Math.round(x), Math.round(y), rx, ry, 0, -Math.PI / 2, Math.PI / 2); ctx.fill();
    ctx.globalAlpha = 0.9; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(Math.round(x), Math.round(y), rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    this.sparkT = this.sparkT || {};
    if ((this.sparkT[id] = (this.sparkT[id] || 0) - 1) <= 0 && this.fx.parts.length < 160) { this.sparkT[id] = 28 + (id % 5) * 6; this.fx.rise(x, y - 20, [a, b, '#ffffff'], 1, { w: 44 }); }
  }

  // ---------------- Tooltip mô tả quân / quái ----------------
  /** Tìm quân hoặc quái dưới điểm p (toạ độ logic). Trả về mô tả gọn để dựng tooltip. */
  targetAt(p) {
    const run = this.run;
    if (!run || !run.enemy) return null;
    const cands = [];
    const add = (c) => {
      const sc = c.sc, half = (c.boss ? 64 : 32) * sc * 0.38, tall = (c.boss ? 64 : 32) * sc * 0.82;
      if (p.x >= c.x - half && p.x <= c.x + half && p.y >= c.y - tall && p.y <= c.y + 8) cands.push({ ...c, d: Math.abs(p.x - c.x) + Math.abs(p.y - (c.y - tall / 2)) });
    };
    if (run.phase === 'battle' && run.battle) {
      for (const u of run.battle.units) {
        if (!u.alive) continue;
        const pos = this.posOf(u), sp = this.spriteFor(u);
        add({ x: pos.x, y: pos.y - 6, boss: !!u.boss, sc: u.boss ? (u.mini ? L.miniSc : L.bossSc) : SC() * spriteBoost(sp.sprite), side: u.side, defId: u.defId, special: u.special, bossId: u.spec?.bossId, mini: u.mini, hp: u.hp, maxHp: u.maxHp, atk: u.atk, as: u.as, main: u.main });
      }
    } else {
      run.enemy.specs.forEach((sp) => {
        const pos = sp.boss ? bossPos(sp.depth) : enemyPos(sp.col, sp.depth);
        add({ x: pos.x, y: pos.y, boss: !!sp.boss, sc: sp.boss ? (sp.mini ? L.miniSc : L.bossSc) : SC() * spriteBoost(sp.special ? sp.sprite : this.db.units[sp.defId].spriteSet), side: 1, defId: sp.defId, special: sp.special, bossId: sp.bossId, mini: sp.mini, hp: sp.hp, maxHp: sp.hp, atk: sp.atk, as: sp.as, main: sp.main });
      });
      for (const u of run.board.units()) {
        const pos = cellCenter(u.i), st = this.playerStats(u.defId);
        add({ x: pos.x, y: pos.y - 6, sc: SC() * spriteBoost(u.def.spriteSet), side: 0, defId: u.defId, hp: st.hp, maxHp: st.hp, atk: st.atk, as: u.def.as, main: u.def.main });
      }
    }
    cands.sort((a, b) => a.d - b.d);
    return cands[0] || null;
  }
  tipKey(g) { return `${g.side}:${g.special || g.bossId || g.defId}:${Math.round(g.x)}:${Math.round(g.y)}`; }
  tipDom(g) {
    const db = this.db;
    let name, desc, tier = 0, elems;
    if (g.bossId) { const b = db.bosses[g.bossId]; name = b.name; desc = b.desc; elems = [g.main]; }
    else if (g.special) { const d = db.enemyDefs[g.special]; name = d.name; desc = d.desc; elems = [g.main]; }
    else { const d = db.units[g.defId]; name = d.name; desc = d.desc; tier = d.tier; elems = d.elements; }
    const cyc = db.counter.cycle, weak = counterOf(db, g.main), strong = cyc.indexOf(g.main) < 0 ? null : cyc[(cyc.indexOf(g.main) + 1) % cyc.length];
    const nm = (e) => h('b', { class: `c-${e}` }, icon(e, 16), EL_NAME[e]);
    const tag = g.side === 1 ? (g.bossId ? t('battleview.tip_boss') : t('battleview.tip_enemy')) : '';
    return [
      h('div', { class: 'tip-title' }, ...elems.map((e) => icon(e, 20)), h('b', null, name), tier ? h('em', null, `T${tier}`) : null, tag ? h('i', { class: 'tip-tag' }, tag) : null),
      h('div', { class: 'tip-stats' }, t('battleview.tip_stats', { hp: Math.round(g.hp), atk: g.atk.toFixed(1), as: (+g.as).toFixed(2) }), g.hp < g.maxHp ? h('small', null, ` (${t('battleview.tip_hp_now', { cur: Math.round(g.hp), max: Math.round(g.maxHp) })})`) : null),
      desc ? h('div', { class: 'tip-desc' }, desc) : null,
      h('div', { class: 'tip-rel' }, weak ? h('span', null, t('battleview.tip_weak', { el: '' }), nm(weak)) : h('span', null, t('battleview.tip_neutral')), strong ? h('span', null, t('battleview.tip_strong', { el: '' }), nm(strong)) : null),
    ];
  }
  showTip(g, p, ms = 0) {
    this.tip.replaceChildren(...this.tipDom(g).filter(Boolean));
    this.tip.classList.add('show');
    const w = this.tip.offsetWidth || 220, hgt = this.tip.offsetHeight || 110;
    let x = p.x + 16, y = p.y - hgt - 14;
    if (x + w > L.W - 6) x = p.x - w - 16;
    x = Math.max(6, Math.min(L.W - w - 6, x));
    if (y < 6) y = Math.min(L.H - hgt - 6, p.y + 22);
    this.tip.style.left = `${Math.round(x)}px`; this.tip.style.top = `${Math.round(y)}px`;
    this.tipKeyNow = this.tipKey(g);
    this.tipUntil = ms ? this.t + ms / 1000 : 0;
  }
  hideTip() { this.tip.classList.remove('show'); this.tipKeyNow = null; this.tipUntil = 0; }
  /** Chuột: rê vào quân/quái là hiện mô tả */
  hoverTip(e) {
    if (e.pointerType !== 'mouse' || !this.active || this.paused || modalOpen()) return;
    if (this.drag?.moved) { this.hideTip(); return; }
    const p = this.toLocal(e), g = this.targetAt(p);
    if (!g) { this.hideTip(); return; }
    if (this.tipKey(g) === this.tipKeyNow) { this.showTip(g, p); return; }
    this.showTip(g, p);
  }
  /** Chạm: chạm vào quái (hoặc bất kỳ quân/quái khi đang đánh) để xem mô tả vài giây */
  touchTip(e) {
    if (e.pointerType === 'mouse' || !this.active || this.paused || modalOpen()) return;
    const p = this.toLocal(e), g = this.targetAt(p);
    if (g && (g.side === 1 || this.run.phase === 'battle')) this.showTip(g, p, 3200); else this.hideTip();
  }
  onDown(e) {
    if (!this.active || this.paused || this.run.phase !== 'prep') return;
    const p = this.toLocal(e);
    const c = this.cellAt(p.x, p.y);
    this.idleT = 0;
    if (c >= 0 && this.run.board.cells[c]) {
      this.drag = { kind: 'unit', from: c, sx: e.clientX, sy: e.clientY, p, moved: false, pid: e.pointerId };
    } else if (c < 0) this.selected = null;
    this.updateUnitInfo();
  }
  onMove(e) {
    const d = this.drag;
    if (!d || !this.active) return;
    const dist = Math.hypot(e.clientX - d.sx, e.clientY - d.sy);
    if (!d.moved && dist > 9) d.moved = true;
    if (d.moved) { d.p = this.toLocal(e); d.sell = this.overSell(e); this.sellZone.classList.toggle('hot', d.kind === 'unit' && d.sell); this.idleT = 0; }
  }
  onUp(e) {
    const d = this.drag;
    this.drag = null;
    this.sellZone.classList.remove('hot');
    if (!d || !this.active || this.run.phase !== 'prep') return;
    const p = this.toLocal(e);
    if (d.kind === 'buy') {
      if (!d.moved) { this.buy(d.el); return; }
      const c = this.cellAt(p.x, p.y);
      this.buy(d.el, c);
      return;
    }
    // unit
    if (!d.moved) { // chạm: chọn / bỏ chọn
      this.selected = this.selected === d.from ? null : d.from;
      sfx('click');
      this.updateUnitInfo();
      return;
    }
    if (this.overSell(e)) { this.sellCell(d.from); this.updateUnitInfo(); return; }
    const to = this.cellAt(p.x, p.y);
    if (to < 0) { sfx('back'); return; }
    const r = this.run.drop(d.from, to);
    this.afterDrop(r, d.from, to);
    this.updateUnitInfo();
  }
  updateUnitInfo() {
    const run = this.run;
    const sel = this.selected;
    if (sel == null || !run.board.cells[sel]) { this.info.classList.remove('unit'); this.updateInfo(); return; }
    const def = run.board.def(sel);
    const st = ST.S && run.board.cells[sel] ? null : null;
    void st;
    const stats = run.board.cells[sel] ? this.playerStats(def.id) : null;
    const star = run.board.cells[sel].star || 0, sm = starMult(this.db, star);
    stats.hp *= sm; stats.atk *= sm;
    const sc = run.canStar(sel) ? starCost(this.db, star) : null;
    this.info.classList.add('unit');
    this.info.innerHTML = '';
    this.info.append(
      icon(def.main, 22),
      h('div', { class: 'ui-txt' }, h('b', null, t('battleview.tier', { name: def.name, tier: def.tier }) + (star ? ` ★${star}` : '')), h('small', null, t('battleview.unit_stats', { hp: Math.round(stats.hp), atk: stats.atk.toFixed(1), desc: def.desc }))),
      sc != null ? h('button', { class: `btn small star${run.xu < sc ? ' dis' : ''}`, onclick: () => this.starUpCell(sel) }, t('battleview.star_up', { cost: sc })) : null,
      h('button', { class: 'btn small sell', onclick: () => { this.sellCell(sel); this.updateUnitInfo(); } }, t('battleview.sell_2', { sellValue: run.board.sellValue(sel) })),
    );
  }
  playerStats(defId) {
    const d = this.db.units[defId];
    let b = 0;
    for (const e of d.elements) b += S.meta[e] || 0;
    b = (b / d.elements.length) * this.db.meta.bonusPerLevel;
    return { hp: d.hp * (1 + b), atk: d.atk * (1 + b) };
  }

  // ---------------- Vòng lặp ----------------
  loop(ts) {
    const dt = Math.min(0.05, (ts - (this.last || ts)) / 1000);
    this.last = ts;
    this.t += dt;
    if (this.active) {
      this.update(dt);
      this.render();
    }
    requestAnimationFrame((t2) => this.loop(t2));
  }

  update(dt) {
    const run = this.run;
    this.fx.update(dt);
    if (this.pops) for (const k of Object.keys(this.pops)) { this.pops[k] -= dt; if (this.pops[k] <= 0) delete this.pops[k]; }
    this.ghosts = this.ghosts.filter((g) => (g.t += dt) < 0.45);
    this.projs = this.projs.filter((p) => (p.t += dt) < p.life);
    this.arcs = this.arcs.filter((a) => (a.t += dt) < a.life);
    if (this.flashes) this.flashes = this.flashes.filter((f) => (f.t += dt) < f.life);
    // tự chữa: cờ pause chỉ hợp lệ khi còn hộp thoại đang mở (Back/chạm nền có thể đóng hộp mà không qua nút Close)
    if (this.tipUntil && this.t > this.tipUntil) this.hideTip();
    if (this.paused && !modalOpen() && !this.ended) this.paused = false;
    if (this.paused || this.ended) return;
    if (this.tut) this.tut.update(this);
    if (run.phase === 'prep') {
      const busy = this.drag?.moved || ($('#modal').children.length > 0);
      const auto = S.settings.autostart && !this.tut && !busy;
      if (auto) this.prepLeft -= dt;
      const frac = Math.max(0, this.prepLeft / this.db.rules.battle.prepSeconds);
      this.fightBtn.style.setProperty('--t', S.settings.autostart && !this.tut ? frac : 0);
      if (auto && this.prepLeft <= 0) this.startFight();
      this.idleT += dt;
      return;
    }
    if (run.phase === 'battle') {
      this.accum += dt * this.speed;
      let n = 0;
      while (this.accum >= DT && n < 12 && run.phase === 'battle') {
        this.accum -= DT; n++;
        const done = run.tick();
        this.handleEvents();
        if (done) { this.onBattleEnd(); break; }
      }
      return;
    }
  }

  handleEvents() {
    const b = this.run.battle;
    const ev = b.events.splice(0, b.events.length);
    const by = (uid) => b.units[uid - 1];
    for (const e of ev) {
      if (e.type === 'attack') {
        const s = by(e.src), t = by(e.tgt);
        if (!s || !t) continue;
        const a = this.posOf(s), c = this.posOf(t);
        const col = EL_COLORS[e.el] || '#fff';
        s.vdir = { x: Math.sign(c.x - a.x), y: Math.sign(c.y - a.y) };
        const sf = SPECIAL_FX[e.special];
        if (e.special === 'striker') { this.fx.burst(c.x, c.y - 40, sf, 8, { speed: 150, life: 0.3 }); this.fx.burst((a.x + c.x) / 2, (a.y + c.y) / 2 - 40, sf, 4, { speed: 40, life: 0.25 }); }
        else if (sf) this.projs.push({ x0: a.x, y0: a.y - 40 * L.k, x1: c.x, y1: c.y - 40 * L.k, t: 0, life: e.special === 'spitter' ? 0.3 : 0.24, c: sf[0], el: e.el, side: s.side, sp: e.special });
        else if (HYBRID_FX[e.skill]) { if (e.skill !== 'wood') this.projs.push({ x0: a.x, y0: a.y - 40 * L.k, x1: c.x, y1: c.y - 40 * L.k, t: 0, life: e.skill === 'sand' ? 0.3 : 0.26, c: HYBRID_FX[e.skill][0], el: e.el, hy: e.skill, side: s.side }); else this.fx.rise(a.x, a.y - 40, HYBRID_FX.wood, 3, { w: 30 }); }
        else if (!(s.skill === 'earth' || s.skill === 'wood' || s.boss && s.main === 'earth')) this.projs.push({ x0: a.x, y0: a.y - 40, x1: c.x, y1: c.y - 40, t: 0, life: 0.24, c: col, el: e.el, side: s.side });
      } else if (e.type === 'hit') {
        const t = by(e.tgt);
        if (!t) continue;
        const p = this.posOf(t);
        const last = this.dmgT.get(t.uid) || 0;
        const crit = e.cm > 1, weak = e.cm < 1;
        if (e.cm !== 1 && this.run.battle.t - (this.lblT.get(t.uid) || -9) >= 1) {
          this.lblT.set(t.uid, this.run.battle.t);
          this.fx.text(p.x, p.y - 104 * L.k, crit ? tr('battleview.effective') : tr('battleview.resisted'), crit ? '#ffe27a' : '#9aa3c0', { size: crit ? 15 : 12, life: 0.7, vy: -30 });
        }
        if (this.run.battle.t - last >= 0.2) {
          this.dmgT.set(t.uid, this.run.battle.t);
          this.fx.text(p.x, p.y - (t.boss ? 150 : 84) * L.k, String(Math.max(1, Math.round(e.dmg))), crit ? '#ffe27a' : weak ? '#9aa3c0' : e.side === 0 ? '#ff8a8a' : '#ffffff', { size: crit ? 17 : 13, life: 0.7 });
        }
        const src = by(e.src);
        this.fx.burst(p.x, p.y - 40, SPECIAL_FX[src?.special] || [EL_COLORS[t.main] || '#fff', '#fff'], 3, { speed: 60, life: 0.35 });
        if (HYBRID_FX[src?.skill]) this.hybridImpact(src.skill, p, t);
        sfx(src?.boss ? 'hit_boss' : HYBRID_FX[src?.skill] ? `hit_${src.skill}` : `hit_${src?.main || 'fire'}`);
      } else if (e.type === 'dot') {
        const t = by(e.tgt); if (!t) continue; const p = this.posOf(t);
        this.fx.text(p.x, p.y - 70 * L.k, String(Math.round(e.dmg)), e.kind === 'poison' ? '#9aff3a' : '#ff9d3a', { size: 11, life: 0.6 });
        if (e.kind === 'poison') this.fx.rise(p.x, p.y - 20, ['#7cff4a', '#c04aff'], 2);
      } else if (e.type === 'death') {
        const t = by(e.uid || e.tgt) || b.units.find((u) => u.uid === e.uid);
        const p = t ? this.posOf(t) : { ...L.mid };
        if (t) this.ghosts.push({ ...this.spriteFor(t), x: p.x, y: p.y, t: 0, boss: t.boss });
        this.fx.burst(p.x, p.y - 40, [EL_COLORS[t?.main] || '#fff', '#fff', '#555'], t?.boss ? 40 : 14, { speed: t?.boss ? 200 : 120, life: 0.7 });
        if (t?.boss) { this.fx.shake(8, 0.5); sfx('boss'); } else sfx('death');
      } else if (e.type === 'heal') {
        const t = by(e.tgt); if (!t) continue; const p = this.posOf(t);
        this.fx.rise(p.x, p.y - 20, ['#7cff7c', '#d4ffd4'], 5);
        if (e.amt >= 1) this.fx.text(p.x, p.y - 80, `+${Math.round(e.amt)}`, '#7cff7c', { size: 12, life: 0.7 });
        sfx('heal');
      } else if (e.type === 'status') {
        const t = by(e.tgt); if (!t) continue;
        const pp = this.posOf(t);
        if (e.kind === 'stun' || e.kind === 'freeze') sfx('stun');
        else if (e.kind === 'poison') this.fx.burst(pp.x, pp.y - 36 * L.k, SPECIAL_FX.spitter, 5, { speed: 50, life: 0.5 });
        else if (e.kind === 'slow') this.fx.burst(pp.x, pp.y - 36 * L.k, SPECIAL_FX.hexer, 5, { speed: 50, life: 0.5 });
      } else if (e.type === 'steamBurst') {
        const t = by(e.tgt); if (t) { const p = this.posOf(t); this.fx.ring(p.x, p.y - 36 * L.k, '#f4f8ff', 90 * L.k, 0.45); this.fx.ring(p.x, p.y - 36 * L.k, '#ffb04a', 60 * L.k, 0.35); this.fx.rise(p.x, p.y - 30 * L.k, ['#f4f8ff', '#dfe9f7', '#ffb04a'], 10, { w: 90 * L.k }); sfx('hit_steam'); }
      } else if (e.type === 'arc') {
        const a = by(e.from), c = by(e.tgt); if (!a || !c) continue;
        const pa = this.posOf(a), pc = this.posOf(c);
        this.arcs.push({ x0: pa.x, y0: pa.y - 40 * L.k, x1: pc.x, y1: pc.y - 40 * L.k, t: 0, life: 0.22 });
        this.fx.burst(pc.x, pc.y - 40 * L.k, ['#b06bff', '#ffe95a', '#ffffff'], 5, { speed: 90, life: 0.3 }); sfx('hit_lightning');
      } else if (e.type === 'blast') {
        const t = by(e.tgt); if (t) { const p = this.posOf(t); this.fx.ring(p.x, p.y - 36 * L.k, '#ffe040', 80 * L.k, 0.4); this.fx.ring(p.x, p.y - 36 * L.k, '#ff4a7a', 55 * L.k, 0.3); this.fx.burst(p.x, p.y - 36 * L.k, ['#ff4a7a', '#ffe040', '#fff'], 14, { speed: 170, life: 0.5 }); this.fx.shake(3, 0.2); sfx('hit_plasma'); }
      } else if (e.type === 'shockRow') {
        const t = by(e.tgt); if (t) { const p = this.posOf(t); this.fx.ring(p.x, p.y - 30 * L.k, '#b06bff', 100 * L.k, 0.4); this.fx.burst(p.x, p.y - 30 * L.k, ['#b06bff', '#ffe95a'], 10, { speed: 140, life: 0.4 }); sfx('hit_magnet'); }
      } else if (e.type === 'pool') {
        const pp = e.side === 1 ? enemyPos(e.col, e.depth) : cellCenter(e.col + e.depth * 4);
        this.fx.burst(pp.x, pp.y - 6, ['#ff5a14', '#ffd23f', '#5a1a10'], 8, { speed: 70, life: 0.45, up: 60 });
      } else if (e.type === 'phase2') {
        const boss = by(e.uid); const p = this.posOf(boss);
        this.fx.ring(p.x, p.y - 60, '#ff3b5c', 130, 0.6); this.fx.shake(9, 0.6); sfx('phase2');
        this.fx.text(p.x, p.y - 170, t('battleview.phase_2'), '#ff3b5c', { size: 22, life: 1.2 });
      } else if (e.type === 'aura') {
        this.fx.ring(L.board.x, L.board.y, '#ff8a3c', 260 * L.k, 0.5);
      } else if (e.type === 'shieldUp') {
        const t = by(e.uid); const p = this.posOf(t);
        this.fx.ring(p.x, p.y - 60 * L.k, e.special ? '#ffe27a' : '#6fd6ff', 100 * (e.special ? L.k : 1), 0.5);
      } else if (e.type === 'steamBurst') {
        const tg = by(e.tgt); if (!tg) continue; const p = this.posOf(tg);
        this.fx.burst(p.x, p.y - 36 * L.k, ['#ffffff', '#d4e0f0', '#ffb300'], 14, { speed: 110, life: 0.5 });
        this.fx.ring(p.x, p.y - 36 * L.k, '#d4e0f0', 80 * L.k, 0.35);
      } else if (e.type === 'explode') {
        const tg = by(e.tgt), sr = by(e.uid); const p = tg ? this.posOf(tg) : this.posOf(sr);
        this.fx.burst(p.x, p.y - 40 * L.k, SPECIAL_FX.imp.concat(['#ffffff']), 30, { speed: 190, life: 0.6 });
        this.fx.ring(p.x, p.y - 40 * L.k, '#ff8a3c', 120 * L.k, 0.45); this.fx.ring(p.x, p.y - 40 * L.k, '#ffe040', 70 * L.k, 0.3);
        this.fx.shake(5, 0.3); this.fx.text(p.x, p.y - 100 * L.k, t('battleview.boom'), '#ff8a3c', { size: 18, life: 0.8 });
        sfx('boss');
      } else if (e.type === 'enrage') {
        const u2 = by(e.uid); const p = this.posOf(u2);
        this.fx.ring(p.x, p.y - 50 * L.k, '#ff3b1a', 110 * L.k, 0.5); this.fx.burst(p.x, p.y - 40 * L.k, SPECIAL_FX.brute, 16, { speed: 120, life: 0.6 });
        this.fx.text(p.x, p.y - 100 * L.k, t('battleview.enraged'), '#ff5a3a', { size: 16, life: 0.9 });
        sfx('phase2');
      } else if (e.type === 'rotate') {
        const t = by(e.uid); const p = this.posOf(t);
        this.fx.text(p.x, p.y - 170, `→ ${EL_NAME[e.el]}`, EL_COLORS[e.el], { size: 18, life: 1 });
        this.fx.ring(p.x, p.y - 60, EL_COLORS[e.el], 110, 0.5);
      }
    }
  }

  posOf(u) {
    if (u.side === 0) { const cell = u.spec ? u.spec.cell : u.col + u.depth * 4; return cellCenter(cell); }
    if (u.boss) return bossPos(u.depth);
    return enemyPos(u.col, u.depth);
  }
  spriteFor(u) {
    const sp = u.spec || {};
    if (u.boss) {
      const diffIdx = { easy: 0, medium: 1, hard: 2 }[this.cfg.diff] ?? 0;
      const bd = this.db.bosses[sp.bossId];
      const pal = this.cfg.mode === 'endless' ? bd.palettes[Math.min(2, Math.floor(this.run.waveNo / 30))] : bd.palettes[diffIdx];
      return { sprite: sp.sprite, pal, boss: true };
    }
    if (sp.special) return { sprite: sp.sprite, pal: sp.pal };
    const def = this.db.units[u.defId];
    if (u.side === 1) return { sprite: def.spriteSet, pal: 'enemy' };
    return { sprite: def.spriteSet, pal: this.palFor(def) };
  }
  palFor(def) {
    if (def.elements.length === 1 && S.skins.active[def.main] === 'crystal') return this.db.skins.skins[1].palettes[def.main];
    return def.palette;
  }

  onBattleEnd() {
    const run = this.run;
    const win = run.phase === 'won' || run.phase === 'cleared';
    const b = run.battle;
    if (win) {
      sfx('win');
      for (const u of b.units) if (u.alive && u.side === 0) { const p = this.posOf(u); this.fx.burst(p.x, p.y - 50, ['#ffe27a', '#fff'], 8); }
      if (run.phase === 'cleared') { this.finish(true); return; }
      this.showBanner(t('battleview.win'), 'win');
      this.info.classList.remove('hide');
      $('#screen-battle').classList.remove('boss-fight');
      setTimeout(() => { if (this.active && !this.ended) this.nextWave(); }, 1300);
      this.refresh();
    } else {
      sfx('lose');
      setTimeout(() => { if (this.active) this.finish(false); }, 700);
      this.pendingEnd = true;
    }
  }
  finish(win) {
    if (this.ended) return;
    this.ended = true;
    const run = this.run;
    $('#screen-battle').classList.remove('boss-fight');
    this.info.classList.remove('hide');
    const timeout = !!run.battle?.timeout;
    setTimeout(() => {
      this.app.onRunEnd({ win, timeout, cfg: this.cfg, run, screen: this });
    }, win ? 900 : 0);
  }

  /** Tăng viện: gọi từ màn kết quả sau khi trả 60 Gems */
  reinforce() {
    const run = this.run;
    const dom = this.enemyDominant();
    const el = counterOf(this.db, dom) || dom;   // Lightning không có hệ khắc chế: tặng chính hệ đó
    const c = run.reinforce(el);
    if (c < 0) return false;
    this.ended = false; this.pendingEnd = false;
    this.root.classList.add('on'); this.active = true;
    ST.seeUnit(`${el}_3`);
    this.prepLeft = this.db.rules.battle.prepSeconds;
    this.fx.clear(); this.ghosts = []; this.projs = []; this.arcs = [];
    this.updateInfo(); this.refresh();
    const p = cellCenter(c);
    this.fx.burst(p.x, p.y - 40, [EL_COLORS[el], '#fff', '#ffe27a'], 28, { speed: 150 });
    this.fx.ring(p.x, p.y - 40, EL_COLORS[el], 90);
    sfx('unlock');
    this.showBanner(t('battleview.reinforce'), 'win');
    return true;
  }
  clearHints() { this.hint.classList.remove('show'); for (const b of document.querySelectorAll('.hl')) b.classList.remove('hl'); this.hlCells = null; }

  // ---------------- Vẽ ----------------
  sprite(id, frame, pal, white = false) { return frameCanvas(id, frame, pal, this.db.palettes, white); }
  drawSprite(cx, feetY, id, frame, pal, o = {}) {
    const ctx = this.ctx;
    const base = id.startsWith('boss_') ? (o.scale || L.bossSc) : (o.scale || SC()) * spriteBoost(id);
    const sw = (id.startsWith('boss_') ? 64 : 32) * base;
    const feetOff = id.startsWith('boss_') ? 4 * base : 4 * base;
    const sx = (o.sx ?? 1), sy = (o.sy ?? 1);
    const w = sw * sx, hh = sw * sy;
    ctx.save();
    if (o.alpha != null) ctx.globalAlpha = o.alpha;
    const c = this.sprite(id, frame, pal, false);
    ctx.drawImage(c, Math.round(cx - w / 2 + (o.dx || 0)), Math.round(feetY + feetOff * sy - hh + (o.dy || 0)), Math.round(w), Math.round(hh));
    if (o.flash > 0) { ctx.globalAlpha = Math.min(1, o.flash * 7) * (o.alpha ?? 1); ctx.drawImage(this.sprite(id, frame, pal, true), Math.round(cx - w / 2 + (o.dx || 0)), Math.round(feetY + feetOff * sy - hh + (o.dy || 0)), Math.round(w), Math.round(hh)); }
    ctx.restore();
  }
  hpBar(cx, y, frac, w, col) {
    const ctx = this.ctx;
    ctx.fillStyle = '#0a0c20'; ctx.fillRect(Math.round(cx - w / 2) - 1, y - 1, w + 2, 7);
    ctx.fillStyle = '#3a3f66'; ctx.fillRect(Math.round(cx - w / 2), y, w, 5);
    ctx.fillStyle = col; ctx.fillRect(Math.round(cx - w / 2), y, Math.max(0, Math.round(w * frac)), 5);
  }

  render() {
    const ctx = this.ctx, run = this.run;
    ctx.imageSmoothingEnabled = false;
    ctx.save();
    const [ox, oy] = this.fx.offset();
    ctx.translate(ox, oy);
    ctx.drawImage(this.bg, 0, 0);
    this.drawBoard();
    const inBattle = run.phase !== 'prep' && !!run.battle;
    if (inBattle) this.drawBattleUnits();
    else this.drawPrepUnits();
    for (const g of this.ghosts) {
      const k = g.t / 0.45;
      this.drawSprite(g.x, g.y, g.sprite, 0, g.pal, { alpha: 1 - k, sy: 1 - k * 0.3, sx: 1 + k * 0.1, scale: g.boss ? L.bossSc : SC() });
    }
    this.drawPools();
    this.drawFlashes();
    for (const p of this.projs) this.drawProj(p);
    this.drawArcs();
    this.fx.draw(ctx);
    this.drawDrag();
    ctx.restore();
    this.drawBossBar();
  }

  /** Đạn: hình dạng theo hệ (Lửa = cầu lửa, Nước = giọt, Đất = tảng đá xoay, Gió = lưỡi gió + vệt), viền sáng = phe ta, viền đỏ = phe địch. Hướng làm tròn 45° để pixel sắc nét. */
  /** Tia sét nối 2 mục tiêu (Lightning arc): zigzag cố định theo thời gian, không dùng RNG của lõi */
  drawArcs() {
    const ctx = this.ctx;
    for (const a of this.arcs) {
      const k = a.t / a.life, n = 6, dx = a.x1 - a.x0, dy = a.y1 - a.y0, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
      const path = () => { ctx.beginPath(); ctx.moveTo(a.x0, a.y0); for (let i = 1; i < n; i++) { const o = (((i * 7 + Math.floor(a.t * 40)) % 5) - 2) * 5; ctx.lineTo(a.x0 + dx * i / n + nx * o, a.y0 + dy * i / n + ny * o); } ctx.lineTo(a.x1, a.y1); ctx.stroke(); };
      ctx.save(); ctx.globalAlpha = 1 - k; ctx.lineJoin = 'miter';
      ctx.strokeStyle = '#b06bff'; ctx.lineWidth = 6; path(); ctx.strokeStyle = '#ffe95a'; ctx.lineWidth = 3; path(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; path(); ctx.restore();
    }
  }
  drawProj(p) {
    const ctx = this.ctx, k = Math.min(1, p.t / p.life);
    const x = p.x0 + (p.x1 - p.x0) * k, y = p.y0 + (p.y1 - p.y0) * k;
    const ang = Math.round(Math.atan2(p.y1 - p.y0, p.x1 - p.x0) / (Math.PI / 4)) * (Math.PI / 4);
    const rim = p.side === 0 ? '#ffffff' : '#ff3b5c';
    const sc = L.name === 'portrait' ? 1 : 0.8;
    const R = (a, b, w, hh, c) => { ctx.fillStyle = c; ctx.fillRect(a, b, w, hh); };
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(ang); ctx.scale(sc, sc);
    const fl = Math.floor(p.t * 30) % 2;
    if (p.hy) {                                    // hybrid: đạn riêng từng loại
      if (p.hy === 'ice') { R(-24, -5 + fl * 2, 3, 3, '#ffffff'); R(-20, 3, 2, 2, '#bff4ff'); R(-16, -2, 10, 4, '#6fd6ff'); R(-8, -6, 15, 12, rim); R(-7, -5, 13, 10, '#bff4ff'); R(-7, -5, 13, 3, '#ffffff'); R(5, -3, 8, 6, rim); R(5, -2, 7, 4, '#ffffff'); }
      else if (p.hy === 'lava') { R(-18, 1, 3, 4, '#a3120c'); R(-14, -3 + fl, 5, 5, '#ff5a14'); R(-9, -9, 18, 18, rim); R(-8, -8, 16, 16, '#5a1a10'); R(-6, -6, 12, 12, '#ff5a14'); R(-3, -4, 6, 6, '#ffd23f'); R(1, 2, 4, 4, '#fff7c0'); }
      else if (p.hy === 'steam') { R(-22, -4 + fl * 2, 7, 7, 'rgba(244,248,255,.35)'); R(-15, -6, 10, 10, 'rgba(244,248,255,.6)'); R(-9, -9, 18, 18, rim); R(-8, -8, 16, 16, '#dfe9f7'); R(-8, -8, 16, 5, '#ffffff'); R(-4, -3, 9, 8, '#ffb04a'); R(-1, -1, 4, 4, '#ff6a1a'); }
      else if (p.hy === 'sand') { ctx.rotate(p.t * 18); R(-9, -9, 18, 18, rim); R(-8, -8, 16, 16, '#b8893f'); R(-8, -8, 16, 5, '#e8c27a'); R(-2, 0, 9, 7, '#8a6228'); R(-6, 2, 3, 3, '#fff2c0'); }
      else if (p.hy === 'plasma') { ctx.rotate(p.t * 10); R(-10, -10, 20, 20, rim); R(-9, -9, 18, 18, '#6a1a6a'); R(-7, -7, 14, 14, '#ff4a7a'); R(-4, -4, 8, 8, '#ffe040'); R(-2, -2, 4, 4, '#fff'); R(-12, -1, 3, 2, '#b08aff'); R(9, -1, 3, 2, '#b08aff'); }
      else if (p.hy === 'tesla') { for (let i = 0; i < 5; i++) { const sx = -20 + i * 8, sy = (i % 2 ? 4 : -4) + (fl ? 1 : -1); R(sx, sy - 1, 9, 3, i % 2 ? '#ffe95a' : '#6fd6ff'); R(sx + 2, sy, 5, 1, '#ffffff'); } }
      else if (p.hy === 'magnet') { R(-10, -9, 20, 18, rim); R(-9, -8, 18, 16, '#5a3a1f'); R(-9, -8, 7, 16, '#ff5a4a'); R(2, -8, 7, 16, '#6fb6ff'); R(-3, -8, 6, 16, '#b06bff'); R(-8, -7, 5, 3, '#fff'); }
      else if (p.hy === 'tempest') { R(-24, -7, 12, 2, '#d4f8ff'); R(-22, 5, 12, 2, '#d4f8ff'); R(-12, -8, 16, 16, rim); R(-11, -7, 14, 14, '#22b4cf'); R(-9, -5, 4, 10, '#ffe95a'); R(-6, -1, 8, 3, '#ffe95a'); R(0, 1, 4, 6, '#fffbc8'); R(4, -4, 4, 8, '#b08aff'); }
      else if (p.hy === 'firestorm') { for (const dy of [-10, 0, 10]) { R(-22, dy - 1, 9, 2, '#6dfbd4'); R(-10, dy - 5, 14, 10, rim); R(-9, dy - 4, 12, 8, '#ff6a1a'); R(-6, dy - 3, 7, 6, '#ffd23f'); R(-2, dy - 1, 3, 3, '#fff'); } }
    } else if (p.sp) {                             // quái đặc biệt: cầu năng lượng màu riêng
      R(-16, -3, 6, 6, 'rgba(255,255,255,.25)'); R(-10, -4, 8, 8, p.c); R(-7, -7, 14, 14, rim); R(-6, -6, 12, 12, p.c); R(-3, -3, 6, 6, '#fff');
    } else if (p.el === 'fire') {
      R(-20, -2, 6, 4, '#a3120c'); R(-14, -4 - fl, 8, 8 + fl * 2, '#e0300f'); R(-8, -7, 16, 14, rim); R(-7, -6, 14, 12, '#ff6a1a'); R(-4, -4, 8, 8, '#ffd23f'); R(0, -2, 4, 4, '#fff7c0'); R(8, -3, 3, 6, '#ff9d00');
    } else if (p.el === 'water') {
      R(-18, -1, 4, 2, '#8fe0ff'); R(-12, -3 + fl, 3, 2, '#8fe0ff'); R(-9, -7, 15, 14, rim); R(-8, -6, 13, 12, '#2a76ee'); R(5, -4, 5, 8, rim); R(5, -3, 4, 6, '#4fbcff'); R(-6, -4, 4, 4, '#e8ffff'); R(-3, 1, 5, 3, '#4fbcff');
    } else if (p.el === 'earth') {
      ctx.rotate(p.t * 14);
      R(-7, -7, 14, 14, rim); R(-6, -6, 12, 12, '#9b6a35'); R(-6, -6, 12, 4, '#c99a58'); R(1, 0, 5, 6, '#6b4423'); R(-4, 1, 3, 3, '#4a3b2e');
    } else if (p.el === 'lightning') {
      R(-22, -1 + fl, 5, 2, '#b06bff'); R(-16, -2 - fl, 5, 2, '#ffe95a'); R(-12, -8, 8, 6, rim); R(-11, -7, 6, 4, '#ffe95a'); R(-6, -4, 10, 8, rim); R(-5, -3, 8, 6, '#b06bff'); R(-3, -2, 8, 3, '#fffbc8'); R(4, -7, 8, 6, rim); R(5, -6, 6, 4, '#ffe95a'); R(8, 0, 5, 4, '#fff');
    } else if (p.el === 'wind') {
      R(-24, -6, 12, 2, '#d4fff0'); R(-20, -1, 14, 2, '#6dfbd4'); R(-24, 4, 12, 2, '#d4fff0');
      R(-3, -9, 5, 18, rim); R(-2, -8, 3, 16, '#22cfae'); R(-1, -8, 2, 16, '#d4fff0'); R(2, -6, 4, 12, rim); R(2, -5, 3, 10, '#6dfbd4'); R(5, -3, 3, 6, rim); R(5, -2, 2, 4, '#fff');
    } else {
      R(-8, -8, 16, 16, rim); R(-7, -7, 14, 14, p.c); R(-3, -3, 6, 6, '#fff');
    }
    ctx.restore();
  }

  drawBoard() {
    const ctx = this.ctx, run = this.run, board = run.board;
    const skin = this.db.skins.board[ST.activeBoardTheme()] || this.db.skins.board.default;
    const d = this.drag && this.drag.moved ? this.drag : null;
    const dragFrom = d && d.kind === 'unit' ? d.from : -1;
    const hoverCell = d ? this.cellAt(d.p.x, d.p.y) : -1;
    for (let i = 0; i < 12; i++) {
      const r = cellRect(i);
      const open = board.isOpen(i);
      const pop = this.pops?.[i] || 0;
      ctx.fillStyle = open ? ((i + (i >> 2)) % 2 ? skin.a : skin.b) : '#161a3a';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = open ? skin.line : '#262b55';
      ctx.lineWidth = 2; ctx.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
      if (open && skin.glow && (Math.floor(this.t * 2) + i * 5) % 11 === 0) { ctx.fillStyle = skin.glow + '33'; ctx.fillRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4); }
      if (!open) {
        const im = iconImg('lock');
        if (im.complete && im.naturalWidth) ctx.drawImage(im, r.x + r.w / 2 - 12, r.y + r.h / 2 - 16, 24, 24);
        ctx.fillStyle = '#6a72a8'; ctx.font = '400 15px "Jersey 10", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(t('battleview.locked'), r.x + r.w / 2, r.y + r.h / 2 + 22);
      }
      if (pop > 0) { ctx.fillStyle = `rgba(255,255,255,${pop * 1.6})`; ctx.fillRect(r.x, r.y, r.w, r.h); }
    }
    // gợi ý ghép khi chờ lâu
    if (run.phase === 'prep' && !d) {
      const m = this.idleT > 4 ? board.anyMerge() : null;
      if (m) { const a = 0.35 + 0.35 * Math.sin(this.t * 6); for (const i of m) { const r = cellRect(i); ctx.strokeStyle = `rgba(255,226,122,${a + 0.3})`; ctx.lineWidth = 4; ctx.strokeRect(r.x + 3, r.y + 3, r.w - 6, r.h - 6); } }
    }
    if (this.hlCells) for (const i of this.hlCells) { const r = cellRect(i); const a = 0.5 + 0.5 * Math.sin(this.t * 7); ctx.strokeStyle = `rgba(255,226,122,${a})`; ctx.lineWidth = 4; ctx.strokeRect(r.x + 3, r.y + 3, r.w - 6, r.h - 6); }
    if (this.selected != null && run.phase === 'prep') { const r = cellRect(this.selected); ctx.strokeStyle = '#7cff7c'; ctx.lineWidth = 3; ctx.strokeRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4); }
    if (d) {
      for (let i = 0; i < 12; i++) {
        if (!board.isOpen(i) || i === dragFrom) continue;
        const r = cellRect(i);
        let col = null;
        if (d.kind === 'unit') {
          const m = board.mergeResult(dragFrom, i);
          if (m) col = '#7cff7c';
          else if (i === hoverCell) col = board.cells[i] ? '#ffd23f' : '#ffffff';
        } else if (i === hoverCell) col = board.cells[i] && board.def(i).id === `${d.el}_1` ? '#7cff7c' : (board.cells[i] ? '#9aa3c0' : '#ffffff');
        if (col) { ctx.strokeStyle = col; ctx.lineWidth = i === hoverCell ? 4 : 3; ctx.globalAlpha = i === hoverCell ? 1 : 0.7; ctx.strokeRect(r.x + 3, r.y + 3, r.w - 6, r.h - 6); ctx.globalAlpha = 1; }
      }
    }
  }

  drawPrepUnits() {
    const ctx = this.ctx, run = this.run;
    const list = [];
    run.enemy.specs.forEach((s, j) => {
      const p = s.boss ? bossPos(s.depth) : enemyPos(s.col, s.depth);
      list.push({ y: p.y, draw: () => {
        const bob = Math.sin(this.t * 4 + j) > 0.3 ? -2 : 0;
        if (s.boss) {
          const diffIdx = { easy: 0, medium: 1, hard: 2 }[this.cfg.diff] ?? 0;
          const bd = this.db.bosses[s.bossId];
          this.drawSprite(p.x, p.y, bd.sprite, Math.floor(this.t * 3) % 4 === 2 ? 1 : 0, bd.palettes[this.cfg.mode === 'endless' ? Math.min(2, Math.floor(run.waveNo / 30)) : diffIdx], { scale: s.mini ? L.miniSc : L.bossSc, dy: bob });
        } else {
          const def = this.db.units[s.defId];
          this.drawSprite(p.x, p.y, s.special ? s.sprite : def.spriteSet, Math.floor(this.t * 4 + j) % 3, s.special ? s.pal : 'enemy', { dy: bob });
        }
        const im = iconImg(s.main);
        if (im.complete && im.naturalWidth) ctx.drawImage(im, Math.round(p.x - 10), Math.round(p.y + 10), 20, 20);
      } });
    });
    for (const u of run.board.units()) {
      const p = cellCenter(u.i);
      const isDrag = this.drag?.moved && this.drag.kind === 'unit' && this.drag.from === u.i;
      const pop = this.pops?.[u.i] || 0;
      list.push({ y: p.y + 1000, draw: () => {
        const k = pop > 0 ? 1 + Math.sin((pop / 0.28) * Math.PI) * 0.22 : 1;
        const bob = Math.floor(this.t * 3 + u.i) % 3 === 1 ? -2 : 0;
        const def = u.def;
        if (def.elements.length > 1 && !isDrag) this.hybridAura(p.x, p.y - 2, def, u.i);
        this.drawSprite(p.x, p.y - 6, def.spriteSet, Math.floor(this.t * 4 + u.i) % 3, this.palFor(def), { alpha: isDrag ? 0.3 : 1, sx: k, sy: k, dy: bob });
        const star = this.run.board.cells[u.i]?.star || 0;
        if (star && !isDrag) { ctx.font = '900 15px "Jersey 10", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#0a0c20'; ctx.fillText(`★${star}`, p.x + 1, p.y - 69); ctx.fillStyle = '#ffd23f'; ctx.fillText(`★${star}`, p.x, p.y - 70); }
        // chấm cấp
        for (let t = 0; t < def.tier; t++) { ctx.fillStyle = def.tier >= 4 ? '#ffe27a' : '#fff'; ctx.fillRect(p.x - def.tier * 5 + t * 10 + 1, p.y + 2, 6, 6); ctx.fillStyle = '#0a0c20'; ctx.fillRect(p.x - def.tier * 5 + t * 10 + 2, p.y + 3, 4, 4); ctx.fillStyle = def.tier >= 4 ? '#ffe27a' : '#cfd6ff'; ctx.fillRect(p.x - def.tier * 5 + t * 10 + 3, p.y + 4, 2, 2); }
      } });
    }
    list.sort((a, b) => a.y - b.y).forEach((l) => l.draw());
  }

  drawBattleUnits() {
    const ctx = this.ctx, b = this.run.battle;
    const list = [];
    for (const u of b.units) {
      if (!u.alive) continue;
      const p = this.posOf(u);
      list.push({ y: u.side === 1 ? p.y : p.y + 1000, u, p });
    }
    list.sort((a, c) => a.y - c.y);
    for (const { u, p } of list) {
      const sp = this.spriteFor(u);
      const atkP = u.atkAnim > 0 ? 1 - u.atkAnim / 0.28 : -1;
      const frame = u.boss ? (atkP >= 0 ? 2 + (atkP > 0.5 ? 1 : 0) : Math.floor(this.t * 3 + u.uid) % 2) : (atkP >= 0 ? 3 + Math.min(2, Math.floor(atkP * 3)) : Math.floor(this.t * 4 + u.uid) % 3);
      const lunge = atkP >= 0 ? Math.sin(atkP * Math.PI) * (u.boss ? 10 : 8) : 0;
      const dir = u.vdir || { x: 0, y: u.side === 0 ? -1 : 1 };
      const stunned = u.stunUntil > b.t;
      const o = { flash: u.flash, dx: dir.x * lunge * 0.5, dy: dir.y * lunge + (stunned ? Math.sin(this.t * 30) * 1.5 : 0), scale: u.boss ? (u.mini ? L.miniSc : L.bossSc) : SC() };
      if (u.side === 0 && u.elements.length > 1) this.hybridAura(p.x, p.y - 2, this.db.units[u.defId], u.uid);
      this.drawSprite(p.x, p.y - 6, sp.sprite, frame, sp.pal, o);
      // thanh máu
      const w = u.boss ? 120 * L.k ** 0.5 : L.hpW;
      if (!u.boss) this.hpBar(p.x, p.y + (u.side === 0 ? 4 : 12), Math.max(0, u.hp / u.maxHp), w, u.side === 0 ? '#5cf08a' : '#ff5b7a');
      if (u.shield > 0) { ctx.fillStyle = '#6fd6ff'; ctx.fillRect(Math.round(p.x - w / 2), p.y + (u.boss ? 10 : 2), Math.min(w, Math.round((u.shield / u.maxHp) * w)), 3); }
      // trạng thái
      let ix = p.x - 14;
      const stat = (col) => { ctx.fillStyle = col; ctx.fillRect(Math.round(ix), p.y - (u.boss ? 150 * L.k : 100 * L.k), 8, 8); ctx.fillStyle = '#0a0c20'; ctx.fillRect(Math.round(ix) + 2, p.y - (u.boss ? 150 * L.k : 100 * L.k) + 2, 4, 4); ix += 12; };
      if (u.burn && u.burn.until > b.t) stat('#ff8a1f');
      if (u.slow && u.slow.until > b.t) stat('#6fd6ff');
      if (u.poison && u.poison.until > b.t) stat('#9aff3a');
      if (u.healRed && u.healRed.until > b.t) stat('#c04aff');
      if (u.enraged) { stat('#ff3b1a'); if (Math.sin(this.t * 17 + u.uid * 3) > 0.7) this.fx.rise(p.x + (u.uid % 5 - 2) * 4, p.y - 20 * L.k, SPECIAL_FX.brute, 1); }
      if (stunned) stat('#ffe27a');
      if (!u.boss && u.side === 1) { const im = iconImg(u.main); if (im.complete && im.naturalWidth) ctx.drawImage(im, Math.round(p.x - 8), Math.round(p.y - 104 * L.k), 16, 16); }
    }
  }
  /** Chớp sáng hai màu trên ô vừa ghép ra hybrid */
  drawFlashes() {
    const ctx = this.ctx;
    for (const f of this.flashes) {
      const k = f.t / f.life, i = this.cellAt(f.x, f.y - 20);
      const r = i >= 0 ? cellRect(i) : { x: f.x - 58, y: f.y - 98, w: 116, h: 104 };
      ctx.save();
      ctx.globalAlpha = Math.max(0, 0.75 * (1 - k * 1.4));
      ctx.fillStyle = '#ffffff'; ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.globalAlpha = Math.max(0, 1 - k);
      ctx.lineWidth = 4;
      for (let n = 0; n < 2; n++) { ctx.strokeStyle = n ? f.b : f.a; const g = 3 + n * 4 + k * 10; ctx.strokeRect(r.x - g + 3, r.y - g + 3, r.w + 2 * g - 6, r.h + 2 * g - 6); }
      // cột sáng bay lên
      ctx.globalAlpha = Math.max(0, 0.5 * (1 - k)); ctx.fillStyle = f.a; ctx.fillRect(Math.round(f.x - 14), Math.round(r.y - 40 * k), 14, Math.round(r.h + 40 * k));
      ctx.fillStyle = f.b; ctx.fillRect(Math.round(f.x), Math.round(r.y - 40 * k), 14, Math.round(r.h + 40 * k));
      ctx.restore();
    }
  }
  drawPools() {
    const b = this.run.battle, ctx = this.ctx;
    if (!b || this.run.phase !== 'battle') return;
    for (const pl of b.pools) {
      if (pl.until <= b.t) continue;
      const p = pl.side === 0 ? enemyPos(pl.col, pl.depth) : cellCenter(pl.col + pl.depth * 4); // pool.side = phe gây ra; đặt ở phía đối phương
      const a = 0.35 + 0.15 * Math.sin(this.t * 8);
      ctx.fillStyle = `rgba(255,120,30,${a})`; ctx.fillRect(Math.round(p.x - 40), Math.round(p.y - 6), 80, 12);
      ctx.fillStyle = `rgba(255,220,80,${a})`; ctx.fillRect(Math.round(p.x - 28), Math.round(p.y - 3), 56, 6);
    }
  }
  drawBossBar() {
    const b = this.run.battle;
    const boss = b && this.run.phase === 'battle' ? b.units.find((u) => u.boss && u.alive) : null;
    this.bossBar.classList.remove('show');
    if (!this.bossBar.parentNode) this.root.append(this.bossBar);
    if (boss) { this.bossBar.classList.add('show'); if (boss.p2cfg) { this.bossBar.style.setProperty('--p2', `${boss.p2cfg.hpPct * 100}%`); this.bossBar.classList.toggle('p2', !!boss.p2); } this.bossBar.firstChild.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`; }
  }
  drawDrag() {
    const d = this.drag;
    if (!d || !d.moved || !d.p) return;
    const ctx = this.ctx;
    if (d.kind === 'unit') {
      const def = this.run.board.def(d.from);
      if (!def) return;
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(Math.round(d.p.x - 30), Math.round(d.p.y + 20), 60, 10);
      this.drawSprite(d.p.x, d.p.y + 24, def.spriteSet, 0, this.palFor(def), { sx: 1.12, sy: 1.12, dy: -10 });
    } else {
      const def = this.db.units[`${d.el}_1`];
      this.drawSprite(d.p.x, d.p.y + 24, def.spriteSet, 0, this.palFor(def), { sx: 1.1, sy: 1.1, dy: -10 });
    }
  }
}
