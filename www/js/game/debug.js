// Debug Menu (chỉ bản debug): thêm Vàng/Gems/TC, nhảy ải, mở ô, thử popup, nhảy thời gian, bật/tắt luật popup.
import { h, openModal, toast, msgBox } from './dom.js';
import * as ST from './state.js';
import { S, clock, DIFFS, DIFF_NAME, EL_NAME } from './state.js';
import * as PM from './popups.js';
import * as IAPm from './iap.js';
import { sfx } from './audio.js';
import { showOffer, purchaseFlow } from './ui_common.js';
import { t } from './i18n.js';
import { openSoakMenu } from './soak.js';

export function openDebug(app) {
  const db = app.db;
  const refresh = () => { app.home.refreshTop(); };
  const btn = (t, fn, cls = '') => h('button', { class: `btn small ${cls}`, onclick: () => { sfx('click'); fn(); refresh(); } }, t);
  const sec = (title, ...kids) => h('div', { class: 'dbg-sec' }, h('b', null, title), h('div', { class: 'dbg-grid' }, kids));

  let dDiff = 'easy', dStage = 1;
  const selDiff = h('select', { onchange: (e) => { dDiff = e.target.value; } }, DIFFS.map((d) => h('option', { value: d }, DIFF_NAME[d])));
  const selStage = h('select', { onchange: (e) => { dStage = Number(e.target.value); } }, Array.from({ length: 30 }, (_, i) => h('option', { value: i + 1 }, t('debug.stage', { p0: i + 1 }))));

  const clearUpTo = (diff, n) => {
    const order = DIFFS;
    for (const d of order) { for (let i = 1; i <= 30; i++) { if (order.indexOf(d) < order.indexOf(diff) || (d === diff && i <= n)) S.cleared[d][i] = true; } }
    S.pass.clears = Math.max(S.pass.clears, Object.values(S.cleared).reduce((a, o) => a + Object.keys(o).length, 0));
    ST.persist();
  };

  const m = openModal([
    h('h3', null, t('common.debug_menu')),
    h('p', { class: 'small-note' }, t('debug.debug_build_edit_data_for')),
    sec(t('debug.currency'),
      btn(t('debug.1_000_gold'), () => ST.grant({ gold: 1000 })), btn(t('debug.20_000_gold'), () => ST.grant({ gold: 20000 })),
      btn(t('debug.gems_100'), () => ST.grant({ gems: 100 })), btn(t('debug.gems_2000'), () => ST.grant({ gems: 2000 })),
      btn(t('debug.20_essence_per_element'), () => ST.grant({ essence: { fire: 20, water: 20, earth: 20, wind: 20, lightning: 20 } })), btn(t('debug.30_wild_essence'), () => ST.grant({ essenceChoice: 30 })),
      btn(t('debug.reset_gold_gems_to_0'), () => { S.gold = 0; S.gems = 0; ST.persist(); }), btn(t('debug.piggy_bank_100'), () => { S.piggy = Math.min(600, S.piggy + 100); ST.persist(); })),
    sec(t('debug.jump_to_stage'), selDiff, selStage,
      btn(t('debug.play_this_stage_ignore_locks'), () => { m.close(); app.startStage(dDiff, dStage); }, 'primary'),
      btn(t('debug.clear_up_to_this_stage'), () => { clearUpTo(dDiff, dStage); toast(t('debug.cleared'), 'ok'); }),
      btn(t('debug.clear_everything'), () => { clearUpTo('hard', 30); toast(t('debug.cleared_all_90_stages'), 'ok'); }),
      btn(t('debug.reset_stage_progress'), () => { S.cleared = { easy: {}, medium: {}, hard: {} }; S.pass.clears = 0; ST.persist(); })),
    sec(t('debug.grid_upgrades'),
      btn(t('debug.unlock_1_cell'), () => { ST.grant({ unlockCells: 1 }); toast(t('debug.extra_cells_6', { extraCells: S.extraCells })); }), btn(t('debug.unlock_all_cells'), () => { S.extraCells = 6; ST.persist(); }),
      btn(t('debug.upgrades_1_all_elements'), () => { for (const e of ['fire', 'water', 'earth', 'wind', 'lightning']) S.meta[e] = Math.min(10, S.meta[e] + 1); ST.persist(); }),
      btn(t('debug.max_upgrades'), () => { for (const e of ['fire', 'water', 'earth', 'wind', 'lightning']) S.meta[e] = 10; ST.persist(); }),
      btn(t('debug.reset_upgrades'), () => { for (const e of ['fire', 'water', 'earth', 'wind', 'lightning']) S.meta[e] = 0; ST.persist(); }),
      btn(t('debug.unlock_whole_codex'), () => { for (const u of db.unitList) S.codex.seen[u.id] = true; ST.persist(); })),
    sec(t('debug.offer_popups_force_show'),
      ...db.offers.offers.map((o) => btn(`${o.id} ${o.title}`, () => { m.close(); showOffer(PM.offerDef(o.id), { forced: true }); })),
      btn(PM.debugBypass.on ? t('debug.popup_rules_ignored') : t('debug.popup_rules_normal'), () => { PM.debugBypass.on = !PM.debugBypass.on; toast(PM.debugBypass.on ? t('debug.ignoring_popup_rules') : t('debug.applying_popup_rules')); m.close(); openDebug(app); }),
      btn(t('debug.set_t1_flag_tier_4'), () => { S.flags.t1Pending = true; S.stats.tier4Merged = true; ST.persist(); toast(t('debug.t1_will_show_on_the')); }),
      btn(t('debug.reset_popup_state'), () => { S.popups = ST.newSave().popups; S.flags.t1Pending = false; S.flags.t5Pending = false; ST.persist(); toast(t('debug.popups_reset')); })),
    sec(t('debug.test_buy_the_8_skus'),
      btn(IAPm.IAP.instant ? t('debug.confirm_dialog_skipped') : t('debug.confirm_dialog_shown'), () => { IAPm.IAP.instant = !IAPm.IAP.instant; toast(IAPm.IAP.instant ? t('debug.instant_purchase') : t('debug.confirm_dialog_on')); m.close(); openDebug(app); }),
      ...db.productList.map((p) => btn(`${p.id} $${p.price}`, async () => { m.close(); await purchaseFlow(p.id, { force: true }); app.home.render(); }))),
    sec(t('debug.time'),
      btn(t('debug.1_hour'), () => { clock.offsetMs += 3600e3; ST.rollDaily(); toast(t('debug.1_hour')); }), btn(t('debug.1_day'), () => { clock.offsetMs += 86400e3; ST.rollDaily(); app.home.render(); toast(t('debug.1_day')); }),
      btn(t('debug.7_days'), () => { clock.offsetMs += 7 * 86400e3; ST.rollDaily(); app.home.render(); toast(t('debug.7_days')); }), btn(t('debug.5_min_playtime'), () => { S.stats.playMs += 300e3; ST.persist(); toast(t('debug.added_5_min_playtime')); }),
      btn(t('debug.back_to_real_time'), () => { clock.offsetMs = 0; toast(t('debug.real_time')); })),
    sec('Soak test', btn('Soak test (treo máy)', () => { m.close(); openSoakMenu(app); })),
    sec(t('debug.other'),
      btn(t('debug.add_daily_login_gift'), () => { S.login.pending = true; S.login.day = (S.login.day % 7) + 1; ST.persist(); app.home.render(); }),
      btn(t('common.delete_data'), async () => { const r = await msgBox(t('debug.delete_data'), '', [{ t: t('common.cancel'), v: false }, { t: t('common.delete'), v: true }]); if (r) { ST.resetAll(); m.close(); app.backHome(); } })),
    h('div', { class: 'btn-row' }, h('button', { class: 'btn primary', onclick: () => { m.close(); app.home.render(); } }, t('common.close'))),
  ], { cls: 'tall' });
}
