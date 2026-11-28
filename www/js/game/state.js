// Trạng thái người chơi + lưu localStorage (có bản sao lưu) + phần thưởng / tiền tệ / nhiệm vụ / tiến độ.
import { ELS, openCellsFor, dailyFor } from '../core/formulas.js';
import { t } from './i18n.js';

const KEY = 'em_save_v1';
const KEY_BAK = 'em_save_v1_bak';
export const DIFFS = ['easy', 'medium', 'hard'];
export const DIFF_NAME = { easy: t('common.easy'), medium: t('common.medium'), hard: t('state.hard') };
export const EL_NAME = { fire: t('state.fire'), water: t('state.water'), earth: t('state.earth'), wind: t('state.wind'), lightning: t('state.lightning') };
export const EL_ICON = { fire: '🔥', water: '💧', earth: '🪨', wind: '🌪️', lightning: '⚡' };

let DB = null;
export let S = null; // save hiện tại
export const clock = { offsetMs: 0 }; // debug: nhảy thời gian để thử cooldown popup
export const now = () => Date.now() + clock.offsetMs;
export const pad = (n) => String(n).padStart(2, '0');
export function dayKey(ts = now()) { const d = new Date(ts); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
const dayNum = (key) => { const [y, m, d] = key.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 86400000); };

export function newSave() {
  const t = now();
  return {
    v: 1, createdAt: t, lastSaved: t,
    gold: 300, gems: 100, // quà khởi đầu nhỏ để thử Shop/Upgrade; không phải nguồn tiền chính
    essence: { fire: 0, water: 0, earth: 0, wind: 0, lightning: 0 }, wild: 0,
    meta: { fire: 0, water: 0, earth: 0, wind: 0, lightning: 0 },
    extraCells: 0,
    cleared: { easy: {}, medium: {}, hard: {} },
    bossGems: {},
    codex: { seen: {}, claimed: {} },
    skins: { owned: { crystal: {} }, active: { fire: 'default', water: 'default', earth: 'default', wind: 'default', lightning: 'default' } },
    daily: { date: '', prog: { win: 0, merge: 0, tier3: 0 }, claimed: {} },
    login: { lastDate: '', day: 0, pending: false },
    endless: { best: 0, runDate: '', runsToday: 0, claimed: {} },
    challenge: { date: '', best: 0, stars: 0, plays: 0, total: 0 },
    rush: { date: '', best: 0, bestEver: 0 },
    bestiary: {},
    ach: { claimed: {} },
    piggy: 0, vip: false,
    pass: { owned: false, clears: 0, freeClaimed: {}, premClaimed: {}, skinPicked: false },
    card: { days: 0, lastClaim: '' },
    purchases: {}, firstBuyAt: {}, iap: { tokens: {}, pending: {} },
    stats: { playMs: 0, days: {}, tier4Merged: false, essenceShortTimes: 0, loseKey: '', loseStreak: 0, firstSession: t, tutorialDone: false, wins: 0, totalMerges: 0 },
    popups: { shown: {}, shownAt: {}, perDay: { date: '', n: 0 }, dismiss: {}, disabledUntil: {}, active: {}, lastPurchaseAt: 0, seen: {} },
    settings: { sound: true, music: true, haptics: true, autostart: true, speed: 1, orient: 'portrait', boardTheme: 'auto' },
    flags: {},
  };
}

function mergeDeep(base, src) {
  if (Array.isArray(base) || typeof base !== 'object' || base === null) return src === undefined ? base : src;
  const out = { ...base };
  if (src && typeof src === 'object') for (const k of Object.keys(src)) out[k] = k in base ? mergeDeep(base[k], src[k]) : src[k];
  return out;
}

