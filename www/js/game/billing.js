// Cầu nối JS <-> Google Play Billing (BillingBridge.java). Chỉ dùng ở bản release; debug vẫn dùng mock.
// Quy tắc: cộng quà + lưu token TRƯỚC, rồi mới báo Java acknowledge/consume. App chết giữa chừng => lần sau nhận lại đúng 1 lần.
import { S, persist } from './state.js';

const native = () => (typeof window !== 'undefined' && window.EMBilling) || null;
export const available = () => !!native();

let H = { grant: null, notify: null };   // iap.js gán: grant(id, opt) -> kết quả; notify(id, res) khi nhận quà khôi phục
let waiter = null;                       // lần mua đang chờ { id, resolve }
export const prices = {};

export function init(ids, handlers) {
  H = handlers;
  if (typeof window === 'undefined') return;   // Node (test headless)
  window.__emBilling = onEvent;
  const n = native();
  if (n) { try { n.init(JSON.stringify(ids)); } catch (e) { /* bỏ qua */ } }
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden && !waiter) restore(); });   // nhận giao dịch pending đã được duyệt
}
export const restore = () => { try { native()?.restore(); } catch (e) { /* bỏ qua */ } };

/** Bắt đầu mua; trả về { ok, items, bonus } | { ok:false, code } */
export function buy(id, opt) {
  const n = native();
  if (!n) return Promise.resolve({ ok: false, code: 'unavailable' });
  if (waiter) return Promise.resolve({ ok: false, code: 'busy' });
  S.iap.pending[id] = { element: opt.element || null };
  persist();
  return new Promise((resolve) => {
    waiter = { id, resolve };
    setTimeout(() => { if (waiter && waiter.id === id) { waiter = null; resolve({ ok: false, code: 'timeout' }); } }, 10 * 60 * 1000);
    try { n.buy(id); } catch (e) { waiter = null; resolve({ ok: false, code: 'bridge' }); }
  });
}

function settle(res) { if (waiter) { const w = waiter; waiter = null; w.resolve(res); } }

function onEvent(ev) {
  if (!ev || !ev.type) return;
  if (ev.type === 'ready') { Object.assign(prices, ev.prices || {}); }
  else if (ev.type === 'purchase') onPurchase(ev);
  else if (ev.type === 'pending') settle({ ok: false, code: 'pending' });
  else if (ev.type === 'cancel') settle({ ok: false, code: 'cancel' });
  else if (ev.type === 'unavailable') settle({ ok: false, code: 'unavailable' });
  else if (ev.type === 'error') { if (ev.code !== 'already_owned') settle({ ok: false, code: ev.code || 'error' }); }
  else if (ev.type === 'finished') { if (ev.ok && S.iap.tokens[ev.token]) { delete S.iap.tokens[ev.token]; persist(); } }
}

function onPurchase(ev) {
  const token = ev.token;
  const ids = ev.products || [];
  const fresh = !S.iap.tokens[token];
  let result = null;
  if (fresh) {
    S.iap.tokens[token] = ids.join(',');           // đánh dấu đã nhận TRƯỚC khi cộng quà
    persist();
    for (const id of ids) {
      const pend = S.iap.pending[id] || {};
      const res = H.grant(id, { element: pend.element || undefined });
      delete S.iap.pending[id];
      if (res) result = res;
      if (!waiter || waiter.id !== id) H.notify?.(id, res);
    }
    persist();
  }
  try { native()?.finish(token, !!ids.length && H.isConsumable(ids[0])); } catch (e) { /* lần mở sau sẽ thử lại */ }
  if (waiter && ids.includes(waiter.id)) settle(result || { ok: true, items: [], bonus: [] });
}
