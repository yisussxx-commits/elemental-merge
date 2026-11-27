// Hướng dẫn 3 ải đầu (5 phút đầu): bong bóng gợi ý + viền sáng; không chặn thao tác, tự chuyển bước theo hành động của người chơi.
import { S, persist } from './state.js';
import { t } from './i18n.js';

const S1 = [
  { text: t('tutorial.welcome_alchemist_tap_the_fire'), hl: '#buy-fire', done: (s) => s.run.stats.buys >= 1 },
  { text: t('tutorial.buy_one_more_fire_unit'), hl: '#buy-fire', done: (s) => s.run.stats.buys >= 2 },
  { text: t('tutorial.drag_one_unit_onto_the'), cells: (s) => { const u = s.run.board.anyMerge(); return u || []; }, done: (s) => s.run.stats.merges >= 1 },
  { text: t('tutorial.tap_fight_to_start_the'), hl: '.fight-btn', done: (s) => s.run.phase !== 'prep' },
  { text: t('tutorial.each_new_wave_gives_more'), hl: '.fight-btn', wave: 2, done: (s) => s.run.phase !== 'prep' },
];
const S2 = [
  { text: t('tutorial.the_enemy_is_all_fire'), hl: '#buy-water', done: (s) => s.run.stats.seen.has('water_1') },
  { text: t('tutorial.merge_2_units_of_the'), cells: (s) => s.run.board.anyMerge() || [], done: (s) => s.run.stats.merges >= 1, skipAfter: 12 },
  { text: t('tutorial.want_to_swap_a_unit'), hl: '.sell-zone', done: (s) => s.run.stats.sells >= 1, skipAfter: 7 },
  { text: t('tutorial.ready_tap_fight'), hl: '.fight-btn', done: (s) => s.run.phase !== 'prep' },
];
const S3 = [
  { text: t('tutorial.merge_2_tier_3_units'), done: (s) => s.run.stats.hybrids >= 1, skipAfter: 10 },
  { text: t('tutorial.tap_fight_counters_are_the'), hl: '.fight-btn', done: (s) => s.run.phase !== 'prep' },
];

export function makeTutorial(stageNo) {
  const steps = stageNo === 1 ? S1 : stageNo === 2 ? S2 : S3;
  return {
    i: 0, t: 0, waveSeen: -1,
    update(scr) {
      const run = scr.run;
      if (run.phase !== 'prep') { scr.clearHints(); if (this.i < steps.length && steps[this.i].done(scr)) this.i++; return; }
      if (this.waveSeen !== run.waveIdx) { this.waveSeen = run.waveIdx; this.t = 0; }
      // bỏ qua bước thuộc wave chưa tới; chuyển wave 2 -> bước "wave"
      while (this.i < steps.length && steps[this.i].wave && steps[this.i].wave - 1 > run.waveIdx) this.i++;
      let st = steps[this.i];
      if (!st) { scr.clearHints(); return; }
      if (st.wave && steps[this.i].wave - 1 < run.waveIdx) { this.i++; st = steps[this.i]; }
      this.t += 1 / 60;
      if (st && (st.done(scr) || (st.skipAfter && this.t > st.skipAfter))) { this.i++; this.t = 0; st = steps[this.i]; }
      for (const b of document.querySelectorAll('.hl')) b.classList.remove('hl');
      scr.hlCells = null;
      if (!st) { scr.hint.classList.remove('show'); return; }
      scr.hint.textContent = st.text;
      scr.hint.classList.add('show');
      if (st.hl) document.querySelector(st.hl)?.classList.add('hl');
      if (st.cells) scr.hlCells = st.cells(scr);
    },
  };
}
export function tutorialDone() { S.stats.tutorialDone = true; persist(); }