export function init(db) {
  DB = db;
  let loaded = null;
  for (const k of [KEY, KEY_BAK]) {
    try {
      const raw = localStorage.getItem(k);
      if (raw) { loaded = JSON.parse(raw); if (loaded && loaded.v) break; }
    } catch (e) { loaded = null; }
  }
  S = loaded ? mergeDeep(newSave(), loaded) : newSave();
  rollDaily();
  persist();
  return S;
}
export function persist() {
  if (!S) return;
  try {
    S.lastSaved = now();
    const prev = localStorage.getItem(KEY);
    if (prev) localStorage.setItem(KEY_BAK, prev); // sao lưu bản trước khi ghi đè
    localStorage.setItem(KEY, JSON.stringify(S));
  } catch (e) { /* localStorage đầy hoặc bị chặn: bỏ qua, game vẫn chạy */ }
}
export function resetAll() { try { localStorage.removeItem(KEY); localStorage.removeItem(KEY_BAK); } catch (e) { /* bỏ qua */ } S = newSave(); rollDaily(); persist(); }
export function exportSave() { return JSON.stringify(S); }
export function importSave(str) { const o = JSON.parse(str); if (!o || !o.v) throw new Error(t('state.invalid_save_data')); S = mergeDeep(newSave(), o); persist(); }

// ---------- ngày mới: nhiệm vụ + đăng nhập ----------
export function rollDaily() {
  const today = dayKey();
  S.stats.days[today] = true;
  if (S.daily.date !== today) S.daily = { date: today, prog: { win: 0, merge: 0, tier3: 0 }, claimed: {} };
  if (S.login.lastDate !== today) {
    const gap = S.login.lastDate ? dayNum(today) - dayNum(S.login.lastDate) : 1;
    S.login.day = gap === 1 && S.login.day > 0 ? (S.login.day % 7) + 1 : 1;
    S.login.lastDate = today;
    S.login.pending = true;
  }
  // Thẻ tháng: không tự cộng dồn khi bỏ lỡ; người chơi nhận mỗi ngày trong shop
}
export const daysPlayed = () => Object.keys(S.stats.days).length;

// ---------- tiền tệ & thưởng ----------
export const canAfford = (c) => (!c.gold || S.gold >= c.gold) && (!c.gems || S.gems >= c.gems);
export function spend(c) { if (!canAfford(c)) return false; S.gold -= c.gold || 0; S.gems -= c.gems || 0; persist(); return true; }

/** Cộng thưởng. rw: {gold,gems,essence:{el:n},essenceChoice:n,essenceOfElement:n,unlockCells:n,vip,pass,piggy,skinOfElement}. opt.element dùng cho các gói chọn hệ. Trả về mảng mô tả để hiển thị. */
export function grant(rw, opt = {}) {
  const out = [];
  if (rw.gold) { S.gold += Math.round(rw.gold); out.push({ k: 'gold', n: Math.round(rw.gold) }); }
  if (rw.gems) { S.gems += Math.round(rw.gems); out.push({ k: 'gems', n: Math.round(rw.gems) }); }
  if (rw.essence) for (const e of Object.keys(rw.essence)) { S.essence[e] += rw.essence[e]; out.push({ k: 'essence', el: e, n: rw.essence[e] }); }
  if (rw.essenceChoice) { S.wild += rw.essenceChoice; out.push({ k: 'wild', n: rw.essenceChoice }); }
  if (rw.essenceOfElement && opt.element) { S.essence[opt.element] += rw.essenceOfElement; out.push({ k: 'essence', el: opt.element, n: rw.essenceOfElement }); }
  if (rw.unlockCells) { S.extraCells = Math.min(6, S.extraCells + rw.unlockCells); out.push({ k: 'cells', n: rw.unlockCells }); }
  if (rw.vip) { S.vip = true; out.push({ k: 'vip' }); }
  if (rw.pass) { S.pass.owned = true; out.push({ k: 'pass' }); }
  if (rw.skinOfElement && opt.element) { S.skins.owned.crystal[opt.element] = true; out.push({ k: 'skin', el: opt.element }); }
  persist();
  return out;
}
export function describeGrant(list) {
  return list.map((g) => {
    if (g.k === 'gold') return t('state.gold', { toLocaleString: g.n.toLocaleString('en-US') });
    if (g.k === 'gems') return t('state.gems', { n: g.n.toLocaleString('en-US') });
    if (g.k === 'essence') return t('state.ess', { p0: EL_ICON[g.el], n: g.n, p2: EL_NAME[g.el] });
    if (g.k === 'wild') return t('state.wild_ess', { n: g.n });
    if (g.k === 'cells') return t('state.grid_cells', { n: g.n });
    if (g.k === 'vip') return t('state.permanent_vip');
    if (g.k === 'pass') return t('state.pass');
    if (g.k === 'skin') return t('state.crystal_skin', { p0: EL_NAME[g.el] });
    return '';
  }).filter(Boolean);
}

