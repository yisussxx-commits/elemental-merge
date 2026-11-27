// Popup Manager (FINAL_SPEC 7.5): các quy tắc toàn cục + 8 trigger T1–T8. Không bao giờ hiện trong trận; chỉ ở màn Kết quả / Menu.
import { S, persist, now, dayKey, daysPlayed, isCleared, easyCh1Cleared, passMilestone, essenceShort } from './state.js';
import { t } from './i18n.js';

let DB = null;
let sessionShown = 0; // số popup đã hiện trong phiên chạy hiện tại
const H = 3600e3, D = 24 * H;
export const debugBypass = { on: false }; // Debug Menu: bỏ qua luật toàn cục khi test

export function init(db) { DB = db; sessionShown = 0; }
const rules = () => DB.offers.rules;
// T1b = bản "quay lại" của T1 (sau 7 ngày, +20% Vàng) được dựng từ trường `repeat` trong offers.json
export function offerDef(id) {
  if (id === 'T1b') {
    const t1 = DB.offers.offers.find((o) => o.id === 'T1');
    return t1 && t1.repeat ? { ...t1, id: 'T1b', title: t('popups.starter_pack_welcome_back'), maxShows: 1, cond: t('popups.returning_after_7_days_20') } : null;
  }
  return DB.offers.offers.find((o) => o.id === id);
}
const pd = () => S.popups;

export function isActive(id) { const a = pd().active[id]; return !!a && a.until > now(); }
export function activeOffers() {
  const out = [];
  for (const [id, a] of Object.entries(pd().active)) {
    if (a.until > now()) out.push({ id, offer: offerDef(id) || offerDef('T1'), until: a.until, product: a.product });
    else delete pd().active[id];
  }
  return out;
}
export function productOwned(productId) {
  const p = DB.products[productId];
  if (productId === 'vip') return S.vip;
  if (productId === 'pass') return S.pass.owned;
  if (p && p.type === 'once') return !!S.purchases[productId];
  return false;
}

// ----- luật toàn cục -----
function globalGate(offerId, surface) {
  const r = rules();
  if (debugBypass.on) return true;
  if (!r.surfaces.includes(surface)) return false;                         // không bao giờ trong trận
  if (S.stats.playMs < r.quietPlayMinutes * 60e3) return false;           // 5 phút đầu: yên tĩnh
  if (!isCleared('easy', r.minEasyStageCleared)) return false;            // chưa qua Easy ải 3
  if (sessionShown >= r.perSession) return false;                          // ≤1 / phiên
  if (pd().perDay.date === dayKey() && pd().perDay.n >= r.perDay) return false; // ≤2 / ngày
  if (now() - pd().lastPurchaseAt < r.afterPurchaseQuietHours * H) return false; // 24h yên tĩnh sau mua
  if ((pd().disabledUntil[offerId] || 0) > now()) return false;           // 2 lần đóng => tắt 7 ngày
  return true;
}
function typeGate(o) {
  const last = pd().shownAt[o.id] || 0;
  const cd = Math.max(rules().typeCooldownHours * H, (o.cooldownDays || 0) * D);
  if (!debugBypass.on && last && now() - last < cd) return false;           // cooldown theo loại
  if (o.maxShows && (pd().shown[o.id] || 0) >= o.maxShows && !debugBypass.on) return false;
  return true;
}

// ----- điều kiện kích hoạt -----
function trigger(id, ctx) {
  const o = offerDef(id);
  switch (id) {
    case 'T1': return !!S.flags.t1Pending && !S.purchases.starter;
    case 'T1b': return !S.purchases.starter && !!pd().shownAt.T1 && now() - pd().shownAt.T1 >= 7 * D && !(pd().shown.T1b);
    case 'T2': return ctx.event === 'loss' && (ctx.diff === 'medium' || ctx.diff === 'hard') && S.stats.loseStreak >= 2;
    case 'T3': return daysPlayed() >= o.minDay && (S.stats.essenceShortTimes || 0) >= o.nth && !!essenceShort(o.shortBy);
    case 'T5': return !!S.flags.t5Pending && !S.vip;
    case 'T6': return passMilestone() >= 5 && !S.pass.owned;
    case 'T7': return daysPlayed() >= 3 && S.card.days <= 0;
    default: return false;
  }
}
const ORDER = ['T1', 'T1b', 'T2', 'T5', 'T6', 'T3', 'T7'];

/** Trả về offer nên hiện ở bề mặt `surface` ('result' | 'menu'), hoặc null. Chưa đánh dấu đã hiện. */
export function check(surface, ctx = {}) {
  for (const id of ORDER) {
    const o = offerDef(id);
    if (!o) continue;
    const prod = DB.products[o.product];
    if (!debugBypass.on && productOwned(prod.id)) continue;               // không bán thứ đã sở hữu
    if (!globalGate(id, surface) || !typeGate(o)) continue;
    if (trigger(id, ctx)) return o;
  }
  return null;
}
export function markShown(id) {
  const o = offerDef(id);
  pd().shown[id] = (pd().shown[id] || 0) + 1;
  pd().shownAt[id] = now();
  if (id === 'T1') S.flags.t1Pending = false;
  if (id === 'T5') S.flags.t5Pending = false;
  const today = dayKey();
  if (pd().perDay.date !== today) pd().perDay = { date: today, n: 0 };
  pd().perDay.n++;
  sessionShown++;
  // đồng hồ đếm ngược THẬT: lưu mốc hết hạn, mở lại không reset
  if (o.durationHours > 0 && !isActive(id)) pd().active[id] = { until: now() + o.durationHours * H, product: o.product };
  persist();
}
export function dismiss(id) {
  pd().dismiss[id] = (pd().dismiss[id] || 0) + 1;
  if (pd().dismiss[id] >= rules().dismissStreakDisable) {
    pd().disabledUntil[id] = now() + rules().dismissDisableDays * D;
    pd().dismiss[id] = 0;
  }
  persist();
}
export function onPurchase(productId) {
  pd().lastPurchaseAt = now();
  for (const o of DB.offers.offers) {
    if (o.product === productId) { delete pd().active[o.id]; pd().dismiss[o.id] = 0; }
    if (o.id === 'T1' && productId === 'starter') delete pd().active.T1b;
  }
  persist();
}
export function forceShow(id) { // dùng cho Debug Menu
  const o = offerDef(id);
  markShown(id);
  return o;
}

// ----- banner Heo đất (T4): không phải popup, không tính vào giới hạn / ngày / phiên -----
export function piggyBanner() {
  const o = offerDef('T4');
  if (!o) return false;
  if (S.piggy < o.minPiggy || productOwned('piggy')) return false;
  if (!debugBypass.on && now() - (pd().shownAt.T4 || 0) < o.cooldownDays * D && pd().shownAt.T4) return false;
  return true;
}
export function piggyBannerDismiss() { pd().shownAt.T4 = now(); persist(); }

// ----- sự kiện từ lượt chơi -----
export function noteRun(run, diff, stageNo) {
  if (run.stats.firstTier4 && !S.stats.tier4Merged) { S.stats.tier4Merged = true; S.flags.t1Pending = true; }
  persist();
}
export function noteClear(diff, stageNo, first) {
  if (first && diff === 'easy' && stageNo === 10) { S.flags.t5Pending = true; persist(); }
}
export function noteEssenceCheck() {
  const o = offerDef('T3');
  if (essenceShort(o.shortBy)) { S.stats.essenceShortTimes = (S.stats.essenceShortTimes || 0) + 1; persist(); }
}
export { easyCh1Cleared };
