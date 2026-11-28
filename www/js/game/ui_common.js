// Thành phần UI dùng chung: sprite DOM, hộp thoại thưởng, ưu đãi (popup IAP), hộp thanh toán giả lập, chọn hệ.
import { h, openModal, msgBox, grantChips, fmtTime, toast, chip, fmtFull, showBusy } from './dom.js';
import { icon } from './icons.js';
import { frameCanvas } from './sprites.js';
import { sfx } from './audio.js';
import * as ST from './state.js';
import { S, EL_NAME, EL_ICON } from './state.js';
import * as PM from './popups.js';
import * as IAPm from './iap.js';
import { t } from './i18n.js';

let DB = null;
export function initCommon(db) { DB = db; }

/** Canvas hiển thị 1 khung sprite (pixel art, phóng to nguyên) */
export function spriteCanvas(spriteId, palId, scale = 2, frame = 0, silhouette = false) {
  const size = spriteId.startsWith('boss_') ? 64 : 32;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  c.className = 'spr';
  c.style.width = `${size * scale}px`; c.style.height = `${size * scale}px`;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  x.drawImage(frameCanvas(spriteId, frame, palId, DB.palettes), 0, 0);
  if (silhouette) { x.globalCompositeOperation = 'source-in'; x.fillStyle = '#0d1030'; x.fillRect(0, 0, size, size); }
  return c;
}
export function unitPalette(def) {
  if (def.elements.length === 1 && S.skins.active[def.main] === 'crystal') return DB.skins.skins[1].palettes[def.main];
  return def.palette;
}

export function rewardPopup(title, items, opts = {}) {
  sfx('coin');
  return new Promise((res) => {
    const m = openModal([
      h('h3', null, title),
      opts.sub ? h('p', { class: 'sub' }, opts.sub) : null,
      h('div', { class: 'chips big' }, grantChips(items)),
      h('div', { class: 'btn-row' }, h('button', { class: 'btn primary', onclick: () => { sfx('click'); m.close(); res(); } }, opts.btn || t('common.claim'))),
    ], { closable: false });
  });
}

/** Chọn 1 trong 4 hệ (Element Mastery, Skin Pass...) */
export function pickElement(title, sub) {
  return new Promise((res) => {
    let m;
    const btns = ['fire', 'water', 'earth', 'wind', 'lightning'].map((el) => h('button', { class: `el-pick el-${el}`, onclick: () => { sfx('click'); m.close(); res(el); } }, icon(el, 36), h('b', null, EL_NAME[el])));
    m = openModal([h('h3', null, title), sub ? h('p', { class: 'sub' }, sub) : null, h('div', { class: 'el-pick-grid' }, btns), h('div', { class: 'btn-row' }, h('button', { class: 'btn', onclick: () => { m.close(); res(null); } }, t('common.cancel')))], { closable: false });
  });
}

/** Hộp thanh toán giả lập (MOCK) */
export function installMockConfirm() {
  IAPm.IAP.confirm = (p) => new Promise((res) => {
    let m;
    m = openModal([
      h('div', { class: 'mock-tag' }, t('ui.mock_payment')),
      h('h3', null, p.name),
      h('div', { class: 'price-big' }, IAPm.price(p)),
      h('p', { class: 'sub' }, t('ui.debug_build_no_real_money')),
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn', onclick: () => { sfx('back'); m.close(); res(false); } }, t('common.cancel')),
        h('button', { class: 'btn primary', onclick: () => { m.close(); res(true); } }, t('ui.buy_price', { price: IAPm.price(p) }))),
    ], { closable: false });
  });
}

