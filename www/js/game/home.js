// Menu chính: Chiến dịch · Nâng cấp · Codex · Nhiệm vụ · Shop (+ trang Pass).
import { h, $, openModal, toast, chip, fmt, fmtFull, fmtTime, grantChips, msgBox } from './dom.js';
import { icon } from './icons.js';
import { sfx } from './audio.js';
import * as ST from './state.js';
import { S, EL_NAME, DIFFS, DIFF_NAME } from './state.js';
import * as PM from './popups.js';
import * as IAPm from './iap.js';
import { clearGold, clearEssence, dropEssenceElement, waveCount } from '../core/formulas.js';
import { counterOf } from '../core/data.js';
import { spriteCanvas, unitPalette, rewardPopup, purchaseFlow, productContents, productNote, productIcon, pickElement } from './ui_common.js';
import { t } from './i18n.js';

const TABS = [['campaign', t('home.campaign'), 'swords'], ['upgrade', t('common.upgrade'), 'ess'], ['codex', t('common.codex'), 'star'], ['missions', t('home.missions'), 'check'], ['shop', t('common.shop'), 'gem']];
const TYPE_LABEL = { normal: '', mini: t('home.mini_boss'), boss: t('home.boss') };

export class Home {
  constructor(db, app) {
    this.db = db; this.app = app;
    this.root = $('#screen-home');
    this.tab = 'campaign';
    this.chapter = 1;
    this.diff = 'easy';
    this.timers = [];
  }
  relayout() { if (this.root.classList.contains('on')) this.render(); }
  clearTimers() { this.timers.forEach(clearInterval); this.timers = []; }
  hide() { this.root.classList.remove('on'); this.clearTimers(); }
  show(tab) {
    if (tab) this.tab = tab;
    this.root.classList.add('on');
    this.render();
    if (this.tab === 'upgrade') PM.noteEssenceCheck();
    setTimeout(() => this.app.maybeOffer('menu'), 450);
  }
  render() {
    this.clearTimers();
    const r = this.root;
    // Giữ vị trí cuộn khi vẽ lại cùng một tab (vd. bấm Upgrade/Claim không được nhảy về đầu trang); đổi tab thì về đầu.
    const keep = this.body && this._tabRendered === this.tab ? this.body.scrollTop : 0;
    r.innerHTML = '';
    this.body = h('div', { class: 'home-body' });
    r.append(this.topBar(), this.body, this.nav());
    ({ campaign: () => this.campaign(), upgrade: () => this.upgrade(), codex: () => this.codex(), missions: () => this.missions(), shop: () => this.shop() })[this.tab]();
    this._tabRendered = this.tab;
    if (keep) { this.body.scrollTop = keep; requestAnimationFrame(() => { if (this.body) this.body.scrollTop = keep; }); }
  }
  topBar() {
    this.topEls = {
      gold: h('b', null, fmt(S.gold)), gems: h('b', null, fmt(S.gems)),
    };
    const claim = ST.codexClaimable();
    return h('div', { class: 'top-bar' },
      h('div', { class: 'chip big' }, icon('gold', 22), this.topEls.gold),
      h('div', { class: 'chip big' }, icon('gem', 22), this.topEls.gems, h('button', { class: 'plus', onclick: () => { sfx('click'); this.show('shop'); } }, '+')),
      h('button', { class: 'btn small icon-btn', onclick: () => { sfx('click'); this.openPass(); } }, icon('ticket', 22), S.pass.owned ? null : h('i', { class: 'dot' })),
      h('button', { class: 'btn small icon-btn', onclick: () => { sfx('click'); this.app.settings(); } }, '⚙'),
      claim > 0 && false ? h('i') : null,
    );
  }
  refreshTop() { if (this.topEls) { this.topEls.gold.textContent = fmt(S.gold); this.topEls.gems.textContent = fmt(S.gems); } }
  nav() {
    const badge = { codex: ST.codexClaimable() > 0, missions: this.missionBadge(), upgrade: this.upgradeBadge(), shop: IAPm.cardDailyReady() };
    return h('div', { class: 'nav' }, TABS.map(([id, label, ic]) => h('button', { class: `nav-btn ${this.tab === id ? 'on' : ''}`, onclick: () => { if (this.tab !== id) { sfx('click'); this.show(id); } } }, icon(ic, 26), h('span', null, label), badge[id] ? h('i', { class: 'dot' }) : null)));
  }
  missionBadge() { return this.db.missions.daily.some((m) => ST.missionDone(m) && !S.daily.claimed[m.id]) || S.login.pending || ST.achClaimable() > 0; }
  upgradeBadge() { return ['fire', 'water', 'earth', 'wind', 'lightning'].some((e) => ST.canUpgrade(e)); }

