// IAP giả lập (mock) cho 8 SKU. Pure IAP: KHÔNG có SDK quảng cáo nào.
// Khi phát hành thật: thay `provider` bằng cầu nối Google Play Billing (plugin Capacitor mua hàng) — luồng `buy()` giữ nguyên:
//   confirm (cửa sổ thanh toán của Play) -> verify -> applyGrants(). Hiện chưa cài plugin thanh toán nào.
import { S, persist, grant, now, dayKey } from './state.js';
import * as PM from './popups.js';
import { t } from './i18n.js';
import { FLAGS } from './buildflags.js';
import * as BL from './billing.js';

let DB = null;
export const IAP = {
  provider: 'mock',            // chỉ dùng khi FLAGS.debug; bản release chưa có Play Billing => không bán được (xem buy())
  instant: false,               // Debug: bỏ qua hộp thoại xác nhận giả lập
  onRestored: null,             // UI gán: thông báo quà của giao dịch khôi phục
  confirm: async () => true,    // UI gán hàm hiển thị hộp thoại giả lập
};
export function init(db) {
  DB = db;
  if (FLAGS.debug) return;   // debug dùng mock; release dùng Google Play Billing
  BL.init(Object.keys(db.products), {
    grant: (id, opt) => {
      const p = DB.products[id];
      if (!p) return null;
      if (p.type === 'once' && PM.productOwned(id)) return null;   // đã có quà (vd. mất token) => chỉ acknowledge
      return applyGrants(id, opt);
    },
    isConsumable: (id) => DB.products[id]?.type !== 'once',
    notify: (id, res) => { if (res && IAP.onRestored) IAP.onRestored(DB.products[id], res); },
  });
}

/** Giá hiển thị: ở release lấy giá địa phương từ Google Play, nếu chưa nạp thì dùng giá USD trong data */
export const price = (p) => (!FLAGS.debug && BL.prices[p.id]) || `$${p.price.toFixed(2)}`;

/** Lý do không mua được (hoặc null nếu mua được) */
export function blockReason(id, force = false) {
  const p = DB.products[id];
  if (!p) return t('iap.product_not_found');
  if (p.type === 'once' && PM.productOwned(id)) return t('iap.already_owned');
  if (id === 'piggy' && S.piggy < p.needs.piggyMin) return t('iap.piggy_bank_needs_gems', { piggyMin: p.needs.piggyMin });
  if (id === 'starter' && !force && !PM.isActive('T1') && !PM.isActive('T1b')) return t('iap.only_available_in_the_limited');
  if (id === 'card30' && S.card.days >= p.maxDays) return t('iap.maximum_days', { maxDays: p.maxDays });
  return null;
}

/** Mua 1 SKU. opt: { element, force } -> { ok, items, bonus, reason } */
export async function buy(id, opt = {}) {
  const p = DB.products[id];
  const why = blockReason(id, opt.force);
  if (why) return { ok: false, reason: why };
  if (p.pickElement && !opt.element) return { ok: false, reason: t('iap.choose_an_element_first') };
  // Bản release: KHÔNG bao giờ dùng nhà cung cấp giả lập (sẽ phát quà miễn phí). Tới khi tích hợp Google Play Billing thì cửa hàng tạm khóa.
  if (!FLAGS.debug) {
    if (!BL.available()) return { ok: false, reason: t('iap.store_unavailable') };
    const r = await BL.buy(id, opt);
    if (r.ok) return r;
    if (r.code === 'cancel') return { ok: false, reason: t('common.cancelled') };
    if (r.code === 'pending') return { ok: false, reason: t('iap.pending') };
    if (r.code === 'unavailable' || r.code === 'not_loaded') return { ok: false, reason: t('iap.store_unavailable') };
    return { ok: false, reason: t('iap.purchase_failed') };
  }
  if (!IAP.instant) {
    const yes = await IAP.confirm(p);
    if (!yes) return { ok: false, reason: t('common.cancelled') };
  }
  return applyGrants(id, opt);
}

export function applyGrants(id, opt = {}) {
  const p = DB.products[id];
  let items = [];
  const bonus = [];
  const g = { ...p.grants };
  if (id === 'gems_s' && PM.isActive('T2')) { g.gems += DB.offers.offers.find((o) => o.id === 'T2').bonus.gems; bonus.push(t('iap.boost_offer_50_gems')); }
  if (id === 'starter' && PM.isActive('T1b')) { g.gold += p.repeatBonus.gold; bonus.push(t('iap.welcome_back_bonus_gold', { gold: p.repeatBonus.gold })); }
  if (id === 'piggy') { g.gems = S.piggy; S.piggy = 0; delete g.piggy; }
  if (id === 'card30') { S.card.days = Math.min(p.maxDays, S.card.days + p.days); }
  items = grant(g, { element: opt.element });
  S.purchases[id] = (S.purchases[id] || 0) + 1;
  S.firstBuyAt[id] = S.firstBuyAt[id] || now();
  PM.onPurchase(id);
  persist();
  return { ok: true, items, bonus };
}

/** Thẻ tháng: nhận quà hằng ngày */
export function cardDailyReady() { return S.card.days > 0 && S.card.lastClaim !== dayKey(); }
export function claimCardDaily() {
  if (!cardDailyReady()) return null;
  const items = grant(DB.products.card30.daily);
  S.card.days--;
  S.card.lastClaim = dayKey();
  persist();
  return items;
}
