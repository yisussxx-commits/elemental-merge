// Ứng dụng: khởi tạo, chuyển màn, luồng kết quả ải/Endless, tạm dừng, cài đặt, điểm danh, popup ưu đãi.
import { h, $, openModal, msgBox, toast, chip, grantChips, modalOpen, closeAllModals, closeTopModal, fmtFull, curtain } from './dom.js';
import { icon } from './icons.js';
import * as Audio from './audio.js';
import * as ST from './state.js';
import { S, EL_NAME, DIFF_NAME } from './state.js';
import * as PM from './popups.js';
import * as IAPm from './iap.js';
import { clearGold, clearEssence, dropEssenceElement } from '../core/formulas.js';
import { counterOf } from '../core/data.js';
import { initCommon, installMockConfirm, showOffer, rewardPopup } from './ui_common.js';
import { Home } from './home.js';
import { BattleScreen } from './battleview.js';
import { openDebug } from './debug.js';
import { t } from './i18n.js';
import * as OR from './orient.js';

// DEBUG được main.js gán từ build-flags.json trước khi tạo App; mặc định false (fail-closed).
export const CONFIG = { DEBUG: false, VERSION: '0.5.3' };

export class App {
  constructor(db) { this.db = db; }

  init() {
    const db = this.db;
    ST.init(db); PM.init(db); IAPm.init(db); initCommon(db); if (CONFIG.DEBUG) installMockConfirm();
    this.applyOrientation(true);
    window.addEventListener('resize', () => this.applyOrientation());
    window.addEventListener('orientationchange', () => setTimeout(() => this.applyOrientation(), 200));
    document.addEventListener('visibilitychange', () => { if (document.hidden) ST.persist(); });
    window.addEventListener('pagehide', () => ST.persist());
    const unlock = () => { Audio.unlock(); };
    window.addEventListener('pointerdown', unlock);
    Audio.setEnabled(S.settings.sound); Audio.setMusic(S.settings.music); Audio.setHaptics(S.settings.haptics);
    this.home = new Home(db, this);
    IAPm.IAP.onRestored = (p) => { toast(t('iap.restored', { name: p.name })); try { this.home.refreshTop(); } catch (e) { /* chưa dựng */ } };
    this.battle = new BattleScreen(db, this);
    if (this.landscape) this.battle.relayout(true);
    OR.lockNative(); setTimeout(() => OR.lockNative(), 1500);
    // đồng hồ thời gian chơi thật (tính cho "5 phút đầu yên tĩnh" của Popup Manager)
    let n = 0;
    setInterval(() => {
      if (document.hidden) return;
      S.stats.playMs += 1000;
      if (++n % 10 === 0) ST.persist();
      ST.rollDaily();
    }, 1000);
    this.home.show('campaign');
    if (S.login.pending) setTimeout(() => this.claimLogin(() => this.home.render()), 500);
    this.setupBack();
    if (CONFIG.DEBUG) window.__app = this; // chỉ bản debug: phục vụ kiểm thử tự động / Debug Menu
  }