// ---------- tiến độ ải ----------
export const isCleared = (diff, n) => !!S.cleared[diff][n];
export function chapterCleared(diff, ch) { for (let i = 1; i <= 10; i++) if (!S.cleared[diff][(ch - 1) * 10 + i]) return false; return true; }
export const easyCh1Cleared = () => chapterCleared('easy', 1);
export function easyClearedCount() { return Object.keys(S.cleared.easy).length; }
/** Ải n độ khó diff đã mở? Cả 3 độ khó chọn được ngay từ đầu; trong mỗi độ khó phải clear ải trước mới mở ải sau. */
export function stageUnlocked(diff, n) {
  return n === 1 || isCleared(diff, n - 1);
}
export function endlessUnlocked() { return easyCh1Cleared(); }
export function openCells(stageNo, endless = false) {
  if (endless) return 12;
  return Math.min(12, openCellsFor(DB, stageNo) + S.extraCells);
}
export function speedOptions() {
  const o = [1];
  if (easyCh1Cleared()) o.push(1.5);
  if (S.vip) { o.push(2, 3); }
  return o;
}

// ---------- nhiệm vụ ngày ----------
export function noteEvent(type, n = 1) {
  rollDaily();
  if (type in S.daily.prog) S.daily.prog[type] += n;
  if (type === 'merge') S.stats.totalMerges += n;
  persist();
}
export function missionDone(m) { return S.daily.prog[m.type] >= m.target; }
export function claimMission(m) {
  if (!missionDone(m) || S.daily.claimed[m.id]) return null;
  S.daily.claimed[m.id] = true;
  return grant(m.reward);
}
export function claimLogin() {
  if (!S.login.pending) return null;
  S.login.pending = false;
  const row = DB.missions.login.find((r) => r.day === S.login.day) || DB.missions.login[0];
  return { day: S.login.day, items: grant(row.reward) };
}

// ---------- Codex ----------
export function seeUnit(defId) {
  if (S.codex.seen[defId]) return false;
  S.codex.seen[defId] = true; persist(); return true;
}
export function claimCodex(entry) {
  if (!S.codex.seen[entry.unitId] || S.codex.claimed[entry.id]) return null;
  S.codex.claimed[entry.id] = true;
  return grant(entry.reward);
}
export const codexClaimable = () => DB.codex.entries.filter((e) => S.codex.seen[e.unitId] && !S.codex.claimed[e.id]).length;

// ---------- Tinh chất & nâng cấp ----------
export function essenceHave(el) { return S.essence[el] + S.wild; }
export function upgradeCost(el) {
  const L = S.meta[el];
  if (L >= DB.meta.maxLevel) return null;
  return { gold: DB.meta.gold[L], essence: DB.meta.essence[L] };
}
export function canUpgrade(el) {
  const c = upgradeCost(el);
  return !!c && S.gold >= c.gold && S.essence[el] + S.wild >= c.essence;
}
export function doUpgrade(el) {
  if (!canUpgrade(el)) return false;
  const c = upgradeCost(el);
  S.gold -= c.gold;
  const own = Math.min(S.essence[el], c.essence);
  S.essence[el] -= own;
  S.wild -= c.essence - own;
  S.meta[el]++;
  persist();
  return true;
}
/** Hệ X mà người chơi đủ Vàng nhưng thiếu ≥N TC (dùng cho popup T3) */
export function essenceShort(minShort) {
  let best = null;
  for (const el of ELS) {
    const c = upgradeCost(el);
    if (!c || S.gold < c.gold) continue;
    const short = c.essence - essenceHave(el);
    if (short >= minShort && (!best || short > best.short)) best = { el, short };
  }
  return best;
}