  // ---------------- Chiến dịch ----------------
  campaign() {
    const db = this.db, b = this.body;
    const ch = this.chapter;
    const first = db.stages[(ch - 1) * 10];
    const bossDef = Object.values(db.bosses).find((x) => x.chapter === ch);
    const diffIdx = DIFFS.indexOf(this.diff);
    const portrait = h('div', { class: 'portrait' });
    const sc = spriteCanvas(bossDef.sprite, bossDef.palettes[diffIdx], 2.2, 0);
    portrait.append(sc);
    let f = 0;
    this.timers.push(setInterval(() => { f = (f + 1) % 4; const n = spriteCanvas(bossDef.sprite, bossDef.palettes[diffIdx], 2.2, f); sc.getContext('2d').clearRect(0, 0, 64, 64); sc.getContext('2d').drawImage(n, 0, 0, 64, 64); }, 320));
    const dom = first.dominant;
    const hdr = h('div', { class: 'chap-head' },
      h('button', { class: 'btn small nav-arrow', disabled: ch <= 1, onclick: () => { this.chapter--; sfx('click'); this.render(); } }, '◀'),
      h('div', { class: 'chap-title' }, h('small', null, t('home.chapter', { ch })), h('b', null, t('home.zone', { p0: EL_NAME[dom] })), h('span', null, icon(dom, 16), t('home.counter_with'), icon(counterOf(db, dom), 16), EL_NAME[counterOf(db, dom)])),
      h('button', { class: 'btn small nav-arrow', disabled: ch >= 3, onclick: () => { this.chapter++; sfx('click'); this.render(); } }, '▶'));
    const diffTabs = h('div', { class: 'seg' }, DIFFS.map((d) => {
      const open = true;   // cả 3 độ khó luôn chọn được
      return h('button', { class: `${this.diff === d ? 'on' : ''} ${open ? '' : 'lock'} d-${d}`, onclick: () => {
        sfx('click');
        this.diff = d;
        this.render();
        if (d === 'hard' && ch === 1 && open) this.app.maybeOffer('menu', { event: 'openHardCh1' });
      } }, DIFF_NAME[d], open ? null : icon('lock', 14));
    }));
    const grid = h('div', { class: 'stage-grid' });
    for (let i = 1; i <= 10; i++) {
      const n = (ch - 1) * 10 + i;
      const st = db.stages[n - 1];
      const unlocked = ST.stageUnlocked(this.diff, n);
      const cleared = ST.isCleared(this.diff, n);
      grid.append(h('button', { class: `stage ${st.type} ${cleared ? 'cleared' : ''} ${unlocked ? '' : 'locked'}`, onclick: () => this.stageSheet(n) },
        h('b', null, String(n)),
        h('span', null, TYPE_LABEL[st.type] || t('home.n_waves', { n: waveCount(db, n, this.diff) })),
        cleared ? icon('check', 18, 'tick') : (unlocked ? null : icon('lock', 18, 'tick'))));
    }
    b.append(hdr, portrait, diffTabs, h('p', { class: 'small-note diff-hint' }, t(`home.diff_hint_${this.diff}`)), grid, this.endlessCard(), this.dailyCard(), this.rushCard());
  }
  endlessCard() {
    const un = ST.endlessUnlocked();
    const e = this.db.rules.endless;
    return h('button', { class: `endless-card ${un ? '' : 'locked'}`, onclick: () => (un ? this.endlessSheet() : toast(t('home.unlocks_after_clearing_easy_chap'))) },
      h('div', null, h('b', null, 'ENDLESS'), h('small', null, un ? t('home.best_wave', { best: S.endless.best }) : t('home.clear_easy_chapter_1_to'))),
      un ? h('span', null, t('home.play')) : icon('lock', 22));
  }
  dailyCard() {
    const un = ST.endlessUnlocked();
    const c = ST.challengeToday();
    const d = ST.todayDaily();
    const stars = h('span', { class: 'daily-stars sm' }, d.stars.map((n, i) => h('i', { class: i < c.stars ? 'on' : '' }, '★')));
    return h('button', { class: `daily-card ${un ? '' : 'locked'}`, onclick: () => (un ? this.dailySheet() : toast(t('home.unlocks_after_clearing_easy_chap'))) },
      h('div', null, h('b', null, t('daily.title')), h('small', null, un ? d.elements.map((e) => EL_NAME[e]).join(' + ') : t('home.clear_easy_chapter_1_to'))),
      un ? stars : icon('lock', 22));
  }
  rushCard() {
    const un = ST.endlessUnlocked();
    const R = ST.rushCfg(), c = ST.rushToday();
    return h('button', { class: `daily-card rush ${un ? '' : 'locked'}`, onclick: () => (un ? this.rushSheet() : toast(t('home.unlocks_after_clearing_easy_chap'))) },
      h('div', null, h('b', null, t('rush.title')), h('small', null, un ? t('rush.today', { n: c.best, total: R.waves.length }) : t('home.clear_easy_chapter_1_to'))),
      un ? h('span', { class: 'daily-stars sm' }, Array.from({ length: R.waves.length }, (_, i) => h('i', { class: i < c.best ? 'on' : '' }, '☠'))) : icon('lock', 22));
  }
  rushSheet() {
    const R = ST.rushCfg(), c = ST.rushToday();
    sfx('click');
    const rows = R.rewards.map((rw, i) => h('div', null, h('span', { class: c.best > i ? 'got' : '' }, t('rush.boss_n', { n: i + 1 })), h('b', null, grantChips(Object.entries(rw).map(([k, v]) => ({ k: k === 'essenceChoice' ? 'wild' : k, n: v }))))));
    const m = openModal([
      h('h3', null, t('rush.title')),
      h('p', { class: 'sub' }, t('rush.sub')),
      h('div', { class: 'rows' }, h('div', null, h('span', null, t('rush.best_ever')), h('b', null, `${S.rush.bestEver}/${R.waves.length}`))),
      h('div', { class: 'rows' }, rows),
      h('div', { class: 'btn-row' }, h('button', { class: 'btn', onclick: () => m.close() }, t('common.close')), h('button', { class: 'btn primary', onclick: () => { m.close(); this.app.startRush(); } }, t('home.start'))),
    ]);
  }
  dailySheet() {
    const D = this.db.rules.endless.daily;
    const d = ST.todayDaily(), c = ST.challengeToday();
    sfx('click');
    const rwRows = D.stars.map((n, i) => h('div', null, h('span', { class: c.stars > i ? 'got' : '' }, `${'★'.repeat(i + 1)} · ${t('daily.reach_wave', { n })}`), h('b', null, grantChips(Object.entries(D.rewards[i]).map(([k, v]) => ({ k: k === 'essenceChoice' ? 'wild' : k, n: v }))))));
    const m = openModal([
      h('h3', null, t('daily.title')),
      h('p', { class: 'sub' }, t('daily.sub')),
      h('div', { class: 'rows' },
        h('div', null, h('span', null, t('daily.elements')), h('b', null, d.elements.map((e) => [icon(e, 18), EL_NAME[e]]).flat())),
        h('div', null, h('span', null, t('daily.anomaly')), h('b', null, t(`anomaly.${d.anomalyId}.name`))),
        h('div', { class: 'boss-desc' }, t(`anomaly.${d.anomalyId}.desc`)),
        h('div', null, h('span', null, t('daily.best_today')), h('b', null, t('daily.best_val', { n: c.best, total: D.waves })))),
      h('div', { class: 'rows' }, rwRows),
      h('div', { class: 'btn-row' }, h('button', { class: 'btn', onclick: () => m.close() }, t('common.close')), h('button', { class: 'btn primary', onclick: () => { m.close(); this.app.startDaily(); } }, t('home.start'))),
    ]);
  }
  stageSheet(n) {
    const db = this.db, diff = this.diff;
    const st = db.stages[n - 1];
    if (!ST.stageUnlocked(diff, n)) { sfx('error'); toast(t('home.clear_the_previous_stage_first')); return; }
    sfx('click');
    const first = !ST.isCleared(diff, n);
    const gold = clearGold(db, n, diff, first, S.vip);
    const ess = clearEssence(db, diff, first);
    const el = dropEssenceElement(db, n);
    const cells = ST.openCells(n);
    const boss = st.bossId ? db.bosses[st.bossId] : null;
    const m = openModal([
      h('div', { class: 'sheet-head' }, h('small', null, `${DIFF_NAME[diff].toUpperCase()}${TYPE_LABEL[st.type] ? ` · ${TYPE_LABEL[st.type]}` : ''}`), h('h3', null, t('home.stage', { n }))),
      h('div', { class: 'rows' },
        h('div', null, h('span', null, t('home.main_enemy')), h('b', null, icon(st.dominant, 18), EL_NAME[st.dominant])),
        h('div', null, h('span', null, t('home.use')), h('b', null, icon(counterOf(db, st.dominant), 18), EL_NAME[counterOf(db, st.dominant)])),
        h('div', null, h('span', null, t('home.waves')), h('b', null, String(waveCount(db, n, diff)))),
        boss ? h('div', null, h('span', null, t('home.boss_label')), h('b', null, boss.name)) : null,
        boss ? h('div', { class: 'boss-desc' }, boss.desc) : null,
        h('div', null, h('span', null, t('home.open_cells')), h('b', null, `${cells}/12`))),
      h('div', { class: 'sub' }, first ? t('home.first_clear_reward') : t('home.reward_replays_give_35_gold')),
      h('div', { class: 'chips' }, chip('gold', fmtFull(gold)), chip(el, t('home.ess', { ess })), first && st.type === 'boss' ? chip('gem', `${db.rules.rewards.bossFirstClearGems}`) : null),
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn', onclick: () => { sfx('back'); m.close(); } }, t('common.close')),
        h('button', { class: 'btn primary', onclick: () => { m.close(); this.app.startStage(diff, n); } }, t('home.start'))),
    ]);
  }
  endlessSheet() {
    const e = this.db.rules.endless;
    const runs = S.endless.runDate === ST.dayKey() ? S.endless.runsToday : 0;
    sfx('click');
    const m = openModal([
      h('h3', null, t('common.endless')),
      h('p', { class: 'sub' }, t('home.enemies_keep_getting_stronger_ev')),
      h('div', { class: 'rows' },
        h('div', null, h('span', null, t('home.best')), h('b', null, t('home.wave_n', { n: S.endless.best }))),
        h('div', null, h('span', null, t('home.full_reward_runs_today')), h('b', null, `${Math.max(0, e.fullRewardRunsPerDay - runs)}/${e.fullRewardRunsPerDay}`)),
        h('div', null, h('span', null, t('home.grid_cells')), h('b', null, '12/12'))),
      h('div', { class: 'btn-row' }, h('button', { class: 'btn', onclick: () => m.close() }, t('common.close')), h('button', { class: 'btn primary', onclick: () => { m.close(); this.app.startEndless(); } }, t('home.start'))),
    ]);
  }

  // ---------------- Nâng cấp ----------------
  upgrade() {
    const db = this.db, b = this.body;
    b.append(h('div', { class: 'section-title' }, t('home.element_upgrades')),
      h('div', { class: 'wild-bar' }, icon('ess', 20), h('span', null, t('home.wild_essence')), h('b', null, String(S.wild)), h('small', null, t('home.used_automatically_when_you_re'))));
    for (const el of ['fire', 'water', 'earth', 'wind', 'lightning']) {
      const L = S.meta[el];
      const cost = ST.upgradeCost(el);
      const info = db.meta.elements.find((x) => x.element === el);
      const pips = h('div', { class: 'pips' }, Array.from({ length: 10 }, (_, i) => h('i', { class: i < L ? 'on' : (db.meta.milestoneLevels.includes(i + 1) ? 'ms' : '') })));
      const msList = h('ul', { class: 'ms-list' }, info.milestones.map((x) => h('li', { class: L >= x.level ? 'got' : '' }, h('b', null, t('home.level', { level: x.level })), ` ${x.desc}`)));
      const bonus = Math.round(L * db.meta.bonusPerLevel * 100);
      const have = ST.essenceHave(el);
      const ok = ST.canUpgrade(el);
      const lines = cost ? h('div', { class: 'cost-line' }, chip('gold', `${fmtFull(S.gold)}/${fmtFull(cost.gold)}`, S.gold >= cost.gold ? 'ok' : 'bad'), chip(el, t('home.ess_2', { have, essence: cost.essence }), have >= cost.essence ? 'ok' : 'bad')) : h('div', { class: 'cost-line' }, h('b', { class: 'maxed' }, t('home.max')));
      const card = h('div', { class: `up-card el-${el}` },
        h('div', { class: 'up-head' }, icon(el, 34), h('div', null, h('b', null, t('home.lv_10', { p0: EL_NAME[el], L })), h('small', null, t('home.up_bonus', { bonus, role: db.elements[el].role }))), h('span', { class: 'ess-own' }, icon('ess', 16), `${S.essence[el]}`)),
        pips, msList, lines,
        cost ? h('button', { class: `btn primary ${ok ? '' : 'dis'}`, onclick: () => this.doUpgrade(el, ok) }, ok ? t('home.upgrade') : (S.gold < cost.gold ? t('home.not_enough_gold') : t('home.not_enough_essence'))) : null);
      b.append(card);
    }
  }
  doUpgrade(el, ok) {
    if (!ok) { sfx('error'); const c = ST.upgradeCost(el); toast(S.gold < c.gold ? t('home.not_enough_gold_clear_stages') : t('home.not_enough_essence_defeat_enemie', { p0: EL_NAME[el], p1: EL_NAME[el] })); return; }
    ST.doUpgrade(el);
    sfx('upgrade');
    const L = S.meta[el];
    toast(t('home.reached_level', { p0: EL_NAME[el], L, p2: this.db.meta.milestoneLevels.includes(L) ? t('home.new_skill_unlocked') : '' }), 'ok');
    this.render();
  }

  // ---------------- Codex ----------------
  codex() {
    const db = this.db, b = this.body;
    const entries = db.codex.entries;
    const seen = entries.filter((e) => S.codex.seen[e.unitId]).length;
    b.append(h('div', { class: 'section-title' }, t('home.codex_count', { seen, total: entries.length })), h('p', { class: 'sub left' }, t('home.each_first_time_unlock_gives', { rewardGems: db.codex.rewardGems })));
    const rows = [['fire', 'water', 'earth', 'wind', 'lightning'].map((el) => [1, 2, 3, 4].map((t) => `${el}_${t}`)).flat(), ['wood', 'ice', 'lava', 'firestorm', 'steam', 'sand', 'plasma', 'tesla', 'magnet', 'tempest']];
    for (const group of rows) {
      const grid = h('div', { class: 'codex-grid' });
      for (const id of group) {
        const def = db.units[id];
        const e = entries.find((x) => x.unitId === id);
        const got = !!S.codex.seen[id];
        const claim = got && !S.codex.claimed[e.id];
        grid.append(h('button', { class: `codex-cell ${got ? '' : 'unk'} ${claim ? 'claim' : ''}`, onclick: () => this.codexDetail(def, e) },
          spriteCanvas(def.spriteSet, unitPalette(def), 2, 0, !got), h('small', null, got ? def.name : '???'), claim ? h('i', { class: 'dot' }) : null));
      }
      b.append(grid);
    }
    b.append(h('div', { class: 'section-title small' }, t('home.hybrid_recipes')));
    const rl = h('div', { class: 'recipes' });
    for (const r of db.recipeList) {
      const def = db.units[r.result];
      const got = !!S.codex.seen[def.id];
      rl.append(h('div', { class: 'recipe' }, icon(r.idA, 24), '+', icon(r.idB, 24), '=', spriteCanvas(def.spriteSet, def.palette, 1, 0, !got), h('small', null, got ? def.name : t('home.not_unlocked')), h('em', null, t('home.tier_3_a_different_element'))));
    }
    for (const l of db.lockedRecipes) rl.append(h('div', { class: 'recipe locked' }, icon(l.idA, 24), '+', icon(l.idB, 24), '=', h('b', { class: 'qq' }, '?'), h('small', null, '???'), h('em', null, l.note)));
    b.append(rl);
    const sp = db.enemyList;
    b.append(h('div', { class: 'section-title small' }, t('bestiary.title', { seen: sp.filter((e) => S.bestiary[e.id]).length, total: sp.length })));
    const bl = h('div', { class: 'recipes' });
    for (const e of sp) {
      const got = !!S.bestiary[e.id];
      bl.append(h('div', { class: `recipe ${got ? '' : 'locked'}` }, spriteCanvas(e.sprite, e.palette, 2, 0, !got), h('b', null, got ? e.name : '???'), h('small', null, got ? e.role : t('bestiary.unseen')), h('em', null, got ? e.desc : t('bestiary.hint', { stage: db.specials.unlockStage }))));
    }
    b.append(bl);
  }
  codexDetail(def, e) {
    const got = !!S.codex.seen[def.id];
    sfx('click');
    const claim = got && !S.codex.claimed[e.id];
    const m = openModal([
      h('div', { class: 'codex-big' }, spriteCanvas(def.spriteSet, unitPalette(def), 4, 0, !got)),
      h('h3', null, got ? def.name : '???'),
      got ? h('div', { class: 'rows' },
        h('div', null, h('span', null, t('home.element')), h('b', null, def.elements.map((x) => EL_NAME[x]).join(' + '))),
        h('div', null, h('span', null, t('home.tier')), h('b', null, String(def.tier))),
        h('div', null, h('span', null, t('home.hp_atk_attack_speed')), h('b', null, `${def.hp} / ${def.atk} / ${def.as}`)),
        h('div', { class: 'boss-desc' }, def.desc)) : h('p', { class: 'sub' }, t('home.merge_to_unlock_this_entry')),
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn', onclick: () => m.close() }, t('common.close')),
        claim ? h('button', { class: 'btn primary', onclick: async () => { const it = ST.claimCodex(e); m.close(); await rewardPopup(t('common.codex'), it); this.render(); } }, t('home.claim_gems', { gems: e.reward.gems })) : null),
    ]);
  }

  // ---------------- Nhiệm vụ ----------------
  missions() {
    const db = this.db, b = this.body;
    ST.rollDaily();
    b.append(h('div', { class: 'section-title' }, t('home.daily_missions')));
    for (const m of db.missions.daily) {
      const p = Math.min(m.target, S.daily.prog[m.type]);
      const done = ST.missionDone(m), claimed = !!S.daily.claimed[m.id];
      b.append(h('div', { class: `mission ${claimed ? 'claimed' : ''}` },
        h('div', { class: 'm-main' }, h('b', null, m.desc), h('div', { class: 'bar' }, h('i', { style: { width: `${(p / m.target) * 100}%` } })), h('small', null, `${p}/${m.target}`)),
        h('div', { class: 'chips' }, grantChips(Object.entries(m.reward).flatMap(([k, v]) => (k === 'gold' ? [{ k: 'gold', n: v }] : k === 'gems' ? [{ k: 'gems', n: v }] : k === 'essenceChoice' ? [{ k: 'wild', n: v }] : [])))),
        h('button', { class: `btn small ${done && !claimed ? 'primary' : 'dis'}`, onclick: async () => { const it = ST.claimMission(m); if (it) { await rewardPopup(t('home.mission_complete'), it); this.render(); } } }, claimed ? t('home.claimed') : t('common.claim'))));
    }
    b.append(h('div', { class: 'section-title' }, t('home.7_day_login')));
    const row = h('div', { class: 'login-row' });
    for (const d of db.missions.login) {
      const today = S.login.day === d.day;
      const items = Object.entries(d.reward);
      row.append(h('div', { class: `login-day ${today ? 'today' : ''} ${S.login.day > d.day || (today && !S.login.pending) ? 'past' : ''}` },
        h('small', null, t('home.day', { day: d.day })),
        items.map(([k, v]) => (k === 'gold' ? chip('gold', v) : k === 'essenceChoice' ? chip('ess', t('home.ess_3', { v })) : chip('gem', v)))));
    }
    b.append(row);
    if (S.login.pending) b.append(h('button', { class: 'btn primary wide', onclick: () => this.app.claimLogin(() => this.render()) }, t('home.claim_login_reward')));
    if (S.card.days > 0) {
      b.append(h('div', { class: 'section-title' }, t('home.monthly_card')), h('div', { class: 'mission' }, h('div', { class: 'm-main' }, h('b', null, t('home.daily_reward')), h('small', null, t('home.days_left', { days: S.card.days }))),
        h('button', { class: `btn small ${IAPm.cardDailyReady() ? 'primary' : 'dis'}`, onclick: async () => { const it = IAPm.claimCardDaily(); if (it) { await rewardPopup(t('home.monthly_card_2'), it); this.render(); } } }, IAPm.cardDailyReady() ? t('common.claim') : t('home.claimed'))));
    }
    b.append(h('div', { class: 'section-title' }, t('ach.title')));
    for (const a of db.missions.achievements) {
      const p = Math.min(a.value, ST.achProgress(a)), done = ST.achDone(a), claimed = !!S.ach.claimed[a.id];
      b.append(h('div', { class: `mission ${claimed ? 'claimed' : ''}` },
        h('div', { class: 'm-main' }, h('b', null, t(`ach.${a.type}`, { n: a.value })), h('div', { class: 'bar' }, h('i', { style: { width: `${(p / a.value) * 100}%` } })), h('small', null, `${fmtFull(p)}/${fmtFull(a.value)}`)),
        h('div', { class: 'chips' }, grantChips([{ k: 'gems', n: a.gems }])),
        h('button', { class: `btn small ${done && !claimed ? 'primary' : 'dis'}`, onclick: async () => { const it = ST.claimAch(a); if (it) { await rewardPopup(t('ach.title'), it); this.render(); } } }, claimed ? t('home.claimed') : t('common.claim'))));
    }
  }

  // ---------------- Shop ----------------
  shop() {
    const db = this.db, b = this.body;
    b.append(h('div', { class: 'section-title' }, t('home.shop_title')));
    const act = PM.activeOffers();
    if (act.length) {
      b.append(h('div', { class: 'section-title small' }, t('home.limited_offer')));
      for (const a of act) {
        const p = db.products[a.product];
        const cd = h('small', { class: 'cd' }, t('common.left', { fmtTime: fmtTime(a.until - ST.now()) }));
        this.timers.push(setInterval(() => { cd.textContent = t('common.left', { fmtTime: fmtTime(a.until - ST.now()) }); }, 1000));
        b.append(h('button', { class: 'offer-row', onclick: () => this.buyProduct(p.id) }, icon(productIcon(p.id), 32), h('div', null, h('b', null, p.name), cd), h('span', { class: 'price' }, IAPm.price(p))));
      }
    }
    if (PM.piggyBanner() || S.piggy > 0) b.append(this.piggyCard());
    b.append(h('div', { class: 'section-title small' }, t('home.gem_packs')));
    const order = ['gems_s', 'card30', 'vip', 'pass', 'mastery', 'whale_max'];
    for (const id of order) b.append(this.productCard(db.products[id]));
    if (IAPm.cardDailyReady()) b.append(h('button', { class: 'btn primary wide', onclick: async () => { const it = IAPm.claimCardDaily(); await rewardPopup(t('home.monthly_card_2'), it); this.render(); } }, t('home.claim_today_s_monthly_card')));

    b.append(h('div', { class: 'section-title' }, t('home.gem_shop')));
    b.append(this.gemShop());
    b.append(h('div', { class: 'section-title' }, t('home.neon_crystal_skins')), this.skinShop());
  }
  piggyCard() {
    const p = this.db.products.piggy, cap = this.db.rules.rewards.piggyCap, min = p.needs.piggyMin;
    const ready = S.piggy >= min;
    return h('div', { class: 'product piggy' }, icon('pig', 36), h('div', { class: 'p-main' }, h('b', null, t('home.piggy_bank')), h('div', { class: 'bar' }, h('i', { style: { width: `${(S.piggy / cap) * 100}%` } })), h('small', null, t('home.gems_opens_at', { piggy: S.piggy, cap, min }))),
      h('button', { class: `btn small ${ready ? 'primary' : 'dis'}`, onclick: () => this.buyProduct('piggy') }, IAPm.price(p)));
  }
  productCard(p) {
    const owned = PM.productOwned(p.id);
    return h('div', { class: `product ${owned ? 'owned' : ''}` }, icon(productIcon(p.id), 36), h('div', { class: 'p-main' }, h('b', null, p.name), h('small', null, productNote(p.id)), h('div', { class: 'chips' }, productContents(p))),
      h('button', { class: `btn small ${owned ? 'dis' : 'primary'}`, onclick: () => this.buyProduct(p.id) }, owned ? t('home.owned') : IAPm.price(p)));
  }
  async buyProduct(id) {
    const ok = await purchaseFlow(id, { force: false });
    if (ok) { this.refreshTop(); this.render(); }
  }
  gemShop() {
    const db = this.db, r = db.rules.board;
    const day = ST.dayKey();
    if (!S.flags.shopDay || S.flags.shopDay.date !== day) S.flags.shopDay = { date: day, gold: 0, tc: 0 };
    const sd = S.flags.shopDay;
    const wrap = h('div', { class: 'gem-shop' });
    const item = (ic, title, sub, cost, ok, fn) => h('div', { class: 'product' }, icon(ic, 30), h('div', { class: 'p-main' }, h('b', null, title), h('small', null, sub)), h('button', { class: `btn small ${ok ? 'primary' : 'dis'}`, onclick: fn }, h('span', { class: 'inl' }, icon('gem', 14), String(cost))));
    wrap.append(item('gold', t('home.2_000_gold'), t('home.3_today', { p0: 3 - sd.gold }), 100, sd.gold < 3, async () => {
      if (sd.gold >= 3) return toast(t('home.sold_out_today'));
      if (!ST.spend({ gems: 100 })) { sfx('error'); return toast(t('home.not_enough_gems')); }
      sd.gold++; const it = ST.grant({ gold: 2000 }); ST.persist(); await rewardPopup(t('home.buy_gold'), it); this.render();
    }));
    wrap.append(item('ess', t('home.1_wild_essence'), t('home.20_essence_today', { p0: 20 - sd.tc }), 8, sd.tc < 20, async () => {
      if (sd.tc >= 20) return toast(t('home.sold_out_today'));
      if (!ST.spend({ gems: 8 })) { sfx('error'); return toast(t('home.not_enough_gems')); }
      sd.tc++; ST.grant({ essenceChoice: 1 }); ST.persist(); sfx('coin'); toast(t('home.1_wild_essence_2'), 'ok'); this.render();
    }));
    const k = S.extraCells;
    if (k < 6) {
      const c = r.extraCellGems[k];
      wrap.append(item('cell', t('home.unlock_a_grid_cell_1'), t('home.bought_6_applies_to_every', { k }), c, S.gems >= c, () => {
        if (!ST.spend({ gems: c })) { sfx('error'); return toast(t('home.not_enough_gems')); }
        ST.grant({ unlockCells: 1 }); sfx('unlock'); toast(t('home.unlocked_1_more_grid_cell'), 'ok'); this.render();
      }));
    } else wrap.append(h('div', { class: 'product owned' }, icon('cell', 30), h('div', { class: 'p-main' }, h('b', null, t('home.all_grid_cells_unlocked')))));
    return wrap;
  }
  skinShop() {
    const db = this.db, wrap = h('div', { class: 'skin-grid' });
    for (const el of ['fire', 'water', 'earth', 'wind', 'lightning']) {
      const owned = !!S.skins.owned.crystal[el];
      const active = S.skins.active[el] === 'crystal';
      const def = db.units[`${el}_3`];
      wrap.append(h('div', { class: 'skin-card' }, spriteCanvas(def.spriteSet, owned || true ? db.skins.skins[1].palettes[el] : def.palette, 2, 0), h('b', null, EL_NAME[el]),
        owned ? h('button', { class: 'btn small', onclick: () => { S.skins.active[el] = active ? 'default' : 'crystal'; ST.persist(); sfx('click'); this.render(); } }, active ? t('home.in_use') : t('home.use_2'))
          : h('button', { class: `btn small ${S.gems >= 700 ? 'primary' : 'dis'}`, onclick: () => {
            if (!ST.spend({ gems: 700 })) { sfx('error'); return toast(t('home.needs_700_gems')); }
            S.skins.owned.crystal[el] = true; S.skins.active[el] = 'crystal'; ST.persist(); sfx('unlock'); toast(t('home.unlocked_the_crystal_skin', { p0: EL_NAME[el] }), 'ok'); this.render();
          } }, h('span', { class: 'inl' }, icon('gem', 14), '700'))));
    }
    return wrap;
  }

  // ---------------- Elemental Pass ----------------
  openPass() {
    const db = this.db;
    const per = db.rules.rewards.passFirstClearsPerMilestone;
    const cur = ST.passMilestone();
    const list = h('div', { class: 'pass-list' });
    const build = () => {
      list.innerHTML = '';
      for (let i = 1; i <= db.passDef.milestones; i++) {
        const reached = i <= ST.passMilestone();
        const fr = ST.passFreeReward(i), pr = ST.passPremReward(i);
        const frClaimed = !!S.pass.freeClaimed[i], prClaimed = !!S.pass.premClaimed[i];
        const skinAt = i === db.passDef.premium.skinChoiceAt;
        list.append(h('div', { class: `pass-row ${reached ? 'reached' : ''}` },
          h('div', { class: 'pm' }, String(i)),
          h('button', { class: `pcell free ${fr ? '' : 'empty'} ${reached && fr && !frClaimed ? 'ready' : ''} ${frClaimed ? 'done' : ''}`, onclick: async () => { const it = ST.claimPass(i, 'free'); if (it) { await rewardPopup(t('home.pass_free'), it); build(); this.refreshTop(); } } }, fr ? [chip('gem', fr.gems), frClaimed ? icon('check', 16) : null] : '—'),
          h('button', { class: `pcell prem ${S.pass.owned ? '' : 'lockedp'} ${reached && S.pass.owned && !prClaimed ? 'ready' : ''} ${prClaimed ? 'done' : ''}`, onclick: async () => {
            if (!S.pass.owned) { sfx('error'); return toast(t('home.requires_the_elemental_pass')); }
            const it = ST.claimPass(i, 'prem');
            if (it) {
              let sub = null;
              if (skinAt && !S.pass.skinPicked) { const el = await pickElement(t('home.choose_a_crystal_skin'), t('home.milestone_30_reward')); if (el) { S.skins.owned.crystal[el] = true; S.pass.skinPicked = true; ST.persist(); sub = t('home.crystal_skin', { p0: EL_NAME[el] }); } }
              await rewardPopup(t('home.pass_premium'), it, { sub }); build(); this.refreshTop();
            }
          } }, [chip('gem', pr.gems), chip('ess', pr.essenceChoice), chip('gold', pr.gold), skinAt ? chip('star', t('dom.skin')) : null, prClaimed ? icon('check', 16) : null])));
      }
    };
    build();
    const nextNeed = per - (S.pass.clears % per);
    const m = openModal([
      h('h3', null, t('home.elemental_pass')),
      h('p', { class: 'sub' }, t('home.milestone_every_first_clears_1', { cur, milestones: db.passDef.milestones, per, p3: cur >= db.passDef.milestones ? 0 : nextNeed })),
      h('div', { class: 'pass-head' }, h('span', null, t('home.milestone')), h('span', null, t('home.free')), h('span', null, t('home.premium'))),
      list,
      h('div', { class: 'btn-row' }, h('button', { class: 'btn', onclick: () => m.close() }, t('common.close')), S.pass.owned ? null : h('button', { class: 'btn primary', onclick: async () => { const ok = await purchaseFlow('pass'); if (ok) { m.close(); this.openPass(); this.refreshTop(); } } }, t('home.buy_pass', { price: IAPm.price(db.products.pass) }))),
    ], { cls: 'tall' });
  }
}