/** Mô tả nội dung SKU */
export function productContents(p) {
  const g = p.grants;
  const out = [];
  if (p.id === 'piggy') out.push(chip('gem', `${fmtFull(S.piggy)} / ${DB.rules.rewards.piggyCap}`));
  else {
    if (g.gems) out.push(chip('gem', fmtFull(g.gems)));
    if (g.gold) out.push(chip('gold', fmtFull(g.gold)));
    if (g.essenceChoice) out.push(chip('ess', t('ui.wild_ess', { essenceChoice: g.essenceChoice })));
    if (g.essenceOfElement) out.push(chip('ess', t('ui.ess_1_element', { essenceOfElement: g.essenceOfElement })));
    if (g.unlockCells) out.push(chip('cell', t('ui.cells', { unlockCells: g.unlockCells })));
    if (g.skinOfElement) out.push(chip('star', t('ui.1_element_skin')));
  }
  return out;
}
const PRODUCT_NOTE = {
  gems_s: t('ui.gems_100'),
  starter: t('ui.starter_bundle_gems_gold_essence'),
  piggy: t('ui.opens_at_300_gems_you'),
  card30: t('ui.60_gems_now_30_days'),
  vip: t('ui.permanent_2x_3x_speed_20'),
  pass: t('ui.30_milestones_900_gems_1'),
  mastery: t('ui.pick_1_element_30_000'),
  whale_max: t('ui.11_000_gems_90_000'),
};
export const productNote = (id) => PRODUCT_NOTE[id] || '';
const PRODUCT_ICON = { gems_s: 'gem', starter: 'star', piggy: 'pig', card30: 'ticket', vip: 'crown', pass: 'ticket', mastery: 'ess', whale_max: 'gem' };
export const productIcon = (id) => PRODUCT_ICON[id] || 'gem';

/** Mua SKU từ giao diện (xử lý chọn hệ, hiển thị kết quả). Trả về true nếu thành công. */
export async function purchaseFlow(id, { force = false } = {}) {
  const p = DB.products[id];
  const why = IAPm.blockReason(id, force);
  if (why) { sfx('error'); toast(why); return false; }
  let element = null;
  if (p.pickElement) {
    element = await pickElement(p.name, t('ui.pick_an_element_to_get'));
    if (!element) return false;
  }
  const doneBusy = showBusy(t('loading.processing'), 300);
  let r;
  try { r = await IAPm.buy(id, { element, force }); } finally { doneBusy(); }
  if (!r.ok) { if (r.reason !== t('common.cancelled')) toast(r.reason); return false; }
  sfx('buyIap');
  const body = [...r.items];
  await rewardPopup(t('ui.thank_you'), body, { sub: r.bonus.join(' · ') || p.name });
  return true;
}

/** Popup ưu đãi giới hạn thời gian (T1–T8). done(true/false) khi đóng */
export function showOffer(offer, { onClose, forced = false } = {}) {
  const p = DB.products[offer.product];
  if (!forced) PM.markShown(offer.id); else PM.markShown(offer.id);
  sfx('popup');
  const act = PM.activeOffers().find((a) => a.id === offer.id);
  const timer = h('div', { class: 'offer-timer' });
  let tick = null;
  const upd = () => { if (act) timer.textContent = t('common.left', { fmtTime: fmtTime(act.until - ST.now()) }); };
  if (act) { upd(); tick = setInterval(upd, 1000); }
  let bought = false;
  const bonusTxt = offer.id === 'T2' ? t('ui.bonus_50_gems') : offer.id === 'T1b' ? t('ui.welcome_back_800_gold') : '';
  const m = openModal([
    h('div', { class: 'offer-tag' }, offer.title),
    h('div', { class: 'offer-ic' }, icon(productIcon(p.id), 56)),
    h('h3', null, p.name),
    h('p', { class: 'sub' }, offer.cond ? productNote(p.id) : productNote(p.id)),
    h('div', { class: 'chips big' }, productContents(p)),
    bonusTxt ? h('div', { class: 'bonus-tag' }, bonusTxt) : null,
    act ? timer : null,
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn', onclick: () => { sfx('back'); m.close(); } }, t('ui.not_now')),
      h('button', { class: 'btn primary', onclick: async () => {
        const ok = await purchaseFlow(p.id, { force: forced || offer.id === 'T1' || offer.id === 'T1b' });
        if (ok) { bought = true; m.close(); }
      } }, `${IAPm.price(p)}`)),
  ], { closable: true, cls: 'offer', onClose: () => { clearInterval(tick); if (!bought && !forced) PM.dismiss(offer.id); onClose?.(bought); } });
  return m;
}
export { msgBox };
export { EL_ICON };