// ---------- Pass ----------
export function passMilestone() { return Math.min(DB.passDef.milestones, Math.floor(S.pass.clears / DB.rules.rewards.passFirstClearsPerMilestone)); }
export function passFreeReward(m) { const f = DB.passDef.free; return m % f.every === 0 ? { gems: f.gems } : null; }
export function passPremReward(m) {
  const p = DB.passDef.premium;
  const r = { gems: p.gems, essenceChoice: p.essenceChoice, gold: p.gold + (m === DB.passDef.milestones ? p.lastBonusGold : 0) };
  return r;
}
export function claimPass(m, track) {
  if (m > passMilestone()) return null;
  if (track === 'free') { const r = passFreeReward(m); if (!r || S.pass.freeClaimed[m]) return null; S.pass.freeClaimed[m] = true; return grant(r); }
  if (!S.pass.owned || S.pass.premClaimed[m]) return null;
  S.pass.premClaimed[m] = true;
  return grant(passPremReward(m));
}

// ---------- Kết thúc ải: ghi nhận phần thưởng ----------
export function applyStageClear(diff, n, helpers) {
  const first = !isCleared(diff, n);
  const gold = helpers.clearGold(DB, n, diff, first, S.vip);
  const ess = helpers.clearEssence(DB, diff, first);
  const el = helpers.dropEssenceElement(DB, n);
  const rw = { gold, essence: { [el]: ess } };
  const st = DB.stages[n - 1];
  let bossGems = 0;
  if (first) {
    S.cleared[diff][n] = true;
    S.pass.clears++;
    if (st.type === 'boss') { const key = `${diff}_${n}`; if (!S.bossGems[key]) { S.bossGems[key] = true; bossGems = DB.rules.rewards.bossFirstClearGems; rw.gems = bossGems; } }
  }
  const list = grant(rw);
  // Heo đất tích lũy theo số lần thắng (kể cả đánh lại)
  const before = S.piggy;
  S.piggy = Math.min(DB.rules.rewards.piggyCap, S.piggy + DB.rules.rewards.piggyGemsPerWin);
  S.stats.wins++;
  noteEvent('win', 1);
  S.stats.loseStreak = 0; S.stats.loseKey = '';
  persist();
  return { first, list, bossGems, piggyAdd: S.piggy - before };
}
export function noteLoss(diff, n) {
  const key = `${diff}_${n}`;
  S.stats.loseStreak = S.stats.loseKey === key ? S.stats.loseStreak + 1 : 1;
  S.stats.loseKey = key;
  persist();
}

// ---------- Endless ----------
export function endlessRewards(db, waves) {
  const e = db.rules.endless;
  const today = dayKey();
  if (S.endless.runDate !== today) { S.endless.runDate = today; S.endless.runsToday = 0; }
  const full = S.endless.runsToday < e.fullRewardRunsPerDay;
  S.endless.runsToday++;
  const w = Math.min(waves, e.milestoneMax);
  let gold = waves * e.goldPerWave, gems = 0, wild = 0;
  for (let m = e.milestoneEvery; m <= w; m += e.milestoneEvery) {
    const r = m % 10 === 0 ? e.milestone10 : e.milestone5;
    gems += r.gems; wild += r.essenceChoice;
  }
  const k = full ? 1 : e.extraRunPct;
  const rw = { gold: Math.round(gold * k), gems: Math.round(gems * k), essenceChoice: Math.round(wild * k) };
  S.endless.best = Math.max(S.endless.best, waves);
  // Mốc kỷ lục: thưởng một lần, không bị giới hạn run/ngày
  const records = [];
  const recRw = { gems: 0, essenceChoice: 0 };
  for (const m of e.recordMilestones || []) {
    if (waves < m.wave || S.endless.claimed[m.wave]) continue;
    S.endless.claimed[m.wave] = true;
    recRw.gems += m.gems || 0; recRw.essenceChoice += m.essenceChoice || 0;
    records.push(m);
  }
  persist();
  const recItems = records.length ? grant(recRw) : [];
  return { full, items: grant(rw), rw, records, recItems };
}

