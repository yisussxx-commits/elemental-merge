// Tiện ích dựng DOM, modal, toast, định dạng số.
import { icon } from './icons.js';
import { sfx } from './audio.js';
import { t } from './i18n.js';

export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(3)) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const fmt = (n) => (n >= 10000 ? `${(n / 1000).toFixed(n >= 100000 ? 0 : 1).replace('.0', '')}k` : Math.round(n).toLocaleString('en-US'));
export const fmtFull = (n) => Math.round(n).toLocaleString('en-US');
export function fmtTime(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400), hh = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
  if (d > 0) return `${d}d ${hh}h`;
  return `${String(hh).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}
/** nhãn "icon + số" */
export const chip = (ic, text, cls = '') => h('span', { class: `chip ${cls}` }, icon(ic, 18), h('b', null, text));

// ---------- màn chờ ----------
let busyEl = null, busyN = 0;
/** Lớp phủ "đang xử lý" (nằm dưới modal). delay: chỉ hiện nếu việc kéo dài hơn delay ms. Trả về hàm tắt. */
export function showBusy(msg, delay = 300) {
  let shown = false, done = false;
  const tm = setTimeout(() => {
    if (done) return;
    shown = true; busyN++;
    if (!busyEl) { busyEl = h('div', { id: 'busy' }, h('div', { class: 'spinner' }), h('div', { class: 'busy-msg' })); document.getElementById('app').append(busyEl); }
    busyEl.querySelector('.busy-msg').textContent = msg;
    busyEl.classList.add('on');
  }, delay);
  return () => {
    if (done) return; done = true; clearTimeout(tm);
    if (shown && --busyN <= 0) { busyN = 0; busyEl?.classList.remove('on'); }
  };
}
let curtainEl = null, curtainTimer = null, tipIdx = 0;
/** Màn chuyển cảnh Home <-> trận: phủ kín ngay, rồi mờ dần sau minMs (không chặn logic, chạy đồng bộ) */
export function curtain(label, minMs = 450) {
  if (!curtainEl) { curtainEl = h('div', { id: 'curtain' }, h('div', { class: 'spinner' }), h('div', { class: 'curtain-title' }), h('div', { class: 'curtain-tip' })); document.getElementById('app').append(curtainEl); }
  curtainEl.querySelector('.curtain-title').textContent = label;
  curtainEl.querySelector('.curtain-tip').textContent = t(`loading.tip_${tipIdx++ % 6}`);
  curtainEl.classList.remove('fade'); curtainEl.classList.add('on');
  clearTimeout(curtainTimer);
  curtainTimer = setTimeout(() => { curtainEl.classList.add('fade'); curtainTimer = setTimeout(() => curtainEl.classList.remove('on', 'fade'), 300); }, minMs);
}

// ---------- toast ----------
let toastTimer = null;
export function toast(msg, kind = '') {
  const el = $('#toast');
  el.textContent = msg;
  el.className = `show ${kind}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = ''; }, 1900);
}

// ---------- modal (xếp chồng) ----------
const stack = [];
export function openModal(content, opt = {}) {
  const wrap = h('div', { class: `modal-wrap ${opt.cls || ''}` });
  const box = h('div', { class: 'modal-box' }, content);
  wrap.append(box);
  if (opt.closable !== false) {
    wrap.addEventListener('pointerdown', (e) => { if (e.target === wrap) { sfx('back'); close(); } });
  }
  const close = (res) => {
    const i = stack.indexOf(m);
    if (i >= 0) stack.splice(i, 1);
    wrap.classList.add('out');
    setTimeout(() => wrap.remove(), 120);
    opt.onClose?.(res);
  };
  const m = { wrap, box, close, opt };
  stack.push(m);
  $('#modal').append(wrap);
  return m;
}
export const modalOpen = () => stack.length > 0;
/** Nút Back của Android: đóng modal trên cùng nếu cho phép. Trả về true nếu đã xử lý (có modal). */
export function closeTopModal() {
  const m = stack[stack.length - 1];
  if (!m) return false;
  if (m.opt.closable !== false) m.close();
  return true;
}
export function closeAllModals() { [...stack].forEach((m) => m.close()); }

export function msgBox(title, body, buttons = [{ t: t('common.ok') }]) {
  return new Promise((res) => {
    let m;
    const btns = buttons.map((b) => h('button', { class: `btn ${b.cls || ''}`, onclick: () => { sfx('click'); m.close(); res(b.v ?? b.t); } }, b.t));
    m = openModal([h('h3', null, title), h('div', { class: 'modal-body' }, body), h('div', { class: 'btn-row' }, btns)], { closable: false });
  });
}
export function rewardList(lines) { return h('ul', { class: 'reward-list' }, lines.map((l) => h('li', null, l))); }

/** hiển thị giá trị thưởng với icon */
export function grantChips(list) {
  return list.map((g) => {
    if (g.k === 'gold') return chip('gold', fmtFull(g.n));
    if (g.k === 'gems') return chip('gem', fmtFull(g.n));
    if (g.k === 'essence') return chip(g.el, t('dom.ess', { n: g.n }));
    if (g.k === 'wild') return chip('ess', t('dom.wild_ess', { n: g.n }));
    if (g.k === 'cells') return chip('cell', t('dom.cells', { n: g.n }));
    if (g.k === 'vip') return chip('crown', t('dom.vip'));
    if (g.k === 'pass') return chip('ticket', t('dom.pass'));
    if (g.k === 'skin') return chip(g.el, t('dom.skin'));
    return '';
  });
}