  /** Nút Back (Android qua @capacitor/app; phím Esc trên web) */
  setupBack() {
    const plugin = window.Capacitor?.Plugins?.App;
    if (plugin?.addListener) plugin.addListener('backButton', () => this.onBack());
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.onBack(); });
    this._exit = () => plugin?.exitApp?.();
  }
  onBack() {
    if (closeTopModal()) return;
    if (modalOpen()) return;                       // modal không cho đóng (kết quả / thanh toán)
    if (this.battle.active) { this.battle.pauseMenu(); return; }
    if (this.home.tab !== 'campaign') { this.home.show('campaign'); return; }
    this._exit();
  }

  /** Chọn bố cục dọc/ngang theo cài đặt, co giãn khung logic vừa màn hình. Không nạp lại trận đang đánh. */
  applyOrientation(force = false) {
    const land = OR.isLandscape();
    const el = $('#app');
    if (force || land !== this.landscape) {
      this.landscape = land;
      const [w, h] = OR.LOGICAL[land ? 'landscape' : 'portrait'];
      el.style.width = `${w}px`; el.style.height = `${h}px`;
      el.classList.toggle('landscape', land);
      this.logical = [w, h];
      this.battle?.relayout(land);
      this.home?.relayout?.();
    }
    this.fit();
  }
  fit() {
    const el = $('#app');
    const [W, H] = this.logical || [540, 960];
    const s = Math.min(window.innerWidth / W, window.innerHeight / H);
    el.style.transform = `translate(-50%, -50%) scale(${s})`;
    this.scale = s;
  }

  // ---------- chuyển màn ----------
  startStage(diff, n) {
    curtain(t('loading.stage', { n }));
    this.home.hide();
    this.battle.start({ mode: 'stage', stageNo: n, diff });
  }
  startEndless() {
    if (!this.soak?.active) curtain(t('common.endless'));
    this.home.hide();
    this.battle.start({ mode: 'endless', stageNo: 1, diff: 'medium' });
  }
  startDaily() {
    curtain(t('daily.title'));
    this.home.hide();
    this.battle.start({ mode: 'endless', stageNo: 1, diff: 'medium', daily: ST.todayDaily() });
  }
  startRush() {
    curtain(t('rush.title'));
    this.home.hide();
    const R = ST.rushCfg();
    this.battle.start({ mode: 'endless', stageNo: 1, diff: 'medium', rush: { waves: R.waves, xu: R.xu } });
  }
  backHome(tab) {
    if (this.battle.active && !this.soak?.active) curtain(t('loading.back'), 300);
    this.battle.stop();
    closeAllModals();
    this.home.show(tab || 'campaign');
  }
  onQuit() { this.backHome(); }

  pauseMenu(onResume, onQuit) {
    const m = openModal([
      h('h3', null, t('app.paused')),
      h('div', { class: 'btn-col' },
        h('button', { class: 'btn primary', onclick: () => { Audio.sfx('click'); m.close(); onResume(); } }, t('app.resume')),
        h('button', { class: 'btn', onclick: () => { Audio.sfx('click'); this.settings(); } }, t('app.settings')),
        h('button', { class: 'btn danger', onclick: async () => { const r = await msgBox(t('app.quit_stage'), t('app.progress_in_this_stage_will'), [{ t: t('app.stay'), v: false }, { t: t('app.quit'), v: true, cls: 'danger' }]); if (r) { m.close(); onQuit(); } } }, t('app.quit_stage_2'))),
    ], { closable: false });
  }

  // ---------- điểm danh ----------
  claimLogin(cb) {
    const r = ST.claimLogin();
    if (!r) { cb?.(); return; }
    rewardPopup(t('app.daily_login_day', { day: r.day }), r.items, { sub: t('app.come_back_every_day_for') }).then(() => { this.home.refreshTop(); cb?.(); });
  }

  // ---------- popup ưu đãi ----------
  maybeOffer(surface, ctx = {}) {
    if (surface === 'menu') {
      if (!this.home.root.classList.contains('on') || modalOpen()) return;
    }
    const o = PM.check(surface, ctx);
    if (o) showOffer(o, { onClose: () => this.home.refreshTop() });
  }

  // ---------- kết thúc lượt chơi ----------
  onRunEnd({ win, timeout, cfg, run, screen }) {
    if (this.soak?.active) return this.soak.onRunEnd(run);
    PM.noteRun(run, cfg.diff, cfg.stageNo);
    if (cfg.rush) return this.rushResult(run, screen, cfg);
    if (cfg.daily) return this.dailyResult(run, screen, cfg);
    if (cfg.mode === 'endless') return this.endlessResult(run, screen, cfg);
    if (win) this.winResult(run, screen, cfg);
    else this.loseResult(run, screen, cfg, timeout);
  }

  winResult(run, screen, cfg) {
    const db = this.db;
    const { diff, stageNo: n } = cfg;
    const res = ST.applyStageClear(diff, n, { clearGold, clearEssence, dropEssenceElement });
    PM.noteClear(diff, n, res.first);
    if (res.first && diff === 'easy' && n === 3) { S.stats.tutorialDone = true; ST.persist(); }
    const next = n < 30 && ST.stageUnlocked(diff, n + 1) ? n + 1 : null;
    const passM = ST.passMilestone();
    const per = db.rules.rewards.passFirstClearsPerMilestone;
    Audio.sfx('win');
    const items = res.list;
    const m = openModal([
      h('div', { class: 'result-title win' }, t('app.victory')),
      h('p', { class: 'sub' }, t('app.stage', { n, p1: DIFF_NAME[diff], p2: res.first ? t('app.first_clear') : '' })),
      h('div', { class: 'chips big' }, grantChips(items)),
      res.first ? h('p', { class: 'small-note' }, t('app.elemental_pass_milestone_30', { passM, p1: S.pass.clears % per, per })) : h('p', { class: 'small-note' }, t('app.replays_give_35_gold')),
      res.piggyAdd > 0 ? h('p', { class: 'small-note' }, t('app.piggy_bank_gems', { piggyAdd: res.piggyAdd, piggy: S.piggy, piggyCap: db.rules.rewards.piggyCap })) : null,
      PM.piggyBanner() ? this.piggyBannerEl(() => m.close()) : null,
      h('div', { class: 'btn-col' },
        next ? h('button', { class: 'btn primary', onclick: () => { m.close(); this.startStage(diff, next); } }, t('app.stage_2', { next })) : null,
        h('div', { class: 'btn-row' },
          h('button', { class: 'btn', onclick: () => { m.close(); this.startStage(diff, n); } }, t('app.play_again')),
          h('button', { class: `btn ${next ? '' : 'primary'}`, onclick: () => { m.close(); this.backHome(); } }, t('common.menu')))),
    ], { closable: false, cls: 'result' });
    this.afterResult({ event: 'win', diff, stageNo: n });
  }

  loseResult(run, screen, cfg, timeout) {
    const db = this.db;
    const { diff, stageNo: n } = cfg;
    ST.noteLoss(diff, n);
    PM.noteEssenceCheck();
    const dom = screen.enemyDominant();
    const cEl = counterOf(db, dom);
    const cost = db.rules.rewards.reinforceGems;
    const canR = !run.reinforced && run.board.freeCount() > 0;
    const m = openModal([
      h('div', { class: 'result-title lose' }, t('app.defeat')),
      h('p', { class: 'sub' }, timeout ? t('app.time_ran_out_with_enemies') : t('app.your_units_were_wiped_out')),
      h('div', { class: 'tip' }, icon(dom, 22), h('span', null, t('app.enemy_is_mostly_use', { p0: EL_NAME[dom] })), icon(cEl, 22), h('b', { class: `c-${cEl}` }, EL_NAME[cEl]), h('span', null, t('app.to_counter_it_or_upgrade'))),
      h('div', { class: 'btn-col' },
        run.reinforced ? null : h('button', { class: `btn primary ${canR && S.gems >= cost ? '' : 'dis'}`, onclick: () => {
          if (!canR) { Audio.sfx('error'); return toast(t('app.you_need_1_free_cell')); }
          if (S.gems < cost) { Audio.sfx('error'); return toast(t('app.need_gems', { cost })); }
          ST.spend({ gems: cost });
          if (screen.reinforce()) m.close(); else { ST.grant({ gems: cost }); toast(t('app.can_t_reinforce')); }
        } }, h('span', { class: 'inl' }, t('app.reinforce'), icon('gem', 16), String(cost)), h('small', null, t('app.get_1_tier_3_counter'))),
        h('div', { class: 'btn-row' },
          h('button', { class: 'btn', onclick: () => { m.close(); this.startStage(diff, n); } }, t('app.retry')),
          h('button', { class: 'btn', onclick: () => { m.close(); this.backHome('upgrade'); } }, t('common.upgrade'))),
        h('button', { class: 'btn', onclick: () => { m.close(); this.backHome(); } }, t('common.menu'))),
    ], { closable: false, cls: 'result' });
    this.afterResult({ event: 'loss', diff, stageNo: n });
  }

  rushResult(run) {
    const R = ST.rushCfg();
    const res = ST.applyRushResult(run.wavesWon);
    const m = openModal([
      h('div', { class: `result-title ${run.wavesWon >= R.waves.length ? 'win' : 'lose'}` }, t('rush.result_title')),
      h('p', { class: 'sub' }, t('rush.result_sub', { n: run.wavesWon, total: R.waves.length })),
      res.items.length ? h('div', { class: 'chips big' }, grantChips(res.items)) : h('p', { class: 'small-note' }, t('rush.no_new_reward')),
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn primary', onclick: () => { m.close(); this.startRush(); } }, t('app.play_again')),
        h('button', { class: 'btn', onclick: () => { m.close(); this.backHome(); } }, t('common.menu'))),
    ], { closable: false, cls: 'result' });
    this.afterResult({ event: 'rush' });
  }
  dailyResult(run, screen, cfg) {
    const res = ST.applyDailyResult(run.wavesWon);
    const D = this.db.rules.endless.daily;
    const starRow = h('div', { class: 'daily-stars' }, D.stars.map((n, i) => h('span', { class: i < res.stars ? 'on' : '' }, '★')));
    const m = openModal([
      h('div', { class: `result-title ${res.stars ? 'win' : 'lose'}` }, t('daily.result_title')),
      starRow,
      h('p', { class: 'sub' }, t('daily.result_sub', { waves: run.wavesWon, total: D.waves })),
      res.items.length ? h('div', { class: 'chips big' }, grantChips(res.items)) : h('p', { class: 'small-note' }, t('daily.no_new_reward')),
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn primary', onclick: () => { m.close(); this.startDaily(); } }, t('app.play_again')),
        h('button', { class: 'btn', onclick: () => { m.close(); this.backHome(); } }, t('common.menu'))),
    ], { closable: false, cls: 'result' });
    this.afterResult({ event: 'daily' });
  }
  endlessResult(run, screen) {
    const db = this.db;
    const waves = run.wavesWon;
    const rec = waves > S.endless.best;
    const res = ST.endlessRewards(db, waves);
    const m = openModal([
      h('div', { class: 'result-title lose' }, t('app.run_over')),
      h('p', { class: 'sub' }, t('app.you_cleared_waves', { waves, p1: rec ? t('app.new_record') : '' })),
      h('div', { class: 'chips big' }, grantChips(res.items)),
      res.records.length ? h('div', { class: 'record-box' }, h('b', null, t('app.record_milestone', { waves: res.records.map((r) => r.wave).join(', ') })), h('div', { class: 'chips big' }, grantChips(res.recItems))) : null,
      res.full ? null : h('p', { class: 'small-note' }, t('app.no_full_reward_runs_left', { fullRewardRunsPerDay: db.rules.endless.fullRewardRunsPerDay, round: Math.round(db.rules.endless.extraRunPct * 100) })),
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn primary', onclick: () => { m.close(); this.startEndless(); } }, t('app.play_again')),
        h('button', { class: 'btn', onclick: () => { m.close(); this.backHome(); } }, t('common.menu'))),
    ], { closable: false, cls: 'result' });
    this.afterResult({ event: 'endless' });
  }
  piggyBannerEl(closeResult) {
    const p = this.db.products.piggy;
    return h('div', { class: 'banner-piggy' }, icon('pig', 32), h('div', null, h('b', null, t('app.your_piggy_bank_is_full')), h('small', null, t('app.gems_are_waiting', { piggy: S.piggy }))),
      h('button', { class: 'btn small primary', onclick: () => { PM.piggyBannerDismiss(); closeResult(); this.backHome('shop'); } }, IAPm.price(p)));
  }
  afterResult(ctx) { setTimeout(() => { const o = PM.check('result', ctx); if (o) showOffer(o); }, 700); }

  // ---------- cài đặt ----------
  orientRow() {
    const row = h('div', { class: 'orient-row' }, h('span', null, t('app.orientation')));
    const seg = h('div', { class: 'seg mini' });
    const draw = () => {
      seg.innerHTML = '';
      for (const m of OR.MODES) {
        seg.append(h('button', { class: OR.mode() === m ? 'on' : '', onclick: () => {
          S.settings.orient = m; ST.persist(); Audio.sfx('click');
          OR.lockNative(); this.applyOrientation(); draw();
        } }, t(`app.orient_${m}`)));
      }
    };
    draw();
    row.append(seg);
    return row;
  }
  boardRow() {
    const row = h('div', { class: 'orient-row' }, h('span', null, t('app.board_theme')));
    const seg = h('div', { class: 'seg mini' });
    const draw = () => {
      seg.innerHTML = '';
      const cur = S.settings.boardTheme;
      for (const th of [{ id: 'auto' }, ...ST.boardThemeList()]) {
        const ok = th.id === 'auto' || ST.themeUnlocked(th);
        seg.append(h('button', { class: cur === th.id || (cur !== 'auto' && !ST.boardThemeList().some((x) => x.id === cur) && th.id === 'auto') ? 'on' : '', style: ok ? null : 'opacity:.5', onclick: () => {
          if (!ok) { Audio.sfx('error'); toast(t(`app.theme_locked_${th.unlock.type}`, { n: th.unlock.value || '' })); return; }
          if (th.id === 'auto') { S.settings.boardTheme = 'auto'; ST.persist(); } else ST.setBoardTheme(th.id);
          Audio.sfx('click'); draw();
        } }, (ok ? '' : '🔒 ') + t(`app.theme_${th.id}`)));
      }
    };
    draw();
    row.append(seg);
    return row;
  }
  settings() {
    const st = S.settings;
    const toggle = (label, key, apply) => h('label', { class: 'toggle' }, h('span', null, label), h('input', { type: 'checkbox', checked: st[key] || null, onchange: (e) => { st[key] = e.target.checked; ST.persist(); apply?.(st[key]); Audio.sfx('click'); } }), h('i'));
    const m = openModal([
      h('h3', null, t('app.settings')),
      h('div', { class: 'settings' },
        toggle(t('app.sound_effects'), 'sound', (v) => Audio.setEnabled(v)),
        toggle(t('app.music'), 'music', (v) => Audio.setMusic(v)),
        toggle(t('app.haptics'), 'haptics', (v) => Audio.setHaptics(v)),
        this.orientRow(),
        this.boardRow(),
        toggle(t('app.auto_start_after_25_s'), 'autostart')),
      h('div', { class: 'btn-col' },
        h('button', { class: 'btn', onclick: () => this.backupDialog() }, t('app.back_up_restore_data')),
        CONFIG.DEBUG ? h('button', { class: 'btn', onclick: () => { m.close(); openDebug(this); } }, t('common.debug_menu')) : null,
        h('button', { class: 'btn danger', onclick: async () => { const r = await msgBox(t('app.delete_all_data'), t('app.this_can_t_be_undone'), [{ t: t('common.cancel'), v: false }, { t: t('common.delete'), v: true, cls: 'danger' }]); if (r) { ST.resetAll(); m.close(); this.backHome(); toast(t('app.data_deleted')); } } }, t('common.delete_data'))),
      h('p', { class: 'small-note' }, t('app.elemental_merge_fully_iap_funded', { VERSION: CONFIG.VERSION + (CONFIG.DEBUG ? '-debug' : '') })),
      h('div', { class: 'btn-row' }, h('button', { class: 'btn primary', onclick: () => m.close() }, t('common.close'))),
    ]);
  }
  backupDialog() {
    const ta = h('textarea', { class: 'backup', rows: 6, spellcheck: 'false' });
    ta.value = ST.exportSave();
    const m = openModal([
      h('h3', null, t('app.back_up_data')),
      h('p', { class: 'sub' }, t('app.copy_the_code_below_to')),
      ta,
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn', onclick: async () => { try { await navigator.clipboard.writeText(ta.value); toast(t('app.copied'), 'ok'); } catch (e) { ta.select(); toast(t('app.please_copy_it_manually')); } } }, t('app.copy')),
        h('button', { class: 'btn primary', onclick: () => { try { ST.importSave(ta.value); m.close(); this.backHome(); toast(t('app.restored'), 'ok'); } catch (e) { toast(t('app.invalid_code')); } } }, t('app.restore'))),
      h('div', { class: 'btn-row' }, h('button', { class: 'btn', onclick: () => m.close() }, t('common.close'))),
    ]);
  }
}