// ---------- Thử thách ngày (cùng cặp hệ + dị thường cho mọi người; sao chỉ tăng, thưởng phần chênh) ----------
export function todayDaily() { return dailyFor(DB, dayNum(dayKey())); }
export function challengeToday() {
  if (S.challenge.date !== dayKey()) S.challenge = { date: dayKey(), best: 0, stars: 0, plays: 0, total: S.challenge.total || 0 };
  return S.challenge;
}
export function applyDailyResult(waves) {
  const D = DB.rules.endless.daily;
  const c = challengeToday();
  c.plays++;
  const before = c.stars;
  c.best = Math.max(c.best, waves);
  const stars = D.stars.filter((n) => c.best >= n).length;
  const rw = { gold: 0, gems: 0, essenceChoice: 0 };
  for (let i = before; i < stars; i++) for (const k of Object.keys(rw)) rw[k] += D.rewards[i][k] || 0;
  c.stars = stars;
  if (stars > before) c.total = (c.total || 0) + (stars - before);
  persist();
  return { stars, before, best: c.best, items: stars > before ? grant(rw) : [] };
}

// ---------- Boss Rush (3 boss liền nhau, thưởng theo số boss hạ được, chỉ phần chênh mỗi ngày) ----------
export function rushCfg() { return DB.rules.endless.daily.rush; }
export function rushToday() {
  if (S.rush.date !== dayKey()) S.rush = { date: dayKey(), best: 0, bestEver: S.rush.bestEver || 0 };
  return S.rush;
}
export function applyRushResult(beaten) {
  const R = rushCfg(), c = rushToday();
  const before = c.best;
  c.best = Math.max(c.best, beaten); c.bestEver = Math.max(c.bestEver, beaten);
  const rw = { gold: 0, gems: 0, essenceChoice: 0 };
  for (let i = before; i < c.best; i++) for (const k of Object.keys(rw)) rw[k] += R.rewards[i][k] || 0;
  persist();
  return { beaten: c.best, before, items: c.best > before ? grant(rw) : [] };
}

// ---------- Bestiary + Thành tựu ----------
export function seeSpecial(id) { if (S.bestiary[id]) return false; S.bestiary[id] = true; persist(); return true; }
export function achProgress(a) {
  switch (a.type) {
    case 'stages': return DIFFS.reduce((n, d) => n + Object.keys(S.cleared[d] || {}).length, 0);
    case 'merges': return S.stats.totalMerges;
    case 'endless': return S.endless.best;
    case 'dailyStars': return S.challenge.total || 0;
    case 'rush': return S.rush.bestEver || 0;
    case 'bestiary': return Object.keys(S.bestiary).length;
    default: return 0;
  }
}
export const achDone = (a) => achProgress(a) >= a.value;
export const achClaimable = () => DB.missions.achievements.filter((a) => achDone(a) && !S.ach.claimed[a.id]).length;
export function claimAch(a) {
  if (!achDone(a) || S.ach.claimed[a.id]) return null;
  S.ach.claimed[a.id] = true; persist();
  return grant({ gems: a.gems });
}

// ---------- Chủ đề bàn cờ (chỉ thẩm mỹ; mở khóa bằng tiến độ, không bán bằng tiền) ----------
export function boardThemeList() { return DB.skins.boardThemes; }
export function themeUnlocked(th) {
  const u = th.unlock;
  if (!u) return true;
  if (u.type === 'skin') return !!(S.skins.owned[u.skin] && Object.keys(S.skins.owned[u.skin]).length);
  if (u.type === 'endlessBest') return S.endless.best >= u.value;
  if (u.type === 'dailyStars') return (S.challenge.total || 0) >= u.value;
  return false;
}
export function activeBoardTheme() {
  const id = S.settings.boardTheme;
  const th = DB.skins.boardThemes.find((x) => x.id === id);
  if (th && themeUnlocked(th)) return th.id;
  return S.skins.active.fire === 'crystal' ? 'crystal' : 'default'; // 'auto': hành vi cũ
}
export function setBoardTheme(id) {
  const th = DB.skins.boardThemes.find((x) => x.id === id);
  if (!th || !themeUnlocked(th)) return false;
  S.settings.boardTheme = id; persist(); return true;
}
